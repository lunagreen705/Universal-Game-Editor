/* Verified, isolated Venus choice-variable translation. Never executes source
   scripts or claims equivalence of the source game's complete runtime. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./review.js'):root.UGEReview);if(typeof module==='object')module.exports=api;else root.UGEVenusMigration=api;})(globalThis,function(C,R){
'use strict';
const FORMAT='uge-venus-rule-preview',VERSION=1,MAX_BYTES=20*1024*1024,MAX_CHOICES=2000,MAX_RULES=64,MAX_BLOCKERS=10000,MAX_REPORT_BYTES=8*1024*1024;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>rec(x)&&Object.hasOwn(x,k);
const text=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const stable=(prefix,x)=>prefix+'_'+R.fingerprint(x).split(':')[1].slice(0,32);
const ptr=(base,k)=>base+'/'+String(k).replace(/~/g,'~0').replace(/\//g,'~1');
const clone=x=>JSON.parse(R.canonical(x));
const safeLeaf=x=>typeof x==='string'&&/^[a-zA-Z0-9_]{1,64}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
function parse(input){
 if(typeof input==='string'){
  if(input.length>MAX_BYTES||new TextEncoder().encode(input).length>MAX_BYTES)throw Error('來源超過 20 MiB');
  input=JSON.parse(input.replace(/^\uFEFF/,''));
 }
 const p=clone(input);
 if(!rec(p)||p.format!=='venus-dream'||p.schemaVersion!==1||!text(p.version)||!rec(p.content)||!rec(p.project)||p.project.format!=='venus-studio-2'||!text(p.project.id)||!text(p.project.title)||!rec(p.presentation)||!Array.isArray(p.content.scenes)||!rec(p.content.systems))throw Error('需要完整的 Venus portable schemaVersion 1 JSON');
 return p;
}
function stateMap(root){
 const systems=root.content.systems,initial=systems.initial,known=new Map(),unmapped=[];
 const reject=(path,why)=>unmapped.push({path,why});
 if(!rec(initial))return {known,unmapped:[{path:'/content/systems/initial',why:'缺少原狀態初始欄位'}]};
 // Source base() chooses bookData.rules337 || edition335.rules337. A present
 // project override without a base cannot safely fall back.
 let hiddenBase,hiddenPath;
 if(root.project.rules337!=null){
  hiddenBase=root.project.rules337?.base;hiddenPath='/project/rules337/base';
 }else{
  hiddenBase=root.content.edition?.rules337?.base;hiddenPath='/content/edition/rules337/base';
 }
 const specs=[['flags',initial.flags,'/content/systems/initial/flags',null],['hidden',hiddenBase,hiddenPath,systems.bounds?.hidden],['relation',initial.relation,'/content/systems/initial/relation',systems.bounds?.relation],['attr',initial.attr,'/content/systems/initial/attr',systems.bounds?.attr]];
 for(const [group,values,path,bounds] of specs){
  if(!rec(values)){reject(path,'未聲明或不是靜態 primitive 字典；不能猜測初值');continue;}
  const isBool=group==='flags';
  if(!isBool&&(!Array.isArray(bounds)||bounds.length!==2||!bounds.every(Number.isSafeInteger)||bounds[0]<-999||bounds[1]>999||bounds[0]>bounds[1])){
   reject('/content/systems/bounds/'+group,'必須是 UGE 可表示的明定整數 clamp 上下限');continue;
  }
  for(const [key,value] of Object.entries(values)){
   const source=group+'.'+key,sourcePointer=ptr(path,key);
   if(!safeLeaf(key)){reject(sourcePointer,'識別葉節點不安全或不支援');continue;}
   if(isBool?typeof value!=='boolean':(!Number.isSafeInteger(value)||value<bounds[0]||value>bounds[1])){
    reject(sourcePointer,'初始值未知、型別或範圍不能等價');continue;
   }
   const id=stable('venus_var',[root.project.id,source]);
   known.set(source,{source,sourcePointer,variable:{id,name:source,type:isBool?'bool':'int',initial:value,...(isBool?{}:{min:bounds[0],max:bounds[1]})}});
  }
 }
 return {known,unmapped};
}
const compareOp={'===':'eq','<':'lt','<=':'lte','>':'gt','>=':'gte'};
const reverse={eq:'eq',lt:'gt',lte:'gte',gt:'lt',gte:'lte'};
const negate={eq:'ne',ne:'eq',lt:'gte',lte:'gt',gt:'lte',gte:'lt'};
function resolveGet(v,known){
 if(!exact(v,['$get'])||typeof v.$get!=='string')throw Error('只接受已定義的單一 $get 狀態葉');
 const item=known.get(v.$get);
 if(!item)throw Error('初值／型別未被隔離映射的狀態葉：'+v.$get);
 return item;
}
function condition(expr,known,used,depth=0){
 if(depth>32)throw Error('條件巢狀超限');
 if(expr===true)return [];
 if(exact(expr,['$get'])){
  const item=resolveGet(expr,known);if(item.variable.type!=='bool')throw Error('直接 $get 只支援已明定布林值');
  used.set(item.source,item);return [{variable:item.variable.id,op:'eq',value:true}];
 }
 if(!exact(expr,['$op'])||!Array.isArray(expr.$op))throw Error('僅支援布林、已定義 $get、AND 與對常值比較；其他 expression 未移植');
 const [op,l,r]=expr.$op;
 if(op==='&&'&&expr.$op.length===3){const out=[...condition(l,known,used,depth+1),...condition(r,known,used,depth+1)];if(out.length>MAX_RULES)throw Error('AND 條件超限');return out;}
 if(op==='!'&&expr.$op.length===2){
  const x=condition(l,known,used,depth+1);
  // ! conjunction is OR; only a single comparison can be inverted.
  if(x.length!==1)throw Error('NOT 僅支援單一明定布林或比較');
  return [{...x[0],op:negate[x[0].op]}];
 }
 if(!own(compareOp,op)||expr.$op.length!==3)throw Error('無等價 UGE AND 規則：運算子 '+String(op));
 const left=exact(l,['$get']),right=exact(r,['$get']);
 if(left===right)throw Error('比較需恰好一個 $get 與同型常值');
 const item=resolveGet(left?l:r,known),value=left?r:l,v=item.variable;
 let target=compareOp[op];if(right)target=reverse[target];
 if(v.type==='bool'&&(target!=='eq'||typeof value!=='boolean')||v.type==='int'&&(!Number.isSafeInteger(value)||value<v.min||value>v.max))throw Error('比較不是同型常值或超出 UGE 狀態範圍');
 used.set(item.source,item);return [{variable:v.id,op:target,value}];
}
function translateChoice(c,known,sceneKind,base){
 const used=new Map(),when=[],effects=[],converted=[],blockers=[];
 const block=(at,why)=>{if(blockers.length<128)blockers.push({path:at,why});};
 if(Object.keys(c).length>128){block(base,'選項欄位數超限');return {status:'blocked',when:null,effects:null,variables:[],converted,blockers};}
 if(sceneKind!=='main')block(base,'僅普通 main 幕靜態規則元件，其他幕原生合成未移植');
 if(!text(c.choiceId)||!text(c.to)||!text(c.text))block(base,'缺固定 choiceId、文字或去向，不能建立規則元件');
 // Known plain metadata not emitted: target adoption binds an independently
 // authored target choice. Dynamic text/hint/routes cannot be substituted.
 const allowed=['choiceId','text','to','hint','when','cond','h','rel','attr','flags'];
 for(const k of Object.keys(c))if(!allowed.includes(k))block(ptr(base,k),'未等價的來源選項欄位：'+k);
 if(own(c,'hint')&&typeof c.hint!=='string')block(ptr(base,'hint'),'動態提示未移植');
 for(const k of ['when','cond'])if(own(c,k)){
  try{
   // choices360 uses truthiness for when, but hides resolved cond only on
   // explicit false. Our condition compiler accepts bool-valued expressions
   // only, giving equal visibility for either field (never JS numeric coercion).
   const w=condition(c[k],known,used);when.push(...w);converted.push({path:ptr(base,k),target:'when',count:w.length});
  }catch(e){block(ptr(base,k),e.message);}
 }
 const deltaGroups=[['h','hidden'],['rel','relation'],['attr','attr']];
 for(const [field,group] of deltaGroups)if(own(c,field)){
  const value=c[field],path=ptr(base,field);
  if(!rec(value)||Object.keys(value).length>64){block(path,'需要有界靜態增減字典');continue;}
  for(const [key,delta] of Object.entries(value)){
   const source=group+'.'+key,at=ptr(path,key),item=known.get(source);
   if(field==='attr'&&key==='con'){block(at,'con 增加另改 HP/maxHP，不能用單一 add 代表');continue;}
   if(!item||item.variable.type!=='int'||!Number.isSafeInteger(delta)||Math.abs(delta)>999){block(at,'未定型欄位／動態值／增減超出 UGE 範圍');continue;}
   used.set(source,item);effects.push({variable:item.variable.id,op:'add',value:delta});converted.push({path:at,target:'effects',source});
  }
 }
 if(own(c,'flags')){
  const path=ptr(base,'flags');
  if(!rec(c.flags)||Object.keys(c.flags).length>64)block(path,'需要有界且已宣告布林旗標靜態字典');
  else for(const [key,value] of Object.entries(c.flags)){
   const item=known.get('flags.'+key),at=ptr(path,key);
   if(!item||item.variable.type!=='bool'||typeof value!=='boolean'){block(at,'未初始聲明的旗標或非布林常值；缺值不等於 false');continue;}
   used.set(item.source,item);effects.push({variable:item.variable.id,op:'set',value});converted.push({path:at,target:'effects',source:item.source});
  }
 }
 if(when.length>MAX_RULES||effects.length>MAX_RULES||used.size>64)block(base,'規則或變數數量超出 UGE 上限');
 return {status:blockers.length?'blocked':'ready',when:blockers.length?null:when,effects:blockers.length?null:effects,variables:blockers.length?[]:[...used.values()],converted,blockers};
}
function preview(input,{sceneIds,choiceKeys}={}){
 const out={format:FORMAT,schemaVersion:VERSION,scope:'isolated_choice_rule_components',adoptable:false,wholeGameEquivalent:false,ok:false,complete:true,source:null,variables:[],choices:[],blockers:[],unmappedState:[],selection:{sceneIds:sceneIds??null,choiceKeys:choiceKeys??null}};
 let root;
 const block=(path,why)=>{if(out.blockers.length>=MAX_BLOCKERS){out.complete=false;return;}out.blockers.push({path,why});};
 try{root=parse(input);out.source={projectId:root.project.id,version:root.version,fingerprint:R.fingerprint(root)};}catch(e){block('$',e.message);return out;}
 for(const [name,list] of [['sceneIds',sceneIds],['choiceKeys',choiceKeys]])if(list!==undefined&&(!Array.isArray(list)||!list.length||list.length>MAX_CHOICES||new Set(list).size!==list.length||list.some(x=>!text(x)))){block('$selection.'+name,'需要非空且不重複的選取鍵');return out;}
 const {known,unmapped}=stateMap(root);out.unmappedState=unmapped;
 const scenes=new Set(),wantedScenes=sceneIds&&new Set(sceneIds),wantedChoices=choiceKeys&&new Set(choiceKeys),matchedScenes=new Set(),matchedChoices=new Set(),variables=new Map(),targets=new Set(root.content.scenes.filter(rec).map(s=>s.id));
 // Source duplicate scene identities are never eligible for a detachable bind.
 const duplicates=new Set();for(const s of root.content.scenes){if(rec(s)&&scenes.has(s.id))duplicates.add(s.id);if(rec(s))scenes.add(s.id);}
 let count=0,reportBytes=0;const encoder=new TextEncoder();
 for(const [i,s] of root.content.scenes.entries()){
  const at='/content/scenes/'+i;
  if(!rec(s)||!text(s.id)||!Array.isArray(s.choices)){block(at,'場次身份／選項格式無效');continue;}
  if(wantedScenes&&!wantedScenes.has(s.id))continue;matchedScenes.add(s.id);
  const choiceIds=new Set(),dupChoices=new Set();
  for(const c of s.choices){if(rec(c)&&choiceIds.has(c.choiceId))dupChoices.add(c.choiceId);if(rec(c))choiceIds.add(c.choiceId);}
  for(const [j,c] of s.choices.entries()){
   if(++count>MAX_CHOICES){out.complete=false;break;}
   const path=at+'/choices/'+j;
   if(!rec(c)||!text(c.choiceId)){block(path,'選項缺來源命令鍵');continue;}
   const key=stable('venus_choice',[root.project.id,s.id,c.choiceId]);
   if(wantedChoices&&!wantedChoices.has(key))continue;matchedChoices.add(key);
   const t=translateChoice(c,known,s.kind,path);
   if(duplicates.has(s.id)||dupChoices.has(c.choiceId)){t.status='blocked';t.blockers.push({path,why:'重複來源場次或命令身份'});}
   if(!targets.has(c.to)){t.status='blocked';t.blockers.push({path:ptr(path,'to'),why:'非已知固定場次或引擎命令'});}
   if(t.status==='ready'&&t.when.length===0&&t.effects.length===0){t.status='blocked';t.blockers.push({path,why:'無可移植的非空規則元件；靜態內容另由既有匯入器處理'});}
   if(t.status==='blocked'){t.when=null;t.effects=null;t.variables=[];for(const b of t.blockers)block(b.path,b.why);}
   for(const item of t.variables)variables.set(item.source,item);
   const row={key,sourceScene:s.id,sourceChoice:c.choiceId,pointer:path,status:t.status,when:t.when,effects:t.effects,converted:t.converted,blockers:t.blockers};
   reportBytes+=encoder.encode(JSON.stringify(row)).length;if(reportBytes>MAX_REPORT_BYTES){out.complete=false;break;}out.choices.push(row);
  }
  if(!out.complete)break;
 }
 if(wantedScenes)for(const k of wantedScenes)if(!matchedScenes.has(k))block('$selection.sceneIds','找不到來源場次 '+k);
 if(wantedChoices)for(const k of wantedChoices)if(!matchedChoices.has(k))block('$selection.choiceKeys','找不到來源命令 '+k);
 out.variables=[...variables.values()];
 if(!out.complete)block('$','盤點容量超限，不接受不完整選取');
 out.ok=true;out.materializable=out.complete&&out.blockers.length===0&&out.choices.length>0&&out.choices.every(c=>c.status==='ready')&&out.variables.length<=64;
 return out;
}
function materialize(source,target,options={}){
 if(options.approved!==true||typeof options.sourceFingerprint!=='string'||typeof options.targetFingerprint!=='string'||!Array.isArray(options.choiceKeys)||!options.choiceKeys.length||!Array.isArray(options.bindings))throw Error('需要作者明確確認、來源/目標指紋、非空選定命令與手動目標綁定');
 const report=preview(source,{choiceKeys:options.choiceKeys});
 if(!report.materializable)throw Error('選定來源規則不完整或受阻，禁止部分採用');
 if(report.source.fingerprint!==options.sourceFingerprint||R.fingerprint(target)!==options.targetFingerprint)throw Error('來源或目標版本已變動，請重新審閱');
 const valid=C.validate(target);if(valid.errors.length)throw Error('目標工程無效：'+valid.errors.join('；'));
 const p=clone(target),choices=new Map(p.scenes.flatMap(s=>s.choices.map(c=>[c.id,c]))),sourceChoices=new Map(report.choices.map(c=>[c.key,c])),usedTargets=new Set(),usedSources=new Set(),diff=[];
 if(options.bindings.length!==report.choices.length)throw Error('每一個選定來源命令必須有且僅有一個目標綁定');
 for(const b of options.bindings){
  if(!exact(b,['sourceChoiceKey','targetChoiceId'])||!sourceChoices.has(b.sourceChoiceKey)||!choices.has(b.targetChoiceId)||usedTargets.has(b.targetChoiceId)||usedSources.has(b.sourceChoiceKey))throw Error('來源/目標綁定無效或重複');
  usedSources.add(b.sourceChoiceKey);usedTargets.add(b.targetChoiceId);
  const t=choices.get(b.targetChoiceId),s=sourceChoices.get(b.sourceChoiceKey);
  if(t.when.length||t.effects.length||own(t,'interactionWhen')||p.events?.some(e=>e.trigger.kind==='choice'&&e.trigger.target===t.id))throw Error('目標不是未配置規則的獨立選項：'+t.id);
  t.when=clone(s.when);t.effects=clone(s.effects);
  diff.push({sourceKey:s.key,targetChoiceId:t.id,before:{when:[],effects:[]},after:{when:clone(t.when),effects:clone(t.effects)}});
 }
 for(const item of report.variables){if(p.variables.some(v=>v.id===item.variable.id))throw Error('變數 ID 已存在，禁止覆寫：'+item.variable.id);p.variables.push(clone(item.variable));}
 const checked=C.validate(p);if(checked.errors.length)throw Error('合併後工程無效：'+checked.errors.join('；'));
 return {format:'uge-venus-rule-materialization',schemaVersion:1,scope:report.scope,wholeGameEquivalent:false,sourceFingerprint:report.source.fingerprint,targetFingerprint:options.targetFingerprint,candidateFingerprint:R.fingerprint(p),project:p,diff,addedVariables:report.variables.map(x=>clone(x.variable)),warnings:['只採用經審閱的規則元件；原遊戲外層結算、狀態初始化、回溯、場景與動態內容未移植。']};
}
return {preview,materialize,MAX_CHOICES};
});
