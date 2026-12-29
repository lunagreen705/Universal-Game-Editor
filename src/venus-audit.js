// Read-only audit of a user-selected Venus portable snapshot. No source content bundled.
(function(root,f){const api=f(typeof module==='object'?require('./review.js'):root.UGEReview,typeof module==='object'?require('./legacy-import.js'):root.UGELegacy);if(typeof module==='object')module.exports=api;else root.UGEVenusAudit=api;})(globalThis,function(R,L){
'use strict';
const FORMAT='uge-venus-migration-audit',VERSION=1,MAX_BYTES=20*1024*1024,MAX_ROWS=16000,MAX_FIELDS=110000,MAX_TABLES=5000,MAX_EXPRESSIONS=4000,MAX_ISSUES=5000;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(o,k)=>record(o)&&Object.hasOwn(o,k),text=x=>typeof x==='string'&&!!x.trim(),cmp=(a,b)=>a<b?-1:a>b?1:0;
const type=x=>x===null?'null':Array.isArray(x)?'array':typeof x;
const pointer=(base,key)=>base+'/'+String(key).replace(/~/g,'~0').replace(/\//g,'~1');
const stamp=(prefix,x)=>prefix+'_'+R.fingerprint(x).split(':')[1].slice(0,32);
const domains={
 'root':['source_contract','來源快照根契約。'],
 'project.format':['source_contract','原作者格式。'],
 'project.id':['source_contract','原作者專案識別鍵。'],
 'project.title':['source_contract','原作者專案標題。'],
 'content.scenes':['narrative','普通靜態幕的 ID、文字和一般分支已有嚴格子集；動態幕需先重建可見命令及結算順序。'],
 'content.edition':['continuity','回憶、旗標、可改道目標及跨部規則需原狀態與順序對照。'],
 'content.actors':['cast','旅伴、人格、招募、關係與台詞需資料及當下狀態共同投影。'],
 'content.world':['world','地圖、街坊、時段、勢力與經濟需世界狀態和具名查詢。'],
 'content.systems':['rpg','初始值、能力、戰鬥、經濟和規則來源需原生狀態與數值對照。'],
 'content.chapter':['chapter','章節排程、職業差異、經濟上限與難度不可直接套通用 RPG。'],
 'content.defaults':['editor_defaults','原編輯器補齊、驗證字典及出廠值；不可與作者覆寫重複套用。'],
 'content.variants':['variants','原生 getScene 按條件與順序合成選項／文本，需相容合成器。'],
 'content.dialogue':['dialogue','引擎挑選台詞、提示與手記，不能把字典預覽當成內容路線。'],
 'content.journey':['journey','季節、證物、終審、跨部選擇及行囊／回溯相依，需原生旅程狀態驗收。'],
 'content.journeyWriting':['journey_writing','原生動態幕及已可見命令按場景鍵和本地選項鍵套文案；不得以陣列位置或文字替代。'],
 'content.effects':['effects','分階段且有順序的旗標、證詞、關係、同意與改道效果尚未相容。'],
 'content.relics':['relics','物品取得來源、不可買賣、奇物效果與行囊帳冊需要原生規則。'],
 'project.actors':['author_cast','作者角色覆寫及 base／profile 依賴，名字可作獨立候選資料。'],
 'project.patches':['author_patches','原作場景覆寫需對照原命令 ID、條件可見性與最後套用順序。'],
 'project.events':['author_events','地方事件與節點用 ink:、useKey；觸發、消耗、結算與回溯需完整映射。'],
 'project.zones':['author_world','作者地點覆寫；座標、開放時段、路徑需讀原生世界規則。'],
 'project.shops':['author_trade','作者店址、商品、勢力折扣與動態商價需要一致的交易規則。'],
 'project.wares':['author_items','原商品覆寫；效力、槽位、交易及來源條件不能以普通物品替代。'],
 'project.foes':['author_battle','敵方 AC、攻擊模式、談判、破防及掉落需原生結算，不等同通用回合技能。'],
 'project.careers':['author_jobs','職業流派、數值、骰子、訓練與原生限制尚待映射。'],
 'project.memories':['author_memory','記憶持有人、來源、取得條件與旅伴招募相依。'],
 'project.media':['media','素材索引、授權、原檔、音畫 cue 與圖鑑／解鎖需素材核對及演出對照。'],
 'project.theatre':['theatre','幻象劇場的分鏡、轉場、音效、特效與播放條件尚未映射。'],
 'project.rules337':['rules_override','作者規則覆寫優先於出廠設定；不可改以通用 RPG 預設。'],
 'project.journeyPatches':['journey_patches','旅程改稿按穩定場景及命令鍵、條件版本優先順序繼承，需原生執行器。'],
 'presentation.portraits':['portraits','立繪造型索引、顯示條件與圖檔未移植。'],
 'presentation.choices':['choice_presentation','顯示、隱藏、頁面及音效參數需互動呈現對照。'],
 'presentation.album':['gallery','圖鑑、場景背景、索引及揭露條件不能充作已取得資料。'],
 'presentation.vera':['theatre','演出預設的鏡頭、左右配置、時長與效果需原生演出對照。']
};
const directFields={
 'content.scenes':['id','kind','title','art','cast','speaker','caption','text','choices','editor','voice'],
 'content.scenes[].choices':['choiceId','text','to','h','attr','rel','flags','trait','gold','when','cond','provide','roll','stage','hint','time','rep','cost','effect','effects','require','item','items','ink','skill','dc','fail','ending','foe','peace','bond','renown','local','remove','redirect','extra','consent350','discover','free','job','rest','short','trial'],
 'project.actors':['id','name','base','bio','faces','profile'],
 'project.events':['id','title','place','start','stop','when','nodes'],
 'project.events[].nodes':['id','title','text','choices','speaker','art','bg','face','voice','extra'],
 'project.events[].nodes[].choices':['text','to','fx','time','when','stat','skill','dc','fail','ending','foe','peace','extra'],
 'project.zones':['id','name','x','y','desc'],
 'project.shops':['id','place','name','say','faction','discount','surcharge'],
 'project.wares':['id','name','price','qty','desc','shop','kind','power','hit','damage','skillHit','skillDamage','ac','resist','wis','cha','int','buyer','bids'],
 'project.foes':['id','name','hp','ac','attack','extra','talk','pattern','line','art','look','gold','breakMax','origin338'],
 'project.careers':['id','name','template','stat','skill','art','cost','dice','bonus','study'],
 'project.memories':['id','name','owner','line'],
 'project.media.assets':['id','name','kind','ext','file','source','author','license','hash','bytes','group','variant','tags','unlock','detail'],
 'project.media.cues':['cg','frame','transition','duration','tracks','film','filmEnd','galleryOnly','weather','light'],
 'project.journeyPatches.rows':['id','scene','when','fields','choices'],
 'content.journeyWriting.nodes':['id','part','node','name','trigger','choices','mode','season','tale','late','round','road','day','page','ending'],
 'content.relics.goods':['id','name','part','price','source','effect'],
 'content.relics.relics':['id','name','part','source','effect']
};
const staticFields=new Set(['title','speaker','text']);
const idArrays={
 'content.scenes':['id'],'content.scenes[].choices':['choiceId'],
 'project.actors':['id'],'project.events':['id'],'project.events[].nodes':['id'],
 'project.zones':['id'],'project.shops':['id'],'project.wares':['id'],'project.foes':['id'],'project.careers':['id'],'project.memories':['id'],
 'project.media.assets':['id'],'project.journeyPatches.rows':['id'],'content.journeyWriting.nodes':['id'],'content.journeyWriting.board':['term'],
 'content.relics.goods':['id'],'content.relics.relics':['id'],'content.edition.mem':['key']
};
const dynamicOperators=new Set(['$get','$if','$op','$index','$spread','$context']);
const specialMeta=new Set(['content.actors.people','content.world.places','content.systems.goods','content.relics.goods','content.relics.relics','project.actors','project.zones','project.wares']);
const explanation=(status,mapping,why)=>({status,mapping,why});
const domainFor=path=>Object.entries(domains).find(([k])=>path===k||path.startsWith(k+'.')||path.startsWith(k+'[')||path.startsWith(k+'{'))?.[1]??['unknown','未證實的來源區段／結構，需要辨識與完整映射'];
const exactSubsection=new Set(['project.media','project.journeyPatches','content.defaults.defaults2','content.defaults.V']);
function audit(input,{includeDraft=true}={}){
 const out={format:FORMAT,schemaVersion:VERSION,ok:false,complete:true,source:null,summary:null,tables:[],references:[],expressions:{total:0,operators:{},samples:[]},issues:[],strict:null,draft:null};
 let root;
 function issue(path,code,why,severity='blocker',entityKey=null){if(out.issues.length>=MAX_ISSUES){out.complete=false;return;}out.issues.push({path,code,why,severity,entityKey});}
 try{if(typeof input==='string'){if(new TextEncoder().encode(input).length>MAX_BYTES)throw Error('來源超限');root=JSON.parse(R.canonical(JSON.parse(input.replace(/^\uFEFF/,''))));}else root=JSON.parse(R.canonical(input));}catch(e){issue('$','invalid_json','不是可安全讀取的 20 MiB 以內 JSON：'+e.message);return out;}
 if(!record(root)||root.format!=='venus-dream'||root.schemaVersion!==1||typeof root.version!=='string'||!record(root.content)||!record(root.project)||root.project.format!=='venus-studio-2'||!text(root.project.id)||!text(root.project.title)||!record(root.presentation)){
  issue('$','invalid_format','需要完整 venus-dream schemaVersion 1 portable JSON，含 content/project/presentation 及 venus-studio-2 作者專案');return out;
 }
 try{out.source={version:root.version,projectId:root.project.id,title:root.project.title,fingerprint:R.fingerprint(root)};}catch(e){issue('$','invalid_source','來源資料無法指紋化：'+e.message);return out;}
 out.ok=true;
 const sceneIds=new Set((Array.isArray(root.content.scenes)?root.content.scenes:[]).filter(record).map(x=>x.id).filter(text));
 const idSet=x=>new Set((Array.isArray(x)?x:[]).filter(record).map(z=>z.id).filter(text)),dictKeys=x=>new Set(record(x)?Object.keys(x):[]);
 const zones=idSet(root.project.zones),shops=idSet(root.project.shops),actors=idSet(root.project.actors),memories=idSet(root.project.memories);
 const legacyPeople=dictKeys(root.content.actors?.people),legacyCompanions=dictKeys(root.content.actors?.companions),legacyFriends=dictKeys(root.content.defaults?.V?.friends),legacyPlaces=dictKeys(root.content.world?.places);
 const journeyNodes=new Map((Array.isArray(root.content.journeyWriting?.nodes)?root.content.journeyWriting.nodes:[]).filter(x=>record(x)&&text(x.id)).map(x=>[x.id,x]));
 const eventNodes=new Map((Array.isArray(root.project.events)?root.project.events:[]).filter(x=>record(x)&&text(x.id)).map(e=>[e.id,idSet(e.nodes)]));
 const tables=new Map(),rowSeen=new Set(),duplicateKeys=new Set(),fieldCounts={},pendingDraft=[],candidateSeen=new Set();let rowCount=0,totalFields=0;
 const shape=v=>({type:type(v),...(Array.isArray(v)?{length:v.length}:record(v)?{keys:Object.keys(v).length}:{})});
 const unknown=(path,why)=>explanation('unknown',null,why||domainFor(path)[1]);
 function classifier(path,field,value,row,context){
  const domain=domainFor(path);
  if(record(value)&&Object.keys(value).some(k=>k.startsWith('$')))return explanation('runtime_expression',null,'需要白名單表達式及平台具名查詢；不能求值或退回預覽文字。');
  if(path==='root')return ['format','schemaVersion','version','content','project','presentation'].includes(field)?explanation('source_header',null,'來源契約欄位；完整遊戲對等仍未成立。'):unknown(path,'未辨識的根欄位');
  if(['project.format','project.id','project.title','content.systems.entry'].includes(path)&&field==='$value')return explanation('static_subset',path==='content.systems.entry'?'project.entry':path==='project.title'?'project.title':null,'已驗證的靜態最小轉換欄位；仍受整份專案嚴格前置條件。');
  if(directFields[path]&&!directFields[path].includes(field))return unknown(path,'此來源欄位未列入已核對 schema；需查明後移植。');
  if(path==='content.scenes'){
   if(field==='id'&&text(value))return explanation('static_subset','scene.id','來源穩定鍵可對照，身份與動態場景另驗。');
   if(field==='kind'&&value==='main')return explanation('static_subset','scene', '普通靜態場次子集；實際是否純靜態須整份檢查。');
   if(staticFields.has(field)&&(field==='speaker'?typeof value==='string':text(value))&&row.kind==='main')return explanation('static_subset',field==='title'?'scene.title':field==='speaker'?'page.speaker':'page.text','普通場次靜態字串可移植；非原生角色／條件變體尚待處理。');
   if(field==='choices'&&Array.isArray(value))return explanation('collection', 'scene.choices','子表逐選項審查，動態提供與結算不會自動省略。');
   if(field==='editor')return explanation('editor_only',null,'目錄預覽不等於實際劇情，需保留但不能作為劇情運行資料。');
  }
  if(path==='content.scenes[].choices'){
   if(field==='choiceId'&&text(value))return explanation('static_subset','choice.id','來源命令鍵可轉成穩定 ID；不可改用文字、去向或序號。');
   if(field==='text'&&text(value)&&context.sceneKind==='main')return explanation('static_subset','choice.label','僅靜態選項標籤；可見性及效果需完整驗收。');
   if(field==='to'&&typeof value==='string'&&sceneIds.has(value)&&context.sceneKind==='main')return explanation('static_subset','choice.target','靜態去向對到已存在場次；不代表可省略其他結算欄位。');
  }
  if(specialMeta.has(path)){
   if(field==='id'&&text(value))return explanation('identity_only',null,'可建立來源鍵對照，不代表 runtime 行為完成。');
   if((field==='name'&&text(value))||(path==='content.actors.people'&&field==='$value'&&text(value))||(path==='content.world.places'&&field==='[0]'&&text(value))){
    const k=path.includes('actors')?'character.name':path.includes('places')||path==='project.zones'?'location.name':'item.name';
    return explanation('draft_metadata',k,'僅可做獨立名稱候選，須人工審閱原始／覆寫關係，不會自動採用。');
   }
  }
  if(domain[0]==='unknown')return unknown(path);
  if(directFields[path]?.includes(field)&&['id','choiceId','labelId','key','term'].includes(field)&&text(value))return explanation('identity_only',null,'保留來源識別鍵，後續映射與原引擎一致性仍必要。');
  if(Array.isArray(value)&&!value.length)return explanation('empty_collection',null,domain[1]+' 此欄目前為空陣列，未假定可刪。');
  return explanation('needs_mapping',null,domain[1]);
 }
 function tableFor(path){
  if(tables.has(path))return tables.get(path);
  if(tables.size>=MAX_TABLES){out.complete=false;return null;}
  const [domain,reason]=domainFor(path);
  const t={path,domain,reason,entities:[],fieldIndex:new Map(),identity:{stable:0,positional:0,duplicates:0}};
  tables.set(path,t);return t;
 }
 function fieldEntry(table,field,value,row,context){
  if(totalFields>=MAX_FIELDS){out.complete=false;return null;}
  totalFields++;
  const decision=classifier(table.path,field,value,row,context),item={field,...shape(value),...decision};
  fieldCounts[item.status]=(fieldCounts[item.status]||0)+1;
  const key=field+'\0'+item.status+'\0'+item.mapping+'\0'+item.why;
  const prev=table.fieldIndex.get(key);if(prev)prev.count++;else table.fieldIndex.set(key,{field,status:item.status,mapping:item.mapping,why:item.why,count:1});
  return item;
 }
 function addRef(source,path,field,value,targetType,found,why){
  if(out.references.length>=MAX_ISSUES){out.complete=false;return;}
  const status=found?'known_reference':'runtime_or_missing';out.references.push({sourceKey:source.key,sourceId:source.sourceId,path,field,value:typeof value==='string'?value:null,targetType,status,why:found?'來源識別鍵已找到；仍須映射執行語義。':why});
  if(!found)issue(path,'unresolved_reference',why,'blocker',source.key);
 }
 function refs(table,entity,row,context){
  if(!record(row))return;
  const add=(field,targetType,found,why)=>{const v=row[field];if(text(v))addRef(entity,pointer(entity.pointer,field),field,v,targetType,found(v),why);};
  const path=table.path;
  if(path==='content.scenes[].choices')add('to','scene',v=>sceneIds.has(v),'去向可能是原引擎動態命令或缺失場次，需查明，不能假造節點。');
  if(path==='project.events'||path==='project.shops')add('place','project.zone',v=>zones.has(v),'原作者專案要求相應地點；未找到同 ID 地點。');
  if(path==='project.wares'){add('shop','project.shop',v=>shops.has(v),'原作者商品店址引用尚未找到。');if(row.kind==='trade')add('buyer','project.shop',v=>shops.has(v),'交易品買方商店引用尚未找到。');}
  if(path==='project.memories')add('owner','actor',v=>actors.has(v)||legacyCompanions.has(v)||legacyFriends.has(v),'未找到原記憶持有人；需對照作者角色／旅伴字典。');
  if(path==='project.actors')add('base','source.cast',v=>actors.has(v)||legacyPeople.has(v)||legacyCompanions.has(v)||legacyFriends.has(v)||dictKeys(root.content.defaults?.V?.ids).has(v)||(Array.isArray(root.content.defaults?.V?.ids)&&root.content.defaults.V.ids.includes(v)),'角色 base 可能是造型模板／原角色 ID，待對照資料。');
  if(path==='project.events[].nodes[].choices')add('to','event.node/engine_command',v=>eventNodes.get(context.eventId)?.has(v)||sceneIds.has(v),'去向可能為地方引擎命令、返回或缺失節點，需重建 useKey 與動態轉移。');
  if(path==='project.journeyPatches.rows'){
   add('scene','journey.node',v=>journeyNodes.has(v),'改寫鍵未找到對應旅程幕。');
   if(record(row.choices))for(const key of Object.keys(row.choices)){const allowed=journeyNodes.get(row.scene)?.choices;addRef(entity,pointer(pointer(entity.pointer,'choices'),key),'choices',key,'journey.choice',Array.isArray(allowed)&&allowed.includes(key),'場景本地命令鍵需對照實際可見命令；未找到宣告鍵。');}
  }
 }
 const draftFields={
  'content.actors.people':{kind:'character',name:v=>v,unresolved:[]},
  'project.actors':{kind:'character',name:v=>v?.name,unresolved:['base','bio','faces','profile']},
  'content.world.places':{kind:'location',name:v=>Array.isArray(v)&&v.length===4&&typeof v[1]==='number'&&typeof v[2]==='number'&&typeof v[3]==='string'?v[0]:null,unresolved:['[1]','[2]','[3]','routes','availability']},
  'project.zones':{kind:'location',name:v=>v?.name,unresolved:['x','y','desc','routes','availability']},
  'content.systems.goods':{kind:'item',name:v=>v?.name,unresolved:null},
  'project.wares':{kind:'item',name:v=>v?.name,unresolved:null},
  'content.relics.goods':{kind:'item',name:v=>v?.name,unresolved:null},
  'content.relics.relics':{kind:'item',name:v=>v?.name,unresolved:null}
 };
 function draftRow(path,entity,v){
  if(!includeDraft||entity.identity==='position'||entity.duplicate||!Object.hasOwn(draftFields,path))return;
  const config=draftFields[path],name=config.name(v);if(!text(name)||name.length>512||/[\x00-\x1f]/.test(name))return;
  if(candidateSeen.has(entity.key))return;candidateSeen.add(entity.key);
  pendingDraft.push({draftId:stamp('draft',[config.kind,path,entity.key]),groupId:stamp('candidate',[config.kind,entity.sourceId]),kind:config.kind,sourceId:entity.sourceId,sourceKey:entity.key,sourcePointer:entity.pointer,name,review:'未審閱／不得自動採用',unresolvedFields:config.unresolved||Object.keys(v).filter(k=>k!=='id'&&k!=='name'),...(path==='content.world.places'?{declaredCoordinates:[v[1],v[2]]}:{})});
 }
 function inspectRow(t,row,sourceId,identity,ptr,parent,context,depth){
  if(rowCount>=MAX_ROWS){out.complete=false;return;}
  rowCount++;
  const key=stamp('venus',[t.path,parent,sourceId]),duplicate=rowSeen.has(key);rowSeen.add(key);
  if(duplicate){duplicateKeys.add(key);t.identity.duplicates++;issue(ptr,'duplicate_identity','同一來源集合內身份鍵重複；不能自動合併。','blocker',key);}
  if(identity==='position')t.identity.positional++;else t.identity.stable++;
  const entity={key,sourceId,identity,duplicate,pointer:ptr,parentKey:parent,fields:[]};t.entities.push(entity);
  const entries=record(row)?Object.entries(row):Array.isArray(row)?row.map((v,i)=>['['+i+']',v]):[['$value',row]];
  for(const [field,v] of entries){const item=fieldEntry(t,field,v,row,context);if(item)entity.fields.push(item);}
  refs(t,entity,row,context);draftRow(t.path,entity,row);
  if(depth>=18){if(entries.some(([,v])=>v&&typeof v==='object'))out.complete=false;return;}
  // Every nested container is inventoried independently. For expression objects the
  // expression scanner below counts each operator, but no evaluation is attempted.
  const nextContext=t.path==='project.events'?{...context,eventId:sourceId}:t.path==='content.scenes'?{...context,sceneKind:row.kind}:context;
  if(t.path==='content.variants.scenes'&&Array.isArray(row)){walk(t.path+'{}.variants',row,ptr,entity.key,nextContext,depth+1);return;}
  const marker=identity==='map_key'?'{}':identity==='singleton'?'':'[]';
  for(const [field,v] of entries){if(!v||typeof v!=='object'||record(v)&&Object.keys(v).some(k=>k.startsWith('$')))continue;
   const fp=Array.isArray(row)?Number(field.slice(1,-1)):field;
   walk(t.path+marker+'.'+field,v,pointer(ptr,fp),entity.key,nextContext,depth+1);
  }
 }
 function walk(path,value,ptr,parent=null,context={},depth=0){
  const t=tableFor(path);if(!t)return;
  if(rowCount>=MAX_ROWS||totalFields>=MAX_FIELDS){out.complete=false;return;}
  if(Array.isArray(value)){
   const keys=idArrays[path];
   for(const [i,row] of value.entries()){
    if(rowCount>=MAX_ROWS||totalFields>=MAX_FIELDS){out.complete=false;break;}
    let sourceId=null,identity='position';
    if(path==='content.journeyWriting.nodes[].choices'&&text(row)){sourceId=row;identity='local_choice_key';}
    else if(record(row)&&keys){const k=keys.find(k=>text(row[k]));if(k){sourceId=row[k];identity=k;}else issue(pointer(ptr,i),'missing_identity','此已知實體清單缺少穩定鍵：'+keys.join('/'));}
    else if(path==='content.variants.scenes{}.variants'&&record(row)&&text(row.labelId)){sourceId=row.labelId;identity='labelId';}
    else if(record(row)&&text(row.id)){sourceId=row.id;identity='declared_id';}
    inspectRow(t,row,sourceId??'#'+i,identity,pointer(ptr,i),parent,context,depth);
   }
  }else if(record(value)&&!Object.keys(value).some(k=>k.startsWith('$'))){
   for(const k of Object.keys(value).sort(cmp)){
    if(rowCount>=MAX_ROWS||totalFields>=MAX_FIELDS){out.complete=false;break;}
    inspectRow(t,value[k],k,'map_key',pointer(ptr,k),parent,context,depth);
   }
  }else inspectRow(t,value,'$value','singleton',ptr,parent,context,depth);
 }
 // Wrapper fields and sections are deliberately distinguished from data tables.
 const top=tableFor('root');const topEntity={sourceId:'$root',key:stamp('venus',['root']),identity:'singleton',duplicate:false,pointer:'',parentKey:null,fields:[]};top.entities.push(topEntity);top.identity.stable++;rowCount++;
 for(const [k,v] of Object.entries(root)){
  const item=fieldEntry(top,k,v,root,{});if(item)topEntity.fields.push(item);
  if(!['format','schemaVersion','version','content','project','presentation'].includes(k)){issue(pointer('',k),'unknown_section','未辨識根欄位，不能略去。');walk(k,v,pointer('',k));}
 }
 function split(base,value,ptr){
  for(const [k,v] of Object.entries(value)){
   const path=base+'.'+k,p=pointer(ptr,k),known=domainFor(path)[0]!=='unknown'||['project.format','project.id','project.title'].includes(path);
   if(!known)issue(p,'unknown_section','未辨識來源區段，完整遷移需辨識。');
   if(record(v)&&(base==='content'&&!Object.keys(v).some(x=>x.startsWith('$'))||exactSubsection.has(path))){
    for(const [sub,w] of Object.entries(v)){
     const subpath=path+'.'+sub,subptr=pointer(p,sub);
     if(exactSubsection.has(subpath)&&record(w)){for(const [child,x] of Object.entries(w))walk(subpath+'.'+child,x,pointer(subptr,child));}
     else walk(subpath,w,subptr);
    }
   }else walk(path,v,p);
  }
 }
 split('content',root.content,'/content');split('project',root.project,'/project');split('presentation',root.presentation,'/presentation');
 const entry=root.content.systems?.entry;if(!text(entry)||!sceneIds.has(entry))issue('/content/systems/entry','entry_missing','靜態入口不存在；需使用完整來源並核對動態入口。');
 function expressionScan(v,ptr,depth=0){
  if(!v||typeof v!=='object')return;if(depth>128){out.complete=false;return;}
  if(record(v)){
   for(const [k,w] of Object.entries(v)){
    const p=pointer(ptr,k);
    if(k.startsWith('$')){out.expressions.total++;out.expressions.operators[k]=(out.expressions.operators[k]||0)+1;if(out.expressions.samples.length<MAX_EXPRESSIONS)out.expressions.samples.push({path:p,operator:k,known:dynamicOperators.has(k),status:dynamicOperators.has(k)?'needs_evaluator':'unknown_operator'});else out.complete=false;
     if(!dynamicOperators.has(k))issue(p,'unknown_expression','未知表達式運算，已保留為不支援；未執行。');}
    expressionScan(w,p,depth+1);
   }
  }else for(const [i,w] of v.entries())expressionScan(w,pointer(ptr,i),depth+1);
 }
 expressionScan(root,'');
 for(const t of tables.values()){
  const fields=[...t.fieldIndex.values()].sort((a,b)=>cmp(a.field,b.field)||cmp(a.status,b.status));
  out.tables.push({path:t.path,domain:t.domain,reason:t.reason,count:t.entities.length,identity:t.identity,fields,entities:t.entities});
 }
 // Use existing exact importer as an independent eligibility check. Never return its
 // candidate project; even the minimal subset requires an explicit separate import.
 try{const strict=L.importData(root);out.strict={eligible:strict.ok,counts:strict.report.counts,errors:strict.report.errors,blockers:strict.report.unsupported,warnings:strict.report.warnings};}
 catch(e){out.strict={eligible:false,errors:[{path:'$',why:'靜態檢核失敗：'+e.message}],blockers:[],warnings:[]};}
 if(includeDraft){
  const validCandidates=pendingDraft.filter(r=>!duplicateKeys.has(r.sourceKey));const groups=new Map();for(const r of validCandidates){if(!groups.has(r.groupId))groups.set(r.groupId,[]);groups.get(r.groupId).push(r);}
  for(const rows of groups.values())for(const r of rows)r.reconciliation={matchingCandidates:rows.filter(x=>x!==r).map(x=>x.draftId),required:true,why:rows.length>1?'來源／作者覆寫或物品索引可能重合，禁止自動合併。':'名稱候選仍須與執行規則、原始資料人工對應。'};
  out.draft={format:'uge-venus-metadata-draft',schemaVersion:1,sourceFingerprint:out.source.fingerprint,adoptable:false,notRunnable:true,scope:'character/location/item names only; no scene or RPG state generation',candidates:validCandidates};
 }
 if(!out.complete){issue('$','audit_truncated','審閱容量／巢狀／表達式診斷上限已達；清單不完整，不得把此報告當完整盤點。','blocker');if(out.strict)out.strict.eligible=false;}
 out.summary={tableCount:out.tables.length,entityCount:rowCount,fieldCount:totalFields,fieldStatuses:fieldCounts,stableIdentities:out.tables.reduce((a,t)=>a+t.identity.stable,0),positionalIdentities:out.tables.reduce((a,t)=>a+t.identity.positional,0),duplicateIdentities:out.tables.reduce((a,t)=>a+t.identity.duplicates,0),expressionCount:out.expressions.total,unresolvedReferences:out.references.filter(x=>x.status!=='known_reference').length,issueCount:out.issues.length,strictEligible:!!out.strict?.eligible,draftCandidates:out.draft?.candidates.length??0};
 return out;
}
return {audit};
});
