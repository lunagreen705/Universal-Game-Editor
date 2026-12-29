const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const C=require('../src/core.js'),D=require('../src/direction.js'),G=require('../src/godot-adapter.js'),A=require('../src/godot-av.js'),Z=require('../src/package.js');
function png(){
 const chunk=(type,data)=>{const name=Buffer.from(type),head=Buffer.alloc(4),crc=Buffer.alloc(4);head.writeUInt32BE(data.length);crc.writeUInt32BE(Z.crc32(Buffer.concat([name,data])));return Buffer.concat([head,name,data,crc]);};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(2,0);ih.writeUInt32BE(2,4);ih[8]=8;ih[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(Buffer.from([0,255,100,20,255,100,20,0,255,100,20,255,100,20]))),chunk('IEND',Buffer.alloc(0))]);
}
// Tiny synthetic 4x3 RGB color tiles encoded by PIL for actual codec verification.
const jpeg=()=>Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAADAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDyuiiivCPpT//Z','base64');
const webp=()=>Buffer.from('UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoEAAMAAUAmJaACdLoAA5gA/vaVl/FtI6FTq/+Ic6HOhzJIAAA=','base64');
function silence(){
 const data=Buffer.alloc(8000*2*2),header=Buffer.alloc(44);header.write('RIFF',0);header.writeUInt32LE(36+data.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(8000,24);header.writeUInt32LE(16000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(data.length,40);return Buffer.concat([header,data]);
}
function fixture(){
 const p=C.fresh(),start=p.scenes[0],left=C.scene('Left'),right=C.scene('Right'),merge=C.scene('Merge'),end=C.scene('End');
 p.scenes.push(left,right,merge,end);p.title='Godot AV synthetic';start.pages[0].text='Start';left.pages[0].text='Left';right.pages[0].text='Right';merge.pages[0].text='Merge';end.pages[0].text='End';
 p.assets=[{id:'png',name:'PNG color tile',kind:'image',path:'images/a.png',status:'approved',notes:''},{id:'jpeg',name:'JPEG color tile',kind:'image',path:'images/b.jpg',status:'approved',notes:''},{id:'webp',name:'WebP color tile',kind:'image',path:'images/c.webp',status:'approved',notes:''},{id:'silent',name:'Silent PCM',kind:'audio',path:'audio/d.wav',status:'approved',notes:''},{id:'unused',name:'Unused',kind:'image',path:'images/unused.png',status:'draft',notes:''}];
 const sprite=(id,slot,asset,layer,x,y,role,scale=1,opacity=1)=>({id,type:'sprite.set',at:0,slot,asset,layer,x,y,role,scale,opacity});
 const cut=id=>({id,type:'transition',at:0,style:'cut',color:'#000000',durationMs:0});
 start.pages[0].cues=[sprite('background','back','webp',0,0.5,0.5,'background'),{id:'play',type:'audio.play',at:0,channel:'bgm',asset:'silent',loop:true,volume:0.8},cut('start_cut')];
 start.choices=[{id:'go_left',label:'Left',target:left.id,when:[],effects:[]},{id:'go_right',label:'Right',target:right.id,when:[],effects:[]}];
 left.pages[0].cues=[sprite('left_actor','hero','png',10,0.25,1,'body'),{id:'left_volume',type:'audio.volume',at:0,channel:'bgm',volume:0.4}];left.next=merge.id;
 right.pages[0].cues=[sprite('right_actor','hero','jpeg',10,0.75,1,'body',0.8,0.6),{id:'right_camera',type:'camera.set',at:0,x:0.75,y:0.5,zoom:1.5},{id:'right_stop',type:'audio.stop',at:0,channel:'bgm'}];right.next=merge.id;
 merge.pages[0].cues=[cut('merge_cut')];merge.choices=[{id:'again',label:'Again',target:start.id,when:[],effects:[]},{id:'end_game',label:'End',target:end.id,when:[],effects:[]}];
 end.pages[0].cues=[{id:'remove',type:'sprite.remove',at:0,slot:'hero'},{id:'reset',type:'camera.set',at:0,x:0.5,y:0.5,zoom:1},{id:'end_stop',type:'audio.stop',at:0,channel:'bgm'}];
 // Exercise existing base graph support of once events and read-only typed data beside AV.
 p.variables=[{id:'visited',name:'Visited',type:'bool',initial:false}];
 p.events=[{id:'seen',name:'Seen',trigger:{kind:'scene_enter',target:start.id},once:true,when:[],effects:[{variable:'visited',op:'set',value:true}]}];
 p.tables=[{id:'notes',name:'Notes',columns:[{id:'text',name:'Text',type:'string',required:true}],rows:[{id:'record',values:{text:'Synthetic'}}]}];
 const media=[{id:'png',mime:'image/png',bytes:png()},{id:'jpeg',mime:'image/jpeg',bytes:jpeg()},{id:'webp',mime:'image/webp',bytes:webp()},{id:'silent',mime:'audio/wav',bytes:silence()}];
 return {p,media};
}
function projectStage(x){return {sprites:x.sprites,camera:x.camera,transition:x.transition,audio:Object.fromEntries(Object.entries(x.audio).map(([ch,a])=>[ch,{asset:a.asset,volume:a.volume,loop:a.loop}]))};}
const actions=branch=>['',branch,'','','','end_game','',''];
function expected(p,branch){
 let pos=C.start(p),stage=D.initial();const result=[];
 const enter=action=>{
  const pg=(!pos.ended)?C.lookup(p,pos.scene).pages[pos.index]:null;
  if(pg)stage=D.compilePage(p,pg,stage).end;
  result.push({...(action!==undefined?{action}:{}),position:C.clone(pos),stage:projectStage(stage)});
 };
 enter();for(const action of actions(branch)){pos=C.next(p,pos,action||undefined);enter(action);}return result;
}
function routeNodes(graph,seq){let node=graph.nodes[graph.entry],ids=[graph.entry],nodes=[node];for(const action of seq){const edge=node.edges.find(e=>e.action===action);assert(edge);ids.push(edge.target);node=graph.nodes[edge.target];nodes.push(node);}return {ids,nodes};}
test('base graph + static AV expansion: exact independent stage, no path merges, finite audio loops',()=>{
 const {p,media}=fixture(),before=JSON.stringify(p),v=A.preflight(p,{media});assert.deepEqual(v.errors,[]);assert(v.warnings.some(w=>w.includes('unused')));assert(v.warnings.some(w=>w.includes('樣本級')));
 const files=A.compile(p,{media}),graph=JSON.parse(files['story.json']);assert.equal(JSON.stringify(p),before);
 assert.deepEqual(A.neededMedia(p),['jpeg','png','silent','webp']);assert.equal(graph.format,'uge-godot-graph');
 const l=routeNodes(graph,actions('go_left')),r=routeNodes(graph,actions('go_right'));
 assert.deepEqual(l.nodes.map(n=>n.position),expected(p,'go_left').map(x=>x.position));
 assert.deepEqual(l.nodes.map(n=>n.stage),expected(p,'go_left').map(x=>x.stage));
 assert.deepEqual(r.nodes.map(n=>n.stage),expected(p,'go_right').map(x=>x.stage));
 assert.deepEqual(l.nodes[4].position,r.nodes[4].position);assert.notEqual(l.ids[4],r.ids[4]);
 assert.equal(l.nodes[4].stage.sprites.find(s=>s.slot==='hero').asset,'png');
 assert.equal(r.nodes[4].stage.sprites.find(s=>s.slot==='hero').asset,'jpeg');
 assert.equal(l.nodes[4].stage.audio.bgm.volume,0.4);assert.equal(r.nodes[4].stage.audio.bgm.asset,null);
 assert(Object.keys(graph.nodes).length<100,'finite state with audio loop and story cycle');
 assert.equal(graph.nodes[graph.entry].audioCommands[0].type,'audio.play');
 for(const n of Object.values(graph.nodes))for(const edge of n.edges)assert.deepEqual(graph.nodes[edge.target].position,C.next(p,n.position,edge.action||undefined));
 const q=C.clone(p);q.assets=[];for(const s of q.scenes)for(const pg of s.pages)pg.cues=[];
 const base=G.compile(q);assert.equal(files['runtime.gd'],base['runtime.gd']);assert.equal(files['main.gd'],base['main.gd']);
 assert(files['main.tscn'].includes('res://av_main.gd'));assert(files['av_main.gd'].includes('AudioStreamWAV.load_from_file'));
 assert.deepEqual(graph.tables,p.tables);assert(graph.media.png.width===2&&graph.media.jpeg.height===3&&graph.media.webp.width===4&&graph.media.silent.frames===16000);
 for(const m of media)assert.deepEqual([...files[graph.media[m.id].path.slice(6)]],[...m.bytes]);
 assert(!Object.keys(files).some(k=>k.includes('unused')));assert(Z.zip(files).length>media.reduce((sum,x)=>sum+x.bytes.length,0));
 const again=A.compile(p,{media});assert.equal(again['story.json'],files['story.json']);
 const changed=[...media];changed[3]={...changed[3],bytes:Buffer.from(changed[3].bytes)};changed[3].bytes[44]=1;
 assert.notEqual(JSON.parse(A.compile(p,{media:changed})['story.json']).revision,graph.revision);
});
test('static native subset refuses timed, one-shot, missing/corrupt/unsafe media and unsupported table references',()=>{
 const {p,media}=fixture();
 assert.throws(()=>A.compile(p),/缺少/);
 for(const [ed,re] of [
  [q=>q.scenes[0].pages[0].cues[0].at=50,/延時/],
  [q=>q.scenes[0].pages[0].cues[0].durationMs=50,/內插/],
  [q=>q.scenes[0].pages[0].direction={durationMs:1000},/時長/],
  [q=>q.scenes[0].pages[0].cues[2]={...q.scenes[0].pages[0].cues[2],style:'fade',durationMs:500},/轉場/],
  [q=>q.scenes[0].pages[0].cues[1].loop=false,/單次/],
  [q=>q.assets[0].status='draft',/核准/],
  [q=>q.assets[0].path='../a.png',/路徑|核准/],
  [q=>q.assets[3].path='audio/a.ogg',/暫限/],
  [q=>{q.tables[0].columns.push({id:'picture',name:'Picture',type:'asset',required:false});q.tables[0].rows[0].values.picture='png';},/資產引用/]
 ]){const q=C.clone(p);ed(q);assert.throws(()=>A.compile(q,{media}),re);}
 assert.throws(()=>A.compile(p,{media:[...media,media[0]]}),/重複/);
 assert.throws(()=>A.compile(p,{media:[...media,{...media[0],id:'unused'}]}),/未引用/);
 assert.throws(()=>A.compile(p,{media:[{...media[0],mime:'text/html'},...media.slice(1)]}),/MIME/);
 const big=Buffer.from(media[0].bytes);big.writeUInt32BE(40000,16);
 assert.throws(()=>A.compile(p,{media:[{...media[0],bytes:big},...media.slice(1)]}),/尺寸/);
 const bad=Buffer.from(media[3].bytes);bad.writeUInt16LE(24,34);
 assert.throws(()=>A.compile(p,{media:[...media.slice(0,3),{...media[3],bytes:bad}]}),/PCM WAV/);
 assert.deepEqual(A.dimensions(png(),'png'),{width:2,height:2});assert.deepEqual(A.dimensions(jpeg(),'jpg'),{width:4,height:3});assert.deepEqual(A.dimensions(webp(),'webp'),{width:4,height:3});
 assert.deepEqual(A.pcmWav(silence()),{channels:1,rate:8000,frames:16000});
});
if(process.argv.includes('--fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--fixture')+1]),{p,media}=fixture();
 for(const [name,value] of Object.entries(A.compile(p,{media}))){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
 fs.writeFileSync(path.join(dest,'expected.json'),JSON.stringify({left:expected(p,'go_left'),right:expected(p,'go_right')}));
}
module.exports={fixture,expected};
