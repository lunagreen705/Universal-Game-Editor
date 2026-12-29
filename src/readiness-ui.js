(function(root,f){const n=typeof module==='object',api=f(n?require('./readiness'):root.UGEReadiness,n?require('./review'):root.UGEReview);if(n)module.exports=api;else root.UGEReadinessUI=api;})(globalThis,function(A,R){
'use strict';
const sessions=new WeakMap(),el=(d,t,s)=>{const x=d.createElement(t);if(s!==undefined)x.textContent=s;return x;};
function mount(container,options={}){
 if(!container?.ownerDocument||typeof options.getProject!=='function')throw Error('就緒檢查需要目前專案回呼');
 const previous=sessions.get(container);if(previous){previous.options=options;previous.refresh();return previous.api;}
 const d=container.ownerDocument,w=d.defaultView,s={options,report:null,sequence:0,busy:false};
 const status=el(d,'p');status.setAttribute('role','status');const output=el(d,'pre');output.style.whiteSpace='pre-wrap';output.style.overflowWrap='anywhere';
 const msg=m=>status.textContent=m,btn=(label,fn)=>{const b=el(d,'button',label);b.type='button';b.addEventListener('click',fn);return b;};
 function currentFp(){try{return R.fingerprint(s.options.getProject());}catch(_){return null;}}
 function refresh(){if(s.report&&s.report.project.fingerprint!==currentFp()){s.report=null;output.textContent='';msg('專案已有變更，請重新產生報告。');}renderButtons();}
 function save(name,text,type){refresh();if(!s.report)return;const a=el(d,'a'),url=w.URL.createObjectURL(new w.Blob([text],{type}));a.href=url;a.download=name;d.body.append(a);a.click();a.remove();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);}
 const jsonButton=btn('下載就緒報告 JSON',()=>{if(s.report)save('uge-readiness.json',A.toJSON(s.report),'application/json');}),mdButton=btn('下載就緒報告 Markdown',()=>{if(s.report)save('uge-readiness.md',A.toMarkdown(s.report),'text/markdown;charset=utf-8');});
 function renderButtons(){jsonButton.disabled=mdButton.disabled=!s.report||s.busy;run.disabled=s.busy;}
 const run=btn('產生製作就緒報告',async()=>{if(s.busy)return;const token=++s.sequence,o=s.options,fp=currentFp();s.busy=true;s.report=null;output.textContent='';renderButtons();msg('正在檢查本機專案與已指定素材，各引擎僅執行預檢。');try{
  const r=await A.inspect(o.getProject(),{engines:o.engines||[],getMedia:o.getMedia,getAdapterOptions:o.getAdapterOptions,scanCap:o.scanCap,continuityBounds:o.continuityBounds});
  if(token!==s.sequence)return;if(currentFp()!==fp){msg('檢查期間專案變更，報告已失效。');return;}s.report=r;output.textContent=A.toMarkdown(r);msg('報告完成：作者檢查 '+r.blockers.length+' 個阻擋、'+r.review.length+' 項待檢視；各引擎結果另列，非發行核准。');
 }catch(e){msg(e.message||String(e));}finally{s.busy=false;renderButtons();}});
 container.replaceChildren(el(d,'p','針對當前專案快照、已指定素材與實際轉接器預檢生成檢查報告。未選素材不讀取；不修改專案或建置遊戲。'),run,jsonButton,mdButton,status,output);s.refresh=refresh;s.api={refresh,invalidate(reason="已變更選用素材或語系，請重新產生報告。"){s.sequence++;s.report=null;output.textContent="";msg(reason);renderButtons();},report:()=>s.report?JSON.parse(JSON.stringify(s.report)):null};sessions.set(container,s);refresh();return s.api;
}
return {mount};
});
