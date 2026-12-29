/* Optional author panel. Every mutation emits a new project copy; the host
   owns history/selection and decides whether to install it. */
(function(root,f){const api=f(typeof module==='object'?require('./character-components.js'):root.UGECharacterComponents,typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGECharacterComponentsUI=api;})(globalThis,function(X,D){
'use strict';
function mount(host,{project,page,onChange}={}){
 if(!host||!project||typeof onChange!=='function')throw Error('角色組件工作台參數無效');
 const doc=host.ownerDocument||document,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const pageId=typeof page==='string'?page:page?.id??null,clone=x=>JSON.parse(JSON.stringify(x));
 let current=project,selectedCharacter='',selectedSlot='',selectedLook='',destroyed=false;
 const panel=el('section');panel.className='card';panel.dataset.characterComponents='panel';
 host.append(panel);
 function input(label,key,type='text',value='',min,max,step){
  const wrap=el('label',label),node=el('input');node.type=type;node.value=String(value);node.dataset.componentField=key;node.setAttribute('aria-label',label);
  if(min!==undefined)node.min=String(min);if(max!==undefined)node.max=String(max);if(step!==undefined)node.step=String(step);
  wrap.append(node);return {wrap,node};
 }
 function select(label,key,values,value=''){
  const wrap=el('label',label),node=el('select');node.dataset.componentField=key;node.setAttribute('aria-label',label);
  for(const [id,name] of values){const o=el('option',name);o.value=id;node.append(o);}
  if(values.some(([id])=>id===value))node.value=value;
  wrap.append(node);return {wrap,node};
 }
 const button=(text,key,fn)=>{const b=el('button',text);b.type='button';b.dataset.componentAction=key;b.addEventListener('click',fn);return b;};
 function target(){for(const s of current.scenes||[]){const pg=s.pages?.find(x=>x.id===pageId);if(pg)return {scene:s.id,page:pg.id};}return null;}
 function registry(p=current){return p.characterComponents??X.empty();}
 function draft(){const next=clone(current);next.characterComponents=clone(registry());return next;}
 function selected(p=current){return registry(p).profiles.find(x=>x.character===selectedCharacter);}
 function commit(next,message){
  const v=X.validate(next);if(v.errors.length)throw Error(v.errors.join('；'));
  // The parent adopts this copy; no existing project or page is mutated.
  onChange(next);
  current=next;
  if(!destroyed)render(message);
 }
 function run(fn,status){try{fn();}catch(e){status.textContent=e?.message||String(e);}}
 const nextBatch=()=> 'cc_'+(globalThis.crypto?.randomUUID?.().replaceAll('-','')||Date.now().toString(36)+Math.random().toString(36).slice(2));
 function render(message=''){
  if(destroyed)return;
  panel.replaceChildren();const status=el('pre',message);status.setAttribute('role','status');status.dataset.componentStatus='true';
  panel.append(el('h3','角色立繪組件／造型清冊'),el('p','作者專用：每個組件必須自己指定 slot、圖層、素材、位置與比例。造型只在明確插入頁演出時產生普通 cue；不自行改圖或推測姿勢。'));
  const registryCheck=X.validate(current);
  if(registryCheck.errors.length){
   // Keep malformed imported author data visible for an explicit repair;
   // never normalize or discard fields on behalf of the user.
   const repair=el('textarea');repair.value=JSON.stringify(current.characterComponents,null,2);repair.dataset.componentField='registry-json';repair.setAttribute('aria-label','角色組件清冊 JSON');
   panel.append(el('p','清冊目前無效，請明確修正 JSON 後再使用結構化工具。'),repair,button('核對並套用清冊 JSON','apply-json',()=>run(()=>{
    const next=clone(current);next.characterComponents=JSON.parse(repair.value);commit(next,'已修正清冊；未自動生成演出。');
   },status)),status);status.textContent=registryCheck.errors.join('\n');return;
  }
  const chars=(current.characters||[]).map(c=>[c.id,c.name+' ('+c.id+')']);
  if(!chars.some(([id])=>id===selectedCharacter))selectedCharacter=chars[0]?.[0]??'';
  const charField=select('角色','character',chars,selectedCharacter);
  charField.node.addEventListener('change',()=>{selectedCharacter=charField.node.value;selectedSlot='';selectedLook='';render();});
  panel.append(charField.wrap);
  if(!chars.length)panel.append(el('p','請先建立角色。'));
  const profile=selected();
  if(selectedCharacter&&!profile){
   panel.append(button('建立角色組件清冊','add-profile',()=>run(()=>{
    const next=draft();next.characterComponents.profiles.push({character:selectedCharacter,components:[],looks:[]});commit(next,'已建立空白角色組件清冊。');
   },status)));
  }
  if(profile){
   panel.append(el('h4','1. 明確圖層與組件 slot'));
   const slot=input('新組件 slot ID','slot'),kind=select('組件用途','kind',X.KINDS.map(x=>[x,x])),role=select('現有演出角色','role',X.ROLES.map(x=>[x,x])),layer=input('圖層次序（0–99）','layer','number','',0,99,1);
   panel.append(slot.wrap,kind.wrap,role.wrap,layer.wrap,button('新增組件','add-component',()=>run(()=>{
    if(layer.node.value==='')throw Error('請明確填寫圖層次序');
    const next=draft(),p=selected(next);p.components.push({slot:slot.node.value,kind:kind.node.value,role:role.node.value,layer:Number(layer.node.value),variants:[]});
    // Existing looks must explicitly account for every slot. No silent
    // removal/default choice may be injected on behalf of the director.
    if(p.looks.length)throw Error('已有造型時請在下方 JSON 同次明確更新每個造型的新增 slot 選擇，不能自動指定');
    selectedSlot=slot.node.value;commit(next,'已新增明確圖層組件。');
   },status)));
   const listing=el('ul');
   for(const c of [...profile.components].sort((a,b)=>a.layer-b.layer))listing.append(el('li',c.slot+' · '+c.kind+' / '+c.role+' · L'+c.layer+' · '+c.variants.length+' 種變體'));
   panel.append(listing);
   if(profile.components.length){
    panel.append(el('h4','2. 新增核准圖片與作者幾何'));
    if(!profile.components.some(c=>c.slot===selectedSlot))selectedSlot=profile.components[0].slot;
    const comp=select('選擇組件 slot','variant-slot',profile.components.map(c=>[c.slot,c.slot+' (L'+c.layer+')']),selectedSlot);
    comp.node.addEventListener('change',()=>{selectedSlot=comp.node.value;render();});
    const variantId=input('變體 ID','variant-id'),variantName=input('變體名稱','variant-name');
    const approved=(current.assets||[]).filter(a=>a.kind==='image'&&a.status==='approved'&&D.safeMediaPath(a.path,'image'));
    const asset=select('已核准圖片素材','asset',[['','請明確選擇'],...approved.map(a=>[a.id,a.name+' · '+a.path])]);
    // Blank geometry fields require author entry rather than inferred alignment.
    const x=input('X（0–1）','x','number','',0,1,.01),y=input('Y（0–1）','y','number','',0,1,.01),
     scale=input('縮放（0.1–4）','scale','number','',.1,4,.01),opacity=input('不透明度（0–1）','opacity','number','',0,1,.01);
    panel.append(comp.wrap,variantId.wrap,variantName.wrap,asset.wrap,x.wrap,y.wrap,scale.wrap,opacity.wrap,
     button('新增變體','add-variant',()=>run(()=>{
      if([x,y,scale,opacity].some(f=>f.node.value===''))throw Error('必須明確指定全部幾何數值');
      const next=draft(),component=selected(next).components.find(c=>c.slot===selectedSlot);
      component.variants.push({id:variantId.node.value,name:variantName.node.value,asset:asset.node.value,x:Number(x.node.value),y:Number(y.node.value),scale:Number(scale.node.value),opacity:Number(opacity.node.value)});
      commit(next,'已登記核准圖片變體；尚未插入演出。');
     },status)));
    const live=profile.components.find(c=>c.slot===selectedSlot),variants=el('ul');
    for(const v of live.variants){const a=current.assets.find(a=>a.id===v.asset);variants.append(el('li',v.name+' ('+v.id+') · '+(a?.path??v.asset)+' · '+[v.x,v.y,v.scale,v.opacity].join(' / ')));}
    panel.append(variants);
    panel.append(el('h4','3. 選定完整造型（每層明確選取或移除）'));
    const lookId=input('造型 ID','look-id'),lookName=input('造型名稱','look-name'),partInputs=[];
    panel.append(lookId.wrap,lookName.wrap);
    for(const c of [...profile.components].sort((a,b)=>a.layer-b.layer)){
     const field=select('造型 '+c.slot,'look-part-'+c.slot,[['','請明確選擇'],['__remove__','移除此 slot'],...c.variants.map(v=>[v.id,v.name+' ('+v.id+')'])]);
     partInputs.push([c.slot,field.node]);panel.append(field.wrap);
    }
    panel.append(button('新增完整造型','add-look',()=>run(()=>{
     if(partInputs.some(([,n])=>!n.value))throw Error('每個 slot 都必須明確選擇變體或移除');
     const next=draft();selected(next).looks.push({id:lookId.node.value,name:lookName.node.value,parts:partInputs.map(([slot,n])=>({slot,variant:n.value==='__remove__'?null:n.value}))});
     selectedLook=lookId.node.value;commit(next,'已建立完整造型；尚未插入演出。');
    },status)));
   }
   if(profile.looks.length){
    panel.append(el('h4','4. 明確插入目前頁面的普通演出 cue'));
    if(!profile.looks.some(l=>l.id===selectedLook))selectedLook=profile.looks[0].id;
    const look=select('要插入的造型','render-look',profile.looks.map(l=>[l.id,l.name+' ('+l.id+')']),selectedLook);
    look.node.addEventListener('change',()=>{selectedLook=look.node.value;});
    const at=input('插入時間（毫秒）','at','number',0,0,D.maxMs,1),duration=input('設定組件漸變時長（毫秒）','duration','number',0,0,D.maxMs,1),batch=input('本次 cue 批次 ID','batch','text',nextBatch());
    const preview=el('pre');preview.dataset.componentPreview='true';
    const place=target();
    const request=()=>{if(at.node.value===''||duration.node.value==='')throw Error('時間與時長不可留白');return {character:selectedCharacter,look:look.node.value,at:Number(at.node.value),durationMs:Number(duration.node.value),batchId:batch.node.value};};
    panel.append(look.wrap,at.wrap,duration.wrap,batch.wrap,el('p',place?'目標頁：'+place.page+'；移除是明確即時 cue，既有 slot 的設定可依演出規則漸變。':'目前沒有目標演出頁。'),button('檢視普通 cue','preview',()=>run(()=>{
     preview.textContent=JSON.stringify(X.compileLook(current,request()),null,2);
    },status)));
    const insert=button('插入目前頁演出','insert',()=>run(()=>{
     const selectedPage=target();if(!selectedPage)throw Error('請先選定目標演出頁');
     const result=X.insertLook(current,{...selectedPage,...request()});
     commit(result.project,'已插入 '+result.cues.length+' 個普通演出 cue；沒有修改圖片或既有 cue。');
    },status));insert.disabled=!place;panel.append(insert,preview);
   }
  }
  panel.append(el('h4','進階：完整清冊 JSON（可明確編修或移除項目）'));
  const field=el('textarea');field.value=JSON.stringify(registry(),null,2);field.dataset.componentField='registry-json';field.setAttribute('aria-label','角色組件清冊 JSON');
  panel.append(field,button('核對並套用清冊 JSON','apply-json',()=>run(()=>{
   const next=clone(current);next.characterComponents=JSON.parse(field.value);commit(next,'已套用通過檢查的清冊；未自動生成演出。');
  },status)),el('p','匯出引擎前，須明確選擇作者清冊的執行副本；只有已插入普通 cue 才會進遊戲。未插入的造型不是遊戲演出。'));
  const v=X.validate(current);if(v.errors.length&&!message)status.textContent=v.errors.join('\n');
  panel.append(status);
 }
 render();
 return {element:panel,destroy(){if(destroyed)return;destroyed=true;panel.remove();},project:()=>current};
}
return {mount};
});
