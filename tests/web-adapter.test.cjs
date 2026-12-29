'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../src/core.js'),W=require('../src/web-adapter.js'),D=require('../src/direction.js');
const effect=(variable,op,value)=>({variable,op,value});
const when=(variable,op,value)=>({variable,op,value});
const page=(id,text,speaker=null,effects=[])=>({id,text,speaker,effects,cues:[]});
const choice=(id,label,target,when=[],effects=[])=>({id,label,target,when,effects});
const event=(id,kind,target,once,when,effects)=>({id,name:id,trigger:{kind,target},once,when,effects});
const stage=(id,title,pages,choices=[],next=null)=>({id,title,pages,choices,next});
const unsafe='</script><script>window.UGE_ATTACKED=true</script><img src="https://example.invalid/x" onerror="window.UGE_ATTACKED=true">';
function fixture(){
 return {
  format:'universal-game-project',schemaVersion:1,id:'project_web_adapter',title:'測試遊戲 '+unsafe,entry:'opening',characters:[{id:'speaker_one',name:'諾拉 '+unsafe}],
  variables:[{id:'score',name:'Score',type:'int',min:0,max:4,initial:0},{id:'seen',name:'Seen',type:'bool',initial:false},{id:'mood',name:'Mood',type:'enum',options:['calm','hope'],initial:'calm'}],
  assets:[],tables:[],
  events:[
   event('scene_once','scene_enter','opening',true,[],[effect('score','add',1)]),
   event('scene_every','scene_enter','opening',false,[],[effect('score','add',1)]),
   event('page_once','page_enter','intro',true,[when('score','gte',3)],[effect('seen','set',true)]),
   event('choice_once','choice','leave',true,[],[effect('mood','set','hope')]),
   event('page_after','page_enter','finish_text',false,[when('mood','eq','hope')],[effect('score','add',3)])
  ],
  scenes:[
   stage('opening','開始',[page('intro','第一行\n第二行 '+unsafe,'speaker_one',[effect('score','add',1)])],
    [choice('repeat','再一次','opening'),choice('leave','離開 '+unsafe,'bridge',[when('seen','eq',true),when('score','gte',3)],[effect('score','add',-1)]),choice('hidden','不可見','finish',[when('mood','eq','hope')])]),
   stage('bridge','中間',[page('bridge_text','通往結尾')],[],'finish'),
   stage('finish','結尾',[page('finish_text','最後一頁')])
  ]
 };
}
function runTests(){
 const p=fixture(),pre=W.preflight(p);
 assert.deepEqual(pre.errors,[]);
 const a=W.createRuntime(p);let native=C.start(p);
 const same=()=>{const current=a.snapshot();for(const key of ['scene','index','state','firedEvents','ended'])assert.deepEqual(current[key],native[key],key);};
 const advance=(cmd=null)=>{a.advance(cmd);native=C.next(p,native,cmd);same();};
 same();assert.equal(a.snapshot().state.score,3);assert.deepEqual(a.snapshot().firedEvents,['page_once','scene_once']);
 // Returning to same scene applies every-time event but not once. Clamps upper bound.
 advance();assert.deepEqual(a.options().map(x=>x.id),['repeat','leave']);
 advance('repeat');assert.equal(a.snapshot().state.score,4);assert.deepEqual(a.snapshot().firedEvents,['page_once','scene_once']);
 // Rollback restores exact core snapshots, including the once flags.
 const beforeRollback=a.serialize();const b=W.createRuntime(p);b.load(beforeRollback);assert.deepEqual(b.snapshot(),a.snapshot());
 a.rollback();native=C.next(p,C.start(p));same();assert.equal(a.snapshot().state.score,3);
 advance('leave');assert.equal(a.snapshot().state.mood,'hope');assert.equal(a.snapshot().scene,'bridge');assert.equal(a.snapshot().state.score,2);
 advance();advance();assert.equal(a.snapshot().scene,'finish');assert.equal(a.snapshot().state.score,4);
 advance();advance();assert.equal(a.snapshot().ended,true);
 const finished=a.serialize();b.load(finished);assert.deepEqual(b.snapshot(),a.snapshot());
 const changed=fixture();changed.scenes[0].pages[0].text+='!';assert.throws(()=>W.createRuntime(changed).load(finished),/不相容/);
 const bad=JSON.parse(finished);bad.route[0]='hidden';assert.throws(()=>b.load(JSON.stringify(bad)));assert.equal(b.serialize(),finished,'invalid load is atomic');
 bad.route=new Array(10001).fill(null);assert.throws(()=>b.load(JSON.stringify(bad)));
 assert.throws(()=>a.advance());a.rollback();assert.equal(a.snapshot().ended,false);
 a.restart();assert.deepEqual(a.snapshot(),C.start(p));
 const legacy=C.fresh();delete legacy.events;assert.deepEqual(W.preflight(legacy).errors,[]);assert.equal(W.createRuntime(legacy).view().kind,'page');
 const html=W.compile(p);assert(html.startsWith('<!doctype html>'));assert(!html.includes(unsafe));assert(html.includes('\\u003c/script\\u003e'));assert(html.includes('Content-Security-Policy'));assert(!html.includes('<script src='));
 const match=html.match(/<script type="application\/json" id="uge-project">([^]*?)<\/script>/);assert(match);assert.deepEqual(JSON.parse(match[1]),p);
 const assertRefuse=(fn)=>{const q=fixture();fn(q);assert.throws(()=>W.compile(q));};
 assertRefuse(q=>q.rpg={});const authorOnly=fixture();authorOnly.assets.push({id:'asset1',kind:'image',name:'未完成',path:'x.png',status:'draft',notes:''});assert(W.preflight(authorOnly).warnings.some(x=>x.includes('不嵌入')));assertRefuse(q=>q.tables.push({id:'tbl',name:'Table',columns:[],rows:[]}));
 assertRefuse(q=>q.scenes[0].pages[0].cues.push({id:'q'}));assertRefuse(q=>q.scenes[0].foo='unhandled');assertRefuse(q=>q.scenes[0].choices[0].target='missing');
 const dead=fixture();dead.events=[];dead.scenes[0].choices=dead.scenes[0].choices.filter(x=>x.id==='leave');assert(W.preflight(dead).errors.length);
 runMediaTests();
 console.log('OK Web export: core parity incl. events, deterministic replay, rollback, branch guards, compatibility and unsupported capability refusal, escaped project payload.');
}
function mediaFixture(){
 const p=fixture();
 // A tiny valid PNG and a 2s silent PCM WAV are generated test fixtures,
 // not production music/assets.
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
 const wav=Buffer.alloc(44+16000*2*2);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 p.assets=[{id:'stage_image',name:'Test PNG',kind:'image',path:'art/stage.png',status:'approved',notes:''},{id:'stage_audio',name:'Silent WAV',kind:'audio',path:'audio/stage.wav',status:'approved',notes:''}];
 const intro=p.scenes[0].pages[0];
 intro.direction={durationMs:300};
 intro.cues=[
  {id:'cue_sprite',at:0,type:'sprite.set',slot:'actor',asset:'stage_image',layer:10,x:.5,y:1,scale:1,opacity:1,role:'body'},
  {id:'cue_audio',at:0,type:'audio.play',channel:'bgm',asset:'stage_audio',loop:true,volume:.35},
  {id:'cue_camera',at:0,type:'camera.set',x:.4,y:.5,zoom:1.4,durationMs:200},
  {id:'cue_flash',at:100,type:'transition',style:'flash',color:'#ffffff',durationMs:100}
 ];
 const bridge=p.scenes[1].pages[0];bridge.direction={durationMs:300};bridge.cues=[{id:'cue_shift',at:0,type:'sprite.set',slot:'actor',asset:'stage_image',layer:10,x:.8,y:1,scale:1.3,opacity:.7,durationMs:200},{id:'cue_volume',at:0,type:'audio.volume',channel:'bgm',volume:0.1,durationMs:200}];
 const finish=p.scenes[2].pages[0];finish.direction={durationMs:0};finish.cues=[{id:'cue_remove',at:0,type:'sprite.remove',slot:'actor'},{id:'cue_stop',at:0,type:'audio.stop',channel:'bgm'}];
 return {p,media:[{id:'stage_image',mime:'image/png',bytes:png},{id:'stage_audio',mime:'audio/wav',bytes:wav}]};
}
function runMediaTests(){
 const {p,media}=mediaFixture(),options={media};
 assert.deepEqual(W.requiredMedia(p),['stage_audio','stage_image']);
 assert.deepEqual(W.preflight(p,options).errors,[]);
 const first=D.compilePage(p,p.scenes[0].pages[0]),a=W.createRuntime(p,options);
 for(const ms of [0,80,100,150,200,300,400])assert.deepEqual(a.directionAt(ms),D.sample(first,ms));
 a.advance();assert.deepEqual(a.directionAt(),first.end,'stage held at decision');
 a.advance('leave');
 const second=D.compilePage(p,p.scenes[1].pages[0],first.end);
 for(const ms of [0,100,200,300])assert.deepEqual(a.directionAt(ms),D.sample(second,ms));
 const saved=a.serialize();const b=W.createRuntime(p,options);b.load(saved);assert.deepEqual(b.directionAt(100),a.directionAt(100));
 a.advance();a.advance();
 const third=D.compilePage(p,p.scenes[2].pages[0],second.end);
 assert.deepEqual(a.directionAt(),D.sample(third,0));assert.equal(a.directionAt().sprites.length,0);assert.equal(a.directionAt().audio.bgm.asset,null);
 a.rollback();assert.deepEqual(a.directionAt(),second.end);a.rollback();assert.deepEqual(a.directionAt(100),D.sample(second,100));
 // Missing, duplicated, forged MIME/header, unapproved, unknown or excess files all reject.
 assert.throws(()=>W.compile(p),/缺少核准素材/);
 assert.throws(()=>W.compile(p,{media:[media[0]]}),/缺少核准素材/);
 assert.throws(()=>W.compile(p,{media:[...media,media[0]]}),/重複/);
 assert.throws(()=>W.compile(p,{media:[{...media[0],mime:'image/svg+xml'},media[1]]}),/MIME/);
 assert.throws(()=>W.compile(p,{media:[{...media[0],bytes:Buffer.from('not an image file')},media[1]]}),/檔頭/);
 assert.throws(()=>W.compile(p,{media:[{...media[0],bytes:Buffer.alloc(W.MAX_IMAGE_BYTES+1)},media[1]]}),/大小/);
 assert.throws(()=>W.compile(p,{media:[...media,{...media[0],id:'unknown'}]}),/未引用/);
 const candidate=JSON.parse(JSON.stringify(p));candidate.assets[0].status='draft';assert.throws(()=>W.compile(candidate,options),/核准/);
 const changed=Buffer.from(media[0].bytes);changed[changed.length-1]^=1;
 assert.throws(()=>W.createRuntime(p,{media:[{...media[0],bytes:changed},media[1]]}).load(saved),/不相容/);
 const html=W.compile(p,options);assert(html.includes('img-src data:; media-src data:'));assert(!html.includes('<img src="art/'));assert(html.includes('"mime":"image/png"'));
 console.log('OK embedded media: approved refs, image/audio mime/signature/limits, exact UGEDirection sample and rollback/save replay, changed bytes rejection.');
}
if(require.main===module){if(process.argv[2]==='--fixture')fs.writeFileSync(process.argv[3],W.compile(fixture()),'utf8');else if(process.argv[2]==='--media-fixture'){const {p,media}=mediaFixture();fs.writeFileSync(process.argv[3],W.compile(p,{media}),'utf8');}else runTests();}
module.exports={fixture,mediaFixture};
