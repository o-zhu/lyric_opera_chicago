import { ARCH } from './architecture.js';

// Navigation follows the visible outer shell. Internal gallery decks deliberately
// remain traversable: the renderer handles their near-camera fade separately.
export const FLIGHT_CLEARANCE = .28;
export const PLAN_BOUNDS = Object.freeze({ minX:-17, maxX:17, minZ:-19.25, maxZ:49.75 });
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const FLIGHT_FRONT=-18.15, FLIGHT_REAR=48.92;
function rawHalfWidth(z) {
 if(z<0)return 15.65;
 if(z<7)return lerp(ARCH.proscenium.innerX,ARCH.proscenium.outerX,z/7);
 return ARCH.wallX(z);
}
function rawCeiling(z) {
 if(z<0)return 15.75;
 if(z<7)return lerp(ARCH.proscenium.innerTop,ARCH.proscenium.outerTop,z/7);
 return ARCH.ceilingY(z);
}
function rawFloor(x,z) {
 if(z<.70)return ARCH.proscenium.innerBottom;
 const pitFront=ARCH.pit.centreZ-(ARCH.pit.centreZ-ARCH.pit.edgeZ)*(x/ARCH.pit.halfWidth)**2;
 if(Math.abs(x)<ARCH.pit.halfWidth&&z<pitFront)return ARCH.pit.floorY;
 return ARCH.floorY(z);
}
export function flightEnvelope(x,z) {
 // Sampling either side reserves clearance at the vertical edges of the
 // stepped ceiling and at the stage portal, as well as along their surfaces.
 const r=FLIGHT_CLEARANCE;
 const halfWidth=Math.min(rawHalfWidth(z-r),rawHalfWidth(z),rawHalfWidth(z+r))-r;
 const ceiling=Math.min(rawCeiling(z-r),rawCeiling(z),rawCeiling(z+r))-r;
 const floor=Math.max(rawFloor(x,z-r),rawFloor(x,z),rawFloor(x,z+r),rawFloor(x-r,z),rawFloor(x+r,z))+r;
 return {halfWidth,floor,ceiling,front:FLIGHT_FRONT,rear:FLIGHT_REAR};
}
export function insideFlightRoom(p,epsilon=1e-7) {
 if(!Number.isFinite(p.x+p.y+p.z))return false;
 const e=flightEnvelope(p.x,p.z);
 return p.z>=e.front-epsilon&&p.z<=e.rear+epsilon&&Math.abs(p.x)<=e.halfWidth+epsilon&&p.y>=e.floor-epsilon&&p.y<=e.ceiling+epsilon;
}
export function constrainFlightPosition(p) {
 p.z=clamp(Number.isFinite(p.z)?p.z:22,FLIGHT_FRONT,FLIGHT_REAR);
 let e=flightEnvelope(Number.isFinite(p.x)?p.x:0,p.z);
 p.x=clamp(Number.isFinite(p.x)?p.x:0,-e.halfWidth,e.halfWidth);
 e=flightEnvelope(p.x,p.z);
 p.y=clamp(Number.isFinite(p.y)?p.y:2,e.floor,e.ceiling);
 return p;
}

/** Swept, sliding movement: never project a high camera down through a ceiling
 * step. Small substeps and a bisection against the new section stop at its
 * vertical face, while the other movement components remain usable. */
export function moveWithinRoom(p,delta) {
 constrainFlightPosition(p);
 if(!Number.isFinite(delta.x+delta.y+delta.z))return p;
 const n=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y,delta.z)/.10));
 const dx=delta.x/n,dy=delta.y/n,dz=delta.z/n;
 for(let i=0;i<n;i++){
  let e=flightEnvelope(p.x,p.z);
  p.y=clamp(p.y+dy,e.floor,e.ceiling);
  const nextX=clamp(p.x+dx,-e.halfWidth,e.halfWidth);
  if(p.y<flightEnvelope(nextX,p.z).floor-.045){
   let a=p.x,b=nextX;for(let k=0;k<18;k++){const m=(a+b)/2;if(p.y>=flightEnvelope(m,p.z).floor-.045)a=m;else b=m;}p.x=a;
  }else p.x=nextX;
  e=flightEnvelope(p.x,p.z);p.y=Math.max(p.y,e.floor);
  const target=clamp(p.z+dz,FLIGHT_FRONT,FLIGHT_REAR);
  const fits=z=>{
   const q=flightEnvelope(p.x,z);
   // Smoothly follow a sloping wall or floor, but do not jump through an
   // abrupt portal, pit lip, or lower ceiling just because Z changed.
   return p.y<=q.ceiling+1e-8&&p.y>=q.floor-.045&&Math.abs(p.x)<=q.halfWidth+.065;
  };
  let z=target;
  if(!fits(target)){
   let a=p.z,b=target;
   for(let k=0;k<18;k++){const mid=(a+b)/2;if(fits(mid))a=mid;else b=mid;}
   z=a;
  }
  p.z=z;e=flightEnvelope(p.x,p.z);
  p.x=clamp(p.x,-e.halfWidth,e.halfWidth);
  e=flightEnvelope(p.x,p.z);p.y=clamp(p.y,e.floor,e.ceiling);
 }
 return p;
}

/** A single orthographic plan transform. Height and seating level are never
 * inputs. An external Orbit/cutaway camera only expands the map to keep its
 * true position visible; free flight always uses the identical fixed extent. */
export function createPlanProjection(width,height,externalPosition=null) {
 const bounds={...PLAN_BOUNDS};
 if(externalPosition){
  const p=externalPosition;
  bounds.minX=Math.min(bounds.minX,p.x-2);bounds.maxX=Math.max(bounds.maxX,p.x+2);
  bounds.minZ=Math.min(bounds.minZ,p.z-2);bounds.maxZ=Math.max(bounds.maxZ,p.z+2);
 }
 const padding={top:32,right:25,bottom:30,left:25};
 const scale=Math.min((width-padding.left-padding.right)/(bounds.maxX-bounds.minX),(height-padding.top-padding.bottom)/(bounds.maxZ-bounds.minZ));
 const ox=(width-scale*(bounds.maxX-bounds.minX))/2-scale*bounds.minX;
 const oy=padding.top+((height-padding.top-padding.bottom)-scale*(bounds.maxZ-bounds.minZ))/2-scale*bounds.minZ;
 return {bounds,scale,project:(x,z)=>({x:ox+x*scale,y:oy+z*scale}),unproject:(x,y)=>({x:(x-ox)/scale,z:(y-oy)/scale})};
}
export function floorPlanOutline() {
 const outline=[[-15.9,-18.7],[15.9,-18.7],[15.9,0],[ARCH.proscenium.innerX,0],[ARCH.proscenium.outerX,7]];
 for(const b of ARCH.bays)outline.push([b.halfWidth1,b.z1]);
 outline.push([16,ARCH.roomRearZ],[-16,ARCH.roomRearZ]);
 for(const b of [...ARCH.bays].reverse())outline.push([-b.halfWidth0,b.z0]);
 outline.push([-ARCH.proscenium.innerX,0],[-15.9,0]);
 return outline;
}

const copyPoint=p=>({x:p.x,y:p.y,z:p.z});
const pointDistance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
function interpolatePoint(a,b,t,out={}) {out.x=lerp(a.x,b.x,t);out.y=lerp(a.y,b.y,t);out.z=lerp(a.z,b.z,t);return out;}

/** Validate both sides of every piecewise envelope change, in addition to a
 * dense sample. Within each resulting interval the walls/ceiling are affine
 * and the lower boundary is a convex quadratic, so a linear camera segment
 * cannot cross them unnoticed between the boundary samples. */
function safeFlightSegment(a,b) {
 const dx=b.x-a.x,dz=b.z-a.z,r=FLIGHT_CLEARANCE,knots=[0,1],p={};
 const add=t=>{if(Number.isFinite(t)&&t>0&&t<1)knots.push(t);};
 if(Math.abs(dz)>1e-12){
  const changes=new Set([0,.7,6.1,7,...ARCH.bays.flatMap(b=>[b.z0,b.z1])]);
  for(const z of changes)for(const offset of [-r,0,r])add((z-offset-a.z)/dz);
 }
 if(Math.abs(dx)>1e-12)for(const side of [-1,1])for(const offset of [-r,0,r])add((side*ARCH.pit.halfWidth-offset-a.x)/dx);
 // Each of the five floor-clearance samples can cross the curved pit lip.
 const curvature=(ARCH.pit.centreZ-ARCH.pit.edgeZ)/(ARCH.pit.halfWidth**2);
 for(const [ox,oz] of [[0,-r],[0,0],[0,r],[-r,0],[r,0]]){
  const x=a.x+ox,A=curvature*dx*dx,B=dz+2*curvature*x*dx,C=a.z+oz-ARCH.pit.centreZ+curvature*x*x;
  if(Math.abs(A)<1e-12){if(Math.abs(B)>1e-12)add(-C/B);}
  else{
   const discriminant=B*B-4*A*C;
   if(discriminant>=0){const d=Math.sqrt(discriminant);add((-B-d)/(2*A));add((-B+d)/(2*A));}
  }
 }
 const intervals=Math.max(1,Math.ceil(pointDistance(a,b)/.08));
 for(let i=1;i<intervals;i++)knots.push(i/intervals);
 knots.sort((a,b)=>a-b);
 for(let i=0;i<knots.length;i++){
  const t=knots[i];
  if(!insideFlightRoom(interpolatePoint(a,b,t,p)))return false;
  if(i&&t-knots[i-1]>1e-12){
   const previous=knots[i-1],epsilon=Math.min(1e-8,(t-previous)*.1);
   for(const u of [previous+epsilon,(previous+t)*.5,t-epsilon])if(!insideFlightRoom(interpolatePoint(a,b,u,p)))return false;
  }
 }
 return true;
}

function compactWaypoints(points) {
 const result=[];
 for(const p of points)if(!result.length||pointDistance(result.at(-1),p)>1e-7)result.push(copyPoint(p));
 for(let i=1;i<result.length-1;){
  const a=result[i-1],b=result[i],c=result[i+1],ab=pointDistance(a,b),bc=pointDistance(b,c);
  const dot=((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)+(b.z-a.z)*(c.z-b.z))/(ab*bc);
  if(dot>1-1e-10)result.splice(i,1);else i++;
 }
 return result;
}
function quadraticPoint(a,b,c,t,out={}) {
 const v=1-t;out.x=v*v*a.x+2*v*t*b.x+t*t*c.x;out.y=v*v*a.y+2*v*t*b.y+t*t*c.y;out.z=v*v*a.z+2*v*t*b.z+t*t*c.z;return out;
}
function createTransitionSampler(waypoints,direct) {
 const segments=[];
 const line=(a,b)=>{const length=pointDistance(a,b);if(length>1e-9)segments.push({kind:'line',a:copyPoint(a),b:copyPoint(b),length});};
 let previous=waypoints[0];
 for(let i=1;i<waypoints.length-1;i++){
  const a=waypoints[i-1],b=waypoints[i],c=waypoints[i+1],incoming=pointDistance(a,b),outgoing=pointDistance(b,c);
  // All corners are within the globally safe height band. A 0.6 m cut is
  // smaller than its 0.8 m floor/ceiling margin and far inside the portal.
  const cut=Math.min(.6,incoming*.28,outgoing*.28);
  const entry=interpolatePoint(b,a,cut/incoming),exit=interpolatePoint(b,c,cut/outgoing);
  line(previous,entry);
  const lengths=[0];let last=entry,length=0;
  for(let j=1;j<=32;j++){const point=quadraticPoint(entry,b,exit,j/32);length+=pointDistance(last,point);lengths.push(length);last=point;}
  segments.push({kind:'curve',a:entry,b:copyPoint(b),c:exit,length,lengths});previous=exit;
 }
 line(previous,waypoints.at(-1));
 let length=0;for(const segment of segments){segment.start=length;length+=segment.length;segment.end=length;}
 return {
  direct,length,waypoints:waypoints.map(copyPoint),
  sample(t,out={}) {
   const u=clamp(Number.isFinite(t)?t:0,0,1);
   if(u<=0||!segments.length)return Object.assign(out,waypoints[0]);
   if(u>=1)return Object.assign(out,waypoints.at(-1));
   const distance=u*length,segment=segments.find(s=>distance<=s.end)||segments.at(-1),local=clamp(distance-segment.start,0,segment.length);
   if(segment.kind==='line')return interpolatePoint(segment.a,segment.b,local/segment.length,out);
   const lengths=segment.lengths;let j=1;while(j<lengths.length-1&&lengths[j]<local)j++;
   const fraction=(local-lengths[j-1])/(lengths[j]-lengths[j-1]);
   return quadraticPoint(segment.a,segment.b,segment.c,(j-1+fraction)/(lengths.length-1),out);
  }
 };
}

/** Build a continuous preset move that stays inside the outer room at every
 * point, including when it is cancelled. The returned sampler accepts a plain
 * object or a THREE.Vector3 as its output without allocating per animation tick.
 * Most preset changes use the original straight path. Difficult ceiling/pit/
 * backstage moves first enter a safe height band and, when needed, the centre
 * aisle through the stage portal. Internal balcony slabs remain traversable. */
export function createFlightTransitionPath(start,end) {
 const a=constrainFlightPosition(copyPoint(start)),b=constrainFlightPosition(copyPoint(end));
 if(safeFlightSegment(a,b))return createTransitionSampler([a,b],true);
 const highestFloor=Math.max(ARCH.proscenium.innerBottom,ARCH.floorY(FLIGHT_REAR+FLIGHT_CLEARANCE))+FLIGHT_CLEARANCE;
 const lowestCeiling=Math.min(rawCeiling(-1),ARCH.proscenium.innerTop,...ARCH.bays.map(b=>b.ceilingY))-FLIGHT_CLEARANCE;
 const commonY=clamp((a.y+b.y)/2,highestFloor+.8,lowestCeiling-.8);
 const aa={x:a.x,y:commonY,z:a.z},bb={x:b.x,y:commonY,z:b.z};
 const points=safeFlightSegment(aa,bb)?[a,aa,bb,b]:[a,aa,{x:0,y:commonY,z:a.z},{x:0,y:commonY,z:b.z},bb,b];
 return createTransitionSampler(compactWaypoints(points),false);
}
