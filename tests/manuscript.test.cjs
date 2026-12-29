'use strict';
const assert=require('node:assert/strict'),zlib=require('node:zlib'),M=require('../src/manuscript.js'),C=require('../src/core.js');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const raw='@title 作者草稿\r\n@character hero 主角\r\n\r\n@scene scene_000001 導入\r\n@page page_000001\r\n@speaker hero: 你好\r\n旁白未改\r\n［鏡頭：遠景］\r\n未知：完整保留\r\n@next end\r\n## 場次：C# 說明\r\n【角色：新增】台詞\r\n@speaker unknown: 未宣告\r\n@scene end 結尾\r\n最後一句\r\n';
let a=M.inspectText(raw,{format:'md',sourceName:'draft.md'});assert(a.report.ok,a.report.errors.join(';'));assert.equal(a.project.scenes.length,3);assert.equal(a.project.scenes[1].title,'C# 說明');
assert.equal(a.project.scenes[0].pages[0].id,'page_000001');assert.equal(a.project.scenes[0].pages[0].speaker,'hero');
assert.equal(a.project.scenes[0].pages[1].text,'旁白未改\n［鏡頭：遠景］\n未知：完整保留');
assert.equal(a.project.scenes[1].next,null);assert.equal(a.project.scenes[0].next,'end');assert(a.project.scenes[1].pages.some(x=>x.text.includes('@speaker unknown: 未宣告')&&x.speaker===null));
assert(a.report.notes.some(n=>n.kind==='stage'));assert(a.report.warnings.some(s=>s.includes('未推測接續')));
assert.deepEqual(C.validate(a.project).errors,[]);assert.deepEqual(a,M.inspectText(raw,{format:'md',sourceName:'draft.md'}));
for(const bad of ['@scene a A\n@scene a B\ntext','@scene a A\n@next missing\ntext','@page p\n@scene a A\ntext','@entry missing\ntext','@character a One\n@character a Two\ntext','\u0000evil','   '])assert.equal(M.inspectText(bad).project,null,bad);
const plain=M.inspectText('\ufeff前文\r\n\r\n末尾');assert.equal(plain.project.scenes[0].pages[0].text,'前文\n\n末尾');
// Construct stored and deflated ZIP records locally; optional data descriptors.
function zip(parts,{deflate=true,descriptor=false}={}){
 const records=[],central=[];let pos=0;
 for(const [name,data] of parts){
  const n=Buffer.from(name),raw=Buffer.from(data),packed=deflate?zlib.deflateRawSync(raw):raw,crc=M.crc32(raw),flags=0x800|(descriptor?8:0),method=deflate?8:0;
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(flags,6);l.writeUInt16LE(method,8);if(!descriptor){l.writeUInt32LE(crc,14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(raw.length,22);}l.writeUInt16LE(n.length,26);
  const d=descriptor?Buffer.alloc(16):Buffer.alloc(0);if(descriptor){d.writeUInt32LE(0x08074b50);d.writeUInt32LE(crc,4);d.writeUInt32LE(packed.length,8);d.writeUInt32LE(raw.length,12);}
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(flags,8);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(pos,42);
  const record=Buffer.concat([l,n,packed,d]);records.push(record);central.push(c,n);pos+=record.length;
 }
 const dir=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(parts.length,8);e.writeUInt16LE(parts.length,10);e.writeUInt32LE(dir.length,12);e.writeUInt32LE(pos,16);return Buffer.concat([...records,dir,e]);
}
const para=s=>'<w:p><w:r><w:t xml:space="preserve">'+s+'</w:t></w:r></w:p>';
const doc=body=>'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="'+W+'"><w:body>'+body+'</w:body></w:document>';
const body=para('@scene first 正文')+para('完整 &amp; 原話 &#x1f680;')+'<w:p><w:r><w:t>左</w:t><w:tab/><w:t>右</w:t><w:br/><w:t>續行</w:t></w:r></w:p><w:p><w:del><w:r><w:delText>REMOVED</w:delText></w:r></w:del><w:ins><w:r><w:t>VISIBLE</w:t></w:r></w:ins></w:p><w:tbl><w:tr><w:tc>'+para('格一')+'</w:tc><w:tc>'+para('格二')+'</w:tc></w:tr></w:tbl>'+para('[舞台備忘]');
const rels=(target,mode='')=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+target+'"'+(mode?' TargetMode="'+mode+'"':'')+'/></Relationships>';
const contents='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const parts=[['word/document.xml',doc(body)],['word/header1.xml','<w:hdr xmlns:w="'+W+'">'+para('NOT BODY')+'</w:hdr>'],['[Content_Types].xml',contents],['_rels/.rels',rels('word/document.xml')]];
async function main(){
 let sample=null;
 for(const opts of [{deflate:false},{deflate:true},{deflate:true,descriptor:true}]){
  const b=zip(parts,opts),before=Buffer.from(b);
  const out=await M.inspectBytes(b,{format:'docx',sourceName:'draft.docx'});
  assert(out.report.ok,out.report.errors.join(';'));assert(out.sourceText.includes('完整 & 原話 🚀'));assert(out.sourceText.includes('左\t右\n續行'));assert(out.sourceText.includes('格一\t格二'));assert(out.sourceText.includes('REMOVED')&&out.sourceText.includes('VISIBLE'));assert(!out.sourceText.includes('NOT BODY'));
  assert(out.report.warnings.some(s=>s.includes('修訂')));assert(out.report.warnings.some(s=>s.includes('不是正文')));assert.deepEqual(b,before);assert.deepEqual(C.validate(out.project).errors,[]);
  if(sample)assert.deepEqual(out,sample);else sample=out;
 }
 async function refuse(bytes,pattern){const x=await M.inspectBytes(bytes,{format:'docx',sourceName:'bad.docx'});assert.equal(x.project,null);assert.match(x.report.errors.join(' '),pattern);}
 await refuse(zip([...parts,['word/vbaProject.bin','macro']]),/巨集/);
 await refuse(zip([...parts,['../evil.txt','traversal']]),/穿越/);
 await refuse(zip([...parts,['WORD/document.xml',doc(body)]]),/重複/);
 await refuse(zip([...parts.slice(0,-1),['_rels/.rels',rels('https://example.invalid/a','External')]]),/外部/);
 await refuse(zip([...parts.slice(0,-1),['_rels/.rels',rels('https&#58;//example.invalid/a')]]),/外部/);
 await refuse(zip([...parts.slice(0,-1),['_rels/.rels',rels('../escape')]]),/穿越/);
 await refuse(zip([['word/document.xml','<!DOCTYPE w:document [<!ENTITY bad SYSTEM "http://example.invalid">]>'+doc(body)]]),/DTD/);
 await refuse(zip([['word/document.xml',doc(para('bad &unknown;'))]]),/實體/);
 await refuse(zip([['word/document.xml',doc('<w:p></w:r>')]]),/不匹配/);
 await refuse(zip([['word/document.xml',doc('<w:p><w:r><w:instrText>INCLUDE</w:instrText><w:instrText>TEXT file:x</w:instrText></w:r></w:p>')]]),/外部欄位/);
 await refuse(zip([['word/document.xml',doc(body)],['[Content_Types].xml',contents.replace('document.main','document.macroEnabled.main')]]),/巨集/);
 let bad=zip(parts);bad[bad.indexOf(Buffer.from('PK\x01\x02','binary'))+16]^=1;await refuse(bad,/CRC/);
 bad=zip(parts);bad[bad.indexOf(Buffer.from('PK\x01\x02','binary'))+24]=0xff;await refuse(bad,/大小/);
 bad=zip(parts,{deflate:false});bad[30+Buffer.byteLength('word/document.xml')+9]^=1;await refuse(bad,/CRC/);
 const utf=await M.inspectBytes(Buffer.from('@scene main Demo\nHi'),{format:'txt'});assert(utf.report.ok);
 assert.equal((await M.inspectBytes(Uint8Array.from([0xc0,0xaf]),{format:'txt'})).project,null);
 console.log('OK manuscript TXT/MD, explicit IDs, raw notes, strict DOCX stored/deflate+descriptor, text extraction, unsafe XML/ZIP refusal and immutable bytes.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
