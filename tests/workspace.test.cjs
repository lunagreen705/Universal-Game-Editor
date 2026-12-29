const assert=require('node:assert/strict'),C=require('../src/core.js'),R=require('../src/review.js'),H=require('../src/history.js'),W=require('../src/workspace.js');
const copy=C.clone,t='2030-01-01T00:00:00.000Z',now=()=>t;
const p1=C.fresh(),p2=C.fresh(),p3=C.fresh();p1.id='project_one';p1.title='作品一 🌙';p2.id='project_two';p2.title='作品二';p3.id='project_three';p3.title='作品三';
function memoryStorage(){const m=new Map();return {m,writes:0,fail:false,getItem(k){return m.get(k)??null;},setItem(k,v){if(this.fail)throw Error('QuotaExceededError');this.writes++;m.set(k,v);}};}
const storage=memoryStorage(),w=W.create({storage,now});assert.equal(w.summary().projects,0);assert.equal(w.summary().persistent,true);assert.equal(storage.writes,0);
const old1=copy(p1);assert(w.register(p1).changed);assert(w.register(p2).changed);assert.deepEqual(p1,old1);assert.equal(storage.writes,2);
const m1=w.list().find(x=>x.id===p1.id);assert.equal(m1.projectFingerprint,R.fingerprint(p1));assert.equal(m1.scenes,p1.scenes.length);
const isolated=w.open(p1.id);isolated.project.title='Outside edit';assert.equal(w.open(p1.id).project.title,p1.title);assert.equal(w.summary().projects,2);
assert(!w.register(p1).changed);assert.equal(storage.writes,2);
const edited=copy(p1);edited.title='Changed';assert.throws(()=>w.register(edited),/需核准/);assert.equal(storage.writes,2);assert.equal(w.open(p1.id).project.title,p1.title);
assert.throws(()=>w.register(edited,{expectedEntryFingerprint:'wrong'}),/需核准/);
assert(w.register(edited,{expectedEntryFingerprint:m1.entryFingerprint}).changed);assert.equal(w.open(p1.id).project.title,'Changed');
// Same project plus optional History snapshot: explicit replacement because journal differs.
const journal=H.create(edited,{now});const edited2=copy(edited);edited2.title='Journal changed';journal.commit(edited2);
assert.throws(()=>w.register(edited,{journal:journal.exportJournal(),expectedEntryFingerprint:w.list()[0].entryFingerprint}),/目前快照/);
const existing=w.list().find(x=>x.id===p1.id);
assert(w.register(edited2,{journal:journal.exportJournal(),expectedEntryFingerprint:existing.entryFingerprint}).changed);
assert(w.open(p1.id).journal);assert.equal(w.open(p1.id).journal.snapshots.at(-1).title,'Journal changed');
assert(!w.register(edited2).changed); // absent journal preserves same project history
assert.throws(()=>w.register(edited2,{journal:null}),/需核准/);
const oldHistory=copy(w.open(p1.id).journal);oldHistory.projectId='other';assert.throws(()=>w.register(edited2,{journal:oldHistory}),/專案/);
const beforeBundle=w.exportBundle();assert.deepEqual(W.inspectBundle(R.canonical(beforeBundle)).bundle,beforeBundle);
assert.equal(W.inspectBundle(beforeBundle).projects.length,2);assert.equal(w.exportBundle([p2.id]).projects.length,1);assert.throws(()=>w.exportBundle([p2.id,p2.id]),/選取/);
let tampered=copy(beforeBundle);tampered.projects[1].project.title='Tampered';assert.throws(()=>W.inspectBundle(tampered),/指紋/);
tampered.fingerprint=R.fingerprint({format:tampered.format,schemaVersion:tampered.schemaVersion,createdAt:tampered.createdAt,projects:tampered.projects});assert.throws(()=>W.inspectBundle(tampered),/登錄內容指紋/);
const duplicate=copy(beforeBundle);duplicate.projects.push(copy(duplicate.projects[0]));duplicate.fingerprint=R.fingerprint({format:duplicate.format,schemaVersion:duplicate.schemaVersion,createdAt:duplicate.createdAt,projects:duplicate.projects});assert.throws(()=>W.inspectBundle(duplicate),/重複/);
const badText=R.canonical(beforeBundle).replace('"schemaVersion":1','"schemaVersion":1,"schemaVersion":1');assert.throws(()=>W.inspectBundle(badText),/重複欄位/);
const nested='{"format":"uge-workspace-bundle","schemaVersion":1,"createdAt":"x","projects":[{"x":{"a":1,"\\u0061":2}}],"fingerprint":"x"}';assert.throws(()=>W.inspectBundle(nested),/重複欄位/);
const unknown=copy(beforeBundle);unknown.unexpected=true;assert.throws(()=>W.inspectBundle(unknown),/格式/);
assert.throws(()=>W.inspectBundle({...beforeBundle,format:'bad'}),/格式/);
// Restore has exact baseline + explicit per-record selection. Current active editor
// is absent from API entirely; unapproved local conflicts and new records stay untouched.
const targetStorage=memoryStorage(),target=W.create({storage:targetStorage,now});const conflicting=copy(p1);conflicting.title='Local author version';target.register(conflicting);
target.register(p3);
const targetPrior=target.summary().fingerprint,plan=target.planRestore(beforeBundle);assert.equal(target.summary().fingerprint,targetPrior);assert.equal(targetStorage.writes,2);
const conflict=plan.changes.find(x=>x.id===p1.id);assert.equal(conflict.status,'conflict');assert.equal(plan.changes.find(x=>x.id===p2.id).status,'new');
assert.throws(()=>target.applyRestore(plan,{add:[p2.id]}),/核准/);assert.equal(targetStorage.writes,2);
assert.throws(()=>target.applyRestore(plan,{reportFingerprint:plan.reportFingerprint,add:[p1.id]}),/獨立核准/);assert.equal(targetStorage.writes,2);
let alteredPlan=copy(plan);alteredPlan.changes[0].status='new';assert.throws(()=>target.applyRestore(alteredPlan,{reportFingerprint:plan.reportFingerprint,add:[p2.id]}),/指紋/);
const r=target.applyRestore(plan,{reportFingerprint:plan.reportFingerprint,add:[p2.id]});assert(r.changed&&r.added.includes(p2.id));assert.equal(targetStorage.writes,3);assert.equal(target.open(p1.id).project.title,conflicting.title);assert.equal(target.open(p3.id).project.title,p3.title);
assert.throws(()=>target.applyRestore(plan,{reportFingerprint:plan.reportFingerprint}),/過期/);
const pNext=target.planRestore(beforeBundle),cNext=pNext.changes.find(x=>x.id===p1.id);
assert.throws(()=>target.applyRestore(pNext,{reportFingerprint:pNext.reportFingerprint,replace:[{id:p1.id,currentEntryFingerprint:'bad',incomingEntryFingerprint:cNext.incoming.entryFingerprint}]}),/替換核准/);
const replace={id:p1.id,currentEntryFingerprint:cNext.current.entryFingerprint,incomingEntryFingerprint:cNext.incoming.entryFingerprint};
target.applyRestore(pNext,{reportFingerprint:pNext.reportFingerprint,replace:[replace]});assert.equal(target.open(p1.id).project.title,edited2.title);assert(target.open(p1.id).journal);assert.equal(targetStorage.writes,4);assert.equal(target.list().length,3);
const allSame=target.planRestore(beforeBundle);assert(allSame.changes.every(x=>x.status==='identical'));assert(!target.applyRestore(allSame,{reportFingerprint:allSame.reportFingerprint}).changed);assert.equal(targetStorage.writes,4);
const reopened=W.create({storage:targetStorage,now});assert.deepEqual(reopened.list(),target.list());assert.deepEqual(reopened.open(p1.id),target.open(p1.id));
assert.throws(()=>target.remove(p3.id),/核准/);const m3=target.list().find(x=>x.id===p3.id);target.remove(p3.id,{expectedEntryFingerprint:m3.entryFingerprint});assert(!target.list().some(x=>x.id===p3.id));assert.throws(()=>reopened.open(p3.id),/另一工作階段/);assert(reopened.summary().blocked);reopened.refresh();assert.equal(reopened.list().length,2);
// Simulated localStorage quota/cross-tab conflicts leave prior in-memory version untouched.
const atomic=memoryStorage(),a=W.create({storage:atomic,now});a.register(p3);const atomPlan=a.planRestore(beforeBundle),atomBefore=a.summary().fingerprint;atomic.fail=true;assert.throws(()=>a.applyRestore(atomPlan,{reportFingerprint:atomPlan.reportFingerprint,add:[p1.id,p2.id]}),/寫入失敗/);assert.equal(a.summary().fingerprint,atomBefore);assert.equal(a.list().length,1);assert.equal(atomic.writes,1);
atomic.fail=false;const result=a.applyRestore(atomPlan,{reportFingerprint:atomPlan.reportFingerprint,add:[p1.id,p2.id]});assert(result.changed);assert.equal(atomic.writes,2);assert.equal(a.list().length,3); // single atomic catalog write
const badStorage=memoryStorage();badStorage.m.set('uge-workspace-v1:catalog','{malformed');assert.throws(()=>W.create({storage:badStorage,now}),/未覆寫/);assert.equal(badStorage.m.get('uge-workspace-v1:catalog'),'{malformed');
const small=W.create({now,limits:{maxProjects:1,maxCatalogBytes:100000}});assert.throws(()=>small.planRestore(beforeBundle),/專案數/);assert.equal(small.list().length,0);small.register(p1);assert.throws(()=>small.register(p2),/專案數/);assert.equal(small.list().length,1);assert(!small.summary().persistent);
const tiny=W.create({now,limits:{maxProjectBytes:600,maxCatalogBytes:2000}});const large=copy(p1);large.scenes[0].pages[0].text='x'.repeat(5000);assert.throws(()=>tiny.register(large),/容量/);assert.equal(tiny.list().length,0);
const invalid=copy(p1);invalid.entry='missing';assert.throws(()=>w.register(invalid),/專案無效/);
console.log('OK workspace registration, independent snapshots, exact history, strict bundles, explicit restore approvals, atomic storage, duplicate JSON and bounds.');
