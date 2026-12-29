/* Local sprite technical audit. It analyzes decoded pixels, never edits or uploads art. */
(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGESpriteAudit=api;})(globalThis,function(){
'use strict';
const LIMIT=16*1024*1024;
function analyze(width,height,rgba,{threshold=16}={}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>LIMIT||!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||rgba.length!==width*height*4||!Number.isInteger(threshold)||threshold<1||threshold>255)throw Error('畫布尺寸、資料或透明門檻無效／超過 16M 像素。');
 let left=width,top=height,right=-1,bottom=-1,visible=0,clear=0,partial=0;
 for(let y=0,i=3;y<height;y++)for(let x=0;x<width;x++,i+=4){const a=rgba[i];if(!a)clear++;else if(a<255)partial++;if(a>=threshold){visible++;if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}}
 return {width,height,threshold,visible,transparent:clear,partial,alphaFraction:clear/(width*height),bounds:visible?{left,top,right,bottom,width:right-left+1,height:bottom-top+1}:null,footline:visible?(bottom+1)/height:null};
}
function compare(base,candidate,tolerance=3){
 if(!base||!candidate||!Number.isInteger(tolerance)||tolerance<0||tolerance>100)throw Error('對照資料／容許偏差無效');
 if(!base.bounds||!candidate.bounds)return {comparable:false,reason:'母圖或候選沒有可見像素'};
 const sameCanvas=base.width===candidate.width&&base.height===candidate.height,delta=candidate.bounds.bottom-base.bounds.bottom;
 return {comparable:true,sameCanvas,baselineDeltaPixels:sameCanvas?delta:null,baselineNormalizedDelta:candidate.footline-base.footline,withinBaseline:sameCanvas&&Math.abs(delta)<=tolerance,tolerance,baseBounds:base.bounds,candidateBounds:candidate.bounds,note:'技術腳底對照不代表角色神韻、同一造型或核准。'};
}
async function decode(file){
 if(!file||typeof file.arrayBuffer!=='function'||file.size<1||file.size>32*1024*1024||!['image/png','image/webp','image/jpeg','image/gif','image/avif'].includes(file.type))throw Error('僅支援明確選取的 PNG/WebP/JPEG/GIF/AVIF 檔案（32 MiB 以內）。');
 const bitmap=await createImageBitmap(file);try{if(bitmap.width*bitmap.height>LIMIT)throw Error('解碼畫布超過 16M 像素。');const cv=document.createElement('canvas');cv.width=bitmap.width;cv.height=bitmap.height;const ctx=cv.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('瀏覽器不支援像素讀取。');ctx.drawImage(bitmap,0,0);const pixels=ctx.getImageData(0,0,cv.width,cv.height).data;const report=analyze(cv.width,cv.height,pixels);cv.width=cv.height=1;return report;}finally{bitmap.close();}
}
return {analyze,compare,decode};
});
