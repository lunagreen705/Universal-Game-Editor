const assert=require('node:assert/strict'),fs=require('node:fs'),C=require('../src/core.js'),R=require('../src/renpy.js');
const p=C.fresh(),s=p.scenes[0],end=C.scene('Ending');s.pages[0].text='Start.';end.pages[0].text='End.';p.scenes.push(end);
p.variables=[{id:'n',name:'Number',type:'int',min:0,max:100,initial:0}];
const add=value=>({variable:'n',op:'add',value});const event=(id,kind,target,once,effects,when=[])=>({id,name:id,trigger:{kind,target},once,effects,when});
p.events=[event('evt_scene','scene_enter',s.id,true,[add(2)]),event('evt_page','page_enter',s.pages[0].id,false,[add(3)]),event('evt_choice','choice','choice_go',true,[add(11)],[{variable:'n',op:'gte',value:5}]),event('evt_target','scene_enter',end.id,false,[add(23)])];
s.pages[0].effects=[add(1)];s.choices=[{id:'choice_go',label:'Continue',target:end.id,when:[{variable:'n',op:'eq',value:6}],effects:[add(7)]}];
const x=C.start(p);assert.equal(x.state.n,6);assert.deepEqual(x.firedEvents,['evt_scene']);const y=C.next(p,C.next(p,x),'choice_go');assert.equal(y.state.n,47);assert.deepEqual(y.firedEvents,['evt_choice','evt_scene']);
const r=R.compile(p);assert(r.indexOf('if "evt_scene" not in uge_fired')<r.indexOf(' + (1)'));assert(r.includes('if "evt_choice" not in uge_fired'));assert(r.includes('uge_fired = sorted(uge_fired + ["evt_choice"])'));
let bad=C.clone(p);bad.rpg={};assert.throws(()=>R.compile(bad));bad=C.clone(p);bad.scenes[0].pages[0].unsupported='value';assert.throws(()=>R.compile(bad),/尚不支援/);
if(process.argv.includes('--fixture'))fs.writeFileSync(process.argv[process.argv.indexOf('--fixture')+1],r,'utf8');
console.log('OK RenPy generated deterministic narrative event order, conditions and unsupported feature refusal.');

// Native audiovisual subset. Real synthetic 2x2 RGB PNG and silent PCM WAV;
// no protected art/music is used by the QA fixture.
const path=require('node:path'),zlib=require('node:zlib'),Z=require('../src/package.js'),D=require('../src/direction.js');
function png(){
 const chunk=(type,data)=>{
  const name=Buffer.from(type),header=Buffer.alloc(4),crc=Buffer.alloc(4);header.writeUInt32BE(data.length);crc.writeUInt32BE(Z.crc32(Buffer.concat([name,data])));return Buffer.concat([header,name,data,crc]);
 };
 const ih=Buffer.alloc(13);ih.writeUInt32BE(2,0);ih.writeUInt32BE(2,4);ih[8]=8;ih[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(Buffer.from([0,255,100,20,255,100,20,0,255,100,20,255,100,20]))),chunk('IEND',Buffer.alloc(0))]);
}
function silence(){
 const data=Buffer.alloc(8000*2*2),header=Buffer.alloc(44);header.write('RIFF',0);header.writeUInt32LE(36+data.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(8000,24);header.writeUInt32LE(16000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(data.length,40);return Buffer.concat([header,data]);
}
const av=C.clone(p),first=av.scenes[0].pages[0],last=av.scenes[1].pages[0];
av.assets=[{id:'actor',name:'Synthetic picture',kind:'image',path:'orig/actor.png',status:'approved',notes:''},{id:'quiet',name:'Silent PCM',kind:'audio',path:'orig/silent.wav',status:'approved',notes:''},{id:'unused_pic',name:'Unused',kind:'image',path:'orig/unused.png',status:'draft',notes:''}];
first.cues=[{id:'av_actor',type:'sprite.set',at:0,slot:'hero',asset:'actor',layer:10,x:0.4,y:1,scale:1,opacity:1,role:'body'},{id:'av_bg',type:'sprite.set',at:0,slot:'back',asset:'actor',layer:0,x:0.5,y:0.5,scale:1,opacity:1,role:'background'},{id:'av_cam',type:'camera.set',at:0,x:0.4,y:0.5,zoom:1.25,durationMs:0},{id:'av_play',type:'audio.play',at:0,channel:'bgm',asset:'quiet',loop:true,volume:0.6},{id:'av_cut',type:'transition',at:0,style:'cut',color:'#000000',durationMs:0}];
last.cues=[{id:'av_remove',type:'sprite.remove',at:0,slot:'hero'},{id:'av_reset',type:'camera.set',at:0,x:0.5,y:0.5,zoom:1},{id:'av_volume',type:'audio.volume',at:0,channel:'bgm',volume:0.3},{id:'av_stop',type:'audio.stop',at:0,channel:'bgm'}];
const media=[{id:'actor',mime:'image/png',bytes:png()},{id:'quiet',mime:'audio/wav',bytes:silence()}];
assert.deepEqual(R.neededMedia(av),['actor','quiet']);assert(R.preflight(av,{media}).warnings.some(x=>x.includes('Unused')||x.includes('unused_pic')));assert.deepEqual(R.preflight(av,{media}).errors,[]);
const stage1=D.compilePage(av,first).end,stage2=D.compilePage(av,last,stage1).end;
assert.deepEqual(stage1.sprites.map(a=>a.slot),['back','hero']);assert.equal(stage1.camera.zoom,1.25);assert.equal(stage1.audio.bgm.asset,'quiet');assert.equal(stage1.transition,null);
assert.deepEqual(stage2.sprites.map(a=>a.slot),['back']);assert.equal(stage2.audio.bgm.asset,null);assert.equal(stage2.audio.bgm.volume,0.3);
const projectFiles=R.buildProject(av,{media});
assert.deepEqual(Object.keys(projectFiles).sort(),['README.txt','game/generated.rpy','game/uge_direction.rpy','game/uge_media/actor.png','game/uge_media/quiet.wav','game/uge_shell.rpy']);
assert.deepEqual([...projectFiles['game/uge_media/actor.png']],[...media[0].bytes]);assert.deepEqual([...projectFiles['game/uge_media/quiet.wav']],[...media[1].bytes]);
const script=projectFiles['game/generated.rpy'],direction=projectFiles['game/uge_direction.rpy'];
assert(script.indexOf(' + (1)')<script.indexOf('if (True):'));assert(script.includes('show screen uge_direction_stage'));assert(script.includes('uge_apply_direction(uge_direction_state, [{'));assert(script.includes('"type": "audio.play"'));assert(script.includes('"loop": True'));assert(script.includes('"style": "cut"'));
assert(direction.includes('["layer"], item["slot"]'));assert(direction.includes('renpy.music.play('));assert(direction.includes('fit="cover" if bg else "contain"'));assert(direction.includes('uge_media/actor.png'));assert(!direction.includes('orig/actor.png'));
assert(Z.zip(projectFiles).length>media.reduce((n,m)=>n+m.bytes.length,0));assert.throws(()=>R.compile(av),/單一 RPY/);
assert.throws(()=>R.buildProject(av),/缺少/);assert.throws(()=>R.buildProject(av,{media:[...media,media[0]]}),/重複/);
assert.throws(()=>R.buildProject(av,{media:[...media,{id:'unused_pic',mime:'image/png',bytes:png()}]}),/未引用/);
assert.throws(()=>R.buildProject(av,{media:[{...media[0],bytes:Buffer.alloc(32)},media[1]]}),/檔頭/);
assert.throws(()=>R.buildProject(av,{media:[{...media[0],mime:'text/html'},media[1]]}),/MIME/);
assert.throws(()=>R.buildProject(av,{media:[{...media[0],bytes:new Uint8Array(9*1024*1024)},media[1]]}),/大小/);
const invalid=(edit,re)=>{const q=C.clone(av);edit(q);assert.throws(()=>R.buildProject(q,{media}),re);};
invalid(q=>q.assets[0].status='draft',/核准/);invalid(q=>q.assets[0].path='orig/actor.avif',/格式尚不支援/);
invalid(q=>q.scenes[0].pages[0].cues[0].at=51,/50ms/);
invalid(q=>q.scenes[0].pages[0].cues[0].durationMs=151,/50ms/);
invalid(q=>q.scenes[0].pages[0].cues[3].at=50,/延時音軌/);
invalid(q=>q.scenes[0].pages[0].direction={durationMs:1001},/50ms/);
invalid(q=>q.scenes[1].pages[0].cues[2].durationMs=50,/音量內插/);
const changed=R.buildProject(av,{media:[media[0],{...media[1],bytes:Buffer.concat([media[1].bytes,Buffer.from([1])])}]});
assert.notEqual(changed['game/uge_shell.rpy'],projectFiles['game/uge_shell.rpy'],'save directory isolates changed media revision');
const textProject=R.buildProject(p);assert.equal(textProject['game/uge_direction.rpy'],undefined);assert.equal(textProject['game/generated.rpy'],r);
if(process.argv.includes('--av-fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--av-fixture')+1]);
 for(const [name,value] of Object.entries(projectFiles)){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
}
console.log('OK RenPy isolated project, static approved scene/audio/cut adapter, real generated PNG and PCM WAV, strict unsupported timing and media refusal.');

// Timed *visual* subset at 50ms granularity. Use real generated native implementation
// in renpy_native.py parity harness and obtain exact expected state from UGE portable runtime.
const timed=C.clone(av),timedFirst=timed.scenes[0].pages[0],timedLast=timed.scenes[1].pages[0];
timedFirst.direction={durationMs:3000};
timedFirst.cues=[
 {id:'timed_move',type:'sprite.set',at:500,slot:'hero',asset:'actor',layer:10,x:0.8,y:1,scale:1.25,opacity:0.5,role:'body',durationMs:1000},
 {id:'timed_actor',type:'sprite.set',at:0,slot:'hero',asset:'actor',layer:10,x:0.2,y:1,scale:1,opacity:1,role:'body'},
 {id:'timed_back',type:'sprite.set',at:0,slot:'back',asset:'actor',layer:0,x:0.5,y:0.5,scale:1,opacity:1,role:'background'},
 {id:'timed_camera',type:'camera.set',at:0,x:0.75,y:0.5,zoom:2,durationMs:1000},
 {id:'timed_fade',type:'transition',at:0,style:'fade',color:'#121212',durationMs:1000},
 {id:'timed_play',type:'audio.play',at:0,channel:'bgm',asset:'quiet',loop:true,volume:0.6},
 {id:'timed_cam_interruption',type:'camera.set',at:750,x:0.5,y:0.5,zoom:1.5,durationMs:250},
 {id:'timed_flash',type:'transition',at:1000,style:'flash',color:'#ffffff',durationMs:500},
 {id:'timed_cut',type:'transition',at:1250,style:'cut',color:'#000000',durationMs:0},
 {id:'timed_remove',type:'sprite.remove',at:1600,slot:'hero'},
 {id:'timed_add_again',type:'sprite.set',at:1800,slot:'hero',asset:'actor',layer:12,x:0.6,y:1,scale:1,opacity:1,role:'body'},
 {id:'timed_same_time',type:'sprite.set',at:1800,slot:'hero',asset:'actor',layer:13,x:0.7,y:1,scale:1,opacity:1,role:'body',durationMs:0},
];
assert.equal(R.DIRECTION_TICK_MS,50);
assert.deepEqual(R.preflight(timed,{media}).errors,[]);
const timedFiles=R.buildProject(timed,{media});
assert(timedFiles['game/generated.rpy'].includes('uge_prepare_timeline(uge_direction_state, [{'));
assert(timedFiles['game/generated.rpy'].includes('$ renpy.retain_after_load()'));
assert(timedFiles['game/generated.rpy'].includes('$ uge_finish_direction()'));
assert(timedFiles['game/uge_direction.rpy'].includes('timer 0.05 repeat True modal True action Function(uge_tick_direction)'));
assert(timedFiles['game/uge_direction.rpy'].includes('id "uge_direction_veil"'));
const checkRuntime=D.portableRuntime();
const tl1=checkRuntime.compile(timedFirst),tl2=checkRuntime.compile(timedLast,tl1.end);
assert.equal(checkRuntime.sample(tl1,500).transition.opacity,1);
assert.equal(checkRuntime.sample(tl1,750).sprites[1].x,0.35000000000000003);
assert.equal(checkRuntime.sample(tl1,1250).transition,null);
assert.deepEqual(checkRuntime.sample(tl1,1700).sprites.map(s=>s.slot),['back']);
assert.equal(tl1.end.sprites.find(s=>s.slot==='hero').x,0.7);
const nativeStage=stage=>({sprites:stage.sprites,camera:stage.camera,transition:stage.transition,audio:Object.fromEntries(Object.entries(stage.audio).map(([ch,{asset,volume,loop}])=>[ch,{asset,volume,loop}]))});
const parityCases=[tl1,tl2].map((tl,i)=>({
 prior:nativeStage(tl.initial),cues:i===0?timedFirst.cues:timedLast.cues,durationMs:tl.durationMs,
 frames:[0,25,50,250,499,500,550,749,750,875,999,1000,1050,1249,1250,1499,1500,1599,1600,1700,1799,1800,2000,2750,3000,3500].map(ms=>({ms,state:nativeStage(checkRuntime.sample(tl,ms))}))
}));
if(process.argv.includes('--timed-fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--timed-fixture')+1]);
 for(const [name,value] of Object.entries(timedFiles)){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
 fs.writeFileSync(path.join(dest,'parity.json'),JSON.stringify(parityCases),'utf8');
}
console.log('OK timed visual RenPy contract, transition and carry expectations, emitted pure sampler fixture and explicitly refused off-grid/timed audio.');
