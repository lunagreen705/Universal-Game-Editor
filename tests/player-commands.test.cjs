'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const C=require('../src/core.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js'),P=require('../src/player-commands.js');
const clone=x=>JSON.parse(JSON.stringify(x)),adv=(choice=null)=>({type:'advance',choice}),act=(type,fields)=>({type:'interaction',action:{type,...fields}});
function fixture(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('結局');
 p.id='player_command_test';s.id='intro';s.pages[0].id='opening';s.pages[0].text='尚未閱讀';p.entry=s.id;end.id='end';end.pages[0].id='ending';end.pages[0].text='已離開';p.scenes.push(end);
 p.variables=[{id:'visits',name:'Visits',type:'int',min:0,max:9,initial:0}];
 p.interaction=I.empty();p.rpg=R.empty();p.rpgSeed=42;
 p.interaction.flags=[{id:'access',initial:false}];
 p.interaction.tones=[{id:'warm',name:'Warm',initial:0}];
 p.interaction.traces=[{id:'mentor',name:'Mentor',character:null,when:[],effects:[{tone:'warm',op:'add',value:10}]}];
 p.interaction.records=[
  {id:'archive',title:'檔案 A-17',text:'已讀檔案正文',tokens:['A-17','窗格'],when:[],effects:[{type:'set_flag',flag:'access',value:true},{type:'reveal_evidence',evidence:'clue'},{type:'collect_evidence',evidence:'clue'},{type:'unlock_note',note:'reminder'}]},
  {id:'sealed_record',title:'隱藏紀錄',text:'HIDDEN RECORD BODY',tokens:['A-17'],when:[{kind:'flag',flag:'access',value:true}],effects:[]}
 ];
 p.interaction.evidence=[{id:'clue',title:'線索',text:'窗格答案',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'access',value:true}],collectWhen:[{kind:'record',record:'archive',read:true}]}];
 p.interaction.notes=[{id:'reminder',title:'作者筆記',text:'下次再查',initiallyUnlocked:false,when:[{kind:'evidence',evidence:'clue',status:'collected'}]}];
 p.interaction.dialogue=[{page:'opening',variants:[{id:'after_read',tone:'warm',text:'現在明白了',when:[{kind:'record',record:'archive',read:true}]}]}];
 s.choices=[{id:'leave',label:'離開',target:'end',when:[],effects:[],interactionWhen:[{kind:'record',record:'archive',read:true}]}];
 p.events=[{id:'entry_event',name:'Entry',trigger:{kind:'page_enter',target:'opening'},once:true,when:[],effects:[{variable:'visits',op:'add',value:1}],rpgActions:[{type:'wait',minutes:5}],interactionActions:[{type:'trace_add',trace:'mentor'}]}];
 p.playerCommands={schemaVersion:1,pages:[{page:'opening',actions:['search','read_record','write_note','revise_note']},{page:'ending',actions:['write_note']}]};
 return p;
}
const p=fixture(),original=JSON.stringify(p);
assert.deepEqual(C.validate(p).errors,[]);assert.deepEqual(P.validate(p).errors,[]);
assert(C.scan(p).dead.includes('intro'),'Core static authored route cannot prove dynamic player inputs');
assert(P.validate(p).warnings.some(x=>x.includes('動態')));
assert(P.preflight(p).errors.some(x=>x.includes('目標轉接器未支援')));
const dynamic=P.preflight(p,{supportsPlayerCommands:true});assert.deepEqual(dynamic.errors,[]);assert.equal(dynamic.dynamicVerified,false);assert.equal(dynamic.requiresReview,true);assert(dynamic.authoredScan.dead.includes('intro'));assert(dynamic.warnings.some(x=>x.includes('必須實際試玩')));
const authoredBad=fixture();authoredBad.events[0].interactionActions.push({type:'read_record',record:'archive'});
assert(P.preflight(authoredBad,{supportsPlayerCommands:true}).errors.some(x=>x.includes('敘事互動')));
const session=P.create(p);let initial=session.snapshot();
assert.deepEqual(initial,C.start(p));assert.deepEqual(session.permissions(),P.ACTIONS);
assert.deepEqual(P.anchor(p,initial),{scene:'intro',page:'opening',kind:'page'});
assert.equal(initial.state.visits,1);assert.equal(initial.rpg.time,5);assert.deepEqual(initial.firedEvents,['entry_event']);
function reject(command,pattern){const before=session.serialize(),pos=session.snapshot();assert.throws(()=>session.execute(command),pattern);assert.equal(session.serialize(),before);assert.deepEqual(session.snapshot(),pos);}
reject(act('read_record',{record:'archive'}),/found/);
reject(act('set_flag',{flag:'access',value:true}),/不允許/);
reject(act('trace_add',{trace:'mentor'}),/不允許/);
reject(act('wait',{minutes:9}),/不允許/);
reject(act('search',{query:'https://external.invalid'}),/controlled/);
reject({type:'advance',choice:'leave'},/不是選擇點/);
reject({type:'interaction',action:{type:'search',query:'A-17',script:'bad'}},/格式/);
const search=act('search',{query:'Ａ-１７ 窗格'});
const pure=P.apply(p,initial,search);
assert.deepEqual(pure.position.interaction,I.apply(p,initial.interaction,search.action).state);
assert.deepEqual(initial,C.start(p),'pure reducer never mutates prior');
assert.deepEqual(pure.position.rpg,initial.rpg);assert.deepEqual(pure.position.state,initial.state);assert.deepEqual(pure.position.firedEvents,initial.firedEvents);
session.execute(search);assert.deepEqual(session.snapshot(),pure.position);assert.deepEqual(session.lastResult().tokens,['a-17','窗格']);
assert.deepEqual(session.interactionView().records.map(x=>x.id),['archive']);assert(!JSON.stringify(session.interactionView()).includes('已讀檔案正文'));
const priorSearch=session.snapshot();
session.execute(act('read_record',{record:'archive'}));assert.equal(C.dialogue(p,session.snapshot()).text,'現在明白了');
assert.equal(session.snapshot().state.visits,1,'page-enter event not rerun');assert.equal(session.snapshot().rpg.time,5,'RPG state must not be touched');
assert(session.interactionView().evidence[0].collected);assert(session.interactionView().notes.some(n=>n.id==='reminder'));
assert(!JSON.stringify(session.interactionView()).includes('HIDDEN RECORD BODY'));
const read=session.snapshot();
session.execute(act('write_note',{note:'personal_memo',title:'My note',text:'原文'}));
reject(act('write_note',{note:'personal_memo',title:'Duplicate',text:'no'}),/duplicate/);
session.execute(act('revise_note',{note:'personal_memo',title:'My note',text:'已修訂'}));assert.equal(session.interactionView().journal[0].text,'已修訂');
const changed=session.snapshot();const restored=P.create(p);restored.load(session.serialize());assert.deepEqual(restored.snapshot(),changed);assert.deepEqual(restored.route(),session.route());
session.rollback();assert.equal(session.interactionView().journal[0].text,'原文');session.rollback();assert.deepEqual(session.snapshot(),read);session.rollback();assert.deepEqual(session.snapshot(),priorSearch);
assert.equal(session.interactionView().records[0].read,false);
session.execute(act('read_record',{record:'archive'}));session.advance();
assert.deepEqual(P.anchor(p,session.snapshot()),{scene:'intro',page:null,kind:'choice'});
assert.deepEqual(session.permissions(),[]);
assert.deepEqual(C.available(p,session.snapshot()).map(x=>x.id),['leave']);
reject(act('search',{query:'A-17'}),/並未授權/);
reject(act('write_note',{note:'memo',title:'No',text:'No'}),/並未授權/);
session.advance('leave');assert.deepEqual(session.permissions(),['write_note']);assert.equal(session.snapshot().scene,'end');
reject(act('search',{query:'A-17'}),/並未授權/);
session.execute(act('write_note',{note:'last_memo',title:'End',text:'離開'}));reject(act('revise_note',{note:'last_memo',title:'End',text:'改'}),/並未授權/);
session.advance();session.advance();assert(session.snapshot().ended);assert.deepEqual(session.permissions(),[]);
reject(act('write_note',{note:'never',title:'No',text:'No'}),/並未授權/);
reject(adv(),/結束/);
const final=session.snapshot(),saved=session.serialize(),parsed=JSON.parse(saved);
assert.equal(parsed.saveVersion,2);assert.deepEqual(parsed.route,session.route());assert(!Object.hasOwn(parsed,'position'));
assert.deepEqual(P.replay(p,parsed.route).position,final);
const loaded=P.create(p);loaded.load(saved);assert.deepEqual(loaded.snapshot(),final);assert.deepEqual(loaded.lastResult(),null);
const malformed=clone(parsed);malformed.route.unshift(act('read_record',{record:'archive'}));const before=loaded.serialize();assert.throws(()=>loaded.load(JSON.stringify(malformed)),/無法重放/);assert.equal(loaded.serialize(),before);
const forgedChoice=clone(parsed);forgedChoice.route.splice(0,2);assert.throws(()=>loaded.load(JSON.stringify(forgedChoice)),/無法重放/);assert.equal(loaded.serialize(),before);
const altered=clone(p);altered.playerCommands.pages[0].actions=['search'];assert.throws(()=>P.create(altered).load(saved),/不相容/);
const snapshot=loaded.snapshot();snapshot.state.visits=99;assert.equal(loaded.snapshot().state.visits,1);
loaded.restart();assert.deepEqual(loaded.snapshot(),initial);assert.equal(loaded.canRollback(),false);assert.equal(loaded.lastResult(),null);
const projectCopy=clone(p),sealed=P.create(projectCopy);projectCopy.playerCommands.pages=[];sealed.execute(search);assert.equal(sealed.interactionView().records[0].title,'檔案 A-17');
assert.equal(JSON.stringify(p),original,'project unchanged');
// Legacy v1 routes are explicit advance-only conversions; no fake migration.
const legacy=P.create(p,[null],1);assert.deepEqual(legacy.route(),[adv()]);assert.equal(legacy.snapshot().index,1);
const webMeta={format:'uge-web-save',project:p.id,revision:'host-media-and-project-revision'};
const oldWeb=JSON.stringify({...webMeta,saveVersion:1,route:[null]});
assert.deepEqual(P.readSave(oldWeb,webMeta),[adv()]);
const priorFormat=P.writeSave([adv()],webMeta,1);assert.deepEqual(JSON.parse(priorFormat).route,[null]);
const v2Web=P.writeSave([search,act('read_record',{record:'archive'}),adv(),adv('leave')],webMeta);assert.equal(JSON.parse(v2Web).saveVersion,2);assert.deepEqual(P.readSave(v2Web,webMeta),JSON.parse(v2Web).route);
assert.throws(()=>P.writeSave([search],webMeta,1),/不能表示/);
assert.throws(()=>P.readSave(oldWeb,{...webMeta,revision:'different'}),/不相容/);
assert.throws(()=>P.normalizeRoute([adv()],1),/舊版/);assert.throws(()=>P.normalizeRoute([null],2));
assert.throws(()=>P.normalizeRoute(new Array(P.MAX_STEPS+1).fill(adv())),/超限/);
assert.throws(()=>P.normalizeRoute(new Array(600).fill(act('write_note',{note:'memo',title:'x',text:'x'.repeat(4096)}))),/超限/);
const sparse=new Array(2);sparse[0]=adv();sparse.alias=adv();assert.throws(()=>P.normalizeRoute(sparse),/格式/);
for(const bad of [
 x=>x.playerCommands.schemaVersion=2,x=>x.playerCommands.pages.push(x.playerCommands.pages[0]),x=>x.playerCommands.pages[0].page='lost',
 x=>x.playerCommands.pages[0].actions=['search','search'],x=>x.playerCommands.pages[0].actions=['set_flag'],x=>x.playerCommands.pages[0].actions=[],
 x=>x.playerCommands.pages[0].script='bad',x=>{delete x.interaction;}
]){const q=clone(p);bad(q);assert(P.validate(q).errors.length);assert.throws(()=>P.create(q));}
assert.deepEqual(P.validate(C.fresh()).errors,[]);const no=C.fresh();assert.deepEqual(P.create(no).permissions(),[]);
// Session save format is available to old Web hosts without bringing their
// entire Core source into the standalone page: pass matching host C/I, or use
// only the pure interaction/route helpers with C=null.
const exported=vm.runInNewContext('('+P.portableRuntime.toString()+')',Object.create(null),{codeGeneration:{strings:false,wasm:false}})(null,I);
assert.equal(JSON.stringify(exported.applyInteraction(p,initial,search)),JSON.stringify(pure));
assert.equal(JSON.stringify(exported.readSave(v2Web,webMeta)),JSON.stringify(P.readSave(v2Web,webMeta)));
console.log('OK page-granted interaction commands: strict permissions, authored effects, pure RPG-preserving reducer, gated choice, versioned replay/rollback/legacy, save bounds and hostile command refusal.');
