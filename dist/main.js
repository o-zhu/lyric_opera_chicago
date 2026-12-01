import * as THREE from 'three';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { buildTheatre, FLOOR } from './theatre.js';
import { createRendering } from './rendering.js';
import { ARCH } from './architecture.js';
import { createPlanProjection, floorPlanOutline, constrainFlightPosition, moveWithinRoom, insideFlightRoom, createFlightTransitionPath } from './navigation.js';
import { bindMovementPad } from './touch-input.js';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const viewport=$('#viewport'),canvasMap=$('#minimap'),mc=canvasMap.getContext('2d');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile=matchMedia('(max-width: 760px)').matches;
const safeMode=new URLSearchParams(location.search).get('safe')==='1';
const state={mode:'orbit',view:'overview',mapLevel:'main',cutaway:false,curtain:false,performance:false,tour:false,tourIndex:0,tourStart:0,speed:4,quality:'balanced',pointer:null,selected:null,moving:false};
const keys=new Set();
let renderDirty=true,renderStopped=false,firstFrameMs=null,lastFrameMs=null,renderedFrames=0,softwareRenderer=false,environmentState='not-started',environmentTimer=null,manualQuality=false,capturing=false;
let movementPad=null,lookPointerId=null;
let renderer,scene,camera,controls,composer,renderSystem,theatre,transition=null,tourTimer=null,toastTimer=null,last=0,frame=0,mapDirty=true,hoverTime=0;
const motion=new THREE.Vector3();
const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2(),lookEuler=new THREE.Euler(0,0,0,'YXZ'),forward=new THREE.Vector3(),right=new THREE.Vector3();
let pointerStart=null,dragging=false,moveDistance=0;
const levels={main:'Main floor',first:'First balcony',upper:'Upper balcony',box:'Box level'};
const info={
 free:{kicker:'EXPLORE / FREE MOVEMENT',title:'Make your own way',description:'Move through the auditorium and discover your own perspective.'},
 overview:{kicker:'01 / THE AUDITORIUM',title:'The grand perspective',description:'Eight rising bays, a widening room, and the deep gilded stage surround.',p:[-6.6,12.2,31.3],t:[0,9.8,5.6],fov:74},
 main:{kicker:'02 / STEINER PARQUET',title:'Close to the performance',description:'A lower, more intimate view from the main floor.',p:[0,2.1,17.5],t:[0,4.4,-1.5],fov:60},
 yours:{kicker:'03 / YOUR SEATS · HOUSE RIGHT',title:'Row F, seats 103–104',description:'The inner edge of the outer block. Seat 104 is beside Aisle 2. Approximate seated view.'},
 box:{kicker:'04 / THE BOX LEVEL',title:'A box of your own',description:'A representative front-row box chair, near the centre of the house. Seating and sightlines are approximate.',p:[.31,7.36,32.20],t:[0,3.6,-3],fov:64},
 first:{kicker:'05 / FIRST BALCONY',title:'A view of the whole stage',description:'An elevated perspective on the choreography and architecture.',p:[-.6,11.4,34.4],t:[0,4.3,-1],fov:64},
 upper:{kicker:'06 / UPPER BALCONY',title:'The room, revealed',description:'Higher above the stage, with the gilded ceiling close at hand.',p:[.3,17.42,36.1],t:[0,4.3,0],fov:64},
 stage:{kicker:'07 / THE KEN PIGOTT STAGE',title:'On the other side of the curtain',description:'Look back along the expanding ceiling bays and all three curved gallery fronts.',p:[-.5,3.15,1.0],t:[0,13.5,34],fov:74},
 details:{kicker:'08 / THE ART OF THE ROOM',title:'Gold, leaf by leaf',description:'Explore the layered sunburst, openwork ornament, and carved leaf clasps up close.',p:[9.2,15.55,14.71],t:[12.9,15.47,14.71],fov:54},
 ceiling:{kicker:'ARCHITECTURAL TOUR / THE CEILING',title:'A canopy that rises',description:'Eight coffered bays step upward with the balconies, following the architectural sections.',p:[-7,13.8,18],t:[3,24.3,37],fov:70},
 cutaway:{kicker:'ARCHITECTURAL STUDY / CUTAWAY',title:'The shape of the house',description:'The drawing-based proportions, three gallery levels, and seating rakes, opened to view.',p:[-40,32,45],t:[0,10.5,25],fov:57}
};
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3300);}
function setLocation(key,seat){
 const d=info[key]||{};
 $('#location-kicker').textContent=seat?`${levels[seat.level].toUpperCase()} / SEATED PERSPECTIVE`:d.kicker;
 $('#location-title').textContent=seat?(seat.level==='box'?'From a box seat':`Row ${seat.row} · Seat ${seat.number}`):d.title;
 $('#location-description').textContent=seat?(seat.level==='box'?'Representative movable chair. Box seating and sightlines are approximate.':`Approximate eye-level view. Click another seat or use Free flight to explore.`):d.description;
 $('#seat-switch').hidden=!(key==='yours'||seat?.level==='main'&&seat?.row==='F'&&[103,104].includes(seat.number));
 $$('#seat-switch button').forEach(b=>b.classList.toggle('active',Number(b.dataset.seat)===state.selected?.number));
 $$('.viewpoints button').forEach(b=>b.classList.toggle('active',b.dataset.view===key));
 $('.intro-panel').classList.toggle('collapsed',key!=='overview');document.body.classList.toggle('exploring',key!=='overview');
 state.view=key;
}
function targetQuat(p,t){const m=new THREE.Matrix4().lookAt(p,t,new THREE.Vector3(0,1,0));return new THREE.Quaternion().setFromRotationMatrix(m);}
function clearMovement(){keys.clear();movementPad?.clear();state.moving=false;}
function endLook(){dragging=false;lookPointerId=null;state.pointer=null;}
function transitionTo(p,t,fov=64,duration=1800){
 clearMovement();endLook();
 const endP=p instanceof THREE.Vector3?p.clone():new THREE.Vector3(...p),endT=t instanceof THREE.Vector3?t.clone():new THREE.Vector3(...t);
 if(state.mode==='fly')constrainFlightPosition(endP);
 // Internal preset changes stay inside too. Exterior cutaway/orbit transitions
 // retain their deliberate outside trajectory.
 const flightPath=insideFlightRoom(camera.position)&&insideFlightRoom(endP)?createFlightTransitionPath(camera.position,endP):null;
 if(flightPath&&!flightPath.direct)duration=Math.max(duration,Math.min(3000,flightPath.length/16*1000));
 transition={start:performance.now(),duration:reducedMotion?0:duration,flightPath,p0:camera.position.clone(),p1:endP,q0:camera.quaternion.clone(),q1:targetQuat(endP,endT),target0:controls.target.clone(),target1:endT,fov0:camera.fov,fov1:fov};
 controls.enabled=false;$('#fov').value=fov;$('#fov-value').value=fov+'°';
}
function setMode(mode,announce=false){
 if(state.mode!==mode){clearMovement();endLook();}
 if(mode==='fly'){
  if(state.cutaway){state.cutaway=false;theatre.setCutaway(false);$('#cutaway-toggle').checked=false;}
  if(!insideFlightRoom(camera.position)){constrainFlightPosition(camera.position);mapDirty=true;}
 }
 state.mode=mode;controls.enabled=mode==='orbit'&&!transition;$('#orbit-mode').classList.toggle('active',mode==='orbit');$('#fly-mode').classList.toggle('active',mode==='fly');$('#orbit-mode').setAttribute('aria-pressed',mode==='orbit');$('#fly-mode').setAttribute('aria-pressed',mode==='fly');$('#move-pad').classList.toggle('visible',mode==='fly'&&(mobile||matchMedia('(pointer:coarse)').matches));
 $('#controls-hint').innerHTML=mode==='fly'?'<span>Drag to look</span><i>·</i><span>WASD to move · Q lower / E rise</span><i>·</i><span>Shift for speed</span><button id="help-btn" aria-label="Show controls">?</button>':'<span>Drag to orbit</span><i>·</i><span>Scroll to zoom</span><i>·</i><span>Click a seat to sit</span><button id="help-btn" aria-label="Show controls">?</button>';
 $('#help-btn').onclick=()=>openDialog('#help-dialog');
 if(mode==='orbit'&&!transition){camera.getWorldDirection(forward);controls.target.copy(camera.position).addScaledVector(forward,Math.max(4,camera.position.z*.6));controls.update();}
 if(announce&&mode==='fly')toast('Drag to look · WASD to move · Q/E to lower/rise');
}
function goView(key,{fromTour=false}={}){
 if(!fromTour)stopTour();
 if(key==='yours')return selectSeat(theatre.seats.find(s=>s.level==='main'&&s.row==='F'&&s.number===104),{fromTour});
 if(key==='box'){const chair=theatre.allSeats.filter(s=>s.level==='box'&&s.rowIndex===0).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x))[0];if(chair)return selectSeat(chair,{fromTour});}
 const d=info[key];if(!d)return;
 if(state.cutaway&&key!=='cutaway'){state.cutaway=false;theatre.setCutaway(false);$('#cutaway-toggle').checked=false;}
 if(key==='stage'&&!state.curtain){state.curtain=true;theatre.setCurtain(true);$('#curtain-toggle').checked=true;}
 state.selected=null;theatre.setOccupiedSeat(null);setMode('orbit');setLocation(key);transitionTo(d.p,d.t,d.fov);
 state.mapLevel=key==='first'?'first':key==='upper'?'upper':key==='box'?'box':'main';$('#map-level').value=state.mapLevel;mapDirty=true;
}
function selectSeat(seat,{fromTour=false}={}){
 if(!seat)return;if(!fromTour)stopTour();state.selected=seat;theatre.setOccupiedSeat(seat);
 if(state.cutaway){state.cutaway=false;theatre.setCutaway(false);$('#cutaway-toggle').checked=false;}
 setMode('fly');
 const isYours=seat.level==='main'&&seat.row==='F'&&[103,104].includes(seat.number);
 setLocation(isYours?'yours':seat.level==='box'?'box':'custom',isYours?null:seat);
 const sv=theatre.seatView(seat);transitionTo(sv.position,sv.target,sv.fov,1550);
 state.mapLevel=seat.level;$('#map-level').value=state.mapLevel;mapDirty=true;$('#seat-tooltip').hidden=true;
}
function stopTour(){state.tour=false;clearTimeout(tourTimer);$('#tour-status').hidden=true;$('#tour-btn span').textContent='Take the architectural tour';}
const tourRoute=['overview','main','yours','box','first','upper','ceiling','details','stage'];
function nextTour(){if(!state.tour)return;let key=tourRoute[state.tourIndex%tourRoute.length];state.tourStart=performance.now();goView(key,{fromTour:true});$('#tour-label').textContent=`${state.tourIndex+1} / ${tourRoute.length} · ${key==='yours'?'Your seats':info[key].title}`;state.tourIndex++;if(state.tourIndex<tourRoute.length)tourTimer=setTimeout(nextTour,8000);else tourTimer=setTimeout(()=>{stopTour();toast('The house is yours. Keep exploring.');},8000);}
function startTour(){stopTour();state.tour=true;state.tourIndex=0;$('#tour-status').hidden=false;$('#tour-btn span').textContent='Exploring the house';nextTour();}
function openDialog(id){stopTour();cancelTransition();clearMovement();endLook();const d=$(id);if(!d.open)d.showModal();}
function anyDialog(){return !!$('dialog[open]');}
function setCutaway(enabled){state.cutaway=enabled;theatre.setCutaway(enabled);$('#cutaway-toggle').checked=enabled;if(enabled){stopTour();state.selected=null;theatre.setOccupiedSeat(null);setMode('orbit');setLocation('cutaway');transitionTo(info.cutaway.p,info.cutaway.t,info.cutaway.fov,1900);mapDirty=true;}else goView('overview');}
function renderMap(){
 const W=canvasMap.width,H=canvasMap.height;mc.clearRect(0,0,W,H);
 const projection=createPlanProjection(W,H,state.mode==='orbit'?camera.position:null),mapP=projection.project;
 state.mapProjection=projection;
 const path=(points,close=false)=>{mc.beginPath();points.forEach(([x,z],i)=>{const p=mapP(x,z);i?mc.lineTo(p.x,p.y):mc.moveTo(p.x,p.y);});if(close)mc.closePath();};
 path(floorPlanOutline(),true);mc.fillStyle='#b59c5f08';mc.fill();mc.strokeStyle='#a88f5d77';mc.lineWidth=1.4;mc.stroke();
 const stage=mapP(0,-8);mc.fillStyle='#a48d5f';mc.font='10px system-ui';mc.textAlign='center';mc.letterSpacing='1.2px';mc.fillText('STAGE',stage.x,stage.y);
 path([[-7.62,0],[7.62,0]]);mc.strokeStyle='#d0b77788';mc.lineWidth=2;mc.stroke();
 const pit=[];for(let i=0;i<=36;i++){const x=-ARCH.pit.halfWidth+i/36*2*ARCH.pit.halfWidth;pit.push([x,ARCH.pit.centreZ-(ARCH.pit.centreZ-ARCH.pit.edgeZ)*(x/ARCH.pit.halfWidth)**2]);}
 path(pit);mc.strokeStyle='#73674e77';mc.lineWidth=1;mc.stroke();
 if(state.mapLevel!=='main'){const front=[];for(let i=0;i<=64;i++){const x=-15.1+i/64*30.2;front.push([x,ARCH.tierFront(state.mapLevel,x)]);}path(front);mc.strokeStyle='#d0b77788';mc.stroke();}
 const ss=theatre.allSeats.filter(s=>s.level===state.mapLevel);
 for(const s of ss){const p=mapP(s.x,s.z),selected=s.level==='main'&&s.row==='F'&&[103,104].includes(s.number),current=state.selected===s;mc.fillStyle=selected?'#85d6bd':current?'#f5e4ad':'#aa8956';mc.globalAlpha=selected||current?1:.60;mc.beginPath();mc.arc(p.x,p.y,selected||current?3:Math.max(1.05,projection.scale*.16),0,Math.PI*2);mc.fill();}
 mc.globalAlpha=1;
 // This is the vertical projection of the camera, never its look target or a
 // ray/plane intersection. In this Y-up scene the floor's two axes are X/Z.
 const p=mapP(camera.position.x,camera.position.z);camera.getWorldDirection(forward);
 const ang=Math.atan2(forward.x,-forward.z);
 mc.save();mc.translate(p.x,p.y);mc.rotate(ang);mc.fillStyle='#f4efdf24';mc.beginPath();mc.moveTo(0,0);mc.arc(0,0,24,-Math.PI/2-.50,-Math.PI/2+.50);mc.closePath();mc.fill();mc.fillStyle='#f5f1e3';mc.strokeStyle='#1b1a15';mc.lineWidth=2;mc.beginPath();mc.arc(0,0,4.8,0,Math.PI*2);mc.fill();mc.stroke();mc.restore();
 mc.fillStyle='#827764';mc.font='9px system-ui';mc.letterSpacing='0px';mc.textAlign='left';mc.fillText('HOUSE LEFT',20,H-12);mc.textAlign='right';mc.fillText('HOUSE RIGHT',W-20,H-12);
 $('#map-position-note').textContent=state.mode==='orbit'&&!insideFlightRoom(camera.position)?'Plan projection · exterior view':'Plan projection · all heights';
 mapDirty=false;
}
function departView(){if(state.view==='free')return;state.selected=null;theatre.setOccupiedSeat(null);setLocation('free');mapDirty=true;}
function moveCamera(dt){
 if(anyDialog()||transition)return;
 const touchMoves=movementPad?.moves||new Set();
 const m={forward:keys.has('w')||keys.has('arrowup')||touchMoves.has('up'),back:keys.has('s')||keys.has('arrowdown')||touchMoves.has('down'),left:keys.has('a')||keys.has('arrowleft')||touchMoves.has('left'),right:keys.has('d')||keys.has('arrowright')||touchMoves.has('right'),rise:keys.has('e')||touchMoves.has('rise'),fall:keys.has('q')||touchMoves.has('fall')};
 if(!Object.values(m).some(Boolean)){state.moving=false;return;}
 if(state.mode!=='fly')setMode('fly');stopTour();departView();state.moving=true;$('.intro-panel').classList.add('collapsed');
 camera.getWorldDirection(forward);right.crossVectors(forward,camera.up).normalize();const step=state.speed*dt*(keys.has('shift')?3:1);
 motion.set(0,0,0).addScaledVector(forward,Number(m.forward)-Number(m.back)).addScaledVector(right,Number(m.right)-Number(m.left));motion.y+=Number(m.rise)-Number(m.fall);
 if(motion.lengthSq()>1)motion.normalize();motion.multiplyScalar(step);moveWithinRoom(camera.position,motion);mapDirty=true;
}
function pickSeat(x,y){
 const r=renderer.domElement.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);raycaster.setFromCamera(ndc,camera);
 const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
 // Keep interaction consistent with the local dissolve: a floor or chair that
 // has cleared from the view must not intercept the seat visible behind it.
 const solid=h=>!h.object.userData.balconyCrossing||theatre.crossing.opacityAt(h.point)>=.5;
 const hit=raycaster.intersectObjects(theatre.seatPickMeshes.filter(visible),false).find(h=>h.object.userData.seats[h.instanceId]&&solid(h));
 if(!hit)return null;
 const blocker=raycaster.intersectObjects(theatre.pickOccluders.filter(visible),false).find(solid);
 if(blocker&&blocker.distance<hit.distance-.06)return null;
 return hit.object.userData.seats[hit.instanceId];
}
function cancelTransition(){if(!transition)return;transition=null;controls.enabled=state.mode==='orbit';camera.getWorldDirection(forward);controls.target.copy(camera.position).addScaledVector(forward,15);}
function bindUI(){
 $$('.viewpoints button').forEach(b=>b.onclick=()=>goView(b.dataset.view));$('#myseats-btn').onclick=()=>goView('yours');$('#home').onclick=e=>{e.preventDefault();goView('overview');};
 $('#orbit-mode').onclick=()=>{stopTour();cancelTransition();if(state.selected)departView();setMode('orbit');};$('#fly-mode').onclick=()=>{stopTour();cancelTransition();setMode('fly',true);};
 $('#tour-btn').onclick=()=>state.tour?stopTour():startTour();$('#stop-tour').onclick=stopTour;
 $('#sources-btn').onclick=()=>openDialog('#references-dialog');$('#settings-btn').onclick=()=>openDialog('#settings-dialog');$('#help-btn').onclick=()=>openDialog('#help-dialog');
 $$('.close-dialog').forEach(b=>b.onclick=()=>b.closest('dialog').close());$$('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
 $('#fullscreen-btn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Use your browser’s full-screen command to expand the view.');}};
 $('#performance-toggle').onchange=e=>{state.performance=e.target.checked;theatre.setLighting(state.performance);};
 $('#curtain-toggle').onchange=e=>{state.curtain=e.target.checked;theatre.setCurtain(state.curtain);};
 $('#cutaway-toggle').onchange=e=>{setCutaway(e.target.checked);$('#settings-dialog').close();};
 $('#figures-toggle').onchange=e=>{theatre.setScaleFigures(e.target.checked);if(e.target.checked&&!state.curtain){state.curtain=true;theatre.setCurtain(true);$('#curtain-toggle').checked=true;}};
 $('#fov').oninput=e=>{camera.fov=Number(e.target.value);camera.updateProjectionMatrix();$('#fov-value').value=camera.fov+'°';};$('#speed').oninput=e=>{state.speed=Number(e.target.value);$('#speed-value').value=state.speed+' m/s';};
 $('#quality').onchange=e=>{manualQuality=true;setQuality(e.target.value);};
 $('#cinema-btn').onclick=()=>toggleCinema();$('#exit-cinema').onclick=()=>toggleCinema(false);
 $('#exposure').oninput=e=>{renderer.toneMappingExposure=Number(e.target.value);$('#exposure-value').value=Number(e.target.value).toFixed(2)+'×';};
 $('#reset-view').onclick=()=>{theatre.setLighting(false);theatre.setCurtain(false);theatre.setCutaway(false);theatre.setScaleFigures(false);state.performance=state.curtain=state.cutaway=false;$$('.switch-row input').forEach(e=>e.checked=false);renderer.toneMappingExposure=1.16;$('#exposure').value=1.16;$('#exposure-value').value='1.16×';state.speed=4;$('#speed').value=4;$('#speed-value').value='4 m/s';manualQuality=true;setQuality(safeMode||mobile||softwareRenderer?'light':'balanced');$('#quality').value=state.quality;$('#settings-dialog').close();goView('overview');};
 $('#map-level').onchange=e=>{state.mapLevel=e.target.value;mapDirty=true;};$('#map-collapse').onclick=()=>{const hidden=$('#map-body').hidden=!$('#map-body').hidden;$('#map-collapse').textContent=hidden?'+':'−';};
 $$('#seat-switch button').forEach(b=>b.onclick=()=>selectSeat(theatre.seats.find(s=>s.level==='main'&&s.row==='F'&&s.number===Number(b.dataset.seat))));
 canvasMap.addEventListener('click',e=>{const r=canvasMap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*canvasMap.width,y=(e.clientY-r.top)/r.height*canvasMap.height;const a=state.mapProjection;if(!a)return;let best=null,dist=Infinity;for(const s of theatre.allSeats.filter(s=>s.level===state.mapLevel)){const p=a.project(s.x,s.z),d=(p.x-x)**2+(p.y-y)**2;if(d<dist){dist=d;best=s;}}if(dist<100)selectSeat(best);});
 const cv=renderer.domElement;
 cv.addEventListener('pointerdown',e=>{
  if((e.button!==0&&e.button!==2)||(dragging&&e.pointerId!==lookPointerId))return;
  stopTour();cancelTransition();lookPointerId=e.pointerId;pointerStart={x:e.clientX,y:e.clientY};state.pointer={x:e.clientX,y:e.clientY};dragging=true;moveDistance=0;$('#seat-tooltip').hidden=true;
  if(state.mode==='fly'){if(e.cancelable)e.preventDefault();try{cv.setPointerCapture(e.pointerId);}catch{}}
 });
 cv.addEventListener('pointermove',e=>{
  if(dragging&&e.pointerId===lookPointerId&&state.pointer){
   if(e.pointerType==='mouse'&&e.buttons===0){endLook();return;}
   const dx=e.clientX-state.pointer.x,dy=e.clientY-state.pointer.y;moveDistance+=Math.abs(dx)+Math.abs(dy);if(state.mode==='orbit'&&moveDistance>6)departView();
   if(state.mode==='fly'){lookEuler.setFromQuaternion(camera.quaternion);lookEuler.y-=dx*.003;lookEuler.x=THREE.MathUtils.clamp(lookEuler.x-dy*.003,-Math.PI/2+.025,Math.PI/2-.025);camera.quaternion.setFromEuler(lookEuler);mapDirty=true;}state.pointer={x:e.clientX,y:e.clientY};
  }else if(!dragging&&!mobile&&!transition&&performance.now()-hoverTime>110){
   hoverTime=performance.now();const seat=pickSeat(e.clientX,e.clientY),tt=$('#seat-tooltip');
   if(seat){tt.innerHTML=seat.level==='box'?'Box level · representative chair<br><small>Click to sit here · approximate view</small>':`${levels[seat.level]} · ${seat.row}${seat.number}<br><small>Click to sit here · approximate view</small>`;tt.style.left=Math.min(innerWidth-230,e.clientX+16)+'px';tt.style.top=(e.clientY+17)+'px';tt.hidden=false;cv.style.cursor='pointer';}else{tt.hidden=true;cv.style.cursor=state.mode==='fly'?'grab':'default';}
  }
 });
 cv.addEventListener('pointerup',e=>{
  if(e.pointerId!==lookPointerId)return;
  const shouldPick=dragging&&moveDistance<6&&e.button===0;endLook();
  try{if(cv.hasPointerCapture(e.pointerId))cv.releasePointerCapture(e.pointerId);}catch{}
  if(shouldPick){const s=pickSeat(e.clientX,e.clientY);if(s)selectSeat(s);}
 });
 cv.addEventListener('pointercancel',e=>{if(e.pointerId===lookPointerId)endLook();});
 cv.addEventListener('lostpointercapture',e=>{if(e.pointerId===lookPointerId)endLook();});
 cv.addEventListener('pointerleave',e=>{$('#seat-tooltip').hidden=true;if(e.pointerId===lookPointerId&&!cv.hasPointerCapture(e.pointerId))endLook();});
 cv.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('pointerup',e=>{if(e.pointerId===lookPointerId)endLook();});
 window.addEventListener('pointercancel',e=>{if(e.pointerId===lookPointerId)endLook();});
 cv.addEventListener('wheel',e=>{stopTour();cancelTransition();if(state.mode==='fly'){e.preventDefault();departView();camera.getWorldDirection(forward);motion.copy(forward).multiplyScalar(-Math.sign(e.deltaY)*state.speed*.35);moveWithinRoom(camera.position,motion);mapDirty=true;}},{passive:false});
 window.addEventListener('keydown',e=>{
  if(anyDialog()||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
  const key=e.key.toLowerCase();if(['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(key)){e.preventDefault();cancelTransition();if(state.mode!=='fly'&&key!=='shift')setMode('fly');keys.add(key);if(e.shiftKey)keys.add('shift');}
  if(key==='escape'){stopTour();clearMovement();endLook();toggleCinema(false);}if(key==='h')openDialog('#help-dialog');if(key==='c')toggleCinema();if(key==='1')goView('overview');if(key==='3')goView('yours');
 });
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 const suspendInput=()=>{clearMovement();endLook();};window.addEventListener('blur',suspendInput);window.addEventListener('pagehide',suspendInput);document.addEventListener('freeze',suspendInput);
 movementPad=bindMovementPad($('#move-pad'),{canStart:()=>state.mode==='fly'&&!anyDialog(),onStart:()=>{stopTour();cancelTransition();}});
 // All existing controls remain; scene redraws are requested rather than continually submitted to the GPU.
 controls.addEventListener('change',()=>{mapDirty=true;renderDirty=true;});
 for(const event of ['click','input','change','wheel','pointerdown','pointerup','keydown','keyup'])document.addEventListener(event,()=>{renderDirty=true;},{passive:true,capture:true});
 window.addEventListener('resize',resize);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearMovement();endLook();stopTour();}last=performance.now();});
}
function toggleCinema(force){const enabled=typeof force==='boolean'?force:!document.body.classList.contains('cinema');document.body.classList.toggle('cinema',enabled);$('#cinema-btn').setAttribute('aria-pressed',String(enabled));$('#exit-cinema').hidden=!enabled;}
function reportRenderError(error) {
 renderStopped=true;clearTimeout(environmentTimer);
 window.dispatchEvent(new CustomEvent('lyric:render-error',{detail:error instanceof Error?error:new Error(String(error))}));
}
function queueEnvironment(){
 if(safeMode||state.quality==='light'||environmentState!=='not-started'||renderStopped)return;
 environmentState='scheduled';
 environmentTimer=setTimeout(async()=>{
  if(renderStopped||state.quality==='light'){environmentState='not-started';return;}
  // Do not change the renderer's state while the animation loop is rendering.
  capturing=true;environmentState='capturing';
  try{await renderSystem.captureEnvironment(theatre);environmentState='ready';}
  catch(error){environmentState='unavailable';console.warn('Lyric reflection probe unavailable; retaining direct lighting.',error);}
  finally{capturing=false;renderDirty=true;}
 },1800);
}
function setQuality(q){
 if(!['light','balanced','high'].includes(q))return;
 if(q==='light'&&environmentState==='scheduled'){clearTimeout(environmentTimer);environmentState='not-started';}
 state.quality=q;const ratio=q==='high'?Math.min(devicePixelRatio,2):q==='light'?1:Math.min(devicePixelRatio,1.5);
 renderer.setPixelRatio(ratio);renderSystem.setQuality(q);theatre.lighting.setQuality(q);renderSystem.invalidateShadows();resize();
 renderDirty=true;if(q!=='light')queueEnvironment();
}
function resize(){
 const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);
 renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
 if(state.quality!=='light')renderSystem.resize(w,h);
 renderDirty=true;mapDirty=true;
}
function drawFrame(){
 const start=performance.now();
 if(state.quality==='light')renderer.render(scene,camera);else composer.render();
 lastFrameMs=performance.now()-start;renderedFrames++;
}
async function completeFirstFrame(){
 // Three r170 uses WebGL2. The fence proves queued rendering work completed,
 // rather than trusting that WebGLRenderer.render merely submitted it.
 const gl=renderer.getContext(),sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
 if(!sync)throw new Error('Could not create the first-frame GPU fence.');
 const start=performance.now();gl.flush();
 try{
  for(;;){
   if(gl.isContextLost())throw new Error('WebGL context lost during startup.');
   const status=gl.clientWaitSync(sync,0,0);
   if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return;
   if(status===gl.WAIT_FAILED||performance.now()-start>35000)throw new Error('The first rendered frame did not complete on the GPU.');
   await new Promise(resolve=>setTimeout(resolve,50));
  }
 }finally{gl.deleteSync(sync);}
}
function animate(t){
 if(renderStopped)return;
 if(document.hidden){requestAnimationFrame(animate);return;}
 const dt=Math.min((t-last)/1000,.045)||.016;last=t;
 try{
  if(transition){const a=transition,r=a.duration===0?1:Math.min(1,(t-a.start)/a.duration),u=r<.5?4*r*r*r:1-Math.pow(-2*r+2,3)/2;if(a.flightPath)a.flightPath.sample(u,camera.position);else camera.position.lerpVectors(a.p0,a.p1,u);camera.quaternion.slerpQuaternions(a.q0,a.q1,u);camera.fov=THREE.MathUtils.lerp(a.fov0,a.fov1,u);camera.updateProjectionMatrix();controls.target.lerpVectors(a.target0,a.target1,u);mapDirty=true;if(r===1){transition=null;if(state.mode==='fly')constrainFlightPosition(camera.position);controls.enabled=state.mode==='orbit';if(state.mode==='orbit')controls.update();}}
  else if(state.mode==='orbit')controls.update();
  moveCamera(dt);
  if(theatre.update(dt)){renderSystem.invalidateShadows();renderDirty=true;}
  const previousCrossing=renderSystem.ao.blendIntensity;
  const crossingStrength=theatre.crossing.update(camera,dt);renderSystem.ao.blendIntensity=.58*(1-.7*crossingStrength);
  if(Math.abs(previousCrossing-renderSystem.ao.blendIntensity)>1e-8)renderDirty=true;
  if(state.tour)$('#tour-progress').style.width=Math.min(100,(t-state.tourStart)/80)+'%';
  if(mapDirty||state.moving){renderDirty=true;renderMap();}
  if(renderDirty&&!capturing){drawFrame();renderDirty=false;}
  frame++;requestAnimationFrame(animate);
 }catch(error){reportRenderError(error);}
}
export async function boot(){
 renderer=new THREE.WebGLRenderer({antialias:!safeMode&&!mobile,powerPreference:safeMode?'default':'high-performance',alpha:false});
 renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);viewport.appendChild(renderer.domElement);
 const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
 const rendererName=debug?String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)):'';
 softwareRenderer=/swiftshader|llvmpipe|software|softpipe|lavapipe|basic render/i.test(rendererName);
 renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();reportRenderError(new Error('WebGL context lost. Retry or use Lightweight mode.'));});
 renderer.debug.onShaderError=(context,program,vs,fs)=>{throw new Error('Shader link failed: '+[context.getProgramInfoLog(program),context.getShaderInfoLog(vs),context.getShaderInfoLog(fs)].filter(Boolean).join(' ').slice(0,500));};
 scene=new THREE.Scene();scene.background=new THREE.Color(0x151310);scene.fog=new THREE.FogExp2(0x261d18,.0022);
 camera=new THREE.PerspectiveCamera(info.overview.fov,innerWidth/innerHeight,.08,180);camera.position.set(...info.overview.p);camera.lookAt(...info.overview.t);
 controls=new OrbitControls(camera,renderer.domElement);controls.target.set(...info.overview.t);controls.enableDamping=true;controls.dampingFactor=.065;controls.minDistance=.6;controls.maxDistance=100;controls.maxPolarAngle=Math.PI-.08;controls.minPolarAngle=.08;controls.rotateSpeed=.5;controls.zoomSpeed=.6;controls.panSpeed=.65;
 renderSystem=createRendering(renderer,scene,camera);composer=renderSystem.composer;
 $('#load-status').textContent='Weaving velvet, polishing walnut, and gilding the house…';
 theatre=await buildTheatre(scene,{renderer});theatre.crossing.patchNormalMaterial(renderSystem.ao.normalMaterial);bindUI();
 // Complete the entire original geometry and all textures, but do not block
 // the first visible frame on a six-face reflection capture or postprocessing.
 setQuality('light');$('#quality').value='light';
 $('#load-status').textContent='Rendering the first frame…';
 theatre.crossing.update(camera,0);renderMap();
 const start=performance.now();drawFrame();
 if(!renderer.info.render.calls||!renderer.info.render.triangles)throw new Error('The auditorium did not submit visible geometry.');
 await completeFirstFrame();
 if(renderStopped)throw new Error('WebGL stopped during startup.');
 firstFrameMs=performance.now()-start;renderDirty=false;last=performance.now();
 window.lyricExplorer={getInfo:()=>({ready:!renderStopped,view:state.view,mode:state.mode,quality:state.quality,selected:state.selected?(state.selected.level==='box'?'box/representative-chair':`${state.selected.level}/${state.selected.row}/${state.selected.number}`):null,camera:camera.position.toArray(),insideRoom:insideFlightRoom(camera.position),heldDirections:[...(movementPad?.moves||[])],mapPosition:state.mapProjection?.project(camera.position.x,camera.position.z),crossing:theatre.crossing.getInfo(),numberedSeats:theatre.seats.length,flooring:theatre.floorDiagnostics,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,renderedFrames,firstFrameMs,lastFrameMs,softwareRenderer,environmentState,transitioning:!!transition}),version:'5.3.0-flooring'};
 $('#load-status').textContent='Auditorium ready';
 requestAnimationFrame(animate);
 // Only auto-upgrade a responsive desktop renderer. Explicit quality controls
 // remain available on every device; ?safe=1 suppresses the reflection capture.
 if(!safeMode&&!mobile&&!softwareRenderer&&rendererName&&firstFrameMs<2000){
  setTimeout(()=>{if(!manualQuality&&!renderStopped&&!document.hidden&&state.quality==='light'&&!state.moving&&!transition){setQuality('balanced');$('#quality').value='balanced';}},1500);
 }
}
