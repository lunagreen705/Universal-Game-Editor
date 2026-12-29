"""True offline generated Web player direct-interaction contract."""
import json
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    folder = Path(temp)
    story = folder/'player.html'
    subprocess.run(['node',str(ROOT/'tests/web-player-commands.test.cjs'),'--fixture',str(story)],check=True)
    exe=os.environ.get('CHROMIUM_PATH')
    browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    context=browser.new_context(offline=True,accept_downloads=True,viewport={'width':640,'height':900})
    page=context.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:requests.append(r.url))
    page.goto(story.as_uri())
    assert page.locator('#player-command-panel').is_visible()
    assert page.locator('#reader-auto').is_disabled() and page.locator('#reader-skip').is_disabled()
    assert page.locator('#body').inner_text()=='尚未讀取'
    assert '00:05' in page.locator('#rpg-clock').inner_text()
    assert page.locator('#player-read-button').is_disabled()
    page.locator('#player-search-query').fill('https://not-a-query.invalid')
    page.locator('#player-search-button').click()
    assert page.locator('#status').inner_text()
    assert page.locator('#player-read-button').is_disabled()
    page.locator('#player-search-query').fill('Ａ-１７ 窗格')
    page.locator('#player-search-button').click()
    assert page.locator('#player-record-select').input_value()=='record_one'
    assert 'A-17 檔案' in page.locator('#interaction-records').inner_text()
    assert '讀完的正文' not in page.locator('main').inner_text()
    page.locator('#player-read-button').click()
    assert page.locator('#body').inner_text()=='我知道了'
    assert '讀完的正文' in page.locator('#interaction-records').inner_text()
    assert '已取得的地圖' in page.locator('#interaction-evidence').inner_text()
    assert '00:05' in page.locator('#rpg-clock').inner_text()
    assert 'NEVER_REVEAL' not in page.locator('main').inner_text()
    payload='</script><img src="https://example.invalid/attack" onerror="window.ATTACK=true">'
    page.locator('#player-note-title').fill('私人手記')
    page.locator('#player-note-text').fill(payload)
    page.locator('#player-write-button').click()
    assert payload in page.locator('#interaction-journal').inner_text()
    assert page.locator('#interaction-journal img').count()==0
    assert not page.evaluate('Boolean(window.ATTACK)')
    assert page.locator('#player-revise-select').input_value()=='player_note_1'
    page.locator('#player-revise-text').fill('修訂正文')
    page.locator('#player-revise-button').click()
    assert '修訂正文' in page.locator('#interaction-journal').inner_text()
    page.locator('#rollback').click()
    assert payload in page.locator('#interaction-journal').inner_text()
    page.locator('#player-revise-text').fill('修訂正文')
    page.locator('#player-revise-button').click()
    with page.expect_download() as d:page.locator('#save-file').click()
    save=folder/'commands.json';d.value.save_as(save);data=json.loads(save.read_text(encoding='utf8'))
    assert data['saveVersion']==2 and len(data['route'])==4
    assert [x['action']['type'] for x in data['route']]==['search','read_record','write_note','revise_note']
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    assert not page.locator('#player-command-panel').is_visible()
    assert page.locator('#choices').get_by_role('button',name='離開檔案室',exact=True).count()==1
    page.locator('#choices').get_by_role('button',name='離開檔案室',exact=True).click()
    assert page.locator('#player-command-panel').is_visible()
    assert page.locator('#player-write-group').is_visible()
    assert not page.locator('#player-search-group').is_visible() and not page.locator('#player-revise-group').is_visible()
    assert page.locator('#player-read-button').is_disabled()
    page.reload()
    page.locator('#file').set_input_files(str(save))
    page.wait_for_function("() => document.getElementById('status').textContent === '已載入存檔。'")
    assert page.locator('#body').inner_text()=='我知道了'
    assert '修訂正文' in page.locator('#interaction-journal').inner_text()
    invalid=folder/'invalid.json';data['route'] += [{'type':'advance','choice':None},{'type':'interaction','action':{'type':'search','query':'a-17'}}];invalid.write_text(json.dumps(data),encoding='utf8')
    page.locator('#file').set_input_files(str(invalid))
    page.wait_for_function("() => document.getElementById('status').textContent.includes('未載入存檔')")
    assert page.locator('#body').inner_text()=='我知道了'
    assert '修訂正文' in page.locator('#interaction-journal').inner_text()
    assert not [u for u in requests if u.startswith(('http://','https://'))],requests
    assert not errors,errors
    browser.close()
print('OK real offline Web direct player controls: permissions, scan diagnostics, search/read/gated choice, journal revision, rollback/v2 save and hostile file refusal, no network/XSS.')
