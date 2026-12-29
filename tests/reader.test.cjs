'use strict';
const assert=require('node:assert/strict'),C=require('../src/core.js'),R=require('../src/reader.js'),RPG=require('../src/rpg.js');
function fixture(){
 const p=C.fresh(),start=p.scenes[0],left=C.scene('Left'),right=C.scene('Right');p.scenes.push(left,right);
 p.characters=[{id:'guide',name:'嚮導'}];start.pages[0].speaker='guide';start.pages[0].text='A🐱中';
 left.pages[0].text='左路';right.pages[0].text='右路';
 start.choices=[{id:'loop',label:'Loop',target:start.id,when:[],effects:[]},{id:'left',label:'Left',target:left.id,when:[],effects:[]},{id:'right',label:'Right',target:right.id,when:[],effects:[]}];
 return p;
}
const p=fixture(),source=JSON.stringify(p),r=R.create(p,{preferences:{textSpeed:10,autoDelayMs:100,skipDelayMs:25}});
assert.equal(r.view().visibleText,'');assert.equal(r.view().totalCount,3);
r.tick(150);assert.equal(r.view().visibleText,'A');assert.equal(r.snapshot().pacing.revealUnits,1500);
const saveMid=r.serialize(),restored=R.create(p);restored.restore(saveMid);
assert.equal(restored.view().visibleText,'A');assert.equal(restored.snapshot().pacing.revealUnits,1500);
r.tick(150);restored.tick(150);assert.equal(r.view().visibleText,'A🐱中');assert.equal(restored.view().visibleText,'A🐱中');
assert.deepEqual(r.snapshot().readPages,[p.scenes[0].pages[0].id]);
assert.equal(r.backlog()[0].speaker,'guide');assert.equal(r.backlog()[0].speakerName,'嚮導');
assert.equal(r.backlog()[0].scene,p.entry);assert.equal(r.backlog()[0].page,p.scenes[0].pages[0].id);
r.advance();assert.equal(r.view().kind,'choice');assert.deepEqual(r.view().choices.map(c=>c.id),['loop','left','right']);
assert.throws(()=>r.advance(),/可用選項/);assert.equal(r.route().length,1);
r.advance('left');assert.equal(r.backlog().length,2);assert.equal(r.view().visibleText,'');
r.advance();assert.equal(r.view().visibleText,'左路');assert.equal(r.route().length,2);
r.advance();assert.equal(r.route().length,3);assert.equal(r.backlog().length,2);
r.rollback();assert.equal(r.view().visibleText,'左路');assert.equal(r.backlog().length,2);
r.rollback();assert.equal(r.view().kind,'choice');assert.equal(r.backlog().length,1);
r.advance('right');assert.equal(r.backlog().length,2);assert.equal(r.backlog()[1].text,'右路');
assert(r.snapshot().readPages.includes(p.scenes[1].pages[0].id)); // read memory persists even for abandoned branch.
assert(!r.backlog().some(x=>x.text==='左路'));
const safe=r.serialize(),q=R.create(p);q.restore(safe);
assert.deepEqual(q.backlog(),r.backlog());assert.deepEqual(q.route(),r.route());assert.deepEqual(q.current(),r.current());
assert.equal(JSON.stringify(p),source);

// Repeated visits are genuine path entries; rollback/replay does not duplicate.
const l=R.create(p,{preferences:{textSpeed:0}});l.advance();l.advance('loop');
assert.equal(l.backlog().length,2);assert.notEqual(l.backlog()[0].visit,l.backlog()[1].visit);assert.equal(l.backlog()[0].page,l.backlog()[1].page);
l.rollback();assert.equal(l.backlog().length,1);l.advance('loop');assert.equal(l.backlog().length,2);
l.restart();assert.equal(l.backlog().length,1);assert.equal(l.snapshot().commandCount,0);assert.equal(l.snapshot().readPages.length,1);

// Skip-read only advances historically completed pages; stops before unread or
// at a decision, never chooses a branch. Manual/auto may still type unread text.
const s=R.create(p,{preferences:{textSpeed:10,skipDelayMs:25}});s.setMode('skipRead');assert.equal(s.view().mode,'manual');assert.equal(s.view().complete,false);
s.reveal();s.setMode('skipRead');assert.equal(s.view().mode,'skipRead');s.tick(25);assert.equal(s.view().kind,'choice');assert.equal(s.view().mode,'manual');
s.advance('left');s.setMode('skipRead');assert.equal(s.view().mode,'manual');s.reveal();s.rollback();s.rollback();
s.restart();s.setMode('skipRead');assert.equal(s.view().complete,true);s.tick(100);assert.equal(s.view().kind,'choice');assert.equal(s.snapshot().commandCount,1);
const seq=C.fresh(),seqStart=seq.scenes[0];seqStart.pages[0].text='已讀';seqStart.pages.push({id:'next_page',speaker:null,text:'未知',effects:[],cues:[]});
const sr=R.create(seq,{preferences:{textSpeed:10,skipDelayMs:10}});
sr.reveal();sr.restart();sr.setMode('skipRead');sr.tick(1000);
assert.equal(sr.view().page,'next_page');assert.equal(sr.view().mode,'manual');assert.equal(sr.view().visibleText,'');assert.equal(sr.snapshot().commandCount,1);
assert(!sr.snapshot().readPages.includes('next_page'));

// Auto timing is deterministic at millisecond resolution with partial glyph
// progress, never auto-selects, and resumes only after an explicit choice.
const a=R.create(p,{preferences:{textSpeed:7,autoDelayMs:75}}),b=R.create(p,{preferences:{textSpeed:7,autoDelayMs:75}});
a.setMode('auto');b.setMode('auto');a.tick(320);b.tick(100);b.tick(220);
assert.equal(a.view().visibleText,b.view().visibleText);assert.deepEqual(a.snapshot().pacing,b.snapshot().pacing);assert.deepEqual(a.current(),b.current());
a.tick(300);b.tick(200);b.tick(100);assert.equal(a.view().kind,'choice');assert.equal(b.view().kind,'choice');assert.equal(a.view().mode,'auto');assert.deepEqual(a.route(),b.route());
a.tick(60000);assert.equal(a.snapshot().commandCount,1);a.advance('right');a.tick(1000);assert.equal(a.view().kind,'end');assert.equal(a.view().mode,'manual');
assert.equal(a.backlog().length,2);assert.deepEqual(R.create(p).restore(a.serialize()).position,a.current());

// Reduced-motion and instant speed avoid typewriter while preserving the
// normal explicit choice and reader setting state.
const rm=R.create(p,{preferences:{reducedMotion:true,highContrast:true,fontScale:1.5,masterVolume:.5,musicVolume:.3}});
assert.equal(rm.view().visibleText,'A🐱中');assert.equal(rm.preferences().fontScale,1.5);assert.equal(rm.preferences().highContrast,true);
rm.setPreferences({masterVolume:.4,soundVolume:0,voiceVolume:.7});
assert.equal(rm.preferences().masterVolume,.4);assert.equal(rm.preferences().voiceVolume,.7);
const before=rm.preferences();assert.throws(()=>rm.setPreferences({fontScale:5}),/可及性/);assert.deepEqual(rm.preferences(),before);

// Auto with zero delay cannot spin forever on a cyclic route: explicit cap.
const cycle=C.fresh();cycle.scenes[0].next=cycle.entry;
const spinning=R.create(cycle,{preferences:{textSpeed:0,autoDelayMs:0}});spinning.setMode('auto');
const bounded=spinning.tick(0);assert.equal(bounded.advanced,R.MAX_ADVANCE_PER_TICK);assert.equal(bounded.capped,true);
assert.equal(spinning.route().length,R.MAX_ADVANCE_PER_TICK);assert.throws(()=>spinning.tick(-1));assert.throws(()=>spinning.tick(R.MAX_TICK_MS+1));

// Variants use the actual Core display resolution, not the source page text.
// Distinguish a previously read default page from a new authored tone variant.
const I=require('../src/interaction.js'),toneProject=fixture(),toneStart=toneProject.scenes[0];
toneProject.interaction=I.empty();
toneProject.interaction.flags=[{id:'met',initial:false}];
toneProject.interaction.tones=[{id:'warm',name:'Warm',initial:0}];
toneProject.interaction.dialogue=[{page:toneStart.pages[0].id,variants:[{id:'warm_variant',tone:'warm',text:'另一種說法',when:[{kind:'flag',flag:'met',value:true}]}]}];
toneProject.events=[{id:'turn_warm',name:'Turn warm',trigger:{kind:'choice',target:'loop'},once:true,when:[],effects:[],interactionActions:[{type:'set_flag',flag:'met',value:true}]}];
const tr=R.create(toneProject,{preferences:{textSpeed:10}});assert.equal(tr.view().text,'A🐱中');
tr.reveal();tr.advance();tr.advance('loop');
const resolved=C.dialogue(toneProject,tr.current());
assert.deepEqual([tr.view().page,tr.view().text,tr.view().speaker,tr.view().tone,tr.view().variant],[resolved.page,resolved.text,resolved.speaker,resolved.tone,resolved.variant]);
assert.equal(tr.view().totalCount,5);assert.equal(tr.backlog()[0].text,'A🐱中');assert.equal(tr.backlog()[1].text,'另一種說法');
tr.setMode('skipRead');assert.equal(tr.view().mode,'manual');assert.equal(tr.view().complete,false);
tr.reveal();assert(tr.snapshot().readPages.includes(toneStart.pages[0].id+':warm_variant'));assert(tr.snapshot().readPages.includes(toneStart.pages[0].id));
const variantSave=tr.serialize(),tr2=R.create(toneProject);tr2.restore(variantSave);
assert.deepEqual(tr2.current(),tr.current());assert.deepEqual(tr2.backlog(),tr.backlog());assert.equal(tr2.view().variant,'warm_variant');
tr2.rollback();assert.equal(tr2.view().kind,'choice');tr2.advance('loop');tr2.setMode('skipRead');assert.equal(tr2.view().mode,'skipRead');assert.equal(tr2.view().visibleText,'另一種說法');

// The reader save is strictly replayed; invalid state, choices, anchors, modes,
// pacing and unknown read IDs cannot replace a valid in-memory session.
function rejects(mut){const data=JSON.parse(safe);mut(data);assert.throws(()=>q.restore(JSON.stringify(data)));assert.equal(q.serialize(),safe);}
rejects(x=>x.revision='wrong');rejects(x=>x.position.state.cheat=true);rejects(x=>x.route[0].action='left');
rejects(x=>x.route[0].to.scene='missing');rejects(x=>x.readPages.push('unknown'));rejects(x=>x.readPages=[]);
rejects(x=>x.pacing.revealUnits=99999);rejects(x=>x.pacing.dwellMs=50);rejects(x=>x.mode='eval');
rejects(x=>x.preferences.highContrast='yes');rejects(x=>x.preferences.extra='ignored');
const revised=C.clone(p);revised.scenes[0].pages[0].text+=' edited';assert.throws(()=>R.create(revised).restore(safe),/版本/);

// RPG event failure while autoplay must stop rather than retry or corrupt the
// Core position, inventory and once markers.
const rp=C.fresh();rp.rpg=RPG.empty();rp.characters=[{id:'hero',name:'Hero'}];rp.rpg.locations=[{id:'town',name:'Town'}];rp.rpg.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{}}];
rp.rpg.actors=[{id:'hero',character:'hero',stats:{},items:{},coins:0,location:'town',equipment:{},schedule:[],skills:[]}];
const rpEnd=C.scene('Next');rp.scenes.push(rpEnd);rp.scenes[0].next=rpEnd.id;
rp.events=[{id:'bad',name:'Bad',trigger:{kind:'scene_enter',target:rpEnd.id},once:true,when:[],effects:[],rpgActions:[{type:'consume',actor:'hero',item:'potion'}]}];
const rr=R.create(rp,{preferences:{textSpeed:0,autoDelayMs:0}});rr.setMode('auto');
assert.throws(()=>rr.tick(0),/RPG 動作/);assert.equal(rr.view().mode,'manual');assert.equal(rr.view().kind,'continue');assert.equal(rr.route().length,1);assert.deepEqual(rr.current().firedEvents,[]);assert.equal(rr.current().rpg.actors.hero.items.potion,undefined);
assert.deepEqual(R.create(rp).restore(rr.serialize()).position,rr.current());

// Storage only writes after explicit save. Invalid version/settings or quota
// failure report non-success and fall back to validated defaults, never erase.
const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
const local=R.create(p,{storage:store});assert.equal(map.size,0);assert.equal(local.preferenceLoad().found,false);
local.setPreferences({fontScale:1.75,highContrast:true});assert.equal(map.size,0);assert.equal(local.savePreferences().ok,true);
assert.equal(R.create(p,{storage:store}).preferences().fontScale,1.75);
const raw=map.get(R.STORAGE_KEY);map.set(R.STORAGE_KEY,'malformed');const invalid=R.create(p,{storage:store});
assert.equal(invalid.preferenceLoad().ok,false);assert.equal(invalid.preferences().fontScale,1);assert.equal(map.get(R.STORAGE_KEY),'malformed');
map.set(R.STORAGE_KEY,raw);
const quota={getItem:()=>null,setItem:()=>{throw Error('quota');}};assert.equal(R.savePreferences(quota,R.DEFAULTS).ok,false);
assert.equal(R.loadPreferences(null).ok,false);assert.throws(()=>R.normalizePreferences({masterVolume:2}));

// Scoped keyboard helper returns actions without intercepting inputs, links,
// buttons, composing or modified shortcuts. Single-character keys opt-in.
const ev=(key,target={},extra={})=>({key,target,...extra});
assert.equal(R.keyboardAction(ev('Enter')),'advance');assert.equal(R.keyboardAction(ev('ArrowLeft')),'rollback');assert.equal(R.keyboardAction(ev('Escape')),'stop');
assert.equal(R.keyboardAction(ev('a')),null);assert.equal(R.keyboardAction(ev('a'),{characterShortcuts:true}),'toggleAuto');
assert.equal(R.keyboardAction(ev('Enter',{tagName:'INPUT'})),null);
assert.equal(R.keyboardAction(ev(' ',{tagName:'SPAN',parentElement:{tagName:'BUTTON'}})),null);
assert.equal(R.keyboardAction(ev('Enter',{isContentEditable:true})),null);
assert.equal(R.keyboardAction(ev('ArrowLeft',{getAttribute:x=>x==='role'?'slider':null})),null);
assert.equal(R.keyboardAction(ev('Enter',{}, {ctrlKey:true})),null);
assert.equal(R.keyboardAction(ev('Enter',{}, {isComposing:true})),null);
assert.equal(R.keyboardAction(ev('Enter',{}, {repeat:true})),null);
console.log('OK reader session: deterministic typing/auto/skip-read, rollback and active backlog, stable save replay, RPG failure, accessible settings/keyboard, explicit local preferences.');
