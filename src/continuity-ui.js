/* Author-only continuity requirements, with explicit anchor rebinding and witness reports. */
(function(root,f){root.UGEContinuityUI=f(root.UGEContinuity);})(globalThis,function(T){
'use strict';
const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
function field(label,value,fn,multi=false){const l=el('label',label),x=el(multi?'textarea':'input');x.value=value??'';x.onchange=()=>fn(x.value);l.append(x);return l;}
function select(label,opts,value,fn){const l=el('label',label),x=el('select');for(const [k,n] of opts){const o=el('option',n);o.value=k;x.append(o);}x.value=value??'';x.onchange=()=>fn(x.value);l.append(x);return l;}
const phases=['pre_scene','post_scene','pre_page','post_page','pre_choice','post_choice','pre_end','post_end'];
function mount(container,{project,onChange,id,selected}){
 container.replaceChildren();if(!project.continuity){container.append(el('p','選用：只驗證作者明確宣告的知情、伏筆、狀態與結局條件，不推測正文。'),button('啟用連貫性檢核',()=>{project.continuity={rules:[],fixedEnding:null};onChange();}));return;}
 const c=project.continuity,scenes=project.scenes,report=el('pre');if(!Array.isArray(c.rules)||c.rules.some(r=>!r||!r.anchor||typeof r.phase!=='string')){container.append(el('p','連貫性規則結構無效，請從原 JSON 修正。'));return;}container.append(el('p','pre 是引擎原子轉移前，post 是轉移完成後；按穩定 ID 與正文指紋核對。'));
 const phase=el('select');phase.setAttribute('aria-label','檢核時機');for(const x of phases){const o=el('option',x);o.value=x;phase.append(o);}phase.value='post_page';
 const target=el('select');target.setAttribute('aria-label','檢核場次');for(const s of scenes){const o=el('option',s.title);o.value=s.id;target.append(o);}target.value=selected||project.entry;
 const subtarget=el('select');subtarget.setAttribute('aria-label','檢核頁面或選項');
 function options(){let s=scenes.find(x=>x.id===target.value),items=phase.value.endsWith('_page')?s?.pages.map((x,i)=>[x.id,'頁 '+(i+1)+' · '+x.text.slice(0,24)]):phase.value.endsWith('_choice')?s?.choices.map(x=>[x.id,x.label]):[];subtarget.replaceChildren(...(items||[]).map(([k,n])=>{const o=el('option',n);o.value=k;return o;}));subtarget.hidden=!phase.value.endsWith('_page')&&!phase.value.endsWith('_choice');}
 phase.onchange=target.onchange=options;options();
 function location(){return {scene:target.value,...(phase.value.endsWith('_page')?{page:subtarget.value}:phase.value.endsWith('_choice')?{choice:subtarget.value}:{})};}
 container.append(phase,target,subtarget,button('＋作者檢核規則',()=>{try{c.rules.push(T.rule(project,id('check'),'新檢核',phase.value,location()));onChange();}catch(e){report.textContent=e.message;}}));
 const fixes=el('div');fixes.append(select('唯一固定結局場（不指定則不限制）',[['','不指定'],...scenes.filter(s=>!s.next&&!s.choices.length).map(s=>[s.id,s.title])],c.fixedEnding?.scene||'',x=>{try{c.fixedEnding=x?T.anchor(project,'post_end',{scene:x}):null;onChange();}catch(e){report.textContent=e.message;}}));container.append(fixes);
 for(const r of c.rules||[]){
  const box=el('div');box.className='subcard';box.append(el('small',r.id+' · '+r.phase),field('檢核名稱',r.title,x=>{r.title=x;onChange();}),select('嚴重度',[['error','阻止'],['warning','提醒']],r.severity,x=>{r.severity=x;onChange();}),el('pre',JSON.stringify(r.anchor,null,2)),
   field('適用條件 JSON',JSON.stringify(r.when,null,2),x=>{try{r.when=JSON.parse(x);onChange();}catch(e){alert(e.message);}},true),field('必須成立 JSON',JSON.stringify(r.require,null,2),x=>{try{r.require=JSON.parse(x);onChange();}catch(e){alert(e.message);}},true),
   button('明確重綁原錨點',()=>{if(!confirm('請先核對原稿與位置，確定按目前內容重綁？'))return;try{r.anchor=T.anchor(project,r.phase,{scene:r.anchor.scene,...(r.anchor.page?{page:r.anchor.page}:{}),...(r.anchor.choice?{choice:r.anchor.choice}:{})});onChange();}catch(e){report.textContent=e.message;}}),
   button('移除檢核',()=>{if(confirm('移除此作者檢核？正文與遊戲狀態不改動。')){c.rules=c.rules.filter(x=>x!==r);onChange();}}));container.append(box);
 }
 container.append(button('驗證全路線與作者要求',()=>{try{report.textContent=JSON.stringify(T.scan(project),null,2);}catch(e){report.textContent=e.message;}}),button('停用連貫性檢核',()=>{if(confirm('移除此專案作者連貫性規則？')){delete project.continuity;onChange();}}),report);
}
return {mount};
});
