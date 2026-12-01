import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { buildSeats } from './seats.js';
import { buildLighting } from './lighting.js';
import { buildStageSurround } from './proscenium.js';
import { buildDecor } from './decor.js';
import { ARCH, FLOOR } from './architecture.js';
import { buildBalconies, calibrateSeats, fitRow } from './balconies.js';
import { mergeStaticMeshes } from './batching.js';
import { createBalconyCrossing, createSurfaceIndex } from './proximity.js';
import { buildHouseCurtain, buildStageConstruction, buildOrchestraPitDetails, buildRearWall } from './stage-details.js';
export { FLOOR } from './architecture.js';
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const boxGeo = new THREE.BoxGeometry(1,1,1);
const temp = new THREE.Object3D();

function planeQuad(points,mat,parent){
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  geom.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
  geom.setIndex([0,1,2,0,2,3]);geom.computeVertexNormals();
  const m=new THREE.Mesh(geom,mat);m.receiveShadow=true;parent.add(m);return m;
}
function cube(parent,mat,x,y,z,sx,sy,sz){const m=new THREE.Mesh(boxGeo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);m.receiveShadow=true;return m;}
function tube(parent,points,r,mat){const c=new THREE.CatmullRomCurve3(points);const mesh=new THREE.Mesh(new THREE.TubeGeometry(c,Math.max(12,points.length*3),r,6,false),mat);parent.add(mesh);return mesh;}
function instances(parent,geometry,material,items){
  const mesh=new THREE.InstancedMesh(geometry,material,items.length);
  items.forEach((o,i)=>{temp.position.set(...o.p);temp.rotation.set(...(o.r||[0,0,0]));temp.scale.set(...(o.s||[1,1,1]));temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);if(o.color)mesh.setColorAt(i,new THREE.Color(o.color));});
  mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function fanGeometry(){
 const s=new THREE.Shape();s.moveTo(-.48,0);s.absarc(0,0,.48,Math.PI,0,true);s.lineTo(0,-.10);s.closePath();
 return new THREE.ExtrudeGeometry(s,{depth:.07,bevelEnabled:true,bevelSize:.018,bevelThickness:.018,bevelSegments:1,steps:1,curveSegments:12});
}


export async function buildTheatre(scene,{renderer}={}){
 const root=new THREE.Group();root.name='Lyric auditorium — drawing reconstruction';scene.add(root);
 const M=await createMaterials({renderer});
 const data=await fetch('./assets/seating-data.json').then(r=>{if(!r.ok)throw new Error('Seat layout unavailable');return r.json();});
 const seats=calibrateSeats((data.seats||[]).map(s=>({...s})));
 const architecture=new THREE.Group(),floor=new THREE.Group(),stage=new THREE.Group(),walls=new THREE.Group();
 architecture.name='Decorative architecture';floor.name='Raked main floor';stage.name='Stage and pit';walls.name='Fan-shaped auditorium envelope';
 root.add(architecture,floor,stage,walls);
 // The main floor widens with the plan and follows the longitudinal section rake.
 const fp=new THREE.PlaneGeometry(2,1,80,64),ap=fp.attributes.position;
 for(let i=0;i<ap.count;i++){
  const u=ap.getX(i),t=ap.getY(i)+.5,start=5.48-1.65*u*u,z=THREE.MathUtils.lerp(start,ARCH.mainRearZ,t);
  const w=z<7?11.4:ARCH.wallX(z),x=u*w;ap.setXYZ(i,x,FLOOR(z)-.06,z);
 }
 for(let i=0;i<fp.index.count;i+=3){const k=fp.index.getX(i+1);fp.index.setX(i+1,fp.index.getX(i+2));fp.index.setX(i+2,k);}fp.computeVertexNormals();
 const fm=new THREE.Mesh(fp,M.carpet);fm.name='Continuous main floor rake';floor.add(fm);
 const sub=fp.clone(),sp=sub.attributes.position;for(let i=0;i<sp.count;i++)sp.setY(i,sp.getY(i)-.6);sub.computeVertexNormals();floor.add(new THREE.Mesh(sub,M.bronze));
 // Eight height changes and the widening walls are structural, not a painted effect.
 for(const b of ARCH.bays)for(const side of [-1,1]){
  const z0=b.z0,z1=b.z1,x0=side*(ARCH.wallX(z0)+.10),x1=side*(ARCH.wallX(z1)+.10);
  const wall=planeQuad([[x0,FLOOR(z0)-.75,z0],[x1,FLOOR(z1)-.75,z1],[x1,b.ceilingY+.10,z1],[x0,b.ceilingY+.10,z0]],M.ivory,walls);
  wall.name=`Tapered wall / bay ${b.index+1}`;
 }
 cube(walls,M.rose,0,13.55,49.4,32.2,27.5,.25);
 // Photographic rear-wall joinery is independent at each seating level.
 for(const spec of [
  {name:'Main floor rear doors',kind:'main',z:43.65,y:FLOOR(43),h:4.10},
  {name:'Box corridor rear wall',kind:'box',z:43.35,y:7.8,h:3.2},
  {name:'First balcony rear wall',kind:'first',z:48.85,y:16.1,h:5.1},
  {name:'Upper balcony rear wall',kind:'upper',z:49.15,y:23.1,h:4.08,doors:7}
 ])walls.add(buildRearWall({materials:M,...spec}));
 // Stage dimensions retain the published technical 50 × 30 ft opening.
 const sy=ARCH.proscenium.innerBottom,pw=ARCH.proscenium.technicalWidth,ph=ARCH.proscenium.technicalHeight;
 // The structural slab stops at the apron; it must not cover the pit or its
 // first furniture row. Keep the established rear extent of the stage shell.
 const stageRear=-19.7744,stageFront=.30;
 cube(stage,M.dark,0,sy-.22,(stageRear+stageFront)/2,33.2232,.44,stageFront-stageRear);
 cube(stage,M.dark,0,8,-18.7,33.2,16,.5);
 for(const side of [-1,1])cube(stage,M.dark,side*15.9,8,-8,.4,16,22);
 stage.add(buildStageSurround({materials:M,architecture:ARCH}));
 const maskHeight=ARCH.proscenium.innerTop-(sy+ph);
 cube(stage,M.dark,0,sy+ph+maskHeight/2,-.03,pw+.08,maskHeight,.22);
 cube(stage,new THREE.MeshStandardMaterial({color:0x292b31,roughness:.85}),0,11.22,.20,7.55,.50,.12);
 const {curtainLeft,curtainRight}=buildHouseCurtain({materials:M,architecture:ARCH});
 stage.add(curtainLeft,curtainRight,buildStageConstruction({materials:M,architecture:ARCH}));
 const scaleFigures=new THREE.Group();stage.add(scaleFigures);scaleFigures.visible=false;
 const figureMat=new THREE.MeshStandardMaterial({color:0xd6d0c4,roughness:.6});
 for(const x of [-5.7,0,5.7]){const fig=new THREE.Group();fig.position.set(x,sy,-3.2);scaleFigures.add(fig);let head=new THREE.Mesh(new THREE.SphereGeometry(.10,12,10),figureMat);head.position.y=1.60;fig.add(head);let torso=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.45,4,8),figureMat);torso.position.y=1.15;fig.add(torso);for(const s of [-1,1]){let leg=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.63,3,6),figureMat);leg.position.set(s*.10,.40,0);fig.add(leg);let arm=new THREE.Mesh(new THREE.CapsuleGeometry(.045,.48,3,6),figureMat);arm.position.set(s*.28,1.12,0);arm.rotation.z=s*.33;fig.add(arm);}}

 // The orchestra rail and front row follow a shallower fan within the stage cheek.
 const pit=ARCH.pit,pitFront=x=>pit.centreZ-(pit.centreZ-pit.edgeZ)*(x/pit.halfWidth)**2;
 const pitShape=new THREE.Shape();pitShape.moveTo(-pit.halfWidth,.33);pitShape.lineTo(pit.halfWidth,.33);for(let i=0;i<=64;i++){const x=pit.halfWidth-i/64*pit.halfWidth*2;pitShape.lineTo(x,pitFront(x));}pitShape.closePath();
 const pitG=new THREE.ShapeGeometry(pitShape,48);pitG.rotateX(Math.PI/2);const pp=pitG.attributes.position;for(let i=0;i<pp.count;i++){pp.setY(i,pit.floorY);pp.setZ(i,Math.abs(pp.getZ(i)));}for(let i=0;i<pitG.index.count;i+=3){const k=pitG.index.getX(i+1);pitG.index.setX(i+1,pitG.index.getX(i+2));pitG.index.setX(i+2,k);}pitG.computeVertexNormals();
 stage.add(new THREE.Mesh(pitG,new THREE.MeshStandardMaterial({color:0x171115,side:THREE.DoubleSide,roughness:1})));
 const pitPts=[];for(let i=0;i<=64;i++){const x=-pit.halfWidth+i/64*pit.halfWidth*2;pitPts.push(v(x,.43,pitFront(x)));}
 for(let i=0;i<64;i++){const a=pitPts[i],b=pitPts[i+1];planeQuad([[a.x,pit.floorY,a.z],[b.x,pit.floorY,b.z],[b.x,.38,b.z],[a.x,.38,a.z]],M.walnut,stage);}
 stage.add(buildOrchestraPitDetails({materials:M,architecture:ARCH}));
 const {group:tiers,tierGroups,boxSeats}=buildBalconies({materials:M,seats});root.add(tiers);
 const allSeats=[...seats,...boxSeats];
 // Neutral under-seat surfaces reveal the red-carpet aisles, as in renovation photos.
 const underSeats=new THREE.Group();underSeats.name='Flooring beneath seating blocks';floor.add(underSeats);
 for(const level of ['main','first','upper']){
  const ps=[],uv=[],ids=[];
  const rowIds=[...new Set(seats.filter(s=>s.level===level).map(s=>s.rowIndex))].sort((a,b)=>a-b);
  const curves=new Map(rowIds.map(r=>{const ss=seats.filter(s=>s.level===level&&s.rowIndex===r);return [r,ss.length>3?fitRow(ss):x=>ss[0].z];}));
  const rowBlocks=new Map();
  for(const row of rowIds){
   const rowSeats=seats.filter(s=>s.level===level&&s.rowIndex===row).sort((a,b)=>a.x-b.x);
   const blocks=[];let block=[];
   for(const s of rowSeats){if(block.length&&s.x-block.at(-1).x>.76){blocks.push(block);block=[];}block.push(s);}if(block.length)blocks.push(block);
   rowBlocks.set(row,blocks);
  }
  const bounds=block=>[block[0].x-.265,block.at(-1).x+.265];
  function adjacentBlock(block,row,neighbor){
   if(level!=='main'||!curves.has(neighbor))return null;
   const a=bounds(block),mid=(a[0]+a[1])/2;
   // Keep the broad main-floor cross aisle and block changes open. Only
   // corresponding nearby edges may share a continuous carpet boundary.
   if(Math.abs(curves.get(row)(mid)-curves.get(neighbor)(mid))>1.45)return null;
   return rowBlocks.get(neighbor).find(candidate=>{
    const b=bounds(candidate);return Math.abs(a[0]-b[0])<.58&&Math.abs(a[1]-b[1])<.58;
   })||null;
  }
  for(const row of rowIds){
   const surfaceZ=curves.get(row),previous=curves.get(row-1),next=curves.get(row+1),blocks=rowBlocks.get(row);
   for(const block of blocks){
    const a=block[0],b=block.at(-1),x0=a.x-.265,x1=b.x+.265,steps=Math.max(2,block.length),base=ps.length/3;
    const previousBlock=adjacentBlock(block,row,row-1),nextBlock=adjacentBlock(block,row,row+1);
    const edges=[previousBlock?bounds(previousBlock).map((x,i)=>(x+[x0,x1][i])/2):[x0,x1],nextBlock?bounds(nextBlock).map((x,i)=>(x+[x0,x1][i])/2):[x0,x1]];
    for(let j=0;j<=steps;j++){
     for(let side=0;side<2;side++){
      const x=THREE.MathUtils.lerp(edges[side][0],edges[side][1],j/steps),z=surfaceZ(x);
      const front=previous?Math.min(.48,(z-previous(x))*.5):.40,back=next?Math.min(.50,(next(x)-z)*.5):.40;
      const zz=z+(side?back:-front),yy=level==='main'?FLOOR(zz)-.039:a.y+.012;
      ps.push(x,yy,zz);uv.push(x/32,zz/32);
     }
     if(j<steps){const k=base+j*2;ids.push(k,k+1,k+2,k+1,k+3,k+2);}
    }
   }
  }
  const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geom.setIndex(ids);geom.computeVertexNormals();
  const m=new THREE.Mesh(geom,M.concrete);m.name=level+' painted concrete beneath chairs';m.receiveShadow=true;(level==='main'?underSeats:tierGroups[level]).add(m);
 }
 const {group:seatGroup,seatPickMeshes,seatGroups:groupFor,setOccupiedSeat:occupySeat}=buildSeats({allSeats,materials:M});groupFor.main.position.y=-.055;root.add(seatGroup);
 const decor=buildDecor({materials:M});architecture.add(decor.group);
 const selectGroup=new THREE.Group();root.add(selectGroup);
 const ringMat=new THREE.MeshBasicMaterial({color:0x7ee9cb,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false});
 for(const s of seats.filter(s=>s.level==='main'&&s.row==='F'&&[103,104].includes(s.number))){const ring=new THREE.Mesh(new THREE.RingGeometry(.29,.33,36),ringMat);ring.rotation.x=-Math.PI/2;ring.position.set(s.x,s.y+.035,s.z);selectGroup.add(ring);}
 // Material-responsive lighting, soft sources and cached shadow maps.
 const lighting=buildLighting(scene,M,decor);
 let curtainTarget=0,curtainState=0,shadowsDirty=true;
 root.traverse(o=>{if(o.isMesh){const material=Array.isArray(o.material)?o.material[0]:o.material;const luminous=(material.emissiveIntensity||0)>1;const marker=!!material.transparent;o.castShadow=!luminous&&!marker;o.receiveShadow=!luminous&&!marker;}});
 // Batch static architectural pieces while retaining the movable curtain,
 // optional figures, tier groups and independent cutaway visibility.
 const proximitySurfaces=[];tiers.traverse(o=>{if(o.userData.proximitySurface)proximitySurfaces.push(o);});
 const surfaceIndex=createSurfaceIndex(proximitySurfaces);
 const batching=[];
 for(const g of [walls,floor,...Object.values(tierGroups)])batching.push(mergeStaticMeshes(g));
 batching.push(mergeStaticMeshes(stage,{exclude:new Set([curtainLeft,curtainRight,scaleFigures])}));
 root.userData.batching=batching;
 const crossing=createBalconyCrossing({surfaceIndex,targets:[...Object.values(tierGroups),groupFor.box,groupFor.first,groupFor.upper]});
 function setLighting(p){lighting.setPerformance(p);}
 function setCutaway(enabled){walls.visible=!enabled;decor.ceilingGroup.visible=!enabled;decor.wallGroup.visible=!enabled;shadowsDirty=true;}
 function update(dt){
  const previous=curtainState;
  curtainState=THREE.MathUtils.damp(curtainState,curtainTarget,4,dt);
  if(Math.abs(curtainState-curtainTarget)<.0001)curtainState=curtainTarget;
  curtainLeft.position.x=-3.78-curtainState*5.9;curtainRight.position.x=3.78+curtainState*5.9;curtainLeft.scale.x=curtainRight.scale.x=1-curtainState*.55;
  const changed=shadowsDirty||Math.abs(previous-curtainState)>.00001;shadowsDirty=false;return changed;
 }
 const pickOccluders=[];root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.parent!==selectGroup)pickOccluders.push(o);});
 return {root,materials:M,seats,allSeats,seatPickMeshes,pickOccluders,tierGroups,seatGroups:groupFor,selectGroup,decor,lighting,crossing,metadata:{...data.metadata,architecture:ARCH.status},
  setLighting,setCutaway,update,setCurtain(open){curtainTarget=open?1:0;},setScaleFigures(b){scaleFigures.visible=b;shadowsDirty=true;},
  setOccupiedSeat(seat){const changed=occupySeat(seat);if(changed)shadowsDirty=true;return changed;},
  seatView(s){return {position:v(s.x,s.y+1.16,s.z+.02),target:v(0,3.6,-3),fov:64};}
 };
}
