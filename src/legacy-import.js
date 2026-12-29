/* Read-only legacy DTO conversion. No source game code, assets, or dialogue bundled. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGELegacy=api;})(globalThis,function(C){
'use strict';
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const stableKey=(prefix,key)=>{let h=2166136261;for(let i=0;i<key.length;i++){h^=key.charCodeAt(i);h=Math.imul(h,16777619);}return prefix+'_'+(h>>>0).toString(16).padStart(8,'0');};
const text=x=>typeof x==='string'&&x.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x);
const empty=x=>x===undefined||x===null||x===''||(Array.isArray(x)&&!x.length)||(record(x)&&!Object.keys(x).length);
const maxBytes=20*1024*1024;
function importData(input,options={}){
 const report={errors:[],warnings:[],unsupported:[],counts:{scenes:0,pages:0,choices:0,characters:0,variables:0},mappings:{scenes:[],pages:[],choices:[]}};
 const fail=(path,why)=>report.errors.push({path,why});
 const block=(path,why)=>report.unsupported.push({path,why});
 const warn=(path,why)=>report.warnings.push({path,why});
 const keys=(obj,allowed,path)=>{if(!record(obj))return fail(path,'須為物件');for(const k of Object.keys(obj))if(!allowed.includes(k))block(path+'.'+k,'未知欄位，未證實可移植');};
 const array=(v,path,max)=>{if(!Array.isArray(v)||v.length>max){fail(path,'未提供陣列或超出上限 '+max);return [];}return v;};
 let root,format='unknown',project=null;
 const done=()=>({format,ok:!!project&&!report.errors.length&&!report.unsupported.length,project:report.errors.length||report.unsupported.length?null:project,report});
 try{const raw=typeof input==='string'?input:JSON.stringify(input);if(typeof raw!=='string'||raw.length>maxBytes)throw Error('輸入檔案超過 20 MB 或非 JSON');root=JSON.parse(raw);}catch(e){fail('$','JSON 無法讀取：'+e.message);return done();}
 if(!record(root)){fail('$','根值必須是 JSON 物件');return done();}
 function base(title,key,entry){
  if(!text(title))fail('title','標題不可為空白或含控制字元');
  return {format:'universal-game-project',schemaVersion:1,id:stableKey('project',key),title,entry,characters:[],variables:[],assets:[],tables:[],events:[],scenes:[]};
 }
 function mapping(source,prefix,seen,path,prefer){
  if(!text(source)){fail(path,'來源識別碼無效');return stableKey(prefix,path);}
  const target=prefer&&id(prefer)?prefer:id(source)?source:stableKey(prefix,source);
  if(seen.has(target))fail(path,'轉換後 ID 衝突或重複：'+target);
  seen.add(target);return target;
 }
 function iwt(root){
  let script=root,logic=null,direction=null;
  if(root.kind==='iwt-story-logic'){logic=root;direction=root.direction;}
  if(root.kind==='iwt-direction')direction=root;
  if(root.kind==='iwt-workspace'){
   keys(root,['kind','schema','title','logic','profiles','layoutDraft','translations'],'$');
   for(const k of ['profiles','layoutDraft','translations'])if(!empty(root[k]))block('$.'+k,'工作區人物／構圖／翻譯未可完整轉換；請改用劇本或條件工作台匯出檔');
   logic=root.logic;direction=logic?.direction;
  }
  if(logic){
   keys(logic,['kind','schema','direction','flags','lineRules','choiceRules','cueRules','interactions','fixedEnding','continuityRules','localization'],'logic');
   if(logic.kind!=='iwt-story-logic'||logic.schema!==1)fail('logic','IWT 條件檔版本不支援');
   for(const k of ['cueRules','interactions','fixedEnding','continuityRules','localization'])if(!empty(logic[k]))block('logic.'+k,'無相等的通用語義，需人工遷移');
  }
  if(direction){
   keys(direction,['kind','schema','script','compositions','cues'],'direction');
   if(direction.kind!=='iwt-direction'||direction.schema!==1)fail('direction','IWT 演出檔版本不支援');
   for(const k of ['compositions','cues'])if(!empty(direction[k]))block('direction.'+k,'演出／素材語義未等價，不會刪除');
   script=direction.script;
  }
  if(!record(script)||script.schema!==1) {fail('script','IWT 劇本 schema 1 不存在');return;}
  keys(script,['schema','title','entry','scenes','stablePages'],'script');
  if(own(script,'stablePages')&&script.stablePages!==true)fail('script.stablePages','來源穩定 ID 標記無效');
  const scenes=array(script.scenes,'script.scenes',1000),sceneIds=new Set(),pageIds=new Set(),choiceIds=new Set(),sceneMap=new Map(),pageMap=new Map(),choiceMap=new Map();
  for(const [i,s] of scenes.entries()){
   const where='script.scenes['+i+']';if(!record(s)){fail(where,'場次須為物件');continue;}
   keys(s,['id','sceneKey','title','lines','choices','next'],where);
   if(!/^[a-z][a-z0-9_]{0,39}$/.test(s.id??'')||sceneMap.has(s.id)){fail(where+'.id','來源場次 ID 無效或重複');continue;}
   if((script.stablePages||own(s,'sceneKey'))&&!/^s_[0-9a-f]{32}$/.test(s.sceneKey??''))fail(where+'.sceneKey','來源穩定場次 ID 無效');
   const target=mapping(s.id,'scene',sceneIds,where+'.id',s.sceneKey);sceneMap.set(s.id,target);report.mappings.scenes.push({source:s.id,target});
  }
  project=base(script.title,'iwt:'+String(script.entry)+':'+(sceneMap.get(script.entry)||''),sceneMap.get(script.entry));
  if(!sceneMap.has(script.entry))fail('script.entry','入口場次不存在');
  const chars=new Map();
  function speaker(s,where){
   if(s==='narrator')return null;
   if(!id(s)){fail(where,'發言角色 ID 無效');return null;}
   if(!chars.has(s)){
    const custom=record(options.castNames)&&own(options.castNames,s)?options.castNames[s]:undefined;
    if(custom!==undefined&&!text(custom))fail(where,'角色顯示名稱無效');
    if(custom===undefined)warn(where,'IWT 劇本只有角色鍵；暫以鍵為名稱，可用 options.castNames 指定原顯示名稱');
    chars.set(s,{id:s,name:custom===undefined?s:custom});
   }return s;
  }
  for(const [i,s] of scenes.entries()){
   if(!record(s)||!sceneMap.has(s.id))continue;
   const sid=sceneMap.get(s.id),where='script.scenes['+i+']';
   if(!text(s.title))fail(where+'.title','標題無效');
   if(typeof s.next!=='string')fail(where+'.next','IWT next 須為字串');
   if(s.next&&!sceneMap.has(s.next))fail(where+'.next','目的場次不存在');
   const scene={id:sid,title:s.title,pages:[],choices:[],next:s.next?sceneMap.get(s.next):null};
   const lines=array(s.lines,where+'.lines',10000);
   if(!lines.length)fail(where+'.lines','不得為空');
   for(const [j,l] of lines.entries()){
    const path=where+'.lines['+j+']';if(!record(l)){fail(path,'台詞須為物件');continue;}
    keys(l,['speaker','text','pageId'],path);
    if(!text(l.text))fail(path+'.text','台詞不可為空白或含控制字元');
    if((script.stablePages||own(l,'pageId'))&&!/^p_[0-9a-f]{32}$/.test(l.pageId??''))fail(path+'.pageId','來源穩定頁 ID 無效');
    const page=mapping(sid+':'+j,'page',pageIds,path,l.pageId);
    const pg={id:page,speaker:speaker(l.speaker,path+'.speaker'),text:l.text,effects:[],cues:[]};
    scene.pages.push(pg);pageMap.set(s.id+':'+j,{source:l,output:pg});report.mappings.pages.push({scene:s.id,index:j,source:l.pageId??null,target:page});
   }
   const choices=array(s.choices,where+'.choices',1000);
   if(choices.length&&s.next)fail(where,'選項與自動接續衝突');
   for(const [j,c] of choices.entries()){
    const path=where+'.choices['+j+']';if(!record(c)){fail(path,'選項須為物件');continue;}
    keys(c,['text','target'],path);
    if(!text(c.text)||/[\r\n\t]/.test(c.text))fail(path+'.text','選項文字無效');
    if(!sceneMap.has(c.target))fail(path+'.target','目的場次不存在');
    const cid=mapping(sid+':'+j,'choice',choiceIds,path);
    const ch={id:cid,label:c.text,target:sceneMap.get(c.target),when:[],effects:[]};scene.choices.push(ch);choiceMap.set(s.id+':'+j,{source:c,output:ch});
    report.mappings.choices.push({scene:s.id,index:j,source:null,target:cid});
   }
   project.scenes.push(scene);
  }
  project.characters=[...chars.values()];
  if(!script.stablePages)warn('script.stablePages','未啟用來源穩定頁 ID；以場次鍵與索引產生可重複 ID，重排會改變索引映射');
  if(logic){
   const flags=array(logic.flags,'logic.flags',40),vars=new Set();
   for(const [i,f] of flags.entries()){
    const path='logic.flags['+i+']';if(!record(f)){fail(path,'旗標須為物件');continue;}keys(f,['id','title','type','initial','min','max'],path);
    if(!id(f.id)||vars.has(f.id)||typeof f.title!=='string'){fail(path,'旗標 ID、名稱無效或重複');continue;}
    vars.add(f.id);if(!['bool','int'].includes(f.type)){block(path+'.type','僅支援 bool/int');continue;}
    project.variables.push({id:f.id,name:f.title,type:f.type,initial:f.initial,...(f.type==='int'?{min:f.min,max:f.max}:{})});
   }
   function rules(rows,map,choice){
    for(const [i,r] of array(rows,choice?'logic.choiceRules':'logic.lineRules',10000).entries()){
     const path=(choice?'logic.choiceRules':'logic.lineRules')+'['+i+']';
     if(!record(r)){fail(path,'規則須為物件');continue;}
     keys(r,choice?['scene','index','anchor','effects','when','tones']:['scene','index','anchor','effects'],path);
     const k=r.scene+':'+r.index,item=map.get(k);
     if(typeof r.scene!=='string'||!Number.isInteger(r.index)||r.index<0||!item||item.ruleSeen){fail(path,'錨點缺失／重複');continue;}
     item.ruleSeen=true;
     const a=r.anchor,src=item.source;
     if(!record(a)||a.text!==src.text||a[choice?'target':'speaker']!==src[choice?'target':'speaker']||(!choice&&a.pageId&&a.pageId!==src.pageId)){fail(path+'.anchor','錨點文字／身份或去向不符，應先在原編輯器重綁');continue;}
     keys(a,choice?['text','target']:['text','speaker','pageId'],path+'.anchor');
     for(const [j,e] of array(r.effects,path+'.effects',64).entries()){
      const x=path+'.effects['+j+']';if(!record(e)){fail(x,'效果須為物件');continue;}
      if(!['set','add'].includes(e.kind)){block(x,'留痕或其他效果的執行語義不相等');continue;}
      keys(e,['kind','flag','value'],x);if(!vars.has(e.flag))fail(x+'.flag','未知旗標');
      item.output.effects.push({variable:e.flag,op:e.kind,value:e.value});
     }
     if(choice){
      if(!Array.isArray(r.tones)){fail(path+'.tones','口氣版本須為陣列');}else if(r.tones.length)block(path+'.tones','依留痕切換文字尚未支援');
      for(const [j,c] of array(r.when,path+'.when',64).entries()){
       const x=path+'.when['+j+']';if(!record(c)){fail(x,'條件須為物件');continue;}
       if(c.kind!=='flag'){block(x,'留痕或其他條件尚未支援');continue;}
       keys(c,['kind','flag','op','value'],x);if(!vars.has(c.flag))fail(x+'.flag','未知旗標');
       item.output.when.push({variable:c.flag,op:c.op,value:c.value});
      }
     }
    }
   }
   rules(logic.lineRules,pageMap,false);rules(logic.choiceRules,choiceMap,true);
  }
 }
 function venus(root){
  if(root.schemaVersion!==1){fail('schemaVersion','僅支援移植快照 schemaVersion 1');return;}
  keys(root,['format','schemaVersion','version','content','project','presentation'],'$');
  if(typeof root.version!=='string')fail('version','遊戲版本須為字串');
  if(!record(root.content)||!record(root.project)||!record(root.presentation)){fail('$','缺少 content、project 或 presentation');return;}
  const content=root.content,source=root.project;
  // A real shipping portable snapshot has engine-specific dynamic subsystems. No speculative runtime interpretation.
  for(const k of Object.keys(content))if(!['scenes','systems'].includes(k)&&!empty(content[k]))block('content.'+k,'引擎專屬內容未移植');
  for(const k of Object.keys(source))if(!['format','id','title'].includes(k)&&!empty(source[k]))block('project.'+k,'作者覆寫／RPG／素材資料不可省略');
  if(!empty(root.presentation))block('presentation','演出及素材索引尚無語義對等轉換');
  if(source.format!=='venus-studio-2')fail('project.format','只接受已驗證的 venus-studio-2 專案格式');
  if(!text(source.id)||!text(source.title))fail('project','專案 ID 或標題無效');
  const systems=content.systems;
  if(!record(systems)){fail('content.systems','缺少入口系統定義');return;}
  for(const k of Object.keys(systems))if(k!=='entry'&&!empty(systems[k]))block('content.systems.'+k,'原始狀態／能力／專屬規則未移植');
  const scenes=array(content.scenes,'content.scenes',1000),sceneIds=new Set(),pageIds=new Set(),choiceIds=new Set(),sceneMap=new Map();
  for(const [i,s] of scenes.entries()){
   const where='content.scenes['+i+']';if(!record(s)){fail(where,'場次須為物件');continue;}
   if(!text(s.id)||sceneMap.has(s.id)){fail(where+'.id','來源場次 ID 無效或重複');continue;}
   const target=mapping(s.id,'scene',sceneIds,where+'.id');sceneMap.set(s.id,target);report.mappings.scenes.push({source:s.id,target});
  }
  project=base(source.title,'venus:'+source.id,sceneMap.get(systems.entry));
  if(!sceneMap.has(systems.entry))fail('content.systems.entry','入口不存在');
  const chars=new Map();
  for(const [i,s] of scenes.entries()){
   if(!record(s)||!sceneMap.has(s.id))continue;
   const where='content.scenes['+i+']',sid=sceneMap.get(s.id);
   if(!text(s.title))fail(where+'.title','標題無效');
   // Only declarative ordinary scenes; don't use editor preview text or dynamic providers.
   if(s.kind!=='main')block(where+'.kind','非已驗證靜態普通場次，可能由引擎介入');
   for(const k of Object.keys(s))if(!['id','kind','title','speaker','text','choices','editor'].includes(k)&&!empty(s[k]))block(where+'.'+k,'動態字段／畫面演出未移植');
   if(!empty(s.editor))warn(where+'.editor','編輯器目錄只作預覽，不會替代實際內容');
   let speaker=null;
   if(text(s.speaker)){
    if(!chars.has(s.speaker))chars.set(s.speaker,{id:stableKey('char',s.speaker),name:s.speaker});
    speaker=chars.get(s.speaker).id;
   }else if(!empty(s.speaker))block(where+'.speaker','發言角色不是靜態文字');
   if(!text(s.text))block(where+'.text','動態或非靜態內文，未用目錄文字代替');
   const pid=mapping(sid+':0','page',pageIds,where+'.text');
   report.mappings.pages.push({scene:s.id,index:0,source:null,target:pid});
   const scene={id:sid,title:s.title,pages:[{id:pid,speaker,text:typeof s.text==='string'?s.text:'',effects:[],cues:[]}],choices:[],next:null};
   for(const [j,c] of array(s.choices,where+'.choices',1000).entries()){
    const x=where+'.choices['+j+']';if(!record(c)){fail(x,'選項須為物件');continue;}
    for(const k of Object.keys(c))if(!['choiceId','text','to'].includes(k)&&!empty(c[k]))block(x+'.'+k,'條件、效果、檢定或引擎指定轉移不可省略');
    if(!text(c.text))block(x+'.text','動態或空白選項');
    if(!sceneMap.has(c.to))block(x+'.to','轉移並非已知靜態場次');
    if(!text(c.choiceId))fail(x+'.choiceId','需要原始命令穩定 ID');
    const cid=mapping(sid+':'+c.choiceId,'choice',choiceIds,x);
    report.mappings.choices.push({scene:s.id,index:j,source:c.choiceId,target:cid});
    scene.choices.push({id:cid,label:typeof c.text==='string'?c.text:'',target:sceneMap.get(c.to),when:[],effects:[]});
   }
   project.scenes.push(scene);
  }
  project.characters=[...chars.values()];
 }
 if(root.format==='venus-dream'){format='venus-dream';venus(root);}
 else if(root.format==='venus-studio-2'){format='venus-studio-2';block('$','僅含作者覆寫，缺少正式場景資料；請使用原編輯器「匯出移植資料」');}
 else if(['iwt-story-logic','iwt-direction','iwt-workspace'].includes(root.kind)||root.schema===1&&Array.isArray(root.scenes)&&!own(root,'kind')&&!own(root,'format')){format=root.kind||'iwt-script';iwt(root);}
 else fail('$','不支援的來源格式或版本');
 if(project){
  report.counts.scenes=project.scenes.length;report.counts.pages=project.scenes.reduce((n,s)=>n+s.pages.length,0);
  report.counts.choices=project.scenes.reduce((n,s)=>n+s.choices.length,0);report.counts.characters=project.characters.length;report.counts.variables=project.variables.length;
  if(!report.errors.length&&!report.unsupported.length){
   const result=C.validate(project);for(const e of result.errors)fail('UGE',e);for(const w of result.warnings)warn('UGE',w);
  }
 }
 return done();
}
return {importData};
});
