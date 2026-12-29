"""Real offline visual authoring and deterministic event regression."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto((root/'index.html').as_uri());page.locator('#addInt').click()
    var=page.locator('#variables small').first.inner_text();page.locator('#addEvent').click()
    page.locator('#events').get_by_role('button',name='＋效果規則').click()
    page.locator('#events .rules-visual').last.get_by_label('運算').select_option('add')
    n=page.locator('#events .rules-visual').last.get_by_label('整數值');n.fill('5');n.press('Tab')
    effects=page.locator('#events label').filter(has_text='事件效果 JSON').locator('textarea')
    assert json.loads(effects.input_value())==[{'variable':var,'op':'add','value':5}]
    page.locator('#start').click();assert '"'+var+'": 5' in page.locator('#play').inner_text();assert 'event_' in page.locator('#play').inner_text()
    page.locator('#play').get_by_role('button',name='下一頁').click();page.locator('#back').click();assert '"'+var+'": 5' in page.locator('#play').inner_text()
    page.locator('#addTable').click();page.locator('#tables').get_by_role('button',name='＋欄位').click()
    page.locator('#tables label').filter(has_text='欄位名稱').locator('input').fill('名稱');page.locator('#tables label').filter(has_text='欄位名稱').locator('input').press('Tab')
    page.locator('#tables').get_by_role('button',name='＋資料列').click()
    cell=page.locator('#tables details').nth(1).locator('label').filter(has_text='名稱').locator('input');cell.fill('Sample');cell.press('Tab')
    with page.expect_download() as saved:page.locator('#save').click()
    file=Path(t)/'sample.json';saved.value.save_as(file);d=json.loads(file.read_text());cid=d['tables'][0]['columns'][0]['id'];assert d['tables'][0]['rows'][0]['values'][cid]=='Sample' and d['events'][0]['effects'][0]['value']==5
    page.locator('#rpg').get_by_role('button',name='啟用 RPG 模組').click()
    page.locator('#rpg').get_by_role('button',name='重置試玩').click()
    page.locator('#rpg').get_by_role('button',name='執行 RPG 動作').click()
    assert '"time": 30' in page.locator('#rpg').inner_text()
    page.locator('#rpg').get_by_role('button',name='撤回 RPG 動作').click()
    assert '"time": 0' in page.locator('#rpg').inner_text()
    assert not errors,errors;b.close()
print('OK offline workbench: event author and replay, int variable, visual table edit, JSON contents.')
