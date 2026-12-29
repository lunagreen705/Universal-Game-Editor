'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../src/core.js'),W=require('../src/web-adapter.js'),D=require('../src/direction.js'),R=require('../src/rpg.js'),I=require('../src/interaction.js');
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
 assertRefuse(q=>q.rpg={});const authorOnly=fixture();authorOnly.assets.push({id:'asset1',kind:'image',name:'未完成',path:'x.png',status:'draft',notes:''});assert(W.preflight(authorOnly).warnings.some(x=>x.includes('不嵌入')));assertRefuse(q=>q.tables.push({id:'tbl',name:'Table',columns:[],rows:[],script:'unsafe'}));
 assertRefuse(q=>q.scenes[0].pages[0].cues.push({id:'q'}));assertRefuse(q=>q.scenes[0].foo='unhandled');assertRefuse(q=>q.scenes[0].choices[0].target='missing');
 const dead=fixture();dead.events=[];dead.scenes[0].choices=dead.scenes[0].choices.filter(x=>x.id==='leave');assert(W.preflight(dead).errors.length);
 runMediaTests();runRpgTests();runInteractionTests();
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
function rpgFixture(){
 const p=fixture();p.rpg=R.empty();p.rpgSeed=98765;
 p.characters.push({id:'merchant',name:'商人'},{id:'enemy',name:'敵人'});
 const r=p.rpg;
 r.stats=[{id:'hp',name:'生命',min:0,max:30,initial:30},{id:'attack',name:'攻擊',min:0,max:30,initial:5},{id:'defense',name:'防禦',min:0,max:50,initial:0}];r.hpStat='hp';r.slots=['hand'];
 r.items=[{id:'sword',name:'劍',kind:'equipment',slot:'hand',bonuses:{attack:8}},{id:'potion',name:'藥水',kind:'consumable',effects:{hp:15}},{id:'gem',name:'寶石',kind:'material'}];
 r.locations=[{id:'town',name:'城鎮'},{id:'forest',name:'森林'}];r.routes=[{id:'north',from:'town',to:'forest',minutes:60}];
 r.skills=[{id:'slash',name:'斬擊',attackStat:'attack',defenseStat:'defense',damageCount:1,damageSides:6,damageBonus:20}];
 const actor=(id,character,stats,items,coins,location)=>({id,character,stats,items,coins,location,equipment:{},schedule:[],skills:['slash']});
 r.actors=[actor('hero','speaker_one',{hp:10},{sword:1,potion:1,gem:2},100,'town'),actor('vendor','merchant',{}, {potion:10},100,'town'),actor('foe','enemy',{hp:5},{},0,'forest')];
 r.shops=[{id:'shop',actor:'vendor',offers:[{item:'potion',buy:8,sell:4}]}];
 p.events.find(e=>e.id==='scene_once').rpgActions=[{type:'equip',actor:'hero',item:'sword'},{type:'consume',actor:'hero',item:'potion'},{type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:2},{type:'check',actor:'hero',stat:'attack',sides:20,difficulty:18}];
 p.events.find(e=>e.id==='choice_once').rpgActions=[{type:'travel',actor:'hero',to:'forest'},{type:'combat_start',teams:[['hero'],['foe']]}];
 const hit=event('battle','page_enter','bridge_text',true,[],[]);hit.rpgActions=[{type:'attack',actor:'hero',target:'foe',skill:'slash'}];p.events.push(hit);
 const rest=event('rest','page_enter','finish_text',true,[],[]);rest.rpgActions=[{type:'wait',minutes:5}];p.events.push(rest);
 // Typed static data is intentionally shown as a read-only reader catalog.
 p.assets.push({id:'codex_art',name:'圖鑑圖',kind:'image',path:'art/codex.png',status:'approved',notes:''});
 p.tables=[{id:'codex',name:'資料圖鑑',columns:[
  {id:'text',name:'文字',type:'string',required:true},
  {id:'value',name:'整數',type:'int',required:false},
  {id:'flag',name:'布林',type:'bool',required:true},
  {id:'person',name:'角色',type:'character',required:false},
  {id:'asset',name:'素材',type:'asset',required:false},
  {id:'related',name:'關聯',type:'row',table:'codex',required:false}
 ],rows:Array.from({length:27},(_,i)=>({id:'row_'+i,values:{text:i===0?unsafe:'第 '+i+' 列',value:i,flag:i%2===0,person:'speaker_one',asset:'codex_art',related:'row_0'}}))}];
 return p;
}
function runRpgTests(){
 const p=rpgFixture(),pre=W.preflight(p);
 assert.deepEqual(pre.errors,[]);assert(pre.warnings.some(x=>x.includes('唯讀圖鑑')));
 let core=C.start(p);const a=W.createRuntime(p);
 assert.deepEqual(a.snapshot(),core);
 assert.equal(a.rpgState().actors.hero.stats.hp,25);assert.equal(a.rpgState().actors.hero.items.potion,2);assert.equal(a.rpgState().actors.hero.coins,84);
 assert.equal(a.rpgLog().length,4);assert.equal(a.rpgLog()[3].result.type,'check');assert.equal(typeof a.rpgLog()[3].result.roll,'number');
 const initial=a.serialize(),startRng=a.rpgState().rng;
 function step(cmd=null){a.advance(cmd);core=C.next(p,core,cmd);assert.deepEqual(a.snapshot(),core);}
 step();assert.equal(a.rpgLog().length,0);
 step('repeat');assert.equal(a.rpgState().rng,startRng);assert.equal(a.rpgState().actors.hero.coins,84);
 a.rollback();core=C.next(p,C.start(p));assert.deepEqual(a.snapshot(),core);
 step('leave');assert.equal(a.rpgState().time,60);assert.equal(a.rpgState().combat.winner,0);assert.equal(a.rpgState().actors.foe.stats.hp,0);assert.equal(a.rpgLog().length,3);
 const saved=a.serialize(),battle=a.snapshot(),battleLog=a.rpgLog();const b=W.createRuntime(p);b.load(saved);assert.deepEqual(b.snapshot(),battle);assert.deepEqual(b.rpgLog(),battleLog);
 step();step();assert.equal(a.rpgState().time,65);assert.equal(a.rpgState().combat,null);
 a.rollback();a.rollback();assert.deepEqual(a.snapshot(),battle);assert.deepEqual(a.rpgLog(),battleLog);
 const unchanged=a.serialize(),invalid=JSON.parse(saved);invalid.route[invalid.route.length-1]='hidden';assert.throws(()=>a.load(JSON.stringify(invalid)));assert.equal(a.serialize(),unchanged);assert.deepEqual(a.snapshot(),battle);
 b.load(initial);assert.equal(b.rpgState().rng,startRng);
 const copy=a.rpgState();copy.actors.hero.coins=0;assert.equal(a.rpgState().actors.hero.coins,84);
 const changed=fixture();changed.rpg=R.empty();changed.rpgSeed=0;assert.throws(()=>W.compile(changed),/種子/);
 const fail=rpgFixture();fail.events.find(e=>e.id==='choice_once').rpgActions.unshift({type:'consume',actor:'hero',item:'potion'},{type:'consume',actor:'hero',item:'potion'},{type:'consume',actor:'hero',item:'potion'});
 const source=JSON.stringify(fail);assert(W.preflight(fail).errors.some(x=>x.includes('RPG 動作')));assert.throws(()=>W.compile(fail),/RPG 動作/);assert.equal(JSON.stringify(fail),source);
 const bad=rpgFixture();bad.tables[0].rows[0].values.related='missing';assert.throws(()=>W.compile(bad));
 const html=W.compile(p);assert(html.includes('id="rpg-panel"'));assert(html.includes('id="catalog-table"'));assert(!html.includes(unsafe));
 console.log('OK authored RPG events: core equality, seeded results, once transactions, rollback and save replay; route failure refusal and typed static catalog.');
}
function interactionFixture(){
 const p={
  format:'universal-game-project',schemaVersion:1,id:'project_interaction_web',title:'檯燈故事',entry:'intro',
  characters:[{id:'listener',name:'訪客'},{id:'mentor',name:'導師'}],
  variables:[{id:'informed',name:'知情',type:'bool',initial:false}],assets:[],tables:[],rpg:R.empty(),rpgSeed:73,interaction:I.empty(),events:[],
  scenes:[
   stage('intro','開場',[page('greeting','初次見面','listener')],[choice('investigate','搜尋檔案','archive'),choice('finish','離開','closing',[when('informed','eq',true)])]),
   stage('archive','檔案室',[page('archive_text','檔案室，請選擇。')],[choice('read','閱讀檔案','intro'),choice('skip','略過檔案','closing')]),
   stage('closing','結局',[page('end_text','故事結束')])
  ]
 };
 const x=p.interaction;
 x.flags=[{id:'permission',initial:false},{id:'unlocked',initial:false}];
 x.tones=[{id:'warm',name:'溫柔',initial:0}];
 x.traces=[{id:'mentor_trace',name:'導師留痕',character:'mentor',when:[],effects:[{tone:'warm',op:'set',value:20}]},{id:'listener_trace',name:'訪客留痕',character:'listener',when:[],effects:[{tone:'warm',op:'add',value:30}]}];
 x.evidence=[
  {id:'map',title:'地圖',text:'已揭露的地圖',initiallyRevealed:true,revealWhen:[],collectWhen:[]},
  {id:'window',title:'七彩玻璃窗',text:'窗格線索 '+unsafe,initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'unlocked',value:true}],collectWhen:[{kind:'record',record:'archive_record',read:true}]},
  {id:'secret_evidence',title:'FROM_HIDDEN_EVIDENCE',text:'SECRET_EVIDENCE_BODY',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'permission',value:true}],collectWhen:[]}
 ];
 x.records=[
  {id:'archive_record',title:'A-17 檔案',text:'READ_ONLY_ARCHIVE_BODY '+unsafe,tokens:['A-17','窗格'],when:[{kind:'evidence',evidence:'map',status:'collected'}],effects:[{type:'set_flag',flag:'unlocked',value:true},{type:'reveal_evidence',evidence:'window'},{type:'collect_evidence',evidence:'window'},{type:'unlock_note',note:'followup'}]},
  {id:'secret_record',title:'FROM_HIDDEN_RECORD',text:'SECRET_RECORD_BODY',tokens:['A-17'],when:[{kind:'flag',flag:'permission',value:true}],effects:[]}
 ];
 x.notes=[{id:'first_note',title:'初始筆記',text:'已經知道',initiallyUnlocked:true,when:[]},{id:'followup',title:'追蹤記錄',text:'明天再查',initiallyUnlocked:false,when:[{kind:'evidence',evidence:'window',status:'collected'}]},{id:'secret_note',title:'FROM_HIDDEN_NOTE',text:'SECRET_NOTE_BODY',initiallyUnlocked:false,when:[{kind:'flag',flag:'permission',value:true}]}];
 x.dialogue=[{page:'greeting',variants:[{id:'warm_reply',tone:'warm',text:'現在我懂你的意思。',when:[{kind:'trace_order',traces:['mentor_trace','listener_trace'],mode:'exact'},{kind:'tone',tone:'warm',op:'gte',value:50}]}]}];
 p.scenes[0].choices[0].interactionWhen=[{kind:'record',record:'archive_record',read:false}];
 p.scenes[0].choices[1].interactionWhen=[{kind:'note',note:'followup',unlocked:true}];
 p.scenes[1].choices[0].interactionWhen=[{kind:'record',record:'archive_record',read:false}];
 const ev=(id,kind,target,once,checks,actions)=>({...event(id,kind,target,once,[],[]),interactionWhen:checks,interactionActions:actions});
 p.events=[
  ev('capture_mentor','scene_enter','intro',true,[],[{type:'trace_add',trace:'mentor_trace'}]),
  {...ev('become_informed','scene_enter','intro',true,[{kind:'record',record:'archive_record',read:true}],[]),effects:[effect('informed','set',true)]},
  {...ev('search_archive','choice','investigate',true,[],[{type:'collect_evidence',evidence:'map'},{type:'search',query:'Ａ-１７ 窗格'}]),rpgActions:[{type:'wait',minutes:5}]},
  {...ev('read_archive','choice','read',true,[],[{type:'read_record',record:'archive_record'},{type:'trace_add',trace:'listener_trace'},{type:'write_note',note:'memo',title:'我的備忘',text:'已閱讀資料'}]),rpgActions:[{type:'wait',minutes:10}]}
 ];
 return p;
}
function runInteractionTests(){
 const p=interactionFixture(),pre=W.preflight(p);assert.deepEqual(pre.errors,[]);assert(pre.warnings.some(x=>x.includes('不適合保密')));
 let core=C.start(p);const a=W.createRuntime(p);
 function same(){assert.deepEqual(a.snapshot(),core);assert.deepEqual(a.dialogue(),C.dialogue(p,core));assert.deepEqual(a.interactionView(),I.view(p,core.interaction));}
 function step(cmd=null){a.advance(cmd);core=C.next(p,core,cmd);same();}
 same();assert.equal(a.view().text,'初次見面');assert.equal(a.interactionView().traceOrder[0].id,'mentor_trace');
 assert(!JSON.stringify(a.interactionView()).includes('FROM_HIDDEN'));
 step();assert.deepEqual(a.options().map(x=>x.id),['investigate']);
 step('investigate');assert.equal(a.rpgState().time,5);assert.equal(a.interactionView().records[0].title,'A-17 檔案');assert(!a.interactionView().records[0].read);assert(!JSON.stringify(a.interactionView()).includes('READ_ONLY_ARCHIVE_BODY'));
 const beforeRead=a.snapshot(),beforeSave=a.serialize();
 step();step('read');
 assert.equal(a.rpgState().time,15);assert.equal(a.view().text,'現在我懂你的意思。');assert.equal(a.dialogue().tone,'warm');assert.equal(a.snapshot().state.informed,true);
 assert.deepEqual(a.interactionView().traceOrder.map(t=>t.id),['mentor_trace','listener_trace']);
 assert.equal(a.interactionView().toneScores.warm,50);
 assert(a.interactionView().notes.some(n=>n.id==='followup'));assert(a.interactionView().evidence.some(e=>e.id==='window'&&e.collected));assert(a.interactionView().records[0].text.includes('READ_ONLY_ARCHIVE_BODY'));
 assert(!JSON.stringify(a.interactionView()).includes('FROM_HIDDEN'));
 const afterRead=a.snapshot(),saved=a.serialize(),b=W.createRuntime(p);b.load(saved);assert.deepEqual(b.snapshot(),afterRead);assert.deepEqual(b.dialogue(),a.dialogue());assert.deepEqual(b.interactionView(),a.interactionView());
 a.rollback();a.rollback();assert.deepEqual(a.snapshot(),beforeRead);assert(!a.interactionView().records[0].read);assert(!JSON.stringify(a.interactionView()).includes('READ_ONLY_ARCHIVE_BODY'));
 a.load(saved);core=C.start(p);for(const cmd of JSON.parse(saved).route)core=C.next(p,core,cmd);same();
 step();assert.deepEqual(a.options().map(x=>x.id),['finish']);step('finish');assert.equal(a.view().kind,'page');
 const forged=JSON.parse(saved);forged.route[1]='finish';const original=a.serialize();assert.throws(()=>a.load(JSON.stringify(forged)));assert.equal(a.serialize(),original);
 b.load(beforeSave);assert.deepEqual(b.snapshot(),beforeRead);
 const changed=interactionFixture();changed.interaction.notes[0].text+='變更';assert.throws(()=>W.createRuntime(changed).load(saved),/不相容/);
 const failure=interactionFixture();failure.events.find(e=>e.id==='read_archive').interactionActions.unshift({type:'collect_evidence',evidence:'secret_evidence'});
 let failPos=C.start(failure);for(const cmd of [null,'investigate',null])failPos=C.next(failure,failPos,cmd);const prior=JSON.stringify(failPos);
 assert.throws(()=>C.next(failure,failPos,'read'),/敘事互動/);assert.equal(JSON.stringify(failPos),prior);assert.equal(failPos.rpg.time,5);
 assert(W.preflight(failure).errors.some(x=>x.includes('敘事互動')));assert.throws(()=>W.compile(failure),/敘事互動/);
 const unknown=interactionFixture();unknown.events[0].interactionActions.push({type:'eval',code:'bad'});assert.throws(()=>W.compile(unknown));
 const html=W.compile(p);assert(html.includes('id="interaction-panel"'));assert(!html.includes(unsafe));assert(html.includes('\u003c/script\u003e'));
 console.log('OK Web narrative interaction: exact Core state/dialogue, gated choices, hidden view, ordered traces, authored search/read/note, cross-module failure refusal and replay.');
}
if(require.main===module){if(process.argv[2]==='--fixture')fs.writeFileSync(process.argv[3],W.compile(fixture()),'utf8');else if(process.argv[2]==='--media-fixture'){const {p,media}=mediaFixture();fs.writeFileSync(process.argv[3],W.compile(p,{media}),'utf8');}else if(process.argv[2]==='--rpg-fixture')fs.writeFileSync(process.argv[3],W.compile(rpgFixture()),'utf8');else if(process.argv[2]==='--interaction-fixture')fs.writeFileSync(process.argv[3],W.compile(interactionFixture()),'utf8');else runTests();}
module.exports={fixture,mediaFixture,rpgFixture,interactionFixture};
