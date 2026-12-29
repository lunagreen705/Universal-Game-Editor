"""Integrated offline 0.12 dynamic checkpoint bridge and author windows."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda dialog:dialog.accept());page.goto((root/'index.html').as_uri())
    data=page.evaluate("""()=>{const q=UGE.fresh();q.title='Dynamic project';q.interaction=UGEInteraction.empty();q.playerCommands={schemaVersion:1,pages:[{page:q.scenes[0].pages[0].id,actions:['search']}]};const s=UGEPlayerCommands.create(q);s.execute({type:'interaction',action:{type:'search',query:'literal Æ'}});return {q,save:s.serialize()};}""")
    f=d/'project.json';f.write_text(json.dumps(data['q']),encoding='utf8');page.locator('#file').set_input_files(str(f));page.wait_for_function("document.querySelector('#title').value==='Dynamic project'")
    assert page.locator('#projectArchive').is_visible() and page.locator('#previewIWTRules').is_visible()
    sf=d/'player.json';sf.write_text(data['save'],encoding='utf8')
    page.locator('#dynamicSaveFile').set_input_files(str(sf));page.locator('#dynamicSaveSource').select_option('player');page.locator('#verifyDynamicSave').click()
    page.wait_for_function("document.querySelector('#dynamicSaveReport').textContent.includes('steps')")
    assert json.loads(page.locator('#dynamicSaveReport').inner_text())['steps']==1
    page.locator('#bindDynamicWeb').click()
    page.wait_for_function("!document.querySelector('#exportDynamicWeb').disabled")
    with page.expect_download() as dl:page.locator('#exportDynamicWeb').click()
    out=d/'web.json';dl.value.save_as(out);save=json.loads(out.read_text(encoding='utf8'));assert save['route'][0]['action']['query']=='literal Æ'
    with page.expect_download() as dl:page.locator('#exportDynamicNeutral').click()
    cp=d/'neutral.json';dl.value.save_as(cp);assert json.loads(cp.read_text(encoding='utf8'))['schemaVersion']==2
    page.locator('#dynamicSaveFile').set_input_files(str(cp));page.locator('#dynamicSaveSource').select_option('neutral');page.locator('#verifyDynamicSave').click()
    page.wait_for_function("!document.querySelector('#exportDynamicPlayer').disabled")
    with page.expect_download() as dl:page.locator('#exportDynamicPlayer').click()
    output=d/'player2.json';dl.value.save_as(output);assert json.loads(output.read_text(encoding='utf8'))['route'][0]['action']['query']=='literal Æ'
    assert not errors,errors;b.close()
print('OK integrated 0.12 exact dynamic checkpoint player → neutral → Web and independent player bridge; archive and IWT tools mounted.')
