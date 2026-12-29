/* Unreal Engine 5 narrative component export using exact UGE graph expansion.
   Story text is encoded as data, never inserted into C++ or Blueprint source. */
(function(root,f){const api=f(typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGEUnreal=api;})(globalThis,function(G){
'use strict';
const MAX_HISTORY=10000,MAX_GRAPH_TEXT_BYTES=48*1024*1024,MAX_SAVE_BYTES=1024*1024,MAX_TABLES=512,MAX_CELLS=250000,MAX_ROWS=100000;
const utf8=new TextEncoder(),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unicodeErrors(p){
 const values=[['作品名稱',p.title],...p.characters.map(c=>['角色 '+c.id,c.name]),...p.scenes.flatMap(s=>[['場次 '+s.id,s.title],...s.pages.map(pg=>['台詞 '+pg.id,pg.text]),...s.choices.map(c=>['選項 '+c.id,c.label])])];
 function visit(x,path){
  if(typeof x==='string')values.push([path,x]);
  else if(Array.isArray(x))x.forEach((v,i)=>visit(v,path+'/'+i));
  else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x))visit(v,path+'/'+k);
 }
 visit(p.tables,'資料表');visit(p.rpg,'RPG');visit(p.interaction,'敘事互動');
 return values.filter(([,s])=>!validUnicode(s)).map(([where])=>'Unreal 文字含不合法 Unicode 或 NUL：'+where);
}
function specificErrors(p){
 const errors=unicodeErrors(p);
 if(p.tables.length>MAX_TABLES||p.tables.reduce((n,t)=>n+t.rows.length,0)>MAX_ROWS||p.tables.reduce((n,t)=>n+t.rows.length*t.columns.length,0)>MAX_CELLS)errors.push('Unreal 資料圖鑑容量超限（512 表／100,000 列／250,000 格）');
 return errors;
}
function preflight(p){
 const v=G.preflight(p),errors=[...v.errors.map(x=>x.replaceAll('Godot','Unreal')),...(v.errors.length?[]:specificErrors(p))],warnings=v.warnings.map(x=>x.replaceAll('Godot','Unreal'));
 if(!errors.length&&p.rpg)warnings.push('Unreal 藍圖可讀取 RPG 全部狀態；未實作隱藏數值。');
 if(!errors.length&&p.tables.length)warnings.push('Unreal 資料圖鑑為全部資料列的唯讀查詢；請確認可向讀者公開。');
 if(!errors.length&&p.interaction)warnings.push('Unreal 藍圖只提供可見互動投影，但原始故事資料仍可被檢查，並非加密。');
 return {errors,warnings};
}
function buildGraph(p){try{const graph=G.buildGraph(p),errors=specificErrors(p);if(errors.length)throw Error(errors.join('\n'));return {...graph,format:'uge-unreal-graph'};}catch(e){throw Error((e?.message||String(e)).replaceAll('Godot','Unreal'));}}
function validUnicode(s){
 if(typeof s!=='string'||s.includes('\0'))return false;
 for(let i=0;i<s.length;i++){
  const n=s.charCodeAt(i);
  if(n>=0xd800&&n<=0xdbff){const next=s.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))return false;}
  else if(n>=0xdc00&&n<=0xdfff)return false;
 }
 return true;
}
function base64(s){
 if(!validUnicode(s))throw Error('Unreal 文字含不合法 Unicode 或 NUL，拒絕不完整匯出');
 const b=utf8.encode(s);let out='';
 for(let i=0;i<b.length;i+=3){
  const a=b[i],j=i+1<b.length,c=j?b[i+1]:0,k=i+2<b.length,d=k?b[i+2]:0;
  out+=alphabet[a>>2]+alphabet[(a&3)<<4|c>>4]+(j?alphabet[(c&15)<<2|d>>6]:'=')+(k?alphabet[d&63]:'=');
 }
 return out;
}
function encodeGraph(graph){
 const keys=Object.keys(graph.nodes),count=keys.length;
 const idx=s=>{const m=/^n(0|[1-9][0-9]*)$/.exec(s);if(!m||Number(m[1])>=count)throw Error('Unreal 狀態圖索引無效');return Number(m[1]);};
 const tables=graph.tables||[],expanded=tables.length>0||Object.values(graph.nodes).some(n=>n.position.rpg!==undefined||n.position.interaction!==undefined);
 const lines=['UGE-UNREAL-GRAPH/'+(expanded?'2':'1'),base64(graph.projectId),base64(graph.revision),base64(graph.title),String(idx(graph.entry)),String(count)];
 let bytes=lines.reduce((n,s)=>n+s.length+1,0);
 function put(s){bytes+=s.length+1;if(bytes>MAX_GRAPH_TEXT_BYTES)throw Error('Unreal 狀態圖編碼超過 48 MiB，拒絕不完整匯出');lines.push(s);}
 const putField=s=>put(base64(s));
 if(expanded){
  put(String(tables.length));
  for(const t of tables){
   putField(t.id);putField(t.name);put(String(t.columns.length));put(String(t.rows.length));
   for(const c of t.columns){putField(c.id);putField(c.name);putField(c.type);putField(c.type==='row'?c.table:'');put(c.required?'1':'0');}
   for(const r of t.rows){
    putField(r.id);
    for(const c of t.columns){
     if(!Object.hasOwn(r.values,c.id)){put('0');continue;}
     const value=r.values[c.id];if(value===null){put('1');continue;}
     put('2');putField(String(value));
    }
   }
  }
 }
 for(let i=0;i<count;i++){
  const n=graph.nodes['n'+i];if(!n)throw Error('Unreal 狀態圖索引不連續');
  const {type,speaker,text,sceneTitle}=n.display;
  for(const s of [JSON.stringify(n.position),type,speaker,text,sceneTitle])putField(s);
  if(expanded){
   // Full exact state is internal replay evidence; the Blueprint-visible
   // position deliberately excludes raw narrative interaction internals.
   const {interaction,...publicPosition}=n.position;
   if(interaction!==undefined&&!n.interactionView)throw Error('Unreal 敘事互動缺少可見投影');
   putField(JSON.stringify(publicPosition));
   putField(n.position.rpg===undefined?'':JSON.stringify(n.position.rpg));
   putField(n.interactionView===undefined?'':JSON.stringify(n.interactionView));
  }
  if(n.edges.length>50000)throw Error('Unreal 單節點選項超限');
  put(String(n.edges.length));
  for(const e of n.edges){put(base64(e.action));put(base64(e.label));put(String(idx(e.target)));}
 }
 return lines.join('\n')+'\n';
}
const CORE=String.raw`#pragma once
// Engine-independent C++17 graph parser/player. No exceptions, eval, or third-party library.
#include <algorithm>
#include <charconv>
#include <cstdint>
#include <map>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace uge {
inline constexpr std::size_t MaxGraphBytes=48u*1024u*1024u;
inline constexpr std::size_t MaxSaveBytes=1024u*1024u;
inline constexpr std::uint32_t MaxNodes=50000u;
inline constexpr std::uint32_t MaxHistory=10000u;
inline constexpr std::uint32_t MaxTables=512u, MaxRows=100000u, MaxCells=250000u;
struct Edge { std::string action,label; std::uint32_t target=0; };
struct Cell { bool present=false,isNull=false,boolValue=false; std::int64_t intValue=0; std::string textValue; };
struct Column { std::string id,name,type,targetTable; bool required=false; };
struct Row { std::string id; std::vector<Cell> cells; };
struct Table { std::string id,name; std::vector<Column> columns; std::vector<Row> rows; };
struct Node {
 std::string positionJson,type,speaker,text,sceneTitle;
 std::string publicPositionJson,rpgStateJson,interactionViewJson; std::vector<Edge> edges;
};
struct Graph { std::string projectId,revision,title; std::uint32_t entry=0,wireVersion=1; std::vector<Node> nodes; std::vector<Table> tables; };
namespace detail {
struct Lines {
 std::string_view input; std::size_t off=0;
 bool next(std::string_view& out){
  if(off>=input.size())return false;
  const auto stop=input.find('\n',off);
  if(stop==std::string_view::npos)return false;
  out=input.substr(off,stop-off);off=stop+1;
  if(!out.empty()&&out.back()=='\r')out.remove_suffix(1);
  return true;
 }
 bool done()const{return off==input.size();}
 bool equals(std::string_view expected){std::string_view s;return next(s)&&s==expected;}
};
inline bool decimal(std::string_view s,std::uint32_t& out){
 if(s.empty()||s.size()>10||(s.size()>1&&s.front()=='0'))return false;
 for(char c:s)if(c<'0'||c>'9')return false;
 const auto r=std::from_chars(s.data(),s.data()+s.size(),out);
 return r.ec==std::errc{}&&r.ptr==s.data()+s.size();
}
inline bool safeInteger(std::string_view value,std::int64_t& out){
 if(value.empty()||value.size()>17||value=="-0")return false;
 const auto digits=value.front()=='-'?value.substr(1):value;
 if(digits.empty()||(digits.size()>1&&digits.front()=='0'))return false;
 for(char c:digits)if(c<'0'||c>'9')return false;
 const auto r=std::from_chars(value.data(),value.data()+value.size(),out);
 return r.ec==std::errc{}&&r.ptr==value.data()+value.size()&&out>=-9007199254740991LL&&out<=9007199254740991LL;
}
inline bool number(Lines& lines,std::uint32_t& out){std::string_view s;return lines.next(s)&&decimal(s,out);}
inline bool validUtf8(std::string_view s){
 for(std::size_t i=0;i<s.size();){
  auto c=static_cast<unsigned char>(s[i++]);if(c==0)return false;if(c<0x80)continue;
  unsigned length=0;std::uint32_t code=0,min=0;
  if(c>=0xc2&&c<=0xdf){length=1;code=c&0x1f;min=0x80;}
  else if(c>=0xe0&&c<=0xef){length=2;code=c&0x0f;min=0x800;}
  else if(c>=0xf0&&c<=0xf4){length=3;code=c&0x07;min=0x10000;}
  else return false;
  if(length>s.size()-i)return false;
  for(unsigned k=0;k<length;k++){auto x=static_cast<unsigned char>(s[i++]);if((x&0xc0)!=0x80)return false;code=(code<<6)|(x&0x3f);}
  if(code<min||code>0x10ffff||(code>=0xd800&&code<=0xdfff))return false;
 }
 return true;
}
inline int sextet(char c){
 if(c>='A'&&c<='Z')return c-'A';
 if(c>='a'&&c<='z')return c-'a'+26;
 if(c>='0'&&c<='9')return c-'0'+52;
 if(c=='+')return 62;
 if(c=='/')return 63;
 return -1;
}
inline bool decode(std::string_view line,std::string& out){
 if(line.size()%4)return false;
 out.clear();out.reserve(line.size()/4*3);
 for(std::size_t i=0;i<line.size();i+=4){
  const int a=sextet(line[i]),b=sextet(line[i+1]);if(a<0||b<0)return false;
  const bool final=i+4==line.size(),pad2=line[i+2]=='=',pad3=line[i+3]=='=';
  if((pad2||pad3)&&!final)return false;
  if(pad2&&!pad3)return false;
  const int c=pad2?0:sextet(line[i+2]),d=pad3?0:sextet(line[i+3]);if(c<0||d<0)return false;
  if(pad2&&(b&15))return false;
  if(!pad2&&pad3&&(c&3))return false;
  out.push_back(static_cast<char>((a<<2)|(b>>4)));
  if(!pad2)out.push_back(static_cast<char>(((b&15)<<4)|(c>>2)));
  if(!pad3)out.push_back(static_cast<char>(((c&3)<<6)|d));
 }
 return validUtf8(out);
}
inline bool field(Lines& lines,std::string& out){std::string_view s;return lines.next(s)&&decode(s,out);}
inline bool id(std::string_view s){
 if(s.empty()||s.size()>64||s.front()<'a'||s.front()>'z')return false;
 for(char c:s)if(!((c>='a'&&c<='z')||(c>='0'&&c<='9')||c=='_'))return false;
 return s!="constructor"&&s!="prototype"&&s!="__proto__";
}
inline bool revision(std::string_view s){
 const auto dash=s.find('-');if(dash==std::string_view::npos||dash==0||s.size()!=dash+17)return false;
 std::uint32_t count=0;if(!decimal(s.substr(0,dash),count)||count==0)return false;
 for(char c:s.substr(dash+1))if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')))return false;
 return true;
}
inline bool parseTables(Lines& lines,Graph& graph){
 std::uint32_t tableCount=0,totalRows=0,totalCells=0;
 if(!number(lines,tableCount)||tableCount>MaxTables||tableCount>(lines.input.size()-lines.off)/4u)return false;
 std::map<std::string,std::set<std::string>> rowIndex;
 graph.tables.reserve(tableCount);
 for(std::uint32_t i=0;i<tableCount;i++){
  Table t;std::uint32_t cols=0,rows=0;
  if(!field(lines,t.id)||!id(t.id)||rowIndex.count(t.id)||!field(lines,t.name)||t.name.empty()||!number(lines,cols)||cols>64||!number(lines,rows)||rows>10000)return false;
  if(rows>MaxRows-totalRows||rows*cols>MaxCells-totalCells||rows>(lines.input.size()-lines.off))return false;
  totalRows+=rows;totalCells+=rows*cols;
  std::set<std::string> columnIds;t.columns.reserve(cols);t.rows.reserve(rows);
  for(std::uint32_t j=0;j<cols;j++){
   Column c;std::uint32_t required=0;
   if(!field(lines,c.id)||!id(c.id)||!columnIds.insert(c.id).second||!field(lines,c.name)||c.name.empty()||!field(lines,c.type)||!field(lines,c.targetTable)||!number(lines,required)||required>1)return false;
   if(c.type!="string"&&c.type!="int"&&c.type!="bool"&&c.type!="asset"&&c.type!="character"&&c.type!="row")return false;
   if(c.type=="row"?!id(c.targetTable):!c.targetTable.empty())return false;
   c.required=required==1;t.columns.push_back(std::move(c));
  }
  auto& rowIds=rowIndex[t.id];
  for(std::uint32_t j=0;j<rows;j++){
   Row r;if(!field(lines,r.id)||!id(r.id)||!rowIds.insert(r.id).second)return false;
   r.cells.reserve(cols);
   for(const auto& c:t.columns){
    Cell cell;std::uint32_t state=0;if(!number(lines,state)||state>2)return false;
    cell.present=state!=0;cell.isNull=state==1;
    if(state!=2){if(c.required)return false;}
    else{
     if(!field(lines,cell.textValue))return false;
     if(c.type=="int"){if(!safeInteger(cell.textValue,cell.intValue))return false;}
     else if(c.type=="bool"){if(cell.textValue!="true"&&cell.textValue!="false")return false;cell.boolValue=cell.textValue=="true";}
     else if(c.type=="asset"){return false;} // actual asset payload unsupported
     else if(c.type=="character"||c.type=="row"){if(!id(cell.textValue))return false;}
     else if(cell.textValue.size()>40000u)return false; // authored 10k UTF-16 units
    }
    r.cells.push_back(std::move(cell));
   }
   t.rows.push_back(std::move(r));
  }
  graph.tables.push_back(std::move(t));
 }
 for(const auto& t:graph.tables)for(std::size_t col=0;col<t.columns.size();col++){
  const auto& c=t.columns[col];if(c.type!="row")continue;
  const auto target=rowIndex.find(c.targetTable);if(target==rowIndex.end())return false;
  for(const auto& r:t.rows){const auto& cell=r.cells[col];if(cell.present&&!cell.isNull&&!target->second.count(cell.textValue))return false;}
 }
 return true;
}
inline bool connects(const Graph& graph,std::uint32_t from,std::uint32_t to){
 if(from>=graph.nodes.size()||to>=graph.nodes.size())return false;
 const auto& edges=graph.nodes[from].edges;
 return std::any_of(edges.begin(),edges.end(),[to](const Edge& e){return e.target==to;});
}
} // namespace detail

inline bool ParseGraph(std::string_view raw,Graph& graph,std::string& error){
 const auto fail=[&](const char* why){error=why;return false;};
 if(raw.size()>MaxGraphBytes)return fail("Graph exceeds byte limit");
 detail::Lines lines{raw};Graph result;std::uint32_t count=0;std::string_view header;
 if(!lines.next(header)||(header!="UGE-UNREAL-GRAPH/1"&&header!="UGE-UNREAL-GRAPH/2"))return fail("Invalid graph header");
 result.wireVersion=header=="UGE-UNREAL-GRAPH/2"?2:1;
 if(!detail::field(lines,result.projectId)||!detail::id(result.projectId)||!detail::field(lines,result.revision)||!detail::revision(result.revision)||!detail::field(lines,result.title)||!detail::number(lines,result.entry)||!detail::number(lines,count)||!count||count>MaxNodes||result.entry>=count)return fail("Invalid graph header");
 if(result.wireVersion==2&&!detail::parseTables(lines,result))return fail("Invalid typed catalog data");
 // The minimum data for one node includes six newline-delimited fields.
 if(count>(raw.size()-lines.off)/6u)return fail("Graph node count exceeds remaining data");
 result.nodes.reserve(count);
 for(std::uint32_t i=0;i<count;i++){
  Node n;std::uint32_t edges=0;
  if(!detail::field(lines,n.positionJson)||!detail::field(lines,n.type)||!detail::field(lines,n.speaker)||!detail::field(lines,n.text)||!detail::field(lines,n.sceneTitle))return fail("Invalid graph node data");
  if(result.wireVersion==2){
   if(!detail::field(lines,n.publicPositionJson)||!detail::field(lines,n.rpgStateJson)||!detail::field(lines,n.interactionViewJson)||n.publicPositionJson.empty())return fail("Invalid graph projection data");
  }else n.publicPositionJson=n.positionJson;
  if(!detail::number(lines,edges)||edges>MaxNodes||edges>(raw.size()-lines.off)/3u)return fail("Invalid graph edge count");
  if(n.positionJson.empty())return fail("Missing graph position");
  if(n.type!="page"&&n.type!="choice"&&n.type!="continue"&&n.type!="end")return fail("Unknown graph display type");
  if((n.type=="end"&&edges!=0)||((n.type=="page"||n.type=="continue")&&edges!=1)||(n.type=="choice"&&edges==0))return fail("Invalid graph edge count");
  n.edges.reserve(edges);std::set<std::string> actions;
  for(std::uint32_t j=0;j<edges;j++){
   Edge e;
   if(!detail::field(lines,e.action)||!detail::field(lines,e.label)||!detail::number(lines,e.target)||e.target>=count)return fail("Invalid graph edge");
   if((n.type=="choice"&&!detail::id(e.action))||(n.type!="choice"&&!e.action.empty())||!actions.insert(e.action).second)return fail("Invalid or duplicate graph action");
   n.edges.push_back(std::move(e));
  }
  result.nodes.push_back(std::move(n));
 }
 if(!lines.done())return fail("Unexpected trailing graph data");
 graph=std::move(result);error.clear();return true;
}
class Runtime {
 Graph graph_;std::vector<std::uint32_t> route_;std::string error_;
 bool fail(const char* why){error_=why;return false;}
 public:
 bool loadGraph(std::string_view raw){
  Graph candidate;if(!ParseGraph(raw,candidate,error_))return false;
  graph_=std::move(candidate);route_={graph_.entry};return true;
 }
 bool ready()const{return !route_.empty();}
 const Graph& graph()const{return graph_;}
 const Table* table(std::string_view id)const{
  for(const auto& t:graph_.tables)if(t.id==id)return &t;
  return nullptr;
 }
 const std::vector<std::uint32_t>& route()const{return route_;}
 const std::string& error()const{return error_;}
 const Node* current()const{return ready()?&graph_.nodes[route_.back()]:nullptr;}
 bool restart(){if(!ready())return fail("No graph loaded");route_={graph_.entry};error_.clear();return true;}
 bool advance(std::string_view action=""){
  const auto* n=current();if(!n)return fail("No graph loaded");
  if(route_.size()>=MaxHistory)return fail("History limit reached");
  for(const auto& e:n->edges)if(e.action==action){route_.push_back(e.target);error_.clear();return true;}
  return fail("Action unavailable");
 }
 bool back(){if(route_.size()<=1)return fail("No earlier position");route_.pop_back();error_.clear();return true;}
 std::string saveText()const{
  if(!ready())return {};
  std::string out="UGE-UNREAL-SAVE/1\n"+graph_.projectId+"\n"+graph_.revision+"\n"+std::to_string(route_.size())+"\n";
  for(auto n:route_)out+=std::to_string(n)+"\n";
  return out;
 }
 bool loadSave(std::string_view raw){
  if(!ready())return fail("No graph loaded");
  if(raw.size()>MaxSaveBytes)return fail("Save exceeds byte limit");
  detail::Lines lines{raw};std::uint32_t count=0;
  if(!lines.equals("UGE-UNREAL-SAVE/1")||!lines.equals(graph_.projectId)||!lines.equals(graph_.revision)||!detail::number(lines,count)||!count||count>MaxHistory)return fail("Incompatible save header");
  std::vector<std::uint32_t> candidate;candidate.reserve(count);
  for(std::uint32_t i=0;i<count;i++){
   std::uint32_t n=0;if(!detail::number(lines,n)||n>=graph_.nodes.size())return fail("Invalid save node");
   if(i==0?n!=graph_.entry:!detail::connects(graph_,candidate.back(),n))return fail("Illegal save route");
   candidate.push_back(n);
  }
  if(!lines.done())return fail("Unexpected trailing save data");
  route_=std::move(candidate);error_.clear();return true;
 }
};
} // namespace uge
`;
const UPROJECT=JSON.stringify({FileVersion:3,Category:'Games',Description:'UGE isolated Unreal Engine narrative component',Modules:[{Name:'UniversalNarrative',Type:'Runtime',LoadingPhase:'Default'}]},null,2)+'\n';
const TARGET=(name,type)=>`using UnrealBuildTool;
using System.Collections.Generic;
public class ${name}Target : TargetRules
{
    public ${name}Target(TargetInfo Target) : base(Target)
    {
        Type = TargetType.${type};
        DefaultBuildSettings = BuildSettingsVersion.V2;
        ExtraModuleNames.Add("UniversalNarrative");
    }
}
`;
const BUILD=`using UnrealBuildTool;
public class UniversalNarrative : ModuleRules
{
    public UniversalNarrative(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp17;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
    }
}
`;
const MODULE=`#include "Modules/ModuleManager.h"
IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, UniversalNarrative, "UniversalNarrative");
`;
const HEADER=String.raw`#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "UgeGraphCore.h"
#include "UgeNarrativeComponent.generated.h"

USTRUCT(BlueprintType)
struct FUgeNarrativeNode
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Type;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Speaker;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Text;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString SceneTitle;
    // Public narrative position only; raw interaction state stays in baked data.
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString PositionJson;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString RpgStateJson;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString InteractionViewJson;
};
USTRUCT(BlueprintType)
struct FUgeNarrativeChoice
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Action;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Label;
};

USTRUCT(BlueprintType)
struct FUgeCatalogColumn
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Id;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Name;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Type;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString TargetTable;
    UPROPERTY(BlueprintReadOnly, Category="UGE") bool bRequired=false;
};
USTRUCT(BlueprintType)
struct FUgeCatalogTable
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Id;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Name;
    UPROPERTY(BlueprintReadOnly, Category="UGE") int32 RowCount=0;
    UPROPERTY(BlueprintReadOnly, Category="UGE") TArray<FUgeCatalogColumn> Columns;
};
USTRUCT(BlueprintType)
struct FUgeCatalogCell
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString ColumnId;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Type;
    UPROPERTY(BlueprintReadOnly, Category="UGE") bool bPresent=false;
    UPROPERTY(BlueprintReadOnly, Category="UGE") bool bIsNull=false;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString TextValue;
    UPROPERTY(BlueprintReadOnly, Category="UGE") int64 IntegerValue=0;
    UPROPERTY(BlueprintReadOnly, Category="UGE") bool bBoolValue=false;
};
USTRUCT(BlueprintType)
struct FUgeCatalogRow
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Id;
    UPROPERTY(BlueprintReadOnly, Category="UGE") TArray<FUgeCatalogCell> Cells;
};

UCLASS(ClassGroup=(UGE), meta=(BlueprintSpawnableComponent))
class UNIVERSALNARRATIVE_API UUgeNarrativeComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UUgeNarrativeComponent();
    UFUNCTION(BlueprintCallable, Category="UGE") bool OpenDefaultStory();
    UFUNCTION(BlueprintPure, Category="UGE") bool IsStoryReady() const;
    UFUNCTION(BlueprintPure, Category="UGE") FString GetStoryTitle() const;
    UFUNCTION(BlueprintPure, Category="UGE") FUgeNarrativeNode GetCurrentNode() const;
    UFUNCTION(BlueprintPure, Category="UGE") TArray<FUgeNarrativeChoice> GetAvailableChoices() const;
    UFUNCTION(BlueprintPure, Category="UGE") TArray<FUgeCatalogTable> GetCatalogTables() const;
    // Read-only bounded query. Offset is zero-based; invalid queries return empty.
    UFUNCTION(BlueprintPure, Category="UGE") TArray<FUgeCatalogRow> GetCatalogRows(const FString& TableId, int32 Offset=0, int32 Limit=25) const;
    UFUNCTION(BlueprintCallable, Category="UGE") bool Advance(const FString& Action);
    UFUNCTION(BlueprintCallable, Category="UGE") bool Rollback();
    UFUNCTION(BlueprintCallable, Category="UGE") bool Restart();
    UFUNCTION(BlueprintPure, Category="UGE") FString SaveText() const;
    UFUNCTION(BlueprintCallable, Category="UGE") bool LoadSaveText(const FString& Save);
    UFUNCTION(BlueprintPure, Category="UGE") FString GetLastError() const;
protected:
    virtual void BeginPlay() override;
private:
    uge::Runtime Player;
    FString FileError;
};
`;
const CPP=String.raw`#include "UgeNarrativeComponent.h"
#include "Containers/StringConv.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

namespace {
FString ToUnreal(const std::string& Value)
{
    if(Value.empty()) return FString();
    const FUTF8ToTCHAR Converted(reinterpret_cast<const UTF8CHAR*>(Value.data()), static_cast<int32>(Value.size()));
    return FString(Converted.Length(), Converted.Get());
}
std::string ToUtf8(const FString& Value)
{
    const FTCHARToUTF8 Converted(*Value, Value.Len());
    return std::string(reinterpret_cast<const char*>(Converted.Get()), Converted.Length());
}
}
UUgeNarrativeComponent::UUgeNarrativeComponent()
{
    PrimaryComponentTick.bCanEverTick = false;
}
void UUgeNarrativeComponent::BeginPlay()
{
    Super::BeginPlay();
    if(!OpenDefaultStory()) UE_LOG(LogTemp, Error, TEXT("UGE: %s"), *GetLastError());
}
bool UUgeNarrativeComponent::OpenDefaultStory()
{
    FileError.Reset();
    const FString Path=FPaths::Combine(FPaths::ProjectContentDir(), TEXT("UGE/story.uge"));
    const int64 Bytes=IFileManager::Get().FileSize(*Path);
    if(Bytes<0 || Bytes>static_cast<int64>(uge::MaxGraphBytes))
    {
        FileError=TEXT("Story file missing or too large");
        return false;
    }
    FString Raw;
    if(!FFileHelper::LoadFileToString(Raw,*Path))
    {
        FileError=TEXT("Story file could not be read");
        return false;
    }
    return Player.loadGraph(ToUtf8(Raw));
}
bool UUgeNarrativeComponent::IsStoryReady()const{return Player.ready();}
FString UUgeNarrativeComponent::GetStoryTitle()const{return ToUnreal(Player.graph().title);}
FUgeNarrativeNode UUgeNarrativeComponent::GetCurrentNode()const
{
    FUgeNarrativeNode View;
    if(const uge::Node* N=Player.current())
    {
        View.Type=ToUnreal(N->type);View.Speaker=ToUnreal(N->speaker);
        View.Text=ToUnreal(N->text);View.SceneTitle=ToUnreal(N->sceneTitle);
        View.PositionJson=ToUnreal(N->publicPositionJson);
        View.RpgStateJson=ToUnreal(N->rpgStateJson);
        View.InteractionViewJson=ToUnreal(N->interactionViewJson);
    }
    return View;
}
TArray<FUgeNarrativeChoice> UUgeNarrativeComponent::GetAvailableChoices()const
{
    TArray<FUgeNarrativeChoice> Result;
    if(const uge::Node* N=Player.current()) for(const auto& Edge:N->edges)
    {
        FUgeNarrativeChoice Choice;Choice.Action=ToUnreal(Edge.action);Choice.Label=ToUnreal(Edge.label);
        Result.Add(MoveTemp(Choice));
    }
    return Result;
}
TArray<FUgeCatalogTable> UUgeNarrativeComponent::GetCatalogTables()const
{
    TArray<FUgeCatalogTable> Result;
    for(const auto& Table:Player.graph().tables)
    {
        FUgeCatalogTable Info;Info.Id=ToUnreal(Table.id);Info.Name=ToUnreal(Table.name);Info.RowCount=static_cast<int32>(Table.rows.size());
        for(const auto& Column:Table.columns)
        {
            FUgeCatalogColumn C;C.Id=ToUnreal(Column.id);C.Name=ToUnreal(Column.name);C.Type=ToUnreal(Column.type);C.TargetTable=ToUnreal(Column.targetTable);C.bRequired=Column.required;
            Info.Columns.Add(MoveTemp(C));
        }
        Result.Add(MoveTemp(Info));
    }
    return Result;
}
TArray<FUgeCatalogRow> UUgeNarrativeComponent::GetCatalogRows(const FString& TableId,int32 Offset,int32 Limit)const
{
    TArray<FUgeCatalogRow> Result;
    const uge::Table* Table=Player.table(ToUtf8(TableId));
    if(!Table||Offset<0||Limit<1||Limit>100||static_cast<std::size_t>(Offset)>=Table->rows.size())return Result;
    const std::size_t End=std::min(Table->rows.size(),static_cast<std::size_t>(Offset)+static_cast<std::size_t>(Limit));
    for(std::size_t i=static_cast<std::size_t>(Offset);i<End;++i)
    {
        const auto& Row=Table->rows[i];FUgeCatalogRow R;R.Id=ToUnreal(Row.id);
        for(std::size_t j=0;j<Row.cells.size();++j)
        {
            const auto& Cell=Row.cells[j];const auto& Column=Table->columns[j];FUgeCatalogCell C;
            C.ColumnId=ToUnreal(Column.id);C.Type=ToUnreal(Column.type);C.bPresent=Cell.present;C.bIsNull=Cell.isNull;
            C.TextValue=ToUnreal(Cell.textValue);C.IntegerValue=Cell.intValue;C.bBoolValue=Cell.boolValue;
            R.Cells.Add(MoveTemp(C));
        }
        Result.Add(MoveTemp(R));
    }
    return Result;
}
bool UUgeNarrativeComponent::Advance(const FString& Action){FileError.Reset();return Player.advance(ToUtf8(Action));}
bool UUgeNarrativeComponent::Rollback(){FileError.Reset();return Player.back();}
bool UUgeNarrativeComponent::Restart(){FileError.Reset();return Player.restart();}
FString UUgeNarrativeComponent::SaveText()const{return ToUnreal(Player.saveText());}
bool UUgeNarrativeComponent::LoadSaveText(const FString& Save)
{
    FileError.Reset();
    if(Save.Len()>static_cast<int32>(uge::MaxSaveBytes))
    {
        FileError=TEXT("Save exceeds byte limit");
        return false;
    }
    return Player.loadSave(ToUtf8(Save));
}
FString UUgeNarrativeComponent::GetLastError()const{return FileError.IsEmpty()?ToUnreal(Player.error()):FileError;}
`;
const CONFIG=`[/Script/UnrealEd.ProjectPackagingSettings]
+DirectoriesToAlwaysStageAsNonUFS=(Path="UGE")
`;
const README=`UGE Unreal Engine 5 isolated C++ narrative project

1. Use an installed, licensed Unreal Engine 5 with its normal C++ toolchain.
2. Open UniversalNarrative.uproject and generate/build its C++ module if prompted.
3. Create or open a level, add an Actor and its UgeNarrativeComponent. It loads Content/UGE/story.uge at BeginPlay.
4. A Blueprint UI can display GetCurrentNode and GetAvailableChoices. Call Advance with the selected Action (empty for Continue), then update the view.
5. Rollback and Restart replay only validated graph edges. SaveText and LoadSaveText handle a validated portable save string; use your own Blueprint save slot for disk persistence.

6. GetCurrentNode exposes the public position, authored RPG state and visible interaction JSON separately. Raw interaction flags/state are not part of the Blueprint-facing view; source story files are not encrypted.
7. GetCatalogTables returns typed column metadata and row counts. GetCatalogRows(table ID, offset, limit 1-100) returns read-only typed cells; missing and explicit null remain distinct.

This export provides an importable source component and graph, not a finished level or UMG widget. The dependency-free C++17 core is tested separately; Unreal Editor native build, module/Blueprint binding and packaging must be verified in the actual engine. Do not assume a native build passed. Authored RPG events, interaction gating/tone/visible projections and read-only typed tables are supported through exact graph expansion; asset payloads and audio/visual cues are explicitly rejected. No arbitrary player RPG/interaction actions or catalog writes are exposed.
`;
function compile(p){
 const graph=buildGraph(p),story=encodeGraph(graph);
 return {'UniversalNarrative.uproject':UPROJECT,
 'Source/UniversalNarrative.Target.cs':TARGET('UniversalNarrative','Game'),
 'Source/UniversalNarrativeEditor.Target.cs':TARGET('UniversalNarrativeEditor','Editor'),
 'Source/UniversalNarrative/UniversalNarrative.Build.cs':BUILD,
 'Source/UniversalNarrative/Private/UniversalNarrative.cpp':MODULE,
 'Source/UniversalNarrative/Public/UgeGraphCore.h':CORE,
 'Source/UniversalNarrative/Public/UgeNarrativeComponent.h':HEADER,
 'Source/UniversalNarrative/Private/UgeNarrativeComponent.cpp':CPP,
 'Content/UGE/story.uge':story,
 'Config/DefaultGame.ini':CONFIG,
 'README.txt':README};
}
return {compile,preflight,buildGraph,MAX_HISTORY,MAX_GRAPH_TEXT_BYTES,MAX_SAVE_BYTES};
});
