/* RPG authoring sandbox; it intentionally does not mutate a story preview. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGERPGUI=api;})(globalThis,function(){
'use strict';
const el=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
const btn=(s,fn)=>{const e=el('button',s);e.type='button';e.onclick=fn;return e;};
function mount(container,{project,onChange,session}){
 const R=UGERPG;
 container.replaceChildren();
 if(project.rpg==null){container.append(el('p','尚未啟用 RPG；純劇本不需要此模組。'),btn('啟用 RPG 模組',()=>{project.rpg=R.empty();onChange();}));return;}
 const r=project.rpg;
 const editor=el('details');editor.open=true;editor.append(el('summary','RPG 設定與資料庫'));
 const labels={stats:'能力值',slots:'裝備部位',items:'物品',actors:'角色數值',shops:'商店',locations:'地區',routes:'路線',skills:'技能'};
 for(const key of Object.keys(labels)){
  const l=el('label',labels[key]+' JSON'),t=el('textarea');t.value=JSON.stringify(r[key],null,2);t.onchange=()=>{try{const v=JSON.parse(t.value);if(!Array.isArray(v))throw Error('需要陣列');r[key]=v;onChange();}catch(e){alert(e.message);}};l.append(t);editor.append(l);
 }
 const label=el('label','HP 能力值'),sel=el('select');for(const [key,name] of [['','未配置'],...r.stats.filter(x=>x?.id).map(v=>[v.id,v.name])]){const o=el('option',name);o.value=key;sel.append(o);}sel.value=r.hpStat||'';sel.onchange=()=>{r.hpStat=sel.value||null;onChange();};label.append(sel);editor.append(label);
 editor.append(btn('停用 RPG 模組',()=>{if(confirm('移除本專案 RPG 設定與試玩進度？')){delete project.rpg;onChange();}}));container.append(editor);
 const v=R.validate(project),report=el('pre',v.errors.length?v.errors.join('\n'):'✓ RPG 設定有效');container.append(report);
 const sandbox=el('div');sandbox.className='card';sandbox.append(el('h3','獨立測試場'));
 const seed=el('input');seed.type='number';seed.min='1';seed.max='4294967295';seed.value=session.seed||1;seed.setAttribute('aria-label','RPG 隨機種子');
 const state=el('pre'),result=el('pre'),act=el('textarea');act.value=session.action||'{"type":"wait","minutes":30}';act.setAttribute('aria-label','RPG 動作 JSON');
 const renderState=()=>{state.textContent=session.state?JSON.stringify(session.state,null,2):'尚未開始 RPG 試玩';result.textContent=session.result?JSON.stringify(session.result,null,2):'';};
 const start=btn('重置試玩',()=>{try{session.seed=Number(seed.value);session.state=R.initial(project,session.seed);session.history=[];session.result=null;renderState();}catch(e){result.textContent=e.message;}});
 const apply=btn('執行 RPG 動作',()=>{try{if(!session.state)throw Error('請先重置試玩');session.action=act.value;const x=R.apply(project,session.state,JSON.parse(act.value));session.history.push(session.state);if(session.history.length>100)session.history.shift();session.state=x.state;session.result=x.result;renderState();}catch(e){result.textContent=e.message;}});
 const back=btn('撤回 RPG 動作',()=>{if(session.history?.length){session.state=session.history.pop();session.result=null;renderState();}});
 const preset=el('select');preset.setAttribute('aria-label','RPG 動作樣板');
 const actor=r.actors[0]?.id||'actor',item=r.items[0]?.id||'item',location=r.locations[0]?.id||'location',stat=r.stats[0]?.id||'stat',shop=r.shops[0]?.id||'shop';
 const samples=[['等待',{type:'wait',minutes:30}],['旅行',{type:'travel',actor,to:location}],['擲骰檢定',{type:'check',actor,stat,sides:20,difficulty:10}],['裝備物品',{type:'equip',actor,item}],['使用物品',{type:'consume',actor,item}],['購買',{type:'trade',actor,item,shop,direction:'buy',quantity:1}],['戰鬥',{type:'combat_start',teams:[[actor],[r.actors[1]?.id||'opponent']]}],['攻擊',{type:'attack',actor,target:r.actors[1]?.id||'opponent',skill:r.skills[0]?.id||'skill'}]];
 for(let i=0;i<samples.length;i++){const o=el('option',samples[i][0]);o.value=i;preset.append(o);}preset.onchange=()=>{act.value=JSON.stringify(samples[Number(preset.value)][1],null,2);};
 sandbox.append(el('p','與劇情試讀各自獨立，現階段可驗證數值、交易、時程與戰鬥；尚未從劇情事件驅動 RPG。'),seed,start,preset,act,apply,back,result,state);
 container.append(sandbox);renderState();
}
return {mount};
});
