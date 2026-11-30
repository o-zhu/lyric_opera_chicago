/** Pointer-ID ownership prevents a late release from clearing a different
 * finger, and prevents two fingers on one direction from cancelling each other. */
export function bindMovementPad(pad,{onStart=()=>{},canStart=()=>true,windowTarget=window,documentTarget=document}={}) {
 const moves=new Set(),holds=new Map(),nativeTouches=new Map(),listeners=[];
 const buttons=Array.from(pad.querySelectorAll('[data-move]'));
 const on=(target,type,fn,options)=>{target.addEventListener(type,fn,options);listeners.push(()=>target.removeEventListener(type,fn,options));};
 const prevent=e=>{if(e.cancelable)e.preventDefault();};
 const refresh=()=>{
  moves.clear();for(const h of holds.values())moves.add(h.move);
  for(const b of buttons){const active=[...holds.values()].some(h=>h.button===b);b.classList.toggle('held',active);b.setAttribute('aria-pressed',String(active));}
 };
 const release=id=>{
  const h=holds.get(id);if(!h)return;
  holds.delete(id);if(h.touchId!==null&&h.touchId!==undefined)nativeTouches.delete(h.touchId);refresh();
  try{if(typeof id==='number'&&h.button.hasPointerCapture?.(id))h.button.releasePointerCapture(id);}catch{/* Capture can disappear during a system gesture. */}
 };
 const clear=()=>{for(const id of [...holds.keys()])release(id);nativeTouches.clear();};
 const releaseTouches=()=>{for(const [id,h] of holds)if(h.type==='touch')release(id);};
 for(const b of buttons){
  b.type='button';b.draggable=false;b.setAttribute('aria-pressed','false');
  on(b,'pointerdown',e=>{
   if((e.pointerType==='mouse'&&e.button!==0)||!canStart())return;
   prevent(e);e.stopPropagation();onStart();release(e.pointerId);
   const h={button:b,move:b.dataset.move,type:e.pointerType,x:e.clientX,y:e.clientY,touchId:null};
   if(h.type==='touch'){
    const claimed=new Set([...holds.values()].map(h=>h.touchId));
    const matches=[...nativeTouches.values()].filter(t=>!claimed.has(t.identifier)&&(b===t.target||b.contains?.(t.target)));
    matches.sort((a,c)=>Math.hypot(a.clientX-h.x,a.clientY-h.y)-Math.hypot(c.clientX-h.x,c.clientY-h.y));
    if(matches[0])h.touchId=matches[0].identifier;
   }
   holds.set(e.pointerId,h);refresh();
   try{b.setPointerCapture(e.pointerId);}catch{/* Window release listeners remain active when capture is unavailable. */}
  },{passive:false});
  on(b,'lostpointercapture',e=>release(e.pointerId));
  on(b,'pointerleave',e=>{if(!b.hasPointerCapture?.(e.pointerId))release(e.pointerId);});
  on(b,'keydown',e=>{
   if(![' ','Enter'].includes(e.key)||!canStart())return;
   prevent(e);if(e.repeat)return;onStart();
   const id='key:'+e.code;holds.set(id,{button:b,move:b.dataset.move,type:'keyboard'});refresh();
  });
  on(b,'blur',()=>{for(const [id,h] of holds)if(h.button===b&&h.type==='keyboard')release(id);});
 }
 on(windowTarget,'pointerup',e=>release(e.pointerId),true);
 on(windowTarget,'pointercancel',e=>release(e.pointerId),true);
 on(windowTarget,'pointermove',e=>{if(e.pointerType==='mouse'&&e.buttons===0)release(e.pointerId);},true);
 on(windowTarget,'keyup',e=>release('key:'+e.code),true);
 // Safari touch cancellation can occur without the matching pointerup. Associate
 // native touch identifiers with the exact button/position on touchstart, then
 // handle the independent touchend path as a fallback, without losing other holds.
 on(pad,'touchstart',e=>{
  prevent(e);
  for(const t of Array.from(e.changedTouches||[])){
   nativeTouches.set(t.identifier,{identifier:t.identifier,target:t.target,clientX:t.clientX,clientY:t.clientY});
   const matches=[...holds.values()].filter(h=>h.type==='touch'&&h.touchId===null&&(h.button===t.target||h.button.contains?.(t.target)));
   matches.sort((a,b)=>Math.hypot(a.x-t.clientX,a.y-t.clientY)-Math.hypot(b.x-t.clientX,b.y-t.clientY));
   if(matches[0])matches[0].touchId=t.identifier;
  }
 },{passive:false});
 const touchEnd=e=>{
  for(const t of Array.from(e.changedTouches||[])){for(const [id,h] of holds)if(h.type==='touch'&&h.touchId===t.identifier)release(id);nativeTouches.delete(t.identifier);}
  if(!e.touches?.length){releaseTouches();nativeTouches.clear();}
 };
 on(windowTarget,'touchend',touchEnd,true);on(windowTarget,'touchcancel',touchEnd,true);
 for(const type of ['contextmenu','selectstart','dragstart'])on(pad,type,prevent,{passive:false});
 on(windowTarget,'blur',clear);on(windowTarget,'pagehide',clear);
 on(documentTarget,'visibilitychange',()=>{if(documentTarget.hidden)clear();});
 on(documentTarget,'freeze',clear);
 return {moves,clear,hasPointer:id=>holds.has(id),get heldCount(){return holds.size;},dispose(){clear();for(const off of listeners)off();}};
}
