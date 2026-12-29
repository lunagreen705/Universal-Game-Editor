'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../src/core.js'),W=require('../src/web-adapter.js');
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
 assertRefuse(q=>q.rpg={});assertRefuse(q=>q.assets.push({id:'asset1',kind:'image',name:'未完成',path:'x.png',status:'draft',notes:''}));assertRefuse(q=>q.tables.push({id:'tbl',name:'Table',columns:[],rows:[]}));
 assertRefuse(q=>q.scenes[0].pages[0].cues.push({id:'q'}));assertRefuse(q=>q.scenes[0].foo='unhandled');assertRefuse(q=>q.scenes[0].choices[0].target='missing');
 const dead=fixture();dead.events=[];dead.scenes[0].choices=dead.scenes[0].choices.filter(x=>x.id==='leave');assert(W.preflight(dead).errors.length);
 console.log('OK Web export: core parity incl. events, deterministic replay, rollback, branch guards, compatibility and unsupported capability refusal, escaped project payload.');
}
if(require.main===module){if(process.argv[2]==='--fixture')fs.writeFileSync(process.argv[3],W.compile(fixture()),'utf8');else runTests();}
module.exports={fixture};
