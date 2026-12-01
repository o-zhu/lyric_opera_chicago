import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { ARCH } from './architecture.js';
import { applyFloorUV } from './flooring.js';
import { leafGeometry } from './ornament.js';
import { AISLE, galleryAisles, railSegments, stairTreads, segmentClearance } from './aisles.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z),unit=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
function box(g,m,x,y,z,sx,sy,sz,ry=0){const a=new THREE.Mesh(unit,m);a.position.set(x,y,z);a.scale.set(sx,sy,sz);a.rotation.y=ry;g.add(a);return a;}
function tube(g,p,r,m){const o=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),Math.max(20,p.length*2),r,6,false),m);g.add(o);return o;}
function batch(g,geo,mat,items,name){if(!items.length)return;const mesh=new THREE.InstancedMesh(geo,mat,items.length);mesh.name=name;items.forEach((s,i)=>{dummy.position.set(...s.p);dummy.rotation.set(...(s.r||[0,0,0]));if(s.q)dummy.quaternion.copy(s.q);dummy.scale.set(...(s.s||[1,1,1]));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});mesh.instanceMatrix.needsUpdate=true;g.add(mesh);return mesh;}
function rodItem(a,b,radius){const v=V(b.x-a.x,b.y-a.y,b.z-a.z),length=v.length();return{p:[(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2],q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()),s:[radius,length,radius]};}

/** A shared, genuinely raised palmette: overlapping green flutes inside gilded
 * scalloped borders, fine ribs and curled leaf wings. The motif, shallow red
 * padded rail and vine borders are read from Lyric's renovated-house photo. */
function frontOrnament(M){
 const parts=new Map(),leaf=leafGeometry(10,5);leaf.rotateY(Math.PI);
 const add=(geometry,material,p=[0,0,0],s=[1,1,1],r=[0,0,0])=>{
  const geo=geometry.clone();dummy.position.set(...p);dummy.scale.set(...s);dummy.rotation.set(...r);dummy.updateMatrix();geo.applyMatrix4(dummy.matrix);
  if(!parts.has(material))parts.set(material,[]);parts.get(material).push(geo);
 };
 const rod=(a,b,r,material)=>{const item=rodItem(V(...a),V(...b),r),geo=new THREE.CylinderGeometry(1,1,1,7,1);geo.scale(...item.s);geo.applyQuaternion(item.q);geo.translate(...item.p);if(!parts.has(material))parts.set(material,[]);parts.get(material).push(geo);};
 for(let j=0;j<11;j++){
  const a=(j/10-.5)*2.32,ca=Math.cos(a),sa=Math.sin(a),length=.57+.06*ca;
  const p=[sa*length*.48,-.24+ca*length*.48,-.026-.012*ca];
  add(leaf,M.goldLight,p,[.36,length,1.0],[0,0,-a]);
  add(leaf,M.teal,[p[0],p[1]+.014,p[2]-.023],[.24,length*.90,.56],[0,0,-a]);
  rod([sa*.045,-.24+ca*.045,-.075],[sa*length*.91,-.24+ca*length*.91,-.092],.0075,M.goldLight);
 }
 for(const side of [-1,1])for(let j=0;j<4;j++)add(leaf,M.goldLight,[side*(.30+j*.063),-.205+j*.039,-.055],[.32,.25+j*.025,.8],[0,0,-side*(.67+j*.26)]);
 const bead=new THREE.SphereGeometry(1,10,6);add(bead,M.goldLight,[0,-.22,-.080],[.094,.063,.035]);
 for(const side of [-1,1]){
  const pts=[];for(let j=0;j<=10;j++){const t=j/10;pts.push(V(side*(.055+.46*t),-.245+.08*Math.sin(t*Math.PI),-.091));}
  const geo=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),16,.012,6,false);add(geo,M.goldLight);
 }
 return [...parts].map(([material,geos])=>{const geometry=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());return{geometry,material};});
}

function buildAisleFurniture(g,name,seats,curves,M,stairCarpet){
 const localSeats=seats.filter(s=>s.level===name),layout=galleryAisles(seats,name),d=ARCH.tiers[name];
 const railItems=[],joints=[],posts=[],anchors=[],collars=[],allSegments=[],allTreads=[];
 const cylinder=new THREE.CylinderGeometry(1,1,1,10,1),sphere=new THREE.SphereGeometry(1,8,6);
 for(const path of layout.paths){
  const segments=railSegments(path,localSeats);allSegments.push(...segments);
  for(const s of segments)railItems.push(rodItem(s.a,s.b,AISLE.railRadius));
  const ends=[segments[0].a,...segments.map(s=>s.b)];
  for(const p of ends)joints.push({p:[p.x,p.y,p.z],s:[AISLE.railRadius,AISLE.railRadius,AISLE.railRadius]});
  const postNodes=path.nodes.filter((n,i)=>i===0||i===path.nodes.length-1||i%2===0);
  for(const n of postNodes){
   const low=V(n.x,n.y+.025,n.z),high=V(n.x,n.y+AISLE.railHeight,n.z);
   posts.push(rodItem(low,high,.019));anchors.push({p:[n.x,n.y+.009,n.z],s:[.067,.018,.067]});
   collars.push({p:[n.x,n.y+.050,n.z],s:[.031,.06,.031]});
  }
  for(const p of [segments[0].a,segments.at(-1).b])railItems.push(rodItem(V(p.x,p.y-.14,p.z),V(p.x,p.y,p.z),AISLE.railRadius));
  const treads=stairTreads(path,localSeats,d.step,curves);allTreads.push(...treads);
  for(const t of treads){
   const tread=box(g,stairCarpet,t.x,t.y,t.z,t.width,t.height,t.depth,t.angle);tread.name=name+' intermediate aisle tread';tread.userData.proximitySurface=true;
   // The metal nose belongs to the exposed DOWNHILL edge, clear of chairs.
   const dz=-t.depth/2+.012,nx=t.x+Math.sin(t.angle)*dz,nz=t.z+Math.cos(t.angle)*dz;
   box(g,M.bronze,nx,t.y+t.height/2+.004,nz,t.width,.009,.024,t.angle).name='Stair-edge nosing';
  }
 }
 batch(g,cylinder,M.metal,railItems,'Continuous aisle handrails — straight, clearance-checked segments');
 batch(g,sphere,M.metal,joints,'Rounded handrail joints');
 batch(g,cylinder,M.metal,posts,'Floor-mounted aisle rail posts');
 batch(g,cylinder,M.metal,anchors,'Rail base plates');
 batch(g,cylinder,M.metal,collars,'Rail post foot collars');
 g.userData.aisleLayout={paths:layout.paths,landings:layout.landings,railSegments:allSegments,treads:allTreads,
  minimumRailClearance:Math.min(...allSegments.map(s=>segmentClearance(s.a,s.b,localSeats)))-AISLE.railRadius,
  minimumTreadClearance:Math.min(...allTreads.map(t=>t.clearance)),chairEnvelope:AISLE};
}
function surface(g,fn,material,nu=80,nv=1,reverse=false){
 const p=[],uv=[],ids=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const x=fn(-1+2*i/nu,j/nv);p.push(...x);uv.push(i/nu,j/nv);}
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;ids.push(...(reverse?[a,b,c,b,d,c]:[a,c,b,b,c,d]));}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ids);geo.computeVertexNormals();applyFloorUV(geo,material);const mesh=new THREE.Mesh(geo,material);mesh.userData.proximitySurface=true;g.add(mesh);return mesh;
}
export function fitRow(list){
 const a=Array.from({length:3},()=>[0,0,0,0]);for(const s of list){const q=[1,s.x,s.x*s.x];for(let i=0;i<3;i++){for(let j=0;j<3;j++)a[i][j]+=q[i]*q[j];a[i][3]+=q[i]*s.z;}}
 for(let k=0;k<3;k++){let p=k;for(let i=k+1;i<3;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;[a[k],a[p]]=[a[p],a[k]];const d=a[k][k];if(Math.abs(d)<1e-8)return x=>list[0].z;for(let j=k;j<4;j++)a[k][j]/=d;for(let i=0;i<3;i++)if(i!==k){const f=a[i][k];for(let j=k;j<4;j++)a[i][j]-=f*a[k][j];}}
 const c=a.map(a=>a[3]);return x=>c[0]+c[1]*x+c[2]*x*x;
}

/** Retain chart labels and lateral blocks, recalibrating the estimated metric positions. */
export function calibrateSeats(seats){
 const curves=new Map();for(const level of ['main','first','upper'])for(const r of new Set(seats.filter(s=>s.level===level).map(s=>s.rowIndex)))curves.set(level+'/'+r,fitRow(seats.filter(s=>s.level===level&&s.rowIndex===r)));
 for(const s of seats){const oldX=s.x,oldZ=s.z,centre=curves.get(s.level+'/'+s.rowIndex)(0);s.chartPosition={x:oldX,z:oldZ};
  if(s.level==='main'){s.x*=1.035;s.z=6.85+(centre-8.95)*1.25+(oldZ-centre)*.78;s.y=ARCH.floorY(s.z);}
  else{const d=ARCH.tiers[s.level];s.x*=1.025;const spacing=(d.rearZ-.72-d.frontZ-.86)/(d.rows-1);s.z=d.frontZ+.86+s.rowIndex*spacing+(oldZ-centre)*1.04;s.y=d.y+s.rowIndex*d.step;}
  s.angle=Math.atan2(s.x,Math.max(18,s.z+8))*.70;
 }
 return seats;
}

export function buildBalconies({materials:M,seats,floorFinishes}){
 const group=new THREE.Group();group.name='Drawing-based curved balcony structures';const tierGroups={},boxSeats=[];
 const underside=M.rose.clone();underside.name='Rose-brown painted balcony soffit';underside.color.set(0x705041);underside.metalness=.08;underside.roughness=.65;underside.side=THREE.DoubleSide;
 const fascia=M.gold.clone();fascia.side=THREE.DoubleSide;
 const green=M.teal.clone();green.side=THREE.DoubleSide;
 const ornament=frontOrnament({...M,teal:green}),leaf=leafGeometry(8,3);
 const domeGeo=new THREE.SphereGeometry(1,16,8),octagonGeo=new THREE.CylinderGeometry(1,1,1,8,1),bezelGeo=new THREE.TorusGeometry(1,.055,6,24);
 // Solve each cross-section against the fan wall. Moving a fixed-width front
 // backward to fit the wall creates hooked fascia ends and reversed treads.
 const houseHalf=z=>ARCH.wallX(z)-.15;
 const fanX=(u,zAtX)=>{
  let x=u*houseHalf(ARCH.roomRearZ);
  for(let i=0;i<18;i++){
   const next=u*houseHalf(zAtX(x));
   if(Math.abs(next-x)<1e-7)return next;
   x=next;
  }
  return x;
 };
 const fanPoint=(u,t,zAt,yAt)=>{
  const x=fanX(u,x=>zAt(x,t)),z=zAt(x,t);
  return [x,yAt(x,t,z),z];
 };
 for(const name of ['box','first','upper']){
  const d=ARCH.tiers[name],g=new THREE.Group();g.name=name+' balcony';group.add(g);tierGroups[name]=g;
  const fz=x=>ARCH.tierFront(name,x),half=fanX(1,fz);
  const curves=name==='box'?[]:Array.from({length:d.rows},(_,r)=>fitRow(seats.filter(s=>s.level===name&&s.rowIndex===r)));
  const rearZ=name==='box'?43.2:d.rearZ+.3;
  const zUnder=(x,t)=>THREE.MathUtils.lerp(fz(x),rearZ,t);
  const yUnder=(x,z)=>{
   if(name==='box'){
    // Each box rank is level. The transition between them rises only under
    // their intervening step, so the front-rank floor has constant thickness.
    const t=THREE.MathUtils.clamp((z-fz(x)-3.70)/.35,0,1);
    return d.y-.55+1.60*t*t*(3-2*t);
   }
   const first=curves[0](x),last=curves.at(-1)(x);
   const t=THREE.MathUtils.clamp((z-first)/Math.max(.1,last-first),0,1);
   return d.y-.55+(d.rows-1)*d.step*t;
  };
  // One continuous inclined underside; risers are visible only from above.
  const soffit=surface(g,(u,t)=>fanPoint(u,t,zUnder,(x,t,z)=>yUnder(x,z)),underside,96,name==='box'?80:32,true);soffit.name=name+' continuous cambered soffit';
  if(name!=='box')for(let r=0;r<d.rows;r++){
   const ya=d.y+r*d.step,fa=r===0?fz:(x=>(curves[r-1](x)+curves[r](x))/2),ba=r===d.rows-1?(()=>d.rearZ+.25):(x=>(curves[r](x)+curves[r+1](x))/2);
   const zAt=(x,t)=>THREE.MathUtils.lerp(fa(x),Math.max(fa(x)+.01,ba(x)),t);
   surface(g,(u,t)=>fanPoint(u,t,zAt,()=>ya),floorFinishes.materials[name]);
   if(r>0)surface(g,(u,t)=>fanPoint(u,t,(x)=>fa(x),()=>ya-d.step+t*d.step),M.walnut,80,1,true);
  }
  else{
   // 17 front and 14 rear compartments, as in the current Lyric box chart.
   // Chairs remain illustrative and unnumbered; portable-seat positions vary.
   for(const rank of [0,1]){
    const count=rank===0?17:14,rankY=d.y+rank*1.60,rankOffset=rank*4.05,span=rank===0?30.1:29.3;
    surface(g,(u,t)=>fanPoint(u,t,(x,t)=>fz(x)+rankOffset+t*3.7,()=>rankY),floorFinishes.box);
    for(let i=0;i<count;i++){
     const x=(i+.5-count/2)*span/count,fx=fz(x)+rankOffset,w=span/count;
     for(const xx of [x-w/2,x+w/2]){const partitionZ=fz(xx)+rankOffset+1.85;box(g,M.walnut,xx,rankY+.44,partitionZ,.055,.88,3.65);box(g,M.curtain,xx,rankY+.91,partitionZ,.08,.09,3.65);}
     // The rear partitions follow the same curve as their chairs; an axis-
     // aligned panel can cut into the last chair in the outer compartments.
     for(let j=0;j<4;j++){
      const x0=x-w/2+j*w/4,x1=x-w/2+(j+1)*w/4,z0=fz(x0)+rankOffset+3.65,z1=fz(x1)+rankOffset+3.65;
      const length=Math.hypot(x1-x0,z1-z0),angle=-Math.atan2(z1-z0,x1-x0);
      box(g,M.walnut,(x0+x1)/2,rankY+.56,(z0+z1)/2,length,1.12,.07,angle);
      box(g,M.curtain,(x0+x1)/2,rankY+1.15,(z0+z1)/2,length,.11,.13,angle);
     }
     for(let r=0;r<4;r++)for(const side of [-1,1]){const sx=x+side*.31;boxSeats.push({level:'box',row:'',rowIndex:rank*4+r,number:null,x:sx,z:fz(sx)+rankOffset+.60+r*.82,y:rankY,angle:Math.atan2(sx,Math.max(24,fx+8))*.70});}
    }
   }
   surface(g,(u,t)=>fanPoint(u,t,(x,t)=>fz(x)+3.7+.35*t,()=>d.y+1.6*t),M.walnut);
   surface(g,(u,t)=>fanPoint(u,t,(x,t)=>THREE.MathUtils.lerp(fz(x)+7.75,43.2,t),()=>d.y+1.6),floorFinishes.box);
  }
  // The photograph shows a narrow red padded cap, a finely reeded gold
  // fascia, and sculpted green-and-gold shell fans rather than flat sunbursts.
  const ribs=[],fans=[],frontLeaves=[],soffitLeaves=[],lamps=[],lampPlates=[],lampSteps=[],lampRings=[],lampBosses=[],rail=[];
  surface(g,(u,t)=>{const x=u*half;return[x,d.y-.45+t*1.12,fz(x)-.12*Math.sin(t*Math.PI)];},fascia,96,6,true);
  for(let i=0;i<=96;i++){const x=-half+2*half*i/96;rail.push(V(x,d.y+.69,fz(x)));}
  tube(g,rail,.069,M.curtain);tube(g,rail.map(p=>V(p.x,d.y+.61,p.z)),.035,M.walnut);
  tube(g,rail.map(p=>V(p.x,d.y-.37,p.z)),.055,M.goldLight);tube(g,rail.map(p=>V(p.x,d.y+.56,p.z-.035)),.025,M.goldLight);
  for(let x=-half+.15;x<=half-.15;x+=.14){
   const angle=Math.atan(-(fz(x+.015)-fz(x-.015))/.03);ribs.push({p:[x,d.y+.08,fz(x)-.13],s:[.017,.80,.028],r:[0,angle,0]});
   for(const y of [-.21,.02,.25])frontLeaves.push({p:[x,d.y+y,fz(x)-.16],s:[.24,.22,.38],r:[0,angle+Math.PI,(Math.floor((x+16)/.14)%2?1:-1)*.36]});
  }
  for(let x=-14.45;x<=14.6;x+=1.70){const angle=Math.atan(-(fz(x+.015)-fz(x-.015))/.03);fans.push({p:[x,d.y+.04,fz(x)-.205],r:[0,angle,0]});}
  const soffitFrame=(x,t,drop=0)=>{
   const point=(xx,tt)=>{const z=zUnder(xx,tt);return V(xx,yUnder(xx,z),z);};
   const p=point(x,t),across=point(x+.01,t).sub(point(x-.01,t)).normalize(),along=point(x,t+.001).sub(point(x,t-.001)).normalize();
   const down=across.clone().cross(along).normalize(),up=down.clone().negate(),forward=across.clone().cross(up).normalize();
   return{p:p.addScaledVector(down,drop).toArray(),q:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,up,forward))};
  };
  // Coffered soffits follow the same continuous shell as the structure.
  for(let j=0;j<4;j++){
   const t=.035+j*.145,pts=[];
   for(let i=0;i<=64;i++){const p=fanPoint(-1+2*i/64,t,zUnder,(x,t,z)=>yUnder(x,z)-.025);pts.push(V(...p));}
   tube(g,pts,.033,M.gold);
   // Carved leaf-and-stem edging catches grazing light without a decal.
   const maxX=fanX(1,x=>zUnder(x,t));
   for(let x=-maxX+.13;x<maxX-.13;x+=.21){
    const frame=soffitFrame(x,t,.046),q=frame.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2,0,Math.PI/2+.28)));
    soffitLeaves.push({...frame,q,s:[.30,.20,.46]});
   }
  }
  for(let x=-14.7;x<=15;x+=1.55){
   const ps=[];for(let j=0;j<=12;j++){const t=j/12*.5,z=zUnder(x,t);ps.push(V(x,yUnder(x,z)-.026,z));}tube(g,ps,.025,M.gold);
   for(const t of [.080,.25,.42]){
    // Substantial shallow opal disks in stepped square/octagonal surrounds,
    // visible in the official renovated-house photograph. Centres are inferred.
    const frame=soffitFrame(x,t,.025);lampPlates.push({...frame,s:[.54,.028,.54]});
    lampSteps.push({...soffitFrame(x,t,.052),s:[.275,.030,.275]});
    lamps.push({...soffitFrame(x,t,.100),s:[.213,.041,.213]});
    const ring=soffitFrame(x,t,.080);ring.q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2));
    lampRings.push({...ring,s:[.224,.224,.224]});
    lampBosses.push({...soffitFrame(x,t,.144),s:[.014,.012,.014]});
   }
  }
  batch(g,unit,M.goldLight,ribs,'Fine reeding on balcony fronts');batch(g,leaf,M.gold,frontLeaves,'Carved leaf pattern on balcony fronts');
  for(const part of ornament)batch(g,part.geometry,part.material,fans,'Sculpted scalloped green-and-gold palmettes');
  batch(g,leaf,M.goldLight,soffitLeaves,'Soffit leaf borders');
  batch(g,unit,M.bronze,lampPlates,'Square soffit fixture housings');batch(g,octagonGeo,M.gold,lampSteps,'Octagonal fixture steps');
  batch(g,bezelGeo,M.goldLight,lampRings,'Opal fixture bezels');batch(g,domeGeo,M.lamp,lamps,'Shallow opal soffit diffusers');batch(g,domeGeo,M.bronze,lampBosses,'Small diffuser retaining bosses');
  if(name!=='box')buildAisleFurniture(g,name,seats,curves,M,floorFinishes.stair);
 }
 group.userData.architectureSources=['Deep3Ds Sheet 009','Deep3Ds Sheet 011','Lyric current box seating chart','Lyric renovated-house photograph: palmettes, soffits and opal fixtures','Lyric upper-balcony architectural viewpoints: simple aisle handrails'];
 group.userData.boxCompartments=31;
 return {group,tierGroups,boxSeats};
}
