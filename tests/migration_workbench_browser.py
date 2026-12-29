"""Integrated manuscript preview, asset draft adoption and portable route bridge."""
import os,json,tempfile,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
    original=page.locator('#title').input_value()
    text=d/'script.txt';text.write_text('@title Synthetic draft\n@character reader Reader\n@scene opening Opening\n@page p_start\n@speaker reader: Hello.\n@next ending\n@scene ending Ending\nBye.',encoding='utf8')
    page.locator('#manuscriptFile').set_input_files(str(text));page.wait_for_function("!document.querySelector('#adoptManuscript').disabled")
    assert page.locator('#title').input_value()==original and 'Hello.' in page.locator('#manuscriptText').text_content()
    page.locator('#adoptManuscript').click();assert page.locator('#title').input_value()=='Synthetic draft'
    page.locator('#start').click();page.locator('#play').get_by_role('button',name='下一頁').click();page.locator('#play').get_by_role('button',name='繼續').click()
    assert 'Bye.' in page.locator('#play').inner_text()
    with page.expect_download() as x:page.locator('#saveCheckpoint').click()
    cp=d/'cp.json';x.value.save_as(cp)
    assert json.loads(cp.read_text())['position']['scene']=='ending'
    page.locator('#saveEngine').select_option('godot')
    with page.expect_download() as x:page.locator('#engineCheckpoint').click()
    native=d/'godot.json';x.value.save_as(native)
    page.locator('#start').click();assert 'Hello.' in page.locator('#play').inner_text()
    page.locator('#checkpointCurrentGraph').check();page.locator('#checkpointFile').set_input_files(str(native));page.wait_for_function("document.querySelector('#play').textContent.includes('Bye.')")
    page.locator('#back').click();assert '繼續' in page.locator('#play').inner_text()
    # Pure text revision requires explicit review and preserves the old route.
    with page.expect_download() as x:page.locator('#save').click()
    old=d/'old-project.json';x.value.save_as(old)
    page.locator('#scenes button').last.click();textline=page.locator('#pages textarea').first;textline.fill('Revised ending.');textline.press('Tab')
    page.get_by_text('純文字改稿後復原',exact=True).click();page.locator('#oldCheckpointProject').set_input_files(str(old));page.locator('#oldCheckpointSave').set_input_files(str(cp));page.locator('#reviewCheckpoint').click();page.wait_for_function("!document.querySelector('#adoptCheckpointRevision').disabled")
    assert 'Revised ending.' in page.locator('#checkpointReviewReport').text_content()
    page.locator('#adoptCheckpointRevision').click();assert 'Revised ending.' in page.locator('#play').inner_text()
    # Strict Venus audit is read-only and does not replace the manuscript.
    venus={'format':'venus-dream','schemaVersion':1,'version':'3.7.5','content':{'scenes':[{'id':'entry','kind':'main','title':'Entry','speaker':'Guide','text':'Synthetic story','choices':[]}],'systems':{'entry':'entry'}},'project':{'format':'venus-studio-2','id':'test','title':'Synthetic'},'presentation':{}}
    auditfile=d/'venus.json';auditfile.write_text(json.dumps(venus),encoding='utf8');page.locator('#venusFile').set_input_files(str(auditfile));page.wait_for_function("!document.querySelector('#saveVenusAudit').disabled")
    assert page.locator('#title').input_value()=='Synthetic draft'
    with page.expect_download() as x:page.locator('#saveVenusAudit').click()
    report=d/'audit.json';x.value.save_as(report);audit=json.loads(report.read_text());assert audit['ok'] and audit['draft']['adoptable'] is False
    # Asset folder inventory is previewed before adoption, newly added entries are only drafts.
    media=d/'media';(media/'art').mkdir(parents=True);(media/'art'/'demo.png').write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+hkwAAAABJRU5ErkJggg=='))
    page.locator('#projectMedia').set_input_files(str(media));page.locator('#inspectFolderAssets').click();assert 'art/demo.png' in page.locator('#assetCandidates').inner_text() and page.locator('#assets .card').count()==0
    page.locator('#adoptAssetDrafts').click();assert page.locator('#assets .card').count()==1 and page.locator('#assets label').filter(has_text='審核狀態').locator('select').input_value()=='draft'
    assert not errors,errors;b.close()
print('OK migration workbench: manuscript inspect/adopt, neutral and Godot checkpoints, verified rollback, draft-only folder inventory.')
