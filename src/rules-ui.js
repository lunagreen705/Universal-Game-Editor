/* Data-only condition and effect authoring. Always retains a visible raw JSON escape hatch. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGERulesUI=api;})(globalThis,function(){
'use strict';
const el=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
const btn=(s,fn)=>{const b=el('button',s);b.type='button';b.onclick=fn;return b;};
const conditions=['eq','ne','lt','lte','gt','gte'],symbols={eq:'等於',ne:'不等於',lt:'小於',lte:'小於等於',gt:'大於',gte:'大於等於',set:'設定',add:'增減'};
function select(name,options,value,fn){
 const l=el('label',name),s=el('select');for(const [id,label] of options){const o=el('option',label);o.value=id;s.append(o);}
 if(value!==null&&value!==undefined&&!options.some(x=>String(x[0])===String(value))){const o=el('option','⚠ '+String(value));o.value=String(value);s.append(o);}
 s.value=String(value??'');s.onchange=()=>fn(s.value);l.append(s);return l;
}
function number(name,value,fn,min,max){const l=el('label',name),x=el('input');x.type='number';x.step='1';x.min=String(min);x.max=String(max);x.value=value??'';x.onchange=()=>{const v=Number(x.value);if(x.value===''||!Number.isInteger(v)||v<min||v>max){alert('數值需為 '+min+'～'+max+' 的整數');return;}fn(v);};l.append(x);return l;}
function allowedOps(variable,effect){return effect?(variable.type==='int'?['set','add']:['set']):(variable.type==='int'?conditions:['eq','ne']);}
function initialValue(v,op){return op==='add'?0:v.initial;}
function mount(container,{project,list,effect,onChange}){
 if(!Array.isArray(list)){container.textContent='請先修正無效規則陣列。';return;}
 const vars=project.variables.filter(v=>v&&['bool','int','enum'].includes(v.type)),byId=new Map(vars.map(v=>[v.id,v]));
 const commit=next=>onChange(next),replace=(index,r)=>{const n=[...list];n[index]=r;commit(n);};
 const root=el('div');root.className='rules-visual';root.append(el('small',effect?'依順序套用 · 效果':'全部成立 · 條件'));
 for(let i=0;i<list.length;i++){
  const r=list[i],v=byId.get(r?.variable),row=el('div');row.className='subcard';
  if(!r||typeof r!=='object'||!v)row.append(el('p','⚠ 尚未定義或無效的變數；保留原規則供修正。'));
  row.append(select('變數',[['','請選擇'],...vars.map(x=>[x.id,x.name+' · '+x.id])],r?.variable,next=>{const target=byId.get(next);if(!target)return;const op=allowedOps(target,effect)[0];replace(i,{variable:target.id,op,value:initialValue(target,op)});}));
  if(v){const ops=allowedOps(v,effect);row.append(select('運算',ops.map(o=>[o,symbols[o]]),r.op,o=>{if(!ops.includes(o))return;replace(i,{...r,op:o,value:initialValue(v,o)});}));
   if(v.type==='bool')row.append(select('布林值',[['false','否'],['true','是']],String(r.value),x=>replace(i,{...r,value:x==='true'})));
   else if(v.type==='enum'&&Array.isArray(v.options))row.append(select('列舉值',v.options.map(o=>[o,o]),r.value,x=>replace(i,{...r,value:x})));
   else if(v.type==='int')row.append(number('整數值',r.value,x=>replace(i,{...r,value:x}),r.op==='add'?-999:v.min,r.op==='add'?999:v.max));
  }
  if(effect){const up=btn('上移',()=>{const n=[...list];[n[i-1],n[i]]=[n[i],n[i-1]];commit(n);});up.disabled=i===0;const down=btn('下移',()=>{const n=[...list];[n[i],n[i+1]]=[n[i+1],n[i]];commit(n);});down.disabled=i===list.length-1;row.append(up,down);}
  row.append(btn('移除此規則',()=>commit(list.filter((_,j)=>j!==i))));root.append(row);
 }
 const add=btn(effect?'＋效果規則':'＋條件規則',()=>{if(!vars.length)return;const v=vars[0],op=allowedOps(v,effect)[0];commit([...list,{variable:v.id,op,value:initialValue(v,op)}]);});add.disabled=!vars.length||list.length>=64;root.append(add);if(!vars.length)root.append(el('small','請先新增布林、整數或列舉變數。'));
 container.replaceChildren(root);
}
return {mount,allowedOps};
});
