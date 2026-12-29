const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),D=require('../src/direction.js'),A=require('../src/godot-av.js'),T=require('../src/godot-timed.js');
// Independent minimal synthetic still image and silent PCM samples.
const tile=()=>Buffer.from('UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoEAAMAAUAmJaACdLoAA5gA/vaVl/FtI6FTq/+Ic6HOhzJIAAA=','base64');
function wav(){const b=Buffer.alloc(44+32000);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;}
function fixture(){
 const p=C.fresh(),a=p.scenes[0],b=C.scene('Move'),c=C.scene('End');p.scenes.push(b,c);a.next=b.id;b.next=c.id;
 p.assets=[{id:'tile',name:'Tile',kind:'image',path:'art/tile.webp',status:'approved',notes:''},{id:'silent',name:'Silent',kind:'audio',path:'audio/silent.wav',status:'approved',notes:''}];
 const sprite=(id,at,x,opacity,durationMs)=>({id,type:'sprite.set',at,slot:'hero',asset:'tile',layer:10,role:'body',x,y:1,scale:1,opacity,durationMs});
 a.pages[0].cues=[sprite('enter',0,0.2,1,0),{id:'bgm',type:'audio.play',at:0,channel:'bgm',asset:'silent',loop:true,volume:0.8}];
 b.pages[0].direction={durationMs:1000};b.pages[0].cues=[sprite('move',100,0.8,0.5,400),{id:'cam',type:'camera.set',at:200,x:0.75,y:0.5,zoom:2,durationMs:500},{id:'fade',type:'transition',at:0,color:'#112233',style:'fade',durationMs:600},{id:'flash',type:'transition',at:700,color:'#ffffff',style:'flash',durationMs:200},{id:'gain',type:'audio.volume',at:0,channel:'bgm',volume:0.4}];
 c.pages[0].cues=[{id:'remove',type:'sprite.remove',at:100,slot:'hero'},{id:'stop',type:'audio.stop',at:0,channel:'bgm'}];
 const media=[{id:'tile',mime:'image/webp',bytes:tile()},{id:'silent',mime:'audio/wav',bytes:wav()}];return {p,media};
}
function route(graph){const out=[];let id=graph.entry;while(id){const node=graph.nodes[id];out.push(node);id=node.edges[0]?.target;}return out;}
test('Godot timed graph samples every exact visual frame, keeps end stage and exact Core routes',()=>{
 const {p,media}=fixture(),before=JSON.stringify(p),files=T.compile(p,{media}),graph=JSON.parse(files['story.json']),nodes=route(graph);
 assert.equal(JSON.stringify(p),before);assert.equal(graph.stepMs,50);assert(files['main.tscn'].includes('timed_main.gd'));assert(files['av_main.gd'].includes('stage_for_render()'));
 let pos=C.start(p),stage=D.initial();
 for(const [i,node] of nodes.entries()){
  assert.deepEqual(node.position,pos);
  if(node.display.type==='page'){
   const pg=C.lookup(p,pos.scene).pages[pos.index];const t=D.compilePage(p,pg,stage);
   assert.deepEqual(node.stage,A.projectStage(t.end));
   if(node.frames.length>1)for(let k=0;k<node.frames.length;k++)assert.deepEqual(node.frames[k],A.projectStage(D.sample(t,k*50)));
   else assert.deepEqual(node.frames[0],node.stage);
   stage=t.end;
  }else assert.deepEqual(node.stage,A.projectStage(stage));
  if(i<nodes.length-1)pos=C.next(p,pos);
 }
 const move=nodes.find(n=>n.position.scene===p.scenes[1].id&&n.display.type==='page');
 assert.equal(move.frames.length,21);assert.equal(move.frames[6].transition.opacity,1);assert.equal(move.frames[14].transition.opacity,1);assert.equal(move.frames[18].transition,null);
 assert.deepEqual(move.frames[20],move.stage);
 assert.equal(T.compile(p,{media})['story.json'],files['story.json']);
 const q=C.clone(p);q.scenes[1].pages[0].cues[0].at=150;assert.notEqual(T.buildGraph(q,{media}).revision,graph.revision);
 assert.throws(()=>A.compile(p,{media}),/靜態|延時/);
});
test('timed adapter refuses fractional grid, oversized duration, delayed audio, one-shot and bad bytes',()=>{
 const {p,media}=fixture();
 for(const [edit,re] of [
  [q=>q.scenes[1].pages[0].cues[0].at=101,/50 ms/],
  [q=>q.scenes[1].pages[0].direction.durationMs=30050,/30 秒/],
  [q=>q.scenes[1].pages[0].cues[4].at=50,/音訊/],
  [q=>q.scenes[1].pages[0].cues[4].durationMs=50,/音訊/],
  [q=>q.scenes[0].pages[0].cues[1].loop=false,/單次/]
 ]){const q=C.clone(p);edit(q);assert.throws(()=>T.compile(q,{media}),re);}
 assert.throws(()=>T.compile(p),/缺少/);
 assert.throws(()=>T.compile(p,{media:[{...media[0],bytes:Buffer.alloc(20)},media[1]]}),/檔頭/);
});
if(process.argv.includes('--fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--fixture')+1]),{p,media}=fixture(),files=T.compile(p,{media});
 for(const [name,value] of Object.entries(files)){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
}
