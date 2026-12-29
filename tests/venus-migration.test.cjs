const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js'),R=require('../src/review.js'),V=require('../src/venus-migration.js');
const get=k=>({$get:k}),op=(name,...args)=>({$op:[name,...args]});
function fixture(){
 return {format:'venus-dream',schemaVersion:1,version:'3.7.5',project:{format:'venus-studio-2',id:'synthetic_rules',title:'Synthetic',rules337:{base:{nerve:1}},events:[]},presentation:{},
 content:{systems:{entry:'start',initial:{flags:{ready:true},relation:{ally:0},attr:{str:2,con:2},gold:5},bounds:{hidden:[-2,3],relation:[0,3],attr:[0,4],constitutionHP:5}},edition:{rules337:{base:{nerve:-1}}},scenes:[
 {id:'start',kind:'main',title:'Synthetic start',speaker:'Guide',text:'PRIVATE_TEXT_NEVER_COPIED',choices:[
 {choiceId:'accept.one',text:'PRIVATE_CHOICE_NEVER_COPIED',to:'end',when:op('&&',op('&&',get('flags.ready'),op('>=',get('hidden.nerve'),0)),op('!',op('===',get('relation.ally'),3))),cond:op('<',1,get('attr.str')),h:{nerve:2},rel:{ally:1},attr:{str:-1},flags:{ready:false}},
 {choiceId:'alternate',text:'Alternative',to:'end',when:op('||',get('flags.ready'),{$context:'free'}),gold:10},
 ]},
 {id:'end',kind:'main',title:'Synthetic end',speaker:'Guide',text:'Synthetic conclusion',choices:[]}
 ]}};
}
function target(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('End');p.scenes.push(end);s.choices=[{id:'author_target',label:'Independently authored',target:end.id,when:[],effects:[]}];return p;
}
const find=(report,id)=>report.choices.find(x=>x.sourceChoice===id);
// Independently evaluate the verified Venus primitive subset for synthetic
// bounded state, not source runtime code or source game data.
function value(expr,state){
 if(typeof expr!=='object'||expr===null)return expr;
 if(expr.$get)return expr.$get.split('.').reduce((a,k)=>a?.[k],state);
 const [k,l,r]=expr.$op,a=value(l,state);
 switch(k){case '&&':return a&&value(r,state);case '!':return !a;case '===':return a===value(r,state);case '<':return a<value(r,state);case '>=':return a>=value(r,state);default:throw Error(k);}
}
test('Venus preview isolates provably equivalent conditions and clamp/set effects, never copies source prose or adopts partial rules',()=>{
 const src=fixture(),before=JSON.stringify(src),all=V.preview(src),good=find(all,'accept.one'),bad=find(all,'alternate');
 assert.equal(JSON.stringify(src),before);assert(all.ok);assert.equal(all.wholeGameEquivalent,false);assert.equal(all.adoptable,false);assert.equal(all.materializable,false);
 assert.equal(good.status,'ready');assert.equal(bad.status,'blocked');assert.equal(bad.when,null);assert.equal(bad.effects,null);
 assert(bad.blockers.some(x=>x.path.endsWith('/gold')));assert(bad.blockers.some(x=>x.path.endsWith('/when')));
 assert(!JSON.stringify(all).includes('PRIVATE_TEXT_NEVER_COPIED'));assert(!JSON.stringify(all).includes('PRIVATE_CHOICE_NEVER_COPIED'));
 const selected=V.preview(src,{choiceKeys:[good.key]});
 assert(selected.materializable);assert.equal(selected.source.fingerprint,R.fingerprint(src));assert.equal(selected.variables.find(x=>x.source==='hidden.nerve').variable.initial,1); // author override, not edition fallback
 const bySource=new Map(selected.variables.map(x=>[x.source,x.variable.id]));
 const q=target(),approval={approved:true,choiceKeys:[good.key],sourceFingerprint:selected.source.fingerprint,targetFingerprint:R.fingerprint(q),bindings:[{sourceChoiceKey:good.key,targetChoiceId:'author_target'}]};
 const out=V.materialize(src,q,approval);assert.equal(out.wholeGameEquivalent,false);assert.deepEqual(C.validate(out.project).errors,[]);assert.equal(q.scenes[0].choices[0].when.length,0);assert.equal(q.variables.length,0);assert.equal(out.project.scenes[0].choices[0].label,'Independently authored');assert.equal(out.diff.length,1);
 const neutral=out.project.scenes[0].choices[0],source=src.content.scenes[0].choices[0];
 // Exhaustively exercise every value in the small declared domains.
 for(const ready of [true,false])for(let n=-2;n<=3;n++)for(let a=0;a<=3;a++)for(let s=0;s<=4;s++){
  const legacy={flags:{ready},hidden:{nerve:n},relation:{ally:a},attr:{str:s}};
  const state=Object.fromEntries([...bySource].map(([key,id])=>[id,key.split('.').reduce((x,k)=>x[k],legacy)]));
  assert.equal(C.allowed(state,neutral.when),Boolean(value(source.when,legacy))&&value(source.cond,legacy)!==false);
  const after=C.apply(out.project,state,neutral.effects);
  assert.equal(after[bySource.get('hidden.nerve')],Math.max(-2,Math.min(3,n+2)));
  assert.equal(after[bySource.get('relation.ally')],Math.max(0,Math.min(3,a+1)));
  assert.equal(after[bySource.get('attr.str')],Math.max(0,Math.min(4,s-1)));
  assert.equal(after[bySource.get('flags.ready')],false);
 }
 const rewired=JSON.parse(JSON.stringify(src));rewired.content.scenes[0].choices.reverse();
 assert.equal(find(V.preview(rewired),'accept.one').key,good.key);
});
test('Venus migration refuses unsafe expression, undeclared flag, constitution side effects, unknown/duplicate choices and invalid source',()=>{
 const mutations=[
  q=>q.when={$context:'anything'},q=>q.when=op('===',get('flags.ready'),0),q=>q.when=op('>',get('hidden.nerve'),99),
  q=>q.when=op('!',op('&&',get('flags.ready'),op('>=',get('hidden.nerve'),0))),q=>q.when=op('===',get('flags.missing'),false),
  q=>q.when=get('hidden.nerve'),q=>q.when={$if:[true,true,false]},q=>q.h={nerve:{$get:'hidden.nerve'}},q=>q.attr={con:1},
  q=>q.flags={created:true},q=>q.flags={ready:'yes'},q=>q.rel={ally:1000},q=>q.to={$get:'node'},q=>q.stage='late',
  q=>q.provide='district',q=>q.roll={success:'end'},q=>q.unknown=true
 ];
 for(const change of mutations){const p=fixture();change(p.content.scenes[0].choices[0]);const r=find(V.preview(p),'accept.one');assert.equal(r.status,'blocked');assert.equal(r.when,null);assert.equal(r.effects,null);}
 const dup=fixture();dup.content.scenes[0].choices.push({...dup.content.scenes[0].choices[0]});assert(V.preview(dup).choices.filter(c=>c.sourceChoice==='accept.one').every(c=>c.status==='blocked'));
 const fallback=fixture();delete fallback.project.rules337;assert.equal(V.preview(fallback).variables.find(x=>x.source==='hidden.nerve').variable.initial,-1);
 const bad=fixture();bad.project.rules337={};assert.equal(find(V.preview(bad),'accept.one').status,'blocked');
 assert(!V.preview({}).ok);
});
test('explicit all-selected component apply rejects partial, stale source/target, implicit or occupied target',()=>{
 const src=fixture(),report=V.preview(src),good=find(report,'accept.one'),bad=find(report,'alternate'),q=target(),base={approved:true,choiceKeys:[good.key],sourceFingerprint:report.source.fingerprint,targetFingerprint:R.fingerprint(q),bindings:[{sourceChoiceKey:good.key,targetChoiceId:'author_target'}]};
 assert.throws(()=>V.materialize(src,q,{...base,approved:false}),/明確確認/);
 assert.throws(()=>V.materialize(src,q,{...base,choiceKeys:[good.key,bad.key]}),/禁止部分/);
 const edited=fixture();edited.content.scenes[0].choices[0].h.nerve=1;
 assert.throws(()=>V.materialize(edited,q,base),/版本已變動/);
 const other=C.clone(q);other.title='Changed';assert.throws(()=>V.materialize(src,other,base),/版本已變動/);
 const occupied=C.clone(q);occupied.variables.push({id:'already',name:'Already',type:'bool',initial:true});occupied.scenes[0].choices[0].when=[{variable:'already',op:'eq',value:true}];
 assert.throws(()=>V.materialize(src,occupied,{...base,targetFingerprint:R.fingerprint(occupied)}),/未配置規則/);
 const clash=C.clone(q);clash.variables.push(report.variables[0].variable);
 assert.throws(()=>V.materialize(src,clash,{...base,targetFingerprint:R.fingerprint(clash)}),/禁止覆寫/);
 assert.deepEqual(V.preview(src,{choiceKeys:['missing']}).materializable,false);
});
