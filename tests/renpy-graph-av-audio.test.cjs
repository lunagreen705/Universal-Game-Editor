'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),D=require('../src/direction.js'),A=require('../src/renpy-graph-av-audio.js');
const {fixture:base,expected}=require('./renpy-graph.test.cjs');
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==','base64'));
function wav(seconds=1,rate=8000){
 const frames=Math.floor(seconds*rate),b=Buffer.alloc(44+frames*2);
 b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(frames*2,40);
 return Uint8Array.from(b);
}
const media=[{id:'bg',mime:'image/png',bytes:png},...['music','ambient','sound','voice'].map(id=>({id,mime:'audio/wav',bytes:wav(5)}))];
const play=(id,channel,asset,loop,volume)=>({id,type:'audio.play',at:0,channel,asset,loop,volume});
function fixture(){
 const p=base(),a=p.scenes[0].pages[0],b=p.scenes[1].pages[0],c=p.scenes[2].pages[0];
 p.assets=media.map(m=>({id:m.id,name:m.id,kind:m.mime==='image/png'?'image':'audio',path:'art/'+m.id+(m.mime==='image/png'?'.png':'.wav'),status:'approved',notes:''}));
 a.cues=[{id:'picture',type:'sprite.set',at:0,slot:'background',asset:'bg',role:'background',layer:0,x:.5,y:.5,scale:1,opacity:1},play('music_on','bgm','music',true,.7),play('sfx_on','sfx','sound',false,.5)];
 b.direction={durationMs:200};b.cues=[{id:'zoom',type:'camera.set',at:0,x:.3,y:.5,zoom:1.4,durationMs:200},{id:'music_volume',type:'audio.volume',at:0,channel:'bgm',volume:.3},play('amb_on','ambience','ambient',true,.5),play('voice_on','voice','voice',false,.75)];
 c.cues=[{id:'music_stop',type:'audio.stop',at:0,channel:'bgm'},{id:'amb_stop',type:'audio.stop',at:0,channel:'ambience'},{id:'voice_stop',type:'audio.stop',at:0,channel:'voice'}];
 return p;
}
function frames(p,g,branch){
 const steps=expected(p,branch),result=[];let stage=D.initial(),node=g.entry;
 for(const step of steps){
  if(step.action!==undefined)node=g.nodes[node].edges.find(e=>e.action===step.action).target;
  const n=g.nodes[node],page=n.display.type==='page'?p.scenes.find(s=>s.id===step.position.scene).pages[step.position.index]:null;
  const t=page?D.compilePage(p,page,stage):null;
  if(t)stage=t.end;
  const expectedLoops=Object.fromEntries(['bgm','ambience'].map(c=>[c,{asset:stage.audio[c].asset,volume:stage.audio[c].volume}]));
  assert.deepEqual(n.position,step.position);assert.deepEqual(n.interactionView,step.view);assert.deepEqual(n.audioLoops,expectedLoops);
  assert.deepEqual(n.audioCommands,page?page.cues.filter(c=>c.type.startsWith('audio.')):[]);result.push({...step,audioLoops:expectedLoops,audioCommands:n.audioCommands});
 }
 return result;
}
function run(){
 const p=fixture(),before=JSON.stringify(p),v=A.preflight(p,{media});assert.deepEqual(v.errors,[]);
 const g=A.buildGraph(p,{media}),ab=frames(p,g,'ab'),ba=frames(p,g,'ba');assert.equal(g.format,'uge-renpy-graph-av-audio');
 assert.equal(ab[2].audioLoops.bgm.volume,.3);assert.equal(ab[2].audioLoops.ambience.asset,'ambient');assert.equal(ab[4].audioLoops.bgm.asset,null);assert.equal(ba[2].position.rpg.actors.hero.coins,50);
 const files=A.compile(p,{media});assert.equal(JSON.stringify(p),before);assert.deepEqual(files['game/uge_media/music.wav'],media[1].bytes);assert(files['game/uge_graph_shell.rpy'].includes('config.rollback_enabled = False'));assert(files['game/uge_graph_runtime.rpy'].includes('uge_graph_audio_apply(uge_graph_route, "restore")'));
 const modified=media.map(m=>({...m}));modified[1].bytes=wav(4);assert.notEqual(A.buildGraph(p,{media:modified}).revision,g.revision);
 const bad=(fn,re)=>{const x=fixture();fn(x);assert.throws(()=>A.compile(x,{media}),re);};
 bad(x=>x.scenes[0].pages[0].cues[1].at=50,/即時/);bad(x=>x.scenes[0].pages[0].cues[1].loop=false,/必須循環/);bad(x=>x.scenes[0].pages[0].cues[2].loop=true,/單次/);
 bad(x=>x.scenes[0].pages[0].cues.push(play('twice','sfx','sound',false,1)),/每頁只允許/);
 assert.throws(()=>A.compile(p,{media:media.filter(m=>m.id!=='music')}),/缺少/);
 const corrupt=media.map(m=>({...m}));corrupt[1].bytes=wav();corrupt[1].bytes[20]=3;assert.throws(()=>A.compile(p,{media:corrupt}),/PCM/);
 const long=media.map(m=>m.id==='voice'?{...m,bytes:wav(31)}:m);assert.throws(()=>A.compile(p,{media:long}),/30 秒/);
 console.log('OK RenPy Graph AV Audio: exact authored core + loop state, bounded PCM WAV, explicit unsupported and compatibility refusal.');
}
if(process.argv.includes('--audio-fixture')){
 const p=fixture(),g=A.buildGraph(p,{media}),out=process.argv[process.argv.indexOf('--audio-fixture')+1];
 for(const [name,value] of Object.entries(A.compile(p,{media}))){const f=path.join(out,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,value);}
 fs.writeFileSync(path.join(out,'expected.json'),JSON.stringify({ab:frames(p,g,'ab'),ba:frames(p,g,'ba')}));
}else run();
