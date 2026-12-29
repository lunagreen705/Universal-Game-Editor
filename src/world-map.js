/* Read-only world analysis and checked, non-mutating author edits over RPG data. */
(function(root,f){const api=f(typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGEWorldMap=api;})(globalThis,function(R,C){
'use strict';
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const clone=x=>JSON.parse(JSON.stringify(x)),integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const MAX_VISUAL=64,MAX_PLAN_STEPS=128,NODE_WIDTH=184,NODE_HEIGHT=68;
function required(p){
 const v=R.validate(p);if(v.errors.length)throw Error(v.errors.join('; '));if(!p?.rpg)throw Error('RPG world is not enabled');
 return p.rpg;
}
function checkedState(p,s){const v=R.validateState(p,s);if(v.errors.length)throw Error(v.errors.join('; '));return s;}
function model(p){
 const r=required(p),locations=new Map(r.locations.map(x=>[x.id,x])),routes=new Map(r.routes.map(x=>[x.id,x])),out=new Map(r.locations.map(x=>[x.id,[]])),undirected=new Map(r.locations.map(x=>[x.id,new Set()]));
 for(const q of r.routes){out.get(q.from).push(q);undirected.get(q.from).add(q.to);undirected.get(q.to).add(q.from);}
 return {r,locations,routes,out,undirected};
}
const noPath=(from,to,reason)=>({ok:false,from,to,totalMinutes:null,hops:[],reason});
const compare=(a,b)=>a.minutes!==b.minutes?a.minutes-b.minutes:a.hops.length!==b.hops.length?a.hops.length-b.hops.length:lex(a.hops.map(x=>x.id),b.hops.map(x=>x.id));
function lex(a,b){for(let i=0;i<Math.min(a.length,b.length);i++){if(a[i]!==b[i])return a[i]<b[i]?-1:1;}return a.length-b.length;}
function solve(m,from,to){
 if(!m.locations.has(from)||!m.locations.has(to))throw Error('unknown start or destination location');
 if(from===to)return {ok:true,from,to,totalMinutes:0,hops:[],reason:null};
 const best=new Map([[from,{minutes:0,hops:[]}]]),settled=new Set();
 // Bounded Dijkstra. Equal total time prefers fewer steps, then stable route IDs.
 while(true){
  let node=null,cost=null;
  for(const [key,v] of best)if(!settled.has(key)&&(cost===null||compare(v,cost)<0||compare(v,cost)===0&&key<node)){node=key;cost=v;}
  if(node===null)break;if(node===to)return {ok:true,from,to,totalMinutes:cost.minutes,hops:cost.hops.map(q=>({route:q.id,from:q.from,to:q.to,minutes:q.minutes})),reason:null};
  settled.add(node);
  for(const q of m.out.get(node)){if(settled.has(q.to))continue;const cand={minutes:cost.minutes+q.minutes,hops:[...cost.hops,q]},old=best.get(q.to);if(old===undefined||compare(cand,old)<0)best.set(q.to,cand);}
 }
 return noPath(from,to,'no directed route');
}
function shortestPath(p,from,to){return solve(model(p),from,to);}
function planTravel(p,state,actor,to){
 const m=model(p);checkedState(p,state);
 const def=m.r.actors.find(x=>x.id===actor);if(!def)throw Error('unknown actor');const a=state.actors[def.id];
 if(!a)throw Error('unknown actor');if(!m.locations.has(to))throw Error('unknown destination location');
 const from=a.location,blocked=reason=>({...noPath(from,to,reason),actor,actions:[],startTime:state.time,endTime:null});
 if(def.schedule.length)return blocked('scheduled NPC cannot travel manually');
 if(state.combat!==null&&state.combat.winner===null)return blocked('not allowed during combat');
 const path=solve(m,from,to);if(!path.ok)return {...path,actor,actions:[],startTime:state.time,endTime:null};
 if(state.time+path.totalMinutes>R.MAX_CLOCK)return blocked('route exceeds remaining world clock');
 if(path.hops.length>MAX_PLAN_STEPS)return blocked('exact simulation exceeds preview step limit; structural plan remains available');
 // Execute only against a private copied state. Each edge must be an actual
 // currently-supported directed RPG travel transaction, not a synthetic jump.
 const actions=path.hops.map(h=>({type:'travel',actor,to:h.to}));let trial=clone(state);
 try{for(const action of actions)trial=R.apply(p,trial,action).state;}catch(e){return blocked('RPG travel preflight: '+(e.message||String(e)));}
 if(trial.actors[actor].location!==to||trial.time!==state.time+path.totalMinutes)return blocked('RPG travel simulation differs from graph');
 return {...path,actor,actions,startTime:state.time,endTime:trial.time};
}
function clock(time){if(!integer(time,0,R.MAX_CLOCK))throw Error('world clock outside supported range');const minute=time%1440;return {time,day:Math.floor(time/1440)+1,minute,label:String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')};}
function scheduleAt(p,time,state=null){
 const r=required(p),t=clock(time);if(state!==null)checkedState(p,state);
 const names=new Map((p.characters||[]).map(c=>[c.id,c.name]));
 const actors=r.actors.map(a=>{
  const base=state?state.actors[a.id].location:a.location,slot=a.schedule.find(x=>x.start<=t.minute&&t.minute<x.end)||null;
  let nextBoundary=null;
  if(a.schedule.length){
   const within=slot?slot.end-t.minute:(a.schedule.find(x=>x.start>t.minute)?.start??1440+a.schedule[0].start)-t.minute;
   if(within>0&&time+within<=R.MAX_CLOCK)nextBoundary=time+within;
  }
  return {id:a.id,name:names.get(a.character)||a.id,baseLocation:base,location:slot?slot.location:base,scheduled:slot!==null,slot:slot?clone(slot):null,nextBoundary};
 });
 const locations=r.locations.map(x=>({id:x.id,name:x.name,actors:actors.filter(a=>a.location===x.id).map(a=>a.id)}));
 return {...t,mode:state&&time===state.time?'actual':state?'hypothetical_snapshot':'authored_initial',actors,locations};
}
function components(m){
 const remaining=new Set(m.r.locations.map(x=>x.id)),all=[];
 for(const loc of m.r.locations){if(!remaining.has(loc.id))continue;const ids=[],queue=[loc.id];remaining.delete(loc.id);
  for(let i=0;i<queue.length;i++){const key=queue[i];ids.push(key);for(const neighbor of m.undirected.get(key)){if(remaining.delete(neighbor))queue.push(neighbor);}}
  all.push(ids);
 }return all;
}
function layout(p,{focus=null,componentOnly=false}={}){
 const m=model(p);if(focus!==null&&!m.locations.has(focus))throw Error('unknown focused location');
 const groups=components(m),componentBy=new Map(groups.flatMap((g,i)=>g.map(k=>[k,i])));
 const group=focus===null?null:componentBy.get(focus),filtered=componentOnly&&group!==null?groups[group]:m.r.locations.map(x=>x.id);
 // For oversized maps, prioritize the focused connected component and selected
 // node but keep the textual route list complete. No positions are author data.
 let visible=filtered;
 if(filtered.length>MAX_VISUAL&&group!==null){const prioritized=[focus,...groups[group].filter(k=>k!==focus),...filtered.filter(k=>componentBy.get(k)!==group)];visible=[...new Set(prioritized)].filter(k=>filtered.includes(k));}
 visible=visible.slice(0,MAX_VISUAL);
 const selected=new Set(visible),cols=Math.min(6,Math.max(1,Math.ceil(Math.sqrt(visible.length)))),nodes=visible.map((key,i)=>({id:key,name:m.locations.get(key).name,component:componentBy.get(key),x:25+i%cols*230,y:25+Math.floor(i/cols)*112}));
 const edges=m.r.routes.filter(q=>selected.has(q.from)&&selected.has(q.to)).map(q=>({id:q.id,from:q.from,to:q.to,minutes:q.minutes}));
 return {nodes,edges,width:Math.max(250,cols*230+25),height:Math.max(140,Math.ceil(visible.length/cols)*112+25),componentCount:groups.length,
  omittedNodes:m.r.locations.length-nodes.length,omittedEdges:m.r.routes.length-edges.length,totalNodes:m.r.locations.length,totalEdges:m.r.routes.length,nodeWidth:NODE_WIDTH,nodeHeight:NODE_HEIGHT};
}
const schemas={location_add:['id','name'],location_rename:['id','name'],location_remove:['id'],route_add:['id','from','to','minutes'],route_update:['id','from','to','minutes'],route_remove:['id'],actor_location:['actor','location'],schedule_replace:['actor','schedule']};
function edit(project,operation){
 const original=required(project);
 if(!rec(operation)||!Object.hasOwn(schemas,operation.type)||!exact(operation,['type',...schemas[operation.type]]))throw Error('unsupported or malformed world edit');
 const candidate=clone(project),r=candidate.rpg,o=operation;
 const location=key=>r.locations.find(x=>x.id===key),route=key=>r.routes.find(x=>x.id===key),actor=key=>r.actors.find(x=>x.id===key);
 const validName=x=>typeof x==='string'&&x.trim()&&x.length<=512;
 switch(o.type){
  case 'location_add':
   if(!id(o.id)||!validName(o.name)||location(o.id))throw Error('invalid or duplicate location ID/name');r.locations.push({id:o.id,name:o.name});break;
  case 'location_rename':{
   const x=location(o.id);if(!x||!validName(o.name))throw Error('unknown location or invalid name');x.name=o.name;break;
  }
  case 'location_remove':
   if(!location(o.id))throw Error('unknown location');
   if(r.routes.some(q=>q.from===o.id||q.to===o.id)||r.actors.some(a=>a.location===o.id||a.schedule.some(x=>x.location===o.id)))throw Error('location is referenced by route, actor or daily schedule; remove references explicitly first');
   if((Array.isArray(project.events)?project.events:[]).some(e=>Array.isArray(e?.rpgActions)&&e.rpgActions.some(a=>a?.type==='travel'&&a.to===o.id)))throw Error('location is referenced by authored travel event');
   r.locations=r.locations.filter(x=>x.id!==o.id);break;
  case 'route_add':case 'route_update':{
   if(!id(o.id)||!location(o.from)||!location(o.to)||o.from===o.to||!integer(o.minutes,1,1440)||r.routes.some(q=>q.id!==o.id&&q.from===o.from&&q.to===o.to))throw Error('invalid or duplicate directed route');
   const x=route(o.id);if(o.type==='route_add'){if(x)throw Error('duplicate route ID');r.routes.push({id:o.id,from:o.from,to:o.to,minutes:o.minutes});}
   else{if(!x)throw Error('unknown route');Object.assign(x,{from:o.from,to:o.to,minutes:o.minutes});}break;
  }
  case 'route_remove':
   if(!route(o.id))throw Error('unknown route');r.routes=r.routes.filter(q=>q.id!==o.id);break;
  case 'actor_location':{
   const x=actor(o.actor);if(!x||!location(o.location))throw Error('unknown actor or location');x.location=o.location;break;
  }
  case 'schedule_replace':{
   const x=actor(o.actor);if(!x||!Array.isArray(o.schedule)||o.schedule.length>96||o.schedule.some(q=>!exact(q,['start','end','location'])))throw Error('invalid actor or schedule draft');
   x.schedule=clone(o.schedule);break;
  }
 }
 const report=R.validate(candidate);if(report.errors.length)throw Error(report.errors.join('; '));
 if(C?.validate&&candidate.format==='universal-game-project'){
  const core=C.validate(candidate);if(core.errors.length)throw Error(core.errors.join('; '));
 }
 return {project:candidate,changed:JSON.stringify(original)!==JSON.stringify(r),operation:clone(o)};
}
return {shortestPath,planTravel,scheduleAt,clock,layout,edit,MAX_VISUAL,MAX_PLAN_STEPS,NODE_WIDTH,NODE_HEIGHT};
});
