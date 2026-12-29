"""Real offline editor, author controls, draft continuity and player route."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda dialog:dialog.accept());page.goto((root/'index.html').as_uri())
    data=page.evaluate("""()=>{const q=UGE.fresh();q.title='Extension test';q.scenes[0].pages[0].text='Hello';q.interaction=UGEInteraction.empty();q.rpg=UGERPG.empty();return q;}""")
    f=d/'project.json';f.write_text(json.dumps(data),encoding='utf8');page.locator('#file').set_input_files(str(f));page.wait_for_function("document.querySelector('#title').value==='Extension test'")
    page.locator('#progression').get_by_role('button',name='啟用成長規則').click()
    assert 'classes' in page.locator('#progression textarea').input_value()
    page.locator('#continuity').get_by_role('button',name='啟用連貫性檢核').click()
    page.locator('#continuity').get_by_role('button',name='驗證全路線與作者要求').click()
    assert '"complete": true' in page.locator('#continuity pre').last.inner_text()
    with page.expect_download() as dl:page.locator('#runtimeCopy').click()
    out=d/'runtime.json';dl.value.save_as(out);assert 'continuity' not in json.loads(out.read_text(encoding='utf8'))
    page.locator('#continuity').get_by_role('button',name='停用連貫性檢核').click()
    q=page.locator('#playerCommands');q.get_by_role('button',name='啟用玩家指令權限').click()
    q.get_by_label('search',exact=True).check();q.get_by_role('button',name='儲存此頁權限').click()
    q.get_by_role('button',name='開始／重啟').click()
    q.get_by_label('玩家指令 JSON').fill('{"type":"interaction","action":{"type":"search","query":"map"}}')
    q.get_by_role('button',name='執行授權指令').click()
    q.get_by_role('button',name='產生試玩存檔').click()
    state=json.loads(q.get_by_label('玩家測試存檔').input_value());assert state['route'][0]['action']['query']=='map'
    q.get_by_role('button',name='回退一個命令').click();q.get_by_role('button',name='重播試玩存檔').click()
    assert not errors,errors;b.close()
print('OK offline author extensions: progression, continuity evidence and explicit runtime copy, player command permission/replay.')
