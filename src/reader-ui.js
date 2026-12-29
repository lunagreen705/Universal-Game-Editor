/* Optional, isolated reader preview mount. This module installs no document-
   wide keyboard listener and never edits the project's authoring workspace. */
(function(root,f){const api=f(typeof module==='object'?require('./reader.js'):root.UGEReader);if(typeof module==='object')module.exports=api;else root.UGEReaderUI=api;})(globalThis,function(Reader){
'use strict';
function mount(container,session,{animate=true,onChange=()=>{},onVolume=()=>{},onError=()=>{},characterShortcuts=false}={}){
 if(!container||typeof container.append!=='function'||!session||typeof session.view!=='function')throw Error('閱讀預覽掛載目標無效');
 const doc=container.ownerDocument||document,win=doc.defaultView||window,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const wrapper=el('section');wrapper.className='uge-reader-preview';wrapper.tabIndex=0;wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','閱讀預覽');
 const style=el('style',`
 .uge-reader-preview{padding:1rem;border:1px solid currentColor;border-radius:.5rem;display:grid;gap:.75rem;color:inherit;line-height:1.5;overflow-wrap:anywhere}
 .uge-reader-preview[data-contrast="true"]{color:#fff;background:#111;border:2px solid #fff}
 .uge-reader-preview[data-contrast="true"] button,.uge-reader-preview[data-contrast="true"] input{accent-color:#ffdf70;color:#fff;background:#222}
 .uge-reader-preview :focus-visible,.uge-reader-preview:focus-visible{outline:3px solid #d2ac4f;outline-offset:2px}
 .uge-reader-preview .uge-reader-controls,.uge-reader-preview .uge-reader-choices{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
 .uge-reader-preview .uge-reader-body{white-space:pre-wrap;min-height:4rem;line-height:1.7;margin:.25rem 0}
 .uge-reader-preview .uge-reader-setting{display:grid;grid-template-columns:minmax(7rem,1fr) minmax(6rem,1fr);gap:.35rem;align-items:center}
 .uge-reader-preview .uge-reader-setting input{width:100%}
 .uge-reader-preview .uge-reader-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
 .uge-reader-preview .uge-reader-log{white-space:pre-wrap;padding:0 0 0 1.5rem;max-height:16rem;overflow:auto}
 .uge-reader-preview .uge-reader-log li{margin:.5rem 0}
 `);
 const title=el('h2','閱讀預覽'),scene=el('p'),speaker=el('strong'),body=el('p');body.className='uge-reader-body';body.dataset.reader='text';
 const live=el('span');live.className='uge-reader-live';live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');
 const status=el('p');status.setAttribute('role','status');status.dataset.reader='status';
 const controls=el('div');controls.className='uge-reader-controls';
 const choices=el('div');choices.className='uge-reader-choices';choices.dataset.reader='choices';
 const backlogPanel=el('details'),backlogSummary=el('summary','閱讀紀錄'),backlog=el('ol');backlog.className='uge-reader-log';backlogPanel.append(backlogSummary,backlog);
 const settings=el('details'),settingsSummary=el('summary','閱讀設定'),settingGrid=el('div');settings.append(settingsSummary,settingGrid);
 const button=(name,fn,key)=>{const b=el('button',name);b.type='button';if(key)b.dataset.reader=key;b.addEventListener('click',fn);return b;};
 let destroyed=false,frame=0,last=null,fraction=0,choiceSignature='',logSignature='',announcement='',lastErr='';
 const notify=()=>onChange(session.snapshot());
 const after=(fn)=>{try{fn();lastErr='';render();notify();}catch(e){lastErr=e?.message||String(e);render();onError(e);}};
 const forward=button('前進',()=>after(()=>session.advance()),'advance'),reveal=button('顯示全文',()=>after(()=>session.reveal()),'reveal'),
  rollback=button('回退',()=>after(()=>session.rollback()),'rollback'),
  auto=button('自動',()=>after(()=>session.setMode(session.view().mode==='auto'?'manual':'auto')),'auto'),
  skip=button('跳過已讀',()=>after(()=>session.setMode(session.view().mode==='skipRead'?'manual':'skipRead')),'skip'),
  stop=button('停止播放',()=>after(()=>session.setMode('manual')),'stop'),
  restart=button('重新開始',()=>after(()=>session.restart()),'restart');
 controls.append(forward,reveal,rollback,auto,skip,stop,restart);
 const inputs={};
 function setting(name,label,type,min,max,step){
  const field=el('label');field.className='uge-reader-setting';const caption=el('span',label),input=el('input');input.type=type;input.dataset.readerSetting=name;
  if(type==='range'){input.min=String(min);input.max=String(max);input.step=String(step);}
  input.addEventListener('input',()=>after(()=>{session.setPreferences({[name]:type==='checkbox'?input.checked:Number(input.value)});onVolume(session.preferences());}));
  field.append(caption,input);settingGrid.append(field);inputs[name]=input;
 }
 setting('textSpeed','文字速度（0：立即）','range',0,240,1);
 setting('autoDelayMs','自動停留毫秒','range',0,10000,50);
 setting('skipDelayMs','跳讀停留毫秒','range',0,3000,10);
 setting('masterVolume','總音量','range',0,1,.05);
 setting('musicVolume','配樂音量','range',0,1,.05);
 setting('soundVolume','音效音量','range',0,1,.05);
 setting('voiceVolume','語音音量','range',0,1,.05);
 setting('fontScale','字體大小','range',.75,2,.05);
 setting('reducedMotion','減少動態（立即顯字）','checkbox');
 setting('highContrast','高對比','checkbox');
 const save=button('儲存閱讀偏好',()=>{const result=session.savePreferences();lastErr=result.ok?'閱讀偏好已儲存':result.message;render();if(!result.ok)onError(Error(result.message));},'save-prefs');
 settings.append(save);
 wrapper.append(style,title,scene,speaker,body,live,controls,choices,status,backlogPanel,settings);container.append(wrapper);
 function render(){
  if(destroyed)return;
  const v=session.view(),p=session.preferences(),commandCount=v.commandCount;
  wrapper.dataset.contrast=String(p.highContrast);body.style.fontSize=(p.fontScale*100)+'%';
  scene.textContent=v.sceneTitle;speaker.textContent=v.speakerName??'';
  body.textContent=v.kind==='page'?v.visibleText:v.kind==='choice'?'請選擇':v.kind==='end'?'故事結束':'繼續';
  forward.disabled=!['page','continue'].includes(v.kind);forward.setAttribute('aria-label',v.kind==='page'&&!v.complete?'前進（先顯示全文）':'前進');
  reveal.disabled=v.kind!=='page'||v.complete;rollback.disabled=!v.canRollback;
  auto.setAttribute('aria-pressed',String(v.mode==='auto'));skip.setAttribute('aria-pressed',String(v.mode==='skipRead'));
  auto.disabled=v.kind==='end';skip.disabled=v.kind==='end';stop.disabled=v.mode==='manual';
  for(const [name,input] of Object.entries(inputs)){if(input.type==='checkbox')input.checked=p[name];else if(Number(input.value)!==p[name])input.value=String(p[name]);}
  const key=JSON.stringify(v.choices);
  if(key!==choiceSignature){
   const firstFocus=doc.activeElement===forward;
   choiceSignature=key;choices.replaceChildren(...v.choices.map(c=>button(c.label,()=>after(()=>session.advance(c.id)),'choice-'+c.id)));
   if(firstFocus&&v.choices.length)choices.firstElementChild?.focus();
  }
  // Announce once per fully revealed visit; don't announce individual glyphs
  // and don't repeat during automatic animation frames.
  const nextAnnouncement=v.kind==='page'?(v.complete?commandCount+':'+v.page+':'+v.text:''):commandCount+':'+v.kind;
  if(nextAnnouncement&&nextAnnouncement!==announcement){announcement=nextAnnouncement;live.textContent=v.kind==='page'?(v.speakerName?v.speakerName+'：':'')+v.text:body.textContent;}
  if(!nextAnnouncement)announcement='';
  const nextStatus=lastErr||({manual:'手動',auto:'自動播放',skipRead:'跳過已讀'})[v.mode];if(status.textContent!==nextStatus)status.textContent=nextStatus;
  if(backlogPanel.open){
   const history=session.backlog(),logKey=JSON.stringify(history.map(x=>[x.visit,x.scene,x.page,x.revealed,x.revealed?x.text:v.visibleText]));
   if(logKey!==logSignature){
    logSignature=logKey;backlog.replaceChildren(...history.map(x=>el('li',(x.speakerName?x.speakerName+'：':'')+(x.revealed?x.text:v.visibleText))));
   }
  }
 }
 function tick(ms){
  if(destroyed)return null;
  try{const before=session.view();const result=session.tick(ms),afterView=session.view();render();
   if(result.advanced||before.visibleText!==afterView.visibleText||before.mode!==afterView.mode)notify();
   return result;
  }catch(e){lastErr=e?.message||String(e);render();onError(e);return null;}
 }
 function onFrame(now){
  if(destroyed)return;
  if(last!==null&&!doc.hidden){const delta=now-last+fraction,ms=Math.min(Reader.MAX_TICK_MS,Math.max(0,Math.floor(delta)));fraction=delta-Math.floor(delta);const v=session.view();if(ms>0&&(v.kind==='page'&&!v.complete||v.mode!=='manual'&&v.kind!=='choice'&&v.kind!=='end'))tick(ms);}
  last=now;frame=win.requestAnimationFrame(onFrame);
 }
 function keydown(e){
  const action=Reader.keyboardAction(e,{characterShortcuts}),v=session.view();let fn;
  if(action==='advance'&&['page','continue'].includes(v.kind))fn=()=>session.advance();
  else if(action==='rollback'&&v.canRollback)fn=()=>session.rollback();
  else if(action==='stop'&&v.mode!=='manual')fn=()=>session.setMode('manual');
  else if(action==='toggleAuto'&&v.kind!=='end')fn=()=>session.setMode(v.mode==='auto'?'manual':'auto');
  else if(action==='toggleSkip'&&v.kind!=='end')fn=()=>session.setMode(v.mode==='skipRead'?'manual':'skipRead');
  else if(action==='toggleBacklog')fn=()=>{backlogPanel.open=!backlogPanel.open;};
  if(fn){e.preventDefault();e.stopPropagation();after(fn);}
 }
 const onToggle=()=>{logSignature='';render();},visibility=()=>{last=null;fraction=0;};
 backlogPanel.addEventListener('toggle',onToggle);wrapper.addEventListener('keydown',keydown);
 if(animate&&typeof win.requestAnimationFrame==='function'){doc.addEventListener('visibilitychange',visibility);frame=win.requestAnimationFrame(onFrame);}
 render();onVolume(session.preferences());
 function destroy(){
  if(destroyed)return;destroyed=true;if(frame)win.cancelAnimationFrame(frame);doc.removeEventListener('visibilitychange',visibility);wrapper.removeEventListener('keydown',keydown);backlogPanel.removeEventListener('toggle',onToggle);wrapper.remove();
 }
 return {session,element:wrapper,render,tick,destroy};
}
return {mount};
});
