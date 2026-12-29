/* Author-only RPG event sequence controls. Does not simulate or mutate project/runtime. */
(function(root,f){const api=f(typeof module==='object'?require('./events.js'):root.UGEEvents,typeof module==='object'?require('./rpg.js'):root.UGERPG);if(typeof module==='object')module.exports=api;else root.UGERPGEventUI=api;})(globalThis,function(E,R){
'use strict';
const list=x=>Array.isArray(x)?x:[],clone=x=>JSON.parse(JSON.stringify(x)),rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const kinds={equip:'裝備物品',unequip:'卸除裝備',consume:'使用消耗品',trade:'商店交易',check:'能力檢定',wait:'時間推進',travel:'移動地點',combat_start:'開始戰鬥',attack:'戰鬥攻擊',pass:'略過回合'};
const labels={...kinds,grant_reward:'授予獎勵',learn_skill:'學習技能'};
function mount(node,{project:p,event:e,onChange}){
 const d=node.ownerDocument,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const button=(t,fn,disabled=false)=>{const n=el('button',t);n.type='button';n.disabled=disabled;n.onclick=fn;return n;};
 const label=(t,n)=>{n.setAttribute('aria-label',t);const l=el('label',t);l.append(n);return l;};
 node.replaceChildren(el('h3','RPG 事件動作與執行順序'));
 if(!rec(p?.rpg)||!rec(e)){node.append(el('p','請先啟用 RPG 並建立事件。'));return;}
 const r=p.rpg,status=el('p');status.setAttribute('role','status');status.dataset.rpgEventStatus='true';
 const sequence=el('ol');sequence.dataset.rpgEventSequence='true';
 const form=el('div');form.dataset.rpgEventForm='true';
 const malformed=Object.hasOwn(e,'rpgActions')&&!Array.isArray(e.rpgActions);
 let current=malformed?null:clone(e.rpgActions||[]);
 const mutable=typeof onChange==='function'&&!malformed;
 const say=t=>status.textContent=t;
 const actorName=a=>list(p.characters).find(c=>c?.id===a.character)?.name||a.id;
 const opts=(rows,name=x=>x.name||x.id)=>list(rows).filter(x=>rec(x)&&id(x.id)).map(x=>[x.id,String(name(x))+' · '+x.id]);
 const actors=opts(r.actors,actorName),actorDef=k=>list(r.actors).find(x=>x?.id===k);
 const items=opts(r.items),shops=opts(r.shops,x=>actorName(actorDef(x.actor)||{id:x.id})),skills=opts(r.skills),locations=opts(r.locations),stats=opts(r.stats),slots=list(r.slots).filter(id).map(k=>[k,k]);
 const select=(t,options,fn,selected='')=>{const n=el('select');const blank=el('option','請選擇');blank.value='';n.append(blank);for(const [key,name] of options){const o=el('option',name);o.value=key;n.append(o);}n.value=options.some(([k])=>k===selected)?selected:'';if(fn)n.onchange=fn;return {n,l:label(t,n)};};
 const num=(t,v,min,max)=>{const n=el('input');n.type='number';n.min=min;n.max=max;n.step='1';n.value=v;return {n,l:label(t,n),get:()=>{if(n.value===''||!n.checkValidity()||!Number.isSafeInteger(Number(n.value)))throw Error(t+' 缺漏或超出範圍');return Number(n.value);}};};
 const ref=(value,t)=>{if(!id(value))throw Error('請選擇'+t);return value;};
 const titleOf=(choices,key)=>choices.find(([k])=>k===key)?.[1]||String(key??'？');
 const detail=a=>{
  if(!rec(a))return JSON.stringify(a);
  const pieces=[];
  for(const [k,v] of Object.entries(a)){if(k==='type')continue;
   const options={actor:actors,target:actors,item:items,shop:shops,skill:skills,to:locations,stat:stats,slot:slots}[k];
   const value=k==='teams'&&Array.isArray(v)?v.map(t=>list(t).map(x=>titleOf(actors,x)).join(' → ')).join(' ｜ '):options?titleOf(options,v):typeof v==='object'?JSON.stringify(v):String(v);
   pieces.push(k+': '+value);
  }return (labels[a.type]||'未知動作 '+String(a.type))+' — '+pieces.join('；');
 };
 function commit(next){
  if(!mutable)throw Error('此事件目前為唯讀或資料無效');
  // Reject stale list to avoid overwriting out-of-band JSON/progression edits.
  if(JSON.stringify(e.rpgActions||[])!==JSON.stringify(current))throw Error('事件動作已在其他地方變更；請重新載入事件。');
  onChange(clone(next));current=clone(next);renderSequence();say('已採用事件動作順序；執行時仍由規則引擎判定。');
 }
 function attempt(fn){try{fn();}catch(err){say('未變更：'+err.message);}}
 function renderSequence(){
  sequence.replaceChildren();
  if(malformed){sequence.append(el('li','原始動作不是陣列；完整保留，請由進階 JSON 修正。'));return;}
  if(!current.length)sequence.append(el('li','尚未設定 RPG 動作'));
  current.slice(0,64).forEach((a,i)=>{
   const li=el('li');li.dataset.rpgEventRow=String(i+1);li.append(el('span',detail(a)));
   const move=delta=>attempt(()=>{const next=clone(current);[next[i],next[i+delta]]=[next[i+delta],next[i]];commit(next);});
   li.append(button('動作 '+(i+1)+' 上移',()=>move(-1),!mutable||i===0),button('動作 '+(i+1)+' 下移',()=>move(1),!mutable||i===current.length-1),button('移除動作 '+(i+1),()=>attempt(()=>{if(!globalThis.confirm('移除此事件第 '+(i+1)+' 個 RPG 動作？'))return;const next=clone(current);next.splice(i,1);commit(next);}),!mutable));sequence.append(li);
  });
  if(current.length>64)sequence.append(el('li','超過 64 個動作；其他原始動作保持不變，請由進階 JSON 修正。'));
 }
 const kind=select('RPG 事件動作類型',Object.entries(kinds),renderForm);
 const fields=el('div');let read=null;
 function renderForm(){
  fields.replaceChildren();read=null;say('');
  const type=kind.n.value;
  if(!Object.hasOwn(kinds,type))return;
  const addSelect=(t,options,fn,selected)=>{const x=select(t,options,fn,selected);fields.append(x.l);return x.n;};
  const addNum=(t,v,min,max)=>{const x=num(t,v,min,max);fields.append(x.l);return x.get;};
  if(type==='wait'){const minutes=addNum('等待分鐘',1,1,1440);read=()=>({type,minutes:minutes()});return;}
  if(type==='combat_start'){
   if(!r.hpStat){fields.append(el('p','先配置 HP 能力值，才能建立戰鬥。'));return;}
   const teams=[[],[]],teamBox=el('div');fields.append(el('p','雙方各 1–8 人，畫面中的隊伍與成員排序就是初始行動順序；不能重複。'),teamBox);
   function renderTeams(){teamBox.replaceChildren();teams.forEach((team,i)=>{
    const part=el('fieldset');part.append(el('legend','隊伍 '+(i+1)));
    team.forEach((key,j)=>{const row=el('p',titleOf(actors,key));const move=delta=>{[team[j],team[j+delta]]=[team[j+delta],team[j]];renderTeams();};row.append(button('隊伍 '+(i+1)+' 成員 '+(j+1)+' 上移',()=>move(-1),j===0),button('隊伍 '+(i+1)+' 成員 '+(j+1)+' 下移',()=>move(1),j===team.length-1),button('移除隊伍 '+(i+1)+' 成員 '+(j+1),()=>{team.splice(j,1);renderTeams();}));part.append(row);});
    const available=actors.filter(([k])=>!teams.flat().includes(k));const pick=select('隊伍 '+(i+1)+' 新成員',available);part.append(pick.l,button('加入隊伍 '+(i+1),()=>attempt(()=>{if(!pick.n.value||team.length>=8||teams.flat().includes(pick.n.value))throw Error('請選擇未加入的角色，隊伍最多 8 人');team.push(pick.n.value);renderTeams();}),team.length>=8||!available.length));teamBox.append(part);
   });}
   renderTeams();read=()=>{if(teams.some(t=>!t.length))throw Error('雙方至少各需要一人');return {type,teams:clone(teams)};};return;
  }
  const actorOpts=type==='travel'?actors.filter(([k])=>!list(actorDef(k)?.schedule).length):actors;
  const actor=addSelect('事件行動角色',actorOpts,()=>{if(type==='trade')renderTrade();if(type==='attack')renderAttack();});
  const getActor=()=>ref(actor.value,'行動角色');
  if(type==='pass'){read=()=>({type,actor:getActor()});return;}
  if(type==='equip'||type==='consume'){const wanted=type==='equip'?'equipment':'consumable';const item=addSelect('事件物品',opts(list(r.items).filter(x=>x?.kind===wanted)));read=()=>({type,actor:getActor(),item:ref(item.value,'物品')});return;}
  if(type==='unequip'){const slot=addSelect('事件裝備部位',slots);read=()=>({type,actor:getActor(),slot:ref(slot.value,'部位')});return;}
  if(type==='check'){const stat=addSelect('事件檢定能力',stats),sides=addNum('骰子面數',20,2,1000),difficulty=addNum('檢定難度',10,-1000000,1000000);read=()=>({type,actor:getActor(),stat:ref(stat.value,'能力'),sides:sides(),difficulty:difficulty()});return;}
  if(type==='travel'){const to=addSelect('事件目的地',locations.filter(([k])=>list(r.routes).some(q=>q?.to===k)));fields.append(el('p','僅列出有進入路線的目的地；是否能從當時位置直接抵達，仍須試玩。排程角色不能手動旅行。'));read=()=>({type,actor:getActor(),to:ref(to.value,'地點')});return;}
  const rest=el('div');fields.append(rest);
  function renderTrade(){
   rest.replaceChildren();
   const shopOpts=shops.filter(([k])=>list(r.shops).find(x=>x?.id===k)?.actor!==actor.value);
   const shop=select('事件商店',shopOpts,drawOffers),direction=select('交易方向',[['buy','購入'],['sell','售出']],drawOffers);
   const offerBox=el('div'),qty=num('交易數量',1,1,1000000);rest.append(shop.l,direction.l,offerBox,qty.l);
   let chosen;
   function drawOffers(){offerBox.replaceChildren();const offers=list(list(r.shops).find(x=>x?.id===shop.n.value)?.offers).filter(o=>o&&['buy','sell'].includes(direction.n.value)&&Number.isSafeInteger(o[direction.n.value]));
    const available=items.filter(([k])=>offers.some(o=>o.item===k));chosen=select('交易商品',available);offerBox.append(chosen.l);}
   drawOffers();read=()=>{const actorId=getActor(),shopId=ref(shop.n.value,'商店'),itemId=ref(chosen.n.value,'商品'),dir=direction.n.value,quantity=qty.get();
    const offer=list(list(r.shops).find(s=>s?.id===shopId)?.offers).find(o=>o?.item===itemId);
    if(!offer||!['buy','sell'].includes(dir)||!Number.isSafeInteger(offer[dir])||offer[dir]*quantity>1000000)throw Error('商品方向未開放或總價超過上限');
    return {type,actor:actorId,shop:shopId,item:itemId,direction:dir,quantity};};
  }
  function renderAttack(){rest.replaceChildren();const target=select('事件攻擊對象',actors.filter(([k])=>k!==actor.value)),skill=select('事件戰鬥技能',skills);
   rest.append(target.l,skill.l,el('p','已學技能、冷卻、敵我隊伍與當前回合取決於實際劇情狀態。'));read=()=>({type,actor:getActor(),target:ref(target.n.value,'攻擊對象'),skill:ref(skill.n.value,'技能')});}
  if(type==='trade')renderTrade();if(type==='attack')renderAttack();
 }
 function validate(a){
  const v=R.validate(p);if(v.errors.length)throw Error('RPG 設定需先修正：'+v.errors.join('；'));
  // Reuse authoritative static event reference validator; no initial-state execution.
  const scene=list(p.scenes)[0];if(!scene||!id(scene.id))throw Error('請先建立有效場景');
  const synthetic=E.event('rpg_action_validation','RPG action validation','scene_enter',scene.id,false);synthetic.rpgActions=[a];
  const errors=E.validate({rpg:r,events:[synthetic]},{validId:id,scenes:new Set([scene.id]),pages:new Set(),choices:new Set(),rules:()=>{}});
  if(errors.length)throw Error(errors.join('；'));
 }
 const insert=button('加入 RPG 事件動作',()=>attempt(()=>{if(!current||current.length>=64)throw Error('事件最多可有 64 個 RPG 動作');if(!read)throw Error('請選擇並完成動作設定');const a=read();validate(a);commit([...current,a]);}),!mutable);
 form.append(kind.l,fields,insert);
 node.append(el('p','動作依序於事件內執行；只檢查作者設定與引用，不保證實際存檔中的庫存、金幣、地點、時間、回合、生命值或技能資格。任何失敗由引擎回滾整個事件步驟。'),sequence,form,status);renderSequence();renderForm();
}
return {mount};
});
