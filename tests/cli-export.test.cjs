'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const C=require('../src/core.js'),Cli=require('../tools/export.cjs');
const root=path.resolve(__dirname,'..'),cli=path.join(root,'tools','export.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uge-cli-test-'));
const source=path.join(dir,'source'),media=path.join(dir,'media'),out=path.join(dir,'out');
for(const d of [source,media,out])fs.mkdirSync(d);
const input=path.join(source,'story.json');
const base=C.fresh();base.title='中文離線試玩';
function save(p,filename=input){fs.writeFileSync(filename,JSON.stringify(p),'utf8');}
function execute(engine,project,output,extra=[]){
  return spawnSync(process.execPath,[cli,'--engine',engine,'--project',project,'--output',output,...extra],{encoding:'utf8',timeout:30000});
}
function success(engine,project,output,extra=[]){
  const run=execute(engine,project,output,extra);
  assert.ifError(run.error);assert.equal(run.status,0,run.stderr);
  const report=JSON.parse(run.stdout);
  assert.equal(report.ok,true);assert.equal(report.engine,engine);assert.equal(report.engineExecuted,false);
  assert.equal(fs.statSync(output).size,report.bytes);assert.equal(fs.realpathSync(output),report.output);
  return report;
}
function failure(engine,project,output,extra=[],message){
  const run=execute(engine,project,output,extra);assert.ifError(run.error);assert.notEqual(run.status,0,run.stdout);
  if(message)assert.match(run.stderr,message);
  return run;
}
function zipEntries(filename){
  const data=fs.readFileSync(filename),entries=new Map();let at=0;
  while(data.readUInt32LE(at)===0x04034b50){
    const size=data.readUInt32LE(at+18),length=data.readUInt16LE(at+26),extra=data.readUInt16LE(at+28),name=data.subarray(at+30,at+30+length).toString('utf8');
    const begin=at+30+length+extra;entries.set(name,data.subarray(begin,begin+size));at=begin+size;
  }
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
  return entries;
}
function symlink(target,link,type){
  try{fs.symlinkSync(target,link,type);return true;}
  catch(e){if(process.platform==='win32'&&['EPERM','EACCES','ENOSYS'].includes(e.code)){console.log('SKIP Windows symlink case: '+e.code);return false;}throw e;}
}
try{
  save(base);
  const fixtureBefore=fs.readFileSync(input);
  const html=path.join(out,'play.html');success('web',input,html);
  const generated=fs.readFileSync(html,'utf8');
  assert(generated.startsWith('<!doctype html>'));assert(generated.includes('中文離線試玩'));
  const packages={
    renpy:'game/generated.rpy','renpy-graph':'game/uge_graph_runtime.rpy','renpy-graph-av':'game/uge_graph_runtime.rpy','renpy-graph-av-audio':'game/uge_graph_runtime.rpy',godot:'project.godot','godot-av':'av_main.gd','godot-timed':'timed_main.gd','godot-timed-audio':'timed_audio_main.gd','godot-reader':'reader_main.gd',
    unity:'ProjectSettings/ProjectVersion.txt',unreal:'UniversalNarrative.uproject'
  };
  for(const [engine,expected] of Object.entries(packages)){
    const dest=path.join(out,engine+'.zip');
    success(engine,input,dest);assert(zipEntries(dest).has(expected),engine);
  }
  // Exclusive output: refuse existing files without changing their contents.
  const original=fs.readFileSync(html);failure('web',input,html,[],/不得覆寫|已存在/);assert.deepEqual(fs.readFileSync(html),original);
  const sourceOut=path.join(source,'forbidden.html');failure('web',input,sourceOut,[],/拒絕輸出/);assert(!fs.existsSync(sourceOut));
  const repoOut=path.join(root,'cli-forbidden-'+path.basename(dir)+'.html');failure('web',input,repoOut,[],/拒絕輸出/);assert(!fs.existsSync(repoOut));
  const mediaOut=path.join(media,'forbidden.html');failure('web',input,mediaOut,['--media-root',media],/拒絕輸出/);assert(!fs.existsSync(mediaOut));
  const noParent=path.join(dir,'missing','out.html');failure('web',input,noParent);assert(!fs.existsSync(path.dirname(noParent)));
  const wrongExt=path.join(out,'wrong.zip');failure('web',input,wrongExt,[],/副檔名/);assert(!fs.existsSync(wrongExt));
  const reserved=path.join(out,'CON.html');failure('web',input,reserved,[],/名稱無效/);assert(!fs.readdirSync(out).includes('CON.html'));
  const invalid=path.join(source,'invalid.json');fs.writeFileSync(invalid,'{"broken":');const invalidOut=path.join(out,'invalid.html');
  failure('web',invalid,invalidOut,[],/UTF-8 JSON/);assert(!fs.existsSync(invalidOut));
  const large=path.join(source,'too-large.json');fs.closeSync(fs.openSync(large,'w'));fs.truncateSync(large,Cli.MAX_PROJECT+1);
  failure('web',large,invalidOut,[],/超過/);assert(!fs.existsSync(invalidOut));
  // Media-based export: only explicitly selected referenced approved byte data.
  const p=C.clone(base),a={id:'asset_pic',name:'PNG',kind:'image',status:'approved',path:'art/pic.png',notes:''};
  p.assets.push(a);p.scenes[0].pages[0].cues.push({id:'cue_pic',at:0,type:'sprite.set',slot:'actor',asset:a.id,layer:1,x:.5,y:1,scale:1,opacity:1,role:'body'});
  const mediaProject=path.join(source,'media.json');save(p,mediaProject);
  fs.mkdirSync(path.join(media,'art'));
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
  const pic=path.join(media,'art','pic.png');fs.writeFileSync(pic,png);
  const missing=path.join(out,'missing-media.html');failure('web',mediaProject,missing,[],/--media-root/);assert(!fs.existsSync(missing));
  const fakeGodot=path.join(out,'cannot-godot.zip');failure('godot',mediaProject,fakeGodot,['--media-root',media],/不接受/);assert(!fs.existsSync(fakeGodot));
  const pictureHtml=path.join(out,'picture.html');
  assert.equal(success('web',mediaProject,pictureHtml,['--media-root',media]).mediaCount,1);
  assert(fs.readFileSync(pictureHtml,'utf8').includes(png.toString('base64')));
  const pictureZip=path.join(out,'picture-renpy.zip');
  success('renpy',mediaProject,pictureZip,['--media-root',media]);
  assert.deepEqual(zipEntries(pictureZip).get('game/uge_media/asset_pic.png'),png);
  // Godot AV explicitly uses its own static capability subset. Verify copied
  // PNG and valid silent PCM WAV bytes and AV graph; no native engine launch.
  const av=C.clone(p),audio={id:'asset_audio',name:'PCM',kind:'audio',path:'audio/loop.wav',status:'approved',notes:''};
  av.assets.push(audio);av.scenes[0].pages[0].cues.push({id:'cue_audio',at:0,type:'audio.play',channel:'bgm',asset:audio.id,loop:true,volume:.3});
  const avProject=path.join(source,'godot-av.json');save(av,avProject);
  fs.mkdirSync(path.join(media,'audio'));const wavFile=path.join(media,'audio','loop.wav');
  const wav=Buffer.alloc(44+16000*2);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);fs.writeFileSync(wavFile,wav);
  const avZip=path.join(out,'godot-av-media.zip');
  const avReport=success('godot-av',avProject,avZip,['--media-root',media]);assert.equal(avReport.mediaCount,2);assert(avReport.warnings.some(w=>w.includes('WAV')));
  const avEntries=zipEntries(avZip);assert(avEntries.has('av_main.gd'));assert.deepEqual(avEntries.get('uge_media/asset_pic.png'),png);assert.deepEqual(avEntries.get('uge_media/asset_audio.wav'),wav);
  const graph=JSON.parse(avEntries.get('story.json').toString('utf8'));
  assert.equal(graph.media.asset_pic.path,'res://uge_media/asset_pic.png');assert.equal(graph.media.asset_audio.frames,16000);
  assert.equal(graph.nodes[graph.entry].stage.sprites[0].asset,'asset_pic');assert.equal(graph.nodes[graph.entry].stage.audio.bgm.asset,'asset_audio');
  const avBad=path.join(out,'godot-av-invalid.zip');failure('godot-av',avProject,avBad,[],/--media-root/);assert(!fs.existsSync(avBad));
  const oneShot=C.clone(av);oneShot.scenes[0].pages[0].cues.find(c=>c.id==='cue_audio').loop=false;save(oneShot,avProject);
  failure('godot-av',avProject,avBad,['--media-root',media],/循環|單次/);assert(!fs.existsSync(avBad));
  const delayed=C.clone(av);delayed.scenes[0].pages[0].cues[0].at=10;save(delayed,avProject);
  failure('godot-av',avProject,avBad,['--media-root',media],/延時/);assert(!fs.existsSync(avBad));
  const gif=C.clone(av);gif.assets[0].path='art/not-supplied.gif';save(gif,avProject);
  failure('godot-av',avProject,avBad,['--media-root',media],/PNG\/JPEG|靜態 WebP/);assert(!fs.existsSync(avBad));
  save(av,avProject);const badWav=Buffer.from(wav);badWav.writeUInt16LE(8,34);fs.writeFileSync(wavFile,badWav);
  failure('godot-av',avProject,avBad,['--media-root',media],/PCM WAV|結構無效/);assert(!fs.existsSync(avBad));fs.writeFileSync(wavFile,wav);

  // Wrong header, absent and oversized file all fail without output.
  const badMediaOut=path.join(out,'bad-media.html');fs.writeFileSync(pic,Buffer.from('not PNG, but long enough'));
  failure('web',mediaProject,badMediaOut,['--media-root',media],/檔頭/);assert(!fs.existsSync(badMediaOut));
  fs.truncateSync(pic,Cli.MAX_IMAGE+1);failure('web',mediaProject,badMediaOut,['--media-root',media],/超過/);assert(!fs.existsSync(badMediaOut));
  fs.unlinkSync(pic);failure('web',mediaProject,badMediaOut,['--media-root',media]);assert(!fs.existsSync(badMediaOut));
  // No traversal or network paths, even when the file would exist.
  const outside=path.join(dir,'outside');fs.mkdirSync(outside);const outsidePic=path.join(outside,'pic.png');fs.writeFileSync(outsidePic,png);
  const evil=C.clone(p);evil.assets[0].path='../outside/pic.png';save(evil,mediaProject);
  failure('web',mediaProject,badMediaOut,['--media-root',media],/路徑|核准/);assert(!fs.existsSync(badMediaOut));
  save(p,mediaProject);
  if(symlink(outsidePic,pic,'file')){
    failure('web',mediaProject,badMediaOut,['--media-root',media],/連結|逃離/);assert(!fs.existsSync(badMediaOut));fs.unlinkSync(pic);
  }
  const alias=path.join(media,'alias');
  if(symlink(outside,alias,process.platform==='win32'?'junction':'dir')){
    const q=C.clone(p);q.assets[0].path='alias/pic.png';save(q,mediaProject);
    failure('web',mediaProject,badMediaOut,['--media-root',media],/連結|junction|逃離/);assert(!fs.existsSync(badMediaOut));save(p,mediaProject);
  }
  const linkParent=path.join(out,'into-source');
  if(symlink(source,linkParent,process.platform==='win32'?'junction':'dir')){
    const redirected=path.join(linkParent,'redirected.html');failure('web',input,redirected,[],/拒絕輸出/);assert(!fs.existsSync(path.join(source,'redirected.html')));
  }
  const dangling=path.join(out,'dangling.html');
  if(symlink(path.join(out,'not-created.html'),dangling,'file')){
    failure('web',input,dangling,[],/已存在/);assert(fs.lstatSync(dangling).isSymbolicLink());assert(!fs.existsSync(path.join(out,'not-created.html')));
  }
  assert.deepEqual(fs.readFileSync(input),fixtureBefore);
  // Doctor optional subprocess check on environments where Python is available.
  // A fake engine marker proves the diagnostic only inspects it; never launches it.
  const doctor=path.join(root,'tools','doctor.py');
  const python=process.platform==='win32'?'python':'python3';
  const fake=path.join(dir,process.platform==='win32'?'fake-engine.cmd':'fake-engine');
  const marker=path.join(dir,'engine-was-launched.txt');
  fs.writeFileSync(fake,process.platform==='win32'?'@echo off\r\necho launched > "'+marker+'"\r\n':'#!/bin/sh\nprintf launched > "'+marker+'"\n',{mode:0o700});
  const probe=spawnSync(python,['--version'],{encoding:'utf8',timeout:4000});
  if(probe.error?.code==='ENOENT'||probe.status!==0){console.log('SKIP doctor subprocess: Python not on PATH or not executable');}
  else{
    const report=spawnSync(python,[doctor,'--godot',fake],{encoding:'utf8',timeout:10000});
    assert.ifError(report.error);assert.equal(report.status,0,report.stderr);
    const data=JSON.parse(report.stdout);assert.equal(data.tools.godot.status,'executable_found');assert.equal(data.tools.godot.launched,false);assert.equal(data.engineExecutablesLaunched,false);assert.equal(data.engineBuildVerified,false);assert(!fs.existsSync(marker));
    const badDoctor=spawnSync(python,[doctor,'--unity',path.join(dir,'missing-unity')],{encoding:'utf8',timeout:10000});
    assert.notEqual(badDoctor.status,0);assert.equal(JSON.parse(badDoctor.stdout).tools.unity.status,'invalid_explicit_path');
  }
  console.log('OK offline CLI: six real outputs incl. Godot static AV, ZIP entries and approved media bytes, bounded input, refusal before writes, protected paths, symlink escapes, exclusive create and doctor presence only.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
