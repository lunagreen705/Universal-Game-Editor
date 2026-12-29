"""Compile and execute emitted C# narrative runtime on real .NET 8.

Only JsonUtility is substituted, using System.Text.Json field serialization.
This is NOT licensed Unity compilation, an engine simulation, or UI validation.
No SDK installation/download or package restore dependency beyond installed .NET.
"""
from pathlib import Path
import shutil
import subprocess
import tempfile
import os

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = r"""
const fs=require('node:fs'),path=require('node:path'),U=require('./src/unity-adapter.js'),G=require('./src/godot-adapter.js'),C=require('./src/core.js'),T=require('./tests/unity-adapter.test.cjs');
const dir=process.argv[1];
const fixtures={legacy:T.fixture(),features:T.featureFixture()};
const cycle=C.fresh();cycle.scenes[0].next=cycle.scenes[0].id;
fixtures.cycle=cycle;
for(const [name,p] of Object.entries(fixtures)){
 const files=U.compile(p);
 const runtime=files['Assets/Scripts/NarrativeRuntime.cs'];
 if(name==='legacy')fs.writeFileSync(path.join(dir,'NarrativeRuntime.cs'),runtime);
 else if(runtime!==fs.readFileSync(path.join(dir,'NarrativeRuntime.cs'),'utf8'))throw Error('Runtime source drift');
 fs.writeFileSync(path.join(dir,name+'.json'),files['Assets/Resources/UGEStory.json']);
 // Independent reference: core-executed original graph, not Unity DTO copy.
 const base=G.buildGraph(p), queue=[[base.entry,[]]], visited=new Set(), cases=[];
 for(let i=0;i<queue.length;i++){
   const [id,actions]=queue[i]; if(visited.has(id))continue;visited.add(id);
   const n=base.nodes[id];
   const edges=n.edges.map(e=>{
      const expected=C.next(p,n.position,e.action||undefined);
      if(JSON.stringify(expected)!==JSON.stringify(base.nodes[e.target].position))throw Error('Reference graph mismatch');
      queue.push([e.target,[...actions,e.action]]);
      return {...e,snapshot:JSON.stringify(expected)};
   });
   cases.push({id,actions,snapshot:JSON.stringify(n.position),display:n.display,edges});
 }
 fs.writeFileSync(path.join(dir,name+'-oracle.json'),JSON.stringify(cases));
}
"""
PROJECT = """<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup>
<OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>
<ImplicitUsings>disable</ImplicitUsings><Nullable>disable</Nullable>
<LangVersion>8.0</LangVersion>
</PropertyGroup>
</Project>"""
# The generated runtime uses fields only. This shim is deliberately small:
# it does NOT emulate Unity serialization edge cases or any Unity engine API.
SHIM = r"""
using System.Text.Json;
namespace UnityEngine {
    public static class JsonUtility {
        private static readonly JsonSerializerOptions Options =
            new JsonSerializerOptions { IncludeFields = true };
        public static T FromJson<T>(string json) {
            return JsonSerializer.Deserialize<T>(json, Options);
        }
        public static string ToJson(object obj) {
            return JsonSerializer.Serialize(obj, obj.GetType(), Options);
        }
    }
}
"""

def run():
    dotnet = shutil.which("dotnet")
    if not dotnet:
        raise RuntimeError("No .NET SDK installed; generated C# compile/execute NOT completed")
    sdks = subprocess.check_output([dotnet, "--list-sdks"], text=True)
    if not any(line.startswith("8.") for line in sdks.splitlines()):
        raise RuntimeError(".NET 8 SDK required; generated C# compile/execute NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-dotnet-native-") as temp:
        p = Path(temp)
        subprocess.run(["node", "-e", GENERATOR, str(p)], cwd=ROOT,
                       check=True, capture_output=True, timeout=30)
        (p / "Harness.csproj").write_text(PROJECT, encoding="utf-8")
        (p / "TestOnlyJsonUtility.cs").write_text(SHIM, encoding="utf-8")
        shutil.copyfile(ROOT / "tests/unity_dotnet_harness.cs", p / "Program.cs")
        # Empty source list forbids NuGet dependency downloads. Standard framework
        # reference packs must be supplied by the runner's installed .NET 8 SDK.
        (p / "NuGet.Config").write_text("<configuration><packageSources><clear /></packageSources></configuration>", encoding="utf-8")
        env = dict(os.environ, DOTNET_CLI_TELEMETRY_OPTOUT="1", DOTNET_NOLOGO="1")
        subprocess.run([dotnet, "restore", "--configfile", "NuGet.Config"],
                       cwd=p, env=env, check=True, timeout=120)
        subprocess.run([dotnet, "build", "--no-restore", "--configuration", "Release"],
                       cwd=p, env=env, check=True, timeout=120)
        proc = subprocess.run([dotnet, str(p / "bin/Release/net8.0/Harness.dll")],
                              cwd=p, env=env, check=True, text=True,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120)
        print(proc.stdout, end="")
        if "UGE_DOTNET_RUNTIME_OK" not in proc.stdout:
            raise RuntimeError("C# runtime verification marker absent")

if __name__ == "__main__":
    run()
