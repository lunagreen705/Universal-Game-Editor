(function(root,f){const api=f(typeof module==='object'?require('./graph.js'):root.UGEGraph);if(typeof module==='object')module.exports=api;else root.UGEGraphUI=api;})(globalThis,function(G){
'use strict';
const ns='http://www.w3.org/2000/svg',make=(doc,name,attrs={},text)=>{const el=doc.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=text;return el;};
function render(container,project,{selected,onSelect}={}){
 if(!container?.ownerDocument)throw Error('缺少場次圖容器');const doc=container.ownerDocument,result=G.analyze(project);container.replaceChildren();
 const status=doc.createElement('p');status.setAttribute('role','status');status.textContent='結構圖（不推論條件）｜'+result.nodes.length+' 場次 · '+result.edges.length+' 連結 · '+result.loops.length+' 循環區 · '+result.unreachable.length+' 未連通 · '+result.noStructuralEnding.length+' 無結局路線';container.append(status);
 if(result.errors.length){const e=doc.createElement('pre');e.textContent=result.errors.join('\n');container.append(e);}
 const wrapper=doc.createElement('div');wrapper.style.cssText='overflow:auto;max-height:420px;border:1px solid #465058;border-radius:5px;';container.append(wrapper);
 const svg=make(doc,'svg',{viewBox:'0 0 '+result.width+' '+result.height,width:result.width,height:result.height,role:'group','aria-label':'可互動場次分支圖'});wrapper.append(svg);
 const nodes=new Map(result.nodes.map(n=>[n.id,n]));
 // Use a marker local to this SVG. No external assets, HTML interpolation, or CSS imports.
 const markerId='uge-arrow-'+Math.random().toString(36).slice(2),defs=make(doc,'defs'),marker=make(doc,'marker',{id:markerId,viewBox:'0 0 10 10',refX:8,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'});
 marker.append(make(doc,'path',{d:'M 0 0 L 10 5 L 0 10 z',fill:'#9eb2b6'}));defs.append(marker);svg.append(defs);
 const offsets=new Map();
 for(const e of result.edges){const a=nodes.get(e.from),b=nodes.get(e.to);if(!a||!b)continue;
  const k=a.id+'>'+b.id,n=offsets.get(k)||0;offsets.set(k,n+1);const ay=a.y+30+Math.min(n,4)*6,by=b.y+30+Math.min(n,4)*6;
  const forward=b.x>a.x,sourceX=a.x+188,targetX=forward?b.x:b.x+188;
  const elbowA=sourceX+Math.min(40,16+4*n),elbowB=forward?targetX-Math.min(30,16+4*n):targetX+Math.min(40,16+4*n);
  const d=a.id===b.id?'M '+sourceX+' '+ay+' C '+(sourceX+32)+' '+(ay-26)+' '+(sourceX+32)+' '+(ay+26)+' '+sourceX+' '+(ay+14):
    'M '+sourceX+' '+ay+' C '+elbowA+' '+ay+' '+elbowB+' '+by+' '+targetX+' '+by;
  const path=make(doc,'path',{d,stroke:e.cycle?'#d6ac73':'#9eb2b6','stroke-width':1.6,'stroke-dasharray':e.kind==='choice'?'5 3':'none',fill:'none','marker-end':'url(#'+markerId+')'});path.append(make(doc,'title',{},e.label+'：'+e.from+' → '+e.to));svg.append(path);
 }
 for(const n of result.nodes){
  const g=make(doc,'g',{transform:'translate('+n.x+' '+n.y+')',role:'button',tabindex:0,'aria-label':'選取場次 '+n.title,'aria-current':String(n.id===selected),'data-scene-id':n.id});
  g.style.cursor='pointer';g.append(make(doc,'rect',{width:188,height:70,rx:7,fill:n.id===selected?'#3e5156':n.reachable?'#28353b':'#24282a',stroke:n.id===selected?'#d1bb80':n.cyclic?'#d6ac73':'#799096','stroke-width':n.id===selected?2.5:1.3}));
  const shortTitle=Array.from(n.title).length>13?Array.from(n.title).slice(0,12).join('')+'…':n.title;
  g.append(make(doc,'text',{x:9,y:23,'font-size':14,fill:'#eef0e7'},shortTitle),make(doc,'text',{x:9,y:44,'font-size':11,fill:'#b9c6c5'},n.id===project.entry?'入口':n.ending?'結局':n.cyclic?'循環':n.reachable?'場次':'未連通'));
  g.append(make(doc,'title',{},n.title+' ('+n.id+')'));const choose=()=>{if(typeof onSelect==='function')onSelect(n.id);};g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});svg.append(g);
 }
 return result;
}
return {render};
});
