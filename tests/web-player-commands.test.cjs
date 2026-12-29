'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../src/core.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js'),P=require('../src/player-commands.js'),W=require('../src/web-adapter.js');
const adv=(choice=null)=>({type:'advance',choice}),act=(type,fields)=>({type:'interaction',action:{type,...fields}});
function fixture(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('結局');
 p.id='web_direct_commands';p.title='可操作的檔案室';s.id='intro';s.pages[0].id='terminal';s.pages[0].text='尚未讀取';p.entry=s.id;end.id='finished';end.pages[0].id='end_note';end.pages[0].text='已完成';p.scenes.push(end);
 p.variables=[{id:'visits',name:'Visits',type:'int',min:0,max:9,initial:0}];
 p.rpg=R.empty();p.rpgSeed=9;p.interaction=I.empty();
 p.interaction.flags=[{id:'opened',initial:false}];
 p.interaction.records=[{id:'record_one',title:'A-17 檔案',text:'讀完的正文',tokens:['a-17','窗格'],when:[],effects:[{type:'set_flag',flag:'opened',value:true},{type:'reveal_evidence',evidence:'map'},{type:'collect_evidence',evidence:'map'}]},{id:'secret',title:'NEVER_REVEAL_TITLE',text:'NEVER_REVEAL_BODY',tokens:['secret'],when:[{kind:'flag',flag:'opened',value:false},{kind:'flag',flag:'opened',value:true}],effects:[]}];
 p.interaction.evidence=[{id:'map',title:'已取得的地圖',text:'證物內容',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'opened',value:true}],collectWhen:[]}];
 p.interaction.dialogue=[{page:'terminal',variants:[{id:'read_reply',tone:null,text:'我知道了',when:[{kind:'record',record:'record_one',read:true}]}]}];
 p.playerCommands={schemaVersion:1,pages:[{page:'terminal',actions:['search','read_record','write_note','revise_note']},{page:'end_note',actions:['write_note']}]};
 p.events=[{id:'entry_once',name:'entry',trigger:{kind:'page_enter',target:'terminal'},once:true,when:[],effects:[{variable:'visits',op:'add',value:1}],rpgActions:[{type:'wait',minutes:5}]}];
 s.choices=[{id:'go',label:'離開檔案室',target:'finished',when:[],effects:[],interactionWhen:[{kind:'record',record:'record_one',read:true}]}];
 return p;
}
function run(){
 const p=fixture(),pre=W.preflight(p);assert.deepEqual(pre.errors,[]);assert.equal(pre.dynamicVerified,false);assert(pre.authoredScan.dead.includes('intro'));
 const web=W.createRuntime(p),core=P.create(p);
 assert.deepEqual(web.snapshot(),core.snapshot());assert.equal(web.hasPlayerCommands,true);
 const commands=[act('search',{query:'Ａ-１７ 窗格'}),act('read_record',{record:'record_one'}),act('write_note',{note:'player_note_1',title:'我的手記',text:'初稿'}),act('revise_note',{note:'player_note_1',title:'我的手記',text:'修訂'}),adv(),adv('go')];
 function step(cmd){const a=cmd.type==='interaction'?web.interact(cmd.action).position:web.advance(cmd.choice);assert.deepEqual(a,core.execute(cmd).position);assert.deepEqual(web.snapshot(),core.snapshot());}
 const before=web.serialize();assert.throws(()=>web.interact({type:'read_record',record:'record_one'}),/found/);assert.equal(web.serialize(),before);
 step(commands[0]);assert(!web.interactionView().records[0].read);assert.equal(web.snapshot().rpg.time,5);
 step(commands[1]);assert.equal(web.dialogue().text,'我知道了');assert.equal(web.rpgLog().length,0);assert(web.interactionView().evidence[0].collected);
 assert.equal(web.backlog().length,2,'Only original and changed variant enter backlog');
 step(commands[2]);step(commands[3]);assert.equal(web.backlog().length,2);assert.equal(web.interactionView().journal[0].text,'修訂');
 const saved=web.serialize(),snapshot=web.snapshot();assert.equal(JSON.parse(saved).saveVersion,2);assert.deepEqual(web.route(),commands.slice(0,4));
 web.rollback();core.rollback();assert.deepEqual(web.snapshot(),core.snapshot());assert.equal(web.interactionView().journal[0].text,'初稿');
 web.load(saved);assert.deepEqual(web.snapshot(),snapshot);core.execute(commands[3]);
 step(commands[4]);assert.deepEqual(web.permissions(),[]);assert.deepEqual(web.options().map(c=>c.id),['go']);
 const denied=web.serialize();assert.throws(()=>web.interact({type:'search',query:'a-17'}),/授權/);assert.equal(web.serialize(),denied);
 step(commands[5]);assert.deepEqual(web.permissions(),['write_note']);assert.throws(()=>web.interact({type:'revise_note',note:'player_note_1',title:'X',text:'X'}),/授權/);
 const end=web.snapshot(),lastSave=web.serialize();
 const other=W.createRuntime(p);other.load(lastSave);assert.deepEqual(other.snapshot(),end);
 const forged=JSON.parse(lastSave);forged.route.push(act('search',{query:'a-17'}));const prior=other.serialize();assert.throws(()=>other.load(JSON.stringify(forged)),/授權/);assert.equal(other.serialize(),prior);
 const old=JSON.parse(W.createRuntime(p).serialize());old.saveVersion=1;old.route=[null];const migrated=W.createRuntime(p);migrated.load(JSON.stringify(old));assert.deepEqual(migrated.route(),[adv()]);assert.equal(JSON.parse(migrated.serialize()).saveVersion,2);
 const legacyProject=C.fresh(),legacy=W.createRuntime(legacyProject);legacy.advance();assert.equal(JSON.parse(legacy.serialize()).saveVersion,1);assert.deepEqual(legacy.route(),[null]);assert.equal(legacy.hasPlayerCommands,false);assert.throws(()=>legacy.interact({type:'search',query:'x'}),/未啟用/);
 const bad=fixture();bad.playerCommands.pages[0].actions.push('wait');assert(W.preflight(bad).errors.length);assert.throws(()=>W.compile(bad));
 console.log('OK Web dynamic player: core reducer parity, permissions, dialogue/backlog, rollback, v2 command replay and v1 legacy save compatibility.');
}
if(require.main===module){if(process.argv[2]==='--fixture')fs.writeFileSync(process.argv[3],W.compile(fixture()),'utf8');else run();}
module.exports={fixture};
