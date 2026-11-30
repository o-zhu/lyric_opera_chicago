/** Gallery circulation is inferred from continuous empty corridors between
 * chart-derived chairs. A row's nth gap is never an aisle identity: wheelchair
 * openings and rear cross-aisles change the number of gaps between rows. */
export const AISLE = Object.freeze({
  gapMin: .90, gapMax: 2.18, linkDrift: .48,
  railHeight: .94, railRadius: .024, clearance: .13,
  chairHalfWidth: .29, chairFront: -.34, chairBack: .35,
});

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function pointSegmentDistance(p,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;
 const t=l?clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/l,0,1):0;
 return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
}
function pointRectDistance(p){return Math.hypot(Math.max(Math.abs(p.x)-AISLE.chairHalfWidth,0),Math.max(AISLE.chairFront-p.z,0,p.z-AISLE.chairBack));}
function segmentIntersectsRect(a,b){
 let lo=0,hi=1;
 for(const [key,min,max] of [['x',-AISLE.chairHalfWidth,AISLE.chairHalfWidth],['z',AISLE.chairFront,AISLE.chairBack]]){
  const d=b[key]-a[key];
  if(Math.abs(d)<1e-12){if(a[key]<min||a[key]>max)return false;continue;}
  let t0=(min-a[key])/d,t1=(max-a[key])/d;if(t0>t1)[t0,t1]=[t1,t0];
  lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(lo>hi)return false;
 }
 return true;
}
/** Exact planar separation from a segment to a conservative rotated chair
 * footprint, including arms and exposed aisle standards. Height is deliberately
 * ignored: a rail may not pass over/through any chair merely because it is high. */
export function seatSegmentClearance(start,end,seat){
 const angle=seat.angle||0,c=Math.cos(angle),s=Math.sin(angle);
 const local=p=>{const x=p.x-seat.x,z=p.z-seat.z;return {x:c*x-s*z,z:s*x+c*z};};
 const a=local(start),b=local(end);if(segmentIntersectsRect(a,b))return 0;
 let d=Math.min(pointRectDistance(a),pointRectDistance(b));
 for(const x of [-AISLE.chairHalfWidth,AISLE.chairHalfWidth])for(const z of [AISLE.chairFront,AISLE.chairBack])d=Math.min(d,pointSegmentDistance({x,z},a,b));
 return d;
}
export function segmentClearance(start,end,seats){
 let d=Infinity;
 for(const seat of seats){
  // Exact tests are needed only near the segment's expanded plan bounds.
  if(seat.x<Math.min(start.x,end.x)-1||seat.x>Math.max(start.x,end.x)+1||seat.z<Math.min(start.z,end.z)-1||seat.z>Math.max(start.z,end.z)+1)continue;
  d=Math.min(d,seatSegmentClearance(start,end,seat));
 }
 return d;
}

export function galleryAisles(seats,level){
 const ss=seats.filter(s=>s.level===level),rows=new Map(),paths=[],rejected=[],landings=[];
 for(const s of ss){if(!rows.has(s.rowIndex))rows.set(s.rowIndex,[]);rows.get(s.rowIndex).push(s);}
 let active=[];
 for(const [row,rowSeats] of [...rows].sort((a,b)=>a[0]-b[0])){
  rowSeats.sort((a,b)=>a.x-b.x);const gaps=[];
  for(let i=1;i<rowSeats.length;i++){
   const a=rowSeats[i-1],b=rowSeats[i],width=b.x-a.x;
   if(width<AISLE.gapMin)continue;
   const node={x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,row,width,left:a.x+AISLE.chairHalfWidth,right:b.x-AISLE.chairHalfWidth};
   if(width>AISLE.gapMax){landings.push(node);continue;}
   if(segmentClearance(node,node,ss)<AISLE.clearance+AISLE.railRadius){rejected.push({...node,reason:'chair-clearance'});continue;}
   gaps.push(node);
  }
  // Match nearest geometrically compatible neighbours, rather than sorted
  // ordinal. A broad landing or missing row deliberately terminates a run.
  const matches=[];
  for(const path of active){const a=path.nodes.at(-1);if(a.row!==row-1)continue;
   for(const b of gaps){const drift=Math.abs(b.x-a.x),dz=b.z-a.z;
    if(drift>AISLE.linkDrift||dz<.28||dz>1.18)continue;
    if(Math.min(a.right,b.right)-Math.max(a.left,b.left)<.30)continue;
    const clearance=segmentClearance(a,b,ss);
    if(clearance<AISLE.clearance+AISLE.railRadius)continue;
    matches.push({path,node:b,cost:drift+Math.abs(dz-.8)*.2,clearance});
   }
  }
  matches.sort((a,b)=>a.cost-b.cost);const usedPaths=new Set(),usedNodes=new Set();
  for(const m of matches)if(!usedPaths.has(m.path)&&!usedNodes.has(m.node)){m.path.nodes.push(m.node);m.path.minClearance=Math.min(m.path.minClearance,m.clearance);usedPaths.add(m.path);usedNodes.add(m.node);}
  const next=[...usedPaths];
  for(const node of gaps)if(!usedNodes.has(node)){const path={id:`${level}-aisle-${paths.length+1}`,level,nodes:[node],minClearance:segmentClearance(node,node,ss)};paths.push(path);next.push(path);}
  active=next;
 }
 const continuous=paths.filter(p=>p.nodes.length>=2);
 return {level,paths:continuous,landings,rejected,isolated:paths.filter(p=>p.nodes.length<2),minimumClearance:Math.min(...continuous.map(p=>p.minClearance))};
}

/** Straight, finite segments stay within the proven corridor. Extended ends
 * are individually checked and shortened if a neighbouring row closes it. */
export function railSegments(path,seats){
 const points=path.nodes.map(n=>({x:n.x,y:n.y+AISLE.railHeight,z:n.z}));
 const extend=(a,b,amount)=>{const d=Math.hypot(b.x-a.x,b.z-a.z);return {x:a.x+(a.x-b.x)/d*amount,y:a.y,z:a.z+(a.z-b.z)/d*amount};};
 for(const side of ['front','back']){
  const front=side==='front',a=front?points[0]:points.at(-1),b=front?points[1]:points.at(-2),e=extend(a,b,.18);
  if(segmentClearance(a,e,seats)>=AISLE.clearance+AISLE.railRadius){if(front)points.unshift(e);else points.push(e);}
 }
 return points.slice(1).map((b,i)=>({a:points[i],b,kind:'rail',pathId:path.id}));
}

/** One intermediate tread halves each row rise. Its outline is checked in
 * plan against the same rotated chair envelopes as the rail, so the carpeted
 * step cannot spread sideways into a neighboring seat block. */
export function stairTreads(path,seats,step,rowCurves){
 const result=[];
 for(let i=1;i<path.nodes.length;i++){
  const a=path.nodes[i-1],b=path.nodes[i],x=(a.x+b.x)/2;
  const boundary=xx=>(rowCurves[a.row](xx)+rowCurves[b.row](xx))/2;
  const angle=-Math.atan((boundary(x+.01)-boundary(x-.01))/.02);
  const depth=.245,z=boundary(x)-depth/2-.006,y=b.y-step*.25;
  const c=Math.cos(angle),s=Math.sin(angle),minGap=Math.min(a.width,b.width);
  let width=Math.min(.88,minGap-.68),footprint,clearance;
  do {
   footprint=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:x+c*u*width/2+s*v*depth/2,z:z-s*u*width/2+c*v*depth/2}));
   clearance=Math.min(...footprint.map((p,j)=>segmentClearance(p,footprint[(j+1)%4],seats)));
   if(clearance>=.025)break;
   width-=.025;
  }while(width>=.40);
  if(width<.40||clearance<.025)continue;
  result.push({x,y,z,width,depth,height:step/2,angle,footprint,clearance,row:b.row,pathId:path.id});
 }
 return result;
}
