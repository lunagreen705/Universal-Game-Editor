/* Typed RPG authoring + separate deterministic runtime sandbox. No project changes during play. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGERPGUI=api;})(globalThis,function(){
'use strict';
const el=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
const btn=(s,fn,disabled=false)=>{const e=el('button',s);e.type='button';e.onclick=fn;e.disabled=disabled;return e;};
const list=x=>Array.isArray(x)?x:[];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const has=(x,k)=>record(x)&&Object.hasOwn(x,k);
const safeId=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const display=x=>x==null?'':typeof x==='string'?x:typeof x==='object'?JSON.stringify(x):String(x);
const options=(xs,name=x=>x.name||x.id)=>list(xs).filter(x=>record(x)&&safeId(x.id)).map(x=>[x.id,display(name(x))+' · '+x.id]);
const nameOf=(xs,id,f=x=>x.name||x.id)=>{const x=list(xs).find(v=>v?.id===id);return x?display(f(x)):display(id??'未設定');};
const first=opts=>opts[0]?.[0]??'';
let idSeq=0;const newId=(prefix,xs)=>{const ids=new Set(list(xs).map(x=>typeof x==='string'?x:x?.id));let key;do{key=prefix+'_'+(globalThis.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+(++idSeq).toString(36)+Math.random().toString(36).slice(2));}while(ids.has(key));return key;};
const without=(options,obj)=>options.filter(([k])=>!has(obj,k));
const sectionMemory=new WeakMap();
const labelled=(name,input)=>{const l=el('label',name);if(!input.hasAttribute('aria-label'))input.setAttribute('aria-label',name);l.append(input);return l;};
function textField(name,value,change){
 const e=el('input');e.type='text';e.value=display(value);e.onchange=()=>{if(change(e.value)===false)e.value=display(value);};return labelled(name,e);
}
function numberField(name,value,change,{min=-1000000,max=1000000,nullable=false,nullableLabel='空白＝不交易'}={}){
 const e=el('input');e.type='number';e.min=String(min);e.max=String(max);e.step='1';e.value=Number.isSafeInteger(value)?String(value):'';
 if(nullable)e.placeholder=nullableLabel;
 e.onchange=()=>{const raw=e.value,n=raw===''&&nullable?null:Number(raw);
  if((raw===''&&!nullable)||n!==null&&(!Number.isSafeInteger(n)||n<min||n>max)){alert('請輸入 '+min+' 至 '+max+' 的整數'+(nullable?'，或留空。':'。'));e.value=Number.isSafeInteger(value)?String(value):'';return;}
  if(change(n)===false)e.value=Number.isSafeInteger(value)?String(value):'';
 };return labelled(name,e);
}
function selectField(name,opts,value,change,{blank=null}={}){
 const e=el('select'),vals=blank===null?[...opts]:[['',blank],...opts];
 const v=display(value);
 if(!vals.some(x=>x[0]===v)){vals.unshift([v,v?'⚠ 原始值：'+v:'請選擇']);}
 for(const [key,label] of vals){const o=el('option',label);o.value=key;e.append(o);}
 e.value=v;e.onchange=()=>{if(change(e.value)===false)e.value=v;};return labelled(name,e);
}
const subcard=()=>{const e=el('div');e.className='subcard';return e;};
function mount(container,{project,onChange,session}){
 const R=UGERPG;container.replaceChildren();
 const remembered=sectionMemory.get(container)||{};sectionMemory.set(container,remembered);
 const detail=(key,title,defaultOpen=false)=>{
  const box=el('details');box.dataset.rpgSection=key;box.append(el('summary',title));box.open=remembered[key]??defaultOpen;
  box.addEventListener('toggle',()=>{if(box.isConnected)remembered[key]=box.open;});return box;
 };
 const commit=()=>{onChange();return true;};
 const disable=()=>{if(list(project.events).some(e=>record(e)&&Object.hasOwn(e,'rpgActions'))){alert('劇情事件仍含 RPG 動作。請先處理該事件設定；不會刪除任何 RPG 或劇情資料。');return;}if(confirm('移除本專案 RPG 設定與試玩進度？')){delete project.rpg;delete project.rpgSeed;commit();}};
 const patch=(obj,key,v)=>{obj[key]=v;return commit();};
 if(project.rpg==null){container.append(el('p','尚未啟用 RPG；純劇本不需要此模組。'),btn('啟用 RPG 模組',()=>{project.rpg=R.empty();commit();}));return;}
 if(!record(project.rpg)){
  container.append(el('p','RPG 結構不是有效物件；請用專案歷史復原或重新啟用。'),btn('停用 RPG 模組',disable));return;
 }
 const r=project.rpg;
 const editor=detail('editor','RPG 設定與資料庫',true);
 editor.append(el('p','依序設定能力值、地區、物品與角色，再配置路線、商店及技能。ID 建立後不隨顯示名稱變動，避免破壞其他引用。'));
 editor.append(numberField('正式專案 RPG 隨機種子',project.rpgSeed,v=>{if(v===null)delete project.rpgSeed;else project.rpgSeed=v;return commit();},{min:1,max:4294967295,nullable:true,nullableLabel:'空白＝預設種子 1'}));
 const labels={stats:'能力值',slots:'裝備部位',items:'物品',actors:'角色數值',shops:'商店',locations:'地區',routes:'路線',skills:'技能'};
 const stats=options(r.stats),slots=list(r.slots).filter(safeId).map(x=>[x,x]),items=options(r.items),locations=options(r.locations),skills=options(r.skills);
 const chars=options(project.characters),actors=options(r.actors,a=>nameOf(project.characters,a.character)),shops=options(r.shops,s=>nameOf(r.actors,s.actor,a=>nameOf(project.characters,a.character)));
 const statBy=id=>list(r.stats).find(s=>s?.id===id),itemBy=id=>list(r.items).find(i=>i?.id===id);
 const showLimit=(box,xs)=>{if(xs.length>50)box.append(el('p','視覺化顯示前 50 筆；完整資料保留於進階 JSON。'));};
 const removeRow=(key,x)=>{if(confirm('移除此項目？原有引用不會連帶刪除；若有錯誤請在驗證報告修正。')){const i=r[key].indexOf(x);if(i>=0)r[key].splice(i,1);commit();}};
 function group(key,render,newLabel,add,disabled=false,hint='',extra=null){
  const xs=list(r[key]),box=detail(key,labels[key]+'（'+xs.length+'）',false);
  if(!Array.isArray(r[key]))box.append(el('p','設定需為陣列，請由下方進階 JSON 修正。'));
  else{
   xs.slice(0,50).forEach((x,i)=>{
    const card=subcard();card.dataset.rpgRow=record(x)&&safeId(x.id)?x.id:String(i);
    if(key==='slots'?!safeId(x):!record(x)||!safeId(x.id))card.append(el('p','⚠ 原始資料錯誤；保留並請由進階 JSON 修正。'));
    else {card.append(el('small',key==='slots'?x:x.id));render(card,x);}
    card.append(btn('移除'+labels[key],()=>removeRow(key,x)));box.append(card);
   });showLimit(box,xs);
   if(hint)box.append(el('p',hint));if(extra)box.append(extra);box.append(btn(newLabel,()=>{if(add()!==false)commit();},disabled||xs.length>=(key==='slots'?32:512)));
  }editor.append(box);
 }
 function mapEditor(title,obj,key,choices,newValue,fieldFor,{eligible=()=>true,button='＋設定'}={}){
  const box=el('div');box.dataset.rpgMap=key;box.append(el('h4',title));
  if(!record(obj[key])){box.append(el('p','⚠ 原始資料不是物件；請用進階 JSON 修正。'));return box;}
  const map=obj[key];for(const [k,v] of Object.entries(map).slice(0,50)){
   const row=subcard();row.append(el('small',choices.find(x=>x[0]===k)?.[1]||'⚠ '+k),fieldFor(k,v,n=>patch(map,k,n)),btn('移除此項設定',()=>{if(confirm('移除此項設定？')){delete map[k];commit();}}));box.append(row);
  }
  showLimit(box,Object.keys(map));
  const available=without(choices,map).filter(([k])=>eligible(k));
  if(available.length){let selected=first(available);box.append(selectField('新增目標',available,selected,v=>{selected=v;}),btn(button,()=>{map[selected]=newValue(selected);commit();}));}
  else box.append(el('p','無其他可新增的目標。'));
  return box;
 }
 function arrayEditor(title,obj,key,choices,button){
  const box=el('div');box.dataset.rpgMap=key;box.append(el('h4',title));
  if(!Array.isArray(obj[key])){box.append(el('p','⚠ 原始資料不是陣列；請用進階 JSON 修正。'));return box;}
  for(const [i,id] of obj[key].slice(0,50).entries()){
   const row=subcard();row.append(el('small',choices.find(x=>x[0]===id)?.[1]||'⚠ '+display(id)),btn('移除技能設定',()=>{if(confirm('移除技能設定？')){obj[key].splice(i,1);commit();}}));box.append(row);
  }showLimit(box,obj[key]);
  const available=choices.filter(([k])=>!obj[key].includes(k));
  if(available.length){let selected=first(available);box.append(selectField('新增技能目標',available,selected,v=>{selected=v;}),btn(button,()=>{obj[key].push(selected);commit();}));}
  return box;
 }
 group('stats',(card,s)=>{
  card.append(textField('能力值名稱',s.name,v=>patch(s,'name',v)),numberField('能力值下限',s.min,v=>patch(s,'min',v)),numberField('能力值上限',s.max,v=>patch(s,'max',v)),numberField('能力值初始值',s.initial,v=>patch(s,'initial',v)));
 },'＋能力值',()=>r.stats.push({id:newId('stat',r.stats),name:'新能力值',min:0,max:100,initial:10}));
 editor.append(selectField('HP 能力值',stats,r.hpStat,v=>patch(r,'hpStat',v||null),{blank:'未配置'}));
 let slotDraft='';const slotInput=textField('新增裝備部位 ID',slotDraft,v=>{slotDraft=v.trim();});
 group('slots',()=>{},'＋裝備部位',()=>{const id=slotDraft||newId('slot',r.slots);if(!safeId(id)||r.slots.includes(id)){alert('需要未使用的小寫英文 ID，可含數字與底線。');return false;}r.slots.push(id);},false,'裝備部位使用固定 ID，例如 hand 或 head，空白將自動建立 ID。',slotInput);
 group('locations',(card,l)=>card.append(textField('地區名稱',l.name,v=>patch(l,'name',v))),
  '＋地區',()=>r.locations.push({id:newId('location',r.locations),name:'新地區'}));
 const kinds=[['material','材料'],['equipment','裝備'],['consumable','消耗品']];
 group('items',(card,i)=>{
  card.append(textField('物品名稱',i.name,v=>patch(i,'name',v)),selectField('物品種類',kinds,i.kind,k=>{
   if(k===i.kind)return true;
   if(i.kind!=='material'&&!confirm('變更種類將清除原本種類專用欄位（裝備部位、加成或消耗效果）。其他角色引用仍保留並由驗證器提示。確定？'))return false;
   delete i.slot;delete i.bonuses;delete i.effects;i.kind=k;
   if(k==='equipment'){i.slot=first(slots);i.bonuses={};}if(k==='consumable')i.effects={};return commit();
  }));
  if(i.kind==='equipment')card.append(selectField('裝備部位',slots,i.slot,v=>patch(i,'slot',v),{blank:'請選裝備部位'}),mapEditor('裝備能力加成',i,'bonuses',stats,()=>0,(k,v,f)=>numberField('加成數值',v,f),{eligible:k=>k!==r.hpStat,button:'＋能力加成'}));
  if(i.kind==='consumable')card.append(mapEditor('消耗效果',i,'effects',stats,()=>0,(k,v,f)=>numberField('效果數值',v,f),{button:'＋消耗效果'}));
 },'＋物品',()=>r.items.push({id:newId('item',r.items),name:'新物品',kind:'material'}));
 group('skills',(card,s)=>card.append(textField('技能名稱',s.name,v=>patch(s,'name',v)),selectField('攻擊能力',stats,s.attackStat,v=>patch(s,'attackStat',v)),selectField('防禦能力',stats,s.defenseStat,v=>patch(s,'defenseStat',v)),numberField('傷害骰數',s.damageCount,v=>patch(s,'damageCount',v),{min:1,max:20}),numberField('傷害骰面',s.damageSides,v=>patch(s,'damageSides',v),{min:2,max:100}),numberField('固定傷害',s.damageBonus,v=>patch(s,'damageBonus',v),{min:0,max:1000000})),
   '＋技能',()=>r.skills.push({id:newId('skill',r.skills),name:'新技能',attackStat:first(stats),defenseStat:first(stats),damageCount:1,damageSides:6,damageBonus:0}),!stats.length,'技能需要能力值與 HP 設定。');
 const availableChars=chars.filter(([id])=>!list(r.actors).some(x=>x?.character===id));
 group('actors',(card,a)=>{
  const actorCharacters=chars.filter(([id])=>id===a.character||availableChars.some(x=>x[0]===id));
  card.append(selectField('對應劇本角色',actorCharacters,a.character,v=>patch(a,'character',v)),numberField('初始金幣',a.coins,v=>patch(a,'coins',v),{min:0,max:1000000}),selectField('初始地區',locations,a.location,v=>patch(a,'location',v)));
  card.append(mapEditor('初始能力覆寫',a,'stats',stats,k=>statBy(k)?.initial??0,(k,v,f)=>{const d=statBy(k);return numberField('能力值覆寫',v,f,{min:Number.isSafeInteger(d?.min)?d.min:-1000000,max:Number.isSafeInteger(d?.max)?d.max:1000000});},{button:'＋能力值覆寫'}));
  card.append(mapEditor('初始庫存',a,'items',items,()=>1,(k,v,f)=>numberField('物品數量',v,f,{min:1,max:1000000}),{button:'＋庫存物品'}));
  const equipmentOptions=k=>items.filter(([i])=>itemBy(i)?.kind==='equipment'&&itemBy(i)?.slot===k&&has(a.items,i)&&a.items[i]>0);
  card.append(mapEditor('初始裝備',a,'equipment',slots,k=>first(equipmentOptions(k)),(k,v,f)=>selectField('已裝備物品',equipmentOptions(k),v,f),{eligible:k=>equipmentOptions(k).length>0,button:'＋初始裝備'}));
  card.append(arrayEditor('已學技能',a,'skills',skills,'＋已學技能'));
  const sched=el('div');sched.append(el('h4','每日行程（分鐘；0＝午夜）'));
  if(!Array.isArray(a.schedule))sched.append(el('p','⚠ 原始行程不是陣列，請用進階 JSON 修正。'));
  else{
   for(const [i,s] of a.schedule.slice(0,50).entries()){
    const row=subcard();
    if(record(s))row.append(numberField('起始分鐘',s.start,v=>patch(s,'start',v),{min:0,max:1439}),numberField('結束分鐘',s.end,v=>patch(s,'end',v),{min:1,max:1440}),selectField('行程地區',locations,s.location,v=>patch(s,'location',v)));
    else row.append(el('p','⚠ 原始行程無效'));
    row.append(btn('移除行程',()=>{if(confirm('移除行程？')){a.schedule.splice(i,1);commit();}}));sched.append(row);
   }showLimit(sched,a.schedule);
   const start=a.schedule.length?a.schedule[a.schedule.length-1]?.end:0;
   sched.append(btn('＋每日行程',()=>{a.schedule.push({start,end:Math.min(1440,start+60),location:a.location});commit();},!(Number.isInteger(start)&&start>=0&&start<1440&&locations.length)||a.schedule.length>=96));
  }card.append(sched);
 },'＋角色設定',()=>r.actors.push({id:newId('actor',r.actors),character:first(availableChars),stats:{},items:{},coins:0,location:first(locations),equipment:{},schedule:[],skills:[]}),!availableChars.length||!locations.length,'角色必須先有劇本角色與地區；一個劇本角色僅建立一個 RPG 角色。');
 const shopActors=actors.filter(([id])=>!list(r.shops).some(x=>x?.actor===id));
 group('shops',(card,s)=>{
  card.append(selectField('商店角色',actors.filter(([id])=>id===s.actor||shopActors.some(x=>x[0]===id)),s.actor,v=>patch(s,'actor',v)));
  if(!Array.isArray(s.offers)){card.append(el('p','⚠ 原始商品清單不是陣列；請用進階 JSON 修正。'));return;}
  const available=items.filter(([id])=>!s.offers.some(o=>o?.item===id));
  for(const [i,o] of s.offers.slice(0,50).entries()){
   const row=subcard();if(record(o))row.append(selectField('交易物品',items.filter(([id])=>id===o.item||available.some(x=>x[0]===id)),o.item,v=>patch(o,'item',v)),numberField('玩家購入價格',o.buy,v=>patch(o,'buy',v),{min:0,max:1000000,nullable:true}),numberField('玩家售出價格',o.sell,v=>patch(o,'sell',v),{min:0,max:1000000,nullable:true}));
   else row.append(el('p','⚠ 原始商品無效'));
   row.append(btn('移除商品',()=>{if(confirm('移除商品？')){s.offers.splice(i,1);commit();}}));card.append(row);
  }showLimit(card,s.offers);
  card.append(btn('＋商店商品',()=>{s.offers.push({item:first(available),buy:10,sell:5});commit();},!available.length||s.offers.length>=512));
 },'＋商店',()=>r.shops.push({id:newId('shop',r.shops),actor:first(shopActors),offers:[]}),!shopActors.length,'商店使用所選角色的庫存、地區及金幣；不是無限資源。');
 const unusedRoute=()=>{for(const [from] of locations)for(const [to] of locations)if(from!==to&&!list(r.routes).some(q=>q?.from===from&&q?.to===to))return {from,to};return null;};
 group('routes',(card,q)=>card.append(selectField('起始地區',locations,q.from,v=>patch(q,'from',v)),selectField('目的地區',locations,q.to,v=>patch(q,'to',v)),numberField('旅行耗時（分鐘）',q.minutes,v=>patch(q,'minutes',v),{min:1,max:1440})),
   '＋路線',()=>r.routes.push({id:newId('route',r.routes),...unusedRoute(),minutes:30}),!unusedRoute(),'路線單向；要返回請另新增一條反向路線。');
 const advanced=detail('advanced','進階設定 JSON（保留完整資料）');
 for(const key of Object.keys(labels)){
  const t=el('textarea');t.value=JSON.stringify(r[key],null,2)??'';
  t.onchange=()=>{try{const v=JSON.parse(t.value);if(!Array.isArray(v))throw Error('需要陣列');r[key]=v;commit();}catch(e){alert(e.message);}};
  advanced.append(labelled(labels[key]+' JSON',t));
 }
 editor.append(advanced,btn('停用 RPG 模組',disable));
 container.append(editor);
 const v=R.validate(project),report=el('pre',v.errors.length?v.errors.join('\n'):'✓ RPG 設定有效');report.dataset.rpgReport='true';report.setAttribute('role','status');container.append(report);

 const sandbox=el('div');sandbox.className='card';sandbox.dataset.rpgSandbox='true';sandbox.setAttribute('role','region');sandbox.setAttribute('aria-label','RPG 獨立測試場');sandbox.append(el('h3','獨立測試場'));
 const seed=el('input');seed.type='number';seed.min='1';seed.max='4294967295';seed.value=session.seed||project.rpgSeed||1;seed.setAttribute('aria-label','RPG 隨機種子');
 const state=el('pre'),result=el('pre'),visual=el('div'),act=el('textarea'),actionFields=el('div');
 visual.dataset.rpgVisual='true';state.dataset.rpgState='true';result.dataset.rpgResult='true';result.setAttribute('role','status');
 act.value=session.action||'{"type":"wait","minutes":30}';act.setAttribute('aria-label','RPG 動作 JSON');
 const stateDetails=detail('state-json','完整試玩狀態 JSON',true);stateDetails.append(state);
 const renderState=()=>{
  state.textContent=session.state?JSON.stringify(session.state,null,2):'尚未開始 RPG 試玩';result.textContent=session.result?JSON.stringify(session.result,null,2):'';
  visual.replaceChildren();if(!session.state)return;
  const q=session.state,validation=R.validateState(project,q);
  if(validation.errors.length){visual.append(el('p','試玩狀態失效，請重置。'));return;}
  const day=Math.floor(q.time/1440)+1,minute=q.time%1440,clock=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  visual.append(el('h4','第 '+day+' 日 · '+clock+'（累積 '+q.time+' 分鐘）'));
  if(q.combat){
   const c=q.combat,actorName=id=>nameOf(r.actors,id,a=>nameOf(project.characters,a.character));
   visual.append(el('p',c.winner===null?'戰鬥第 '+c.round+' 輪 · 行動者：'+actorName(c.order[c.turn]):'勝利隊伍：'+(c.winner+1)));
   c.teams.forEach((t,i)=>visual.append(el('p','隊伍 '+(i+1)+'：'+t.map(id=>actorName(id)+' HP '+q.actors[id].stats[r.hpStat]).join(' · '))));
  }
  const combinedSize=Object.keys(q.actors).length+stats.length+items.length+slots.length+skills.length+locations.length;
  const detailStats=combinedSize<=160; // protect large project inspection from repeated full validation calls.
  for(const [id,a] of Object.entries(q.actors).slice(0,20)){
   const c=subcard(),def=list(r.actors).find(x=>x?.id===id),label=nameOf(project.characters,def?.character);
   const loc=detailStats?R.location(project,q,id):def?.schedule?.find(s=>s.start<=minute&&minute<s.end)?.location||a.location;
   c.append(el('h4',label+' · '+id),el('p','地區：'+nameOf(r.locations,loc)+'　金幣：'+a.coins));
   const sv=Object.entries(a.stats).slice(0,20).map(([k,n])=>{const actual=detailStats?R.effectiveStat(project,q,id,k):n;return nameOf(r.stats,k)+'：'+actual+(actual!==n?'（基礎 '+n+'）':'');});
   if(sv.length)c.append(el('p',(detailStats?'能力：':'基礎能力（大型專案）：')+sv.join(' · ')));
   const iv=Object.entries(a.items).slice(0,20).map(([k,n])=>nameOf(r.items,k)+' × '+n);
   c.append(el('p','庫存：'+(iv.length?iv.join(' · '):'無')),el('p','裝備：'+(Object.entries(a.equipment).map(([k,i])=>k+'：'+nameOf(r.items,i)).join(' · ')||'無')));
   if(Object.keys(a.items).length>20||Object.keys(a.stats).length>20)c.append(el('p','其餘資料見完整狀態 JSON。'));visual.append(c);
  }if(Object.keys(q.actors).length>20)visual.append(el('p','顯示前 20 名角色；其餘見完整狀態 JSON。'));
 };
 const start=btn('重置試玩',()=>{try{const n=Number(seed.value),next=R.initial(project,n);session.seed=n;session.state=next;session.history=[];session.result=null;renderState();}catch(e){result.textContent=e.message;}});
 const apply=btn('執行 RPG 動作',()=>{try{if(!session.state)throw Error('請先重置試玩');session.action=act.value;const x=R.apply(project,session.state,JSON.parse(act.value));session.history=session.history||[];session.history.push(session.state);if(session.history.length>100)session.history.shift();session.state=x.state;session.result=x.result;renderState();}catch(e){result.textContent=e.message;}});
 const back=btn('撤回 RPG 動作',()=>{if(session.history?.length){session.state=session.history.pop();session.result=null;renderState();}});
 const types=[['wait','等待'],['travel','旅行'],['check','擲骰檢定'],['equip','裝備物品'],['unequip','卸除裝備'],['consume','使用物品'],['trade','商店交易'],['combat_start','開始戰鬥'],['attack','攻擊'],['pass','略過回合']];
 const preset=el('select');preset.setAttribute('aria-label','RPG 動作樣板');for(const [key,label] of types){const o=el('option',label);o.value=key;preset.append(o);}
 function actorDefault(){const b=session.state?.combat;if(b&&b.winner===null)return b.order[b.turn];return first(actors);}
 function actionDefault(type){
  const actor=actorDefault(),item=first(items),target=actors.find(([id])=>id!==actor)?.[0]||'';
  switch(type){
   case 'wait':return {type,minutes:30};
   case 'travel':return {type,actor,to:first(locations)};
   case 'check':return {type,actor,stat:first(stats),sides:20,difficulty:10};
   case 'equip':return {type,actor,item:first(items.filter(([k])=>itemBy(k)?.kind==='equipment'))};
   case 'unequip':return {type,actor,slot:first(slots)};
   case 'consume':return {type,actor,item:first(items.filter(([k])=>itemBy(k)?.kind==='consumable'))};
   case 'trade':return {type,actor,shop:first(shops),item,direction:'buy',quantity:1};
   case 'combat_start':return {type,teams:[actor?[actor]:[],target?[target]:[]]};
   case 'attack':return {type,actor,target,skill:first(skills)};
   case 'pass':return {type,actor};
  }
 }
 function updateAction(a,rerender=true){act.value=JSON.stringify(a,null,2);session.action=act.value;if(rerender)renderAction();}
 function renderAction(){
  actionFields.replaceChildren();
  let a;try{a=JSON.parse(act.value);}catch(e){actionFields.append(el('p','目前是進階 JSON（語法尚未完成）；選擇動作樣板可重新建立動作。'));return;}
  if(!record(a)||!types.some(([k])=>k===a.type)){actionFields.append(el('p','目前是進階 JSON；選擇動作樣板可重新建立動作。'));return;}
  preset.value=a.type;
  const set=(k,v)=>{a[k]=v;updateAction(a);};
  const select=(label,key,opts)=>actionFields.append(selectField(label,opts,a[key],v=>set(key,v)));
  const num=(label,key,ranges)=>actionFields.append(numberField(label,a[key],v=>set(key,v),ranges));
  if(['travel','check','equip','unequip','consume','trade','attack','pass'].includes(a.type))select('行動角色','actor',actors);
  switch(a.type){
   case 'wait':num('等待分鐘','minutes',{min:1,max:1440});break;
   case 'travel':select('旅行目的地','to',locations);break;
   case 'check':select('檢定能力','stat',stats);num('檢定骰面','sides',{min:2,max:1000});num('檢定難度','difficulty',{min:-1000000,max:1000000});break;
   case 'equip':select('裝備物品','item',items.filter(([k])=>itemBy(k)?.kind==='equipment'));break;
   case 'unequip':select('卸除部位','slot',slots);break;
   case 'consume':select('使用物品','item',items.filter(([k])=>itemBy(k)?.kind==='consumable'));break;
   case 'trade':select('交易商店','shop',shops);select('交易方向','direction',[['buy','買入'],['sell','賣出']]);select('交易物品','item',items);num('交易數量','quantity',{min:1,max:1000000});break;
   case 'combat_start':
    if(!Array.isArray(a.teams)||a.teams.length!==2||!a.teams.every(Array.isArray)){actionFields.append(el('p','隊伍 JSON 無效；請重新選擇開始戰鬥樣板。'));break;}
    for(const [i,team] of a.teams.entries()){
     const teamBox=subcard();teamBox.append(el('h4','隊伍 '+(i+1)));
     for(const [id,name] of actors.slice(0,50)){
      const cb=el('input');cb.type='checkbox';cb.checked=team.includes(id);cb.onchange=()=>{a.teams[i]=cb.checked?[...a.teams[i],id]:a.teams[i].filter(k=>k!==id);updateAction(a);};
      teamBox.append(labelled(name,cb));
     }if(actors.length>50)teamBox.append(el('p','其餘角色可於進階 JSON 設定。'));
     const unknown=team.filter(k=>!actors.some(([id])=>id===k));if(unknown.length)teamBox.append(el('p','原始未識別角色：'+unknown.map(display).join('、')));
     actionFields.append(teamBox);
    }break;
   case 'attack':select('攻擊目標','target',actors.filter(([id])=>id!==a.actor));select('使用技能','skill',skills);break;
  }
 }
 preset.onchange=()=>updateAction(actionDefault(preset.value));
 act.oninput=()=>{session.action=act.value;};act.onchange=()=>renderAction();
 const actionAdvanced=detail('action-json','進階動作 JSON');actionAdvanced.append(act);
 sandbox.append(el('p','與劇情試讀各自獨立。設定資料後重置試玩，使用動作表單即可測試；不會改寫正式劇情或 RPG 存檔。'),seed,start,labelled('選擇 RPG 動作',preset),actionFields,actionAdvanced,apply,back,result,visual,stateDetails);
 container.append(sandbox);renderAction();renderState();
}
return {mount};
});
