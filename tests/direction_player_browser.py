"""Actual local Chromium narrative stage regression; synthetic one-pixel PNG + silent WAV."""
import base64
import os
import shutil
import tempfile
import wave
from pathlib import Path
from playwright.sync_api import sync_playwright

SRC=Path(__file__).resolve().parents[1]/"src"
HTML='''<!doctype html><html><head><meta charset="utf-8"></head><body><main id="player" style="width:600px"></main>
<script src="catalog.js"></script><script src="direction.js"></script><script src="direction-player.js"></script><script>
const P=UGEDirectionPlayer, project={id:"test_project",schemaVersion:1,characters:[],assets:[
{id:"actor",kind:"image",name:"Actor",path:"art/actor.png",status:"approved",notes:""},
{id:"tone",kind:"audio",name:"Tone",path:"audio/tone.wav",status:"approved",notes:""}],
scenes:[{id:"scene_a",pages:[
{id:"page_a",direction:{durationMs:3000},cues:[{id:"show",at:0,type:"sprite.set",slot:"hero",asset:"actor",layer:20,x:0.25,y:1,scale:1,opacity:1},{id:"zoom",at:0,type:"camera.set",x:0.75,y:0.5,zoom:2,durationMs:3000},{id:"play",at:0,type:"audio.play",channel:"bgm",asset:"tone",loop:true,volume:0.6}]},
{id:"page_b",direction:{durationMs:1000},cues:[{id:"move",at:0,type:"sprite.set",slot:"hero",asset:"actor",layer:20,x:0.75,y:1,scale:1,opacity:1,durationMs:1000}]}]}]};
let s=P.enter(project,P.create(project),"page_a"), checkpoint=null;
let player=P.mount(document.getElementById("player"),{project,session:s,onChange:next=>s=next});
</script></body></html>'''

with tempfile.TemporaryDirectory() as td:
    path=Path(td)
    for name in ('catalog.js','direction.js','direction-player.js'):
        shutil.copy(SRC/name,path/name)
    (path/'index.html').write_text(HTML,encoding='utf8')
    media=path/'project'
    (media/'art').mkdir(parents=True)
    (media/'audio').mkdir()
    (media/'art'/'actor.png').write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+hkwAAAABJRU5ErkJggg=='))
    # Test only silence (not a composition), 1-second PCM, browser can decode actual bytes.
    with wave.open(str(media/'audio'/'tone.wav'),'wb') as w:
        w.setparams((1,2,8000,0,'NONE','not compressed'))
        w.writeframes(b'\0\0'*8000)
    with sync_playwright() as pw:
        args=['--no-sandbox']
        exe=os.environ.get('CHROMIUM_PATH')
        browser=pw.chromium.launch(args=args,**({'executable_path':exe} if exe else {}))
        page=browser.new_context(offline=True).new_page()
        errors=[];requests=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r: requests.append(r.url))
        page.goto((path/'index.html').as_uri())
        assert page.locator('[data-slot=hero]').count()==1
        assert page.locator('[data-slot=hero] img').count()==0
        page.get_by_label('敘事演出素材資料夾').set_input_files(str(media))
        page.wait_for_function("document.querySelector('#player').textContent.includes('檔頭核對：2 筆')")
        img=page.locator('[data-slot=hero] img')
        assert img.get_attribute('src').startswith('blob:')
        page.wait_for_function("document.querySelector('[data-slot=hero] img').naturalWidth===1")
        audio=page.locator('audio[data-channel=bgm]')
        page.wait_for_function("document.querySelector('audio[data-channel=bgm]').readyState>=1")
        assert audio.evaluate("(e)=>e.paused")
        page.get_by_role('button',name='啟用本機音訊').click()
        assert audio.evaluate("(e)=>e.paused"),'audio must remain paused until explicit playback'
        page.get_by_role('button',name='播放演出').click()
        page.wait_for_function("player.getSession().timeMs>150 && !document.querySelector('audio[data-channel=bgm]').paused && document.querySelector('audio[data-channel=bgm]').currentTime>0.05")
        page.get_by_role('button',name='暫停演出').click()
        assert audio.evaluate("(e)=>e.paused")
        page.get_by_role('slider',name='敘事演出時間').fill('1500')
        assert 'scale(1.5)' in page.locator('[data-stage-world]').get_attribute('style')
        page.evaluate("checkpoint=P.snapshot(s);player.setSession(P.enter(project,s,'page_b'));")
        assert page.evaluate("P.sample(s).camera.zoom") == 2
        assert page.evaluate("P.sample(s).audio.bgm.elapsedMs") == 3000
        page.get_by_role('slider',name='敘事演出時間').fill('500')
        assert page.evaluate("P.sample(s).sprites[0].x") == 0.5
        assert page.locator('[data-slot=hero] img').get_attribute('src').startswith('blob:'),'asset folder persists across page changes'
        page.evaluate("player.setSession(P.restore(project,checkpoint));")
        assert page.evaluate("P.sample(s).camera.zoom") == 1.5
        assert page.evaluate("P.sample(s).audio.bgm.elapsedMs") == 1500
        page.evaluate("player=P.mount(document.getElementById('player'),{project,session:s,showFileControls:false});")
        assert not page.get_by_label('敘事演出素材資料夾').is_visible()
        assert page.locator('[data-slot=hero] img').count()==1
        page.evaluate("player=P.mount(document.getElementById('player'),{project,session:s,showFileControls:true});")
        page.get_by_role('button',name='卸載本機素材').click()
        assert page.locator('[data-slot=hero] img').count()==0
        assert not audio.get_attribute('src')
        page.evaluate("player.destroy()")
        assert page.locator('#player').inner_text()==''
        assert not errors,errors
        assert all(not url.startswith(('http:','https:')) for url in requests),requests
        browser.close()
print('OK offline narrative stage: explicit folder PNG/WAV decode, user-gated playback, time/scrub, page carry, snapshot rollback, unload, no HTTP requests.')
