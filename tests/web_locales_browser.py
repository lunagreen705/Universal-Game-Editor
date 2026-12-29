"""Offline runtime locale switching; author strings only, route and preferences separate."""
import json,os,subprocess,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    folder=Path(tmp);html=folder/'locale.html'
    subprocess.run(['node',str(ROOT/'tests/web-locales.test.cjs'),'--fixture',str(html)],check=True)
    exe=os.environ.get('CHROMIUM_PATH')
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    context=browser.new_context(offline=True,accept_downloads=True)
    page=context.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:requests.append(r.url))
    page.goto(html.as_uri())
    selector=page.locator('#reader-locale')
    assert selector.is_visible() and selector.input_value()=='zh-TW'
    page.locator('#quick-save').click()
    before=page.evaluate("Object.keys(localStorage).find(x=>x.startsWith('uge-web-save:'))")
    initial=page.evaluate('(k)=>localStorage.getItem(k)',before)
    selector.select_option('en')
    assert page.title()=='English archive'
    assert page.locator('#body').inner_text().startswith('</script><img ')
    assert page.locator('#body img').count()==0 and not page.evaluate('Boolean(window.ATTACK)')
    page.locator('#quick-save').click();assert page.evaluate('(k)=>localStorage.getItem(k)',before)==initial
    page.locator('#player-search-query').fill('Ａ-１７ 窗格');page.locator('#player-search-button').click()
    assert page.locator('#player-record-select').input_value()=='record_one'
    assert 'EN A-17 檔案' in page.locator('#interaction-records').inner_text()
    assert 'EN 讀完的正文' not in page.locator('main').inner_text()
    page.locator('#player-read-button').click();assert page.locator('#body').inner_text()=='Now I know'
    assert 'EN 讀完的正文' in page.locator('#interaction-records').inner_text()
    page.locator('#player-note-title').fill('Private note')
    page.locator('#player-note-text').fill('Do not translate my note')
    page.locator('#player-write-button').click()
    page.locator('#quick-save').click();saved=page.evaluate('(k)=>localStorage.getItem(k)',before)
    selector.select_option('zh-TW')
    assert page.locator('#body').inner_text()=='我知道了'
    assert 'Do not translate my note' in page.locator('#interaction-journal').inner_text()
    page.locator('#quick-save').click();assert page.evaluate('(k)=>localStorage.getItem(k)',before)==saved
    selector.select_option('en')
    page.locator('#reader-backlog summary').click()
    page.wait_for_function("document.querySelector('#reader-log').innerText.includes('Now I know')")
    page.reload();assert selector.input_value()=='en'
    page.locator('#quick-load').click();assert page.locator('#body').inner_text()=='Now I know'
    page.locator('#choices').get_by_role('button',name='下一頁',exact=True).click()
    assert page.locator('#choices').get_by_role('button',name='EN 離開檔案室',exact=True).is_visible()
    selector.select_option('zh-TW');assert page.locator('#choices').get_by_role('button',name='離開檔案室',exact=True).is_visible()
    page.locator('#rollback').click();assert page.locator('#body').inner_text()=='我知道了'
    assert not errors,errors
    assert all(r.startswith('file:') or r.startswith('data:') for r in requests),requests
    browser.close()
print('OK offline Chromium locale UI: switching, persistence, translated branches/backlog/records, hidden content, canonical commands/save/rollback, no external requests.')
