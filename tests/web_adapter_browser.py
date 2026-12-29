"""Exercise exported standalone HTML through the real browser entry point.
Run with preinstalled Playwright+Chromium; no network needed for the test.
Optional CHROMIUM_PATH points to a local compatible binary.
"""
import json
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    folder = Path(temp)
    story = folder / 'story.html'
    subprocess.run(['node', str(ROOT/'tests/web-adapter.test.cjs'), '--fixture', str(story)], check=True)
    exe = os.environ.get('CHROMIUM_PATH')
    browser = p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
    context = browser.new_context(offline=True, accept_downloads=True, viewport={'width': 420, 'height': 800})
    page = context.new_page()
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url))
    page.on('dialog', lambda d: d.accept())
    page.goto(story.as_uri())
    assert '第一行' in page.locator('#body').inner_text()
    assert '</script><script>' in page.locator('#game-title').inner_text()
    assert '</script>' in page.locator('#speaker').inner_text()
    assert '<img src=' in page.locator('#body').inner_text()
    assert page.locator('img').count() == 0
    assert not page.evaluate('Boolean(window.UGE_ATTACKED)')
    assert page.locator('#rollback').is_disabled()
    # Leave hidden until the expected events/effects permit it, not by HTML injection.
    page.locator('#choices').get_by_role('button', name='下一頁', exact=True).click()
    assert page.locator('#choices button').count() == 2
    assert page.locator('#choices').get_by_text('不可見').count() == 0
    page.locator('#choices').get_by_role('button', name='再一次', exact=True).click()
    assert '第二行' in page.locator('#body').inner_text()
    # Export portable progress, then rollback, restart and restore across reload.
    with page.expect_download() as download:
        page.locator('#save-file').click()
    savefile = folder/'save.json'
    download.value.save_as(savefile)
    save = json.loads(savefile.read_text(encoding='utf-8'))
    assert save['format']=='uge-web-save' and save['route']==[None,'repeat']
    page.locator('#rollback').click()
    assert page.locator('#choices button').count()==2
    page.locator('#restart').click()
    assert page.locator('#rollback').is_disabled()
    page.reload()
    page.locator('#file').set_input_files(str(savefile))
    page.wait_for_function("() => document.getElementById('status').textContent === '已載入存檔。'")
    assert '第一行' in page.locator('#body').inner_text()
    assert not page.locator('#rollback').is_disabled()
    # Tampering fails atomically.
    bad = folder/'bad.json'
    save['route']=[None,'hidden']
    bad.write_text(json.dumps(save),encoding='utf-8')
    page.locator('#file').set_input_files(str(bad))
    page.wait_for_function("() => document.getElementById('status').textContent.includes('未載入存檔')")
    assert '第一行' in page.locator('#body').inner_text()
    page.locator('#choices').get_by_role('button', name='下一頁', exact=True).click()
    page.locator('#choices').get_by_role('button', name='離開', exact=False).click()
    assert '通往結尾' in page.locator('#body').inner_text()
    page.locator('#choices').get_by_role('button', name='下一頁', exact=True).click()
    page.locator('#choices').get_by_role('button', name='繼續', exact=True).click()
    assert '最後一頁' in page.locator('#body').inner_text()
    page.locator('#choices').get_by_role('button', name='下一頁', exact=True).click()
    page.locator('#choices').get_by_role('button', name='結束', exact=True).click()
    assert '故事已結束' in page.locator('#body').inner_text()
    page.locator('#rollback').click()
    assert page.locator('#choices').get_by_role('button', name='結束', exact=True).count()==1
    assert not page.evaluate('Boolean(window.UGE_ATTACKED)')
    assert not [u for u in requests if u.startswith(('http://','https://'))], requests
    assert not errors, errors
    # Export and play real embedded PNG + silent WAV, including carried stage,
    # transitions, tween terminal state, sound opt-in and load/rollback.
    media_story = folder/'media-story.html'
    subprocess.run(['node', str(ROOT/'tests/web-adapter.test.cjs'), '--media-fixture', str(media_story)], check=True)
    page.goto(media_story.as_uri())
    assert page.locator('#stage').is_visible()
    page.wait_for_function("() => document.querySelector('#world img')?.naturalWidth === 1")
    assert page.locator('#world img').get_attribute('src').startswith('data:image/png;base64,')
    page.wait_for_function("() => document.querySelector('audio[data-channel=bgm]')?.duration === 2")
    assert page.locator('audio[data-channel=bgm]').evaluate('a=>a.paused')
    page.locator('#audio-toggle').click()
    page.wait_for_function("() => !document.querySelector('audio[data-channel=bgm]').paused")
    assert page.locator('audio[data-channel=bgm]').evaluate('a=>a.loop')
    page.wait_for_function("() => document.getElementById('world').style.transform.includes('scale(1.4)')")
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    assert page.locator('#world img').count()==1
    page.locator('#choices').get_by_role('button',name='離開',exact=False).click()
    page.wait_for_function("() => document.querySelector('.sprite').style.left === '80%'")
    assert page.locator('.sprite').evaluate("e=>e.style.opacity")=='0.7'
    page.wait_for_function("() => Math.abs(document.querySelector('audio[data-channel=bgm]').volume-0.1)<0.001")
    with page.expect_download() as download:
        page.locator('#save-file').click()
    media_save=folder/'media-save.json';download.value.save_as(media_save)
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    page.locator('#choices').get_by_role('button',name='繼續',exact=True).click()
    assert page.locator('#world img').count()==0
    assert page.locator('audio[data-channel=bgm]').evaluate('a=>a.paused')
    page.locator('#rollback').click()
    assert page.locator('#world img').count()==1
    assert page.locator('.sprite').evaluate("e=>e.style.left")=='80%'
    page.reload()
    page.locator('#file').set_input_files(str(media_save))
    page.wait_for_function("() => document.getElementById('status').textContent === '已載入存檔。'")
    page.wait_for_function("() => document.querySelector('.sprite').style.left === '80%'")
    assert page.locator('#world img').count()==1
    assert page.locator('audio[data-channel=bgm]').evaluate('a=>a.paused'),'load requires sound opt-in after reload'
    assert not page.locator('#media-status').inner_text()
    assert not [u for u in requests if u.startswith(('http://','https://'))], requests
    assert not errors, errors
    # Actual exported HTML now executes authored RPG events using the exact
    # pure RPG factory; the status panel and codex are reader-facing.
    rpg_story=folder/'rpg-story.html'
    subprocess.run(['node',str(ROOT/'tests/web-adapter.test.cjs'),'--rpg-fixture',str(rpg_story)],check=True)
    page.goto(rpg_story.as_uri())
    assert page.locator('#rpg-panel').is_visible()
    assert '00:00' in page.locator('#rpg-clock').inner_text()
    actor=page.locator('#rpg-actor-details').inner_text()
    assert '84' in actor and '25' in actor and '13（基礎 5）' in actor and '藥水 × 2' in actor and '城鎮' in actor
    assert '擲骰' in page.locator('#rpg-log').inner_text()
    assert page.locator('#rpg-log li').count()==4
    page.locator('#catalog-panel summary').click()
    assert page.locator('#catalog-table tbody tr').count()==25
    assert '</script><script>' in page.locator('#catalog-table').inner_text()
    assert '圖鑑圖' in page.locator('#catalog-table').inner_text()
    assert '資料圖鑑 / row_0' in page.locator('#catalog-table').inner_text()
    assert page.locator('#catalog-table img').count()==0
    assert not page.evaluate('Boolean(window.UGE_ATTACKED)')
    page.locator('#catalog-next').click()
    assert page.locator('#catalog-table tbody tr').count()==2
    assert '第 26 列' in page.locator('#catalog-table').inner_text()
    page.locator('#catalog-prev').click()
    assert page.locator('#catalog-table tbody tr').count()==25
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    page.locator('#choices').get_by_role('button',name='再一次',exact=True).click()
    assert page.locator('#rpg-log li').count()==0
    assert '84' in page.locator('#rpg-actor-details').inner_text()
    page.locator('#rollback').click()
    page.locator('#choices').get_by_role('button',name='離開',exact=False).click()
    assert '01:00' in page.locator('#rpg-clock').inner_text()
    assert '戰鬥結束｜獲勝隊伍' in page.locator('#rpg-combat').inner_text()
    assert '森林' in page.locator('#rpg-actor-details').inner_text()
    assert '傷害' in page.locator('#rpg-log').inner_text()
    page.locator('#rpg-actor-select').select_option('foe')
    assert page.locator('#rpg-actor-details').get_by_text('0',exact=True).count()>0
    with page.expect_download() as download:
        page.locator('#save-file').click()
    rpg_save=folder/'rpg-save.json';download.value.save_as(rpg_save)
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    page.locator('#choices').get_by_role('button',name='繼續',exact=True).click()
    assert '01:05' in page.locator('#rpg-clock').inner_text()
    assert '未進行戰鬥' in page.locator('#rpg-combat').inner_text()
    page.locator('#rollback').click()
    assert '01:00' in page.locator('#rpg-clock').inner_text()
    page.reload()
    page.locator('#file').set_input_files(str(rpg_save))
    page.wait_for_function("() => document.getElementById('status').textContent === '已載入存檔。'")
    assert '01:00' in page.locator('#rpg-clock').inner_text()
    assert '獲勝隊伍' in page.locator('#rpg-combat').inner_text()
    assert '傷害' in page.locator('#rpg-log').inner_text()
    assert not [u for u in requests if u.startswith(('http://','https://'))], requests
    assert not errors, errors
    # Reader-facing authored interaction: no raw gates, hidden clues,
    # unread record bodies or arbitrary query controls in the rendered UI.
    interaction_story=folder/'interaction-story.html'
    subprocess.run(['node',str(ROOT/'tests/web-adapter.test.cjs'),'--interaction-fixture',str(interaction_story)],check=True)
    page.goto(interaction_story.as_uri())
    assert page.locator('#interaction-panel').is_visible()
    assert '初次見面' in page.locator('#body').inner_text()
    assert '導師留痕' in page.locator('#interaction-traces').inner_text()
    assert '地圖' in page.locator('#interaction-evidence').inner_text()
    assert '初始筆記' in page.locator('#interaction-notes').inner_text()
    visible=lambda: page.locator('main').inner_text()
    assert 'FROM_HIDDEN' not in visible() and 'READ_ONLY_ARCHIVE_BODY' not in visible()
    assert page.locator('#interaction-panel input, #interaction-panel textarea').count()==0
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    assert page.locator('#choices button').count()==1
    assert page.locator('#choices').get_by_role('button',name='搜尋檔案',exact=True).count()==1
    page.locator('#choices').get_by_role('button',name='搜尋檔案',exact=True).click()
    assert '00:05' in page.locator('#rpg-clock').inner_text()
    assert 'A-17 檔案' in page.locator('#interaction-records').inner_text()
    assert '已找到' in page.locator('#interaction-records').inner_text()
    assert 'a-17 窗格' in page.locator('#interaction-queries').inner_text()
    assert 'READ_ONLY_ARCHIVE_BODY' not in visible()
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    page.locator('#choices').get_by_role('button',name='閱讀檔案',exact=True).click()
    assert '00:15' in page.locator('#rpg-clock').inner_text()
    assert '現在我懂你的意思。' in page.locator('#body').inner_text()
    assert '七彩玻璃窗' in page.locator('#interaction-evidence').inner_text()
    assert '已收集' in page.locator('#interaction-evidence').inner_text()
    assert '追蹤記錄' in page.locator('#interaction-notes').inner_text()
    assert '我的備忘' in page.locator('#interaction-journal').inner_text()
    assert 'READ_ONLY_ARCHIVE_BODY' in page.locator('#interaction-records').inner_text()
    assert '</script><script>' in page.locator('#interaction-records').inner_text()
    assert 'FROM_HIDDEN' not in visible() and 'SECRET_RECORD_BODY' not in visible()
    assert page.locator('#interaction-panel img').count()==0
    assert not page.evaluate('Boolean(window.UGE_ATTACKED)')
    with page.expect_download() as download:
        page.locator('#save-file').click()
    i_save=folder/'interaction-save.json';download.value.save_as(i_save)
    page.locator('#rollback').click()
    assert '00:05' in page.locator('#rpg-clock').inner_text()
    assert 'READ_ONLY_ARCHIVE_BODY' not in visible() and '七彩玻璃窗' not in visible()
    page.reload()
    page.locator('#file').set_input_files(str(i_save))
    page.wait_for_function("() => document.getElementById('status').textContent === '已載入存檔。'")
    assert '現在我懂你的意思。' in page.locator('#body').inner_text()
    assert 'READ_ONLY_ARCHIVE_BODY' in page.locator('#interaction-records').inner_text()
    assert 'FROM_HIDDEN' not in visible()
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    assert page.locator('#choices button').count()==1
    assert page.locator('#choices').get_by_role('button',name='離開',exact=True).count()==1
    assert not [u for u in requests if u.startswith(('http://','https://'))], requests
    assert not errors, errors
    browser.close()
print('OK real offline Chromium standalone player: text/branch/event gates, portable save/import/rollback, embedded PNG/WAV, stage persistence, tweens, audio opt-in and stop, RPG authored actions and replay, read-only typed catalog pagination, narrative interaction gates/variants/projections, XSS and external network checks.')
