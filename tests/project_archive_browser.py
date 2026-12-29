"""Actual offline project archive author UI, no source game data."""
import os, tempfile, json, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','review.js','package.js','project-archive.js','project-archive-ui.js']
with tempfile.TemporaryDirectory() as td,sync_playwright() as p:
    temp=Path(td); h=temp/'archive.html'
    h.write_text('<html><meta charset="utf-8"><body><div id="archive"></div>'+''.join('<script src="'+(root/'src'/n).as_uri()+'"></script>' for n in scripts)+'''
<script>
window.current=UGE.fresh();current.id='fixture';current.title='離線作品';
current.assets=[{...UGECatalog.asset('pic','圖'),status:'approved',path:'pictures/畫.png'}];
window.api=UGEProjectArchiveUI.mount(document.querySelector('#archive'),{getProject:()=>current});
</script></body></html>''',encoding='utf-8')
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),args=['--no-sandbox'])
    ctx=browser.new_context(offline=True,accept_downloads=True);page=ctx.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url));page.on('dialog',lambda d:d.accept())
    page.goto(h.as_uri()); png=b'\x89PNG\r\n\x1a\n\0\1';image=temp/'畫.png';image.write_bytes(png)
    page.get_by_label('選取素材 pic').set_input_files(str(image));assert page.evaluate('api.summary().selected')==1
    with page.expect_download() as event: page.get_by_role('button',name='下載作者專案 ZIP').click()
    archive=temp/'package.zip';event.value.save_as(archive)
    with zipfile.ZipFile(archive) as z:
        assert z.read('media/pictures/畫.png')==png
        m=json.loads(z.read('manifest.json'));assert m['project']['id']=='fixture'
    page.evaluate("current.title='獨立未寫入'")
    page.get_by_label('驗證作者專案 ZIP').set_input_files(str(archive));page.wait_for_function('api.summary().candidate?.media===1')
    assert page.evaluate('current.title')=='獨立未寫入'
    with page.expect_download() as event: page.get_by_role('button',name='下載候選專案 JSON').click()
    result=temp/'candidate.json';event.value.save_as(result);assert json.loads(result.read_text())['title']=='離線作品'
    with page.expect_download() as event: page.get_by_role('button',name='下載 pic').click()
    result=temp/'candidate.png';event.value.save_as(result);assert result.read_bytes()==png
    page.get_by_role('button',name='重新檢視核准素材').click();assert page.evaluate('api.summary().selected')==0
    broken=temp/'broken.zip';broken.write_bytes(b'bad');page.get_by_label('驗證作者專案 ZIP').set_input_files(str(broken));page.wait_for_function("document.querySelector('[role=status]').textContent.includes('ZIP')")
    assert page.evaluate('api.summary().candidate') is None
    assert not errors,errors;assert not any(x.startswith(('http:','https:')) for x in requests)
    browser.close()
print('OK offline local archive selection, valid ZIP download, exact independent candidate and stale project invalidation.')
