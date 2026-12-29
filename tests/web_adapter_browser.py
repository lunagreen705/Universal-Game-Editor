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
    browser.close()
print('OK real offline Chromium standalone player: text/branch/event gates, portable save/import/rollback, embedded PNG/WAV, stage persistence, tweens, audio opt-in and stop, XSS and external network checks.')
