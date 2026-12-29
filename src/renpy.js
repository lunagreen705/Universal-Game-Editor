(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGERenpy=api;})(globalThis,function(C,D){
'use strict';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function py(x){
 if(x===null)return 'None';if(typeof x==='boolean')return x?'True':'False';if(typeof x==='string'||typeof x==='number')return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(py).join(', ')+']';
 if(plain(x))return '{'+Object.keys(x).map(k=>py(k)+': '+py(x[k])).join(', ')+'}';
 throw Error('Python 資料格式不支援');
}
const q=s=>JSON.stringify(s.replace(/\[/g,'[[').replace(/\{/g,'{{'));
const MIME={png:['image/png'],jpg:['image/jpeg'],jpeg:['image/jpeg'],webp:['image/webp'],wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],ogg:['audio/ogg','application/ogg'],mp3:['audio/mpeg','audio/mp3']};
const MAX_MEDIA=32*1024*1024,MAX_IMAGE=8*1024*1024,MAX_AUDIO=16*1024*1024,DIRECTION_TICK_MS=50;
const bytesOf=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):null;
function neededMedia(p){return [...new Set(p.scenes.flatMap(s=>s.pages.flatMap(pg=>pg.cues.filter(c=>c.type==='sprite.set'||c.type==='audio.play').map(c=>c.asset))))].sort();}
function mediaCheck(p,options={}){
 const errors=[],warnings=[],normalized=[];
 const media=plain(options)?options.media??[]:null;
 if(!plain(options)||Object.keys(options).some(k=>k!=='media')||!Array.isArray(media))return {errors:['Ren’Py 素材選項必須為 {media:[{id,mime,bytes}]}。'],warnings,normalized};
 const required=neededMedia(p),need=new Set(required),entries=new Set(),assets=new Map(p.assets.map(a=>[a.id,a]));
 let total=0;
 for(const a of p.assets)if(!need.has(a.id))warnings.push('未被演出引用的素材保留於作者清冊、不打包：'+a.id);
 for(const id of required){const a=assets.get(id),ext=a?.path?.toLowerCase().split('.').pop();if(!a||!MIME[ext])errors.push('Ren’Py 素材格式尚不支援：'+id+'（限 PNG/JPEG/WebP、WAV/OGG/MP3）');}
 for(const m of media){
  if(!plain(m)||Object.keys(m).some(k=>!['id','mime','bytes'].includes(k))||typeof m.id!=='string'||typeof m.mime!=='string'){errors.push('Ren’Py 素材項目格式錯誤。');continue;}
  if(entries.has(m.id)){errors.push('重複供應 Ren’Py 素材：'+m.id);continue;}entries.add(m.id);
  if(!need.has(m.id)){errors.push('不應供應未引用的素材：'+m.id);continue;}
  const a=assets.get(m.id),bytes=bytesOf(m.bytes),ext=a?.path?.toLowerCase().split('.').pop(),mime=m.mime.toLowerCase();
  if(!a||!D.safeMediaPath(a.path,a.kind)||a.status!=='approved'||!MIME[ext]){errors.push('Ren’Py 素材未核准或格式不支援：'+m.id);continue;}
  if(!bytes||bytes.byteLength<12||bytes.byteLength>(a.kind==='image'?MAX_IMAGE:MAX_AUDIO)){errors.push('Ren’Py 素材空白、位元組或大小無效：'+m.id);continue;}
  total+=bytes.byteLength;if(total>MAX_MEDIA)continue;
  if(!MIME[ext].includes(mime)||!D.signatureMatches(a.path,bytes.subarray(0,64))){errors.push('Ren’Py 素材 MIME／檔頭與格式不合：'+m.id);continue;}
  // Only canonical adapter-controlled safe output names. Never preserve arbitrary input paths.
  normalized.push({id:m.id,mime:MIME[ext][0],path:'uge_media/'+m.id+'.'+ext,bytes:new Uint8Array(bytes)});
 }
 for(const id of required)if(!entries.has(id))errors.push('缺少 Ren’Py 核准素材實檔：'+id);
 if(total>MAX_MEDIA)errors.push('Ren’Py 素材總大小超過 32 MiB。');
 normalized.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {errors,warnings,normalized};
}
function preflight(p,options={}){
 let errors=[],warnings=[];
 try{const v=C.validate(p);errors=[...v.errors];warnings=[...v.warnings];}catch{errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 if(p.rpg!=null||p.rpgSeed!==undefined||p.events?.some(e=>e.rpgActions?.length))errors.push('此 Ren’Py 輸出器尚不支援 RPG 模組。');
 if(p.tables.length)errors.push('此 Ren’Py 輸出器尚不支援資料表。');
 function exact(obj,keys,label){if(!plain(obj)||Object.keys(obj).some(k=>!keys.includes(k)))errors.push('Ren’Py 輸出尚不支援額外欄位：'+label);}
 const rules=(arr,where)=>arr.forEach(r=>exact(r,['variable','op','value'],where));
 exact(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events'],'專案');
 for(const a of p.assets)exact(a,['id','name','kind','path','status','notes'],'素材 '+a.id);
 for(const c of p.characters)exact(c,['id','name'],'角色 '+c.id);
 for(const v of p.variables)exact(v,['id','name','initial','type',...(v.type==='int'?['min','max']:v.type==='enum'?['options']:[])],'變數 '+v.id);
 for(const s of p.scenes){
  exact(s,['id','title','pages','choices','next'],'場次 '+s.id);
  for(const pg of s.pages){
   exact(pg,['id','speaker','text','effects','cues','direction'],'頁 '+pg.id);rules(pg.effects,'頁 '+pg.id);
   if(pg.direction!==undefined&&pg.direction.durationMs%DIRECTION_TICK_MS!==0)errors.push('Ren’Py 原生頁時長必須為 50ms 的整數倍：'+pg.id);
   for(const c of pg.cues){
    if(c.type.startsWith('audio.')&&(c.at!==0||(c.durationMs??0)!==0))errors.push('Ren’Py 尚不支援延時音軌或音量內插，請改匯出 Web：'+c.id);
    else if(c.at%DIRECTION_TICK_MS!==0||(c.durationMs??0)%DIRECTION_TICK_MS!==0)errors.push('Ren’Py 原生視覺 cue 時間及內插須為 50ms 的整數倍，請改匯出 Web：'+c.id);
   }
  }
  for(const c of s.choices){exact(c,['id','label','target','when','effects'],'選項 '+c.id);rules(c.when,c.id);rules(c.effects,c.id);}
 }
 for(const e of p.events||[]){exact(e,['id','name','trigger','once','when','effects'],'事件 '+e.id);exact(e.trigger,['kind','target'],'事件觸發 '+e.id);rules(e.when,e.id);rules(e.effects,e.id);}
 if(!errors.length){const m=mediaCheck(p,options);errors.push(...m.errors);warnings.push(...m.warnings);}
 if(hasDirection(p)){warnings.push('Ren’Py 以 50ms 邏輯步進取樣視覺演出；原生顯示時序受實機更新率影響，畫面 fit 與像素捨入依引擎。');if(p.scenes.some(s=>s.pages.some(pg=>pg.cues.some(c=>c.type.startsWith('audio.')))))warnings.push('Ren’Py 音軌依原生閱讀實時與存讀行為播放，未承諾 Web 預覽的毫秒音訊位置；精準同步請使用 Web。');}
 if(!errors.length){const scan=C.scan(p);errors.push(...scan.errors);if(scan.truncated||scan.dead.length)errors.push('尚有死路或路線未完成驗證');}
 return {errors,warnings};
}
const hasDirection=p=>p.scenes.some(s=>s.pages.some(pg=>pg.cues.length||pg.direction!==undefined));
const timedPage=pg=>pg.direction!==undefined||pg.cues.some(c=>c.at>0||(c.durationMs??0)>0);
const pageDuration=pg=>pg.direction?.durationMs??Math.max(1000,...pg.cues.map(c=>c.at+(c.durationMs??0)));
function narrative(p,withDirection=false){
 const out=['# Universal Game Editor: isolated draft (not production integration).'];
 for(const c of p.characters)out.push('define uge_'+c.id+' = Character('+q(c.name)+')');
 out.push('default uge_state = {}','default uge_fired = []');
 if(withDirection)out.push('default uge_direction_state = None','default uge_direction_timeline = None','default uge_direction_time_ms = 0');
 out.push('label start:','    $ uge_state = '+('{'+p.variables.map(v=>py(v.id)+': '+py(v.initial)).join(', ')+'}'),'    $ uge_fired = []');
 if(withDirection)out.push('    $ uge_direction_state = uge_initial_direction()','    $ uge_direction_timeline = None','    $ uge_direction_time_ms = 0','    $ uge_stop_direction_audio()','    show screen uge_direction_stage');
 out.push('    jump uge_scene_'+p.entry);
 const effects=(arr,indent)=>{for(const r of arr){const v=p.variables.find(v=>v.id===r.variable),slot='uge_state['+py(r.variable)+']';out.push(indent+'$ uge_state = dict(uge_state, **{'+py(r.variable)+': '+(r.op==='set'?py(r.value):'min('+v.max+', max('+v.min+', '+slot+' + ('+r.value+')))')+'})');}};
 const cond=arr=>arr.map(r=>'uge_state['+py(r.variable)+'] '+({eq:'==',ne:'!=',lt:'<',lte:'<=',gt:'>',gte:'>='})[r.op]+' '+py(r.value)).join(' and ')||'True';
 function events(kind,target,indent){for(const e of p.events||[]){if(e.trigger.kind!==kind||e.trigger.target!==target)continue;
  const check=(e.once?py(e.id)+' not in uge_fired and ':'')+'('+cond(e.when)+')';
  out.push(indent+'if '+check+':');effects(e.effects,indent+'    ');
  if(e.once)out.push(indent+'    $ uge_fired = sorted(uge_fired + ['+py(e.id)+'])');
  else if(!e.effects.length)out.push(indent+'    pass');
 }}
 for(const s of p.scenes){out.push('','label uge_scene_'+s.id+':');events('scene_enter',s.id,'    ');
  for(const pg of s.pages){
   effects(pg.effects,'    ');events('page_enter',pg.id,'    ');
   if(withDirection&&timedPage(pg)){
    out.push('    $ uge_direction_timeline = uge_prepare_timeline(uge_direction_state, '+py(pg.cues)+', '+pageDuration(pg)+')','    $ uge_direction_time_ms = 0','    $ uge_direction_state = uge_sample_timeline(uge_direction_timeline, 0)','    $ renpy.retain_after_load()');
   }else if(withDirection&&pg.cues.length)out.push('    $ uge_direction_state = uge_apply_direction(uge_direction_state, '+py(pg.cues)+')');
   out.push('    '+(pg.speaker?'uge_'+pg.speaker+' ':'')+q(pg.text));
   if(withDirection&&timedPage(pg))out.push('    $ uge_finish_direction()');
  }
  if(s.choices.length){out.push('    menu:');for(const c of s.choices){out.push('        '+q(c.label)+' if '+cond(c.when)+':');effects(c.effects,'            ');events('choice',c.id,'            ');out.push('            jump uge_scene_'+c.target);}}
  else if(s.next)out.push('    jump uge_scene_'+s.next);
  else{if(withDirection)out.push('    $ uge_stop_direction_audio()','    hide screen uge_direction_stage');out.push('    return');}
 }
 return out.join('\n')+'\n';
}
// Legacy single .rpy cannot carry required files or the stage implementation.
function compile(p){
 if(p?.assets?.length||p?.tables?.length||p?.scenes?.some(s=>s?.pages?.some(pg=>pg?.cues?.length||pg?.direction!==undefined)))throw Error('Ren’Py 單一 RPY 尚不支援素材、資料表、演出 cue；請使用獨立專案 ZIP（支援的演出子集）。');
 const v=preflight(p);if(v.errors.length)throw Error(v.errors.join('；'));return narrative(p,false);
}
const DIRECTION_RPY=`# Fixed adapter runtime: all authored values are validated literal data.
init python:
    for channel, mixer in (("bgm", "music"), ("ambience", "music"), ("sfx", "sfx"), ("voice", "voice")):
        renpy.music.register_channel("uge_" + channel, mixer, loop=False)

    def uge_initial_direction():
        return {"sprites": [], "camera": {"x": 0.5, "y": 0.5, "zoom": 1}, "audio": {ch: {"asset": None, "volume": 1, "loop": False} for ch in ("bgm", "ambience", "sfx", "voice")}, "transition": None}

    def uge_stop_direction_audio():
        for ch in ("bgm", "ambience", "sfx", "voice"):
            renpy.music.stop(channel="uge_" + ch, fadeout=0)
            renpy.music.set_volume(1, channel="uge_" + ch, delay=0)

    def uge_apply_direction(previous, cues):
        # Fresh values on every application: the store's old stage survives rollback.
        sprites = {s["slot"]: dict(s) for s in previous["sprites"]}
        camera = dict(previous["camera"])
        audio = {ch: dict(track) for ch, track in previous["audio"].items()}
        for cue in cues:
            kind = cue["type"]
            if kind == "sprite.set":
                sprites[cue["slot"]] = {k: cue[k] for k in ("slot", "asset", "layer", "x", "y", "scale", "opacity")}
                sprites[cue["slot"]]["role"] = cue.get("role")
                sprites[cue["slot"]]["character"] = cue.get("character")
            elif kind == "sprite.remove":
                sprites.pop(cue["slot"], None)
            elif kind == "camera.set":
                camera = {k: cue[k] for k in ("x", "y", "zoom")}
            elif kind == "audio.play":
                ch = cue["channel"]
                audio[ch] = {"asset": cue["asset"], "volume": cue["volume"], "loop": cue["loop"]}
                renpy.music.set_volume(cue["volume"], channel="uge_" + ch, delay=0)
                renpy.music.play(uge_media[cue["asset"]], channel="uge_" + ch, loop=cue["loop"], fadeout=0, fadein=0, if_changed=False)
            elif kind == "audio.stop":
                ch = cue["channel"]
                audio[ch] = {"asset": None, "volume": audio[ch]["volume"], "loop": False}
                renpy.music.stop(channel="uge_" + ch, fadeout=0)
            elif kind == "audio.volume":
                ch = cue["channel"]
                audio[ch]["volume"] = cue["volume"]
                renpy.music.set_volume(cue["volume"], channel="uge_" + ch, delay=0)
            elif kind == "transition":
                # Only immediate cut accepted; no native transition is queued.
                pass
        return {"sprites": sorted(sprites.values(), key=lambda item: (item["layer"], item["slot"])), "camera": camera, "audio": audio, "transition": None}

    def uge_make_timeline(previous, cues, duration_ms):
        # The native contract accepts timed visuals only; audio is already applied at page entry.
        indexed = [(i, dict(cue)) for i, cue in enumerate(cues) if not cue["type"].startswith("audio.")]
        return {"initial": previous, "cues": [item[1] for item in sorted(indexed, key=lambda item: (item[1]["at"], item[0]))], "durationMs": duration_ms}

    def uge_prepare_timeline(previous, cues, duration_ms):
        initial = uge_apply_direction(previous, [c for c in cues if c["type"].startswith("audio.")])
        return uge_make_timeline(initial, cues, duration_ms)

    def uge_sample_timeline(timeline, time_ms):
        # Pure, deterministic translation of the common visual sampler. No media or clock effects.
        time_ms = max(0, min(time_ms, timeline["durationMs"]))
        previous = timeline["initial"]
        sprites = {s["slot"]: dict(s) for s in previous["sprites"]}
        camera = dict(previous["camera"])
        audio = {ch: dict(track) for ch, track in previous["audio"].items()}
        tweens = {}
        transition = None

        def advance(target_ms):
            for key, tween in list(tweens.items()):
                progress = (target_ms - tween["at"]) / float(tween["duration"])
                f = max(0, min(1, progress))
                for prop, end in tween["to"].items():
                    start = tween["from"][prop]
                    tween["target"][prop] = start + (end - start) * f
                if progress >= 1:
                    del tweens[key]

        def animate(key, target, values, at, duration):
            tweens.pop(key, None)
            if duration:
                tweens[key] = {"target": target, "from": {prop: target[prop] for prop in values}, "to": values, "at": at, "duration": duration}
            else:
                target.update(values)

        for cue in timeline["cues"]:
            at = cue["at"]
            if at > time_ms:
                break
            advance(at)
            kind = cue["type"]
            duration = cue.get("durationMs", 0)
            if kind == "sprite.set":
                slot = cue["slot"]
                values = {k: cue[k] for k in ("x", "y", "scale", "opacity")}
                before = sprites.get(slot)
                next_sprite = {k: cue[k] for k in ("slot", "asset", "layer")}
                next_sprite["role"] = cue.get("role")
                next_sprite["character"] = cue.get("character")
                next_sprite.update({k: before[k] for k in values} if before is not None else values)
                sprites[slot] = next_sprite
                animate("sprite:" + slot, next_sprite, values, at, duration if before is not None else 0)
            elif kind == "sprite.remove":
                tweens.pop("sprite:" + cue["slot"], None)
                sprites.pop(cue["slot"], None)
            elif kind == "camera.set":
                animate("camera", camera, {k: cue[k] for k in ("x", "y", "zoom")}, at, duration)
            elif kind == "transition":
                transition = None if cue["style"] == "cut" else {"style": cue["style"], "color": cue["color"], "at": at, "durationMs": duration}

        advance(time_ms)
        if transition is not None:
            progress = (time_ms - transition["at"]) / float(transition["durationMs"])
            transition = None if progress >= 1 else {"style": transition["style"], "color": transition["color"], "progress": progress, "opacity": 1 - progress if transition["style"] == "flash" else 1 - abs(progress * 2 - 1)}
        return {"sprites": sorted(sprites.values(), key=lambda item: (item["layer"], item["slot"])), "camera": camera, "audio": audio, "transition": transition}

    def uge_tick_direction():
        global uge_direction_state, uge_direction_time_ms
        if uge_direction_timeline is not None:
            uge_direction_time_ms = min(uge_direction_timeline["durationMs"], uge_direction_time_ms + ${DIRECTION_TICK_MS})
            uge_direction_state = uge_sample_timeline(uge_direction_timeline, uge_direction_time_ms)

    def uge_finish_direction():
        global uge_direction_state, uge_direction_timeline, uge_direction_time_ms
        if uge_direction_timeline is not None:
            uge_direction_time_ms = uge_direction_timeline["durationMs"]
            uge_direction_state = uge_sample_timeline(uge_direction_timeline, uge_direction_time_ms)
            uge_direction_timeline = None

    def uge_make_sprite(sprite, camera):
        # Equivalent normalized camera/slot anchors; engine pixel fit/rounding may differ.
        bg = sprite["role"] == "background"
        face = sprite["role"] == "expression"
        width = int(config.screen_width * (1 if bg else 0.32 if face else 0.5))
        height = int(config.screen_height * (1 if bg else 0.45 if face else 0.88))
        fitted = Transform(uge_media[sprite["asset"]], xysize=(width, height), fit="cover" if bg else "contain")
        return Transform(fitted, xpos=(sprite["x"] - camera["x"]) * camera["zoom"] + 0.5,
            ypos=(sprite["y"] - camera["y"]) * camera["zoom"] + 0.5,
            xanchor=0.5, yanchor=0.5 if bg else 1.0,
            zoom=sprite["scale"] * camera["zoom"], alpha=sprite["opacity"])

screen uge_direction_stage():
    zorder -100
    if uge_direction_state is not None:
        fixed:
            for sprite in uge_direction_state["sprites"]:
                add uge_make_sprite(sprite, uge_direction_state["camera"]) id ("uge_slot_" + sprite["slot"])
            if uge_direction_state["transition"] is not None:
                add Transform(Solid(uge_direction_state["transition"]["color"]), alpha=uge_direction_state["transition"]["opacity"]) id "uge_direction_veil"
    if uge_direction_timeline is not None and uge_direction_time_ms < uge_direction_timeline["durationMs"]:
        timer ${DIRECTION_TICK_MS/1000} repeat True modal True action Function(uge_tick_direction)
`;
function revision(p,media){
 const raw='renpy-av2\0'+JSON.stringify(p);let a=2166136261,b=2246822507;
 const feed=x=>{a=Math.imul(a^x,16777619)>>>0;b=Math.imul(b^x,3266489909)>>>0;};
 for(let i=0;i<raw.length;i++)feed(raw.charCodeAt(i));for(const m of media){for(const c of m.id+'\0'+m.mime+'\0')feed(c.charCodeAt(0));for(const v of m.bytes)feed(v);feed(256);}
 return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
function shell(p,media){return `# Minimal isolated private test shell (no SDK binaries).
define config.name = ${py(p.title)}
define config.version = "UGE-isolated-av2"
define config.save_directory = ${py('UGE-'+p.id+'-'+revision(p,media))}
define config.screen_width = 1280
define config.screen_height = 720
default preferences.text_cps = 0

screen main_menu():
    tag menu
    add Solid("#111820")
    vbox:
        pos (80, 110)
        spacing 16
        textbutton "Start" action Start()
        textbutton "Load" action FileLoad(1, confirm=False) sensitive FileLoadable(1)
        textbutton "Quit" action Quit(confirm=False)

screen say(who, what):
    window:
        id "window"
        background Solid("#17212bea")
        area (40, 460, 1200, 225)
        vbox:
            if who:
                text who id "who"
            text what id "what"
    textbutton "Next" action Return() pos (1070, 620)
    textbutton "Back" action Rollback() pos (20, 30)
    textbutton "Save" action FileSave(1, confirm=False) pos (890, 30)
    textbutton "Load" action FileLoad(1, confirm=False) pos (1040, 30)

screen choice(items):
    vbox:
        pos (100, 260)
        spacing 8
        for item in items:
            textbutton item.caption action item.action
`;}
function buildProject(p,options={}){
 const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('；'));
 const check=mediaCheck(p,options),media=check.normalized,withDirection=hasDirection(p);
 const files={'game/generated.rpy':narrative(p,withDirection),'game/uge_shell.rpy':shell(p,media),'README.txt':'Universal Game Editor isolated RenPy project. Extract into a new directory and open with RenPy SDK. SDK is not included. This project does not replace any official game. Immediate and 50ms-grid visual cues; audio entry only, no sample-accurate audio.\n'};
 if(withDirection){files['game/uge_direction.rpy']='define uge_media = '+py(Object.fromEntries(media.map(m=>[m.id,m.path])))+'\n\n'+DIRECTION_RPY;}
 for(const m of media)files['game/'+m.path]=m.bytes;
 return files;
}
return {preflight,compile,buildProject,neededMedia,DIRECTION_TICK_MS};
});
