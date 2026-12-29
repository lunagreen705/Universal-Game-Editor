'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const C=require('../src/core.js'),K=require('../src/checkpoint.js'),B=require('../src/checkpoint-graph.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js'),
T=require('../src/godot-timed.js'),TA=require('../src/godot-timed-audio.js'),A=require('../src/renpy-graph.js'),AV=require('../src/renpy-graph-av.js'),GR=require('../src/godot-reader.js'),RAA=require('../src/renpy-graph-av-audio.js');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==','base64');
const changed=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP43/D/PwAIfgN+VfwVfQAAAABJRU5ErkJggg==','base64');
function fixture(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('End');p.id='bridge_test';p.scenes.push(end);
 p.variables=[{id:'visits',name:'Visits',type:'int',min:0,max:9,initial:0}];p.rpg=R.empty();p.rpgSeed=13;p.interaction=I.empty();p.interaction.flags=[{id:'permit',initial:false}];
 s.choices=[{id:'leave',label:'Leave',target:end.id,when:[],effects:[]}];
 p.events=[{id:'entry_event',name:'Entry',trigger:{kind:'page_enter',target:s.pages[0].id},once:true,when:[],effects:[{variable:'visits',op:'add',value:1}],rpgActions:[{type:'wait',minutes:5}],interactionActions:[{type:'set_flag',flag:'permit',value:true}]}];
 return p;
}
function av(p){
 p.assets=[{id:'bg',name:'Synthetic pixel',kind:'image',path:'art/bg.png',status:'approved',notes:''}];
 const pg=p.scenes[0].pages[0];pg.direction={durationMs:100};pg.cues=[{id:'bg_enter',type:'sprite.set',slot:'background',asset:'bg',at:0,layer:0,role:'background',x:.5,y:.5,scale:1,opacity:1},{id:'pan',type:'camera.set',at:0,x:.3,y:.5,zoom:1.5,durationMs:100}];
 return p;
}
const mediaOptions={media:[{id:'bg',mime:'image/png',bytes:png}]},badMedia={media:[{id:'bg',mime:'image/png',bytes:changed}]};
const route=[null,'leave',null,null];
function pyRoundTrip(files,raw,graphText){
 // Execute the adapter's actual init-python helper with only a stub file
 // opener. Not an SDK run and never evaluate authored story content.
 const script=files['game/uge_graph_runtime.rpy'];
 const init=script.split('init python:\n')[1].split(/\n(?=default |screen |label )/)[0];
 const dedent=init.split('\n').map(line=>line.startsWith('    ')?line.slice(4):line).join('\n');
 const code='import sys,json,io,tempfile,types,pathlib\npayload=json.load(sys.stdin.buffer)\nclass Renpy:\n def open_file(self,name): return io.BytesIO(payload["graph"].encode("utf-8"))\nrenpy=Renpy()\n'+dedent+'\nroute=uge_graph_restore_text(payload["raw"])\nif "uge_graph_audio_write_slot" in globals():\n with tempfile.TemporaryDirectory() as folder:\n  renpy.config=types.SimpleNamespace(savedir=folder)\n  uge_graph_audio_write_slot(route)\n  assert uge_graph_audio_read_slot()==route\n  sys.stdout.buffer.write(pathlib.Path(uge_graph_audio_slot_path()).read_bytes()+b"\\n")\nelse: sys.stdout.buffer.write(uge_graph_save_text(route).encode("utf-8")+b"\\n")\n';
 const res=spawnSync('python3',['-c',code],{input:Buffer.from(JSON.stringify({graph:graphText,raw}),'utf8'),encoding:'utf8'});
 assert.equal(res.status,0,res.stderr);assert.deepEqual(JSON.parse(res.stdout),JSON.parse(raw));return res.stdout.trim();
}
for(const [engine,adapter,isAV] of [['godot-timed',T,true],['godot-timed-audio',TA,true],['godot-reader',GR,true],['renpy-graph',A,false],['renpy-graph-av',AV,true],['renpy-graph-av-audio',RAA,true]]){
 const p=isAV?av(fixture()):fixture(),before=JSON.stringify(p),cp=K.create(p,route),opts=isAV?{mediaOptions}:{},files=adapter.compile(p,isAV?mediaOptions:undefined);
 const artifact=files[engine.startsWith('godot')?'story.json':'game/uge_graph.json'],graph=JSON.parse(artifact);
 const raw=B.exportSave(p,cp,engine,opts),save=JSON.parse(raw);
 assert.equal(save.revision,graph.revision);assert.equal(save.route[0],graph.entry);assert.equal(save.route.length,route.length+1);
 for(let i=0;i<route.length;i++)assert(graph.nodes[save.route[i]].edges.some(e=>e.action===(route[i]??'')&&e.target===save.route[i+1]));
 assert.deepEqual(graph.nodes[save.route.at(-1)].position,cp.position);
 assert.equal(cp.position.state.visits,1);assert.equal(cp.position.rpg.time,5);
 assert.deepEqual(B.importSave(p,raw,{engine,...opts,sourceGraph:artifact}),{source:engine,checkpoint:cp});
 assert.deepEqual(B.importSave(p,raw,{engine,...opts,currentGraph:true}).checkpoint,cp);
 assert.throws(()=>B.importSave(p,raw,{engine,...opts}),/原始匯出/);
 assert.throws(()=>B.importSave(p,raw,{engine,...opts,sourceGraph:JSON.stringify({...graph,title:'tampered'})}),/不一致/);
 assert.throws(()=>B.importSave(p,raw,{engine,...opts,currentGraph:true,sourceGraph:artifact.replace(/^\{/,'{"schema":9,')}),/重複/);
 assert.throws(()=>B.importSave(p,raw.replace(/^\{/,'{"schema":9,'),{engine,...opts,currentGraph:true}),/重複/);
 for(const altered of [{...save,revision:'wrong'},{...save,route:[save.route[0],save.route.at(-1)]},{...save,route:[save.route[0],'missing']},{...save,route:[save.route[0],...save.route]}])
  assert.throws(()=>B.importSave(p,JSON.stringify(altered),{engine,...opts,currentGraph:true}));
 if(isAV){
  assert.throws(()=>B.importSave(p,raw,{engine,currentGraph:true}),/mediaOptions/);
  assert.throws(()=>B.importSave(p,raw,{engine,mediaOptions:badMedia,currentGraph:true}),/版本|媒體/);
  assert.throws(()=>B.importSave(p,raw,{engine,mediaOptions:badMedia,sourceGraph:artifact}),/不一致/);
 }
 if(engine.startsWith('renpy'))assert.deepEqual(B.importSave(p,pyRoundTrip(files,raw,artifact),{engine,...opts,sourceGraph:artifact}).checkpoint,cp);
 const ambiguous=isAV?av(fixture()):fixture(),entry=ambiguous.scenes[0];
 entry.choices.push({...entry.choices[0],id:'another',label:'Another'});
 const acp=K.create(ambiguous,[null,'another']),ag=adapter.buildGraph(ambiguous,isAV?mediaOptions:undefined);
 const source=ag.nodes[ag.entry].edges[0].target,target=ag.nodes[source].edges[0].target;
 assert.equal(ag.nodes[source].edges[1].target,target);
 assert.throws(()=>B.exportSave(ambiguous,acp,engine,opts),/不能唯一保存/);
 assert.throws(()=>B.importSave(ambiguous,JSON.stringify({...save,projectId:ag.projectId,revision:ag.revision,route:[ag.entry,source,target]}),{engine,...opts,currentGraph:true}),/不能唯一還原/);
 const dynamic=C.clone(p);dynamic.playerCommands={schemaVersion:1,pages:[{page:dynamic.scenes[0].pages[0].id,actions:['search']}]};
 assert.throws(()=>B.importSave(dynamic,raw,{engine,...opts,currentGraph:true}),/動態玩家/);
 assert.throws(()=>B.exportSave(dynamic,cp,engine,opts),/自由玩家|動態玩家/);
 assert.equal(JSON.stringify(p),before);
}
const p=av(fixture()),cp=K.create(p,route);
for(const from of ['godot-timed','godot-timed-audio','godot-reader','renpy-graph-av','renpy-graph-av-audio'])for(const to of ['godot-timed','godot-timed-audio','godot-reader','renpy-graph-av','renpy-graph-av-audio']){
 const old=B.exportSave(p,cp,from,{mediaOptions}),loaded=B.importSave(p,old,{engine:from,mediaOptions,currentGraph:true}).checkpoint,out=B.exportSave(p,loaded,to,{mediaOptions});
 assert.deepEqual(B.importSave(p,out,{engine:to,mediaOptions,currentGraph:true}).checkpoint,cp);
}
// Real Timed Audio-only authored delay/transient and changed PCM binding.
const audio=av(fixture()),wav=Buffer.alloc(44+16000);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
audio.assets.push({id:'pcm',name:'Synthetic silence',kind:'audio',path:'audio/silent.wav',status:'approved',notes:''});
audio.scenes[0].pages[0].cues.push({id:'transient',type:'audio.play',at:50,channel:'sfx',asset:'pcm',loop:false,volume:.5});
const audioOptions={media:[...mediaOptions.media,{id:'pcm',mime:'audio/wav',bytes:wav}]};
const audioCP=K.create(audio,route),audioRaw=B.exportSave(audio,audioCP,'godot-timed-audio',{mediaOptions:audioOptions});
assert.deepEqual(B.importSave(audio,audioRaw,{engine:'godot-timed-audio',mediaOptions:audioOptions,currentGraph:true}).checkpoint,audioCP);
assert.throws(()=>B.exportSave(audio,audioCP,'godot-timed',{mediaOptions:audioOptions}),/音訊|單次/);
const alteredPCM=Buffer.from(wav);alteredPCM[44]=1;
assert.throws(()=>B.importSave(audio,audioRaw,{engine:'godot-timed-audio',mediaOptions:{media:[...mediaOptions.media,{id:'pcm',mime:'audio/wav',bytes:alteredPCM}]},currentGraph:true}),/版本|媒體/);
const readerRaw=B.exportSave(audio,audioCP,'godot-reader',{mediaOptions:audioOptions});
assert.deepEqual(B.importSave(audio,readerRaw,{engine:'godot-reader',mediaOptions:audioOptions,currentGraph:true}).checkpoint,audioCP);
assert.throws(()=>B.importSave(audio,readerRaw,{engine:'godot-timed-audio',mediaOptions:audioOptions,currentGraph:true}),/版本|媒體/);
assert.throws(()=>B.importSave(audio,readerRaw,{engine:'godot-reader',mediaOptions:{media:[...mediaOptions.media,{id:'pcm',mime:'audio/wav',bytes:alteredPCM}]},currentGraph:true}),/版本|媒體/);
const immediate=C.clone(audio);immediate.scenes[0].pages[0].cues.at(-1).at=0;
const immCP=K.create(immediate,route),immFiles=RAA.compile(immediate,audioOptions),immArtifact=immFiles['game/uge_graph.json'],immRaw=B.exportSave(immediate,immCP,'renpy-graph-av-audio',{mediaOptions:audioOptions});
assert.deepEqual(B.importSave(immediate,pyRoundTrip(immFiles,immRaw,immArtifact),{engine:'renpy-graph-av-audio',mediaOptions:audioOptions,sourceGraph:immArtifact}).checkpoint,immCP);
assert.throws(()=>B.importSave(immediate,immRaw,{engine:'renpy-graph-av-audio',mediaOptions:{media:[...mediaOptions.media,{id:'pcm',mime:'audio/wav',bytes:alteredPCM}]},currentGraph:true}),/版本|媒體/);
assert.throws(()=>B.importSave(p,'PK binary',{engine:'renpy-graph-av',mediaOptions,currentGraph:true}),/JSON/);
console.log('OK exact graph checkpoint: Godot timed/timed audio/reader, RenPy Graph/AV/audio actual Python text and slot helpers; media/revision, duplicate keys, route ambiguity and no dynamic downgrade.');
