/* Typed optional RPG progression authoring and explicit event action insertion. */
(function(root,f){const api=f(typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGEProgressionUI=api;})(globalThis,function(R,C){
'use strict';
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),arr=x=>Array.isArray(x)?x:[],clone=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const own=(x,k)=>rec(x)&&Object.hasOwn(x,k),display=x=>x==null?'':typeof x==='object'?JSON.stringify(x):String(x);
const cache=new WeakMap();let serial=0;
const freshId=prefix=>prefix+'_'+(globalThis.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+(++serial).toString(36));
function widgets(doc){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn,disabled=false)=>{const n=el('button',text);n.type='button';n.disabled=disabled;n.onclick=fn;return n;};
 const label=(name,n)=>{n.setAttribute('aria-label',name);const l=el('label',name);l.append(n);return l;};
 const field=(name,value,change,{type='text',min,max}={})=>{
  const n=el('input');n.type=type;if(min!==undefined)n.min=String(min);if(max!==undefined)n.max=String(max);if(type==='number')n.step='1';
  if(type==='checkbox')n.checked=value===true;else n.value=type==='number'&&!Number.isSafeInteger(value)?'':display(value);
  if(change){if(type==='checkbox')n.onchange=()=>change(n.checked);else n.oninput=()=>change(type==='number'?(n.value===''?null:Number(n.value)):n.value);}
  return {n,l:label(name,n)};
 };
 const select=(name,choices,value,change,{blank=null}={})=>{
  const n=el('select'),options=blank===null?[...choices]:[['',blank],...choices],v=display(value);
  if(!options.some(x=>x[0]===v))options.unshift([v,v?'⚠ 原始引用：'+v:'請選擇']);
  for(const [key,title] of options){const o=el('option',title);o.value=key;n.append(o);}
  n.value=v;if(change)n.onchange=()=>change(n.value);return {n,l:label(name,n)};
 };
 const details=(title,open=true)=>{const n=el('details');n.open=open;n.append(el('summary',title));return n;};
 const card=()=>{const n=el('div');n.className='subcard';return n;};
 return {el,button,field,select,details,card,label};
}
const opts=(list,key='id',name=x=>x.name||x.id)=>arr(list).filter(x=>rec(x)&&id(x[key])).map(x=>[x[key],display(name(x))+' · '+x[key]]);
const actorOptions=p=>opts(p.rpg?.actors,'id',a=>arr(p.characters).find(c=>c?.id===a.character)?.name||a.id);
const titleOf=(choices,key)=>choices.find(x=>x[0]===key)?.[1]||'⚠ '+display(key);
function refs(p,predicate){return arr(p.events).some(e=>arr(e?.rpgActions).some(predicate));}
function mount(node,{project:p,onChange}){
 const {el,button,field,select,details,card}=widgets(node.ownerDocument);
 node.replaceChildren(el('h3','職業、成長、技能學習與冷卻'));
 if(!p?.rpg){node.append(el('p','先啟用 RPG。'));return;}
 const status=el('pre');status.setAttribute('role','status');status.dataset.progressionStatus='true';
 const say=text=>{status.textContent=text;};
 const checked=config=>{
  const q=clone(p);if(config===undefined)delete q.rpg.progression;else{if(!rec(config))throw Error('成長規則需為完整設定物件；停用請使用專用按鈕。');q.rpg.progression=clone(config);}
  const v=C.validate(q);if(v.errors.length)throw Error(v.errors.join('；'));return q.rpg.progression;
 };
 function install(config){
  if(typeof onChange!=='function')throw Error('目前為唯讀');
  const old=p.rpg.progression,existed=Object.hasOwn(p.rpg,'progression');
  if(config===undefined)delete p.rpg.progression;else p.rpg.progression=clone(config);
  try{onChange();}catch(e){if(existed)p.rpg.progression=old;else delete p.rpg.progression;throw e;}
 }
 if(p.rpg.progression==null){
  node.append(el('p','尚未啟用職業與經驗值，原 RPG 資料不受影響。'),button('啟用成長規則',()=>{try{install(checked(R.progressionEmpty()));}catch(e){say(e.message);}}),status);return;
 }
 const base=JSON.stringify(p.rpg.progression),prior=cache.get(node);
 let state=prior?.projectId===p.id?prior:{projectId:p.id,base,draft:clone(p.rpg.progression),dirty:false,raw:JSON.stringify(p.rpg.progression,null,2),rawDirty:false,error:''};
 if(state.base!==base&&!state.dirty&&!state.rawDirty)state={projectId:p.id,base,draft:clone(p.rpg.progression),dirty:false,raw:JSON.stringify(p.rpg.progression,null,2),rawDirty:false,error:''};
 cache.set(node,state);
 let stale=state.base!==base;
 const fieldsBox=el('div');fieldsBox.dataset.progressionTyped='true';
 const summary=el('p');summary.dataset.progressionDraftStatus='true';
 const raw=el('textarea');raw.setAttribute('aria-label','RPG 成長規則 JSON');raw.value=state.raw;
 const stats=opts(p.rpg.stats),items=opts(p.rpg.items),skills=opts(p.rpg.skills),actors=actorOptions(p);
 const classes=()=>opts(state.draft?.classes);
 function syncStatus(){
  summary.textContent=(stale?'目前專案規則已改變；舊草稿尚保留，需明確覆核後才能採用。 ':state.dirty?'有未採用的視覺草稿。 ':'視覺草稿與目前規則一致。 ')+(state.rawDirty?'進階 JSON 尚未載入，與視覺草稿各自保留。':'');
 }
 function mark(redraw=false){
  state.dirty=true;if(!state.rawDirty){state.raw=JSON.stringify(state.draft,null,2);raw.value=state.raw;}
  say('');syncStatus();if(redraw)renderDraft();
 }
 const patch=(x,k,value,redraw=false)=>{x[k]=value;mark(redraw);};
 function remove(array,row,guard){
  if(guard){const error=guard();if(error){say('未移除：'+error);return;}}
  if(!globalThis.confirm('移除此草稿項目？正式設定要到採用時才變更。'))return;
  const i=array.indexOf(row);if(i!==-1){array.splice(i,1);mark(true);}
 }
 const validConfig=x=>rec(x)&&['classes','profiles','rewards','learnables','cooldowns'].every(k=>Array.isArray(x[k]));
 function addGroup(box,list,addLabel,render,make,disabled=false){
  if(!Array.isArray(list)){box.append(el('p','原始設定不是陣列，保留並請由進階 JSON 修正。'));return;}
  for(const [i,row] of list.slice(0,100).entries()){
   const c=card();c.dataset.progressionRow=rec(row)?display(row.id??row.actor??row.skill??i):String(i);
   if(rec(row))render(c,row,i);else c.append(el('p','⚠ 原始資料格式無效；保留。'));
   box.append(c);
  }
  if(list.length>100)box.append(el('p','視覺顯示前 100 筆；所有原資料仍保留於草稿及進階 JSON。'));
  box.append(button(addLabel,()=>{try{const x=make();if(x){list.push(x);mark(true);}}catch(e){say(e.message);}},disabled||list.length>=512));
 }
 function mapEditor(owner,key,choices,title,valueLabel,min=1){
  const box=card();box.dataset.progressionMap=key;box.append(el('h5',title));
  if(!rec(owner[key])){box.append(el('p','⚠ 原始數值物件無效，請由進階 JSON 修正。'));return box;}
  const values=owner[key];
  for(const [k,v] of Object.entries(values).slice(0,100)){const row=card();row.append(el('small',titleOf(choices,k)),field(valueLabel+' '+k,v,n=>patch(values,k,n),{type:'number',min,max:1000000}).l,button('移除數值 '+k,()=>{if(globalThis.confirm('移除此草稿數值？')){delete values[k];mark(true);}}));box.append(row);}
  const available=choices.filter(([k])=>!own(values,k));
  if(available.length){const target=select('新增 '+title,available,available[0][0]);box.append(target.l,button('加入 '+title,()=>{if(id(target.n.value)&&!own(values,target.n.value)){values[target.n.value]=min;mark(true);}}));}
  if(Object.keys(values).length>100)box.append(el('p','其餘數值見進階 JSON。'));
  return box;
 }
 function skillList(owner,classDef){
  const box=card();box.append(el('h5','里程碑授予技能'));
  if(!Array.isArray(owner.skills)){box.append(el('p','⚠ 原始技能清單無效，保留。'));return box;}
  for(const x of owner.skills.slice(0,100)){const row=el('p',titleOf(skills,x));row.append(button('移除里程碑技能 '+display(x),()=>remove(owner.skills,x)));box.append(row);}
  const used=new Set(arr(classDef.milestones).flatMap(x=>arr(x?.skills))),available=skills.filter(([k])=>!used.has(k));
  if(available.length){const chosen=select('新增里程碑技能',available,available[0][0]);box.append(chosen.l,button('加入里程碑技能',()=>{if(!used.has(chosen.n.value)){owner.skills.push(chosen.n.value);mark(true);}}));}
  if(owner.skills.length>100)box.append(el('p','其餘技能見進階 JSON。'));
  return box;
 }
 function eligibility(owner){
  const box=card();box.append(el('h5','職業資格（未勾選＝所有已配置職業）'));
  if(!Array.isArray(owner.classes)){box.append(el('p','⚠ 原職業資格無效，保留。'));return box;}
  const choices=classes();
  for(const [key,name] of choices)box.append(field('允許職業 '+name,owner.classes.includes(key),yes=>{if(yes&&!owner.classes.includes(key))owner.classes.push(key);if(!yes)owner.classes=owner.classes.filter(x=>x!==key);mark();},{type:'checkbox'}).l);
  for(const key of owner.classes.filter(k=>!choices.some(([id])=>id===k))){const row=el('p','⚠ 無效原始職業參照：'+display(key));row.append(button('明確移除職業參照 '+display(key),()=>remove(owner.classes,key)));box.append(row);}
  box.append(field('最低等級',owner.minLevel,v=>patch(owner,'minLevel',v),{type:'number',min:1,max:128}).l);return box;
 }
 function renderDraft(){
  fieldsBox.replaceChildren();
  if(!validConfig(state.draft)){fieldsBox.append(el('p','草稿結構無效，未自動重建或刪除資料；請用下方進階 JSON 修正。'));return;}
  const g=state.draft;
  const jobs=details('職業與等級里程碑');jobs.append(el('p','首個門檻是 XP 0；之後嚴格遞增。每個已達門檻的成長只套用一次。'));
  const newJobId=field('新職業 ID（空白自動）','');
  addGroup(jobs,g.classes,'＋職業',(c,j)=>{
   c.append(el('small',display(j.id)),field('職業名稱',j.name,v=>patch(j,'name',v),{}).l);
   if(!Array.isArray(j.milestones)){c.append(el('p','⚠ 原里程碑無效，保留。'));return;}
   for(const [i,m] of j.milestones.slice(0,128).entries()){
    const row=card();row.dataset.progressionMilestone=String(i+1);row.append(el('h4','等級 '+(i+1)));
    if(rec(m)){
     row.append(field('等級 '+(i+1)+' XP 門檻',m.xp,v=>patch(m,'xp',v),{type:'number',min:i===0?0:1,max:i===0?0:1000000}).l,mapEditor(m,'statGains',stats,'能力成長','能力增量',0),skillList(m,j));
    }else row.append(el('p','⚠ 原里程碑格式無效'));
    row.append(button('移除里程碑 '+(i+1),()=>remove(j.milestones,m),j.milestones.length<=1||i===0));c.append(row);
   }
   if(j.milestones.length>128)c.append(el('p','超過支援門檻；其餘原資料仍在 JSON。'));
   c.append(button('＋等級里程碑',()=>{
    const last=j.milestones.at(-1)?.xp;if(!Number.isSafeInteger(last)||last<0||last>=1000000){say('先修正上一級 XP 門檻。');return;}
    j.milestones.push({xp:Math.min(1000000,last+10),statGains:{},skills:[]});mark(true);
   },j.milestones.length>=128));
   c.append(button('移除職業',()=>remove(g.classes,j,()=>g.profiles.some(q=>q?.class===j.id)||[...g.rewards,...g.learnables].some(q=>arr(q?.classes).includes(j.id))?'職業仍被角色、獎勵或可學技能引用；請先明確處理引用。':null)));
  },()=>{const key=newJobId.n.value.trim()||freshId('class');if(!id(key)||g.classes.some(x=>x?.id===key))throw Error('職業 ID 無效或重複');return {id:key,name:'新職業',milestones:[{xp:0,statGains:{},skills:[]}]};});
  jobs.insertBefore(newJobId.l,jobs.lastChild);fieldsBox.append(jobs);
  const profiles=details('角色職業與初始經驗');
  const availableActors=actors.filter(([k])=>!g.profiles.some(q=>q?.actor===k));
  // Actor keys are stable bindings; removal/recreation must be explicit.
  addGroup(profiles,g.profiles,'＋角色職業',(c,x)=>{
   c.append(el('small',titleOf(actors,x.actor)),select('角色所屬職業',classes(),x.class,v=>patch(x,'class',v)).l,field('角色初始 XP',x.xp,v=>patch(x,'xp',v),{type:'number',min:0,max:1000000}).l,
    button('移除角色職業',()=>remove(g.profiles,x,()=>refs(p,a=>['grant_reward','learn_skill'].includes(a?.type)&&a.actor===x.actor)?'仍被 RPG 成長事件引用；先移除事件動作。':null)));
  },()=>({actor:profileActor.n.value,class:classes()[0]?.[0],xp:0}),!availableActors.length||!classes().length);
  const profileActor=select('新增職業角色',availableActors,availableActors[0]?.[0]);profiles.insertBefore(profileActor.l,profiles.lastChild);fieldsBox.append(profiles);
  const rewards=details('作者授權獎勵');
  const newRewardId=field('新獎勵 ID（空白自動）','');
  addGroup(rewards,g.rewards,'＋授權獎勵',(c,x)=>{
   c.append(el('small',display(x.id)),field('獎勵名稱',x.name,v=>patch(x,'name',v)).l,eligibility(x),field('每名角色僅可領一次',x.once,v=>patch(x,'once',v),{type:'checkbox'}).l,
    field('獎勵 XP',x.xp,v=>patch(x,'xp',v),{type:'number',min:0,max:1000000}).l,field('獎勵金幣',x.coins,v=>patch(x,'coins',v),{type:'number',min:0,max:1000000}).l,mapEditor(x,'items',items,'獎勵物品','獎勵數量'),
    button('移除授權獎勵',()=>remove(g.rewards,x,()=>refs(p,a=>a?.type==='grant_reward'&&a.reward===x.id)?'仍被作者事件引用；請先明確取消事件動作。':null)));
  },()=>{const key=newRewardId.n.value.trim()||freshId('reward');if(!id(key)||g.rewards.some(x=>x?.id===key))throw Error('獎勵 ID 無效或重複');return {id:key,name:'新獎勵',classes:[],minLevel:1,once:true,xp:0,coins:0,items:{}};});
  rewards.insertBefore(newRewardId.l,rewards.lastChild);fieldsBox.append(rewards);
  const learned=details('可學技能與支付成本');
  const availableLearn=skills.filter(([k])=>!g.learnables.some(q=>q?.skill===k));
  addGroup(learned,g.learnables,'＋可學技能',(c,x)=>c.append(el('small',titleOf(skills,x.skill)),eligibility(x),field('學習金幣成本',x.coins,v=>patch(x,'coins',v),{type:'number',min:0,max:1000000}).l,mapEditor(x,'items',items,'學習物品成本','學習數量'),
   button('移除可學技能設定',()=>remove(g.learnables,x,()=>refs(p,a=>a?.type==='learn_skill'&&a.skill===x.skill)?'仍被作者事件引用；先明確取消事件動作。':null))),
  ()=>({skill:newLearn.n.value,classes:[],minLevel:1,coins:0,items:{}}),!availableLearn.length);
  const newLearn=select('新增可學技能',availableLearn,availableLearn[0]?.[0]);learned.insertBefore(newLearn.l,learned.lastChild);fieldsBox.append(learned);
  const cooldowns=details('戰鬥技能冷卻');
  const availableCooldown=skills.filter(([k])=>!g.cooldowns.some(q=>q?.skill===k));
  addGroup(cooldowns,g.cooldowns,'＋技能冷卻',(c,x)=>c.append(el('small',titleOf(skills,x.skill)),field('完整禁止輪次',x.rounds,v=>patch(x,'rounds',v),{type:'number',min:1,max:20}).l,button('移除技能冷卻',()=>remove(g.cooldowns,x))),
   ()=>({skill:newCooldown.n.value,rounds:1}),!availableCooldown.length);
  const newCooldown=select('新增冷卻技能',availableCooldown,availableCooldown[0]?.[0]);cooldowns.insertBefore(newCooldown.l,cooldowns.lastChild);fieldsBox.append(cooldowns);
 }
 function resetDraft(){
  if((state.dirty||state.rawDirty||stale)&&!globalThis.confirm('放棄未採用的視覺／JSON 草稿，以目前正式設定重建？'))return;
  state.base=JSON.stringify(p.rpg.progression);state.draft=clone(p.rpg.progression);state.dirty=false;state.rawDirty=false;state.raw=JSON.stringify(state.draft,null,2);raw.value=state.raw;stale=false;syncStatus();renderDraft();say('已恢復目前正式設定。');
 }
 const rawSection=details('進階 JSON（選用，不必手寫）',false);
 raw.oninput=()=>{state.raw=raw.value;state.rawDirty=true;syncStatus();};
 rawSection.append(raw,button('驗證並載入 JSON 草稿',()=>{
  try{const parsed=JSON.parse(raw.value);checked(parsed);if(state.dirty&&!globalThis.confirm('用這份 JSON 取代尚未採用的視覺草稿？'))return;state.draft=clone(parsed);state.raw=JSON.stringify(parsed,null,2);raw.value=state.raw;state.rawDirty=false;state.dirty=true;syncStatus();renderDraft();say('JSON 已載入視覺草稿；正式設定尚未變更。');}
  catch(e){say('JSON 未採用：'+e.message);}
 }),button('以視覺草稿重填 JSON',()=>{if(state.rawDirty&&!globalThis.confirm('捨棄尚未載入的進階 JSON？'))return;state.raw=JSON.stringify(state.draft,null,2);raw.value=state.raw;state.rawDirty=false;syncStatus();}));
 node.append(el('p','以表單設定職業、里程碑、角色初始 XP、作者獎勵、學習支付與冷卻。所有變更先保留於草稿，須驗證並明確採用。'),summary,fieldsBox,rawSection,
  button('檢查成長草稿',()=>{try{checked(state.draft);say('✓ 視覺草稿通過靜態驗證；事件實際等級、成本、重複領取及戰鬥狀態仍需試玩。');}catch(e){say(e.message);}}),
  button('確認以既有草稿覆核目前規則',()=>{if(!stale){say('草稿來源未變更。');return;}try{checked(state.draft);if(!globalThis.confirm('目前正式成長規則已變更。確定保留既有草稿並重新核對？此步尚不保存。'))return;state.base=JSON.stringify(p.rpg.progression);stale=false;state.dirty=true;syncStatus();say('已重新核對，仍需按採用。');}catch(e){say(e.message);}}),
  button('驗證並採用成長規則',()=>{
   try{
    if(stale||state.base!==JSON.stringify(p.rpg.progression))throw Error('草稿來源已變更，先重新覆核或重置。');
    if(state.rawDirty)throw Error('進階 JSON 尚未載入；先明確載入或重填 JSON 才採用。');
    const config=checked(state.draft),saved=clone(state);state.base=JSON.stringify(config);state.draft=clone(config);state.dirty=false;state.rawDirty=false;state.raw=JSON.stringify(config,null,2);
    try{install(config);}catch(e){Object.assign(state,saved);throw e;}say('已採用通過驗證的成長規則。');syncStatus();
   }catch(e){say('未採用：'+e.message);}
  }),button('恢復目前正式規則',resetDraft),
  button('停用成長（須先移除依賴）',()=>{
   try{checked(undefined);if(!globalThis.confirm('停用本專案成長規則？未採用草稿及已配置職業／獎勵亦會移除。'))return;const old=state;cache.delete(node);try{install(undefined);}catch(e){cache.set(node,old);throw e;}}
   catch(e){say('未停用：'+e.message);}
  }),status);
 syncStatus();renderDraft();
}
function mountAction(node,{project:p,onInsert}){
 const {el,button,select}=widgets(node.ownerDocument);node.replaceChildren();
 if(!p?.rpg?.progression){return;}
 const g=p.rpg.progression,report=el('p');report.setAttribute('role','status');report.dataset.progressionActionStatus='true';
 if(R.validate(p).errors.length){node.append(el('p','成長設定尚未通過驗證，不能插入新授權動作。'));return;}
 const actors=actorOptions(p).filter(([key])=>g.profiles.some(x=>x.actor===key));
 const kind=select('成長事件動作',[['grant_reward','授予已定義獎勵'],['learn_skill','學習已定義技能']],'grant_reward'),actor=select('成長動作角色',actors,actors[0]?.[0]);
 const targetBox=el('div'),detail=el('p');let chosen=null;
 const insert=button('加入成長事件動作',()=>{
  try{const a=kind.n.value==='grant_reward'?{type:'grant_reward',actor:actor.n.value,reward:chosen?.n.value}:{type:'learn_skill',actor:actor.n.value,skill:chosen?.n.value};
   if(!R.progressionActionValid(p,a))throw Error('動作授權或參照無效');
   if(typeof onInsert!=='function')throw Error('目前未提供插入事件的作者操作');
   if(onInsert(clone(a))===false)throw Error('作者事件拒絕插入');report.textContent='已加入作者定義的成長事件動作。';
  }catch(e){report.textContent='未加入：'+e.message;}
 });
 function updateDetail(){
  const a=actor.n.value,rule=kind.n.value==='grant_reward'?g.rewards.find(x=>x.id===chosen?.n.value):g.learnables.find(x=>x.skill===chosen?.n.value);
  detail.textContent=rule?'靜態職業授權已核對；最低等級 '+rule.minLevel+'，'+(kind.n.value==='grant_reward'?'XP +'+rule.xp+'、金幣 +'+rule.coins+'、'+(rule.once?'每名角色一次':'可重複領取'):'金幣成本 '+rule.coins)+'，物品 '+(Object.entries(rule.items).map(([k,n])=>k+' × '+n).join('、')||'無')+'。當前等級、成本、已領取／已學習、戰鬥與容量仍由事件執行時檢查。':'無符合已宣告職業授權的目標。';
  insert.disabled=!rule||!a||typeof onInsert!=='function';
 }
 function refresh(){
  targetBox.replaceChildren();
  const records=kind.n.value==='grant_reward'?g.rewards:g.learnables;
  const choices=records.filter(rule=>R.progressionActionValid(p,kind.n.value==='grant_reward'?{type:'grant_reward',actor:actor.n.value,reward:rule.id}:{type:'learn_skill',actor:actor.n.value,skill:rule.skill})).map(rule=>kind.n.value==='grant_reward'?[rule.id,rule.name+' · '+rule.id]:[rule.skill,titleOf(opts(p.rpg.skills),rule.skill)]);
  chosen=select('成長動作目標',choices,choices[0]?.[0],updateDetail);targetBox.append(chosen.l);updateDetail();
 }
 kind.n.onchange=refresh;actor.n.onchange=refresh;
 node.append(el('h4','成長動作選擇器'),kind.l,actor.l,targetBox,detail,insert,report);refresh();
}
return {mount,mountAction};
});
