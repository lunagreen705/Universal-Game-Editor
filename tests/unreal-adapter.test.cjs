'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const C=require('../src/core.js'),G=require('../src/godot-adapter.js'),U=require('../src/unreal-adapter.js'),R=require('../src/rpg.js'),I=require('../src/interaction.js'),P=require('../src/package.js');
function project(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('章節終點');p.scenes.push(end);
 p.title='星夜 ✨';p.characters=[{id:'guide',name:'嚮導'}];s.pages[0].speaker='guide';s.pages[0].text='你好「世界」\n<script>不是程式</script> 🚀';end.pages[0].text='終點。';
 p.variables=[{id:'visits',name:'Visits',type:'int',min:0,max:2,initial:0},{id:'met',name:'Met',type:'bool',initial:false},{id:'mood',name:'Mood',type:'enum',options:['quiet','happy'],initial:'quiet'}];
 s.pages[0].effects=[];
 s.choices=[
  {id:'again',label:'再來',target:s.id,when:[{variable:'visits',op:'eq',value:1}],effects:[]},
  {id:'finish',label:'結束章節',target:end.id,when:[{variable:'visits',op:'eq',value:2}],effects:[{variable:'mood',op:'set',value:'happy'}]},
 ];
 p.events=[
  {id:'first_arrival',name:'First',trigger:{kind:'scene_enter',target:s.id},once:true,when:[],effects:[{variable:'met',op:'set',value:true}]},
  {id:'increment',name:'Increment',trigger:{kind:'page_enter',target:s.pages[0].id},once:false,when:[],effects:[{variable:'visits',op:'add',value:1}]},
 ];
 return p;
}
const p=project(),g=U.buildGraph(p),godot=G.buildGraph(p);assert.deepEqual({...g,format:godot.format},godot);
assert.deepEqual(U.preflight(p).errors,[]);const files=U.compile(p);assert.deepEqual(files,U.compile(p));
assert.equal(JSON.parse(files['UniversalNarrative.uproject']).Modules[0].Name,'UniversalNarrative');
assert(files['Source/UniversalNarrative/Public/UgeNarrativeComponent.h'].includes('BlueprintSpawnableComponent'));
assert(files['Config/DefaultGame.ini'].includes('DirectoriesToAlwaysStageAsNonUFS'));
assert(!files['Source/UniversalNarrative/Public/UgeGraphCore.h'].includes(p.scenes[0].pages[0].text));
assert(!files['Content/UGE/story.uge'].includes('<script>'));
assert(P.zip(files).length>0);
assert(files['Content/UGE/story.uge'].startsWith('UGE-UNREAL-GRAPH/1\n'));
assert(files['Source/UniversalNarrative/Public/UgeNarrativeComponent.h'].includes('GetCatalogRows'));
assert(files['Source/UniversalNarrative/Public/UgeNarrativeComponent.h'].includes('InteractionViewJson'));
assert(files['Source/UniversalNarrative/Private/UgeNarrativeComponent.cpp'].includes('ToUnreal(N->publicPositionJson)'));

const unchanged=JSON.stringify(p);U.compile(p);assert.equal(JSON.stringify(p),unchanged);
const refuse=fn=>{const q=C.clone(p);fn(q);assert.throws(()=>U.compile(q));};
refuse(q=>q.rpg={malformed:true});
refuse(q=>q.rpgSeed=1);
refuse(q=>q.assets.push({id:'asset',name:'Asset',kind:'image',path:'a.png',status:'approved',notes:''}));
refuse(q=>q.tables.push({id:'table',name:'Table',columns:[],rows:[{id:'row',values:{bad:1}}]}));
refuse(q=>q.scenes[0].pages[0].cues.push({id:'invalid'}));
refuse(q=>q.events[0].extra='data');
refuse(q=>q.scenes[0].pages[0].text='malformed surrogate \ud800');
refuse(q=>q.title='nul\0text');
const old=C.fresh();delete old.events;assert.deepEqual(U.preflight(old).errors,[]);

function expandedProject(){
 const p=project(),s=p.scenes[0];p.rpg=R.empty();p.rpgSeed=713;
 p.rpg.stats=[{id:'strength',name:'STR',min:0,max:20,initial:4}];p.rpg.locations=[{id:'town',name:'Town'}];
 p.rpg.actors=[{id:'guide',character:'guide',stats:{},items:{},equipment:{},coins:0,location:'town',schedule:[],skills:[]}];
 p.events[0].rpgActions=[{type:'wait',minutes:5},{type:'check',actor:'guide',stat:'strength',sides:20,difficulty:12}];
 p.interaction=I.empty();p.interaction.flags=[{id:'met_again',initial:false}];
 p.interaction.tones=[{id:'warm',name:'Warm',initial:0}];
 p.interaction.evidence=[{id:'seen_map',title:'地圖',text:'VISIBLE_MAP',initiallyRevealed:true,revealWhen:[],collectWhen:[]},{id:'hidden_map',title:'Hidden',text:'SECRET_EVIDENCE_TEXT',initiallyRevealed:false,revealWhen:[],collectWhen:[]}];
 p.interaction.records=[{id:'secret_record',title:'SECRET_RECORD_TITLE',text:'SECRET_RECORD_TEXT',tokens:['hidden'],when:[],effects:[]}];
 p.interaction.dialogue=[{page:s.pages[0].id,variants:[{id:'warm_variant',tone:'warm',text:'已改變語氣。',when:[{kind:'flag',flag:'met_again',value:true}]}]}];
 p.events.push({id:'again_interaction',name:'Again',trigger:{kind:'choice',target:'again'},once:true,when:[],effects:[],rpgActions:[{type:'wait',minutes:7}],interactionActions:[{type:'set_flag',flag:'met_again',value:true},{type:'collect_evidence',evidence:'seen_map'}]});
 s.choices[1].interactionWhen=[{kind:'flag',flag:'met_again',value:true}];
 p.tables=[
  {id:'data',name:'圖鑑',columns:[
   {id:'caption',name:'名稱',type:'string',required:true},
   {id:'quantity',name:'數量',type:'int',required:true},
   {id:'active',name:'啟用',type:'bool',required:true},
   {id:'actor',name:'角色',type:'character',required:false},
   {id:'ref',name:'連結',type:'row',table:'links',required:false},
   {id:'nullable',name:'空值',type:'string',required:false},
   {id:'missing',name:'缺值',type:'asset',required:false}
  ],rows:[
   {id:'first',values:{caption:'文字資料 🐱',quantity:9007199254740991,active:false,actor:'guide',ref:'linked',nullable:null}},
   {id:'second',values:{caption:'後列',quantity:-9007199254740991,active:true}}
  ]},
  {id:'links',name:'連結表',columns:[],rows:[{id:'linked',values:{}}]}
 ];
 return p;
}
const features=expandedProject(),featuresGraph=U.buildGraph(features),featuresGodot=G.buildGraph(features),featuresFiles=U.compile(features);
assert.deepEqual(U.preflight(features).errors,[]);
assert.deepEqual({...featuresGraph,format:featuresGodot.format},featuresGodot);
assert(featuresFiles['Content/UGE/story.uge'].startsWith('UGE-UNREAL-GRAPH/2\n'));
assert.deepEqual(featuresGraph.tables,features.tables);
assert(featuresGraph.nodes[featuresGraph.entry].position.rpg);
assert(featuresGraph.nodes[featuresGraph.entry].position.interaction);
assert(featuresGraph.nodes[featuresGraph.entry].interactionView.evidence.some(e=>e.id==='seen_map'));
assert(!JSON.stringify(featuresGraph.nodes[featuresGraph.entry].interactionView).includes('SECRET'));
for(const e of ['assets','cues','rpg','interaction','table']){const q=C.clone(features);
 if(e==='assets')q.assets.push({id:'art',name:'Art',kind:'image',status:'approved',path:'a.png',notes:''});
 if(e==='cues')q.scenes[0].pages[0].cues.push({id:'bad'});
 if(e==='rpg')q.events[0].rpgActions.push({type:'wait',minutes:0});
 if(e==='interaction')q.events.at(-1).interactionActions.push({type:'set_flag',flag:'missing',value:true});
 if(e==='table')q.tables[0].rows[0].values.ref='missing';
 assert.throws(()=>U.compile(q),undefined,e);
}
const candidates=[process.env.CXX,'g++','clang++'].filter(Boolean),compiler=candidates.find(exe=>cp.spawnSync(exe,['--version'],{stdio:'ignore'}).status===0);
if(!compiler){
 if(process.env.UGE_REQUIRE_CPP==='1')throw Error('C++17 compiler required but unavailable');
 console.log('SKIP C++ native-independent compile: install a C++17 compiler (GCC / Clang)');
}else{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uge-unreal-'));
 try{
  Object.entries(files).forEach(([file,data])=>{const target=path.join(dir,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data);});
  const revised=C.clone(p);revised.scenes[0].pages[0].text+=' Revised';
  const revisedPath=path.join(dir,'revised.uge');fs.writeFileSync(revisedPath,U.compile(revised)['Content/UGE/story.uge']);
  const looping=C.fresh();looping.scenes[0].next=looping.entry;
  const loopingPath=path.join(dir,'looping.uge');fs.writeFileSync(loopingPath,U.compile(looping)['Content/UGE/story.uge']);
  const featuresPath=path.join(dir,'features.uge'),featureWire=featuresFiles['Content/UGE/story.uge'];fs.writeFileSync(featuresPath,featureWire);
  const invalidCellPath=path.join(dir,'invalid-cell.uge');fs.writeFileSync(invalidCellPath,featureWire.replace(Buffer.from('9007199254740991').toString('base64'),Buffer.from('9007199254740992').toString('base64')));
  const invalidRefPath=path.join(dir,'invalid-ref.uge'),linked=Buffer.from('linked').toString('base64'),lines=featureWire.split('\n');lines[lines.indexOf(linked)]=Buffer.from('missing').toString('base64');fs.writeFileSync(invalidRefPath,lines.join('\n'));
  const harness=String.raw`
#include "UgeGraphCore.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
#include <sstream>
using namespace uge;
std::string read(const char* p){std::ifstream f(p,std::ios::binary);return {std::istreambuf_iterator<char>(f),{}};}
void print(const Runtime& r){assert(r.current());std::cout<<r.current()->positionJson<<"\n";}
void printFeature(const Runtime& r){
 const auto* n=r.current();assert(n);
 std::cout<<n->positionJson<<"\n"<<n->publicPositionJson<<"\n"<<n->rpgStateJson<<"\n"<<n->interactionViewJson<<"\n";
}

int main(int argc,char** argv){
 assert(argc==7);auto raw=read(argv[1]);Runtime r;
 assert(!r.ready());assert(!r.advance());assert(!r.back());assert(r.saveText().empty());
 assert(r.loadGraph(raw));assert(r.ready());assert(r.route().size()==1);assert(r.graph().wireVersion==1&&r.graph().tables.empty());assert(r.current()->publicPositionJson==r.current()->positionJson);assert(r.current()->rpgStateJson.empty()&&r.current()->interactionViewJson.empty());
 // Exact non-ASCII text, newline and markup treated as data; compare UTF-8 bytes.
 const auto title=r.graph().title;std::cerr<<title<<"\n"<<r.current()->speaker<<"\n"<<r.current()->text<<"\n";
 print(r);
 assert(!r.advance("unknown"));assert(r.route().size()==1);assert(r.advance());print(r);
 assert(r.current()->edges.size()==1&&r.current()->edges[0].action=="again");
 assert(r.advance("again"));print(r);
 const std::string before=r.saveText();assert(r.back());assert(r.current()->edges[0].action=="again");assert(r.loadSave(before));print(r);
 assert(r.advance());print(r);assert(r.current()->edges.size()==1&&r.current()->edges[0].action=="finish");assert(r.advance("finish"));print(r);
 const std::string saved=r.saveText();const auto route=r.route();const auto last=route.back();
 // Stale revision, wrong node, illegal jump, truncated fields, noncanonical
 // decimal, excessive bytes and trailing data all fail without mutating route.
 const auto header=std::string("UGE-UNREAL-SAVE/1\n")+r.graph().projectId+"\n"+r.graph().revision+"\n";
 assert(!r.loadSave("invalid\n"));assert(!r.loadSave(saved+"garbage\n"));
 assert(!r.loadSave(header+"2\n4294967295\n0\n"));
 assert(!r.loadSave(header+"2\n"+std::to_string(r.graph().entry)+"\n"+std::to_string(last)+"\n"));
 assert(!r.loadSave(header+"2\n0\n0001\n"));assert(!r.loadSave(header+"10001\n"));assert(!r.loadSave(saved.substr(0,saved.size()-1)));
 assert(!r.loadSave(std::string(MaxSaveBytes+1,'x')));
 assert(r.route()==route);assert(r.advance());print(r);assert(r.advance());print(r);assert(!r.advance());assert(r.current()->type=="end");
 assert(r.back());assert(r.loadSave(saved));assert(r.route()==route);assert(r.back());print(r);
 assert(r.restart());print(r);
 // Invalid graph loads are transactional even over a running story.
 auto atEntry=r.route();assert(!r.loadGraph(raw+"\n"));assert(!r.loadGraph("UGE-UNREAL-GRAPH/1\n"));
 auto bad=raw;bad[bad.find('\n')+1]='!';assert(!r.loadGraph(bad));assert(r.route()==atEntry);
 // A different graph revision cannot accept old saves.
 auto other=raw;const auto pos=other.find('\n',other.find('\n')+1)+1;other[pos]=other[pos]=='A'?'B':'A';
 assert(!r.loadGraph(other));assert(r.route()==atEntry);
 auto revised=read(argv[2]);const auto priorRevision=r.graph().revision;
 assert(r.loadGraph(revised));assert(r.graph().revision!=priorRevision);
 assert(!r.loadSave(saved));assert(r.route().size()==1);
 // A structurally valid looping graph is still bounded by history.
 Runtime loop;assert(loop.loadGraph(read(argv[3])));
 while(loop.route().size()<MaxHistory)assert(loop.advance());
 auto atLimit=loop.route();assert(!loop.advance());assert(loop.route()==atLimit);
 auto fullSave=loop.saveText();assert(loop.restart());assert(loop.loadSave(fullSave));assert(loop.route()==atLimit);
 Runtime advanced;assert(advanced.loadGraph(read(argv[4])));assert(advanced.graph().wireVersion==2);
 const auto* table=advanced.table("data");assert(table&&table->rows.size()==2&&table->columns.size()==7);
 assert(table->columns[4].targetTable=="links");
 const auto& row=table->rows[0];assert(row.id=="first"&&row.cells.size()==7);
 assert(row.cells[0].present&&!row.cells[0].isNull);
 assert(row.cells[1].intValue==9007199254740991LL);
 assert(!row.cells[2].boolValue&&row.cells[2].textValue=="false");
 assert(row.cells[3].textValue=="guide"&&row.cells[4].textValue=="linked");
 assert(row.cells[5].present&&row.cells[5].isNull);
 assert(!row.cells[6].present&&!row.cells[6].isNull);
 assert(table->rows[1].cells[1].intValue==-9007199254740991LL&&table->rows[1].cells[2].boolValue);
 assert(advanced.table("links")->rows[0].id=="linked"&&!advanced.table("missing"));
 assert(advanced.current()->publicPositionJson.find("\"interaction\"")==std::string::npos);
 assert(advanced.current()->interactionViewJson.find("SECRET")==std::string::npos);
 printFeature(advanced);
 assert(advanced.advance());printFeature(advanced);
 assert(advanced.current()->edges.size()==1&&advanced.current()->edges[0].action=="again");
 assert(!advanced.advance("finish"));assert(advanced.advance("again"));printFeature(advanced);
 std::cerr<<advanced.current()->text<<"\n";
 auto featureSave=advanced.saveText();assert(advanced.back());printFeature(advanced);
 assert(advanced.loadSave(featureSave));printFeature(advanced);
 assert(advanced.advance());printFeature(advanced);
 assert(advanced.current()->edges.size()==1&&advanced.current()->edges[0].action=="finish");
 assert(advanced.advance("finish"));printFeature(advanced);
 assert(advanced.advance());printFeature(advanced);assert(advanced.advance());printFeature(advanced);
 auto featureRoute=advanced.route();assert(!advanced.loadGraph(read(argv[5])));assert(!advanced.loadGraph(read(argv[6])));assert(advanced.route()==featureRoute&&advanced.graph().wireVersion==2);
 assert(advanced.loadGraph(raw));assert(advanced.graph().wireVersion==1&&advanced.graph().tables.empty());
 assert(!advanced.loadSave(featureSave));
 return 0;
}
`;
  const testcpp=path.join(dir,'native_test.cpp');fs.writeFileSync(testcpp,harness);
  const binary=path.join(dir,process.platform==='win32'?'native_test.exe':'native_test'),inc=path.join(dir,'Source','UniversalNarrative','Public');
  const built=cp.spawnSync(compiler,['-std=c++17','-Wall','-Wextra','-Werror','-pedantic','-fno-exceptions','-I'+inc,testcpp,'-o',binary],{encoding:'utf8',timeout:120000});
  assert.equal(built.status,0,(built.stdout||'')+(built.stderr||'')+String(built.error||''));
  const run=cp.spawnSync(binary,[path.join(dir,'Content','UGE','story.uge'),revisedPath,loopingPath,featuresPath,invalidCellPath,invalidRefPath],{encoding:'utf8',timeout:10000});
  assert.equal(run.status,0,(run.stdout||'')+(run.stderr||'')+String(run.error||''));
  let pos=C.start(p);const expected=[pos];pos=C.next(p,pos);expected.push(pos);pos=C.next(p,pos,'again');expected.push(pos,pos);pos=C.next(p,pos);expected.push(pos);const before=pos;pos=C.next(p,pos,'finish');expected.push(pos);pos=C.next(p,pos);expected.push(pos);pos=C.next(p,pos);expected.push(pos,before,C.start(p));
  const f0=C.start(features),f1=C.next(features,f0),f2=C.next(features,f1,'again'),f3=C.next(features,f2),f4=C.next(features,f3,'finish'),f5=C.next(features,f4),f6=C.next(features,f5);
  for(const f of [f0,f1,f2,f1,f2,f3,f4,f5,f6]){
   const {interaction,...publicPosition}=f;
   expected.push(f,publicPosition,f.rpg,I.view(features,f.interaction));
  }
  const actual=run.stdout.trim().split(/\r?\n/).map(JSON.parse);assert.deepEqual(actual,expected);
  assert.equal(run.stderr.replaceAll('\r\n','\n'),p.title+'\n'+p.characters[0].name+'\n'+p.scenes[0].pages[0].text+'\n'+C.dialogue(features,f2).text+'\n');
  console.log('OK C++17 pure runtime compiled and executed, exact Unicode/core position parity, RPG/interaction public projection and typed catalog, rollback, route save validation and malformed graph rejection.');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
console.log('OK Unreal source adapter, graph parity, ZIP, unsupported capability refusal. Unreal Editor native build not tested.');
