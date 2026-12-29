const assert=require('node:assert/strict'),L=require('../src/legacy-import.js'),C=require('../src/core.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const script={schema:1,title:'Synthetic migration',entry:'opening',stablePages:true,scenes:[
{id:'opening',sceneKey:'s_'+'a'.repeat(32),title:'First',lines:[{speaker:'narrator',text:'Test first.',pageId:'p_'+'a'.repeat(32)},{speaker:'actor',text:'Another note.',pageId:'p_'+'b'.repeat(32)}],choices:[{text:'Next',target:'ending'}],next:''},
{id:'ending',sceneKey:'s_'+'b'.repeat(32),title:'Second',lines:[{speaker:'narrator',text:'Test second.',pageId:'p_'+'c'.repeat(32)}],choices:[],next:''}
]};
const logic={kind:'iwt-story-logic',schema:1,direction:{kind:'iwt-direction',schema:1,script,compositions:[],cues:[]},
flags:[{id:'seen',title:'Seen',type:'bool',initial:false},{id:'number',title:'Counter',type:'int',min:0,max:8,initial:1}],
lineRules:[{scene:'opening',index:0,anchor:{speaker:'narrator',text:'Test first.',pageId:script.scenes[0].lines[0].pageId},effects:[{kind:'set',flag:'seen',value:true},{kind:'add',flag:'number',value:2}]}],
choiceRules:[{scene:'opening',index:0,anchor:{text:'Next',target:'ending'},when:[{kind:'flag',flag:'seen',op:'eq',value:true}],effects:[{kind:'add',flag:'number',value:1}],tones:[]}]};
let original=JSON.stringify(logic),a=L.importData(logic,{castNames:{actor:'Actor'}}),b=L.importData(JSON.stringify(logic),{castNames:{actor:'Actor'}});
assert.equal(a.ok,true,JSON.stringify(a.report));assert.deepEqual(a,b);assert.equal(JSON.stringify(logic),original);
assert.deepEqual(C.validate(a.project).errors,[]);assert.equal(a.project.entry,script.scenes[0].sceneKey);assert.equal(a.project.scenes[0].pages[0].id,script.scenes[0].lines[0].pageId);assert.equal(a.project.characters[0].name,'Actor');
let pos=C.start(a.project);assert.equal(pos.state.seen,true);assert.equal(pos.state.number,3);pos=C.next(a.project,pos);pos=C.next(a.project,pos);pos=C.next(a.project,pos,a.project.scenes[0].choices[0].id);assert.equal(pos.scene,script.scenes[1].sceneKey);assert.equal(pos.state.number,4);assert.deepEqual(C.scan(a.project).dead,[]);
function reject(data,path){const x=L.importData(data);assert.equal(x.ok,false);assert.equal(x.project,null);assert([...x.report.errors,...x.report.unsupported].some(e=>e.path.includes(path)),JSON.stringify(x.report));}
let x=copy(logic);x.lineRules[0].anchor.text='stale';reject(x,'anchor');
x=copy(logic);x.lineRules[0].effects.push({kind:'trace',actor:'actor'});reject(x,'effects');
x=copy(logic);x.choiceRules[0].when[0]={kind:'trace',actor:'actor',has:true};reject(x,'when');
x=copy(logic);x.choiceRules[0].tones=[{actor:'a',text:'Alternative'}];reject(x,'tones');
x=copy(logic);x.direction.cues.push({id:'unknown'});reject(x,'cues');
x=copy(logic);x.fixedEnding='ending';reject(x,'fixedEnding');
x=copy(script);x.scenes[0].choices[0].target='missing';reject(x,'target');
x=copy(script);x.scenes[0].lines[1].pageId=x.scenes[0].lines[0].pageId;reject(x,'lines[1]');
x=copy(script);delete x.stablePages;for(const s of x.scenes){delete s.sceneKey;for(const l of s.lines)delete l.pageId;}const old=L.importData(x);assert(old.ok);assert.deepEqual(old,L.importData(x));assert(old.report.warnings.some(w=>w.path==='script.stablePages'));
const venus={format:'venus-dream',schemaVersion:1,version:'3.7.5',project:{format:'venus-studio-2',id:'synthetic',title:'Synthetic subset'},presentation:{},content:{systems:{entry:'intro'},scenes:[
{id:'intro',kind:'main',title:'One',speaker:'Guide',text:'Hello',choices:[{choiceId:'choice.alpha',text:'Continue',to:'finish'}]},
{id:'finish',kind:'main',title:'Two',speaker:'Guide',text:'End',choices:[]}
]}};
a=L.importData(venus);assert(a.ok,JSON.stringify(a.report));assert.equal(a.project.scenes.length,2);assert.equal(a.report.mappings.choices[0].source,'choice.alpha');assert.deepEqual(a,L.importData(venus));assert.equal(C.scan(a.project).endings.length,1);
x=copy(venus);x.content.scenes[0].text={$get:'flags.some'};reject(x,'text');
x=copy(venus);x.content.scenes[0].choices[0].roll={stat:'power'};reject(x,'roll');
x=copy(venus);x.content.scenes[0].choices[0].h={score:1};reject(x,'h');
x=copy(venus);x.content.effects=[{id:'complex'}];reject(x,'content.effects');
x=copy(venus);x.project.patches=[{}];reject(x,'patches');
x=copy(venus);x.content.systems.initial={flags:{a:true}};reject(x,'initial');
reject({format:'venus-studio-2'},'$');reject({format:'venus-dream',schemaVersion:99},'schemaVersion');reject('invalid','$');
assert.equal(L.importData('{"schema":1,"scenes":[],"title":"Test","entry":"missing"}').project,null);
console.log('OK legacy import: anchored IWT script/flag rules, stable IDs, original untouched, Venus portable static subset, hard rejection of lost semantics.');
