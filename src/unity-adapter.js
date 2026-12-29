/* Offline Unity 2022.3-targeted narrative project export (native engine test pending).
   Uses the same fully expanded, exact UGE core state graph as the Godot adapter. */
(function(root,f){const api=f(typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGEUnity=api;})(globalThis,function(G){
'use strict';
const MAX_NODES=G.MAX_NODES,MAX_BYTES=G.MAX_GRAPH_BYTES,MAX_HISTORY=G.MAX_HISTORY;
function preflight(p){
 const v=G.preflight(p),label=s=>s.replaceAll('Godot','Unity');
 return {errors:v.errors.map(label),warnings:v.warnings.map(label)};
}
function tableDto(t){
 const types=new Map(t.columns.map(c=>[c.id,c.type]));
 return {id:t.id,name:t.name,columns:t.columns,rows:t.rows.map(r=>({id:r.id,cells:Object.entries(r.values).map(([column,value])=>({
  column,type:types.get(column),isNull:value===null,
  ...(value===null?{}:types.get(column)==='int'?{intValue:value}:types.get(column)==='bool'?{boolValue:value}:{stringValue:value})
 }))}))};
}
function interactionDto(v){return {...v,toneScores:Object.entries(v.toneScores).map(([id,value])=>({id,value}))};}
function buildGraph(p){
 const v=preflight(p);if(v.errors.length)throw Error(v.errors.join('\n'));
 let base;try{base=G.buildGraph(p);}catch(e){throw Error(e.message.replaceAll('Godot','Unity'));}
 // JsonUtility uses DTO arrays rather than arbitrary dictionaries. Position remains
 // the exact JSON snapshot for native save bridges; no reconstructed game state.
 const encoder=new TextEncoder();let bytes=0;const bounded=x=>{bytes+=encoder.encode(JSON.stringify(x)).length;if(bytes>MAX_BYTES)throw Error('Unity 狀態圖超過 24 MB，拒絕不完整匯出');return x;};
 const nodes=Object.entries(base.nodes).map(([id,n])=>bounded({id,snapshotJson:JSON.stringify(n.position),stateJson:JSON.stringify(n.position.state),firedJson:JSON.stringify(n.position.firedEvents),display:n.display,edges:n.edges,
 ...(n.position.rpg!==undefined?{rpgJson:JSON.stringify(n.position.rpg)}:{}),
 ...(n.interactionView!==undefined?{hasInteraction:true,interactionView:interactionDto(n.interactionView)}:{})}));
 const graph={schema:1,format:'uge-unity-graph',projectId:base.projectId,title:base.title,revision:base.revision,entry:base.entry,nodes,...(base.tables?{tables:base.tables.map(t=>bounded(tableDto(t)))}:{})};
 if(encoder.encode(JSON.stringify(graph)).length>MAX_BYTES)throw Error('Unity 狀態圖超過 24 MB，拒絕不完整匯出');
 return graph;
}
const RUNTIME=`// Generated Unity narrative transport. Author text and state remain JSON data.
using System;
using System.Collections.Generic;
using System.Text;
using UnityEngine;
namespace UGE {
    [Serializable] public sealed class GraphData {
        public int schema; public string format, projectId, title, revision, entry;
        public NodeData[] nodes; public TableData[] tables;
    }
    [Serializable] public sealed class DisplayData { public string type, speaker, text, sceneTitle; }
    [Serializable] public sealed class EdgeData { public string action, label, target; }
    [Serializable] public sealed class NodeData {
        public string id, snapshotJson, stateJson, firedJson, rpgJson;
        public bool hasInteraction; public InteractionData interactionView;
        public DisplayData display;
        public EdgeData[] edges;
    }
    // Typed, readonly authored catalog data. Absent cells have no DTO; nullable
    // cells retain an explicit flag. No dynamic JSON object deserialization.
    [Serializable] public sealed class ColumnData { public string id, name, type, table; public bool required; }
    [Serializable] public sealed class CellData {
        public string column, type, stringValue;
        public bool isNull, boolValue;
        public long intValue;
        public string ValueText() {
            if (isNull) return "null";
            if (type == "int") return intValue.ToString(System.Globalization.CultureInfo.InvariantCulture);
            if (type == "bool") return boolValue ? "true" : "false";
            return stringValue ?? "";
        }
    }
    [Serializable] public sealed class RowData { public string id; public CellData[] cells; }
    [Serializable] public sealed class TableData { public string id, name; public ColumnData[] columns; public RowData[] rows; }
    [Serializable] public sealed class TableInfo { public string id, name; public int rowCount; public ColumnData[] columns; }
    // Only the core's current visible interaction view is used for player UI.
    [Serializable] public sealed class TraceData { public string id, name, character; }
    [Serializable] public sealed class ScoreData { public string id; public int value; }
    [Serializable] public sealed class EvidenceData { public string id, title, text; public bool collected; }
    [Serializable] public sealed class RecordData { public string id, title, text; public bool read; }
    [Serializable] public sealed class NoteData { public string id, title, text; }
    [Serializable] public sealed class QueryData { public string[] tokens, records; }
    [Serializable] public sealed class InteractionData {
        public TraceData[] traceOrder;
        public ScoreData[] toneScores;
        public EvidenceData[] evidence;
        public RecordData[] records;
        public NoteData[] notes, journal;
        public QueryData[] queries;
    }
    [Serializable] public sealed class SaveData {
        public int schema; public string format, projectId, revision;
        public string[] route;
    }

    public sealed class NarrativeRuntime {
        public const int MaxNodes = 50000;
        public const int MaxHistory = 10000;
        public const int MaxSaveBytes = 1048576;
        private readonly GraphData graph;
        private readonly Dictionary<string, NodeData> nodes = new Dictionary<string, NodeData>(StringComparer.Ordinal);
        private readonly Dictionary<string, TableData> tables = new Dictionary<string, TableData>(StringComparer.Ordinal);
        private List<string> route = new List<string>();
        public string Error { get; private set; } = "";
        public string Title { get { return graph.title; } }
        public string ProjectId { get { return graph.projectId; } }
        public string Revision { get { return graph.revision; } }
        public int HistoryCount { get { return route.Count; } }

        public NarrativeRuntime(string raw) {
            if (String.IsNullOrEmpty(raw) || Encoding.UTF8.GetByteCount(raw) > 24 * 1024 * 1024)
                throw new ArgumentException("Invalid or oversized narrative graph");
            graph = JsonUtility.FromJson<GraphData>(raw);
            if (graph == null || graph.schema != 1 || graph.format != "uge-unity-graph" ||
                String.IsNullOrEmpty(graph.projectId) || String.IsNullOrEmpty(graph.revision) || graph.title == null ||
                graph.nodes == null || graph.nodes.Length == 0 || graph.nodes.Length > MaxNodes)
                throw new ArgumentException("Invalid narrative graph header");
            if (!System.Text.RegularExpressions.Regex.IsMatch(graph.projectId, "^[a-z][a-z0-9_]{0,63}$") ||
                !System.Text.RegularExpressions.Regex.IsMatch(graph.revision, "^[0-9]+-[a-f0-9]{16}$"))
                throw new ArgumentException("Invalid graph identity");
            foreach (NodeData n in graph.nodes) {
                if (n == null || String.IsNullOrEmpty(n.id) || nodes.ContainsKey(n.id) || n.snapshotJson == null || n.stateJson == null || n.firedJson == null ||
                    n.display == null || n.display.sceneTitle == null || n.display.speaker == null || n.display.text == null ||
                    (n.hasInteraction && n.interactionView==null) || n.edges == null || Array.IndexOf(new [] {"page","choice","continue","end"}, n.display.type) < 0)
                    throw new ArgumentException("Invalid narrative node");
                if ((n.display.type == "end") != (n.edges.Length == 0))
                    throw new ArgumentException("Invalid ending edge count");
                nodes.Add(n.id, n);
            }
            if (String.IsNullOrEmpty(graph.entry) || !nodes.ContainsKey(graph.entry)) throw new ArgumentException("Invalid graph entry");
            foreach (NodeData n in graph.nodes) {
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (EdgeData e in n.edges) {
                    if (e == null || e.action == null || e.label == null || String.IsNullOrEmpty(e.target) ||
                        !nodes.ContainsKey(e.target) || !seen.Add(e.action)) throw new ArgumentException("Invalid graph edge");
                    if (n.display.type == "choice" ? e.action.Length == 0 : (e.action.Length != 0 || n.edges.Length != 1))
                        throw new ArgumentException("Invalid graph action");
                }
            }
            foreach (TableData t in graph.tables ?? new TableData[0]) {
                if (t == null || String.IsNullOrEmpty(t.id) || String.IsNullOrEmpty(t.name) || tables.ContainsKey(t.id) || t.columns == null || t.columns.Length > 64 || t.rows == null || t.rows.Length > 10000)
                    throw new ArgumentException("Invalid table");
                var columns = new Dictionary<string, ColumnData>(StringComparer.Ordinal);
                foreach (ColumnData c in t.columns) {
                    if (c == null || String.IsNullOrEmpty(c.id) || String.IsNullOrEmpty(c.name) || columns.ContainsKey(c.id) ||
                        Array.IndexOf(new [] {"string","int","bool","asset","character","row"}, c.type) < 0)
                        throw new ArgumentException("Invalid table column");
                    columns.Add(c.id,c);
                }
                var rows = new HashSet<string>(StringComparer.Ordinal);
                foreach (RowData row in t.rows) {
                    if (row == null || String.IsNullOrEmpty(row.id) || !rows.Add(row.id) || row.cells == null)
                        throw new ArgumentException("Invalid table row");
                    var used = new HashSet<string>(StringComparer.Ordinal);
                    foreach (CellData cell in row.cells) {
                        ColumnData spec;
                        if (cell == null || cell.column == null || !columns.TryGetValue(cell.column,out spec) || cell.type != spec.type || !used.Add(cell.column) ||
                            (cell.isNull && spec.required) || (!cell.isNull && cell.type=="int" && (cell.intValue < -9007199254740991L || cell.intValue > 9007199254740991L)))
                            throw new ArgumentException("Invalid table cell");
                    }
                    foreach (ColumnData spec in columns.Values) if (spec.required && !used.Contains(spec.id)) throw new ArgumentException("Required cell missing");
                }
                tables.Add(t.id,t);
            }
            Restart();
        }
        // Return DTO copy, not mutable internal node references.
        public NodeData Current() { return JsonUtility.FromJson<NodeData>(JsonUtility.ToJson(nodes[route[route.Count-1]])); }
        public string RpgStateJson() { return nodes[route[route.Count-1]].rpgJson; }
        public InteractionData CurrentInteraction() {
            NodeData current=nodes[route[route.Count-1]];
            if(!current.hasInteraction)return null;
            InteractionData v=current.interactionView;
            return v==null?null:JsonUtility.FromJson<InteractionData>(JsonUtility.ToJson(v));
        }
        public string InteractionSummary() {
            InteractionData v=CurrentInteraction(); if(v==null) return "";
            var lines=new List<string>();
            foreach(TraceData t in v.traceOrder??new TraceData[0]) if(t!=null) lines.Add("留痕："+t.name);
            foreach(ScoreData score in v.toneScores??new ScoreData[0]) if(score!=null) lines.Add("語氣："+score.id+" = "+score.value);
            foreach(EvidenceData e in v.evidence??new EvidenceData[0]) if(e!=null) {
                lines.Add("證據："+e.title+(e.collected?"（已取得）":"（已揭露）")); lines.Add(e.text);
            }
            foreach(RecordData r in v.records??new RecordData[0]) if(r!=null) {
                lines.Add("紀錄："+r.title+(r.read?"（已讀）":"（未讀）"));
                if(r.read && r.text!=null) lines.Add(r.text);
            }
            foreach(NoteData n in v.notes??new NoteData[0]) if(n!=null) lines.Add("已解鎖手記："+n.title+": "+n.text);
            foreach(NoteData n in v.journal??new NoteData[0]) if(n!=null) lines.Add("個人手記："+n.title+": "+n.text);
            foreach(QueryData q in v.queries??new QueryData[0]) if(q!=null && q.tokens!=null) lines.Add("已搜尋："+String.Join(", ",q.tokens));
            return lines.Count==0?"尚未取得互動紀錄":String.Join("\\n",lines);
        }
        public TableInfo[] TableSummaries() {
            var result=new List<TableInfo>();
            foreach(TableData t in graph.tables??new TableData[0]){
                var copy=new TableInfo{id=t.id,name=t.name,rowCount=t.rows.Length,columns=t.columns};
                result.Add(JsonUtility.FromJson<TableInfo>(JsonUtility.ToJson(copy)));
            }
            return result.ToArray();
        }
        public TableData GetTable(string id) {
            TableData table; return id!=null&&tables.TryGetValue(id,out table)?JsonUtility.FromJson<TableData>(JsonUtility.ToJson(table)):null;
        }
        public RowData GetRow(string tableId,string rowId) {
            TableData table; if(tableId==null||rowId==null||!tables.TryGetValue(tableId,out table))return null;
            foreach(RowData row in table.rows)if(row.id==rowId)return JsonUtility.FromJson<RowData>(JsonUtility.ToJson(row));
            return null;
        }
        public void Restart() { route = new List<string> { graph.entry }; Error = ""; }
        public bool Advance(string action = "") {
            if (route.Count >= MaxHistory) { Error = "History limit"; return false; }
            foreach (EdgeData e in nodes[route[route.Count-1]].edges) {
                if (e.action == action) { route.Add(e.target); Error = ""; return true; }
            }
            Error = "Unavailable action"; return false;
        }
        public bool Back() {
            if (route.Count <= 1) { Error = "Already at entry"; return false; }
            route.RemoveAt(route.Count-1); Error = ""; return true;
        }
        public string SaveText() {
            return JsonUtility.ToJson(new SaveData {schema=1, format="uge-unity-save", projectId=graph.projectId, revision=graph.revision, route=route.ToArray()});
        }
        public bool LoadText(string raw) {
            if (String.IsNullOrEmpty(raw) || Encoding.UTF8.GetByteCount(raw) > MaxSaveBytes) { Error="Invalid or oversized save"; return false; }
            SaveData input;
            try { input=JsonUtility.FromJson<SaveData>(raw); } catch (Exception) { Error="Invalid save JSON"; return false; }
            if (input == null || input.schema != 1 || input.format != "uge-unity-save" || input.projectId != graph.projectId || input.revision != graph.revision ||
                input.route == null || input.route.Length < 1 || input.route.Length > MaxHistory || input.route[0] != graph.entry) {
                Error="Incompatible save"; return false;
            }
            // Validate the whole candidate path, commit only on success.
            var validated = new List<string>(input.route.Length);
            foreach (string target in input.route) {
                if (target == null || !nodes.ContainsKey(target)) { Error="Unknown saved node"; return false; }
                if (validated.Count > 0) {
                    bool permitted = false;
                    foreach (EdgeData e in nodes[validated[validated.Count-1]].edges)
                        if (e.target == target) { permitted = true; break; }
                    if (!permitted) { Error="Invalid saved route"; return false; }
                }
                validated.Add(target);
            }
            route = validated; Error = ""; return true;
        }
    }
}
`;
const PLAYER=`using System;
using System.IO;
using System.Text;
using UnityEngine;

namespace UGE {
    // Bootstrap even if the imported empty scene has no serialized behaviours.
    public sealed class UGEPlayer : MonoBehaviour {
        private NarrativeRuntime runtime;
        private Vector2 scroll;
        private string status = "";
        private string savePath;
        private bool showInteraction, showTables;
        private TableInfo[] tableInfo;
        private int tableIndex;
        private string rowId = "", tableResult = "";
        private GUIStyle labelStyle, titleStyle, buttonStyle;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Boot() {
            if (FindObjectOfType<UGEPlayer>() != null) return;
            new GameObject("UGE Narrative Player").AddComponent<UGEPlayer>();
            if (Camera.main == null) {
                var camera = new GameObject("UGE Camera").AddComponent<Camera>();
                camera.tag = "MainCamera";
                camera.clearFlags = CameraClearFlags.SolidColor;
                camera.backgroundColor = new Color(0.10f, 0.12f, 0.15f);
                camera.cullingMask = 0;
            }
        }
        private void Awake() {
            try {
                TextAsset data = Resources.Load<TextAsset>("UGEStory");
                if (data == null) throw new InvalidOperationException("UGEStory.json missing");
                runtime = new NarrativeRuntime(data.text);
                tableInfo=runtime.TableSummaries();
                savePath = Path.Combine(Application.persistentDataPath, "uge_" + runtime.ProjectId + "_" + runtime.Revision + ".json");
            } catch (Exception e) { status = e.Message; Debug.LogError(status); }
        }
        private void OnGUI() {
            if (labelStyle == null) {
                labelStyle = new GUIStyle(GUI.skin.label) { fontSize=17, wordWrap=true, richText=false };
                titleStyle = new GUIStyle(labelStyle) { fontSize=24, fontStyle=FontStyle.Bold };
                buttonStyle = new GUIStyle(GUI.skin.button) { fontSize=16, wordWrap=true, richText=false };
            }
            float margin = Mathf.Min(20f, Screen.width/30f);
            GUILayout.BeginArea(new Rect(margin, margin, Mathf.Max(1,Screen.width-2*margin), Mathf.Max(1,Screen.height-2*margin)));
            scroll = GUILayout.BeginScrollView(scroll);
            if (runtime == null) {
                GUILayout.Label(status, labelStyle);
            } else {
                NodeData n = runtime.Current();
                GUILayout.Label(runtime.Title, titleStyle);
                GUILayout.Label(n.display.sceneTitle, labelStyle);
                if (!String.IsNullOrEmpty(n.display.speaker)) GUILayout.Label(n.display.speaker, labelStyle);
                switch (n.display.type) {
                    case "choice": GUILayout.Label("請選擇", labelStyle); break;
                    case "end": GUILayout.Label("故事結束", labelStyle); break;
                    default: GUILayout.Label(n.display.text, labelStyle); break;
                }
                foreach (EdgeData e in n.edges) {
                    if (GUILayout.Button(e.label, buttonStyle, GUILayout.MinHeight(42))) {
                        runtime.Advance(e.action); status=runtime.Error; scroll=Vector2.zero;
                    }
                }
                GUI.enabled = runtime.HistoryCount > 1;
                if (GUILayout.Button("回退", buttonStyle)) { runtime.Back(); status=runtime.Error; scroll=Vector2.zero; }
                GUI.enabled = true;
                if (GUILayout.Button("重來", buttonStyle)) { runtime.Restart(); status=""; scroll=Vector2.zero; }
                if (GUILayout.Button("儲存", buttonStyle)) SaveGame();
                if (GUILayout.Button("載入", buttonStyle)) LoadGame();
                GUILayout.Label("狀態：" + n.stateJson, labelStyle);
                GUILayout.Label("已觸發：" + n.firedJson, labelStyle);
                if(!String.IsNullOrEmpty(n.rpgJson)) GUILayout.Label("RPG：" + n.rpgJson,labelStyle);
                if(n.hasInteraction){
                    if(GUILayout.Button("敘事互動紀錄（唯讀）",buttonStyle))showInteraction=!showInteraction;
                    if(showInteraction)GUILayout.Label(runtime.InteractionSummary(),labelStyle);
                }
                if(tableInfo!=null&&tableInfo.Length>0){
                    if(GUILayout.Button("資料圖鑑（唯讀）",buttonStyle))showTables=!showTables;
                    if(showTables)DrawTables();
                }
                GUILayout.Label(status, labelStyle);
            }
            GUILayout.EndScrollView();
            GUILayout.EndArea();
        }
        private void DrawTables() {
            GUILayout.BeginHorizontal();
            if(GUILayout.Button("上一表",buttonStyle)){tableIndex=(tableIndex+tableInfo.Length-1)%tableInfo.Length;tableResult="";}
            if(GUILayout.Button("下一表",buttonStyle)){tableIndex=(tableIndex+1)%tableInfo.Length;tableResult="";}
            GUILayout.EndHorizontal();
            TableInfo current=tableInfo[tableIndex];
            GUILayout.Label(current.name+" ("+current.id+")，資料列："+current.rowCount,labelStyle);
            foreach(ColumnData c in current.columns)GUILayout.Label(c.name+" ("+c.id+") ["+c.type+"]",labelStyle);
            rowId=GUILayout.TextField(rowId,64);
            if(GUILayout.Button("依 ID 查詢資料列",buttonStyle)){
                RowData row=runtime.GetRow(current.id,rowId);
                if(row==null)tableResult="找不到資料列";
                else {
                    var lines=new System.Collections.Generic.List<string>();
                    foreach(CellData cell in row.cells) lines.Add(cell.column+"："+cell.ValueText());
                    tableResult=String.Join("\\n",lines);
                }
            }
            GUILayout.Label(tableResult,labelStyle);
        }
        private void SaveGame() {
            string temp=savePath+".tmp";
            try {
                Directory.CreateDirectory(Application.persistentDataPath);
                File.WriteAllText(temp, runtime.SaveText(), new UTF8Encoding(false));
                // Never delete an existing save before a successful replacement.
                if (File.Exists(savePath)) File.Replace(temp, savePath, null);
                else File.Move(temp, savePath);
                status="已儲存";
            } catch(Exception e) { status="存檔失敗："+e.Message; }
            finally { try { if (File.Exists(temp)) File.Delete(temp); } catch(Exception) {} }
        }
        private void LoadGame() {
            try {
                if(!File.Exists(savePath)) { status="沒有存檔"; return; }
                if(new FileInfo(savePath).Length > NarrativeRuntime.MaxSaveBytes) { status="存檔過大"; return; }
                status=runtime.LoadText(File.ReadAllText(savePath,Encoding.UTF8))?"已載入":runtime.Error;
            } catch(Exception e) { status="存檔讀取失敗："+e.Message; }
        }
    }
}
`;
const EDITOR=`// Optional import repair for a brand-new generated project; never automatic.
using System;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace UGE {
    public static class UGEEditorTools {
        private const string MainPath = "Assets/Scenes/Main.unity";
        [MenuItem("UGE/Open Narrative Scene")]
        public static void OpenNarrative() {
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            if(AssetDatabase.LoadAssetAtPath<SceneAsset>(MainPath)==null) {
                if(System.IO.File.Exists(MainPath)) {
                    EditorUtility.DisplayDialog("UGE","Existing scene file could not be imported. Keep a backup before repair.","OK");
                    return;
                }
                if(!AssetDatabase.IsValidFolder("Assets/Scenes")) AssetDatabase.CreateFolder("Assets","Scenes");
                Scene s=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                EditorSceneManager.SaveScene(s,MainPath);
            } else EditorSceneManager.OpenScene(MainPath);
            if(!EditorBuildSettings.scenes.Any(s=>s.path==MainPath)) {
                var list=EditorBuildSettings.scenes.ToList();
                list.Add(new EditorBuildSettingsScene(MainPath,true));
                EditorBuildSettings.scenes=list.ToArray();
            }
        }
        // Batch-mode editor verification. This is a future native acceptance
        // entrypoint; don't call it in an existing production project.
        public static void Verify() {
            try {
                TextAsset raw=Resources.Load<TextAsset>("UGEStory");
                if(raw==null) throw new Exception("Story asset missing");
                var runtime=new NarrativeRuntime(raw.text);
                var before=runtime.Current();
                if(runtime.Advance("__not_an_action__")) throw new Exception("Accepted invalid action");
                if(runtime.Current().snapshotJson!=before.snapshotJson) throw new Exception("Invalid action changed state");
                if(before.edges.Length>0) {
                    if(!runtime.Advance(before.edges[0].action)) throw new Exception("Declared edge rejected");
                    string save=runtime.SaveText(); var after=runtime.Current();
                    if(!runtime.Back()||runtime.Current().snapshotJson!=before.snapshotJson) throw new Exception("Rollback differs");
                    if(!runtime.LoadText(save)||runtime.Current().snapshotJson!=after.snapshotJson) throw new Exception("Save replay differs");
                    if(runtime.LoadText(save.Replace(runtime.Revision,"badrevision"))) throw new Exception("Accepted incompatible save");
                }
                Debug.Log("UGE_UNITY_RUNTIME_OK");
                EditorApplication.Exit(0);
            } catch(Exception e) { Debug.LogException(e); EditorApplication.Exit(1); }
        }
    }
}
`;
const GUID='a3d97bc7de4f4fd189740c4d7bb95dc0';
const SCENE=`%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!1 &100000
GameObject:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  serializedVersion: 6
  m_Component:
  - component: {fileID: 400000}
  m_Layer: 0
  m_Name: UGE Narrative Scene
  m_TagString: Untagged
  m_Icon: {fileID: 0}
  m_NavMeshLayer: 0
  m_StaticEditorFlags: 0
  m_IsActive: 1
--- !u!4 &400000
Transform:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_GameObject: {fileID: 100000}
  serializedVersion: 2
  m_LocalRotation: {x: 0, y: 0, z: 0, w: 1}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_ConstrainProportionsScale: 0
  m_Children: []
  m_Father: {fileID: 0}
  m_LocalEulerAnglesHint: {x: 0, y: 0, z: 0}
`;
const BUILD=`%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!1045 &1
EditorBuildSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 2
  m_Scenes:
  - enabled: 1
    path: Assets/Scenes/Main.unity
    guid: ${GUID}
  m_configObjects: {}
`;
function compile(p){
 const graph=buildGraph(p);
 return {
 'ProjectSettings/ProjectVersion.txt':'m_EditorVersion: 2022.3.0f1\n',
 'ProjectSettings/EditorBuildSettings.asset':BUILD,
 'Packages/manifest.json':JSON.stringify({dependencies:{'com.unity.modules.imgui':'1.0.0','com.unity.modules.jsonserialize':'1.0.0'}},null,2)+'\n',
 'Assets/Scenes/Main.unity':SCENE,
 'Assets/Scenes/Main.unity.meta':'fileFormatVersion: 2\nguid: '+GUID+'\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n',
 'Assets/Resources/UGEStory.json':JSON.stringify(graph),
 'Assets/Scripts/NarrativeRuntime.cs':RUNTIME,
 'Assets/Scripts/UGEPlayer.cs':PLAYER,
 'Assets/Editor/UGEEditorTools.cs':EDITOR,
 'README.txt':'Universal Game Editor Unity 2022.3 LTS-targeted narrative project. Open this root via Unity Hub, open Assets/Scenes/Main.unity, Play. Optional UGE/Open Narrative Scene menu. Native C#/Unity compilation and engine verification pending until an installed licensed Unity Editor is available. No external third-party packages, user story is immutable JSON; authored RPG/interaction event states and readonly typed tables supported, no media/visual cues.\n'
 };
}
return {compile,buildGraph,preflight,MAX_NODES,MAX_BYTES,MAX_HISTORY};
});
