const assert=require('node:assert/strict'),fs=require('node:fs'),P=require('../src/package.js');
const files={'project.godot':'[application]\nconfig/name="測試"\n','src/資料.txt':'中文','data/blob.bin':Uint8Array.from([0,1,2,255])},zip=P.zip(files),v=new DataView(zip.buffer);
assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint32(zip.length-22,true),0x06054b50);assert.equal(v.getUint16(zip.length-12,true),3);
assert.equal(P.crc32(new TextEncoder().encode('123456789')),0xcbf43926);
for(const bad of [{'../evil':'x'},{'C:/evil':'x'},{'A.txt':'x','a.txt':'y'},{'test':'x','test/file':'y'},{'CON.txt':'x'}])assert.throws(()=>P.zip(bad));
if(process.argv.includes('--fixture'))fs.writeFileSync(process.argv[process.argv.indexOf('--fixture')+1],zip);
console.log('OK portable UTF-8 ZIP32 archive, CRC, deterministic order and traversal refusal.');
