"""Author workspace drives every export, including ZIP and supplied real synthetic media."""
import os,json,tempfile,zipfile,struct,zlib
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
    page.locator('#preflightAdapters').click();page.wait_for_function("document.querySelector('#adapterReport').textContent.includes('Unity')")
    result=json.loads(page.locator('#adapterReport').inner_text());assert set(result)=={'Web','RenPy','RenPy Graph','RenPy Graph AV','RenPy Graph AV Audio','Godot','Godot AV','Godot Timed','Godot Timed Audio','Godot Reader','Unity','Unreal'} and all(not x['errors'] for x in result.values()),result
    for i,(button,expected) in enumerate([('godot','project.godot'),('godotTimed','timed_main.gd'),('godotTimedAudio','timed_audio_main.gd'),('godotReader','reader_main.gd'),('unity','ProjectSettings/ProjectVersion.txt'),('unreal','UniversalNarrative.uproject'),('renpyPackage','game/generated.rpy'),('renpyGraph','game/uge_graph_runtime.rpy'),('renpyGraphAV','game/uge_graph_runtime.rpy'),('renpyGraphAVAudio','game/uge_graph_runtime.rpy')]):
        if i==6:
            page.context.close();page=b.new_context(offline=True,accept_downloads=True).new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
        with page.expect_download() as x:page.locator('#'+button).click()
        out=d/(button+'.zip');x.value.save_as(out);assert page.locator('#lastDownload').get_attribute('download')==x.value.suggested_filename
        with zipfile.ZipFile(out) as z:assert expected in z.namelist() and z.testzip() is None,(button,z.namelist())
    # Browser may rate-limit bulk synthetic downloads within one origin.
    # A new offline context exercises the three media exports as a separate workflow.
    page.context.close()
    page=b.new_context(offline=True,accept_downloads=True).new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'index.html').as_uri())
    page.locator('#addAsset').click()
    f=page.locator('#assets label').filter(has_text='專案相對路徑').locator('input');f.fill('art/demo.png');f.press('Tab')
    page.locator('#assets label').filter(has_text='審核狀態').locator('select').select_option('approved')
    page.locator('#direction').get_by_label('演出 cue 類型').select_option('sprite.set')
    page.locator('#direction').get_by_role('button',name='＋演出 cue').click()
    media=d/'media';(media/'art').mkdir(parents=True)
    def chunk(tag,data):return struct.pack('!I',len(data))+tag+data+struct.pack('!I',zlib.crc32(tag+data)&0xffffffff)
    (media/'art'/'demo.png').write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',1,1,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(bytes([0,1,2,3,255])))+chunk(b'IEND',b''))
    page.locator('#projectMedia').set_input_files(str(media))
    with page.expect_download() as x:page.locator('#web').click()
    web=d/'play.html';x.value.save_as(web);player=page.context.new_page();player.goto(web.as_uri());player.wait_for_function("document.querySelector('#world img')?.naturalWidth === 1");player.close()
    with page.expect_download() as x:page.locator('#renpyPackage').click()
    rpy=d/'renpy.zip';x.value.save_as(rpy)
    with zipfile.ZipFile(rpy) as z:assert z.testzip() is None and any('.png' in name for name in z.namelist())
    with page.expect_download() as x:page.locator('#godotAV').click()
    godotav=d/'godot-av.zip';x.value.save_as(godotav)
    with zipfile.ZipFile(godotav) as z:assert 'av_main.gd' in z.namelist() and any('.png' in name for name in z.namelist()) and z.testzip() is None
    assert not errors,errors;b.close()
print('OK author export: twelve adapter preflights, eleven engine ZIP modes, embedded approved image for Web, RenPy and Godot AV.')
