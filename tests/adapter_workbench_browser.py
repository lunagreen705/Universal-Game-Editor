"""Author workspace drives every export, including ZIP and supplied real synthetic media."""
import os,json,tempfile,zipfile,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
    page.locator('#preflightAdapters').click();page.wait_for_function("document.querySelector('#adapterReport').textContent.includes('Unity')")
    result=json.loads(page.locator('#adapterReport').inner_text());assert set(result)=={'Web','RenPy','Godot','Unity','Unreal'} and all(not x['errors'] for x in result.values()),result
    for button,expected in [('godot','project.godot'),('unity','ProjectSettings/ProjectVersion.txt'),('unreal','UniversalNarrative.uproject'),('renpyPackage','game/generated.rpy')]:
        with page.expect_download() as x:page.locator('#'+button).click()
        out=d/(button+'.zip');x.value.save_as(out)
        with zipfile.ZipFile(out) as z:assert expected in z.namelist() and z.testzip() is None,(button,z.namelist())
    page.locator('#addAsset').click()
    f=page.locator('#assets label').filter(has_text='專案相對路徑').locator('input');f.fill('art/demo.png');f.press('Tab')
    page.locator('#assets label').filter(has_text='審核狀態').locator('select').select_option('approved')
    page.locator('#direction').get_by_label('演出 cue 類型').select_option('sprite.set')
    page.locator('#direction').get_by_role('button',name='＋演出 cue').click()
    media=d/'media';(media/'art').mkdir(parents=True)
    (media/'art'/'demo.png').write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+hkwAAAABJRU5ErkJggg=='))
    page.locator('#projectMedia').set_input_files(str(media))
    with page.expect_download() as x:page.locator('#web').click()
    web=d/'play.html';x.value.save_as(web);player=page.context.new_page();player.goto(web.as_uri());player.wait_for_function("document.querySelector('#world img')?.naturalWidth === 1");player.close()
    with page.expect_download() as x:page.locator('#renpyPackage').click()
    rpy=d/'renpy.zip';x.value.save_as(rpy)
    with zipfile.ZipFile(rpy) as z:assert z.testzip() is None and any('.png' in name for name in z.namelist())
    assert not errors,errors;b.close()
print('OK author export: five adapter preflights, four ZIP projects, embedded approved image for Web and RenPy.')
