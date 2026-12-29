const assert=require('node:assert/strict'),C=require('../src/core.js'),D=require('../src/direction.js');
const p=C.fresh();p.characters.push({id:'hero',name:'Hero'});
p.assets.push({id:'bg',name:'背景',kind:'image',path:'images/hall.webp',status:'approved',notes:''},{id:'body',name:'本體',kind:'image',path:'images/hero.png',status:'approved',notes:''},{id:'eye',name:'表情',kind:'image',path:'images/eyes.png',status:'approved',notes:''},{id:'tone',name:'背景音',kind:'audio',path:'sound/theme.ogg',status:'approved',notes:''});
const pg=p.scenes[0].pages[0];
pg.cues=[
 {id:'move',at:1000,type:'sprite.set',slot:'body',asset:'body',layer:6,x:0.8,y:1,scale:1,opacity:0.5,durationMs:1000,character:'hero',role:'body'},
 {id:'backdrop',at:0,type:'sprite.set',slot:'bg',asset:'bg',layer:0,x:0.5,y:0.5,scale:1,opacity:1,role:'background'},
 {id:'actor',at:0,type:'sprite.set',slot:'body',asset:'body',layer:6,x:0.2,y:1,scale:0.75,opacity:1,character:'hero',role:'body'},
 {id:'face',at:0,type:'sprite.set',slot:'face',asset:'eye',layer:7,x:0.2,y:1,scale:0.75,opacity:1,character:'hero',role:'expression'},
 {id:'play',at:0,type:'audio.play',channel:'bgm',asset:'tone',loop:true,volume:0.8},
 {id:'zoom',at:0,type:'camera.set',x:0.75,y:0.5,zoom:2,durationMs:2000},
 {id:'fade',at:500,type:'transition',style:'fade',color:'#000000',durationMs:1000},
 {id:'vol',at:1000,type:'audio.volume',channel:'bgm',volume:0.4,durationMs:1000},
 {id:'hide',at:1900,type:'sprite.remove',slot:'face'},
 {id:'sound_stop',at:2000,type:'audio.stop',channel:'sfx'},
];
pg.direction={durationMs:2000};
assert.deepEqual(D.validate(p),{errors:[],warnings:[]});
const projectSnapshot=JSON.stringify(p);
const timeline=D.compilePage(p,pg);
assert.equal(JSON.stringify(p),projectSnapshot,'compile is non-destructive');
assert.deepEqual(timeline.cues.map(c=>c.id),['backdrop','actor','face','play','zoom','fade','move','vol','hide','sound_stop']);
assert.deepEqual(D.sample(timeline,0).sprites.map(s=>s.slot),['bg','body','face']);
const t1500=D.sample(timeline,1500),near=(x,y)=>assert(Math.abs(x-y)<1e-10,`${x} != ${y}`);
near(t1500.sprites[1].x,0.5);near(t1500.sprites[1].scale,0.875);near(t1500.sprites[1].opacity,0.75);
near(t1500.camera.zoom,1.75);near(t1500.audio.bgm.volume,0.6);assert.equal(t1500.audio.bgm.elapsedMs,1500);
near(D.sample(timeline,1000).transition.opacity,1);
assert.equal(t1500.transition,null);
assert.deepEqual(timeline.end.sprites.map(s=>s.slot),['bg','body']);
assert.equal(timeline.end.audio.bgm.elapsedMs,2000);near(timeline.end.camera.zoom,2);near(timeline.end.audio.bgm.volume,0.4);
const serialized=JSON.parse(JSON.stringify(timeline));
assert.deepEqual(D.sample(serialized,1000),D.sample(timeline,1000));assert.deepEqual(D.sample(serialized,999999),timeline.end);
const pg2=C.scene('下一頁').pages[0];pg2.cues=[{id:'end_music',type:'audio.stop',at:500,channel:'bgm'},{id:'reset',type:'camera.set',at:500,x:0.5,y:0.5,zoom:1}];p.scenes[0].pages.push(pg2);
const page2=D.compilePage(p,pg2,timeline.end);
assert.equal(D.sample(page2,400).audio.bgm.elapsedMs,2400);assert.equal(D.sample(page2,500).audio.bgm.asset,null);assert.equal(page2.end.camera.zoom,1);
assert.deepEqual(timeline.end.audio.bgm,{asset:'tone',volume:0.4,loop:true,elapsedMs:2000}); // prior unmodified
// same-time commands retain list order, and replacement interrupts an ongoing tween.
const pg3=C.scene().pages[0];pg3.cues=[{id:'start_zoom',at:0,type:'camera.set',x:0.5,y:0.5,zoom:3,durationMs:400},{id:'stop_zoom',at:200,type:'camera.set',x:0.5,y:0.5,zoom:2,durationMs:400},{id:'stop2',at:200,type:'camera.set',x:0.5,y:0.5,zoom:1,durationMs:400}];p.scenes[0].pages.push(pg3);const t3=D.compilePage(p,pg3);near(D.sample(t3,200).camera.zoom,2);near(D.sample(t3,400).camera.zoom,1.5);near(t3.end.camera.zoom,1);
function invalid(fn,pattern){const q=C.clone(p);fn(q);const v=D.validate(q);assert(v.errors.length>0,'expected validation error');if(pattern)assert(v.errors.some(x=>pattern.test(x)),v.errors.join(';'));assert.throws(()=>D.compilePage(q,q.scenes[0].pages[0]));}
invalid(q=>q.assets[1].status='draft',/核准/);invalid(q=>q.assets[1].path='../outside.png',/核准/);invalid(q=>q.assets[1].path='images/%2e%2e/body.png');invalid(q=>q.assets[1].path='images/body.svg');invalid(q=>q.assets[1].path='images/CON.png');
invalid(q=>q.scenes[0].pages[0].cues[0].x=2,/圖層/);invalid(q=>q.scenes[0].pages[0].cues[0].durationMs=600000,/十分鐘/);invalid(q=>q.scenes[0].pages[0].direction.durationMs=1000,/早於/);invalid(q=>q.scenes[0].pages[0].cues[0].type='execute');invalid(q=>q.scenes[0].pages[0].cues[0].arbitrary='alert(1)',/未知/);invalid(q=>q.scenes[0].pages[0].cues[0].character='missing',/角色/);invalid(q=>q.scenes[0].pages[0].cues[0].asset='tone',/image/);invalid(q=>q.scenes[0].pages[0].cues.push(q.scenes[0].pages[0].cues[0]),/ID/);invalid(q=>q.scenes[0].pages[0].cues[0]=null);
assert.throws(()=>D.compilePage(p,{...pg}),/不屬於/);
assert.equal(D.validate(C.fresh()).errors.length,0);
const good=p.assets.map(a=>({path:a.path,size:32,type:a.path.endsWith('.webp')?'image/webp':a.kind==='image'?'image/png':'audio/ogg'}));
assert.deepEqual(D.auditFileManifest(p,good).verified,['bg','body','eye','tone']);
const heads=[Buffer.from('RIFF0000WEBP'),Uint8Array.from([137,80,78,71,13,10,26,10]),Uint8Array.from([137,80,78,71,13,10,26,10]),Buffer.from('OggS')];
const signed=good.map((f,i)=>({...f,head:heads[i]}));assert.deepEqual(D.auditFileManifest(p,signed).headerVerified,['bg','body','eye','tone']);
assert(D.auditFileManifest(p,signed.map((f,i)=>i===0?{...f,head:Buffer.from('<html>')}:f)).errors.some(x=>x.includes('檔頭')));
assert(D.auditFileManifest(p,good.slice(0,1)).errors.some(x=>x.includes('缺少')));
assert(D.auditFileManifest(p,[...good,{...good[0],path:'IMAGES/HALL.WEBP'}]).errors.some(x=>x.includes('大小寫')));
const wrong=C.clone(good);wrong[0].size=0;wrong[1].type='text/html';assert.equal(D.auditFileManifest(p,wrong).errors.length,2);
assert.equal(D.safeMediaPath('images/hero.png','image'),true);
assert.equal(D.safeMediaPath('https://site.test/hero.png','image'),false);
assert.equal(D.safeMediaPath('images/a.svg','image'),false);
assert(D.types.every(type=>D.preset(type,'cue_test','body').type===type));
console.log('OK authored timeline, normalized layered sprites, approved references, camera and audio tweens, deterministic replay, transitions and local file manifests.');
