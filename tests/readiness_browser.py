"""Real offline readiness UI and adapter invocation against a synthetic host."""
import os,tempfile,json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','review.js','graph.js','continuity.js','player-commands.js','character-components.js','package.js','project-archive.js','localization.js','web-adapter.js','renpy.js','readiness.js','readiness-ui.js']
with tempfile.TemporaryDirectory() as td,sync_playwright() as p:
    temp=Path(td);h=temp/'readiness.html'
    h.write_text('<html><meta charset="utf-8"><body><div id="readiness"></div>'+''.join('<script src="'+(root/'src'/n).as_uri()+'"></script>' for n in scripts)+'''
<script>
window.current=UGE.fresh();current.id='fixture';current.title='就緒測試';current.assets=[{...UGECatalog.asset('pic','參照圖'),status:'approved',path:'picture.png'}];current.scenes[0].pages[0].cues=[UGEDirection.preset('sprite.set','cue','pic')];window.selected=false;
window.api=UGEReadinessUI.mount(document.querySelector('#readiness'),{getProject:()=>current,engines:[{id:'web',name:'Web',adapter:UGEWeb},{id:'renpy',name:'RenPy',adapter:UGERenpy}],getMedia:async(project,ids)=>{if(!selected)throw Error('未選擇');return [{id:ids[0],mime:'image/png',bytes:new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])}]}});
</script></body></html>''',encoding='utf-8')
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),args=['--no-sandbox'])
    ctx=browser.new_context(offline=True,accept_downloads=True);page=ctx.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
    page.goto(h.as_uri());generate=page.get_by_role('button',name='產生製作就緒報告')
    generate.click();page.wait_for_function("api.report()?.engines[0].status==='blocked'")
    assert page.evaluate('api.report().sections.media.headerChecked')==0
    page.evaluate('selected=true');generate.click();page.wait_for_function('api.report()?.sections.media.headerChecked===1')
    assert page.evaluate('api.report().engines[0].errors.length')==0
    with page.expect_download() as event:page.get_by_role('button',name='下載就緒報告 JSON').click()
    dest=temp/'report.json';event.value.save_as(dest);r=json.loads(dest.read_text());assert r['sections']['media']['headerChecked']==1
    with page.expect_download() as event:page.get_by_role('button',name='下載就緒報告 Markdown').click()
    dest=temp/'report.md';event.value.save_as(dest);assert '非發行核准' in dest.read_text()
    page.evaluate("current.title='修改中';api.refresh()");assert page.get_by_role('button',name='下載就緒報告 JSON').is_disabled();assert page.evaluate('api.report()') is None
    assert not errors,errors;assert not any(x.startswith(('http:','https:')) for x in requests)
    browser.close()
print('OK offline readiness UI, real Web/RenPy preflight, selected media callback, JSON/Markdown downloads, stale report invalidation.')
