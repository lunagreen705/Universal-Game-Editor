const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),D=require('../src/direction.js'),A=require('../src/godot-av.js'),T=require('../src/godot-timed.js'),S=require('../src/godot-timed-audio.js');
function wav(){const b=Buffer.alloc(44+32000);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;}
function fixture(){
 const p=C.fresh(),a=p.scenes[0],b=C.scene('Next');p.scenes.push(b);a.next=b.id;
 p.assets=[{id:'silence',name:'Silent',kind:'audio',path:'audio/silent.wav',status:'approved',notes:''}];
 const play=(id,at,channel,loop,volume)=>({id,type:'audio.play',at,channel,asset:'silence',loop,volume});
 a.pages[0].direction={durationMs:1000};a.pages[0].cues=[
  play('immediate',0,'sfx',false,0.8),play('bgm',100,'bgm',true,0.8),play('voice',200,'voice',false,0.6),
  {id:'fade',type:'audio.volume',at:200,channel:'bgm',volume:0.2,durationMs:400},
  {id:'stop',type:'audio.stop',at:350,channel:'sfx'},play('late',800,'sfx',false,0.9)
 ];
 b.pages[0].direction={durationMs:500};b.pages[0].cues=[play('new_sfx',0,'sfx',false,0.5),{id:'end_bgm',type:'audio.stop',at:250,channel:'bgm'}];
 return {p,media:[{id:'silence',mime:'audio/wav',bytes:wav()}]};
}
function route(graph){const out=[];let id=graph.entry;while(id){const node=graph.nodes[id];out.push(node);id=node.edges[0]?.target;}return out;}
test('timed audio graph retains authored Core path and exact 50ms samples, ordered commands and distinct revision',()=>{
 const {p,media}=fixture(),before=JSON.stringify(p),files=S.compile(p,{media}),graph=JSON.parse(files['story.json']),nodes=route(graph);
 assert.equal(JSON.stringify(p),before);assert(files['main.tscn'].includes('timed_audio_main.gd'));assert(graph.revision.startsWith('timed-audio1-'));
 let pos=C.start(p),stage=D.initial();
 for(const [i,n] of nodes.entries()){
  assert.deepEqual(n.position,pos);
  if(n.display.type==='page'){
   const pg=C.lookup(p,pos.scene).pages[pos.index],t=D.compilePage(p,pg,stage);
   assert.deepEqual(n.stage,A.projectStage(t.end));for(let k=0;k<n.frames.length;k++)assert.deepEqual(n.frames[k],A.projectStage(D.sample(t,k*50)));
   assert.deepEqual(n.audioCommands,t.cues.filter(c=>c.type.startsWith('audio.')));stage=t.end;
  }else assert.deepEqual(n.stage,A.projectStage(stage));
  if(i<nodes.length-1)pos=C.next(p,pos);
 }
 const first=nodes[0];assert.equal(first.frames.length,21);assert.equal(first.frames[0].audio.sfx.loop,false);assert.equal(first.frames[2].audio.bgm.loop,true);assert.equal(first.frames[8].audio.bgm.volume,0.5);assert.equal(first.frames[7].audio.sfx.asset,null);assert.equal(first.frames[16].audio.sfx.asset,'silence');
 assert.equal(S.compile(p,{media})['story.json'],files['story.json']);assert.throws(()=>T.compile(p,{media}),/單次|音訊/);
 const q=C.clone(p);q.scenes[0].pages[0].cues[0].volume=0.9;assert.notEqual(S.buildGraph(q,{media}).revision,graph.revision);
 const changed=[{...media[0],bytes:Buffer.from(media[0].bytes)}];changed[0].bytes[44]=1;assert.notEqual(S.buildGraph(p,{media:changed}).revision,graph.revision);
});
test('bad timing, unsupported transient channels and media rejected',()=>{
 const {p,media}=fixture();
 for(const [edit,re] of [
  [q=>q.scenes[0].pages[0].cues[0].at=1,/50 ms/],
  [q=>q.scenes[0].pages[0].cues[0].channel='bgm',/sfx／voice/],
  [q=>q.scenes[0].pages[0].cues[3].durationMs=401,/50 ms/],
  [q=>{q.scenes[0].pages[0].direction.durationMs=30050;q.scenes[0].pages[0].cues[5].at=30050;},/30 秒/]
 ]){const q=C.clone(p);edit(q);assert.throws(()=>S.compile(q,{media}),re);}
 assert.throws(()=>S.compile(p),/缺少/);assert.throws(()=>S.compile(p,{media:[{...media[0],bytes:Buffer.alloc(44)}]}),/檔頭/);
});
if(process.argv.includes('--fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--fixture')+1]),{p,media}=fixture(),files=S.compile(p,{media});
 for(const [name,value] of Object.entries(files)){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
}
