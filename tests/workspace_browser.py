"""Real offline workspace UI against a synthetic host; parent owns dirty switch approval."""
import json
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','review.js','history.js','workspace.js','workspace-ui.js']
with tempfile.TemporaryDirectory() as td,sync_playwright() as p:
    temp=Path(td); harness=temp/'workspace.html'
    harness.write_text('<html><head><meta charset="utf-8"></head><body><div id="ws"></div>'+''.join('<script src="'+(root/'src'/name).as_uri()+'"></script>' for name in scripts)+'''
<script>
window.fixture=(id,title)=>{const p=UGE.fresh();p.id=id;p.title=title;return p;};
window.current=fixture('first','作品一');window.openAllowed=false;window.attempts=0;window.opened=null;
window.api=UGEWorkspaceUI.mount(document.querySelector('#ws'),{storage:localStorage,namespace:'workspace-browser-test',getProject:()=>current,onOpen:(project,journal,metadata)=>{attempts++;if(!openAllowed)return false;current=project;opened={journal,metadata};return true;}});
</script></body></html>''',encoding='utf-8')
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),args=['--no-sandbox'])
    ctx=browser.new_context(offline=True,accept_downloads=True);page=ctx.new_page();errors=[];requests=[];decisions=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
    def dialog(d):
        assert decisions,'unexpected confirm '+d.message
        (d.accept if decisions.pop(0) else d.dismiss)()
    page.on('dialog',dialog)
    page.goto(harness.as_uri())
    ws=page.locator('#ws');register=ws.get_by_role('button',name='註冊目前專案')
    register.click();assert page.evaluate('api.manager().list().length')==1
    page.evaluate("current=fixture('second','作品二')");register.click();assert page.evaluate('api.manager().list().length')==2
    # Conflict registration needs explicit replacement.
    page.evaluate("current=UGE.clone(api.manager().open('first').project);current.title='修改版本'")
    decisions.append(False);register.click();assert page.evaluate("api.manager().open('first').project.title")=='作品一'
    decisions.append(True);register.click();assert page.evaluate("api.manager().open('first').project.title")=='修改版本'
    # Parent callback handles dirty warning / cancellation; workspace never switches by itself.
    ws.get_by_role('button',name='開啟 作品二').click();page.wait_for_function('attempts===1');assert page.evaluate('current.id')=='first'
    page.evaluate('openAllowed=true');ws.get_by_role('button',name='開啟 作品二').click();page.wait_for_function("current.id==='second'")
    assert page.evaluate('api.manager().list().length')==2
    # Persistence through reload and a real download.
    page.reload();assert page.evaluate('api.manager().list().length')==2
    with page.expect_download() as d: ws.get_by_role('button',name='匯出全部工作區').click()
    d.value.save_as(temp/'export.json');bundle=json.loads((temp/'export.json').read_text(encoding='utf-8'));assert len(bundle['projects'])==2
    # Independent incoming package: one conflict and one new project. Inspection alone is no write.
    incoming=page.evaluate("""()=>{const m=UGEWorkspace.create();const conflict=fixture('first','外來版本'),fresh=fixture('third','作品三');m.register(conflict);m.register(fresh);return m.exportBundle();}""")
    incoming_path=temp/'incoming.json';incoming_path.write_text(json.dumps(incoming,ensure_ascii=False),encoding='utf-8')
    before=page.evaluate('api.manager().summary().fingerprint')
    ws.get_by_label('檢視工作區封包 JSON').set_input_files(str(incoming_path));page.wait_for_function("document.querySelector('[data-restore-id=third]')")
    assert page.evaluate('api.manager().summary().fingerprint')==before
    assert not page.locator('[data-restore-id=first]').is_checked()
    page.locator('[data-restore-id=third]').check();decisions.append(True)
    ws.get_by_role('button',name='核准選取並復原工作區').click();page.wait_for_function('api.manager().list().length===3')
    assert page.evaluate("api.manager().open('first').project.title")=='修改版本';assert page.evaluate('current.title')=='作品一'
    # Explicit replacement only after both checkbox and confirmation.
    ws.get_by_label('檢視工作區封包 JSON').set_input_files(str(incoming_path));page.wait_for_function("document.querySelector('[data-restore-id=first]')")
    page.locator('[data-restore-id=first]').check();decisions.append(False);ws.get_by_role('button',name='核准選取並復原工作區').click()
    assert page.evaluate("api.manager().open('first').project.title")=='修改版本'
    decisions.append(True);ws.get_by_role('button',name='核准選取並復原工作區').click();page.wait_for_function("api.manager().open('first').project.title==='外來版本'")
    assert page.evaluate('current.title')=='作品一'
    decisions.append(False);ws.get_by_role('button',name='移除登錄 作品三').click();assert page.evaluate('api.manager().list().length')==3
    decisions.append(True);ws.get_by_role('button',name='移除登錄 作品三').click();assert page.evaluate('api.manager().list().length')==2
    # Register a selected JSON file separately from current-project switching.
    file_project=page.evaluate("fixture('fourth','作品四')");fp=temp/'project.json';fp.write_text(json.dumps(file_project,ensure_ascii=False),encoding='utf-8')
    ws.get_by_label('註冊本機專案 JSON').set_input_files(str(fp));page.wait_for_function('api.manager().list().some(x=>x.id==="fourth")')
    assert page.evaluate('current.id')=='first'
    assert not errors,errors;assert not decisions;assert not any(url.startswith(('http:','https:')) for url in requests),requests
    browser.close()
print('OK real offline workspace registration, persistent reload, bundle preview/selection, protected replacement, delegated switch and removal.')
