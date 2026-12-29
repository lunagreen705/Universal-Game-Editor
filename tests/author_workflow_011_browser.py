"""Integrated offline 0.11 author workbench, selected locale, workspace and component copy."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda dialog:dialog.accept());page.goto((root/'index.html').as_uri())
    project=page.evaluate("""()=>{const q=UGE.fresh();q.title='Workspace One';q.characters=[{id:'hero',name:'Hero'}];q.rpg=UGERPG.empty();return q;}""")
    fixture=d/'project.json';fixture.write_text(json.dumps(project),encoding='utf8')
    page.locator('#file').set_input_files(str(fixture));page.wait_for_function("document.querySelector('#title').value==='Workspace One'")
    assert page.locator('#worldMap').is_visible()
    page.locator('#characterComponents').get_by_role('button',name='建立角色組件清冊').click()
    with page.expect_download() as dl:page.locator('#componentRuntimeCopy').click()
    out=d/'runtime.json';dl.value.save_as(out);runtime=json.loads(out.read_text(encoding='utf8'));assert runtime['id']==project['id'] and 'characterComponents' not in runtime
    # Register explicit current snapshot and switch to another new project; reopen without author data loss.
    wm=page.locator('#workspaceManager');wm.get_by_role('button',name='註冊目前專案').click()
    assert 'Workspace One' in wm.inner_text()
    page.locator('#new').click();assert page.locator('#title').input_value()!='Workspace One'
    wm.get_by_role('button',name='開啟 Workspace One',exact=True).first.click()
    assert page.locator('#title').input_value()=='Workspace One'
    # Use the separately exported runtime copy for Web and approve a full locale.
    page.locator('#file').set_input_files(str(out));page.wait_for_function("document.querySelector('#title').value==='Workspace One'")
    catalog=page.evaluate("(q)=>{const c=UGELocalization.exportCatalog(q,{sourceLocale:'zh-TW',targetLocale:'en'});for(const e of c.entries)e.translation='EN '+e.source;return c;}",runtime)
    lf=d/'locale.json';lf.write_text(json.dumps(catalog),encoding='utf8')
    page.locator('#localeFile').set_input_files(str(lf))
    page.locator('#approveWebLocale').click()
    assert 'en' in page.locator('#webLocaleStatus').inner_text()
    with page.expect_download() as dl:page.locator('#web').click()
    html=d/'game.html';dl.value.save_as(html);reader=page.context.new_page();reader.goto(html.as_uri())
    reader.locator('#reader-locale').select_option('en')
    assert 'EN ' in reader.locator('body').inner_text()
    reader.close();assert not errors,errors;b.close()
print('OK integrated 0.11 workspace switching, explicit component runtime copy, world map, approved locale Web export.')
