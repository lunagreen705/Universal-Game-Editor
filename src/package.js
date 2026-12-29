/* Portable, no-dependency ZIP32 store writer for private engine project export. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEPackage=api;})(globalThis,function(){
'use strict';
const utf8=new TextEncoder(),MAX=100*1024*1024;
const table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=b=>{let c=0xffffffff;for(const n of b)c=(c>>>8)^table[(c^n)&255];return (c^0xffffffff)>>>0;};
const safe=p=>typeof p==='string'&&p.length<=240&&!/[\\:?#<>|*"%\x00-\x1f\x7f]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&x===x.trim()&&!x.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(x));
function zip(files){
 if(!files||typeof files!=='object'||Array.isArray(files))throw Error('輸出檔案集合無效');
 const names=Object.keys(files).sort();if(!names.length||names.length>5000)throw Error('輸出檔案集合超限');
 const lower=new Set(),entries=[];let total=22;
 for(const p of names){const fold=p.normalize('NFC').toLowerCase();if(!safe(p)||lower.has(fold))throw Error('不安全或重複的輸出路徑：'+p);lower.add(fold);
  const value=files[p],data=typeof value==='string'?utf8.encode(value):value instanceof Uint8Array?value:null;if(!data)throw Error('檔案內容必須為文字或位元組：'+p);
  const name=utf8.encode(p),n=name.length;total+=30+46+2*n+data.length;if(total>MAX)throw Error('ZIP 超過 100 MiB');entries.push({name,data,crc:crc32(data),offset:0});
 }
 for(const p of lower){const parts=p.split('/');for(let i=1;i<parts.length;i++){if(lower.has(parts.slice(0,i).join('/')))throw Error('輸出檔案與資料夾衝突：'+p);}}
 const result=new Uint8Array(total),v=new DataView(result.buffer);let o=0;
 const u16=x=>{v.setUint16(o,x,true);o+=2;},u32=x=>{v.setUint32(o,x,true);o+=4;},bytes=x=>{result.set(x,o);o+=x.length;};
 for(const e of entries){e.offset=o;u32(0x04034b50);u16(20);u16(0x0800);u16(0);u16(0);u16(0x21);u32(e.crc);u32(e.data.length);u32(e.data.length);u16(e.name.length);u16(0);bytes(e.name);bytes(e.data);}
 const start=o;
 for(const e of entries){u32(0x02014b50);u16(20);u16(20);u16(0x0800);u16(0);u16(0);u16(0x21);u32(e.crc);u32(e.data.length);u32(e.data.length);u16(e.name.length);u16(0);u16(0);u16(0);u16(0);u32(0);u32(e.offset);bytes(e.name);}
 const size=o-start;u32(0x06054b50);u16(0);u16(0);u16(entries.length);u16(entries.length);u32(size);u32(start);u16(0);
 if(o!==total)throw Error('ZIP 容量計算錯誤');return result;
}
return {zip,safe,crc32};
});
