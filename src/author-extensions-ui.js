(function(root){'use strict';
const el=(t,s)=>{const x=document.createElement(t);if(s!==undefined)x.textContent=s;return x;};
const button=(s,fn)=>{const b=el('button',s);b.type='button';b.onclick=()=>{try{fn();}catch(e){alert(e.message);}};return b;};
const textarea=(label,val)=>{const x=el('textarea');x.setAttribute('aria-label',label);x.value=JSON.stringify(val,null,2);return x;};
function mountProgression(node,{project:p,onChange}){
 node.replaceChildren(el('h3','職業、成長、技能學習與冷卻'));
 if(!p.rpg){node.append(el('p','先啟用 RPG。'));return;}
 if(!p.rpg.progression){node.append(button('啟用成長規則',()=>{p.rpg.progression=UGERPG.progressionEmpty();onChange();}));return;}
 const raw=textarea('RPG 成長規則 JSON',p.rpg.progression);
 node.append(el('p','設定職業里程碑、個人 XP、獎勵、可學技能與冷卻回合。作者事件可用 grant_reward 或 learn_skill。'),raw,
 button('驗證並採用成長規則',()=>{const copy=UGE.clone(p);copy.rpg.progression=JSON.parse(raw.value);const r=UGE.validate(copy);if(r.errors.length)throw Error(r.errors.join('；'));p.rpg.progression=copy.rpg.progression;onChange();}),
 button('停用成長（須先移除依賴）',()=>{const copy=UGE.clone(p);delete copy.rpg.progression;const r=UGE.validate(copy);if(r.errors.length)throw Error(r.errors.join('；'));if(confirm('停用本專案成長規則？')){delete p.rpg.progression;onChange();}}));
}
function mountPlayer(node,{project:p,onChange}){
 node.replaceChildren();if(!p.interaction){node.append(el('p','先啟用敘事互動。'));return;}
 if(!p.playerCommands){node.append(button('啟用玩家指令權限',()=>{p.playerCommands={schemaVersion:1,pages:[]};onChange();}));return;}
 const config=p.playerCommands;if(UGEPlayerCommands.validate(p).errors.length){node.append(el('p','玩家指令權限無效，請從原 JSON 修正。'));return;}const raw=textarea('玩家指令權限 JSON',config),page=el('select');page.setAttribute('aria-label','玩家指令授權頁面');
 for(const s of p.scenes)for(const pg of s.pages){const x=el('option',s.title+' · '+pg.text.slice(0,25));x.value=pg.id;page.append(x);}
 const actionBoxes=UGEPlayerCommands.ACTIONS.map(a=>{const l=el('label',a),x=el('input');x.type='checkbox';x.value=a;l.append(x);return {l,x};});
 const updateChecks=()=>{const prior=config.pages.find(x=>x.page===page.value);for(const {x} of actionBoxes)x.checked=prior?.actions.includes(x.value)||false;};page.onchange=updateChecks;updateChecks();
 function adopt(c){const copy=UGE.clone(p);copy.playerCommands=c;const r=UGEPlayerCommands.validate(copy);if(r.errors.length)throw Error(r.errors.join('；'));p.playerCommands=c;onChange();}
 node.append(el('p','逐頁授權搜尋、讀取紀錄、寫手記、修訂手記；自由輸入不等於固定路線均已驗證。'),page,...actionBoxes.map(x=>x.l),button('儲存此頁權限',()=>{const c=UGE.clone(config);c.pages=c.pages.filter(x=>x.page!==page.value);const actions=actionBoxes.filter(x=>x.x.checked).map(x=>x.x.value);if(actions.length)c.pages.push({page:page.value,actions});adopt(c);}),raw,button('驗證並採用權限 JSON',()=>adopt(JSON.parse(raw.value))),button('停用玩家直接互動',()=>{if(confirm('移除玩家直接互動權限？作者既有事件仍保留。')){delete p.playerCommands;onChange();}}));
 const panel=el('div'),output=el('pre'),command=textarea('玩家指令 JSON',{type:'interaction',action:{type:'search',query:''}}),save=el('textarea');save.setAttribute('aria-label','玩家測試存檔');let session;
 function render(){const pos=session.snapshot(),scene=UGE.lookup(p,pos.scene),pg=scene.pages[pos.index];output.textContent=JSON.stringify({scene:scene.title,ended:pos.ended,page:pg?UGE.dialogue(p,pos):null,view:session.interactionView(),last:session.lastResult(),permissions:session.permissions()},null,2);panel.replaceChildren(...(!pos.ended?(pos.index===scene.pages.length&&scene.choices.length?UGE.available(p,pos).map(c=>button(c.label,()=>{session.advance(c.id);render();})):[button('繼續',()=>{session.advance(null);render();})]):[]));}
 node.append(el('h3','獨立玩家命令試玩'),button('開始／重啟',()=>{session=UGEPlayerCommands.create(p);render();}),output,panel,command,button('執行授權指令',()=>{if(!session)throw Error('先開始試玩');session.execute(JSON.parse(command.value));render();}),button('回退一個命令',()=>{if(!session)throw Error('先開始試玩');session.rollback();render();}),save,button('產生試玩存檔',()=>{if(!session)throw Error('先開始試玩');save.value=session.serialize();}),button('重播試玩存檔',()=>{if(!session)throw Error('先開始試玩');session.load(save.value);render();}));
}
root.UGEAuthorExtensionsUI={mountProgression,mountPlayer};
})(globalThis);
