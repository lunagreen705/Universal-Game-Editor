(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGERenpy=api;})(globalThis,function(C){
'use strict';
const py=x=>typeof x==='boolean'?(x?'True':'False'):JSON.stringify(x);
const q=s=>JSON.stringify(s.replace(/\[/g,'[[').replace(/\{/g,'{{'));
function preflight(p){
 const v=C.validate(p);let errors=[...v.errors],warnings=[...v.warnings];if(errors.length)return {errors,warnings};
 if(p.rpg!=null||p.rpgSeed!==undefined||p.events?.some(e=>e.rpgActions?.length))errors.push('此 Ren’Py 輸出器尚不支援 RPG 模組。');
 if(p.assets.length||p.tables.length||p.scenes.some(s=>s.pages.some(pg=>pg.cues.length||pg.direction!==undefined)))errors.push('此 Ren’Py 輸出器尚不支援素材、資料表、演出 cue；不會默默捨棄內容。');
 function exact(obj,keys,label){if(Object.keys(obj).some(k=>!keys.includes(k)))errors.push('Ren’Py 輸出尚不支援額外欄位：'+label);}
 exact(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events'],'專案');
 for(const c of p.characters)exact(c,['id','name'],'角色 '+c.id);
 for(const v of p.variables)exact(v,['id','name','initial','type',...(v.type==='int'?['min','max']:v.type==='enum'?['options']:[])],'變數 '+v.id);
 for(const s of p.scenes){exact(s,['id','title','pages','choices','next'],'場次 '+s.id);for(const pg of s.pages)exact(pg,['id','speaker','text','effects','cues'],'頁 '+pg.id);for(const c of s.choices)exact(c,['id','label','target','when','effects'],'選項 '+c.id);}
 if(!errors.length){const scan=C.scan(p);errors.push(...scan.errors);if(scan.truncated||scan.dead.length)errors.push('尚有死路或路線未完成驗證');}
 return {errors,warnings};
}
function compile(p){
 if(p?.assets?.length||p?.tables?.length||p?.scenes?.some(s=>s?.pages?.some(pg=>pg?.cues?.length||pg?.direction!==undefined)))throw Error('此 Ren’Py 輸出器尚不支援素材、資料表、演出 cue；不會默默捨棄內容。');const v=preflight(p);if(v.errors.length)throw Error(v.errors.join('；'));
 const out=['# Universal Game Editor: isolated draft (not production integration).'];
 for(const c of p.characters)out.push('define uge_'+c.id+' = Character('+q(c.name)+')');
 out.push('default uge_state = {}','default uge_fired = []','label start:','    $ uge_state = '+('{'+p.variables.map(v=>py(v.id)+': '+py(v.initial)).join(', ')+'}'),'    $ uge_fired = []','    jump uge_scene_'+p.entry);
 const effects=(arr,indent)=>{for(const r of arr){const v=p.variables.find(v=>v.id===r.variable),slot='uge_state['+py(r.variable)+']';out.push(indent+'$ uge_state = dict(uge_state, **{'+py(r.variable)+': '+(r.op==='set'?py(r.value):'min('+v.max+', max('+v.min+', '+slot+' + ('+r.value+')))')+'})');}};
 const cond=arr=>arr.map(r=>'uge_state['+py(r.variable)+'] '+({eq:'==',ne:'!=',lt:'<',lte:'<=',gt:'>',gte:'>='})[r.op]+' '+py(r.value)).join(' and ')||'True';
 function events(kind,target,indent){for(const e of p.events||[]){if(e.trigger.kind!==kind||e.trigger.target!==target)continue;
  const check=(e.once?py(e.id)+' not in uge_fired and ':'')+'('+cond(e.when)+')';
  out.push(indent+'if '+check+':');effects(e.effects,indent+'    ');
  if(e.once)out.push(indent+'    $ uge_fired = sorted(uge_fired + ['+py(e.id)+'])');
  else if(!e.effects.length)out.push(indent+'    pass');
 }}
 for(const s of p.scenes){out.push('','label uge_scene_'+s.id+':');events('scene_enter',s.id,'    ');
  for(const pg of s.pages){effects(pg.effects,'    ');events('page_enter',pg.id,'    ');out.push('    '+(pg.speaker?'uge_'+pg.speaker+' ':'')+q(pg.text));}
  if(s.choices.length){out.push('    menu:');for(const c of s.choices){out.push('        '+q(c.label)+' if '+cond(c.when)+':');effects(c.effects,'            ');events('choice',c.id,'            ');out.push('            jump uge_scene_'+c.target);}}
  else out.push(s.next?'    jump uge_scene_'+s.next:'    return');
 }
 return out.join('\n')+'\n';
}
return {preflight,compile};
});
