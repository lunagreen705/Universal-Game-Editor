const assert=require('node:assert/strict'),C=require('../src/core.js'),K=require('../src/continuity.js'),I=require('../src/interaction.js'),E=require('../src/events.js');
const copy=C.clone;
function fixture(){
 const p=C.fresh(),a=p.scenes[0],b=C.scene('Long'),c=C.scene('Ending'),d=C.scene('Unexpected');
 a.id='intro';a.pages[0].id='page_intro';a.pages[0].text='開始';b.id='middle';b.pages[0].id='page_middle';b.pages[0].text='中途';c.id='finish';c.pages[0].id='page_finish';c.pages[0].text='結局';d.id='alternate';d.pages[0].id='page_alternate';d.pages[0].text='其他結局';p.entry=a.id;p.scenes=[a,b,c,d];
 p.variables=[{id:'step',name:'Step',type:'int',min:0,max:99,initial:0},{id:'seen',name:'Seen',type:'bool',initial:false}];
 a.pages[0].effects=[{variable:'step',op:'add',value:1}];c.pages[0].effects=[{variable:'step',op:'add',value:3}];
 a.choices=[{id:'to_long',label:'Long',target:b.id,when:[],effects:[{variable:'step',op:'add',value:2}]},{id:'to_short',label:'Short',target:c.id,when:[],effects:[{variable:'step',op:'add',value:2}]}];b.next=c.id;d.next=null;
 p.interaction=I.empty();p.interaction.flags=[{id:'entry_flag',initial:false}];p.interaction.evidence=[{id:'proof',title:'Proof',text:'Known proof',initiallyRevealed:false,revealWhen:[],collectWhen:[]}];
 const e=E.event('entry_event','Entry','scene_enter',a.id);e.effects=[{variable:'step',op:'add',value:1}];e.interactionActions=[{type:'set_flag',flag:'entry_flag',value:true},{type:'reveal_evidence',evidence:'proof'}];
 const choice=E.event('choice_event','Choice','choice','to_short');choice.interactionActions=[{type:'collect_evidence',evidence:'proof'}];p.events=[e,choice];p.continuity=K.empty();
 return p;
}
const p=fixture();
const narr=(value,variable='step',op='eq')=>({variable,op,value});
const inter=(value)=>({kind:'flag',flag:'entry_flag',value});
function add(p,id,phase,location,required,when=K.conditions(),severity='error'){
 const r=K.rule(p,id,id,phase,location);r.require=required;r.when=when;r.severity=severity;p.continuity.rules.push(r);return r;
}
const req=(narrative=[],interaction=[])=>({narrative,interaction});
add(p,'before_scene','pre_scene',{scene:'intro'},req([narr(0)],[inter(false)]));
add(p,'after_scene','post_scene',{scene:'intro'},req([narr(2)],[inter(true)]));
add(p,'before_page','pre_page',{scene:'intro',page:'page_intro'},req([narr(0)],[inter(false)]));
add(p,'after_page','post_page',{scene:'intro',page:'page_intro'},req([narr(2)],[{kind:'evidence',evidence:'proof',status:'revealed'}]));
add(p,'before_choice','pre_choice',{scene:'intro',choice:'to_short'},req([narr(2)],[{kind:'evidence',evidence:'proof',status:'revealed'}]));
add(p,'after_choice','post_choice',{scene:'intro',choice:'to_short'},req([narr(7)],[{kind:'evidence',evidence:'proof',status:'collected'}]));
add(p,'before_dest_page_short','pre_page',{scene:'finish',page:'page_finish'},req([narr(2)]),req([narr(2)])); // same incoming state as pre choice; long route guard skips
add(p,'after_dest_page','post_page',{scene:'finish',page:'page_finish'},req([narr(7)]));
add(p,'before_end','pre_end',{scene:'finish'},req([narr(7)]));
add(p,'after_end_any','post_end',{scene:'*'},req([narr(7)]));
p.continuity.fixedEnding=K.anchor(p,'post_end',{scene:'finish'});
assert.deepEqual(K.validate(p).errors,[]);
const original=copy(p),r=K.scan(p);assert.deepEqual(p,original);assert(r.ok,JSON.stringify(r.errors));assert(r.complete&&!r.truncated&&!r.incomplete);
for(const result of r.ruleResults)assert.equal(result.status,'passed',result.id);
assert.deepEqual(r.fixedEnding.reached,['finish']);assert.equal(r.fixedEnding.missing,false);assert.deepEqual(r.fixedEnding.unexpected,[]);assert.deepEqual(r.unreachableScenes,['alternate']);assert.equal(r.noEndingStates.length,0);assert.equal(r.dead.length,0);
assert.equal(r.ruleResults.find(x=>x.id==='after_choice').checked,1);assert.equal(r.ruleResults.find(x=>x.id==='after_dest_page').checked,2);
// Explicit pre-page incoming snapshot (not after the choice event or destination effects).
const bad=copy(p);const rule=bad.continuity.rules.find(x=>x.id==='before_dest_page_short');rule.require=req([narr(4)]);const violation=K.scan(bad);
assert(!violation.ok&&violation.complete);const w=violation.ruleResults.find(x=>x.id===rule.id).witness;
assert.equal(w.snapshot.state.step,2);assert.equal(w.boundary,'before_atomic_transition');assert.equal(w.attempt.choice,'to_short');assert.equal(w.pathLength,2);assert.deepEqual(w.path.map(x=>x.kind),['start','advance']);
// Both branches fail an ending assertion; shortest transition count chooses direct short branch.
const wrong=copy(p);wrong.continuity.rules.find(x=>x.id==='after_end_any').require=req([narr(99)]);const wrongReport=K.scan(wrong),wr=wrongReport.ruleResults.find(x=>x.id==='after_end_any');
assert.equal(wr.failures,2);assert(wr.witness.path.some(x=>x.choice==='to_short'));assert(!wr.witness.path.some(x=>x.choice==='to_long'));assert.equal(wr.witness.path.at(-1).kind,'end');
let pos=C.start(wrong);for(const a of wr.witness.path.slice(1))pos=C.next(wrong,pos,a.choice);assert.deepEqual(wr.witness.snapshot.state,pos.state);assert.deepEqual(wr.witness.snapshot.interaction,pos.interaction);
const noGuard=copy(p);add(noGuard,'never_checked','post_page',{scene:'intro',page:'page_intro'},req([narr(1)]),req([narr(0)]));let report=K.scan(noGuard);assert(!report.ok&&report.complete);assert.equal(report.ruleResults.find(x=>x.id==='never_checked').status,'not_exercised');
const warn=copy(p);add(warn,'advice','post_scene',{scene:'intro'},req([narr(9)]),K.conditions(),'warning');report=K.scan(warn);assert(report.ok);assert(report.warnings.some(x=>x.includes('advice')));
// Stale data/anchors and invalid conditions fail before search.
const stale=copy(p);stale.scenes[0].pages[0].text='改稿';assert(K.validate(stale).errors.some(x=>x.includes('重新綁定')));assert.equal(K.scan(stale).visited,0);
const moved=copy(p);let pg=moved.scenes[0].pages.shift();moved.scenes[0].pages.push({...pg,id:'replacement'});moved.scenes[1].pages.push(pg);assert(K.validate(moved).errors.some(x=>x.includes('不存在')||x.includes('重新綁定')));
const target=copy(p);target.scenes[0].choices[1].target='alternate';assert(K.validate(target).errors.some(x=>x.includes('重新綁定')));
const malformed=copy(p);malformed.continuity.rules[0].require=req([{variable:'gone',op:'eq',value:true}]);assert(K.validate(malformed).errors.some(x=>x.includes('引用無效')));
const malformedInteraction=copy(p);malformedInteraction.continuity.rules[0].require=req([],[{kind:'flag',flag:'gone',value:true}]);assert(K.validate(malformedInteraction).errors.some(x=>x.includes('invalid condition')));
const wildcard=copy(p);wildcard.continuity.fixedEnding=K.anchor(wildcard,'post_end',{scene:'*'});assert(K.validate(wildcard).errors.some(x=>x.includes('唯一場次')));
assert.throws(()=>K.anchor(p,'post_end',{scene:'intro'}),/後續/);
const variant=copy(p);variant.interaction.dialogue=[{page:'page_intro',variants:[{id:'dialogue_fix',tone:null,text:'new variant',when:[]}]}];assert(K.validate(variant).errors.some(x=>x.includes('重新綁定')));
// Known illegal ending and unreachable expected fixed ending, distinguished from truncated unknown.
const alt=fixture();alt.scenes[0].choices.push({id:'go_alt',label:'Other',target:'alternate',when:[],effects:[]});alt.continuity.fixedEnding=K.anchor(alt,'post_end',{scene:'finish'});report=K.scan(alt);assert(!report.ok&&report.complete);assert.equal(report.fixedEnding.unexpected[0].scene,'alternate');assert(report.fixedEnding.unexpected[0].witness.path.some(a=>a.choice==='go_alt'));
const missing=fixture();missing.scenes[0].choices=[{id:'only_alt',label:'Other',target:'alternate',when:[],effects:[]}];missing.events=missing.events.slice(0,1);missing.continuity.fixedEnding=K.anchor(missing,'post_end',{scene:'finish'});report=K.scan(missing);assert(report.fixedEnding.missing&&!report.ok&&report.complete);
const partial=K.scan(p,{cap:1});assert(!partial.ok&&!partial.complete&&partial.truncated&&partial.incomplete);assert.equal(partial.fixedEnding.missing,null);assert.equal(partial.fixedEnding.unknown,true);assert.deepEqual(partial.unreachableScenes,[]);assert(partial.errors.some(e=>e.includes('超限')));
report=K.scan(p,{maxTransitions:1});assert(report.truncated&&!report.complete);
report=K.scan(p,{maxStateBytes:256});assert(report.truncated&&!report.complete);
report=K.scan(wrong,{maxWitnessSteps:1});assert(report.witnessIncomplete&&!report.complete&&report.ruleResults.some(x=>x.witness?.pathTruncated));
const dead=fixture();dead.scenes[0].choices[0].when=[narr(99)];dead.scenes[0].choices[1].when=[narr(99)];report=K.scan(dead);assert(report.complete&&!report.ok&&report.dead.length===1&&report.noEndingStates.length>0);
const cycle=fixture();cycle.scenes[1].next='middle';cycle.scenes[0].choices=cycle.scenes[0].choices.slice(0,1);cycle.events=cycle.events.slice(0,1);report=K.scan(cycle);assert(report.complete&&!report.ok&&!report.truncated);assert(report.noEndingStates.some(x=>x.scene==='middle'));
const failure=fixture();failure.events[0].interactionActions=[{type:'collect_evidence',evidence:'proof'}];report=K.scan(failure);assert(!report.complete&&!report.ok&&!report.truncated);assert.equal(report.eventFailures[0].code,'UGE_INTERACTION_EVENT');assert.equal(report.eventFailures[0].eventId,'entry_event');assert.equal(report.eventFailures[0].witness.pathLength,0);
const disabled=fixture();delete disabled.continuity;report=K.scan(disabled);assert(report.complete&&report.ok&&!report.enabled);
console.log('OK continuity: exact atomic runtime boundaries, state guards/effects, shortest BFS witnesses, stale anchors, fixed endings, dead/cycle/limit failures.');
