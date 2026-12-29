(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEGraph=api;})(globalThis,function(){
'use strict';
const idPattern=/^[a-z][a-z0-9_]{0,63}$/,reserved=new Set(['constructor','prototype','__proto__']),validId=x=>typeof x==='string'&&idPattern.test(x)&&!reserved.has(x),copy=x=>JSON.parse(JSON.stringify(x));
const compare=(a,b)=>a<b?-1:a>b?1:0;
function graph(project){
 if(!project||!Array.isArray(project.scenes)||project.scenes.length>1000)throw Error('場次圖需要有效且最多 1000 個場次');
 const nodes=new Map(),edges=[],errors=[];
 for(const s of project.scenes){if(!s||!validId(s.id)||nodes.has(s.id)){errors.push('場次 ID 無效或重複');continue;}nodes.set(s.id,{id:s.id,title:typeof s.title==='string'?s.title:s.id,ending:false});}
 const put=(from,to,kind,id,label)=>{const valid=typeof to==='string'&&nodes.has(to);edges.push({from,to:typeof to==='string'?to:null,kind,id,label,valid});if(!valid)errors.push('缺失的場次連結：'+from+' → '+String(to));};
 const choiceIds=new Set();
 for(const s of project.scenes){if(!s||!nodes.has(s.id))continue;const choices=Array.isArray(s.choices)?s.choices:[];if(!Array.isArray(s.choices))errors.push('選項清單無效：'+s.id);
  if(s.next!==null&&s.next!==undefined)put(s.id,s.next,'next',s.id+'#next','自動接續');
  if(s.next!=null&&choices.length)errors.push('自動接續與選項並存：'+s.id);
  for(const c of choices){if(!c||!validId(c.id)||choiceIds.has(c.id)){errors.push('選項 ID 無效或重複：'+s.id);continue;}choiceIds.add(c.id);put(s.id,c.target,'choice',c.id,typeof c.label==='string'?c.label:c.id);}
  nodes.get(s.id).ending=s.next==null&&!choices.length;
 }
 if(!nodes.has(project.entry))errors.push('入口場次不存在');
 return {nodes,edges,errors};
}
function analyze(project){
 const {nodes,edges,errors}=graph(project),ids=[...nodes.keys()].sort(compare),adj=new Map(ids.map(id=>[id,new Set()])),rev=new Map(ids.map(id=>[id,new Set()]));
 for(const e of edges)if(e.valid){adj.get(e.from).add(e.to);rev.get(e.to).add(e.from);}
 // Kosaraju, iterative so a chain of 1000 scenes cannot overflow an implementation's call stack.
 const seen=new Set(),finish=[];
 for(const id of ids){if(seen.has(id))continue;seen.add(id);const stack=[[id,[...adj.get(id)].sort(compare),0]];while(stack.length){const frame=stack[stack.length-1];if(frame[2]>=frame[1].length){finish.push(frame[0]);stack.pop();continue;}const child=frame[1][frame[2]++];if(!seen.has(child)){seen.add(child);stack.push([child,[...adj.get(child)].sort(compare),0]);}}}
 const raw=[];seen.clear();for(const id of finish.reverse()){if(seen.has(id))continue;const component=[],stack=[id];seen.add(id);while(stack.length){const x=stack.pop();component.push(x);for(const child of rev.get(x))if(!seen.has(child)){seen.add(child);stack.push(child);}}raw.push(component.sort(compare));}
 raw.sort((a,b)=>compare(a[0],b[0]));
 const belongs=new Map();raw.forEach((part,i)=>part.forEach(id=>belongs.set(id,i)));
 const dag=raw.map(()=>new Set()),from=raw.map(()=>new Set());for(const e of edges)if(e.valid){const a=belongs.get(e.from),b=belongs.get(e.to);if(a!==b){dag[a].add(b);from[b].add(a);}}
 const entry=belongs.get(project.entry),distance=new Map();
 if(entry!==undefined){const q=[entry];distance.set(entry,0);for(let i=0;i<q.length;i++)for(const b of [...dag[q[i]]].sort((x,y)=>x-y))if(!distance.has(b)){distance.set(b,distance.get(q[i])+1);q.push(b);}}
 const columns=Array.from({length:raw.length},(_,i)=>distance.get(i)??0),disconnected=distance.size?Math.max(...distance.values())+1:0;
 for(let i=0;i<columns.length;i++)if(!distance.has(i))columns[i]=disconnected;
 const rows=new Map(),layout=[],components=raw.map((members,i)=>({id:i,members,cyclic:members.length>1||adj.get(members[0]).has(members[0]),reachable:distance.has(i),column:columns[i],hasExit:dag[i].size>0}));
 for(const c of [...components].sort((a,b)=>a.column-b.column||compare(a.members[0],b.members[0]))){for(const id of c.members){const row=rows.get(c.column)||0;rows.set(c.column,row+1);const n=nodes.get(id);layout.push({...n,component:c.id,reachable:c.reachable,cyclic:c.cyclic,column:c.column,row,x:24+c.column*244,y:24+row*104});}}
 const cyclicComponents=components.filter(c=>c.cyclic).map(c=>c.members);
 const endingIds=new Set(layout.filter(n=>n.ending).map(n=>n.id)),canEnd=new Set(endingIds),q=[...endingIds];
 for(let i=0;i<q.length;i++)for(const a of rev.get(q[i]))if(!canEnd.has(a)){canEnd.add(a);q.push(a);}
 const enriched=edges.map(e=>({...e,cycle:e.valid&&belongs.get(e.from)===belongs.get(e.to)&&components[belongs.get(e.from)].cyclic}));
 return {nodes:layout,edges:enriched,components,loops:cyclicComponents,unreachable:ids.filter(id=>!distance.has(belongs.get(id))),noStructuralEnding:ids.filter(id=>!canEnd.has(id)),endings:[...endingIds].sort(compare),errors,width:Math.max(264,...layout.map(n=>n.x+214)),height:Math.max(108,...layout.map(n=>n.y+80)),kind:'structural_graph'};
}
function ensure(p){const result=graph(p);if(result.errors.length)throw Error(result.errors.join('；'));return result;}
const unknownScan=(project,ids)=>{
 // A scene change may invalidate a future extension. Refuse rather than guessing
 // a schema for opaque project-level metadata or a scene's extension properties.
 const core=new Set(['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events']);
 const knownScene=new Set(['id','title','pages','choices','next']);
 const knownPage=new Set(['id','speaker','text','effects','cues']);
 const knownChoice=new Set(['id','label','target','when','effects']);
 const match=(value,where)=>{
  const stack=[[value,where]];while(stack.length){const [v,loc]=stack.pop();
   if(typeof v==='string'&&ids.has(v))throw Error('擴充資料可能引用場次或其頁面／選項：'+loc+'，請先處理引用');
   if(v&&typeof v==='object')for(const key of Object.keys(v)){if(ids.has(key))throw Error('擴充資料可能以場次 ID 為索引：'+loc);stack.push([v[key],loc+'/'+key]);}
  }
 };
 for(const k of Object.keys(project))if(!core.has(k))match(project[k],k);
 for(const s of project.scenes){
  for(const k of Object.keys(s))if(!knownScene.has(k))match(s[k],s.id+'/'+k);
  for(const pg of s.pages||[]){if(!pg)continue;for(const k of Object.keys(pg))if(!knownPage.has(k))match(pg[k],pg.id+'/'+k);match(pg.cues,pg.id+'/cues');}
  for(const c of s.choices||[]){if(!c)continue;for(const k of Object.keys(c))if(!knownChoice.has(k))match(c[k],c.id+'/'+k);}
 }
};
function eventRefs(p,allIds){if(p.events===undefined)return [];if(!Array.isArray(p.events))throw Error('事件清單無效');return p.events.filter(e=>e&&e.trigger&&allIds.has(e.trigger.target));}
function getScene(p,id){const s=p.scenes.find(s=>s.id===id);if(!s)throw Error('場次不存在：'+id);return s;}
function renameTitle(p,sceneId,title){ensure(p);if(typeof title!=='string'||!title.trim()||title.length>1000)throw Error('場次名稱無效');const out=copy(p);getScene(out,sceneId).title=title;return out;}
function renameScene(p,sceneId,newId){
 ensure(p);getScene(p,sceneId);if(sceneId===newId)return copy(p);if(!validId(newId)||p.scenes.some(s=>s.id===newId))throw Error('場次 ID 無效或已存在');
 unknownScan(p,new Set([sceneId]));
 const out=copy(p);getScene(out,sceneId).id=newId;if(out.entry===sceneId)out.entry=newId;
 for(const s of out.scenes){if(s.next===sceneId)s.next=newId;for(const c of s.choices)if(c.target===sceneId)c.target=newId;}
 for(const e of eventRefs(out,new Set([sceneId]))){if(e.trigger.kind==='scene_enter')e.trigger.target=newId;}
 ensure(out);return out;
}
function inbound(p,sceneId){const g=ensure(p);const scene=getScene(p,sceneId),owned=new Set([sceneId,...(scene.pages||[]).map(x=>x.id),...(scene.choices||[]).map(x=>x.id)]);
 return {entry:p.entry===sceneId,edges:g.edges.filter(e=>e.from!==sceneId&&e.to===sceneId),events:eventRefs(p,owned).map(e=>({id:e.id,kind:e.trigger.kind,target:e.trigger.target}))};}
function deleteScene(p,sceneId,{redirectTo}={}){
 const refs=inbound(p,sceneId),scene=getScene(p,sceneId);if(p.scenes.length===1)throw Error('不可刪除最後一個場次');
 if(redirectTo!==undefined&&(!validId(redirectTo)||redirectTo===sceneId||!p.scenes.some(s=>s.id===redirectTo)))throw Error('重新導向的場次不存在');
 if(refs.events.length)throw Error('刪除前須先處理事件觸發引用：'+refs.events.map(e=>e.id).join('、'));
 if((refs.entry||refs.edges.length)&&redirectTo===undefined)throw Error('仍有入口或分支引用；請明確指定重新導向場次');
 unknownScan(p,new Set([sceneId,...(scene.pages||[]).map(x=>x.id),...(scene.choices||[]).map(x=>x.id)]));
 const out=copy(p);out.scenes=out.scenes.filter(s=>s.id!==sceneId);if(out.entry===sceneId)out.entry=redirectTo;
 for(const s of out.scenes){if(s.next===sceneId)s.next=redirectTo;for(const c of s.choices)if(c.target===sceneId)c.target=redirectTo;}ensure(out);return out;
}
return {analyze,inbound,renameTitle,renameScene,deleteScene};
});
