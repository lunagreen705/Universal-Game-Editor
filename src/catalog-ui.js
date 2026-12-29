/* Human-facing typed table editor, with existing JSON retained as advanced input. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGECatalogUI=api;})(globalThis,function(){
'use strict';
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const btn=(text,fn)=>{const b=make('button',text);b.type='button';b.onclick=fn;return b;};
function input(label,value,change,type='text'){
 const l=make('label',label),e=make('input');e.type=type;
 if(type==='checkbox'){e.checked=!!value;e.onchange=()=>change(e.checked);}else{e.value=value??'';e.onchange=()=>change(e.value);}
 l.append(e);return l;
}
function select(label,values,value,change){
 const l=make('label',label),e=make('select');
 for(const [id,name] of values){const o=make('option',name);o.value=id;e.append(o);}
 if(value!==undefined&&value!==null&&!values.some(x=>x[0]===String(value))){const o=make('option','⚠ 無效原值：'+String(value));o.value=String(value);e.append(o);}
 e.value=value===undefined||value===null?'':String(value);e.onchange=()=>change(e.value);l.append(e);return l;
}
function mount(container,{project,table,onChange,id}){
 const K=UGECatalog,types=K.TYPES;
 const refresh=()=>onChange(),fieldHasData=c=>table.rows.some(r=>r?.values&&Object.hasOwn(r.values,c.id)&&r.values[c.id]!==null);
 if(!Array.isArray(table.columns)||!Array.isArray(table.rows)){container.textContent='請修正資料表 JSON';return;}
 const fields=make('details'),sum=make('summary','視覺化欄位設定（'+table.columns.length+'）');fields.append(sum);fields.open=true;
 for(const c of table.columns){
  if(!c||typeof c!=='object'||!c.id)continue;
  const panel=make('div');panel.className='subcard';panel.append(make('small',c.id),input('欄位名稱',c.name,v=>{c.name=v;refresh();}),select('資料類型',types.map(t=>[t,t]),c.type,v=>{
   if(v===c.type)return;
   if(fieldHasData(c)&&!confirm('變更類型後保留原始值，可能需手動修正類型。繼續？')){refresh();return;}
   c.type=v;if(v==='row'&&!c.table)c.table=table.id;refresh();
  }),input('必填',c.required,v=>{c.required=v;refresh();},'checkbox'));
  if(c.type==='row')panel.append(select('目標資料表',project.tables.filter(t=>t?.id).map(t=>[t.id,t.name]),c.table,v=>{c.table=v;refresh();}));
  panel.append(btn('移除欄位',()=>{if(!confirm('移除此欄與該欄所有列值？'))return;table.columns=table.columns.filter(x=>x!==c);for(const r of table.rows)if(r?.values)delete r.values[c.id];refresh();}));
  fields.append(panel);
 }
 fields.append(btn('＋欄位',()=>{table.columns.push(K.col(id('field')));refresh();}));
 const rows=make('details');rows.append(make('summary','視覺化資料列（'+table.rows.length+'）'));rows.open=true;
 for(const r of table.rows.slice(0,100)){
  if(!r||typeof r!=='object'||!r.values)continue;
  const panel=make('div');panel.className='subcard';panel.append(make('small',r.id));
  for(const c of table.columns){
   if(!c?.id)continue;
   const label=c.name||c.id,raw=Object.hasOwn(r.values,c.id)?r.values[c.id]:null;
   const set=v=>{if(v===null)delete r.values[c.id];else r.values[c.id]=v;refresh();};
   if(c.type==='bool')panel.append(select(label,[['','未設定'],['true','是'],['false','否']],raw,v=>set(v===''?null:v==='true')));
   else if(c.type==='int')panel.append(input(label,raw,v=>{if(v.trim()==='')set(null);else if(/^-?\d+$/.test(v)&&Number.isSafeInteger(Number(v)))set(Number(v));else{alert('需要整數');refresh();}},'number'));
   else if(c.type==='string')panel.append(input(label,raw,v=>set(v)));
   else{
    const vals=c.type==='asset'?project.assets.map(a=>[a.id,a.name+' · '+a.status]):c.type==='character'?project.characters.map(a=>[a.id,a.name]):(project.tables.find(a=>a.id===c.table)?.rows||[]).map(a=>[a.id,a.id]);
    panel.append(select(label,[['','未設定'],...vals],raw,v=>set(v||null)));
   }
   if(raw!==null)panel.append(btn('清除 '+label,()=>set(null)));
  }
  panel.append(btn('移除資料列',()=>{if(confirm('移除此資料列？其他表引用將由檢查器報錯。')){table.rows=table.rows.filter(x=>x!==r);refresh();}}));rows.append(panel);
 }
 if(table.rows.length>100)rows.append(make('p','視覺化預覽前 100 列，完整資料仍保留在專案及進階 JSON。'));
 rows.append(btn('＋資料列',()=>{table.rows.push({id:id('row'),values:{}});refresh();}));
 container.replaceChildren(fields,rows);
}
return {mount};
});
