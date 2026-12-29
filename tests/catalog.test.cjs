const assert=require('node:assert/strict'),C=require('../src/core.js'),K=require('../src/catalog.js'),R=require('../src/renpy.js');
const p=C.fresh();p.characters.push({id:'npc',name:'Guide'});const a=K.asset('asset_map','Map');a.path='assets/maps/test.png';a.status='approved';p.assets.push(a);
const t=K.table('locations','Locations');t.columns=[{id:'label',name:'Label',type:'string',required:true},{id:'age',name:'Age',type:'int',required:false},{id:'active',name:'Active',type:'bool',required:true},{id:'map',name:'Map',type:'asset',required:false},{id:'guide',name:'Guide',type:'character',required:false},{id:'parent',name:'Parent',type:'row',table:'locations',required:false}];t.rows=[{id:'city',values:{label:'City',active:true,map:a.id,guide:'npc'}},{id:'inn',values:{label:'Inn',active:false,parent:'city',age:12}}];p.tables.push(t);
assert.deepEqual(C.validate(p).errors,[]);
assert.throws(()=>R.compile(p),/尚不支援/);
function invalid(fn){let q=C.clone(p);fn(q);assert(C.validate(q).errors.length>0);}
invalid(x=>x.assets[0].path='../evil.png');invalid(x=>x.assets[0].path='https://outside.example/a.png');invalid(x=>x.assets[0].path='foo\\bar.png');
invalid(x=>x.tables[0].rows[0].values.active='true');invalid(x=>delete x.tables[0].rows[0].values.label);invalid(x=>x.tables[0].rows[1].values.parent='gone');invalid(x=>x.assets=[]);invalid(x=>x.tables[0].rows.push(x.tables[0].rows[0]));
invalid(x=>x.tables[0].columns.push(null));invalid(x=>x.tables[0].rows.push(null));invalid(x=>x.tables[0].columns=null);
let candidate=C.clone(p);candidate.assets[0].status='draft';assert(C.validate(candidate).warnings.some(x=>x.includes('尚未核准')));
assert.equal(K.safePath('media/a.png'),true);assert.equal(K.safePath('/media/a.png'),false);
console.log('OK typed catalogs, row relations, approval, relative paths, missing references and refusal.');
// Long catalog links must use indexed target identifiers even with 10k rows.
const large=C.fresh();large.tables=[{id:'many',name:'Many',columns:[{id:'parent',name:'Parent',type:'row',table:'many',required:false}],rows:Array.from({length:10000},(_,i)=>({id:'row_'+i,values:i?{parent:'row_'+(i-1)}:{}}))}];
assert.deepEqual(C.validate(large).errors,[]);large.tables[0].rows[9999].values.parent='missing';assert(C.validate(large).errors.some(e=>e.includes('row_9999')));
