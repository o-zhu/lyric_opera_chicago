import * as THREE from 'three';
import { floorMountMatrix } from './flooring.js';
import {CHAIR_ENVELOPE,createChairGeometries,createBoxChairGeometries,createAisleStandardGeometries,panPoseMatrix} from './chairs.js';

/** Copper upholstery, raised gravity-lift pans, original lit aisle standards,
 * and movable box furniture. Positions and labels are always from allSeats. */
export function buildSeats({allSeats=[],materials={}}={}) {
  const group=new THREE.Group();group.name='Upholstered auditorium seating';
  const seatGroups=Object.fromEntries(['main','box','first','upper'].map(level=>{
    const g=new THREE.Group();g.name=`${level} seating`;group.add(g);return [level,g];
  }));
  const mat=(color,roughness,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={
    velvet:materials.velvet||mat(0xffffff,.88),shell:materials.seatShell||materials.walnut||mat(0x47271e,.37),
    iron:materials.metal||mat(0x252523,.44,.65),gold:materials.gold||mat(0xb99a61,.42,.55),
    pipe:materials.seatPiping||mat(0x80452f,.88),lamp:materials.lamp||new THREE.MeshStandardMaterial({color:0xffdeb1,emissive:0xffc58c,emissiveIntensity:1.8}),
  };
  // The reused 1929 end standards are gilt cast metal, not walnut slabs.
  const standardBase=M.gold.clone();standardBase.color.set(0xa77d4c);standardBase.roughness=.85;standardBase.metalness=.67;
  const pipingMaterial=M.pipe.clone();pipingMaterial.color.set(0xffffff);
  const fixed=createChairGeometries(),box=createBoxChairGeometries(),end=createAisleStandardGeometries();
  const raisedPan=panPoseMatrix(),transform=new THREE.Object3D(),seatPickMeshes=[],panInstances=new Map();
  const widths=chairWidthScales(allSeats);
  const copper=new THREE.Color('#ac6b49'),mint=new THREE.Color('#93d4bc'),welt=new THREE.Color('#88533e');
  const endMap=exposedEnds(allSeats.filter(s=>s.level!=='box'));
  let renderedTriangles=0,drawCalls=0,aisleEnds=0;
  const triangleCount=g=>(g.index?g.index.count:g.attributes.position.count)/3;
  function matrixFor(s) {
    transform.position.set(s.x,s.y,s.z);transform.rotation.set(0,s.angle||0,0);transform.scale.set(widths.get(s)||1,1,1);transform.updateMatrix();
    return transform.matrix;
  }
  function batch(parent,geometry,material,ss,kind,colors=null,extra=null) {
    if(!ss.length)return null;
    const mesh=new THREE.InstancedMesh(geometry,material,ss.length);mesh.name=`${parent.name} / ${kind}`;
    ss.forEach((s,i)=>{
      const m=matrixFor(s);if(extra)m.multiply(Array.isArray(extra)?extra[i]:extra);mesh.setMatrixAt(i,m);
      if(colors)mesh.setColorAt(i,colors(s,i));
    });
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();parent.add(mesh);
    renderedTriangles+=triangleCount(geometry)*ss.length;drawCalls++;return mesh;
  }
  const seatColors=s=>copper.clone().multiplyScalar(.96+.055*(.5+.5*Math.sin(s.x*11.3+s.z*4.2)));
  const pipingColors=s=>s.level==='main'&&s.row==='F'&&[103,104].includes(s.number)?mint:welt;
  for(const level of Object.keys(seatGroups)) {
    const ss=allSeats.filter(s=>s.level===level),parent=seatGroups[level],isBox=level==='box',g=isBox?box:fixed;
    const back=batch(parent,g.back,M.velvet,ss,'sculpted copper back',seatColors);
    const pan=batch(parent,g.pan,M.velvet,ss,isBox?'movable chair cushion':'gravity-lift cushion',seatColors,isBox?null:raisedPan);
    for(const mesh of [back,pan])if(mesh) {mesh.userData.seats=ss;seatPickMeshes.push(mesh);}
    batch(parent,g.wood,M.shell,ss,isBox?'freestanding walnut chair frame':'bent walnut back and arms');
    batch(parent,g.pipe,pipingMaterial,ss,'upholstery welt',pipingColors);
    if(isBox)continue;
    const panWood=batch(parent,g.panWood,M.shell,ss,'raised bent walnut pan',null,raisedPan);
    const panPipe=batch(parent,g.panPipe,pipingMaterial,ss,'cushion welt',pipingColors,raisedPan);
    batch(parent,g.metal,M.iron,ss,'upright steel chair standards');
    batch(parent,g.feet,M.iron,ss,'floor-conforming steel mounting plates',null,ss.map(s=>floorMountMatrix(s,widths.get(s)||1)));
    ss.forEach((s,i)=>panInstances.set(s,{i,meshes:[pan,panWood,panPipe]}));
    const endSeats=[],matrices=[];
    ss.forEach(s=>{for(const side of endMap.get(s)||[]) {
      const m=new THREE.Matrix4().makeTranslation(side*.255,0,0);
      if(side<0)m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
      endSeats.push(s);matrices.push(m);aisleEnds++;
    }});
    batch(parent,end.base,standardBase,endSeats,'restored cast-metal aisle standards',null,matrices);
    batch(parent,end.foot,standardBase,endSeats,'floor-conforming aisle standard feet',null,endSeats.map((s,i)=>floorMountMatrix(s,widths.get(s)||1).multiply(matrices[i])));
    batch(parent,end.gold,M.gold,endSeats,'reeded and scrolled gilded standards',null,matrices);
    const lamps=batch(parent,end.light,M.lamp,endSeats,'warm aisle LEDs',null,matrices);if(lamps)lamps.castShadow=false;
  }
  let occupiedSeat=null;
  function poseSeat(s,occupied) {
    const instance=panInstances.get(s);if(!instance)return;
    const matrix=matrixFor(s);if(!occupied)matrix.multiply(raisedPan);
    for(const mesh of instance.meshes) {mesh.setMatrixAt(instance.i,matrix);mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
  }
  // The selected chair is occupied; all other fixed pans rest silently upright.
  // Returning true lets the renderer invalidate its cached static shadows.
  function setOccupiedSeat(s=null) {
    const next=panInstances.has(s)?s:null;if(next===occupiedSeat)return false;
    if(occupiedSeat)poseSeat(occupiedSeat,false);if(next)poseSeat(next,true);occupiedSeat=next;return true;
  }
  group.userData.stats={seats:allSeats.length,fixedSeats:panInstances.size,movableBoxChairs:allSeats.filter(s=>s.level==='box').length,
    aisleEnds,drawCalls,triangles:renderedTriangles,trianglesPerOrdinarySeat:Object.values(fixed).reduce((sum,g)=>sum+triangleCount(g),0),
    widthCompensatedSeats:[...widths.values()].filter(w=>w<.999).length,minLateralScale:Math.min(1,...widths.values())};
  group.userData.envelope={...CHAIR_ENVELOPE};
  group.userData.reference='Fixed chairs and original LED-lit aisle standards interpreted from the 2021 Lyric renovation photograph. Box furniture is a separate movable-chair interpretation. Dimensions estimated; calibrated seat anchors preserved.';
  return {group,seatPickMeshes,seatGroups,setOccupiedSeat};
}

// Use the same lateral voids as the floor blocks. Arc depth differences alone
// do not create an aisle; the former Euclidean threshold made false end panels.
export function exposedEnds(seats) {
  const rows=new Map(),out=new Map();
  for(const s of seats) {
    const row=s.rowIndex??(s.row!==undefined&&s.row!==''?s.row:`y${s.y.toFixed(3)}`),key=`${s.level}:${row}`;
    if(!rows.has(key))rows.set(key,[]);rows.get(key).push(s);
  }
  for(const row of rows.values()) {
    row.sort((a,b)=>a.x-b.x);
    row.forEach((s,i)=>{
      const ends=[];if(!row[i-1]||s.x-row[i-1].x>.76)ends.push(-1);
      if(!row[i+1]||row[i+1].x-s.x>.76)ends.push(1);if(ends.length)out.set(s,ends);
    });
  }
  return out;
}

// A PDF dot chart is not a furniture survey. Some calibrated center pitches are
// narrower than a half-metre chair. Use one width per contiguous row block so
// neighboring arms do not intersect, without moving a single numbered anchor.
export function chairWidthScales(seats) {
  const rows=new Map(),out=new Map();
  for(const s of seats) {
    if(s.level==='box') {out.set(s,1);continue;}
    const key=`${s.level}:${s.rowIndex??s.row}`;
    if(!rows.has(key))rows.set(key,[]);rows.get(key).push(s);
  }
  function finish(block) {
    let scale=1;
    for(let i=1;i<block.length;i++) {
      const a=block[i-1],b=block[i],dx=b.x-a.x,dz=b.z-a.z,delta=(b.angle||0)-(a.angle||0);
      // Include the neighbor's rotated depth projected on each local X axis.
      const depthProjection=.30*Math.abs(Math.sin(delta));
      const widthProjection=.2525*(1+Math.abs(Math.cos(delta)));
      for(const s of [a,b]) {
        const pitch=Math.abs(dx*Math.cos(s.angle||0)-dz*Math.sin(s.angle||0));
        scale=Math.min(scale,(pitch-depthProjection-.012)/widthProjection);
      }
    }
    for(const s of block)out.set(s,Math.max(.65,scale));
  }
  for(const row of rows.values()) {
    row.sort((a,b)=>a.x-b.x);let block=[];
    for(const s of row) {if(block.length&&s.x-block.at(-1).x>.76){finish(block);block=[];}block.push(s);}
    finish(block);
  }
  return out;
}
