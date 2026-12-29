// Test-only executable. Compiles the exact generated C# runtime with the
// portable test-only JsonUtility implementation, not Unity Engine binaries.
using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using UGE;

public sealed class ExpectedEdge {
    public string action, label, target, snapshot;
}
public sealed class ExpectedNode {
    public string id, snapshot;
    public string[] actions;
    public DisplayData display;
    public ExpectedEdge[] edges;
}
public static class Program {
    static void Check(bool ok,string msg) {
        if(!ok) throw new Exception(msg);
    }
    static void CheckState(NarrativeRuntime runtime,ExpectedNode expected) {
        NodeData n=runtime.Current();
        Check(n.id==expected.id && n.snapshotJson==expected.snapshot,"Snapshot mismatch "+expected.id);
        Check(n.display.type==expected.display.type && n.display.text==expected.display.text &&
              n.display.speaker==expected.display.speaker && n.display.sceneTitle==expected.display.sceneTitle,"Display mismatch");
        Check(n.edges.Length==expected.edges.Length,"Edge count");
        for(int i=0;i<n.edges.Length;i++){
            var e=n.edges[i];var x=expected.edges[i];
            Check(e.action==x.action && e.label==x.label && e.target==x.target,"Edge mismatch");
        }
    }
    static void Traverse(string fixture) {
        string graph=File.ReadAllText(fixture+".json");
        var options=new JsonSerializerOptions {IncludeFields=true};
        ExpectedNode[] all=JsonSerializer.Deserialize<ExpectedNode[]>(File.ReadAllText(fixture+"-oracle.json"),options);
        var runtime=new NarrativeRuntime(graph);
        foreach(ExpectedNode expected in all){
            runtime.Restart();
            foreach(string action in expected.actions)Check(runtime.Advance(action),"Cannot replay "+action);
            CheckState(runtime,expected);
            string save=runtime.SaveText();
            int history=runtime.HistoryCount;
            var copy=runtime.Current();copy.display.text="MODIFIED";copy.snapshotJson="BAD";
            CheckState(runtime,expected);
            Check(!runtime.Advance("never-an-available-action"),"Invalid action accepted");
            CheckState(runtime,expected);
            foreach(ExpectedEdge edge in expected.edges){
                Check(runtime.Advance(edge.action),"Valid edge refused");
                Check(runtime.Current().id==edge.target && runtime.Current().snapshotJson==edge.snapshot,"Transition mismatch");
                Check(runtime.Back(),"Back refused");
                CheckState(runtime,expected);
                Check(runtime.HistoryCount==history,"History mismatch");
            }
            if(history>1)Check(runtime.Back(),"Rollback failed");
            else Check(!runtime.Back(),"Entry rollback accepted");
            Check(runtime.LoadText(save),"Save reload failed");CheckState(runtime,expected);
            Check(runtime.HistoryCount==history,"Saved history mismatch");
            var savedRuntime=new NarrativeRuntime(graph);
            Check(savedRuntime.LoadText(save),"New runtime reload failed");CheckState(savedRuntime,expected);
            foreach(string bad in new[]{"{bad",save.Replace(runtime.Revision,"badrev"),new string(' ',NarrativeRuntime.MaxSaveBytes+1)}){
                Check(!runtime.LoadText(bad),"Bad save accepted");CheckState(runtime,expected);
                Check(runtime.HistoryCount==history,"Bad save modified history");
            }
            var routeData=UnityEngine.JsonUtility.FromJson<SaveData>(save);
            routeData.route=routeData.route.Concat(new[]{"__unknown"}).ToArray();
            Check(!runtime.LoadText(UnityEngine.JsonUtility.ToJson(routeData)),"Unknown node accepted");CheckState(runtime,expected);
            // Existing but non-adjacent node must not be allowed, if one exists.
            var forbidden=all.FirstOrDefault(x=>!expected.edges.Any(e=>e.target==x.id));
            if(forbidden!=null){
                routeData.route[routeData.route.Length-1]=forbidden.id;
                Check(!runtime.LoadText(UnityEngine.JsonUtility.ToJson(routeData)),"Skipped node accepted");CheckState(runtime,expected);
            }
        }
        Console.WriteLine(fixture+": "+all.Length+" Core-reference positions and "+all.Sum(n=>n.edges.Length)+" outgoing edges");
    }
    static void RejectGraphs(){
        string raw=File.ReadAllText("legacy.json");
        var graph=UnityEngine.JsonUtility.FromJson<GraphData>(raw);
        var runtime=new NarrativeRuntime(raw);
        string save=runtime.SaveText();
        var other=new NarrativeRuntime(File.ReadAllText("features.json"));
        Check(!other.LoadText(save),"Cross-project save was accepted");
        Action<GraphData>[] changes={
            g=>g.schema=99,
            g=>g.entry="not-a-node",
            g=>g.nodes[0].id=g.nodes[1].id,
            g=>g.nodes[0].edges[0].target="not-a-node",
            g=>g.nodes[0].edges[0].action="wrong-action",
        };
        foreach(var mutate in changes){
            graph=UnityEngine.JsonUtility.FromJson<GraphData>(raw);
            mutate(graph);
            bool rejected=false;
            try{new NarrativeRuntime(UnityEngine.JsonUtility.ToJson(graph));}
            catch(ArgumentException){rejected=true;}
            Check(rejected,"Malformed graph was accepted");
        }
    }
    static void Features(){
        var r=new NarrativeRuntime(File.ReadAllText("features.json"));
        Check(r.CurrentInteraction()!=null && !r.InteractionSummary().Contains("FOUND_TITLE"),"Initial projection");
        var row=r.GetRow("facts","first");
        var c=row.cells.Single(x=>x.column=="number");
        Check(c.intValue==9007199254740991L && c.ValueText()=="9007199254740991","Positive exact long");
        Check(row.cells.Single(x=>x.column=="flag").ValueText()=="true","Boolean");
        Check(row.cells.Single(x=>x.column=="line").stringValue=="漢字","Unicode");
        Check(row.cells.Single(x=>x.column=="asset").isNull,"Null");
        var second=r.GetRow("facts","second");
        Check(second.cells.Single(x=>x.column=="number").intValue==-9007199254740991L,"Negative exact long");
        Check(!second.cells.Any(x=>x.column=="asset") && second.cells.Single(x=>x.column=="owner").isNull,"Absent vs null");
        c.intValue=4;Check(r.GetRow("facts","first").cells.Single(x=>x.column=="number").intValue==9007199254740991L,"Defensive copy");
        Check(r.Advance("")&&r.Advance("inspect"),"Inspect failed");
        Check(r.Current().display.text=="ORDER_AB_TEXT","AB variant");
        using(var state=JsonDocument.Parse(r.RpgStateJson()))
            Check(state.RootElement.GetProperty("actors").GetProperty("hero").GetProperty("coins").GetInt32()==45,"RPG coins");
        var view=r.InteractionSummary();
        Check(view.Contains("FOUND_TITLE")&&!view.Contains("FOUND_BODY")&&view.Contains("EVIDENCE_BODY")&&!view.Contains("HIDDEN_BODY"),"Read gate");
        var copy=r.CurrentInteraction();copy.records[0].read=true;copy.records[0].text="LEAK";
        Check(!r.InteractionSummary().Contains("LEAK"),"View mutated");
        Check(r.Advance("")&&r.Advance("read"),"Read branch");
        Check(r.InteractionSummary().Contains("FOUND_BODY")&&r.InteractionSummary().Contains("NOTE_BODY")&&r.InteractionSummary().Contains("JOURNAL_BODY"),"Read/unlock projection");
        var saved=r.SaveText();var final=r.Current().snapshotJson;
        Check(r.Back()&&!r.InteractionSummary().Contains("FOUND_BODY"),"Rollback gate");
        Check(r.LoadText(saved)&&r.Current().snapshotJson==final,"Feature exact replay");
        r.Restart();Check(r.Advance("")&&r.Advance("leave"),"Leave branch");
        Check(r.Current().display.text=="ORDER_BA_TEXT"&&!r.InteractionSummary().Contains("FOUND_TITLE"),"BA gate");
    }
    static void Cap(){
        var r=new NarrativeRuntime(File.ReadAllText("cycle.json"));
        for(int i=1;i<NarrativeRuntime.MaxHistory;i++)Check(r.Advance(""),"History prematurely capped");
        Check(!r.Advance("")&&r.HistoryCount==NarrativeRuntime.MaxHistory,"History cap not enforced");
        string save=r.SaveText();
        r.Restart();
        Check(r.LoadText(save)&&r.HistoryCount==NarrativeRuntime.MaxHistory,"Max history save replay");
        var s=UnityEngine.JsonUtility.FromJson<SaveData>(save);
        s.route=s.route.Concat(new[]{s.route[0]}).ToArray();
        Check(!r.LoadText(UnityEngine.JsonUtility.ToJson(s))&&r.HistoryCount==NarrativeRuntime.MaxHistory,"Oversized history accepted");
    }
    public static int Main(){
        Traverse("legacy");Traverse("features");Traverse("cycle");Features();Cap();RejectGraphs();
        Console.WriteLine("UGE_DOTNET_RUNTIME_OK");return 0;
    }
}
