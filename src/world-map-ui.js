/* Offline world workspace: graph, path and schedule previews, explicit author edits. */
(function(root,f){const api=f(typeof module==='object'?require('./world-map.js'):root.UGEWorldMap,typeof module==='object'?require('./rpg.js'):root.UGERPG);if(typeof module==='object')module.exports=api;else root.UGEWorldMapUI=api;})(globalThis,function(W,R){
'use strict';
const remembered=new WeakMap(),ns='http://www.w3.org/2000/svg';
const clone=x=>JSON.parse(JSON.stringify(x));
const safeId=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
let sequence=0;const freshId=prefix=>prefix+'_'+(globalThis.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+(++sequence).toString(36));
function mount(container,{project,onChange,state=null}={}){
 if(!container?.ownerDocument)throw Error('缺少世界地圖容器');
 const d=container.ownerDocument;
 const el=(tag,value)=>{const n=d.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 const svgEl=(tag,attrs={},text)=>{const n=d.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
 const button=(title,fn,disabled=false)=>{const n=el('button',title);n.type='button';n.disabled=disabled;n.addEventListener('click',fn);return n;};
 const labelled=(title,n)=>{const l=el('label',title);n.setAttribute('aria-label',title);l.append(n);return l;};
 const field=(title,type,value,attrs={})=>{const n=el('input');n.type=type;n.value=value??'';for(const [k,v] of Object.entries(attrs))n[k]=v;return {n,l:labelled(title,n)};};
 const select=(title,rows,value,blank='未設定')=>{
  const n=el('select');if(!rows.length){const o=el('option',blank);o.value='';n.append(o);}
  for(const [id,name] of rows){const o=el('option',name);o.value=id;n.append(o);}if(rows.some(x=>x[0]===value))n.value=value;return {n,l:labelled(title,n)};
 };
 const section=(title,open=true)=>{const n=el('details');n.open=open;n.append(el('summary',title));return n;};
 const status=(text='')=>{const n=el('p',text);n.setAttribute('role','status');return n;};
 const card=()=>{const n=el('div');n.className='subcard';return n;};
 const warn=(e)=>e?.message||String(e);
 container.replaceChildren(el('p','地點、單向路線、每日角色行程均沿用原 RPG 資料。圖形自動配置，不代表實際地理距離。所有路線試算及時鐘預覽均為唯讀。'));
 if(!project?.rpg){container.append(el('p','此專案尚未啟用 RPG。在 RPG 設定啟用後即可使用世界工作台。'));return {updateState:()=>{}};}
 const errors=R.validate(project).errors;if(errors.length){const n=el('pre',errors.join('\n'));n.setAttribute('role','status');container.append(el('p','請先修正 RPG 資料錯誤；地圖不會替作者修補或丟棄原資料。'),n);return {updateState:()=>{}};}
 const r=project.rpg,locRows=r.locations.map(x=>[x.id,x.name+' · '+x.id]),locName=id=>r.locations.find(x=>x.id===id)?.name||id;
 const charName=id=>(project.characters||[]).find(c=>c.id===id)?.name||id;
 const actorRows=r.actors.map(x=>[x.id,charName(x.character)+' · '+x.id]),actorName=id=>{const a=r.actors.find(x=>x.id===id);return a?charName(a.character):id;};
 const previous=remembered.get(container),memo=previous?.projectId===project.id?previous:{projectId:project.id};remembered.set(container,memo);
 let actual=null,plan=null;
 const editMessage=status(memo.editStatus||'');editMessage.dataset.worldEditStatus='true';
 function readSnapshot(value){
  actual=null;if(value==null)return '';
  const v=R.validateState(project,value);if(v.errors.length)return '提供的 RPG 快照不可用，未將其當作目前狀態。'+v.errors.join('；');
  actual=clone(value);return '';
 }
 let badSnapshot=readSnapshot(state),followActual=memo.time===undefined&&actual!==null;
 const from=select('規劃起點',locRows,memo.from||locRows[0]?.[0]),to=select('規劃終點',locRows,memo.to||locRows[1]?.[0]||locRows[0]?.[0]),traveler=select('快照旅行角色',actorRows,memo.actor||actorRows[0]?.[0]);
 const mode=select('路線規劃模式',[['structural','結構最短路線（不代表角色可出發）'],['actual','根據目前 RPG 快照精確試算']],memo.mode||'structural');
 const component=field('僅顯示起點所在連通區','checkbox','');component.n.checked=!!memo.component;
 const planner=section('世界路線規劃');
 const pathStatus=status('尚未規劃路線。');pathStatus.dataset.worldPathStatus='true';
 const pathSteps=el('ol');pathSteps.dataset.worldPathSteps='true';
 const actualStatus=status();actualStatus.dataset.worldSnapshot='true';
 const run=button('規劃最短路線',()=>runPlan());
 planner.append(mode.l,from.l,to.l,traveler.l,run,actualStatus,pathStatus,pathSteps);
 const graphBox=el('div');graphBox.style.cssText='overflow:auto;max-height:440px;border:1px solid currentColor;border-radius:6px;';
 const graphInfo=status();graphInfo.dataset.worldGraphStatus='true';
 const graphSection=section('世界有向圖與完整路線清單');
 graphSection.append(component.l,graphInfo,graphBox);
 const routeList=section('完整地點與路線文字清單',false);
 const locationList=el('ul');for(const loc of r.locations){const row=el('li',loc.name+' · '+loc.id);row.append(button('設為起點',()=>chooseNode(loc.id)));locationList.append(row);}routeList.append(el('h4','所有地點'),locationList,el('h4','所有單向路線'));
 const allRoutes=el('ul');for(const route of r.routes)allRoutes.append(el('li',locName(route.from)+' → '+locName(route.to)+' · '+route.minutes+' 分鐘（'+route.id+'）'));routeList.append(allRoutes);
 if(!r.routes.length)routeList.append(el('p','尚未建立單向路線。'));graphSection.append(routeList);
 const scheduleSection=section('每日行程與時鐘預覽');
 const time=field('預覽累積分鐘','number',memo.time??actual?.time??0,{min:0,max:R.MAX_CLOCK,step:1});
 const timeSlider=field('日內分鐘滑桿','range',0,{min:0,max:1439,step:1});
 const timeStatus=status();timeStatus.dataset.worldClock='true';
 const occupancy=el('div');occupancy.dataset.worldOccupancy='true';
 const useActual=button('使用目前 RPG 時間',()=>{if(actual){followActual=true;time.n.value=String(actual.time);renderSchedule();}},!actual);
 scheduleSection.append(time.l,timeSlider.l,useActual,timeStatus,occupancy);
 let occupancyNow=null;
 function selectPreview(){
  const modeActual=mode.n.value==='actual';from.n.disabled=modeActual;traveler.n.disabled=!modeActual||!actual;
  run.disabled=!locRows.length||!to.n.value||(modeActual?(!actual||!traveler.n.value):!from.n.value);
  actualStatus.textContent=badSnapshot||(actual?'目前快照（唯讀）：第 '+W.clock(actual.time).day+' 日 '+W.clock(actual.time).label:'未提供實際 RPG 快照，僅能做結構規劃及作者初始行程預覽。');
 }
 function chooseNode(key){if(mode.n.value==='actual'){to.n.value=key;}else{from.n.value=key;}clearPlan();renderGraph();}
 function clearPlan(){plan=null;pathSteps.replaceChildren();pathStatus.textContent='設定已變更，請重新規劃。';memo.from=from.n.value;memo.to=to.n.value;memo.actor=traveler.n.value;memo.mode=mode.n.value;selectPreview();}
 function runPlan(){
  pathSteps.replaceChildren();try{
   plan=mode.n.value==='actual'?W.planTravel(project,actual,traveler.n.value,to.n.value):W.shortestPath(project,from.n.value,to.n.value);
   if(!plan.ok){pathStatus.textContent='無可用預覽：'+plan.reason;renderGraph();return;}
   pathStatus.textContent=(mode.n.value==='actual'?'精確 RPG 快照試算（未執行）':'結構最短路線（尚未檢查可否出發）')+'：'+plan.totalMinutes+' 分鐘，'+plan.hops.length+' 段'+(plan.endTime===undefined?'':'，預計抵達第 '+W.clock(plan.endTime).day+' 日 '+W.clock(plan.endTime).label)+'。';
   for(const h of plan.hops)pathSteps.append(el('li',locName(h.from)+' → '+locName(h.to)+' · '+h.minutes+' 分鐘（'+h.route+'）'));
   if(!plan.hops.length)pathSteps.append(el('li','已在目的地，不須旅行動作。'));
   else if(plan.actions)pathSteps.append(el('li','以上每一段都是獨立 RPG travel 動作；本工作台未執行任何動作。'));
  }catch(e){plan=null;pathStatus.textContent='規劃失敗：'+warn(e);}renderGraph();
 }
 function renderSchedule(){
  let n=Number(time.n.value);if(time.n.value===''||!Number.isSafeInteger(n)||n<0||n>R.MAX_CLOCK){timeStatus.textContent='時鐘須為 0 至 '+R.MAX_CLOCK+' 的整數分鐘。';occupancy.replaceChildren();occupancyNow=null;renderGraph();return;}
  memo.time=n;timeSlider.n.value=String(n%1440);
  try{
   const result=W.scheduleAt(project,n,actual);occupancyNow=result;
   timeStatus.textContent=(result.mode==='actual'?'目前 RPG 時鐘（唯讀）':result.mode==='hypothetical_snapshot'?'假定時鐘（以快照基礎地點預覽，不實際前進）':'作者初始設定的假定時鐘')+' · 第 '+result.day+' 日 '+result.label+'（'+result.time+' 分鐘）';
   occupancy.replaceChildren();
   for(const a of result.actors){
    const item=card();item.append(el('h4',a.name+' · '+a.id),el('p','所在：'+locName(a.location)+'；基礎地點：'+locName(a.baseLocation)+(a.scheduled?'；依每日行程':'；非行程時段')));
    if(a.nextBoundary!==null){const next=W.clock(a.nextBoundary);item.append(el('p','下一行程邊界：第 '+next.day+' 日 '+next.label));}occupancy.append(item);
   }
   if(!result.actors.length)occupancy.append(el('p','尚無 RPG 角色。'));
  }catch(e){occupancyNow=null;timeStatus.textContent='行程預覽失敗：'+warn(e);occupancy.replaceChildren();}
  renderGraph();
 }
 function renderGraph(){
  graphBox.replaceChildren();const focus=mode.n.value==='actual'&&actual&&actual.actors[traveler.n.value]?actual.actors[traveler.n.value].location:from.n.value||null;
  const g=W.layout(project,{focus,componentOnly:component.n.checked});graphInfo.textContent='地點 '+g.totalNodes+' · 單向路線 '+g.totalEdges+' · 連通區 '+g.componentCount+(g.omittedNodes||g.omittedEdges?'；視覺圖省略 '+g.omittedNodes+' 個地點、'+g.omittedEdges+' 條路線，完整清單仍在下方。':'');
  if(!g.nodes.length){graphBox.append(el('p','先新增地點以建立地圖。'));return;}
  const svg=svgEl('svg',{viewBox:'0 0 '+g.width+' '+g.height,width:g.width,height:g.height,role:'group','aria-label':'世界地點有向路線圖'});graphBox.append(svg);
  const markerId='world-arrow-'+(++sequence),activeMarker=markerId+'-active';
  const defs=svgEl('defs');
  for(const [id,color] of [[markerId,'#93a4ad'],[activeMarker,'#ffd47d']]){const m=svgEl('marker',{id,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:8,markerHeight:8,orient:'auto'});m.append(svgEl('path',{d:'M0 0L10 5L0 10Z',fill:color}));defs.append(m);}svg.append(defs);
  const nodes=new Map(g.nodes.map(x=>[x.id,x])),highlight=new Set(plan?.ok?plan.hops.map(x=>x.route):[]);
  for(const q of g.edges){const a=nodes.get(q.from),b=nodes.get(q.to),sx=a.x+g.nodeWidth/2,sy=a.y+g.nodeHeight/2,tx=b.x+g.nodeWidth/2,ty=b.y+g.nodeHeight/2,dx=tx-sx,dy=ty-sy;
   const sourceScale=1/Math.max(Math.abs(dx)/(g.nodeWidth/2),Math.abs(dy)/(g.nodeHeight/2)),targetScale=sourceScale;
   const x1=sx+dx*sourceScale,y1=sy+dy*sourceScale,x2=tx-dx*targetScale,y2=ty-dy*targetScale,len=Math.hypot(dx,dy),bend=g.edges.some(other=>other.from===q.to&&other.to===q.from)?16:0,cx=(x1+x2)/2-dy/len*bend,cy=(y1+y2)/2+dx/len*bend,isActive=highlight.has(q.id);
   const line=svgEl('path',{d:'M'+x1+' '+y1+' Q'+cx+' '+cy+' '+x2+' '+y2,stroke:isActive?'#ffd47d':'#93a4ad','stroke-width':isActive?3:1.5,fill:'none','marker-end':'url(#'+(isActive?activeMarker:markerId)+')','data-world-route':q.id});
   line.append(svgEl('title',{},locName(q.from)+' → '+locName(q.to)+'，'+q.minutes+' 分鐘'));svg.append(line);
   svg.append(svgEl('text',{x:cx,y:cy-5,'text-anchor':'middle','font-size':11,fill:isActive?'#ffd47d':'#d3dce1'},String(q.minutes)+'m'));
  }
  const occupied=new Map((occupancyNow?.locations||[]).map(x=>[x.id,x.actors.length]));
  for(const n of g.nodes){const selected=n.id===focus,dest=n.id===to.n.value,gp=svgEl('g',{transform:'translate('+n.x+' '+n.y+')',tabindex:0,role:'button','aria-label':'選取世界地點 '+n.name+'（'+n.id+'）','aria-pressed':String(selected||dest),'data-world-location':n.id});
   gp.style.cursor='pointer';gp.append(svgEl('rect',{width:g.nodeWidth,height:g.nodeHeight,rx:8,fill:selected?'#315a60':dest?'#5b4e31':'#29343d',stroke:selected||dest?'#ffd47d':'#93a4ad','stroke-width':selected||dest?2.5:1.2}));
   const title=Array.from(n.name),short=title.length>15?title.slice(0,14).join('')+'…':n.name;
   gp.append(svgEl('text',{x:10,y:24,'font-size':14,fill:'#fff'},short),svgEl('text',{x:10,y:43,'font-size':11,fill:'#d3dce1'},'連通區 '+(n.component+1)+' · '+(occupied.get(n.id)||0)+' 人'+(selected?' · 起點':'')+(dest?' · 終點':'')),svgEl('title',{},n.name+' / '+n.id));
   gp.addEventListener('click',()=>chooseNode(n.id));gp.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseNode(n.id);graphBox.querySelector('[data-world-location="'+n.id+'"]')?.focus();}});svg.append(gp);
  }
 }
 mode.n.addEventListener('change',()=>{clearPlan();renderGraph();});for(const n of [from.n,to.n,traveler.n])n.addEventListener('change',()=>{clearPlan();renderGraph();});
 component.n.addEventListener('change',()=>{memo.component=component.n.checked;renderGraph();});
 time.n.addEventListener('change',()=>{followActual=false;renderSchedule();});timeSlider.n.addEventListener('input',()=>{followActual=false;const old=Number(time.n.value),day=Number.isSafeInteger(old)&&old>=0&&old<=R.MAX_CLOCK?Math.floor(old/1440):0;time.n.value=String(Math.min(R.MAX_CLOCK,day*1440+Number(timeSlider.n.value)));renderSchedule();});
 container.append(planner,graphSection,scheduleSection);
 selectPreview();renderSchedule();
 const controller={updateState(next){badSnapshot=readSnapshot(next);useActual.disabled=!actual;if(followActual&&actual)time.n.value=String(actual.time);if(mode.n.value==='actual')clearPlan();selectPreview();renderSchedule();}};
 if(typeof onChange!=='function'){container.append(el('p','此工作台為唯讀預覽，不顯示作者修改控制。'));return controller;}

 function submit(operation){
  try{
   const result=W.edit(project,operation);if(!result.changed){editMessage.textContent='內容未改變。';return;}
   if(typeof onChange!=='function')throw Error('此工作台目前為唯讀');
   const old=project.rpg;project.rpg=result.project.rpg;memo.editStatus='已採用作者編輯。請重新試玩／檢查路線。';
   try{onChange();}catch(e){project.rpg=old;memo.editStatus='';throw e;}
   if(container.isConnected&&editMessage.isConnected)editMessage.textContent=memo.editStatus;
  }catch(e){editMessage.textContent='未修改：'+warn(e);}
 }
 const editSection=section('作者世界資料編輯（按鈕才提交）',false);editSection.append(el('p','地點 ID、路線 ID 不因名稱改動而重建。刪除地點不連動刪除引用；改動路線與時段後請重新驗證劇情。'),editMessage);
 const locationsEditor=section('地點編輯');
 const newLocId=field('新地點 ID（空白自動）','text',''),newLocName=field('新地點名稱','text','');
 locationsEditor.append(newLocId.l,newLocName.l,button('新增世界地點',()=>submit({type:'location_add',id:newLocId.n.value.trim()||freshId('location'),name:newLocName.n.value})));
 const existingLoc=select('要編輯的世界地點',locRows,memo.editLocation||locRows[0]?.[0]),renameLoc=field('地點新名稱','text',r.locations.find(q=>q.id===existingLoc.n.value)?.name||'');
 memo.editLocation=existingLoc.n.value;
 existingLoc.n.addEventListener('change',()=>{const prior=r.locations.find(q=>q.id===memo.editLocation);if(prior&&renameLoc.n.value!==prior.name&&!globalThis.confirm('切換地點會放棄尚未儲存的名稱，確定？')){existingLoc.n.value=prior.id;return;}memo.editLocation=existingLoc.n.value;renameLoc.n.value=r.locations.find(q=>q.id===existingLoc.n.value)?.name||'';});
 locationsEditor.append(existingLoc.l,renameLoc.l,button('儲存地點名稱',()=>submit({type:'location_rename',id:existingLoc.n.value,name:renameLoc.n.value}),!locRows.length),button('移除世界地點',()=>{if(globalThis.confirm('移除此地點？若仍有路線、角色、行程或劇情引用將拒絕。'))submit({type:'location_remove',id:existingLoc.n.value});},!locRows.length));
 const routesEditor=section('單向路線編輯');
 const routeRows=r.routes.map(q=>[q.id,locName(q.from)+' → '+locName(q.to)+' · '+q.minutes+' 分鐘']),routeSelect=select('要編輯的路線',[['','新增單向路線'],...routeRows],memo.editRoute||'');
 const rf=select('路線起點',locRows),rt=select('路線終點',locRows,locRows[1]?.[0]),rm=field('路線耗時分鐘','number',30,{min:1,max:1440,step:1});
 const removeRoute=button('移除選定路線',()=>{if(globalThis.confirm('移除單向路線？既有劇情的旅行可能失效，請重新檢核。'))submit({type:'route_remove',id:routeSelect.n.value});},!routeSelect.n.value);
 const setRouteFields=()=>{const q=r.routes.find(x=>x.id===routeSelect.n.value);if(q){rf.n.value=q.from;rt.n.value=q.to;rm.n.value=String(q.minutes);}else{rf.n.value=locRows[0]?.[0]||'';rt.n.value=locRows[1]?.[0]||'';rm.n.value='30';}removeRoute.disabled=!q;memo.editRoute=routeSelect.n.value;};
 routeSelect.n.addEventListener('change',()=>{const prior=r.routes.find(q=>q.id===memo.editRoute),unchanged=prior?rf.n.value===prior.from&&rt.n.value===prior.to&&Number(rm.n.value)===prior.minutes:rf.n.value===(locRows[0]?.[0]||'')&&rt.n.value===(locRows[1]?.[0]||'')&&rm.n.value==='30';if(!unchanged&&!globalThis.confirm('切換路線會放棄尚未儲存的路線草稿，確定？')){routeSelect.n.value=memo.editRoute||'';return;}setRouteFields();});setRouteFields();
 routesEditor.append(routeSelect.l,rf.l,rt.l,rm.l,button('儲存單向路線',()=>submit({type:routeSelect.n.value?'route_update':'route_add',id:routeSelect.n.value||freshId('route'),from:rf.n.value,to:rt.n.value,minutes:Number(rm.n.value)}),locRows.length<2),removeRoute);
 const actorsEditor=section('角色所在地與每日行程');
 const actorEditor=select('要編輯行程的角色',actorRows,memo.editActor||actorRows[0]?.[0]),baseLocation=select('角色初始地點',locRows);
 const draftBox=el('div');draftBox.dataset.worldScheduleDraft='true';let draft=[],draftDirty=false;
 const actorDef=()=>r.actors.find(x=>x.id===actorEditor.n.value),baseDirty=()=>r.actors.find(x=>x.id===memo.editActor)?.location!==baseLocation.n.value;
 const syncDraft=()=>{const a=actorDef();baseLocation.n.value=a?.location||'';draft=clone(a?.schedule||[]);draftDirty=false;renderDraft();};
 function renderDraft(){
  let addDraft;const canAdd=()=>{const x=draft.length?draft[draft.length-1]?.end:0;return !!actorDef()&&locRows.length>0&&draft.length<96&&Number.isSafeInteger(x)&&x>=0&&x<1440;};draftBox.replaceChildren(el('p','時段為日內分鐘 0–1440；順序、區間重疊與地點由 RPG 規則驗證。修改僅是草稿，須按儲存。'));
  for(const [i,q] of draft.entries()){
   const row=card(),start=field('時段 '+(i+1)+' 起始分鐘','number',q.start,{min:0,max:1439,step:1}),end=field('時段 '+(i+1)+' 結束分鐘','number',q.end,{min:1,max:1440,step:1}),loc=select('時段 '+(i+1)+' 地點',locRows,q.location);
   for(const [n,key] of [[start.n,'start'],[end.n,'end'],[loc.n,'location']])n.addEventListener('change',()=>{q[key]=key==='location'?n.value:n.value===''?null:Number(n.value);draftDirty=true;if(addDraft)addDraft.disabled=!canAdd();});
   row.append(start.l,end.l,loc.l,button('移除草稿時段 '+(i+1),()=>{draft.splice(i,1);draftDirty=true;renderDraft();}));draftBox.append(row);
  }
  addDraft=button('新增草稿時段',()=>{const a=actorDef(),start=draft.length?draft[draft.length-1].end:0;if(!canAdd())return;draft.push({start,end:Math.min(start+60,1440),location:baseLocation.n.value||a.location});draftDirty=true;renderDraft();},!canAdd());draftBox.append(addDraft);
 }
 actorEditor.n.addEventListener('change',()=>{if((draftDirty||baseDirty())&&!globalThis.confirm('切換角色將放棄尚未儲存的地點／時段草稿。確定？')){actorEditor.n.value=memo.editActor||actorRows[0]?.[0]||'';return;}memo.editActor=actorEditor.n.value;syncDraft();});
 memo.editActor=actorEditor.n.value;syncDraft();
 actorsEditor.append(actorEditor.l,baseLocation.l,button('儲存角色初始地點',()=>{if(draftDirty&&!globalThis.confirm('儲存初始地點後將捨棄尚未儲存的時段草稿。確定？'))return;submit({type:'actor_location',actor:actorEditor.n.value,location:baseLocation.n.value});},!actorRows.length),draftBox,button('儲存每日行程',()=>{if(baseDirty()&&!globalThis.confirm('儲存行程後會放棄尚未儲存的初始地點。確定？'))return;submit({type:'schedule_replace',actor:actorEditor.n.value,schedule:clone(draft)});},!actorRows.length),button('重置行程草稿',()=>{if((!draftDirty&&!baseDirty())||globalThis.confirm('捨棄尚未儲存的地點／行程草稿？'))syncDraft();},!actorRows.length));
 editSection.append(locationsEditor,routesEditor,actorsEditor);container.append(editSection);
 return controller;
}
return {mount};
});
