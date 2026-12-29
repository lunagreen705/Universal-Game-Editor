"""Author interaction preview: order-sensitive authored text, rule state, choice and reader."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
    data={'format':'universal-game-project','schemaVersion':1,'id':'synthetic_interaction','title':'Interaction example','entry':'intro','characters':[{'id':'mentor','name':'Mentor'}],'assets':[],'tables':[],'variables':[],
      'scenes':[{'id':'intro','title':'Intro','pages':[{'id':'p_intro','speaker':None,'text':'Base text','effects':[],'cues':[]}],'choices':[{'id':'go','label':'Go','target':'end','when':[],'effects':[],'interactionWhen':[{'kind':'trace','trace':'habit','present':True}]}],'next':None},{'id':'end','title':'End','pages':[{'id':'p_end','speaker':None,'text':'Ending','effects':[],'cues':[]}],'choices':[],'next':None}],
      'events':[{'id':'arrive','name':'Arrive','trigger':{'kind':'scene_enter','target':'intro'},'once':True,'when':[],'effects':[],'interactionActions':[{'type':'trace_add','trace':'habit'},{'type':'collect_evidence','evidence':'map'}]}],
      'interaction':{'flags':[],'tones':[{'id':'warm','name':'Warm','initial':0}],'traces':[{'id':'habit','name':'Habit','character':'mentor','when':[],'effects':[{'tone':'warm','op':'add','value':20}]}],'evidence':[{'id':'map','title':'Map','text':'Known clue','initiallyRevealed':True,'revealWhen':[],'collectWhen':[]}],
      'records':[{'id':'archive','title':'Archive','text':'Private body','tokens':['map'],'when':[],'effects':[]}],'notes':[],'dialogue':[{'page':'p_intro','variants':[{'id':'v_warm','tone':'warm','text':'Authored warm line','when':[{'kind':'trace','trace':'habit','present':True}]}]}]}}
    f=d/'project.json';f.write_text(json.dumps(data),encoding='utf8');page.locator('#file').set_input_files(str(f));page.wait_for_function("document.querySelector('#title').value==='Interaction example'")
    page.locator('#start').click();assert 'Authored warm line' in page.locator('#play').inner_text() and 'Known clue' in page.locator('#play').inner_text() and 'Private body' not in page.locator('#play').inner_text()
    page.locator('#play').get_by_role('button',name='下一頁').click();page.locator('#play').get_by_role('button',name='Go').click()
    assert 'Ending' in page.locator('#play').inner_text()
    page.locator('#back').click();assert 'Go' in page.locator('#play').inner_text()
    page.locator('#interaction').get_by_role('button',name='重置互動試驗').click();page.locator('#interaction').get_by_label('終端查詢詞元').fill('map');page.locator('#interaction').get_by_role('button',name='查詢',exact=True).click()
    assert 'Archive' in page.locator('#interaction .card').last.inner_text() and 'Private body' not in page.locator('#interaction .card').last.inner_text()
    page.locator('#interaction').get_by_label('敘事互動動作 JSON').fill('{"type":"read_record","record":"archive"}');page.locator('#interaction').get_by_role('button',name='執行互動動作').click();assert 'Private body' in page.locator('#interaction .card').last.inner_text()
    page.locator('#startReader').click();page.locator('#readerPreview').get_by_role('button',name='顯示全文',exact=True).click()
    assert 'Authored warm line' in page.locator('#readerPreview [data-reader="text"]').inner_text()
    page.locator('#closeReader').click();assert not page.locator('#readerPreview .uge-reader-preview').count()
    page.locator('#workspaceFocus').select_option('writing');assert page.locator('#interaction').is_hidden();page.locator('#workspaceFocus').select_option('all')
    assert not errors,errors;b.close()
print('OK narrative interactions through authored events, reader variant, gated choices, independent terminal view and workspace focus.')
