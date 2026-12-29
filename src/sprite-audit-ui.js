(function(root,f){root.UGESpriteAuditUI=f(root.UGESpriteAudit);})(globalThis,function(A){
'use strict';
const states=new WeakMap(),el=(t,s)=>{const x=document.createElement(t);if(s!==undefined)x.textContent=s;return x;};
function mount(container){
 if(states.has(container))return states.get(container);
 const samples=[],report=el('pre','請選擇母圖及候選。'),row=el('div');row.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';
 let sequence=0;
 function draw(){const [a,b]=samples;if(a?.result&&b?.result)report.textContent=JSON.stringify({base:a.result,candidate:b.result,comparison:A.compare(a.result,b.result)},null,2);else report.textContent=JSON.stringify({base:a?.result||a?.error||null,candidate:b?.result||b?.error||null},null,2);}
 for(const [i,label] of ['母圖','候選'].entries()){
  const box=el('div');box.className='subcard';const l=el('label',label+' 本機圖檔'),input=el('input');input.type='file';input.accept='image/png,image/webp,image/jpeg,image/gif,image/avif';l.append(input);const img=el('img');img.alt=label+' 技術預覽';img.style.cssText='width:100%;max-height:330px;object-fit:contain;background:repeating-conic-gradient(#454945 0 25%,#6e756e 0 50%) 0 / 20px 20px';
  const status=el('p','尚未選擇');box.append(l,img,status);row.append(box);
  input.onchange=async()=>{const f=input.files[0],token=++sequence;if(samples[i]?.url)URL.revokeObjectURL(samples[i].url);samples[i]={token};img.removeAttribute('src');if(!f){status.textContent='尚未選擇';draw();return;}
   try{const result=await A.decode(f);if(samples[i]?.token!==token)return;const url=URL.createObjectURL(f);samples[i]={token,result,url};img.src=url;status.textContent=result.width+'×'+result.height+'；'+(result.bounds?'有效底線 '+result.bounds.bottom:'無可見像素');}
   catch(e){if(samples[i]?.token===token){samples[i]={token,error:e.message};status.textContent=e.message;}}draw();};
 }
 const clear=el('button','卸載對照圖');clear.onclick=()=>{for(const s of samples)if(s?.url)URL.revokeObjectURL(s.url);samples.length=0;for(const input of row.querySelectorAll('input'))input.value='';for(const img of row.querySelectorAll('img'))img.removeAttribute('src');for(const p of row.querySelectorAll('p'))p.textContent='尚未選擇';draw();};
 container.append(el('p','只以本機解碼像素檢查透明區、畫布與腳底位置，不能判斷畫風／神韻。不改圖、不上傳。'),row,clear,report);const api={clear:()=>clear.click()};states.set(container,api);return api;
}
return {mount};
});
