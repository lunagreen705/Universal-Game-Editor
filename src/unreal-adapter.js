/* Unreal Engine 5 narrative component export using exact UGE graph expansion.
   Story text is encoded as data, never inserted into C++ or Blueprint source. */
(function(root,f){const api=f(typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGEUnreal=api;})(globalThis,function(G){
'use strict';
const MAX_HISTORY=10000,MAX_GRAPH_TEXT_BYTES=48*1024*1024,MAX_SAVE_BYTES=1024*1024;
const utf8=new TextEncoder(),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unicodeErrors(p){
 const values=[['作品名稱',p.title],...p.characters.map(c=>['角色 '+c.id,c.name]),...p.scenes.flatMap(s=>[['場次 '+s.id,s.title],...s.pages.map(pg=>['台詞 '+pg.id,pg.text]),...s.choices.map(c=>['選項 '+c.id,c.label])])];
 return values.filter(([,s])=>!validUnicode(s)).map(([where])=>'Unreal 文字含不合法 Unicode 或 NUL：'+where);
}
function preflight(p){if(p?.interaction!=null||(Array.isArray(p?.events)&&p.events.some(e=>e&&(Object.hasOwn(e,'interactionWhen')||Object.hasOwn(e,'interactionActions'))))||(Array.isArray(p?.scenes)&&p.scenes.some(s=>Array.isArray(s?.choices)&&s.choices.some(c=>c&&Object.hasOwn(c,'interactionWhen')))))return {errors:['此 Unreal 轉接器尚不支援敘事互動。'],warnings:[]};if(p?.rpg!=null||Object.hasOwn(p||{},'rpgSeed')||(Array.isArray(p?.events)&&p.events.some(e=>e&&Object.hasOwn(e,'rpgActions')))||p?.tables?.length)return {errors:['此 Unreal 轉接器尚不支援 RPG 或資料表。'],warnings:[]};const v=G.preflight(p);return {errors:[...v.errors.map(x=>x.replaceAll('Godot','Unreal')),...(v.errors.length?[]:unicodeErrors(p))],warnings:v.warnings.map(x=>x.replaceAll('Godot','Unreal'))};}
function buildGraph(p){const pre=preflight(p);if(pre.errors.length)throw Error(pre.errors.join('\n'));try{const graph=G.buildGraph(p),errors=unicodeErrors(p);if(errors.length)throw Error(errors.join('\n'));return {...graph,format:'uge-unreal-graph'};}catch(e){throw Error((e?.message||String(e)).replaceAll('Godot','Unreal'));}}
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
 const lines=['UGE-UNREAL-GRAPH/1',base64(graph.projectId),base64(graph.revision),base64(graph.title),String(idx(graph.entry)),String(count)];
 let bytes=lines.reduce((n,s)=>n+s.length+1,0);
 function put(s){bytes+=s.length+1;if(bytes>MAX_GRAPH_TEXT_BYTES)throw Error('Unreal 狀態圖編碼超過 48 MiB，拒絕不完整匯出');lines.push(s);}
 for(let i=0;i<count;i++){
  const n=graph.nodes['n'+i];if(!n)throw Error('Unreal 狀態圖索引不連續');
  const {type,speaker,text,sceneTitle}=n.display;
  for(const s of [JSON.stringify(n.position),type,speaker,text,sceneTitle])put(base64(s));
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
struct Edge { std::string action,label; std::uint32_t target=0; };
struct Node { std::string positionJson,type,speaker,text,sceneTitle; std::vector<Edge> edges; };
struct Graph { std::string projectId,revision,title; std::uint32_t entry=0; std::vector<Node> nodes; };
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
inline bool connects(const Graph& graph,std::uint32_t from,std::uint32_t to){
 if(from>=graph.nodes.size()||to>=graph.nodes.size())return false;
 const auto& edges=graph.nodes[from].edges;
 return std::any_of(edges.begin(),edges.end(),[to](const Edge& e){return e.target==to;});
}
} // namespace detail

inline bool ParseGraph(std::string_view raw,Graph& graph,std::string& error){
 const auto fail=[&](const char* why){error=why;return false;};
 if(raw.size()>MaxGraphBytes)return fail("Graph exceeds byte limit");
 detail::Lines lines{raw};Graph result;std::uint32_t count=0;
 if(!lines.equals("UGE-UNREAL-GRAPH/1")||!detail::field(lines,result.projectId)||!detail::id(result.projectId)||!detail::field(lines,result.revision)||!detail::revision(result.revision)||!detail::field(lines,result.title)||!detail::number(lines,result.entry)||!detail::number(lines,count)||!count||count>MaxNodes||result.entry>=count)return fail("Invalid graph header");
 // The minimum data for one node includes six newline-delimited fields.
 if(count>(raw.size()-lines.off)/6u)return fail("Graph node count exceeds remaining data");
 result.nodes.reserve(count);
 for(std::uint32_t i=0;i<count;i++){
  Node n;std::uint32_t edges=0;
  if(!detail::field(lines,n.positionJson)||!detail::field(lines,n.type)||!detail::field(lines,n.speaker)||!detail::field(lines,n.text)||!detail::field(lines,n.sceneTitle)||!detail::number(lines,edges)||edges>MaxNodes||edges>(raw.size()-lines.off)/3u)return fail("Invalid graph node data");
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
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString PositionJson;
};
USTRUCT(BlueprintType)
struct FUgeNarrativeChoice
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Action;
    UPROPERTY(BlueprintReadOnly, Category="UGE") FString Label;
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
        View.PositionJson=ToUnreal(N->positionJson);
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

This export provides an importable source component and graph, not a finished level or UMG widget. The dependency-free C++17 core is tested separately; Unreal Editor native build, module/Blueprint binding and packaging must be verified in the actual engine. Do not assume a native build passed. Supported narrative/variables/choices/ordinary events only. RPG, assets, audio/visual cues and tables are explicitly rejected.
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
