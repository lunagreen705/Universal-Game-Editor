'use strict';
const assert=require('node:assert/strict');
const C=require('../src/core.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js'),P=require('../src/player-commands.js'),W=require('../src/web-adapter.js'),K=require('../src/checkpoint-v2.js');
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
const p=fixture();
const commands=[act('search',{query:'Ａ-１７ 窗格'}),act('read_record',{record:'archive'}),act('write_note',{note:'memo',title:'Note',text:'原文'}),act('revise_note',{note:'memo',title:'Note',text:'修訂'}),adv(),adv('leave'),adv(),adv()];
const original=JSON.stringify(p),player=P.create(p,commands),cp=K.create(p,commands);
assert.deepEqual(cp.position,player.snapshot());assert.equal(cp.webRevision,null);assert.equal(cp.webLocaleRevision,null);
assert.deepEqual(cp.route.map(s=>s.command),commands);assert.deepEqual(cp.route[0].from,cp.route[0].to);
assert.equal(cp.position.rpg.time,5);assert.equal(cp.position.state.visits,1);assert.deepEqual(cp.position.firedEvents,['entry_event']);
assert.equal(cp.position.interaction.journal[0].text,'修訂');
assert.deepEqual(K.verify(p,K.serialize(p,cp)).checkpoint,cp);
assert.deepEqual(K.importSave(p,player.serialize(),{engine:'player'}),cp);
assert.equal(K.exportSave(p,cp,'player'),player.serialize());
assert.throws(()=>K.exportSave(p,cp,'web'),/bindWeb/);
assert.throws(()=>K.verify(p,cp,{webOptions:{}}),/bindWeb/);
const opts={webOptions:{}},bound=K.bindWeb(p,cp,{}),web=W.createRuntime(p);
for(const cmd of commands)cmd.type==='advance'?web.advance(cmd.choice):web.interact(cmd.action);
assert.deepEqual(K.create(p,commands,opts),bound);
assert.deepEqual(K.verify(p,bound,opts).position,web.snapshot());
assert.equal(K.exportSave(p,bound,'web',opts),web.serialize());
assert.deepEqual(K.importSave(p,web.serialize(),{engine:'web',...opts}),bound);
assert.throws(()=>K.importSave(p,web.serialize(),{engine:'web'}),/明確提供/);
assert.throws(()=>K.verify(p,bound),/原始匯出/);
assert.throws(()=>K.exportSave(p,bound,'player',opts),/acknowledgeUnboundPlayer/);
assert.equal(K.exportSave(p,bound,'player',{...opts,acknowledgeUnboundPlayer:true}),player.serialize());
assert.deepEqual(K.importSave(p,player.serialize(),{engine:'player',...opts}),bound);
for(const engine of ['godot','unity','unreal','godot-av','renpy','v1']) {
 assert.throws(()=>K.exportSave(p,bound,engine,opts),/不支援/);
 assert.throws(()=>K.importSave(p,web.serialize(),{engine,...opts}),/不支援/);
}
for(const edit of [x=>x.position.state.visits++,x=>x.position.rpg.time++,x=>x.position.firedEvents=[],x=>x.position.interaction.journal[0].text='forged',x=>x.route[0].to.page='ending',x=>x.route[1].command.action.record='sealed_record',x=>x.route[0].command.extra=1,x=>x.entry.page='other',x=>x.webRevision='tampered',x=>x.webLocaleRevision='tampered',x=>x.schemaVersion=1]){
 const bad=clone(bound);edit(bad);assert.throws(()=>K.verify(p,bad,opts));
}
const old=clone(p);old.title+=' changed';assert.throws(()=>K.verify(old,bound,opts),/不相容/);
const v1=P.writeSave([adv()],{format:P.FORMAT,project:p.id,revision:P.revision(p)},1);
assert.throws(()=>K.importSave(p,v1,{engine:'player'}),/只接受 v2/);
const n=clone(p);const pg=n.scenes[0].pages[0];n.assets=[{id:'art',name:'Art',kind:'image',path:'art.png',status:'approved',notes:''}];pg.direction={durationMs:0};pg.cues=[{id:'sprite',at:0,type:'sprite.set',slot:'actor',asset:'art',layer:10,x:.5,y:1,scale:1,opacity:1,role:'body'}];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
const media={media:[{id:'art',mime:'image/png',bytes:png}]},mopt={webOptions:media},mcp=K.create(n,commands,mopt),ms=K.exportSave(n,mcp,'web',mopt);
assert.deepEqual(K.importSave(n,ms,{engine:'web',...mopt}),mcp);assert.notEqual(mcp.webRevision,mcp.revision);
assert.throws(()=>K.verify(n,mcp,opts),/缺少/);
const changed=Buffer.from(png);changed[changed.length-1]^=1;
const badMedia={webOptions:{media:[{id:'art',mime:'image/png',bytes:changed}]}};
assert.throws(()=>K.verify(n,mcp,badMedia),/媒體修訂/);
assert.throws(()=>K.importSave(n,ms,{engine:'web',...badMedia}),/不相容/);
const L=require('../src/localization.js'),catalog=L.exportCatalog(p,{sourceLocale:'zh-TW',targetLocale:'en'});
for(const e of catalog.entries)e.translation='EN '+e.source;
const pack=W.approveLocale(p,catalog),localOpts={webOptions:{locales:[pack]}},localized=K.create(p,commands,localOpts);
assert.equal(localized.webRevision,bound.webRevision);
assert.notEqual(localized.webLocaleRevision,bound.webLocaleRevision);
assert.throws(()=>K.verify(p,localized,opts),/媒體修訂/);
assert.deepEqual(K.importSave(p,web.serialize(),{engine:'web',...localOpts}),localized);
assert.deepEqual(K.verify(p,localized,localOpts).position,bound.position);
assert.equal(JSON.stringify(p),original);
console.log('OK dynamic checkpoint v2: actual Web + independent player full typed commands, state/anchor parity, media, tamper, strict version/adapter refusal.');
