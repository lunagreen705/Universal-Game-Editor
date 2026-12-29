#!/usr/bin/env node
'use strict';
// Offline CLI. All source inputs are explicit; only a new external output
// file is written. No package manager, engine, shell command, or network.
const fs = require('node:fs');
const path = require('node:path');
const C = require('../src/core.js');
const D = require('../src/direction.js');
const Zip = require('../src/package.js');
const Web = require('../src/web-adapter.js');
const Renpy = require('../src/renpy.js');
const RenpyGraph = require('../src/renpy-graph.js');
const RenpyGraphAV = require('../src/renpy-graph-av.js');
const RenpyGraphAVAudio = require('../src/renpy-graph-av-audio.js');
const Godot = require('../src/godot-adapter.js');
const GodotAV = require('../src/godot-av.js');
const GodotTimed = require('../src/godot-timed.js');
const GodotTimedAudio = require('../src/godot-timed-audio.js');
const GodotReader = require('../src/godot-reader.js');
const Unity = require('../src/unity-adapter.js');
const Unreal = require('../src/unreal-adapter.js');

const MAX_PROJECT = 20 * 1024 * 1024;
const MAX_MEDIA = 32 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_AUDIO = 16 * 1024 * 1024;
const MAX_OUTPUT = 100 * 1024 * 1024;
const REPO = path.resolve(__dirname, '..');
const MIME = Object.freeze({
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp',
  gif:'image/gif', avif:'image/avif', wav:'audio/wav', ogg:'audio/ogg',
  mp3:'audio/mpeg', m4a:'audio/mp4', flac:'audio/flac'
});
const ADAPTERS = Object.freeze({
  web: {adapter:Web,extension:'.html',required:Web.requiredMedia,build:(p,o)=>Web.compile(p,o)},
  renpy: {adapter:Renpy,extension:'.zip',required:Renpy.neededMedia,build:(p,o)=>Zip.zip(Renpy.buildProject(p,o))},
  'renpy-graph': {adapter:RenpyGraph,extension:'.zip',build:p=>Zip.zip(RenpyGraph.compile(p))},
  'renpy-graph-av': {adapter:RenpyGraphAV,extension:'.zip',required:RenpyGraphAV.neededMedia,build:(p,o)=>Zip.zip(RenpyGraphAV.compile(p,o))},
  'renpy-graph-av-audio': {adapter:RenpyGraphAVAudio,extension:'.zip',required:RenpyGraphAVAudio.neededMedia,build:(p,o)=>Zip.zip(RenpyGraphAVAudio.compile(p,o))},
  godot: {adapter:Godot,extension:'.zip',build:p=>Zip.zip(Godot.compile(p))},
  'godot-av': {adapter:GodotAV,extension:'.zip',required:GodotAV.neededMedia,build:(p,o)=>Zip.zip(GodotAV.compile(p,o))},
  'godot-timed': {adapter:GodotTimed,extension:'.zip',required:GodotTimed.neededMedia,build:(p,o)=>Zip.zip(GodotTimed.compile(p,o))},
  'godot-timed-audio': {adapter:GodotTimedAudio,extension:'.zip',required:GodotTimedAudio.neededMedia,build:(p,o)=>Zip.zip(GodotTimedAudio.compile(p,o))},
  'godot-reader': {adapter:GodotReader,extension:'.zip',required:GodotReader.neededMedia,build:(p,o)=>Zip.zip(GodotReader.compile(p,o))},
  unity: {adapter:Unity,extension:'.zip',build:p=>Zip.zip(Unity.compile(p))},
  unreal: {adapter:Unreal,extension:'.zip',build:p=>Zip.zip(Unreal.compile(p))}
});

function usage() {
  return [
    'UGE 離線匯出工具',
    'node tools/export.cjs --engine web|renpy|renpy-graph|renpy-graph-av|renpy-graph-av-audio|godot|godot-av|godot-timed|godot-timed-audio|godot-reader|unity|unreal --project INPUT.json --output NEW.html|NEW.zip [--media-root DIRECTORY]',
    '輸出目錄必須已存在，且不得位於來源 JSON 的目錄、素材根目錄或編輯器倉庫內。',
    '只建立不存在的明確輸出檔，Web/RenPy/Godot AV 只讀取作者指定根目錄內被引用的核准素材。'
  ].join('\n');
}
function parse(args) {
  if (args.length===1 && ['--help','-h'].includes(args[0])) return {help:true};
  const out = {};
  for (let i=0;i<args.length;i+=2) {
    const flag=args[i], value=args[i+1];
    if (!['--engine','--project','--output','--media-root'].includes(flag) || Object.hasOwn(out,flag) || typeof value!=='string' || !value || value.startsWith('--')) throw Error('參數錯誤或重複：'+flag+'\n'+usage());
    out[flag]=value;
  }
  for(const required of ['--engine','--project','--output'])if(!Object.hasOwn(out,required))throw Error('缺少必要參數 '+required+'\n'+usage());
  if(!Object.hasOwn(ADAPTERS,out['--engine']))throw Error('不支援輸出引擎：'+out['--engine']);
  return {engine:out['--engine'],project:out['--project'],output:out['--output'],mediaRoot:out['--media-root']};
}
const real = p=>fs.realpathSync(p);
function within(base,candidate) {
  const rel=path.relative(base,candidate);
  return rel==='' || (!path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep));
}
function withinProtected(base,candidate){
  // Extra conservative comparison only for denying writes. Never use
  // case-folded paths to permit reads on case-sensitive filesystems.
  return within(base,candidate)||within(base.normalize('NFC').toLowerCase(),candidate.normalize('NFC').toLowerCase());
}
function inspectDir(p,label) {
  const given=path.resolve(p),physical=real(given);
  if(!fs.statSync(physical).isDirectory())throw Error(label+'必須是既有目錄：'+given);
  return {given,physical};
}
function absent(p) {
  try { fs.lstatSync(p); return false; }
  catch(e) { if(e.code==='ENOENT')return true; throw e; }
}
function sameFile(a,b) {
  // Compare the identity and size after opening to detect a swapped or resized
  // filesystem object. Windows also reports volume/file index via stat.
  return a.dev===b.dev && a.ino===b.ino && a.size===b.size && a.mtimeMs===b.mtimeMs && a.ctimeMs===b.ctimeMs;
}
function regularPath(p,label,base) {
  const info=fs.lstatSync(p);
  if(info.isSymbolicLink() || !info.isFile())throw Error(label+'必須是非連結的一般檔案：'+p);
  const actual=real(p);
  if(base && !within(base,actual))throw Error(label+'逃離指定素材根目錄：'+p);
  return {info,actual};
}
function readBounded(p,limit,label,base=undefined) {
  const before=regularPath(p,label,base);
  if(before.info.size<1 || before.info.size>limit)throw Error(label+'空白或超過 '+limit+' bytes 上限：'+p);
  // O_NOFOLLOW if available; lstat/fstat/realpath checks are retained on all OSes.
  const fd=fs.openSync(before.actual,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try {
    const opened=fs.fstatSync(fd);
    if(!opened.isFile() || !sameFile(before.info,opened))throw Error(label+'在讀取前已變更：'+p);
    const second=regularPath(p,label,base);
    if(second.actual!==before.actual || !sameFile(second.info,opened))throw Error(label+'路徑在讀取前已變更：'+p);
    const result=Buffer.alloc(opened.size);
    let offset=0;while(offset<result.length){const count=fs.readSync(fd,result,offset,result.length-offset,null);if(!count)throw Error(label+'在讀取中縮短：'+p);offset+=count;}
    if(fs.readSync(fd,Buffer.alloc(1),0,1,null)!==0 || !sameFile(opened,fs.fstatSync(fd)))throw Error(label+'在讀取中變更：'+p);
    const after=regularPath(p,label,base);
    if(after.actual!==before.actual||!sameFile(after.info,opened))throw Error(label+'路徑在讀取中已變更：'+p);
    return result;
  } finally { fs.closeSync(fd); }
}
function readProject(given) {
  const filename=path.resolve(given),source=regularPath(filename,'來源 JSON');
  if(path.extname(filename).toLowerCase()!=='.json')throw Error('來源專案必須是 .json 檔案');
  const buffer=readBounded(filename,MAX_PROJECT,'來源 JSON');
  if(regularPath(filename,'來源 JSON').actual!==source.actual)throw Error('來源 JSON 路徑在讀取中變更');
  let project;
  try { project=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer)); }
  catch { throw Error('來源檔案不是有效 UTF-8 JSON'); }
  const validated=C.validate(project);
  if(validated.errors?.length)throw Error('來源專案驗證失敗：\n'+validated.errors.join('\n'));
  return {project,filename,physical:source.actual};
}
function protectedRoots(source,media) {
  const roots=[REPO,real(REPO),path.dirname(source.filename),path.dirname(source.physical)];
  if(media)roots.push(media.given,media.physical);
  return [...new Set(roots)];
}
function outputPath(value,extension,source,media) {
  const given=path.resolve(value),parent=inspectDir(path.dirname(given),'輸出上層');
  if(path.extname(given).toLowerCase()!==extension)throw Error('輸出副檔名必須為 '+extension);
  if(!Zip.safe(path.basename(given))||path.basename(given)===extension)throw Error('輸出名稱無效');
  const final=path.join(parent.physical,path.basename(given));
  const roots=protectedRoots(source,media);
  if(roots.some(root=>withinProtected(root,given)||withinProtected(root,final)))throw Error('拒絕輸出到來源目錄、素材根目錄或編輯器倉庫：'+given);
  if(!absent(given)||!absent(final))throw Error('輸出已存在（不得覆寫）：'+given);
  return {given,final,parent:parent.physical,roots};
}
function mediaPath(root,a) {
  if(!D.safeMediaPath(a.path,a.kind))throw Error('素材路徑格式不安全：'+a.id);
  const segments=a.path.split('/');
  let p=root.physical;
  // Disallow aliases even inside the media root. No symlink/junction file or
  // ancestor should transparently redirect a referenced asset to other data.
  for(let i=0;i<segments.length;i++){
    p=path.join(p,segments[i]);
    if(!within(root.physical,p))throw Error('素材路徑逃離根目錄：'+a.id);
    const info=fs.lstatSync(p);
    if(info.isSymbolicLink())throw Error('素材路徑不得包含符號連結／junction：'+a.id);
    if(i<segments.length-1?!info.isDirectory():!info.isFile())throw Error('素材路徑類型錯誤：'+a.id);
    if(!within(root.physical,real(p)))throw Error('素材實體路徑逃離根目錄：'+a.id);
  }
  return p;
}
function collectMedia(project,root,required) {
  if(!required.length)return [];
  if(!root)throw Error('此輸出需要素材實檔，請明確提供 --media-root；不會沿用來源目錄或對外載入。');
  const items=new Map(project.assets.map(a=>[a.id,a])),result=[];
  let total=0;
  for(const id of required){
    const a=items.get(id);
    if(!a||a.status!=='approved'||!['image','audio'].includes(a.kind))throw Error('僅讀取被引用的核准影音素材：'+id);
    const ext=path.extname(a.path).slice(1).toLowerCase();
    if(!Object.hasOwn(MIME,ext))throw Error('素材格式不支援：'+id);
    const remaining=MAX_MEDIA-total,perFile=a.kind==='image'?MAX_IMAGE:MAX_AUDIO;
    if(remaining<1)throw Error('素材總量超過 32 MiB');
    const p=mediaPath(root,a),bytes=readBounded(p,Math.min(remaining,perFile),'素材 '+id,root.physical);
    if(mediaPath(root,a)!==p)throw Error('素材路徑在讀取中變更：'+id);
    if(!D.signatureMatches(a.path,bytes.subarray(0,64)))throw Error('素材檔頭與副檔名不合：'+id);
    total+=bytes.length;result.push({id,mime:MIME[ext],bytes});
  }
  return result;
}
function writeExclusive(target,bytes) {
  if(!(typeof bytes==='string'||bytes instanceof Uint8Array))throw Error('輸出格式無效');
  const data=typeof bytes==='string'?Buffer.from(bytes,'utf8'):bytes;
  if(data.length<1||data.length>MAX_OUTPUT)throw Error('輸出空白或超過 100 MiB');
  // Recompute physical parent immediately before writing, then use a canonical
  // path whose parent is outside every protected tree. Exclusive mode rejects
  // an existing final path (including dangling symlink) atomically.
  const now=real(path.dirname(target.given));
  if(now!==target.parent||target.roots.some(r=>withinProtected(r,target.final))||!absent(target.given))throw Error('輸出路徑在建置中變更或已存在');
  const fd=fs.openSync(target.final,'wx',0o600);
  let identity,ok=false;
  try { identity=fs.fstatSync(fd);fs.writeFileSync(fd,data);ok=true; }
  finally {
    fs.closeSync(fd);
    if(!ok&&identity){
      try{const stat=fs.lstatSync(target.final);if(!stat.isSymbolicLink()&&stat.dev===identity.dev&&stat.ino===identity.ino)fs.unlinkSync(target.final);}
      catch{/* Never remove a different or uncertain path. */}
    }
  }
  return data.length;
}
function run(opts) {
  const entry=ADAPTERS[opts.engine],source=readProject(opts.project),p=source.project;
  if(opts.mediaRoot&&!entry.required)throw Error('此引擎轉接器不接受 --media-root，未讀取任何素材。');
  const root=opts.mediaRoot?inspectDir(opts.mediaRoot,'素材根目錄'):null;
  const target=outputPath(opts.output,entry.extension,source,root);
  // Before touching media, refuse known unsupported project features. Missing
  // media is the sole preliminary error deferred to the explicit file read.
  const preliminary=entry.required?entry.adapter.preflight(p,{media:[]}):entry.adapter.preflight(p);
  const blocking=(preliminary.errors||[]).filter(e=>!entry.required || (!e.startsWith('缺少核准素材實檔：')&&!e.startsWith('缺少 Ren’Py 核准素材實檔：')));
  if(blocking.length)throw Error(blocking.join('\n'));
  const media=entry.required?collectMedia(p,root,entry.required(p)):[];
  const options=entry.required?{media}:undefined;
  const check=entry.required?entry.adapter.preflight(p,options):preliminary;
  if(check.errors?.length)throw Error(check.errors.join('\n'));
  const warnings=[...new Set(check.warnings||[])];
  const built=entry.build(p,options),bytes=writeExclusive(target,built);
  return {ok:true,projectId:p.id,engine:opts.engine,output:target.final,bytes,mediaCount:media.length,warnings,engineExecuted:false};
}
if(require.main===module){
  try {
    const opts=parse(process.argv.slice(2));
    if(opts.help)console.log(usage());else console.log(JSON.stringify(run(opts),null,2));
  }catch(error){console.error('UGE 匯出失敗：'+(error?.message||String(error)));process.exitCode=1;}
}
module.exports={run,parse,within,MAX_PROJECT,MAX_MEDIA,MAX_IMAGE,MAX_AUDIO};
