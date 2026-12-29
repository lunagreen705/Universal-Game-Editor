'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../src/core.js'),L=require('../src/localization.js'),W=require('../src/web-adapter.js');
const {fixture}=require('./web-player-commands.test.cjs');
const attack='</script><img src="https://example.invalid/locale" onerror="window.ATTACK=true">';
function localeFixture(){
 const p=fixture();
 const catalog=L.exportCatalog(p,{sourceLocale:'zh-TW',targetLocale:'en'});
 for(const e of catalog.entries)e.translation='EN '+e.source;
 const title=catalog.entries.find(x=>x.key==='project/'+p.id+'/title');title.translation='English archive';
 catalog.entries.find(x=>x.key==='page/terminal/text').translation=attack;
 catalog.entries.find(x=>x.key==='interaction/dialogue-variant/read_reply/text').translation='Now I know';
 const pack=W.approveLocale(p,catalog);return {p,pack,catalog};
}
function run(){
 const {p,pack,catalog}=localeFixture(),frozen=JSON.stringify(p),source=W.createRuntime(p),translated=W.createRuntime(p,{locales:[pack]});
 assert.deepEqual(translated.availableLocales(),['zh-TW','en']);assert.equal(translated.locale(),'zh-TW');assert.equal(translated.revision,source.revision);
 const original=source.serialize();translated.setLocale('en');assert.equal(translated.title(),'English archive');assert.equal(translated.dialogue().text,attack);assert.equal(translated.serialize(),original);
 assert.throws(()=>translated.setLocale('fr'),/未核准/);assert.equal(translated.locale(),'en');
 for(const q of [source,translated]){
  const result=q.interact({type:'search',query:'Ａ-１７ 窗格'});assert.deepEqual(result.position.interaction.foundRecords,['record_one']);
  assert(!Object.hasOwn(q.interactionView().records[0],'text'));
  q.interact({type:'read_record',record:'record_one'});
  q.interact({type:'write_note',note:'player_note_1',title:'My private note',text:'Original text'});
 }
 assert.equal(source.serialize(),translated.serialize());assert.deepEqual(source.snapshot(),translated.snapshot());
 assert.equal(translated.dialogue().text,'Now I know');assert.equal(translated.interactionView().records[0].title,'EN A-17 檔案');assert.equal(translated.interactionView().records[0].text,'EN 讀完的正文');assert.equal(translated.interactionView().journal[0].text,'Original text');assert.equal(translated.backlog()[0].text,attack);
 const save=translated.serialize();translated.advance();source.advance();assert.deepEqual(translated.options(),[{id:'go',label:'EN 離開檔案室'}]);translated.setLocale('zh-TW');assert.deepEqual(translated.options(),source.options());
 translated.load(save);assert.equal(translated.locale(),'zh-TW');assert.equal(translated.dialogue().text,'我知道了');translated.rollback();assert.equal(translated.interactionView().journal.length,0);
 const legacyPlain=C.fresh(),legacyCatalog=L.exportCatalog(legacyPlain);for(const e of legacyCatalog.entries)e.translation='EN '+e.source;
 const legacyLocale=W.createRuntime(legacyPlain,{locales:[W.approveLocale(legacyPlain,legacyCatalog)]}),legacySource=W.createRuntime(legacyPlain);legacyLocale.setLocale('en');legacyLocale.advance();legacySource.advance();assert.equal(legacyLocale.serialize(),legacySource.serialize());assert.equal(JSON.parse(legacyLocale.serialize()).saveVersion,1);
 const html=W.compile(p,{locales:[pack]});assert(!html.includes(attack));assert(html.includes('uge-locales'));assert.equal(JSON.stringify(p),frozen);
 const bad=(locales,project=p)=>assert.throws(()=>W.compile(project,{locales}));
 bad([catalog]);bad([pack,pack]);bad(Array(9).fill(pack));bad([{...pack,sourceRevision:'sha256:wrong'}]);const changed=JSON.parse(frozen);changed.rpgSeed=8;bad([pack],changed);
 const incomplete=JSON.parse(JSON.stringify(pack));incomplete.catalog.entries[0].translation=null;bad([incomplete]);const malicious=JSON.parse(JSON.stringify(pack));malicious.catalog.entries[0].code='eval()';bad([malicious]);
 const stale=JSON.parse(JSON.stringify(pack));stale.catalog.entries[0].source='old';bad([stale]);
 const excessive=JSON.parse(JSON.stringify(pack));excessive.catalog.entries[0].translation='x'.repeat(W.MAX_LOCALE_BYTES+1);bad([excessive]);
 assert.throws(()=>W.approveLocale(p,incomplete.catalog),/未翻譯/);
 console.log('OK Web locale: exact full revision approval, whitelist, complete packs, bounded embedding, strict XSS handling, deterministic v1/v2 saves, dynamic state and hidden records.');
}
if(require.main===module){if(process.argv[2]==='--fixture'){const {p,pack}=localeFixture();fs.writeFileSync(process.argv[3],W.compile(p,{locales:[pack]}));}else run();}
