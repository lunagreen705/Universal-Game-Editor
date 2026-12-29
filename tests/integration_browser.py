"""End-to-end authoring across integrated modules, including generated offline player."""
import os,json,tempfile,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    ctx=b.new_context(offline=True,accept_downloads=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto((root/'index.html').as_uri())
    page.locator('#title').fill('Integrated author project');page.locator('#title').press('Tab')
    page.locator('#addScene').click();scene2=page.locator('#sceneId').inner_text()
    page.locator('#sceneTitle').fill('Second');page.locator('#sceneTitle').press('Tab')
    page.locator('#undo').click();assert page.locator('#sceneTitle').input_value()=='新場次'
    page.locator('#redo').click();assert page.locator('#sceneTitle').input_value()=='Second'
    page.locator('#sceneGraph [role=button]').first.click();assert page.locator('#sceneId').inner_text()!=scene2
    page.locator('#addChoice').click();page.locator('#scan').click();assert '"visited": 2' in page.locator('#report').inner_text()
    with page.expect_download() as x:page.locator('#web').click()
    game=Path(t)/'game.html';x.value.save_as(game);assert 'Integrated author project' in game.read_text(encoding='utf8')
    with page.expect_download() as x:page.locator('#godot').click()
    godot=Path(t)/'godot.zip';x.value.save_as(godot)
    with zipfile.ZipFile(godot) as archive:assert archive.testzip() is None and 'project.godot' in archive.namelist() and 'story.json' in archive.namelist()
    projectid=page.locator('#recoverSelect option').nth(1).get_attribute('value')
    page.reload();page.locator('#recoverSelect').select_option(projectid);page.locator('#recover').click()
    assert page.locator('#title').input_value()=='Integrated author project' and page.locator('#scenes button').count()==2
    page.locator('#direction').get_by_label('演出 cue 類型').select_option('camera.set');page.locator('#direction').get_by_role('button',name='＋演出 cue').click()
    assert page.locator('#direction').get_by_label('演出 cue 1 JSON').count()==1
    page.locator('#start').click();assert page.locator('#storyStage').get_by_role('img',name='敘事演出舞台').count()==1
    page.locator('#storyStage').get_by_role('button',name='完成演出').click()
    page.locator('#play').get_by_role('button',name='下一頁').click();page.locator('#back').click()
    assert page.locator('#storyStage').get_by_label('敘事演出時間').count()==1
    with page.expect_download() as x:page.locator('#save').click()
    draft=Path(t)/'author.json';x.value.save_as(draft);data=json.loads(draft.read_text());assert data['scenes'][0]['pages'][0]['cues'][0]['type']=='camera.set'
    # No source repository files needed: synthetic actual IWT restricted schema.
    source={'schema':1,'title':'Imported synthetic story','entry':'s1','stablePages':True,'scenes':[{'id':'s1','sceneKey':'s_'+'a'*32,'title':'First','lines':[{'speaker':'narrator','text':'Imported example','pageId':'p_'+'b'*32}],'choices':[],'next':''}]}
    legacy=Path(t)/'old.json';legacy.write_text(json.dumps(source),encoding='utf8');page.locator('#legacyFile').set_input_files(str(legacy))
    page.locator('#acceptLegacy').wait_for(state='visible');page.wait_for_function("!document.querySelector('#acceptLegacy').disabled")
    assert page.locator('#title').input_value()=='Integrated author project' # inspect only
    page.locator('#acceptLegacy').click();assert page.locator('#title').input_value()=='Imported synthetic story'
    with page.expect_download() as x:page.locator('#save').click()
    base=Path(t)/'base.json';x.value.save_as(base);candidate=json.loads(base.read_text());candidate['title']='Reviewed change'
    patch=Path(t)/'candidate.json';patch.write_text(json.dumps(candidate),encoding='utf8');page.locator('#reviewFile').set_input_files(str(patch));page.wait_for_function("!document.querySelector('#reviewApply').disabled")
    assert page.locator('#title').input_value()=='Imported synthetic story'
    page.locator('#reviewApply').click();assert page.locator('#title').input_value()=='Reviewed change'
    with page.expect_download() as x:page.locator('#exportLocale').click()
    locale=Path(t)/'locale.json';x.value.save_as(locale);catalog=json.loads(locale.read_text())
    for entry in catalog['entries']:entry['translation']='Translated '+entry['source']
    locale.write_text(json.dumps(catalog),encoding='utf8');page.locator('#localeFile').set_input_files(str(locale));page.wait_for_function("!document.querySelector('#exportLocalized').disabled")
    with page.expect_download() as x:page.locator('#exportLocalized').click()
    localized=Path(t)/'localized.json';x.value.save_as(localized);assert json.loads(localized.read_text())['title']=='Translated Reviewed change' and page.locator('#title').input_value()=='Reviewed change'
    assert not errors,errors
    b.close()
print('OK integration: graph, undo/redo, browser recovery, Web export, direction cue, strict legacy preview and import.')
