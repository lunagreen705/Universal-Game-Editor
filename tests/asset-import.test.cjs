const assert=require('node:assert/strict'),C=require('../src/core.js'),A=require('../src/asset-import.js'),K=require('../src/catalog.js');
const p=C.fresh();const a=K.asset('asset_existing');a.path='art/old.png';a.status='approved';p.assets.push(a);
const descriptors=[{path:'art/old.png',size:10},{path:'art/new.png',size:20},{path:'sound/music.wav',size:30},{path:'docs/test.txt',size:12},{path:'../bad.png',size:2},{path:'art/duplicate.PNG',size:22},{path:'art/Duplicate.png',size:25},{path:'empty.png',size:0},{path:'art/file.exe',size:4}];
const before=JSON.stringify(p),r=A.inspect(p,descriptors);assert.deepEqual(r.candidates.map(x=>x.path),['art/new.png','docs/test.txt','sound/music.wav']);assert.equal(r.existing.length,1);assert.equal(r.collisions.length,2);assert.equal(r.ignored.length,3);
let n=0;const adopted=A.adopt(p,descriptors,['art/new.png','sound/music.wav'],()=>('asset_'+(++n)));assert.equal(JSON.stringify(p),before);assert.equal(adopted.project.assets[0].status,'approved');assert(adopted.project.assets.slice(1).every(x=>x.status==='draft'));assert.deepEqual(C.validate(adopted.project).errors,[]);
assert.throws(()=>A.adopt(adopted.project,descriptors,['art/new.png'],()=> 'asset_other'),/變動/);
assert.throws(()=>A.adopt(p,descriptors,['art/new.png','sound/music.wav'],()=> 'asset_existing'),/重複/);
assert.equal(A.inspect(p,[]).missing[0].id,'asset_existing');console.log('OK local asset folder inventory, collision and draft-only adoption, stale plan rejection and existing approval preserved.');
