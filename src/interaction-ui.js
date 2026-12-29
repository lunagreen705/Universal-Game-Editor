/* Data-only author controls for generalized traces, evidence and terminal records. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEInteractionUI=api;})(globalThis,function(){
'use strict';
const el=(t,s)=>{const x=document.createElement(t);if(s!==undefined)x.textContent=s;return x;};
const btn=(s,fn)=>{const b=el('button',s);b.type='button';b.onclick=fn;return b;};
const input=(name,value,fn,kind='text')=>{const l=el('label',name),x=el(kind==='textarea'?'textarea':'input');if(kind!=='textarea')x.type=kind;if(kind==='checkbox'){x.checked=!!value;x.onchange=()=>fn(x.checked);}else{x.value=value??'';x.onchange=()=>fn(x.value);}l.append(x);return l;};
function sel(name,values,value,fn){const l=el('label',name),s=el('select');for(const [k,n] of values){const o=el('option',n);o.value=k;s.append(o);}s.value=value??'';s.onchange=()=>fn(s.value||null);l.append(s);return l;}
function raw(name,value,fn){return input(name,JSON.stringify(value,null,2),x=>{try{const v=JSON.parse(x);if(!Array.isArray(v))throw Error('必須為陣列');fn(v);}catch(e){alert(e.message);}},'textarea');}
function mount(container,{project,onChange,session,id}){
 const I=UGEInteraction;container.replaceChildren();
 if(project.interaction==null){container.append(el('p','可選模組：證物、查詢紀錄、筆記、留痕及作者預寫台詞差分。'),btn('啟用敘事互動',()=>{project.interaction=I.empty();onChange();}));return;}
 const data=project.interaction,commit=()=>onChange();
 const labels={flags:'互動旗標',tones:'語氣權重',traces:'人物留痕',evidence:'證物',records:'終端紀錄',notes:'作者筆記',dialogue:'台詞差分'};
 const builders={flags:()=>({id:id('iflag'),initial:false}),tones:()=>({id:id('tone'),name:'新語氣',initial:0}),traces:()=>({id:id('trace'),name:'新留痕',character:null,when:[],effects:[]}),evidence:()=>({id:id('evidence'),title:'新證物',text:'待作者填寫',initiallyRevealed:false,revealWhen:[],collectWhen:[]}),records:()=>({id:id('record'),title:'新紀錄',text:'待作者填寫',tokens:['key'],when:[],effects:[]}),notes:()=>({id:id('note'),title:'新筆記',text:'待作者填寫',initiallyUnlocked:false,when:[]}),dialogue:()=>({page:project.scenes[0].pages[0].id,variants:[]})};
 for(const key of Object.keys(labels)){
  const list=data[key],section=el('details');section.append(el('summary',labels[key]+'（'+(Array.isArray(list)?list.length:'無效')+'）'));
  for(const a of Array.isArray(list)?list.slice(0,100):[]){
   if(!a||typeof a!=='object')continue;const box=el('div');box.className='subcard';box.append(el('small',a.id||a.page||'未定義'));
   const textFields=key==='tones'||key==='traces'?['name']:['evidence','records','notes'].includes(key)?['title','text']:[];
   for(const k of textFields)box.append(input(k==='name'?'名稱':k==='title'?'標題':'正文',a[k],v=>{a[k]=v;commit();},k==='text'?'textarea':'text'));
   if(key==='flags')box.append(input('初始旗標',a.initial,v=>{a.initial=v;commit();},'checkbox'));
   if(key==='tones')box.append(input('初始權重 -100 至 100',a.initial,v=>{a.initial=Number(v);commit();},'number'));
   if(key==='traces')box.append(sel('描述來源角色',[['','未指定'],...project.characters.map(c=>[c.id,c.name])],a.character,v=>{a.character=v;commit();}));
   if(key==='evidence')box.append(input('初始顯露',a.initiallyRevealed,v=>{a.initiallyRevealed=v;commit();},'checkbox'));
   if(key==='notes')box.append(input('初始解鎖',a.initiallyUnlocked,v=>{a.initiallyUnlocked=v;commit();},'checkbox'));
   if(key==='records')box.append(raw('作者查詢詞元 JSON',a.tokens,v=>{a.tokens=v;commit();}));
   for(const k of ['when','effects','revealWhen','collectWhen'])if(Object.hasOwn(a,k))box.append(raw(k+' JSON',a[k],v=>{a[k]=v;commit();}));
   if(key==='dialogue'){box.append(sel('頁面',project.scenes.flatMap(s=>s.pages.map((pg,i)=>[pg.id,s.title+' · '+(i+1)])),a.page,v=>{a.page=v;commit();}),raw('作者預寫差分（依優先順序）',a.variants,v=>{a.variants=v;commit();}),btn('＋差分',()=>{a.variants.push({id:id('variant'),tone:null,text:'待作者填寫',when:[]});commit();}));}
   box.append(btn('移除此項',()=>{if(confirm('移除此資料？參照不會被自動改寫，檢查器會提示。')){data[key]=data[key].filter(x=>x!==a);commit();}}));section.append(box);
  }
  section.append(btn('＋'+labels[key],()=>{if(!Array.isArray(data[key]))return;data[key].push(builders[key]());commit();}),raw('進階 '+labels[key]+' JSON',data[key],v=>{data[key]=v;commit();}));container.append(section);
 }
 container.append(btn('停用敘事互動',()=>{if(project.events?.some(e=>Object.hasOwn(e,'interactionActions')||Object.hasOwn(e,'interactionWhen'))||project.scenes.some(s=>s.choices.some(c=>Object.hasOwn(c,'interactionWhen')))){alert('仍有事件／選項依賴；請先清除其互動設定。');return;}if(confirm('移除互動設定？不會改寫原劇本。')){delete project.interaction;commit();}}));
 const validation=I.validate(project),report=el('pre',validation.errors.concat(validation.warnings).join('\n')||'✓ 敘事互動設定有效');container.append(report);
 const sand=el('div');sand.className='card';sand.append(el('h3','互動規則獨立試驗場'),el('p','這裡可試查詢、收集和留痕，不改動原劇本或正式試讀進度。'));
 const query=el('input');query.setAttribute('aria-label','終端查詢詞元');const action=el('textarea');action.setAttribute('aria-label','敘事互動動作 JSON');action.value=session.action||'{"type":"set_flag","flag":"example","value":true}';
 const result=el('pre'),state=el('pre');function draw(){try{state.textContent=session.state?JSON.stringify(I.view(project,session.state),null,2):'尚未啟動。';}catch(e){state.textContent=e.message;}result.textContent=session.result?JSON.stringify(session.result,null,2):'';}
 function run(a){try{if(!session.state)throw Error('請先重置試驗');const next=I.apply(project,session.state,a);(session.history??=[]).push(session.state);if(session.history.length>100)session.history.shift();session.state=next.state;session.result=next.result;draw();}catch(e){result.textContent=e.message;}}
 sand.append(btn('重置互動試驗',()=>{try{session.state=I.initial(project);session.history=[];session.result=null;draw();}catch(e){result.textContent=e.message;}}),query,btn('查詢',()=>run({type:'search',query:query.value})),action,btn('執行互動動作',()=>{try{session.action=action.value;run(JSON.parse(action.value));}catch(e){result.textContent=e.message;}}),btn('撤回互動動作',()=>{if(session.history?.length){session.state=session.history.pop();session.result=null;draw();}}),result,state);container.append(sand);draw();
}
return {mount};
});
