const assert=require('node:assert/strict'),crypto=require('node:crypto'),C=require('../src/core.js'),Review=require('../src/review.js'),L=require('../src/localization.js');
const checkHash=x=>assert.equal(Review.fingerprint(x),'sha256:'+crypto.createHash('sha256').update(Review.canonical(x),'utf8').digest('hex'));
for(const x of [null,'','Hello','漢字🌓\u0301',{},[],{'z':2,'a':[null,false,0,'🙂']},'a'.repeat(1000),'\ud800'])checkHash(x);
assert.equal(Review.fingerprint({c:3,a:1,b:2}),Review.fingerprint({a:1,b:2,c:3}));
assert.notEqual(Review.fingerprint([1,2]),Review.fingerprint([2,1]));
assert.throws(()=>Review.fingerprint({x:NaN}),/JSON/);assert.throws(()=>Review.fingerprint({x:undefined}),/JSON/);
const base=C.fresh(),s=base.scenes[0],second=C.scene('第二幕');base.scenes.push(second);s.id='scene_a';second.id='scene_b';base.entry=s.id;
base.characters.push({id:'nora',name:'諾拉',extra:'保留'});s.pages[0].id='page_a';s.pages[0].speaker='nora';s.pages[0].text='「你好，世界！」🌙';
second.pages[0].id='page_b';second.pages[0].text='開始';s.choices=[{id:'choice_start',label:'前進',target:second.id,when:[],effects:[]}];base.extra={arbitrary:'不得遺漏',data:[1,2,3],obj:{null:null}};
assert.deepEqual(C.validate(base).errors,[]);
const draft=C.clone(base);draft.scenes[0].pages[0].text='「您好，世界！」✨';draft.scenes[0].title='第一幕';draft.characters[0].name='Nora';draft.scenes[1].pages.push(draft.scenes[0].pages.splice(0,1)[0]);draft.scenes[0].pages.push({...C.scene().pages[0],id:'page_new',text:'新頁'});draft.extra.data.push(4);
assert.deepEqual(C.validate(draft).errors,[]);
const patch=Review.prepare(base,draft);
assert.equal(patch.projectId,base.id);assert.equal(patch.changes.filter(c=>c.kind==='page'&&c.id==='page_a'&&c.position.after.parent===second.id).length,1);
assert(patch.changes.some(c=>c.kind==='project'&&c.fields.some(f=>f.field==='extra')));
assert(patch.changes.some(c=>c.kind==='page'&&c.op==='add'&&c.id==='page_new'));
assert(patch.changes.some(c=>c.kind==='character'&&c.id==='nora'&&c.fields[0].field==='name'));
assert.equal(Review.prepare(base,draft).reportFingerprint,patch.reportFingerprint);
const rev=C.clone(base);rev.scenes.reverse();assert(Review.prepare(base,rev).changes.some(c=>c.op==='move'&&c.kind==='scene'));
assert.throws(()=>Review.approve(patch),/明確核准/);assert.throws(()=>Review.approve(patch,patch.candidateFingerprint),/明確核准/);
const approved=Review.approve(patch,patch.reportFingerprint);assert.deepEqual(Review.apply(base,patch,approved),draft);assert.equal(base.scenes[0].pages[0].text,'「你好，世界！」🌙');
const changed=C.clone(base);changed.title='changed';assert.throws(()=>Review.apply(changed,patch,approved),/基準指紋/);
let tampered=C.clone(patch);tampered.candidate.title='not approved';assert.throws(()=>Review.apply(base,tampered,approved),/指紋/);
tampered=C.clone(patch);tampered.changes=[];assert.throws(()=>Review.apply(base,tampered,approved),/指紋/);
const bogus=C.clone(approved);bogus.candidateFingerprint=patch.baseFingerprint;assert.throws(()=>Review.apply(base,patch,bogus),/作者核准/);
assert.throws(()=>Review.prepare(base,C.fresh()),/ID/);const invalid=C.clone(draft);invalid.scenes[0].choices[0].target='gone';assert.throws(()=>Review.prepare(base,invalid),/不存在|無效/);
const none=Review.prepare(base,C.clone(base));assert.equal(none.changes.length,0);assert.throws(()=>Review.approve(none,none.reportFingerprint),/沒有需核准/);
const catalog=L.exportCatalog(base,{sourceLocale:'zh-tw',targetLocale:'en-us'});
assert.equal(catalog.sourceLocale,'zh-TW');assert.equal(catalog.targetLocale,'en-US');assert.equal(L.importCatalog(base,catalog).translated,0);
assert.throws(()=>L.apply(base,catalog),/未翻譯/);assert.deepEqual(L.apply(base,catalog,{allowIncomplete:true}),base);
const catalogProject=C.clone(base);const source=L.exportCatalog(base,{sourceLocale:'zh-TW',targetLocale:'ja'});for(const e of source.entries)e.translation='訳：'+e.source;
source.reviewerNotes={value:'保留'};assert.deepEqual(L.importCatalog(base,source).catalog.reviewerNotes,source.reviewerNotes);const localized=L.apply(base,source);assert.equal(localized.characters[0].name,'訳：諾拉');assert.equal(localized.scenes[0].pages[0].text,'訳：「你好，世界！」🌙');assert.equal(localized.scenes[0].choices[0].label,'訳：前進');
assert.equal(localized.scenes[0].choices[0].target,second.id);assert.deepEqual(localized.extra,base.extra);assert.deepEqual(base,catalogProject);
assert.equal(L.importCatalog(rev,source).translated,source.entries.length); // source keys insensitive to order
assert.throws(()=>L.importCatalog(draft,source),/已過期/);let bad=C.clone(source);bad.entries.pop();assert.throws(()=>L.importCatalog(base,bad),/缺失/);
bad=C.clone(source);bad.entries.push(bad.entries[0]);assert.throws(()=>L.importCatalog(base,bad),/重複/);
bad=C.clone(source);bad.entries[0].source='forged';assert.throws(()=>L.importCatalog(base,bad),/指紋/);
bad=C.clone(source);bad.entries.find(e=>e.key==='choice/choice_start/label').translation='';assert.throws(()=>L.importCatalog(base,bad),/空白/);
bad=C.clone(source);bad.entries[0].key='page/lost/text';assert.throws(()=>L.importCatalog(base,bad),/不存在/);
bad=C.clone(source);bad.entries[0].translation=2;assert.throws(()=>L.importCatalog(base,bad),/字串/);
bad=C.clone(source);bad.projectId='other';assert.throws(()=>L.importCatalog(base,bad),/不符/);
assert.throws(()=>L.exportCatalog(base,{targetLocale:'zh-TW'}),/不同/);
console.log('OK canonical SHA-256, stable-ID review/explicit approval, stale patch protection, complete Unicode localization and source verification.');

// New optional RPG + interaction display strings. IDs can legally overlap
// across subsystem kinds; keys remain distinct and translations never touch rules.
const RPG=require('../src/rpg.js'),I=require('../src/interaction.js'),M=require('../src/manuscript.js');
const expanded=C.clone(base);
expanded.rpg={
 stats:[{id:'shared',name:'力量',min:0,max:100,initial:5},{id:'hp',name:'生命',min:0,max:100,initial:20}],
 slots:['weapon'],
 items:[{id:'shared',name:'道具',kind:'equipment',slot:'weapon',bonuses:{shared:2}}],
 actors:[{id:'actor_fixture',character:'nora',stats:{hp:20},items:{shared:1},coins:3,location:'shared',equipment:{weapon:'shared'},schedule:[],skills:['shared']}],
 shops:[],locations:[{id:'shared',name:'地點'}],routes:[],
 skills:[{id:'shared',name:'技能',attackStat:'shared',defenseStat:'shared',damageCount:1,damageSides:6,damageBonus:1}],
 hpStat:'hp'
};
expanded.interaction={
 flags:[{id:'shared',initial:true}],
 tones:[{id:'shared',name:'語氣',initial:1}],
 traces:[{id:'shared',name:'留痕',character:'nora',when:[{kind:'flag',flag:'shared',value:true}],effects:[{tone:'shared',op:'add',value:2}]}],
 evidence:[{id:'shared',title:'證物題',text:'證物正文',initiallyRevealed:true,revealWhen:[],collectWhen:[]}],
 records:[{id:'shared',title:'紀錄題',text:'紀錄正文',tokens:['SecretKey','原文'],when:[],effects:[{type:'set_flag',flag:'shared',value:true}]}],
 notes:[{id:'shared',title:'筆記題',text:'筆記正文',initiallyUnlocked:true,when:[]}],
 dialogue:[{page:'page_a',variants:[{id:'shared',tone:'shared',text:'另一種語氣',when:[{kind:'flag',flag:'shared',value:true}]}]}]
};
expanded.tables=[{id:'table_fixture',name:'內部表',columns:[{id:'label',name:'內部欄',type:'string',required:true}],rows:[{id:'row_fixture',values:{label:'不得翻譯'}}]}];
expanded.variables=[{id:'fixture',name:'旗標名稱',type:'enum',options:['a','b'],initial:'a'}];
expanded.events=[{id:'event_fixture',name:'內部事件',trigger:{kind:'page_enter',target:'page_b'},once:true,when:[],effects:[],interactionActions:[{type:'search',query:'SecretKey'},{type:'write_note',note:'runtime_note',title:'固定動作內容',text:'固定命令文字'}]}];
assert.deepEqual(C.validate(expanded).errors,[]);
const oldScope=L.exportCatalog(base,{targetLocale:'en'}),expandedScope=L.exportCatalog(expanded,{targetLocale:'en'});
assert.throws(()=>L.importCatalog(expanded,oldScope),/已過期/);
const expectedNew=['rpg/stat/shared/name','rpg/stat/hp/name','rpg/item/shared/name','rpg/location/shared/name','rpg/skill/shared/name','interaction/tone/shared/name','interaction/trace/shared/name','interaction/evidence/shared/title','interaction/evidence/shared/text','interaction/record/shared/title','interaction/record/shared/text','interaction/note/shared/title','interaction/note/shared/text','interaction/dialogue-variant/shared/text'];
assert.deepEqual(expandedScope.entries.map(e=>e.key).filter(k=>k.startsWith('rpg/')||k.startsWith('interaction/')).sort(),expectedNew.sort());
assert.equal(expandedScope.entries.length,oldScope.entries.length+expectedNew.length);
assert(!expandedScope.entries.some(e=>/tokens|table|command|flag|query|when|effect|actor_fixture/.test(e.key)));
for(const e of expandedScope.entries)e.translation='EN '+e.source;
const expandedSnapshot=C.clone(expanded),localizedFull=L.apply(expanded,expandedScope);
assert.deepEqual(expanded,expandedSnapshot);
assert.equal(localizedFull.rpg.items[0].name,'EN 道具');assert.equal(localizedFull.rpg.stats[0].name,'EN 力量');assert.equal(localizedFull.rpg.locations[0].name,'EN 地點');assert.equal(localizedFull.rpg.skills[0].name,'EN 技能');
assert.equal(localizedFull.interaction.traces[0].name,'EN 留痕');assert.equal(localizedFull.interaction.tones[0].name,'EN 語氣');assert.equal(localizedFull.interaction.evidence[0].text,'EN 證物正文');assert.equal(localizedFull.interaction.records[0].title,'EN 紀錄題');assert.equal(localizedFull.interaction.notes[0].text,'EN 筆記正文');assert.equal(localizedFull.interaction.dialogue[0].variants[0].text,'EN 另一種語氣');
assert.deepEqual(localizedFull.interaction.records[0].tokens,expanded.interaction.records[0].tokens);
assert.deepEqual(localizedFull.tables,expanded.tables);assert.deepEqual(localizedFull.variables,expanded.variables);assert.deepEqual(localizedFull.events,expanded.events);
assert.deepEqual(localizedFull.rpg.actors,expanded.rpg.actors);assert.deepEqual(localizedFull.rpg.items[0].bonuses,{shared:2});assert.equal(localizedFull.rpg.skills[0].attackStat,'shared');assert.deepEqual(localizedFull.interaction.flags,expanded.interaction.flags);
assert.deepEqual(localizedFull.interaction.traces[0].effects,expanded.interaction.traces[0].effects);assert.deepEqual(RPG.initial(localizedFull,42),RPG.initial(expanded,42));
const istate=I.initial(localizedFull);assert.equal(I.resolveDialogue(localizedFull,istate,'page_a').text,'EN 另一種語氣');assert.equal(I.query(localizedFull,istate,'SecretKey').results[0].id,'shared');
let extendedStale=C.clone(expanded);extendedStale.rpg.items[0].name='Different';assert.throws(()=>L.importCatalog(extendedStale,expandedScope),/已過期/);
extendedStale=C.clone(expanded);extendedStale.interaction.notes[0].text='New';assert.throws(()=>L.importCatalog(extendedStale,expandedScope),/已過期/);
extendedStale=C.clone(expanded);extendedStale.interaction.dialogue[0].variants[0].id='variant_changed';assert.throws(()=>L.importCatalog(extendedStale,expandedScope),/已過期/);
let extendedBad=C.clone(expandedScope);extendedBad.entries.push({key:'interaction/record/shared/tokens',source:'SecretKey',sourceFingerprint:Review.fingerprint({key:'interaction/record/shared/tokens',source:'SecretKey'}),translation:'illegal'});assert.throws(()=>L.importCatalog(expanded,extendedBad),/不存在/);
extendedBad=C.clone(expandedScope);extendedBad.entries.find(e=>e.key==='interaction/trace/shared/name').translation='x'.repeat(257);assert.throws(()=>L.importCatalog(expanded,extendedBad),/無效/);
extendedBad=C.clone(expandedScope);extendedBad.entries.find(e=>e.key==='rpg/item/shared/name').translation='x'.repeat(513);assert.throws(()=>L.importCatalog(expanded,extendedBad),/無效/);
const reverseExpanded=C.clone(expanded);reverseExpanded.rpg.stats.reverse();assert.equal(L.importCatalog(reverseExpanded,expandedScope).translated,expandedScope.entries.length);
const fullPatch=Review.prepare(expanded,localizedFull);assert(fullPatch.changes.some(c=>c.kind==='project'&&c.fields.some(f=>f.field==='rpg')));assert(fullPatch.changes.some(c=>c.kind==='project'&&c.fields.some(f=>f.field==='interaction')));assert.deepEqual(Review.apply(expanded,fullPatch,Review.approve(fullPatch,fullPatch.reportFingerprint)),localizedFull);

// Manuscript output enters the same standard project pipeline. Explicit @ IDs
// survive and the raw source text is never rewritten/copy-patched.
const manuscriptText='@title 手稿\n@character actor 角色\n@scene intro 開始\n@page explicit_page\n@speaker actor：手稿台詞✨';
const scanned=M.inspectText(manuscriptText,{sourceName:'synthetic.txt',format:'txt'});assert(scanned.report.ok,JSON.stringify(scanned.report));assert.equal(scanned.sourceText,manuscriptText);
const manuscriptCatalog=L.exportCatalog(scanned.project,{targetLocale:'ja'});
assert(manuscriptCatalog.entries.some(e=>e.key==='page/explicit_page/text'&&e.source==='手稿台詞✨'));
for(const e of manuscriptCatalog.entries)e.translation='訳：'+e.source;
const manuscriptTranslation=L.apply(scanned.project,manuscriptCatalog);assert.equal(manuscriptTranslation.scenes[0].pages[0].id,'explicit_page');assert.equal(manuscriptTranslation.scenes[0].pages[0].text,'訳：手稿台詞✨');assert.equal(scanned.project.scenes[0].pages[0].text,'手稿台詞✨');assert.equal(scanned.sourceText,manuscriptText);
const manuscriptReview=Review.prepare(scanned.project,manuscriptTranslation);assert.deepEqual(Review.apply(scanned.project,manuscriptReview,Review.approve(manuscriptReview,manuscriptReview.reportFingerprint)),manuscriptTranslation);
const newManuscript=M.inspectText(manuscriptText.replace('手稿台詞','新手稿台詞'),{sourceName:'synthetic.txt',format:'txt'});assert(newManuscript.report.ok);assert.throws(()=>L.importCatalog(newManuscript.project,manuscriptCatalog),/不符|已過期/);
console.log('OK RPG + interaction translation allowlist, rules/tokens unchanged, strict stale/missing fields and explicit review through manuscript import.');
