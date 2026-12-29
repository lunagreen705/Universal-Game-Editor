'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),D=require('../src/direction.js'),A=require('../src/renpy-graph-av.js'),I=require('../src/interaction.js');
const {fixture:base,expected}=require('./renpy-graph.test.cjs');
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==','base64'));
function fixture(){
 const p=base(),start=p.scenes[0].pages[0],merge=p.scenes[1].pages[0],end=p.scenes[2].pages[0];
 p.assets=[{id:'bg',name:'Synthetic pixel',kind:'image',path:'art/bg.png',status:'approved',notes:''}];
 start.cues=[{id:'start_bg',type:'sprite.set',slot:'background',asset:'bg',at:0,layer:0,role:'background',x:.5,y:.5,scale:1,opacity:1}];
 merge.direction={durationMs:200};merge.cues=[{id:'pan',type:'camera.set',at:0,x:.3,y:.5,zoom:1.5,durationMs:200},{id:'flash',type:'transition',style:'flash',color:'#ffffff',at:50,durationMs:100}];
 end.cues=[{id:'remove_bg',type:'sprite.remove',slot:'background',at:0}];
 return p;
}
const media=[{id:'bg',mime:'image/png',bytes:png}];
function frames(p,g,branch){
 const steps=expected(p,branch),result=[];let stage=D.initial(),node=g.entry;
 for(const step of steps){
  if(step.action!==undefined)node=g.nodes[node].edges.find(e=>e.action===step.action).target;
  const n=g.nodes[node],pg=n.display.type==='page'?p.scenes.find(s=>s.id===step.position.scene).pages[step.position.index]:null;
  const timeline=pg?D.compilePage(p,pg,stage):null;
  const avFrames=n.avFrames.map((_,i)=>{const f=timeline?D.sample(timeline,i*50):stage;return {sprites:f.sprites,camera:f.camera,transition:f.transition};});
  if(timeline)stage=timeline.end;
  assert.deepEqual(n.position,step.position);assert.deepEqual(n.interactionView,step.view);assert.deepEqual(n.avFrames,avFrames);
  result.push({...step,avFrames});
 }
 return result;
}
function run(){
 const p=fixture(),before=JSON.stringify(p),pre=A.preflight(p,{media});assert.deepEqual(pre.errors,[]);const g=A.buildGraph(p,{media});assert.equal(g.format,'uge-renpy-graph-av');
 const ab=frames(p,g,'ab'),ba=frames(p,g,'ba');assert.equal(ab[2].avFrames.length,5);assert.notEqual(ab[2].avFrames[0].camera.x,ab[2].avFrames[4].camera.x);assert.equal(ab[4].avFrames[0].sprites.length,0);assert.equal(ab[2].position.rpg.actors.hero.coins,45);assert.equal(ba[2].position.rpg.actors.hero.coins,50);
 const files=A.compile(p,{media});assert.equal(JSON.stringify(p),before);assert.deepEqual(files['game/uge_media/bg.png'],png);assert(files['game/uge_graph_runtime.rpy'].includes('timer 0.05 repeat True'));assert(files['game/uge_graph_shell.rpy'].includes(g.revision));
 const changed=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP43/D/PwAIfgN+VfwVfQAAAABJRU5ErkJggg==','base64'));assert.notEqual(A.buildGraph(p,{media:[{...media[0],bytes:changed}]}).revision,g.revision);
 assert.throws(()=>A.compile(p),/缺少/);assert.throws(()=>A.compile(p,{media:[{...media[0],mime:'image/jpeg'}]}),/MIME/);assert.throws(()=>A.compile(p,{media:[{...media[0],bytes:png.subarray(0,20)}]}),/PNG/);
 const bad=(fn,re)=>{const x=fixture();fn(x);assert.throws(()=>A.compile(x,{media}),re);};
 bad(x=>x.scenes[1].pages[0].cues[0].durationMs=175,/50ms/);bad(x=>x.scenes[0].pages[0].cues.push({id:'stop',type:'audio.stop',at:0,channel:'bgm'}),/音訊/);
 bad(x=>x.playerCommands={schemaVersion:1,pages:[{page:x.scenes[0].pages[0].id,actions:['search']}]},/自由指令/);
 bad(x=>x.events[1].rpgActions.push({type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:200}),/ab_event/);
 // Stage convergence is not allowed to collapse different incoming stage states, even when narrative state is equal.
 const q=C.fresh(),left=C.scene('Left'),right=C.scene('Right'),end=C.scene('Merge');q.id='stage_merge';q.assets=C.clone(p.assets);q.scenes.push(left,right,end);q.scenes[0].choices=[{id:'left',label:'Left',target:left.id,when:[],effects:[]},{id:'right',label:'Right',target:right.id,when:[],effects:[]}];left.pages[0].cues=C.clone(p.scenes[0].pages[0].cues);left.next=end.id;right.next=end.id;
 const split=A.buildGraph(q,{media});let start=split.nodes[split.entry].edges[0].target;
 const arrive=action=>{let n=split.nodes[start].edges.find(e=>e.action===action).target;n=split.nodes[n].edges[0].target;return split.nodes[n].edges[0].target;};
 const a=arrive('left'),b=arrive('right');assert.notEqual(a,b);assert.deepEqual(split.nodes[a].position,split.nodes[b].position);assert.notEqual(split.nodes[a].avFrames[0].sprites.length,split.nodes[b].avFrames[0].sprites.length);
 console.log('OK exact RenPy Graph AV RPG/interactions + inherited stage splitting, deterministic 50ms frames, asset and unsupported capability refusal.');
}
if(process.argv.includes('--av-fixture')){
 const p=fixture(),g=A.buildGraph(p,{media}),out=process.argv[process.argv.indexOf('--av-fixture')+1];
 for(const [name,value] of Object.entries(A.compile(p,{media}))){const f=path.join(out,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,value);}
 fs.writeFileSync(path.join(out,'expected.json'),JSON.stringify({ab:frames(p,g,'ab'),ba:frames(p,g,'ba')}));
}else run();
