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

// IWT authored persistent audiovisual subset, deliberately synthetic assets and script.
const D=require('../src/direction.js');
const directionBase=copy(logic);
const cue=(id,scene,line,type,data,at=0)=>{const lineSource=script.scenes.find(s=>s.id===scene).lines[line];return {id,scene,line,anchor:{speaker:lineSource.speaker,text:lineSource.text,pageId:lineSource.pageId},at,type,data};};
directionBase.direction.compositions=[{id:'layout_a',layout:{schema:1,title:'Synthetic background only',background:'background_a',dialogueGuide:true,slots:[]}}];
directionBase.direction.cues=[
 cue('cue_bg','opening',0,'composition',{composition:'layout_a',opacity:1}),
 cue('cue_cam','opening',0,'camera',{x:960,y:180,zoom:2,duration:0}),
 cue('cue_loop','opening',0,'audio',{channel:'music',action:'play',asset:'music_a',loop:true,volume:0.8,fadeIn:0,fadeOut:0,ramp:0}),
 cue('cue_amb','opening',0,'audio',{channel:'ambience',action:'play',asset:'ambience_a',loop:true,volume:0.4}),
 cue('cue_vol','opening',1,'audio',{channel:'music',action:'volume',asset:'',loop:false,volume:0.25,ramp:0}),
 cue('cue_stop','ending',0,'audio',{channel:'music',action:'stop',asset:'',loop:false,volume:1,fadeOut:0})
];
const rows=[
 {id:'background_a',category:'背景',review:'已完成',use:'引擎',path:'game/assets/bg.jpg',spec:'1280x720 JPEG',context:'Synthetic',note:'引號 "測試"\n二行'},
 {id:'music_a',category:'原創配樂',review:'已完成',use:'引擎',path:'game/audio/theme.ogg',spec:'OGG',context:'Synthetic',note:'合成參照'},
 {id:'ambience_a',category:'環境音',review:'已完成',use:'引擎',path:'game/audio/ambience.wav',spec:'WAV',context:'Synthetic',note:''},
 {id:'unused',category:'背景',review:'待審',use:'參考',path:'game/assets/unused.jpg',spec:'1280x720',context:'Synthetic',note:''}
];
const rowFields=['id','category','review','use','path','spec','context','note'];const csv='\uFEFFid,類別,審核,使用,路徑,規格,場景或事件,備註\r\n'+rows.map(row=>rowFields.map(k=>'"'+row[k].replace(/"/g,'""')+'"').join(',')).join('\r\n');
const opts={castNames:{actor:'Actor'},iwtAssetCatalog:rows};
const directionSnapshot=JSON.stringify(directionBase),rowsSnapshot=JSON.stringify(rows);
const dir=L.importData(directionBase,opts);assert(dir.ok,JSON.stringify(dir.report));assert.deepEqual(dir,L.importData(directionBase,{...opts,iwtAssetCatalog:csv}));
assert.equal(JSON.stringify(directionBase),directionSnapshot);assert.equal(JSON.stringify(rows),rowsSnapshot);assert.deepEqual(C.validate(dir.project).errors,[]);
assert.equal(dir.report.counts.cues,6);assert.equal(dir.report.counts.assets,3);assert.equal(dir.report.mappings.compositions[0].title,'Synthetic background only');assert.equal(dir.project.assets.find(a=>a.id==='background_a').status,'approved');
assert.equal(JSON.parse(dir.project.assets.find(a=>a.id==='background_a').notes).note,rows[0].note);assert(!dir.project.assets.some(a=>a.id==='unused'));
const pp=dir.project,firstPage=pp.scenes[0].pages[0];let stage=D.compilePage(pp,firstPage),sample=stage.end;
assert.deepEqual(sample.camera,{x:0.75,y:0.25,zoom:2});assert(sample.sprites.some(s=>s.slot==='iwt_background'&&s.asset==='background_a'&&s.role==='background'));
assert.equal(sample.audio.bgm.asset,'music_a');assert.equal(sample.audio.bgm.loop,true);assert.equal(sample.audio.ambience.volume,0.4);
stage=D.compilePage(pp,pp.scenes[0].pages[1],sample);assert.equal(stage.end.audio.bgm.volume,0.25);assert.equal(stage.end.audio.bgm.asset,'music_a');
stage=D.compilePage(pp,pp.scenes[1].pages[0],stage.end);assert.equal(stage.end.audio.bgm.asset,null);assert.equal(stage.end.audio.ambience.asset,'ambience_a');
function blocked(data,options,path){const r=L.importData(data,options);assert.equal(r.ok,false);assert.equal(r.project,null);assert([...r.report.errors,...r.report.unsupported].some(e=>e.path.includes(path)),JSON.stringify(r.report));}
blocked(directionBase,{},'data.composition');let bad=copy(rows);bad[0].review='待審';blocked(directionBase,{iwtAssetCatalog:bad},'data.composition');
bad=copy(rows);bad[0].use='網頁';blocked(directionBase,{iwtAssetCatalog:bad},'data.composition');
bad=copy(rows);bad[0].path='game/assets/bg.png';blocked(directionBase,{iwtAssetCatalog:bad},'data.composition');
bad=copy(rows);bad[0].spec='1920x1080';blocked(directionBase,{iwtAssetCatalog:bad},'data.composition');
bad=copy(rows);bad[1].category='音效';blocked(directionBase,{iwtAssetCatalog:bad},'data.asset');
bad=copy(rows);bad[1].path='../theme.ogg';blocked(directionBase,{iwtAssetCatalog:bad},'iwtAssetCatalog');
blocked(directionBase,{iwtAssetCatalog:'broken csv'},'iwtAssetCatalog');
bad=copy(directionBase);bad.direction.cues[0].anchor.pageId='p_'+'d'.repeat(32);blocked(bad,opts,'anchor');
bad=copy(directionBase);bad.direction.cues[0].at=100;blocked(bad,opts,'.at');
bad=copy(directionBase);bad.direction.cues[0].data.opacity=0.5;blocked(bad,opts,'opacity');
bad=copy(directionBase);bad.direction.compositions[0].layout.slots.push({asset:'unknown'});blocked(bad,opts,'slots');
bad=copy(directionBase);bad.direction.compositions.push({id:'layout_unused',layout:copy(bad.direction.compositions[0].layout)});blocked(bad,opts,'compositions[1]');
bad=copy(directionBase);bad.direction.cues[1].data.duration=1000;blocked(bad,opts,'duration');
bad=copy(directionBase);bad.direction.cues.push(cue('cue_transition','opening',0,'transition',{duration:300,mode:'fade_black'}));blocked(bad,opts,'.type');
bad=copy(directionBase);bad.direction.cues[2].data.fadeIn=200;blocked(bad,opts,'.data');
bad=copy(directionBase);bad.direction.cues[2].data.loop=false;blocked(bad,opts,'.loop');
bad=copy(directionBase);bad.direction.cues[2].data.channel='detail';blocked(bad,opts,'.channel');
bad=copy(directionBase);bad.direction.cues.push(cue('cue_loop_again','ending',0,'audio',{channel:'music',action:'play',asset:'music_a',loop:true,volume:1}));blocked(bad,opts,'data.asset');
bad=copy(directionBase);bad.direction.script.scenes[1].next='opening';blocked(bad,opts,'data.asset');
bad=copy(directionBase);bad.cueRules=[{id:'rule'}];blocked(bad,opts,'logic.cueRules');
const cameraOnly={kind:'iwt-direction',schema:1,script:copy(script),compositions:[],cues:[cue('camera_only','opening',0,'camera',{x:640,y:360,zoom:1,duration:0})]};
assert(L.importData(cameraOnly).ok);
console.log('OK IWT exact authored target subset: catalog CSV/approval, instant camera and opaque background, unique instant loop play/volume/stop, neutral sampling, hard unsupported blockers.');
