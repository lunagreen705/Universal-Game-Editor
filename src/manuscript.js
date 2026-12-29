/* Read-only local manuscript inspection. No inferred story logic or package execution. */
(function(root,f){const node=typeof module==='object'&&module.exports;const api=f(node?require('node:zlib'):null,node?require('./core.js'):root.UGE);if(node)module.exports=api;else root.UGEManuscript=api;})(globalThis,function(zlib,C){
'use strict';
const MAX_FILE=20*1024*1024,MAX_XML=8*1024*1024,MAX_ENTRY=16*1024*1024,MAX_TOTAL=64*1024*1024,MAX_TEXT=5*1024*1024,MAX_ENTRIES=4096,MAX_PAGES=20000;
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',WS='http://purl.oclc.org/ooxml/wordprocessingml/main';
const utf8=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const normalize=s=>s.replace(/^\uFEFF/,'').replace(/\r\n|\r/g,'\n');
const xmlChar=n=>n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff;
function fail(msg){throw Error(msg);}
function reportFor({format='txt',sourceName=''}={}){return {ok:false,format,sourceName:String(sourceName),sceneCount:0,pageCount:0,characterCount:0,warnings:[],errors:[],notes:[]};}
function hash(s){let h=2166136261,j=0x9e3779b9;for(let i=0;i<s.length;i++){h=Math.imul(h^s.charCodeAt(i),16777619);j=Math.imul(j+s.charCodeAt(i),0x85ebca6b)^(j>>>13);}return (h>>>0).toString(16).padStart(8,'0')+(j>>>0).toString(16).padStart(8,'0');}
function parseManuscript(raw,options,report){
 if(typeof raw!=='string'||raw.length>MAX_TEXT||encoder.encode(raw).length>MAX_TEXT)fail('純文字手稿超過 5 MiB 或不是文字');
 const src=normalize(raw);if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(src))fail('手稿有非純文字控制字元，請另存 UTF-8 TXT');
 if(!src.trim())fail('手稿沒有可匯入的正文');
 let title=options.title||String(options.sourceName||'匯入手稿').replace(/\.[^.]+$/,'')||'匯入手稿';
 const lines=src.split('\n');if(lines.length>200000)fail('手稿行數超過安全上限');const characters=[],byId=new Map(),byName=new Map(),sceneIds=new Set(),autoSceneReserved=new Set(),autoPageReserved=new Set();
 const scenes=[],usedScenes=new Set(),usedPages=new Set(),warn=new Set(report.warnings),warnLine=(i,t)=>{if(warn.size<2001)warn.add('第 '+(i+1)+' 行：'+t);else warn.add('其他提示超過報告上限；所有未辨識正文仍保留');};
 let entry=null,titleSeen=false;
 // Explicit declarations are collected globally first; undeclared IDs will not be guessed.
 for(const [i,line] of lines.entries()){
  let m=line.match(/^@character\s+(\S+)\s+(.+?)\s*$/);
  if(m){
   if(!id(m[1])||byId.has(m[1])||!m[2].trim())fail('第 '+(i+1)+' 行：角色 ID 重複或無效');
   const c={id:m[1],name:m[2]};characters.push(c);if(characters.length>1000)fail('角色數超過上限');byId.set(c.id,c);if(!byName.has(c.name))byName.set(c.name,[]);byName.get(c.name).push(c);
  }
  m=line.match(/^@scene\s+(\S+)\s+(.+?)\s*$/);
  if(m){if(!id(m[1])||sceneIds.has(m[1]))fail('第 '+(i+1)+' 行：場次 ID 重複或無效');sceneIds.add(m[1]);autoSceneReserved.add(m[1]);}
  m=line.match(/^(CH\d{1,3}_SC\d{1,3})(?:\s*[｜|]\s*([^\n]*))?$/i);
  if(m){const key=m[1].toLowerCase();if(sceneIds.has(key))fail('第 '+(i+1)+' 行：場次 ID 重複');sceneIds.add(key);autoSceneReserved.add(key);}
  m=line.match(/^@page\s+(\S+)\s*$/);
  if(m){if(!id(m[1])||autoPageReserved.has(m[1]))fail('第 '+(i+1)+' 行：頁 ID 重複或無效');autoPageReserved.add(m[1]);}
 }
 if(characters.length>1000)fail('角色數超過上限');
 let sceneNo=0,pageNo=0,charNo=0,totalPages=0,current=null,buffer=[],bufferStart=0,pendingPage=null,notesTotal=0;
 const alloc=(prefix,used,reserved,next)=>{let key;do{key=prefix+'_'+String(next()).padStart(6,'0');}while(used.has(key)||reserved?.has(key));return key;};
 const autoScene=()=>alloc('scene',usedScenes,autoSceneReserved,()=>++sceneNo);
 const autoPage=()=>alloc('page',usedPages,autoPageReserved,()=>++pageNo);
 const autoChar=()=>alloc('char',byId,null,()=>++charNo);
 function startScene(key,name){if(scenes.length>=1000)fail('場次數超過 1000 上限');if(usedScenes.has(key))fail('重複場次 ID：'+key);usedScenes.add(key);current={id:key,title:name,pages:[],choices:[],next:null};scenes.push(current);return current;}
 function ensureScene(){return current||startScene(autoScene(),'未標記場次');}
 function note(kind,i,source,pg=null){
  notesTotal++;if(report.notes.length<2000)report.notes.push({kind,line:i+1,source,scene:current?.id||null,page:pg?.id||null});
 }
 function page(speaker,body,i){
  if(totalPages>=MAX_PAGES)fail('頁數超過 '+MAX_PAGES+' 上限');
  const s=ensureScene(),key=pendingPage?.id||autoPage();if(usedPages.has(key))fail('重複頁 ID：'+key);
  usedPages.add(key);pendingPage=null;
  const pg={id:key,speaker,text:body,effects:[],cues:[]};s.pages.push(pg);totalPages++;
  if(/(?:[［\[][^\]\]］\n]*(?:鏡頭|舞台|音效|主場|顯色|停頓|Event\s*CG|camera|stage|sfx)[^\]］\n]*[］\]]|^[（(]\s*(?:動作|鏡頭|音效|停頓)|^【\s*(?:玩家選項|視聽|舞台|鏡頭))/im.test(body)){
   note('stage',i,body,pg);warnLine(i,'舞台／選項備忘以原文保留，不自動轉換 cue 或分支');
  }
  return pg;
 }
 function append(line,i){if(!buffer.length)bufferStart=i;buffer.push(line);}
 function flush(){if(!buffer.length)return;const body=buffer.join('\n');if(body.trim())page(null,body,bufferStart);else warn.add('段落間的純空白分隔列保留於來源預覽，不另建台詞頁');buffer=[];}
 function boundary(i){flush();if(pendingPage)fail('第 '+(i+1)+' 行：@page '+pendingPage.id+' 尚無台詞或旁白');}
 function close(i){boundary(i);if(current&&!current.pages.length){warnLine(i,'空場以空白台詞頁保留');page(null,'',i);}}
 function namedSpeaker(name,i){const known=byName.get(name)||[];if(known.length===1)return known[0].id;if(known.length>1){warnLine(i,'角色名稱重複，原行作為旁白保留');return null;}
  if(characters.length>=1000)fail('角色數超過上限');const c={id:autoChar(),name};characters.push(c);byId.set(c.id,c);byName.set(name,[c]);return c.id;
 }
 for(const [i,line] of lines.entries()){
  let m=line.match(/^@title\s+(.+?)\s*$/);
  if(m){boundary(i);if(titleSeen)fail('第 '+(i+1)+' 行：重複 @title');titleSeen=true;if(!options.title)title=m[1];else if(options.title!==m[1])warnLine(i,'已採作者指定預覽名稱，原 @title 可對照原稿');continue;}
  m=line.match(/^@entry\s+(\S+)\s*$/);
  if(m){boundary(i);if(entry!==null||!id(m[1]))fail('第 '+(i+1)+' 行：重複或無效 @entry');entry=m[1];continue;}
  if(/^@character\s+\S+\s+.+?\s*$/.test(line)){boundary(i);continue;}
  m=line.match(/^@scene\s+(\S+)\s+(.+?)\s*$/);
  if(m){close(i);startScene(m[1],m[2]);continue;}
  m=line.match(/^#{1,6}\s+(?:場次|scene)\s*[:：]\s*(.+?)\s*$/i);
  if(m){close(i);startScene(autoScene(),m[1].replace(/\s+#+$/,''));continue;}
  m=line.match(/^(CH\d{1,3}_SC\d{1,3})(?:\s*[｜|]\s*([^\n]*))?$/i);
  if(m){close(i);startScene(m[1].toLowerCase(),m[2]?.trim()||m[1]);continue;}
  m=line.match(/^@next\s+(\S+)\s*$/);
  if(m){boundary(i);const s=ensureScene();if(s.next!==null||!id(m[1]))fail('第 '+(i+1)+' 行：重複或無效 @next');s.next=m[1];continue;}
  m=line.match(/^@page\s+(\S+)\s*$/);
  if(m){boundary(i);pendingPage={id:m[1],line:i+1};continue;}
  m=line.match(/^@speaker\s+([^\s:：]+)\s*[:：](.*)$/);
  if(m&&byId.has(m[1])){flush();page(m[1],m[2].replace(/^ /,''),i);continue;}
  if(m){warnLine(i,'未宣告的角色 ID，整行原文保留為旁白');note('unmapped',i,line);append(line,i);continue;}
  m=line.match(/^【角色\s*[:：]\s*([^】]+)】(.*)$/);
  if(m&&m[1].trim()&&m[2].trim()){
   const who=namedSpeaker(m[1].trim(),i);
   if(who!==null){flush();page(who,m[2],i);continue;}
  }
  if(/^@|^#{1,6}\s|^【|^[^\n:：]{1,30}[：:]|^[A-H][.．、)）]\s*/i.test(line)){
   warnLine(i,'未辨識的結構／角色標記，完整原文作為旁白');note('unmapped',i,line);
  }
  append(line,i);
 }
 close(lines.length);
 if(!scenes.length)fail('沒有可匯入的場次');
 if(!entry)entry=scenes[0].id;
 if(!usedScenes.has(entry))fail('指定入口場次不存在：'+entry);
 for(const s of scenes)if(s.next!==null&&!usedScenes.has(s.next))fail('下一場不存在：'+s.next);
 if(scenes.length>1&&scenes.some((s,i)=>i<scenes.length-1&&s.next===null))warn.add('多場次未指定 @next 的地方保持獨立；未推測接續或分支');
 if(scenes[0].title==='未標記場次')warn.add('未標記正文保留為場次，沒有推測章節或角色');
 if(notesTotal>report.notes.length)warn.add('報告只顯示前 2000 筆逐行備忘，全部原文仍在匯入稿中');
 report.warnings=[...warn].slice(0,2001);if(warn.size>2001)report.warnings.push('其他提示超過報告上限；所有未辨識正文仍保留');
 const p={format:'universal-game-project',schemaVersion:1,id:'project_'+hash(title+'\0'+String(options.sourceName||'')+'\0'+src),title,entry,characters,variables:[],assets:[],tables:[],events:[],scenes};
 if(C?.validate){const v=C.validate(p);if(v.errors.length)fail('中立專案驗證未通過：'+v.errors.join('；'));}
 report.sceneCount=scenes.length;report.pageCount=totalPages;report.characterCount=characters.length;report.ok=true;return p;
}
function inspectText(raw,options={}){
 const report=reportFor(options);let project=null,sourceText=typeof raw==='string'&&raw.length<=MAX_TEXT?normalize(raw):'';
 try{if(!['txt','md','docx'].includes(report.format))fail('僅支援 TXT、MD 或 DOCX');project=parseManuscript(raw,options,report);}catch(e){report.errors.push(e.message||String(e));report.ok=false;}
 return {project,sourceText,report};
}

// Strict ZIP reader: validates all local/central records, sizes, and CRCs without
// filesystem extraction. DOCX parts are never executed or fetched.
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
const bytesOf=input=>input instanceof Uint8Array?input:input instanceof ArrayBuffer?new Uint8Array(input):ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):fail('需要本機二進位檔案');
function safeEntryName(name){
 if(!name||name.length>512||/[\\:%?#\x00-\x1f\x7f]/.test(name)||name.startsWith('/'))return false;
 const parts=name.replace(/\/$/,'').split('/');return parts.every(x=>x&&x!=='.'&&x!=='..'&&!/[. ]$/.test(x));
}
function zipEntries(input){
 const bytes=bytesOf(input);if(bytes.length<22||bytes.length>MAX_FILE)fail('DOCX ZIP 檔案大小無效或超過 20 MiB');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
 let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0)fail('找不到有效 DOCX ZIP 結尾');
 const count=u16(e+10),size=u32(e+12),offset=u32(e+16);
 if(u16(e+4)||u16(e+6)||u16(e+8)!==count||count===0||count>MAX_ENTRIES||offset===0xffffffff||size===0xffffffff||offset+size!==e)fail('不支援分割、ZIP64 或損壞目錄');
 function extras(start,length,limit){let p=start;const end=start+length;if(end>limit)fail('ZIP 額外欄位超界');while(p<end){if(p+4>end)fail('ZIP 額外欄位損壞');const kind=u16(p),n=u16(p+2);p+=4+n;if(p>end)fail('ZIP 額外欄位損壞');if(kind===1)fail('不支援 ZIP64 額外欄位');}}
 const entries=[],names=new Set(),ranges=[];let pos=offset,total=0;
 for(let i=0;i<count;i++){
  if(pos+46>e||u32(pos)!==0x02014b50)fail('ZIP 中央目錄損壞');
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),unpacked=u32(pos+24),nl=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),local=u32(pos+42),next=pos+46+nl+extra+comment;
  if(next>e||u16(pos+34)!==0||!nl||packed===0xffffffff||unpacked===0xffffffff||local===0xffffffff||flags&~0x080e||![0,8].includes(method)||method===0&&packed!==unpacked)fail('ZIP 已加密、格式不支援或中央目錄損壞');
  const name=utf8.decode(bytes.subarray(pos+46,pos+46+nl)),canonical=name.normalize('NFC').toLowerCase();
  if(!safeEntryName(name)||names.has(canonical))fail('ZIP 檔名不安全、穿越或重複：'+name);names.add(canonical);
  if(/(?:^|\/)(?:vba[^/]*|activex)(?:\/|\.|$)|\.docm$/i.test(name))fail('含巨集或 ActiveX 的 DOCX 不予匯入');
  if(unpacked>MAX_ENTRY||/\.(?:xml|rels)$/i.test(name)&&unpacked>MAX_XML||(total+=unpacked)>MAX_TOTAL)fail('ZIP 宣告解壓大小超過安全上限');
  extras(pos+46+nl,extra,e);
  if(local+30>offset||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method)fail('ZIP 本機檔頭與中央目錄不一致');
  const ln=u16(local+26),le=u16(local+28),start=local+30+ln+le,dataEnd=start+packed;
  if(start>offset||dataEnd>offset||ln!==nl||utf8.decode(bytes.subarray(local+30,local+30+ln))!==name)fail('ZIP 本機檔名或資料超界');
  extras(local+30+ln,le,offset);
  const c=u32(local+14),p=u32(local+18),n=u32(local+22);let end=dataEnd;
  if(flags&8){
   if(c!==0&&c!==crc||p!==0&&p!==packed||n!==0&&n!==unpacked)fail('ZIP 描述符前的本機大小不一致');
   const matches=o=>o+12<=offset&&u32(o)===crc&&u32(o+4)===packed&&u32(o+8)===unpacked;
   if(dataEnd+16<=offset&&u32(dataEnd)===0x08074b50&&matches(dataEnd+4))end+=16;
   else if(matches(dataEnd))end+=12;
   else fail('ZIP 資料描述符驗證失敗');
  }else if(c!==crc||p!==packed||n!==unpacked)fail('ZIP 本機 CRC 或大小與中央目錄不一致');
  entries.push({name,method,crc,packed,unpacked,start});ranges.push([local,end]);pos=next;
 }
 if(pos!==e)fail('ZIP 中央目錄長度不一致');
 ranges.sort((a,b)=>a[0]-b[0]);let cursor=0;for(const [start,end] of ranges){if(start!==cursor||end<start)fail('ZIP 本機記錄重疊或有未宣告資料');cursor=end;}if(cursor!==offset)fail('ZIP 本機資料與中央目錄不一致');
 if(!entries.some(x=>x.name==='word/document.xml'))fail('找不到 DOCX 正文 word/document.xml');
 return {bytes,entries};
}
async function inflateEntry(bytes,e){
 const input=bytes.subarray(e.start,e.start+e.packed);let out;
 if(e.method===0)out=input;
 else if(zlib){
  try{const decoded=zlib.inflateRawSync(input,{maxOutputLength:Math.max(1,e.unpacked),info:true});if(decoded.engine.bytesWritten!==input.byteLength)fail('ZIP 壓縮資料有未宣告尾端');out=decoded.buffer;}catch{fail('ZIP 解壓失敗、含額外資料或超過宣告大小：'+e.name);}
 }else{
  if(typeof DecompressionStream!=='function')fail('此瀏覽器不支援本機 DOCX 解壓；請使用新版瀏覽器或另存 TXT');
  const reader=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let n=0;
  try{for(;;){const r=await reader.read();if(r.done)break;n+=r.value.byteLength;if(n>e.unpacked||n>MAX_ENTRY){await reader.cancel();fail('ZIP 解壓資料超過宣告大小：'+e.name);}chunks.push(r.value);}}
  finally{reader.releaseLock();}
  out=new Uint8Array(n);let i=0;for(const chunk of chunks){out.set(chunk,i);i+=chunk.byteLength;}
 }
 if(out.byteLength!==e.unpacked||crc32(out)!==e.crc)fail('ZIP CRC 或大小驗證失敗：'+e.name);return out;
}

// Deliberately small, strict, non-resolving XML parser for UTF-8 OOXML parts.
// It has no DOM/network/entity resolver dependencies in either Node or browser.
function decodeEntities(s){
 if(!s.includes('&'))return s;
 let out='',at=0;
 for(let i=s.indexOf('&');i!==-1;i=s.indexOf('&',at)){
  out+=s.slice(at,i);const end=s.indexOf(';',i+1);if(end===-1||end-i>15)fail('XML 實體格式損壞或外部實體不支援');
  const key=s.slice(i+1,end),known={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  if(Object.hasOwn(known,key))out+=known[key];
  else if(/^#\d+$/.test(key)||/^#x[0-9a-f]+$/i.test(key)){const n=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));if(!xmlChar(n))fail('XML 字元實體無效');out+=String.fromCodePoint(n);}
  else fail('XML 未知／外部實體不支援');
  at=end+1;
 }return out+s.slice(at);
}
function parseXml(raw,name){
 if(typeof raw!=='string'||raw.length>MAX_XML||/<!(?:DOCTYPE|ENTITY)\b/i.test(raw))fail('不支援 DTD 或 ENTITY：'+name);
 const s=normalize(raw);for(const ch of s)if(!xmlChar(ch.codePointAt(0)))fail('XML 含無效字元：'+name);
 let i=0,root=null,nodeCount=0;const stack=[],spaces=()=>{while(i<s.length&&/[\t\n\r ]/.test(s[i]))i++;};
 const readName=()=>{const m=s.slice(i,i+256).match(/^[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/);if(!m)fail('XML 標籤／屬性名稱無效：'+name);i+=m[0].length;return m[0];};
 const addText=t=>{if(!t)return;if(stack.length)stack.at(-1).node.children.push(t);else if(t.trim())fail('XML 根以外有文字：'+name);};
 while(i<s.length){
  if(s[i]!=='<'){const end=s.indexOf('<',i),to=end===-1?s.length:end;const rawText=s.slice(i,to);if(rawText.includes(']]>'))fail('XML 文字區段無效：'+name);addText(decodeEntities(rawText));i=to;continue;}
  if(s.startsWith('<!--',i)){const end=s.indexOf('-->',i+4);if(end===-1||s.slice(i+4,end).includes('--'))fail('XML 註解無效：'+name);i=end+3;continue;}
  if(s.startsWith('<![CDATA[',i)){const end=s.indexOf(']]>',i+9);if(end===-1||!stack.length)fail('XML CDATA 損壞：'+name);addText(s.slice(i+9,end));i=end+3;continue;}
  if(s.startsWith('<?',i)){const end=s.indexOf('?>',i+2);if(end===-1||i!==0||!/^<\?xml\s/i.test(s.slice(i,end))||!/\bversion\s*=\s*['"]1\.[01]['"]/.test(s.slice(i,end)))fail('不支援 XML 處理指令：'+name);const enc=s.slice(i,end).match(/\bencoding\s*=\s*['"]([^'"]+)['"]/i);if(enc&&!/^utf-8$/i.test(enc[1]))fail('Word XML 目前只支援 UTF-8 編碼');i=end+2;continue;}
  if(s.startsWith('<!',i))fail('不支援 XML 宣告／外部實體：'+name);
  if(s.startsWith('</',i)){
   i+=2;const q=readName();spaces();if(s[i]!=='>'||!stack.length||stack.at(-1).q!==q)fail('XML 結束標籤不匹配：'+name);i++;stack.pop();continue;
  }
  i++;const q=readName(),attrs=Object.create(null);let self=false,attrCount=0;
  for(;;){
   const sep=i;spaces();if(s.startsWith('/>',i)){self=true;i+=2;break;}if(s[i]==='>'){i++;break;}if(i===sep||i>=s.length)fail('XML 屬性格式無效：'+name);
   if(++attrCount>256)fail('XML 屬性數超過安全上限：'+name);const key=readName();if(Object.hasOwn(attrs,key))fail('XML 屬性重複：'+name);spaces();if(s[i++]!=='=')fail('XML 屬性缺少值：'+name);spaces();
   const quote=s[i++];if(quote!=='"'&&quote!=="'")fail('XML 屬性須有引號：'+name);const end=s.indexOf(quote,i);if(end===-1||s.slice(i,end).includes('<'))fail('XML 屬性無效：'+name);
   attrs[key]=decodeEntities(s.slice(i,end));i=end+1;
  }
  if(++nodeCount>250000||stack.length>=128)fail('XML 節點或深度超過安全上限：'+name);
  const ns=Object.assign(Object.create(null),stack.length?stack.at(-1).ns:{xml:'http://www.w3.org/XML/1998/namespace'});
  for(const [key,value] of Object.entries(attrs)){if(key==='xmlns')ns['']=value;else if(key.startsWith('xmlns:'))ns[key.slice(6)]=value;}
  if(Object.keys(ns).length>512)fail('XML 命名空間數超過安全上限：'+name);const colon=q.indexOf(':'),prefix=colon===-1?'':q.slice(0,colon),local=colon===-1?q:q.slice(colon+1);
  if(prefix&&!Object.hasOwn(ns,prefix))fail('XML 命名空間未宣告：'+name);
  const namespace=ns[prefix]||'';
  if(namespace==='http://www.w3.org/2001/XInclude')fail('Word XML 含外部 XInclude 參照');
  const expanded=new Set();
  for(const a of Object.keys(attrs)){
   if(a==='xmlns'||a.startsWith('xmlns:'))continue;const parts=a.split(':');if(parts.length===2&&!Object.hasOwn(ns,parts[0]))fail('XML 屬性命名空間未宣告：'+name);
   const key=(parts.length===2?ns[parts[0]]:'')+'\0'+parts.at(-1);if(expanded.has(key))fail('XML 屬性重複：'+name);expanded.add(key);
  }
  const node={namespace,local,attrs,children:[]};
  if(stack.length)stack.at(-1).node.children.push(node);else {if(root)fail('XML 有多個根：'+name);root=node;}
  if(!self)stack.push({q,ns,node});
 }
 if(stack.length||!root)fail('XML 文件不完整：'+name);return root;
}
const elements=e=>e.children.filter(x=>typeof x!=='string');
const attr=(e,key)=>Object.entries(e.attrs).find(([k])=>k.split(':').at(-1).toLowerCase()===key.toLowerCase())?.[1];
const plain=e=>e.children.map(x=>typeof x==='string'?x:plain(x)).join('');
function checkRelationships(root,name){
 if(root.local!=='Relationships')fail('DOCX 關聯 XML 格式無效：'+name);
 // Resolve only the *syntax* of package-relative targets. No URI is ever loaded.
 const base=name==='_rels/.rels'?[]:name.split('/').slice(0,-2);
 for(const e of elements(root)){
  if(e.local!=='Relationship')fail('DOCX 關聯欄位格式無效：'+name);
  const mode=attr(e,'TargetMode'),raw=attr(e,'Target');
  if(mode!==undefined&&mode.toLowerCase()!=='internal'||typeof raw!=='string'||!raw.trim())fail('DOCX 含外部或無效關聯：'+name);
  let target;try{target=decodeURIComponent(raw);}catch{fail('DOCX 關聯 URI 編碼無效：'+name);}
  if(/[:\\%?\x00-\x1f\x7f]/.test(target)||target.startsWith('//')||target.trim()!==target)fail('DOCX 含外部或無效關聯：'+name);
  const path=target.split('#',1)[0],parts=path.startsWith('/')?[]:[...base];
  for(const part of path.replace(/^\//,'').split('/')){
   if(!part||part==='.')continue;
   if(part==='..'){if(!parts.length)fail('DOCX 關聯穿越套件根目錄：'+name);parts.pop();}
   else parts.push(part);
  }
  const kind=attr(e,'Type');if(/vba|macro|activex/i.test(kind||''))fail('DOCX 含巨集或 ActiveX 關聯');
 }
}
function checkContentTypes(root){
 if(root.local!=='Types')fail('DOCX Content Types XML 無效');
 for(const e of elements(root))if(/macroEnabled|vbaProject|activex/i.test(attr(e,'ContentType')||''))fail('DOCX 含巨集或 ActiveX 內容類型');
}
function extractBody(root,names){
 if(root.local!=='document'||![W,WS].includes(root.namespace))fail('Word 正文命名空間／根格式無效');
 const ns=root.namespace,is=(e,n)=>e.namespace===ns&&e.local===n,body=elements(root).find(e=>is(e,'body'));
 if(!body)fail('Word 文件無正文');
 const warnings=new Set(),paragraphs=[];
 const fieldCode=t=>{if(/(?:\b(?:DDE(?:AUTO)?|INCLUDETEXT|INCLUDEPICTURE|LINK|IMPORT|HYPERLINK)\b|[a-z][a-z0-9+.-]*:\/\/|file:\\)/i.test(t))fail('Word 含外部欄位參照');
  warnings.add('Word 欄位指令未執行，標記為純文字備忘');return '[Word 欄位指令：'+t+']';};
 function walk(e){
  if(e.namespace!==ns){
   if(['oMath','oMathPara','AlternateContent'].includes(e.local)){warnings.add('Word 公式或替代內容僅保留文字備忘');return '[Word 非純文字：'+plain(e)+']';}
   return elements(e).map(walk).join('');
  }
  switch(e.local){
   case 't':case 'delText':return plain(e);
   case 'instrText':return fieldCode(plain(e));
   case 'tab':return '\t';
   case 'br':case 'cr':return '\n';
   case 'noBreakHyphen':return '\u2011';
   case 'softHyphen':return '\u00ad';
   case 'del':case 'moveFrom':warnings.add('含 Word 修訂：已刪除／移出文字以明確備忘保留，請人工核對');return '[Word 修訂刪除：'+elements(e).map(walk).join('')+']';
   case 'ins':case 'moveTo':warnings.add('含 Word 修訂：保留插入／移入文字');break;
   case 'drawing':case 'pict':case 'object':case 'altChunk':case 'sym':case 'footnoteReference':case 'endnoteReference':case 'commentReference':
    warnings.add('Word 圖片、嵌入物、註腳或特殊符號未轉為素材，已插入純文字備忘');return '[Word '+e.local+'：'+plain(e)+']';
   case 'fldSimple':return fieldCode(attr(e,'instr')||'')+elements(e).map(walk).join('');
   case 'pPr':case 'rPr':case 'tblPr':case 'tcPr':case 'trPr':case 'sdtPr':case 'sdtEndPr':case 'sectPr':return '';
  }
  return elements(e).map(walk).join('');
 }
 function block(e){
  if(is(e,'p')){
   // Detect multipart external instructions before displaying individual tokens.
   const codes=[];const visit=x=>{if(is(x,'instrText'))codes.push(plain(x));for(const c of elements(x))visit(c);};visit(e);
   if(codes.length)fieldCode(codes.join(''));
   return [walk(e)];
  }
  if(is(e,'tbl')){
   warnings.add('含 Word 表格：按原本列、儲存格順序轉純文字，以定位字元分隔；請校對');
   return elements(e).filter(x=>is(x,'tr')).map(row=>elements(row).filter(x=>is(x,'tc')).map(cell=>elements(cell).flatMap(block).join('\n')).join('\t'));
  }
  if(['sdt','customXml','sdtContent','ins','moveTo'].includes(e.local)&&e.namespace===ns){warnings.add('Word 內容控制／包裝結構依內層正文順序擷取');return elements(e).filter(x=>!['sdtPr','sdtEndPr','customXmlPr'].includes(x.local)).flatMap(block);}
  if(['sectPr','tcPr','tblPr','trPr','tblGrid'].includes(e.local)&&e.namespace===ns)return [];
  // Unknown blocks are never interpreted. Keep any available text explicitly.
  warnings.add('Word 非段落正文結構以純文字備忘保留；請校對');
  return ['[Word '+e.local+'：'+plain(e)+']'];
 }
 for(const e of elements(body))paragraphs.push(...block(e));
 if(names.some(n=>/^word\/(?:header|footer|footnotes|endnotes|comments)/i.test(n)))warnings.add('頁首頁尾、註腳與批註不是正文，未匯入；原始文件未改動');
 // Each paragraph is a literal line; within-paragraph tabs and manual breaks are preserved.
 const text=paragraphs.join('\n');if(encoder.encode(text).length>MAX_TEXT||!text.trim())fail('Word 正文空白或超過 5 MiB 文字上限');
 return {text,warnings:[...warnings],paragraphCount:paragraphs.length};
}
async function readDocx(input){
 const {bytes,entries}=zipEntries(input);let root=null;
 for(const e of entries){
  const data=await inflateEntry(bytes,e);
  if(!/\.(?:xml|rels)$/i.test(e.name))continue;
  const xml=parseXml(utf8.decode(data),e.name);
  if(e.name==='word/document.xml')root=xml;
  if(/\.rels$/i.test(e.name))checkRelationships(xml,e.name);
  if(e.name==='[Content_Types].xml')checkContentTypes(xml);
 }
 if(!root)fail('找不到可讀 Word 正文');return extractBody(root,entries.map(e=>e.name));
}
async function inspectBytes(input,options={}){
 const report=reportFor(options);let sourceText='';
 try{
  const bytes=bytesOf(input);
  if(report.format==='docx'){
   const r=await readDocx(bytes);sourceText=r.text;const checked=inspectText(r.text,{...options,format:'docx'});checked.report.warnings=[...new Set([...r.warnings,...checked.report.warnings])];checked.report.paragraphCount=r.paragraphCount;return checked;
  }
  if(!['txt','md'].includes(report.format))fail('僅支援 TXT、MD 或 DOCX');
  if(bytes.byteLength>MAX_TEXT)fail('手稿超過 5 MiB');
  sourceText=utf8.decode(bytes);return inspectText(sourceText,options);
 }catch(e){report.errors.push(e.message||String(e));return {project:null,sourceText,report};}
}
async function inspectFile(file,options={}){
 const sourceName=options.sourceName||file?.name||'',ext=options.format||String(sourceName).split('.').pop()?.toLowerCase(),format=ext==='markdown'?'md':ext,report=reportFor({...options,sourceName,format});
 try{
  if(!['txt','md','docx'].includes(format))fail('僅支援 UTF-8 TXT、MD 或 DOCX');
  if(!file||typeof file.arrayBuffer!=='function'||typeof file.size!=='number'||file.size>(format==='docx'?MAX_FILE:MAX_TEXT))fail('本機檔案不存在或大小超過上限');
  return await inspectBytes(await file.arrayBuffer(),{...options,sourceName,format});
 }catch(e){report.errors.push(e.message||String(e));return {project:null,sourceText:'',report};}
}
return {inspectText,inspectBytes,inspectFile,readDocx,crc32,MAX_FILE,MAX_TEXT};
});
