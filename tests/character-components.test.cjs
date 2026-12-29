'use strict';
const assert=require('node:assert/strict'),C=require('../src/core.js'),D=require('../src/direction.js'),X=require('../src/character-components.js'),W=require('../src/web-adapter.js');
const asset=(id,path,status='approved')=>({id,name:id,kind:'image',path,status,notes:''});
const variant=(id,asset,x=.5,y=1,scale=1,opacity=1)=>({id,name:id,asset,x,y,scale,opacity});
function fixture(){
 const p=C.fresh();p.characters=[{id:'hero',name:'Hero'},{id:'friend',name:'Friend'}];
 p.assets=[asset('body_idle','sprites/body_idle.png'),asset('body_turn','sprites/body_turn.png'),asset('face_smile','sprites/face_smile.png'),asset('coat','sprites/coat.png')];
 p.characterComponents={schemaVersion:1,profiles:[{
  character:'hero',components:[
   // Deliberately not sorted by layer. Compiler must use explicit layers.
   {slot:'hero_face',kind:'expression',role:'expression',layer:30,variants:[variant('smile','face_smile',.55,.7,.4,.9)]},
   {slot:'hero_coat',kind:'clothing',role:'body',layer:20,variants:[variant('winter','coat',.5,1,1,.8)]},
   {slot:'hero_body',kind:'pose',role:'body',layer:10,variants:[variant('idle','body_idle'),variant('turn','body_turn',.65,1,1.2,1)]},
  ],looks:[
   {id:'normal',name:'Normal',parts:[{slot:'hero_face',variant:'smile'},{slot:'hero_body',variant:'idle'},{slot:'hero_coat',variant:'winter'}]},
   {id:'turning',name:'Turning',parts:[{slot:'hero_body',variant:'turn'},{slot:'hero_face',variant:null},{slot:'hero_coat',variant:'winter'}]},
   {id:'hidden',name:'Hidden',parts:[{slot:'hero_coat',variant:null},{slot:'hero_body',variant:null},{slot:'hero_face',variant:null}]},
  ]
 }]};
 return p;
}
const p=fixture(),old=JSON.stringify(p),pg=p.scenes[0].pages[0],target={scene:p.entry,page:pg.id};
const req=(look,batchId,at=0,durationMs=0)=>({character:'hero',look,at,durationMs,batchId});
assert.deepEqual(X.validate(C.fresh()).errors,[]);assert.deepEqual(X.validate(p).errors,[]);
const cues=X.compileLook(p,req('normal','first'));
assert.deepEqual(cues.map(c=>[c.slot,c.layer,c.asset,c.role]),[
 ['hero_body',10,'body_idle','body'],['hero_coat',20,'coat','body'],['hero_face',30,'face_smile','expression']
]);
assert.deepEqual(cues.map(c=>c.id),['first_1','first_2','first_3']);
assert.deepEqual([cues[2].x,cues[2].y,cues[2].scale,cues[2].opacity],[.55,.7,.4,.9]);
assert(cues.every(c=>c.character==='hero'));
assert.equal(JSON.stringify(p),old);assert.deepEqual(pg.cues,[]);
const inserted=X.insertLook(p,{...target,...req('normal','first')});
assert.equal(JSON.stringify(p),old);assert.equal(inserted.project.scenes[0].pages[0].cues.length,3);
assert.deepEqual(D.validate(inserted.project).errors,[]);
let compiled=D.compilePage(inserted.project,inserted.project.scenes[0].pages[0]),display=D.sample(compiled,0);
assert.deepEqual(display.sprites.map(x=>x.slot),['hero_body','hero_coat','hero_face']);
assert.equal(display.sprites[2].opacity,.9);
const update=X.insertLook(inserted.project,{...target,...req('turning','second',100,200)});
const result=update.project.scenes[0].pages[0];
assert.deepEqual(update.cues.map(c=>[c.slot,c.type]),[['hero_body','sprite.set'],['hero_coat','sprite.set'],['hero_face','sprite.remove']]);
assert.equal(update.cues[2].durationMs,undefined);
compiled=D.compilePage(update.project,result);const middle=D.sample(compiled,200),end=D.sample(compiled,300);
assert.deepEqual(middle.sprites.map(s=>s.slot),['hero_body','hero_coat']);
assert.equal(middle.sprites[0].asset,'body_turn');
assert(Math.abs(middle.sprites[0].x-.575)<1e-9);
assert.equal(end.sprites[0].x,.65);assert.equal(end.sprites[0].scale,1.2);
const hidden=X.insertLook(update.project,{...target,...req('hidden','hide',500)});
assert.equal(D.sample(D.compilePage(hidden.project,hidden.project.scenes[0].pages[0]),500).sprites.length,0);

// Explicit projection creates an independent executable copy, not a mutation
// and not an adapter-side silent ignore. Existing materialized cues remain.
assert.throws(()=>X.runtimeProjection(hidden.project),/明確核准/);
const projected=X.runtimeProjection(hidden.project,{acknowledgeAuthoringOnly:true});
assert(!Object.hasOwn(projected.project,'characterComponents'));assert(hidden.project.characterComponents);
assert.deepEqual(projected.project.scenes[0].pages[0].cues,hidden.project.scenes[0].pages[0].cues);
assert(projected.warnings.length===1);assert.deepEqual(D.validate(projected.project).errors,[]);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
const webOptions={media:projected.project.assets.map(a=>({id:a.id,mime:'image/png',bytes:png}))};
assert.throws(()=>W.compile(hidden.project,webOptions),/characterComponents/);
assert(W.compile(projected.project,webOptions).includes('"mime":"image/png"'));

assert.equal(JSON.stringify(p),old);

// Invalid author data and unknown metadata are refused, not normalized.
function invalid(fn){const q=fixture();fn(q);assert(X.validate(q).errors.length);assert.throws(()=>X.runtimeProjection(q,{acknowledgeAuthoringOnly:true}));}
invalid(q=>q.characterComponents.schemaVersion=2);
invalid(q=>q.characterComponents.extra=true);
invalid(q=>q.characterComponents.profiles[0].character='missing');
invalid(q=>q.characterComponents.profiles.push(q.characterComponents.profiles[0]));
invalid(q=>q.characterComponents.profiles[0].components[1].slot='hero_face');
invalid(q=>q.characterComponents.profiles[0].components[1].layer=30);
invalid(q=>q.characterComponents.profiles[0].components[0].role='background');
invalid(q=>q.characterComponents.profiles[0].components[0].variants[0].x=1.1);
invalid(q=>q.characterComponents.profiles[0].components[0].variants[0].opacity=-1);
invalid(q=>delete q.characterComponents.profiles[0].components[0].variants[0].scale);
invalid(q=>q.characterComponents.profiles[0].components[0].variants[0].asset='missing');
invalid(q=>q.assets[2].status='draft');
invalid(q=>q.assets[2].path='../outside.png');
invalid(q=>q.assets[2].path='https://example.invalid/art.png');
invalid(q=>q.assets[2].path='sprites/x.svg');
invalid(q=>q.characterComponents.profiles[0].looks[0].parts.pop());
invalid(q=>q.characterComponents.profiles[0].looks[0].parts[0].variant='idle');
invalid(q=>q.characterComponents.profiles[0].looks[0].parts[0].variant='__guess__');
invalid(q=>q.characterComponents.profiles[0].looks[0].parts[0].slot='unknown');
invalid(q=>q.characterComponents.profiles[0].looks.push(q.characterComponents.profiles[0].looks[0]));
invalid(q=>q.characterComponents.profiles.push({character:'friend',components:[{slot:'hero_body',kind:'pose',role:'body',layer:10,variants:[]}],looks:[]}));

// Invalid insertion cannot overwrite manual cues, take over another character
// slot, grow an explicit page timeline or exceed the existing cue cap.
assert.throws(()=>X.insertLook(inserted.project,{...target,...req('turning','conflict',0)}),/相同 slot/);
assert.throws(()=>X.compileLook(inserted.project,req('turning','first')),/cue ID 已存在/);
assert.throws(()=>X.compileLook(p,req('hidden','bad',0,100)),/立即移除/);
assert.throws(()=>X.compileLook(p,{...req('normal','a'),at:-1}),/時間/);
assert.throws(()=>X.insertLook(p,{...target,page:'missing',...req('normal','bad')}),/目標/);
const occupied=fixture();occupied.scenes[0].pages[0].cues=[{...cues[0],id:'manual',character:'friend'}];
assert.throws(()=>X.insertLook(occupied,{...target,...req('normal','bad',100)})); // Target IDs differ; explicit real target checked below.
const ot={scene:occupied.entry,page:occupied.scenes[0].pages[0].id};
assert.throws(()=>X.insertLook(occupied,{...ot,...req('normal','bad',100)}),/不屬於此角色/);
const unknown=fixture();unknown.scenes[0].pages[0].cues=[{...cues[0],id:'manual'}];delete unknown.scenes[0].pages[0].cues[0].character;
assert.throws(()=>X.insertLook(unknown,{scene:unknown.entry,page:unknown.scenes[0].pages[0].id,...req('normal','bad',100)}),/不屬於此角色/);
const layer=fixture();layer.scenes[0].pages[0].cues=[{...cues[0],id:'manual',slot:'unrelated',character:'friend'}];
assert.throws(()=>X.insertLook(layer,{scene:layer.entry,page:layer.scenes[0].pages[0].id,...req('normal','bad')}),/相同圖層/);
const short=fixture();short.scenes[0].pages[0].direction={durationMs:100};
assert.throws(()=>X.insertLook(short,{scene:short.entry,page:short.scenes[0].pages[0].id,...req('normal','bad',100,100)}),/時長不足/);
assert.equal(short.scenes[0].pages[0].direction.durationMs,100);
const full=fixture();full.scenes[0].pages[0].cues=Array.from({length:D.maxCues-2},(_,i)=>({id:'cue_'+i,at:i,type:'sprite.remove',slot:'unrelated'}));
assert.throws(()=>X.insertLook(full,{scene:full.entry,page:full.scenes[0].pages[0].id,...req('normal','bad',500)}),/容量/);
console.log('OK character components: explicit stable slots/layers, approved image refs, full looks/removal, geometry/cue parity, immutable insertion/conflicts, explicit runtime copy.');
