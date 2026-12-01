import * as THREE from 'three';
import { FLOOR } from './architecture.js';

// The painted-concrete and carpet regions are FINISHES on one physical deck,
// never a second sheet of triangles just above it. World coordinates are metres.
export const MAIN_FLOOR_OFFSET=-.060;
export const MAIN_SEAT_OFFSET=-.055;
const BOUNDS={main:[-16.5,16.5,3,44],first:[-16.5,16.5,26,49],upper:[-16.5,16.5,27,49]};
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function floorRegions(seats,level,fitRow){
 const byRow=new Map();
 for(const s of seats)if(s.level===level){
  if(!byRow.has(s.rowIndex))byRow.set(s.rowIndex,[]);
  byRow.get(s.rowIndex).push(s);
 }
 const rowIds=[...byRow.keys()].sort((a,b)=>a-b),curves=new Map(),blocks=new Map();
 for(const row of rowIds){
  const list=byRow.get(row).sort((a,b)=>a.x-b.x);
  curves.set(row,list.length>3?fitRow(list):()=>list[0].z);
  const out=[];let block=[];
  for(const s of list){if(block.length&&s.x-block.at(-1).x>.76){out.push(block);block=[];}block.push(s);}
  if(block.length)out.push(block);blocks.set(row,out);
 }
 const bounds=b=>[b[0].x-.275,b.at(-1).x+.275];
 const adjacent=(b,r,n)=>{
  if(!curves.has(n))return null;
  const a=bounds(b),mid=(a[0]+a[1])/2;
  // Keep broad cross aisles and discontinuous/wheelchair openings carpeted.
  if(Math.abs(curves.get(r)(mid)-curves.get(n)(mid))>1.45)return null;
  return blocks.get(n).find(c=>{const d=bounds(c);return Math.abs(a[0]-d[0])<.58&&Math.abs(a[1]-d[1])<.58;})||null;
 };
 const regions=[];
 for(const row of rowIds)for(const block of blocks.get(row)){
  const a=bounds(block),current=curves.get(row),previous=curves.get(row-1),next=curves.get(row+1);
  const pb=adjacent(block,row,row-1),nb=adjacent(block,row,row+1);
  const edges=[pb?bounds(pb).map((v,i)=>(v+a[i])*.5):a,nb?bounds(nb).map((v,i)=>(v+a[i])*.5):a];
  const steps=Math.max(2,Math.ceil((a[1]-a[0])/.12)),front=[],back=[];
  for(let j=0;j<=steps;j++){
   for(let side=0;side<2;side++){
    const x=lerp(edges[side][0],edges[side][1],j/steps),z=current(x);
    const depth=side?(next?clamp((next(x)-z)*.5,.20,.50):.40):(previous?clamp((z-previous(x))*.5,.20,.48):.40);
    // Corresponding rows meet at their shared midpoint; overlap a centimetre
    // only in the PAINT mask, to eliminate antialias seams without new geometry.
    const extension=(side?nb:pb)?.length? .012:0;
    (side?back:front).push([x,z+(side?1:-1)*(depth+extension)]);
   }
  }
  regions.push({row,points:[...front,...back.reverse()]});
 }
 return regions;
}

// Fit a thin mounting plate to the main-floor rake, but keep the chair upright.
// The modest embed is intentional, hiding the plate's underside and preventing
// coplanar faces. Gallery treads are flat. Matrix acts in the unrotated seat frame.
export function floorSlope(z){return (FLOOR(z+.30)-FLOOR(z-.30))/.60;}
export function floorMountMatrix(seat,width=1){
 if(seat.level!=='main')return new THREE.Matrix4().makeTranslation(0,-.002,0);
 const slope=floorSlope(seat.z),angle=seat.angle||0;
 return new THREE.Matrix4().set(1,0,0,0,
  -slope*Math.sin(angle)*width,1,slope*Math.cos(angle),MAIN_FLOOR_OFFSET-MAIN_SEAT_OFFSET-.003,
  0,0,1,0,0,0,0,1);
}

function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function pattern(ctx,material,role,dx,dy){
 const tile=canvas(dx,dy),c=tile.getContext('2d',{alpha:false});
 if(role==='map'){
  c.drawImage(material.map.image,0,0,dx,dy);
  c.globalCompositeOperation='multiply';c.fillStyle='#'+material.color.getHexString();c.fillRect(0,0,dx,dy);
 }else{
  // Preserve fabric/plaster grain, attenuating concrete to a very shallow relief.
  c.fillStyle='rgb(128,128,255)';c.fillRect(0,0,dx,dy);
  c.globalAlpha=material===null?1:Math.min(1,material.normalScale.x/.50);
  c.drawImage(material.normalMap.image,0,0,dx,dy);
 }
 const p=ctx.createPattern(tile,'repeat');if(!p)throw Error('Floor texture pattern unavailable');return p;
}
function atlas(M,regions,bounds,w,h,role){
 const image=canvas(w,h),ctx=image.getContext('2d',{alpha:false}),[x0,x1,z0,z1]=bounds;
 const dx=Math.max(8,Math.round(w*.52/(x1-x0))),dy=Math.max(8,Math.round(h*.52/(z1-z0)));
 ctx.fillStyle=pattern(ctx,M.carpet,role,dx,dy);ctx.fillRect(0,0,w,h);
 // One nonzero-winding fill unions all blocks: no individual row decals and
 // no repeated antialiasing at touching row boundaries.
 ctx.beginPath();
 for(const {points} of regions){for(let i=0;i<points.length;i++){const [x,z]=points[i],u=(x-x0)/(x1-x0)*w,v=(z1-z)/(z1-z0)*h;if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);}ctx.closePath();}
 ctx.fillStyle=pattern(ctx,M.concrete,role,dx,dy);ctx.fill('nonzero');
 const t=new THREE.CanvasTexture(image);
 t.colorSpace=role==='map'?THREE.SRGBColorSpace:THREE.NoColorSpace;
 t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
 t.anisotropy=M.carpet.map.anisotropy;t.generateMipmaps=true;
 return t;
}
function tiledCarpet(source,repeat,name,worldUV=false){
 const m=source.clone();m.name=name;
 for(const key of ['map','normalMap','roughnessMap'])if(m[key]){
  m[key]=m[key].clone();m[key].repeat.set(...repeat);m[key].needsUpdate=true;
 }
 m.userData={...m.userData,floorWorldUV:worldUV};return m;
}
export function createFloorFinishes(M,seats,fitRow){
 const materials={},levels={};
 for(const level of ['main','first','upper']){
  const regions=floorRegions(seats,level,fitRow),bounds=BOUNDS[level],w=2048,h=level==='main'?2048:1024;
  const material=new THREE.MeshStandardMaterial({name:'Lyric / '+level+' single-surface carpet and concrete',
   map:atlas(M,regions,bounds,w,h,'map'),normalMap:atlas(M,regions,bounds,w,h,'normalMap'),
   normalScale:new THREE.Vector2(.42,.42),roughness:.96,metalness:0,side:THREE.FrontSide});
  material.userData={floorAtlas:bounds,calibration:'Seat-chart-derived finish boundary; material appearance approximate.'};
  materials[level]=material;levels[level]={regions:regions.length,texture:[w,h],bounds:[...bounds]};
 }
 return {materials,levels,box:tiledCarpet(M.carpet,[2,2],'Lyric / box carpet, metre-scaled',true),
  stair:tiledCarpet(M.carpet,[2,1],'Lyric / aisle step carpet')};
}
export function applyFloorUV(geometry,material){
 const bounds=material.userData.floorAtlas,world=material.userData.floorWorldUV;
 if(!bounds&&!world)return false;
 const p=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i);
  if(bounds){const [x0,x1,z0,z1]=bounds;uv.setXY(i,(x-x0)/(x1-x0),(z-z0)/(z1-z0));}
  else uv.setXY(i,x,z);
 }
 uv.needsUpdate=true;return true;
}
