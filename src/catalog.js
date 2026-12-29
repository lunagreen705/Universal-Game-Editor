(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGECatalog=api;})(globalThis,function(){
'use strict';
const ID=/^[a-z][a-z0-9_]{0,63}$/;
const TYPES=['string','int','bool','asset','character','row'];
const ASSET_TYPES=['image','audio','video','font','data'];
const STATUS=['draft','approved','retired'];
const isId=x=>typeof x==='string'&&ID.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safePath=x=>typeof x==='string'&&x.length<=512&&!/^[\\/]|[\\:?#\x00-\x1f]/.test(x)&&x.split('/').every(s=>s&&s!=='.'&&s!=='..');
const asset=(id,name='新素材')=>({id,name,kind:'image',path:'',status:'draft',notes:''});
const table=(id,name='新資料表')=>({id,name,columns:[],rows:[]});
const col=(id,name='新欄位')=>({id,name,type:'string',required:false});
function validate(p){
 const errors=[],warnings=[],err=x=>errors.push(x),warn=x=>warnings.push(x);
 const assets=new Map(),tables=new Map(),rowIdsByTable=new Map(),chars=new Set(p.characters.map(x=>x?.id));
 for(const a of p.assets){
  if(!isRecord(a)||!isId(a.id)||assets.has(a.id)) {err('素材 ID 無效或重複');continue;}
  assets.set(a.id,a);
  if(typeof a.name!=='string'||!a.name.trim()||!ASSET_TYPES.includes(a.kind)||!STATUS.includes(a.status)||typeof a.notes!=='string')err('素材欄位無效：'+a.id);
  if(a.path!==''&&!safePath(a.path))err('素材引用只允許專案相對路徑：'+a.id);
  if(a.status==='approved'&&!safePath(a.path))err('已核准素材必須有路徑：'+a.id);
  if(a.status==='draft'&&!a.path)warn('草稿素材尚無路徑：'+a.id);
 }
 for(const t of p.tables){
  if(!isRecord(t)||!isId(t.id)||tables.has(t.id)){err('資料表 ID 無效或重複');continue;}
  tables.set(t.id,t);
  if(typeof t.name!=='string'||!t.name.trim()||!Array.isArray(t.columns)||!Array.isArray(t.rows)||t.columns.length>64||t.rows.length>10000){err('資料表欄位無效／超限：'+t.id);continue;}
  const ids=new Set();
  for(const c of t.columns){
   if(!isRecord(c)||!isId(c.id)||ids.has(c.id)||typeof c.name!=='string'||!c.name.trim()||!TYPES.includes(c.type)||typeof c.required!=='boolean'||c.type==='row'&&!isId(c.table)){err('欄位規格無效：'+t.id);continue;}
   ids.add(c.id);
  }
  const rows=new Set();rowIdsByTable.set(t.id,rows);
  for(const r of t.rows){
   if(!isRecord(r)||!isId(r.id)||rows.has(r.id)||!isRecord(r.values)){err('資料列無效：'+t.id);continue;}
   rows.add(r.id);
   for(const key of Object.keys(r.values)){if(!ids.has(key))err('未定義欄位：'+t.id+'/'+r.id+'/'+key);}
  }
 }
 for(const [tid,t] of tables){
  if(!Array.isArray(t.columns)||!Array.isArray(t.rows))continue;
  for(const c of t.columns){
   if(!isRecord(c)||!isId(c.id))continue;
   if(c.type==='row'&&!tables.has(c.table))err('引用資料表不存在：'+tid+'/'+c.id);
   for(const r of t.rows){
    if(!isRecord(r)||!isRecord(r.values))continue;
    const v=Object.hasOwn(r.values,c.id)?r.values[c.id]:null,where=tid+'/'+r.id+'/'+c.id;
    if(v===null){if(c.required)err('必填值缺失：'+where);continue;}
    let good=false;
    switch(c.type){
     case 'string':good=typeof v==='string'&&v.length<=10000;break;
     case 'int':good=Number.isSafeInteger(v);break;
     case 'bool':good=typeof v==='boolean';break;
     case 'asset':good=assets.has(v);if(good&&assets.get(v).status!=='approved')warn('尚未核准的素材引用：'+where);break;
     case 'character':good=chars.has(v);break;
     case 'row':good=typeof v==='string'&&rowIdsByTable.get(c.table)?.has(v)===true;break;
    }
    if(!good)err('值類型或引用錯誤：'+where);
   }
  }
 }
 return {errors,warnings};
}
return {asset,table,col,validate,safePath,TYPES,ASSET_TYPES,STATUS};
});
