"""Offline generated editor smoke test; optional Playwright + Chromium."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    folder=Path(t);exe=os.environ.get('CHROMIUM_PATH');browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox']);page=browser.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((root/'index.html').as_uri());page.locator('#start').click();assert '開始撰寫' in page.locator('#play').inner_text()
    page.locator('#play').get_by_role('button',name='下一頁').click();page.locator('#play').get_by_role('button',name='結束').click();assert '試讀結束' in page.locator('#play').inner_text();page.locator('#back').click();assert '結束' in page.locator('#play').inner_text()
    page.locator('#addChar').click();page.locator('#addVar').click();page.locator('#addScene').click();page.locator('#sceneTitle').fill('第二場');page.locator('#sceneTitle').press('Tab');page.locator('#pages textarea').first.fill('第二幕測試');page.locator('#pages textarea').first.press('Tab')
    page.locator('#scenes button').first.click();page.locator('#addChoice').click();page.locator('#scan').click();assert '"visited": 2' in page.locator('#report').inner_text()
    with page.expect_download() as saved:page.locator('#save').click()
    out=folder/'project.json';saved.value.save_as(out);data=json.loads(out.read_text());assert len(data['scenes'])==2 and len(data['characters'])==1 and len(data['variables'])==1
    with page.expect_download() as saved:page.locator('#rp').click()
    rpy=folder/'draft.rpy';saved.value.save_as(rpy);assert 'label start:' in rpy.read_text()
    assert not errors,errors;browser.close()
print('OK browser editor: edit scenes, character and state, branch, preview/back, route validation, JSON and RenPy export.')
