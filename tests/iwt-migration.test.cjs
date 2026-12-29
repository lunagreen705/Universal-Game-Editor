const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js'),R=require('../src/review.js'),M=require('../src/iwt-migration.js');
const A=M.ACTORS;
function fixture(){
 const s={id:'start',sceneKey:'s_'+'a'.repeat(32),title:'Synthetic',lines:A.map((actor,i)=>({speaker:'narrator',text:'PRIVATE_SYNTHETIC_LINE_'+i,pageId:'p_'+(i+1).toString(16).repeat(32)})),choices:[{text:'PRIVATE_BASE_TONE',target:'end'},{text:'Synthetic condition',target:'end'}],next:''};
 const end={id:'end',sceneKey:'s_'+'b'.repeat(32),title:'End',lines:[{speaker:'narrator',text:'Synthetic end',pageId:'p_'+'f'.repeat(32)}],choices:[],next:''};
 return {kind:'iwt-story-logic',schema:1,direction:{kind:'iwt-direction',schema:1,script:{schema:1,title:'Synthetic source',entry:'start',stablePages:true,scenes:[s,end]},compositions:[],cues:[]},
 flags:[{id:'seen',title:'Synthetic boolean',type:'bool',initial:false},{id:'count',title:'Synthetic count',type:'int',initial:2,min:0,max:5}],
 lineRules:s.lines.map((l,i)=>({scene:s.id,index:i,anchor:{speaker:l.speaker,text:l.text,pageId:l.pageId},effects:[{kind:'trace',actor:A[i]}]})),
 choiceRules:[
 {scene:s.id,index:0,anchor:{text:s.choices[0].text,target:'end'},when:[],effects:[{kind:'add',flag:'count',value:4}],tones:A.map((actor,i)=>({actor,text:'PRIVATE_TONE_'+i}))},
 {scene:s.id,index:1,anchor:{text:s.choices[1].text,target:'end'},when:[{kind:'trace',actor:A[0],has:true},{kind:'trace',actor:A[1],has:false},{kind:'flag',flag:'count',op:'gte',value:2}],effects:[{kind:'set',flag:'seen',value:true},{kind:'trace',actor:A[0]},{kind:'trace',actor:A[1]},{kind:'trace',actor:A[0]}],tones:[]}
 ],interactions:[{scene:'start',kind:'terminal',title:'Not migrated',prompt:'',entries:s.choices.map((c,index)=>({index,anchor:{text:c.text,target:c.target},aliases:[index===0?'one':'two']}))}],fixedEnding:'end'};
}
function target(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('End');p.scenes.push(end);
 s.pages=A.map((actor,i)=>({id:'author_page_'+i,speaker:null,text:'Independent line',cues:[],effects:[]}));
 s.choices=[{id:'author_tone',label:'Independent label',target:end.id,when:[],effects:[]},{id:'author_check',label:'Check',target:end.id,when:[],effects:[]}];
 return p;
}
function approve(src,p,overrides={}){
 const report=M.preview(src),ruleKeys=report.rules.map(x=>x.key),bindings=report.rules.map(r=>r.kind==='line'?{sourceRuleKey:r.key,targetPageId:'author_page_'+r.index}:{sourceRuleKey:r.key,targetChoiceId:r.index===0?'author_tone':'author_check'});
 return {approved:true,approveToneLabels:true,ruleKeys,sourceFingerprint:report.source.fingerprint,targetFingerprint:R.fingerprint(p),bindings,...overrides};
}
function sequences(prefix=[],rest=A){
 return [prefix,...rest.flatMap(a=>sequences([...prefix,a],rest.filter(x=>x!==a)))];
}
test('IWT exact recency pair encoding, repeated touches and newest matching tone across all 326 ordered states',()=>{
 const src=fixture(),p=target(),sourceBefore=JSON.stringify(src),targetBefore=JSON.stringify(p),report=M.preview(src);
 assert(report.materializable);assert.equal(report.wholeGameEquivalent,false);assert.equal(report.adoptable,false);assert(report.unmapped.some(x=>x.path==='/interactions'));
 assert(!JSON.stringify(report).includes('PRIVATE_'));assert.equal(report.traceEncoding.pairs.length,10);assert.equal(report.rules.length,7);
 const out=M.materialize(src,p,approve(src,p)),q=out.project,enc=out.traceEncoding;
 assert.deepEqual(C.validate(q).errors,[]);assert.equal(JSON.stringify(src),sourceBefore);assert.equal(JSON.stringify(p),targetBefore);
 assert.equal(q.variables.length,17);assert.equal(q.scenes[0].choices.length,7); // 5 variants + fallback + condition
 const actorEffects=Object.fromEntries(A.map((actor,i)=>[actor,q.scenes[0].pages[i].effects]));
 const variants=q.scenes[0].choices.filter(c=>c.id!=='author_check'),check=q.scenes[0].choices.find(c=>c.id==='author_check');
 const countId=q.variables.find(v=>v.name==='IWT flag count').id,seenId=q.variables.find(v=>v.name==='IWT flag seen').id;
 function apply(seq){let state=C.initial(q);for(const actor of seq)state=C.apply(q,state,actorEffects[actor]);return state;}
 function expectedTone(seq){return seq.length?'PRIVATE_TONE_'+A.indexOf(seq.at(-1)):'PRIVATE_BASE_TONE';}
 function assertGate(state,expected){assert.deepEqual(M.decodeTraceOrder(enc,state),expected);let visible=variants.filter(c=>C.allowed(state,c.when));assert.equal(visible.length,1);assert.equal(visible[0].label,expectedTone(expected));assert.deepEqual(C.apply(q,state,visible[0].effects)[countId],5);}
 const all=sequences();assert.equal(all.length,326);
 for(const seq of all){
  const state=apply(seq);assertGate(state,seq);
  assert.equal(C.allowed(state,check.when),seq.includes(A[0])&&!seq.includes(A[1]));
  for(const actor of A){
   // Source IWT removes a prior acquisition and appends it again.
   const expected=[...seq.filter(x=>x!==actor),actor],next=C.apply(q,state,actorEffects[actor]);assertGate(next,expected);
  }
  if(C.allowed(state,check.when)){
   const next=C.apply(q,state,check.effects),expected=[...seq.filter(x=>![A[0],A[1]].includes(x)),A[1],A[0]];
   assert.deepEqual(M.decodeTraceOrder(enc,next),expected);assert.equal(next[seenId],true);
  }
 }
 const reordered=fixture(),s=reordered.direction.script.scenes[0];s.lines.reverse();for(const r of reordered.lineRules)r.index=s.lines.findIndex(l=>l.pageId===r.anchor.pageId);
 const oldKeys=report.rules.filter(r=>r.kind==='line').map(r=>r.key).sort(),newKeys=M.preview(reordered).rules.filter(r=>r.kind==='line').map(r=>r.key).sort();assert.deepEqual(oldKeys,newKeys);
});
test('IWT tone subset ignores newer non-matching traces; actual Core route selects one label and applies gated effects',()=>{
 const src=fixture();src.choiceRules[0].tones=src.choiceRules[0].tones.slice(0,2);const p=target(),out=M.materialize(src,p,approve(src,p)),q=out.project;
 const pages=q.scenes[0].pages,choices=q.scenes[0].choices.filter(c=>c.id!=='author_check');
 let state=C.initial(q);
 state=C.apply(q,state,pages[2].effects);
 assert.equal(choices.filter(c=>C.allowed(state,c.when))[0].label,'PRIVATE_BASE_TONE');
 state=C.apply(q,state,pages[0].effects);state=C.apply(q,state,pages[2].effects);
 assert.equal(choices.filter(c=>C.allowed(state,c.when))[0].label,'PRIVATE_TONE_0');
 let pos=C.start(q);while(pos.index<pages.length)pos=C.next(q,pos);
 const visible=C.available(q,pos);assert.equal(visible.length,1);assert.equal(visible[0].label,'PRIVATE_TONE_1');
 const next=C.next(q,pos,visible[0].id);assert.equal(next.scene,q.scenes[1].id);
 assert.deepEqual(C.scan(q).dead,[]);
});
test('IWT refuses stale anchors, malformed/unknown rules, duplicate IDs, partial and implicit tone adoption',()=>{
 const cases=[
  p=>p.lineRules[0].anchor.text='stale',p=>p.lineRules[0].anchor.pageId='bad',p=>p.lineRules[0].effects[0].actor='unknown',
  p=>p.choiceRules[0].tones.push({...p.choiceRules[0].tones[0]}),p=>p.choiceRules[1].when[0].has='true',
  p=>p.choiceRules[1].when[0].kind='unknown',p=>p.lineRules[0].effects[0].extra=true,p=>p.lineRules.push({...p.lineRules[0]}),
  p=>p.flags[1].max=1000,p=>p.direction.script.scenes[1].sceneKey=p.direction.script.scenes[0].sceneKey
 ];
 for(const change of cases){const src=fixture();change(src);assert.equal(M.preview(src).materializable,false);}
 const src=fixture(),p=target(),base=approve(src,p);
 assert.throws(()=>M.materialize(src,p,{...base,approved:false}),/明確批准/);
 assert.throws(()=>M.materialize(src,p,{...base,approveToneLabels:false}),/另行批准/);
 assert.throws(()=>M.materialize(src,p,{...base,ruleKeys:[...base.ruleKeys,'missing']}),/禁止部分/);
 const changed=fixture();changed.flags[1].initial=1;assert.throws(()=>M.materialize(changed,p,base),/版本變動/);
 const modified=C.clone(p);modified.title='Changed';assert.throws(()=>M.materialize(src,modified,base),/版本變動/);
 const occupied=C.clone(p);occupied.variables.push({id:'occupied',name:'Occupied',type:'bool',initial:false});occupied.scenes[0].pages[0].effects.push({variable:'occupied',op:'set',value:true});
 assert.throws(()=>M.materialize(src,occupied,{...base,targetFingerprint:R.fingerprint(occupied)}),/禁止覆寫/);
 const selectedReport=M.preview(src,{ruleKeys:[base.ruleKeys[0]]});
 assert(selectedReport.materializable);assert.equal(selectedReport.rules.length,1);
 const local=M.materialize(src,p,{approved:true,ruleKeys:[base.ruleKeys[0]],sourceFingerprint:base.sourceFingerprint,targetFingerprint:base.targetFingerprint,bindings:[base.bindings[0]]});
 assert.equal(local.project.scenes[0].choices.length,2);assert.equal(local.project.scenes[0].pages[1].effects.length,0);
});
