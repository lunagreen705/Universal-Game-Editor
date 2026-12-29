const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),A=require('../src/godot-timed-audio.js'),R=require('../src/godot-reader.js');
function fixture(){
 const p=C.fresh(),start=p.scenes[0],left=C.scene('Left'),right=C.scene('Right');
 p.scenes.push(left,right);start.title='Reader start';start.pages[0].text='Literal [unknown] {tag} <b>alpha</b> — 閱讀';
 left.pages[0].text='Visible left';right.pages[0].text='UNVISITED_RIGHT '+ 'x'.repeat(26000);
 start.choices=[{id:'left',label:'Left',target:left.id,when:[],effects:[]},{id:'right',label:'Right',target:right.id,when:[],effects:[]}];
 left.next=start.id;right.next=start.id;
 return p;
}
test('native reader wrapper preserves exact parent files and graph except entry scene and revision',()=>{
 const p=fixture(),before=JSON.stringify(p),base=A.compile(p),files=R.compile(p),g=JSON.parse(files['story.json']),old=JSON.parse(base['story.json']);
 assert.equal(JSON.stringify(p),before);assert.deepEqual(R.preflight(p).errors,[]);assert.deepEqual(R.neededMedia(p),[]);
 assert.equal(g.revision,'reader1-'+old.revision);g.revision=old.revision;assert.deepEqual(g,old);
 for(const [name,content] of Object.entries(base))if(!['story.json','main.tscn','README.txt'].includes(name))assert.deepEqual(files[name],content,name);
 assert(files['main.tscn'].includes('res://reader_main.gd'));assert(files['reader_main.gd'].includes('extends "res://timed_audio_main.gd"'));
 assert(files['reader_main.gd'].includes('MAX_BACKLOG_PAGES = 100'));assert(files['reader_main.gd'].includes('MAX_BACKLOG_CHARS = 24000'));
 assert(files['reader_main.gd'].includes('node["edges"][0]["action"] != ""'));
 assert(!files['reader_main.gd'].includes('UNVISITED_RIGHT'));
 assert.deepEqual(R.compile(p),files);
});
test('invalid authored inputs are not accepted by the reader wrapper',()=>{
 const p=fixture();p.scenes[0].pages[0].cues=[{id:'bad',type:'audio.play',at:0,channel:'bgm',asset:'missing',loop:true,volume:1}];assert.throws(()=>R.compile(p),/核准|素材/);
});
if(process.argv.includes('--fixture')){
 const dest=path.resolve(process.argv[process.argv.indexOf('--fixture')+1]),files=R.compile(fixture());
 for(const [name,value] of Object.entries(files)){const f=path.join(dest,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
}
