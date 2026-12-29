'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),I=require('../src/interaction.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const p={id:'project_test',characters:[{id:'listener',name:'Listener'},{id:'mentor',name:'Mentor'}],scenes:[{id:'intro',pages:[{id:'greeting',speaker:'listener',text:'Original greeting.'},{id:'plain',speaker:null,text:'Original unmodified.'}]}],interaction:I.empty()};
const x=p.interaction;
x.flags=[{id:'permission',initial:false},{id:'unlocked',initial:false}];
x.tones=[{id:'warm',name:'Warm',initial:0},{id:'curious',name:'Curious',initial:10}];
x.traces=[
 {id:'mentor',name:'Mentor habit',character:'mentor',when:[],effects:[{tone:'warm',op:'set',value:20},{tone:'curious',op:'add',value:5}]},
 {id:'listener',name:'Listener habit',character:'listener',when:[],effects:[{tone:'warm',op:'add',value:30},{tone:'curious',op:'add',value:100}]},
 {id:'gated',name:'Gated trace',character:null,when:[{kind:'flag',flag:'permission',value:true}],effects:[]}
];
x.evidence=[
 {id:'map',title:'Map',text:'Initial map',initiallyRevealed:true,revealWhen:[],collectWhen:[]},
 {id:'window',title:'Window clue',text:'A redrawn pane',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'unlocked',value:true}],collectWhen:[{kind:'record',record:'archive',read:true}]},
 {id:'sealed',title:'Sealed letter',text:'Do not reveal before flag',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'permission',value:true}],collectWhen:[]}
];
x.notes=[
 {id:'first_note',title:'Prior note',text:'Already available',initiallyUnlocked:true,when:[]},
 {id:'followup',title:'Follow up',text:'Check again tomorrow',initiallyUnlocked:false,when:[{kind:'evidence',evidence:'window',status:'collected'}]}
];
x.records=[
 {id:'archive',title:'Archive',text:'Visible only upon reading',tokens:['GOTHIC','窗格','A-17'],when:[{kind:'evidence',evidence:'map',status:'collected'}],effects:[{type:'set_flag',flag:'unlocked',value:true},{type:'reveal_evidence',evidence:'window'},{type:'collect_evidence',evidence:'window'},{type:'unlock_note',note:'followup'}]},
 {id:'another',title:'Another record',text:'Alternate body',tokens:['gothic','museum'],when:[],effects:[]},
 {id:'blocked',title:'Blocked transaction',text:'Will refuse',tokens:['locked'],when:[],effects:[{type:'set_flag',flag:'unlocked',value:true},{type:'reveal_evidence',evidence:'sealed'}]}
];
x.dialogue=[{page:'greeting',variants:[
 {id:'warm_subseq',tone:'warm',text:'An authored warm reply.',when:[{kind:'trace_order',traces:['mentor','listener'],mode:'subsequence'},{kind:'tone',tone:'warm',op:'gte',value:50}]},
 {id:'reverse',tone:'curious',text:'An authored curious reply.',when:[{kind:'trace_order',traces:['listener','mentor'],mode:'prefix'}]},
 {id:'know',tone:null,text:'An authored informed reply.',when:[{kind:'note',note:'followup',unlocked:true},{kind:'record',record:'archive',read:true}]}
]}];
const valid=I.validate(p);assert.deepEqual(valid.errors,[]);assert.deepEqual(valid.warnings,[]);assert.deepEqual(I.validate({}).errors,[]);
const original=JSON.stringify(p),base=I.initial(p);assert.deepEqual(I.validateState(p,base).errors,[]);
assert.equal(I.resolveDialogue(p,base,'greeting').text,'Original greeting.');assert.equal(I.resolveDialogue(p,base,'plain').speaker,null);
assert.deepEqual(I.view(p,base).evidence.map(e=>e.id),['map']);assert.deepEqual(I.view(p,base).notes.map(e=>e.id),['first_note']);
assert(!JSON.stringify(I.view(p,base)).includes('A redrawn pane'));
assert.deepEqual(I.query(p,base,'ＧＯＴＨＩＣ').results.map(x=>x.id),['another']);
assert.deepEqual(I.query(p,base,'gothic museum').results.map(x=>x.id),['another']);
assert.deepEqual(I.query(p,base,'othic').results,[]);assert.throws(()=>I.query(p,base,'http://example.invalid'),/controlled/);
const blockedStart=I.apply(p,base,{type:'search',query:'locked'}).state,blockedSnapshot=JSON.stringify(blockedStart);
assert.throws(()=>I.apply(p,blockedStart,{type:'read_record',record:'blocked'}),/conditions/);
assert.equal(JSON.stringify(blockedStart),blockedSnapshot);assert.equal(blockedStart.flags.unlocked,false);assert.deepEqual(blockedStart.readRecords,[]);
let s=clone(base);
const run=a=>{const old=JSON.stringify(s),a0=JSON.stringify(a);const r=I.apply(p,s,a);assert.equal(JSON.stringify(s),old);assert.equal(JSON.stringify(a),a0);assert.equal(JSON.stringify(p),original);assert.deepEqual(I.validateState(p,r.state).errors,[]);s=r.state;return r.result;};
const refuse=(a,re)=>{const old=JSON.stringify(s);assert.throws(()=>I.apply(p,s,a),re);assert.equal(JSON.stringify(s),old);};
refuse({type:'trace_add',trace:'gated'},/conditions/);
run({type:'trace_add',trace:'mentor'});run({type:'trace_add',trace:'listener'});
assert.deepEqual(s.traceOrder,['mentor','listener']);assert.deepEqual(I.toneScores(p,s),{warm:50,curious:100});
assert.equal(run({type:'trace_add',trace:'mentor'}).added,false);assert.deepEqual(s.traceOrder,['mentor','listener']);
assert.deepEqual(I.resolveDialogue(p,s,'greeting'),{page:'greeting',speaker:'listener',tone:'warm',variant:'warm_subseq',text:'An authored warm reply.'});
let reverse=I.initial(p);for(const trace of ['listener','mentor'])reverse=I.apply(p,reverse,{type:'trace_add',trace}).state;
assert.equal(I.toneScores(p,reverse).warm,20);assert.equal(I.resolveDialogue(p,reverse,'greeting').variant,'reverse');
assert(I.matches(p,s,[{kind:'trace_order',traces:['mentor','listener'],mode:'exact'}]));
assert(!I.matches(p,s,[{kind:'trace_order',traces:['listener','mentor'],mode:'exact'}]));
assert(I.matches(p,s,[{kind:'trace',trace:'gated',present:false}]));
refuse({type:'collect_evidence',evidence:'window'},/revealed/);refuse({type:'reveal_evidence',evidence:'window'},/conditions/);
refuse({type:'read_record',record:'archive'},/found/);
run({type:'collect_evidence',evidence:'map'});assert.equal(run({type:'collect_evidence',evidence:'map'}).added,false);
const hit=run({type:'search',query:'Ａ-１７ gothic 窗格'});assert.deepEqual(hit.tokens,['a-17','gothic','窗格']);assert.deepEqual(hit.results,[{id:'archive',title:'Archive',read:false}]);
assert(!JSON.stringify(I.view(p,s)).includes('Visible only upon reading'));
run({type:'read_record',record:'archive'});assert(s.flags.unlocked&&s.revealed.includes('window')&&s.collected.includes('window')&&s.unlockedNotes.includes('followup'));
assert.equal(run({type:'read_record',record:'archive'}).firstRead,false);assert(JSON.stringify(I.view(p,s)).includes('Visible only upon reading'));
run({type:'search',query:'locked'});refuse({type:'read_record',record:'blocked'},/conditions/);assert(!s.readRecords.includes('blocked'));assert(!s.revealed.includes('sealed'));
run({type:'set_flag',flag:'permission',value:true});run({type:'trace_add',trace:'gated'});
run({type:'read_record',record:'blocked'});assert(s.revealed.includes('sealed'));
assert(I.matches(p,s,[{kind:'trace_order',traces:['mentor','gated'],mode:'subsequence'}]));
assert(!I.matches(p,s,[{kind:'trace_order',traces:['mentor','gated'],mode:'prefix'}]));
run({type:'write_note',note:'my_note',title:'Memory',text:'Player-authored'});
refuse({type:'write_note',note:'my_note',title:'Duplicate',text:'Do not overwrite'},/duplicate/);
run({type:'revise_note',note:'my_note',title:'Memory',text:'Edited by player'});const viewed=I.view(p,s);viewed.journal[0].text='mutated';assert.equal(s.journal[0].text,'Edited by player');
for(let i=0;i<I.MAX_QUERY_LOG+2;i++)run({type:'search',query:'gothic'});assert.equal(s.queries.length,I.MAX_QUERY_LOG);assert(s.foundRecords.includes('blocked'));
refuse({type:'search',query:'foo; rm -rf'},/invalid/);refuse({type:'eval',code:'arbitrary'},/unsupported/);
refuse({type:'set_flag',flag:'permission',value:'true'},/invalid/);
for(const modify of [
 q=>q.flags.push(q.flags[0]),q=>q.tones[0].initial=101,q=>q.traces[0].effects[0].tone='missing',q=>q.traces[0].character='missing',
 q=>q.records[0].tokens.push('ＧＯＴＨＩＣ'),q=>q.records[0].tokens=['https://external.invalid'],
 q=>q.records[0].effects.push({type:'read_record',record:'archive'}),q=>q.records[0].effects.push({type:'set_flag',flag:'missing',value:true}),
 q=>q.evidence[0].revealWhen=[{kind:'flag',flag:'permission',value:true,code:'bad'}],q=>q.notes[0].when=[{kind:'unknown'}],
 q=>q.dialogue[0].page='missing',q=>q.dialogue[0].variants[0].when=[{kind:'trace_order',traces:['mentor','mentor'],mode:'exact'}],q=>q.dynamic='code'
]){const q=clone(p);modify(q.interaction);assert(I.validate(q).errors.length,'expected project refusal');}
for(const modify of [
 t=>t.traceOrder.push(t.traceOrder[0]),t=>t.collected.push('unknown'),t=>t.flags.unknown=true,t=>t.readRecords.push('unknown'),
 t=>t.queries.push({tokens:['UPPER'],records:[]}),t=>t.journal.push(t.journal[0]),t=>t.projectId='another'
]){const q=clone(s);modify(q);assert(I.validateState(p,q).errors.length,'expected snapshot refusal');}
assert.deepEqual(I.apply(p,clone(base),{type:'collect_evidence',evidence:'map'}),I.apply(p,base,{type:'collect_evidence',evidence:'map'}));
const vmI=vm.runInNewContext('('+I.portableRuntime.toString()+')()',Object.create(null),{codeGeneration:{strings:false,wasm:false}});
assert.equal(JSON.stringify(vmI.initial(p)),JSON.stringify(base));
assert.equal(JSON.stringify(vmI.validate(p)),JSON.stringify(I.validate(p)));
assert.equal(JSON.stringify(vmI.resolveDialogue(p,s,'greeting')),JSON.stringify(I.resolveDialogue(p,s,'greeting')));
assert.equal(JSON.stringify(vmI.apply(p,s,{type:'search',query:'gothic'})),JSON.stringify(I.apply(p,s,{type:'search',query:'gothic'})));
console.log('OK narrative interaction: ordered non-overwriting traces, author variants, gated evidence/records/notes, exact controlled query, atomic effects, personal journal, bounded state, deterministic portable replay and rejection.');
