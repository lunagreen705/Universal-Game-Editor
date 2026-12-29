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
    page.locator('#addAsset').click()
    page.locator('#assets label').filter(has_text='專案相對路徑').locator('input').fill('assets/test.png');page.locator('#assets label').filter(has_text='專案相對路徑').locator('input').press('Tab')
    page.locator('#assets label').filter(has_text='審核狀態').locator('select').select_option('approved')
    page.locator('#addTable').click();page.locator('#tables').get_by_role('button',name='新增文字欄位').click();page.locator('#tables').get_by_role('button',name='新增資料列').click()
    with page.expect_download() as saved:page.locator('#save').click()
    catfile=folder/'catalog.json';saved.value.save_as(catfile);data=json.loads(catfile.read_text());assert data['assets'][0]['status']=='approved' and len(data['tables'][0]['columns'])==1 and len(data['tables'][0]['rows'])==1
    assert '結構有效' in page.locator('#report').inner_text() or '空白台詞' in page.locator('#report').inner_text()
    page.on('dialog',lambda d:d.accept())
    page.locator('#file').set_input_files(str(catfile));page.wait_for_function("document.querySelector('#assets input').value === '新素材'")
    assert page.locator('#assets select').last.input_value()=='approved'
    assert not errors,errors;browser.close()
print('OK browser editor: edit scenes, character and state, branch, preview/back, route validation, JSON and RenPy export.')
