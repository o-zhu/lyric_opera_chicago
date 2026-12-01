import * as THREE from 'three';

// Local forward is -Z; floor anchor is the origin. The occupied envelope is
// deliberately unchanged so calibrated seating and rail clearances stay valid.
export const CHAIR_ENVELOPE = Object.freeze({minX:-.29,maxX:.29,minY:0,maxY:1.13,minZ:-.34,maxZ:.34});
export const PAN_CLOSED_ANGLE = 1.36;
export function panPoseMatrix(angle=PAN_CLOSED_ANGLE) {
  return new THREE.Matrix4().makeTranslation(0,.445,-.054)
    .multiply(new THREE.Matrix4().makeRotationX(angle))
    .multiply(new THREE.Matrix4().makeTranslation(0,-.445,.054));
}

/** Shared, smooth geometry interpreted from the 2021 renovation photograph.
 * Neither exact furniture shop drawings nor dimensions have been published. */
export function createChairGeometries() {
  const contour=roundedContour(.422,.634,.061,3).map(([x,y])=>[x*(.96+.04*(y+.317)/.634),y]);
  const backMap=(x,y,d)=>[x,.757+y,.176+d+.125*y+.018*(x/.225)**2-.018*Math.exp(-(((y+.115)/.15)**2))];
  const back=padded(contour,[[.25,-.051],[.62,-.047],[.93,-.028],[1,0],[.975,.030]],backMap,
    {frontDepth:-.052,backDepth:.035});
  const shell=padded(roundedContour(.442,.656,.066,3),[[1,.032],[.97,.056]],backMap,
    {front:false,backDepth:.064});
  const panContour=roundedContour(.422,.447,.062,3);
  const panMap=(x,z,d)=>[x,.447-d-.014*(z/.23),z-.054];
  const pan=padded(panContour,[[.28,-.052],[.70,-.049],[1,-.006],[.96,.026]],panMap,
    {frontDepth:-.054,backDepth:.033});
  const panWood=padded(roundedContour(.442,.463,.069,3),[[1,.026],[.945,.047]],panMap,
    {front:false,backDepth:.064});
  const arms=[],metal=[],feet=[];
  for(const side of [-1,1]) {
    arms.push(padded(roundedContour(.057,.376,.026,1),[[.96,-.024],[1,.007]],
      (x,z,d)=>[x+side*.224,.628-d,z-.005],{frontDepth:-.027,backDepth:.010}));
    metal.push(beam([side*.173,.014,.130],[side*.173,.646,.063],.026,.042));
    metal.push(beam([side*.173,.445,.087],[side*.173,.445,-.054],.025,.035));
    const foot=new THREE.BoxGeometry(.092,.018,.174);foot.translate(side*.173,.009,.127);feet.push(foot);
  }
  const axle=new THREE.CylinderGeometry(.023,.023,.372,8,1);
  axle.rotateZ(Math.PI/2);axle.translate(0,.445,-.054);metal.push(axle);
  return {
    back, pan, wood:merge([shell,...arms]), panWood, metal:merge(metal), feet:merge(feet),
    pipe:ribbon(contour,.956,.983,(x,y)=>backMap(x,y,-.022)),
    panPipe:ribbon(panContour,.955,.982,(x,y)=>panMap(x,y,-.011)),
  };
}

/** Official Lyric renovation notes distinguish refurbished movable box chairs
 * from Series fixed seating. This is a restrained interpretation, not a claim
 * to recovered joinery or an exact furniture survey. */
export function createBoxChairGeometries() {
  const contour=roundedContour(.414,.545,.070,3);
  const backMap=(x,y,d)=>[x,.761+y,.188+d+.16*y+.022*(x/.22)**2];
  const back=padded(contour,[[.25,-.037],[.65,-.035],[1,-.006],[.96,.026]],backMap,
    {frontDepth:-.038,backDepth:.034});
  const pc=roundedContour(.432,.438,.063,3), panMap=(x,z,d)=>[x,.463-d,z-.036];
  const pan=padded(pc,[[.25,-.039],[.65,-.037],[1,-.004],[.96,.025]],panMap,
    {frontDepth:-.040,backDepth:.030});
  const wood=[];
  for(const side of [-1,1]) {
    wood.push(beam([side*.204,.001,-.209],[side*.194,.451,-.187],.027,.027));
    wood.push(beam([side*.204,.001,.222],[side*.193,1.009,.237],.027,.030));
    wood.push(beam([side*.196,.417,-.199],[side*.196,.417,.216],.025,.033));
    wood.push(beam([side*.194,.441,-.164],[side*.224,.627,-.125],.023,.025));
    wood.push(padded(roundedContour(.055,.370,.024,1),[[.96,-.023],[1,.008]],
      (x,z,d)=>[x+side*.224,.640-d,z-.004],{frontDepth:-.026,backDepth:.010}));
  }
  for(const z of [-.199,.216])wood.push(beam([-.196,.417,z],[.196,.417,z],.025,.033));
  wood.push(ribbon(roundedContour(.448,.581,.079,3),.88,1,(x,y)=>backMap(x,y,.037)));
  // A rear-facing copy gives the timber frame real visibility from behind.
  const rear=wood.at(-1).clone();rear.setIndex(Array.from(rear.index.array).reduce((out,_,i,arr)=>{
    if(i%3===0)out.push(arr[i],arr[i+2],arr[i+1]);return out;
  },[]));rear.computeVertexNormals();wood.push(rear);
  return {back,pan,wood:merge(wood),pipe:merge([
    ribbon(contour,.956,.984,(x,y)=>backMap(x,y,-.019)),
    ribbon(pc,.955,.984,(x,y)=>panMap(x,y,-.011)),
  ])};
}

/** Cast-metal original aisle standard: scrolls, reeding, beads, leaf borders,
 * woven upper field, and the discreet new LED under its shallow hood. */
export function createAisleStandardGeometries() {
  const base=[],gold=[],light=[];
  base.push(padded(roundedContour(.274,.599,.026,2),[[1,-.008],[.98,.008]],
    (u,v,d)=>[d,.315+v,-u-.025],{frontDepth:-.008,backDepth:.009}));
  const ridge=(x,y,z,w,h,d,tilt=0)=>{
    const p=[0,-h/2,-d/2,w/2,-h/2,0,0,-h/2,d/2,0,h/2,-d/2,w/2,h/2,0,0,h/2,d/2];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,.5,0,1,0,0,1,.5,1,1,1],2));
    g.setIndex([0,3,4,0,4,1,1,4,5,1,5,2]);g.rotateX(tilt);g.translate(x,y,z);g.computeVertexNormals();gold.push(g);
  };
  for(const z of [-.150,.100])ridge(.011,.315,z,.016,.563,.015);
  for(const z of [-.127,.077])ridge(.014,.309,z,.011,.542,.008);
  for(const y of [.040,.591])ridge(.014,y,-.025,.018,.017,.263);
  for(const z of [-.105,-.065,-.025,.015,.055]) {
    ridge(.014,.254,z,.014,.365,.008);
    for(let k=0;k<6;k++) {
      const bead=new THREE.OctahedronGeometry(.0055,0);bead.scale(.50,1,1);bead.translate(.023,.100+k*.053,z);gold.push(bead);
    }
  }
  // Gilt leaf-chain relief down the two margins.
  for(const side of [-1,1])for(let j=0;j<9;j++) {
    const y=.090+j*.055,z=-.025+side*.115;
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([
      .021,y-.016,z,.027,y,z+side*.010,.022,y+.019,z,.025,y,z-side*.005],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([.5,0,1,.5,.5,1,0,.5],2));
    g.setIndex(side>0?[0,2,1,0,3,2]:[0,1,2,0,2,3]);g.computeVertexNormals();gold.push(g);
  }
  // Fine diagonal rods, with depth rather than an opaque painted lattice.
  for(let j=-3;j<=3;j++)for(const tilt of [-.54,.54])ridge(.017,.503,-.025+j*.030,.011,.124,.007,tilt);
  // Quarter ellipsoid: outward X protrusion stays under 30mm.
  const hood=new THREE.SphereGeometry(1,12,4,0,Math.PI,0,Math.PI/2);
  hood.scale(.023,.030,.094);hood.translate(.010,.414,-.025);gold.push(hood);
  const lamp=new THREE.PlaneGeometry(.135,.012);lamp.rotateY(Math.PI/2);lamp.translate(.029,.414,-.025);light.push(lamp);
  for(const y of [.566,.052])for(const side of [-1,1]) {
    const path=new THREE.CatmullRomCurve3([
      new THREE.Vector3(.018,y-.020,-.025+side*.072),
      new THREE.Vector3(.024,y-.008,-.025+side*.112),
      new THREE.Vector3(.025,y+.014,-.025+side*.104),
      new THREE.Vector3(.023,y+.015,-.025+side*.080),
      new THREE.Vector3(.021,y+.003,-.025+side*.078),
    ]);
    gold.push(new THREE.TubeGeometry(path,8,.0045,4,false));
  }
  const foot=new THREE.BoxGeometry(.023,.030,.283);foot.translate(0,.015,-.025);
  return {base:merge(base),foot,gold:merge(gold),light:merge(light)};
}

export function roundedContour(w,h,r,steps=2) {
  const contour=[];
  const corners=[[w/2-r,h/2-r,0],[-w/2+r,h/2-r,Math.PI/2],[-w/2+r,-h/2+r,Math.PI],[w/2-r,-h/2+r,Math.PI*1.5]];
  for(const [cx,cy,a] of corners)for(let k=0;k<=steps;k++) {
    const theta=a+k/steps*Math.PI/2;contour.push([cx+Math.cos(theta)*r,cy+Math.sin(theta)*r]);
  }
  return contour;
}

function padded(contour,rings,map,{front=true,back=true,frontDepth=rings[0][1],backDepth=rings.at(-1)[1]}={}) {
  const positions=[],uv=[],indices=[],n=contour.length;
  const maxX=Math.max(...contour.map(p=>Math.abs(p[0]))),maxY=Math.max(...contour.map(p=>Math.abs(p[1])));
  for(const [scale,depth] of rings)for(const [x,y] of contour) {
    positions.push(...map(x*scale,y*scale,depth));uv.push(.5+scale*x/(2*maxX),.5+scale*y/(2*maxY));
  }
  for(let ring=0;ring<rings.length-1;ring++)for(let j=0;j<n;j++) {
    const k=(j+1)%n,a=ring*n+j,b=ring*n+k,c=(ring+1)*n+j,d=(ring+1)*n+k;
    indices.push(a,d,c,a,b,d);
  }
  if(front) {const center=positions.length/3;positions.push(...map(0,0,frontDepth));uv.push(.5,.5);for(let j=0;j<n;j++)indices.push(center,(j+1)%n,j);}
  if(back) {const center=positions.length/3;positions.push(...map(0,0,backDepth));uv.push(.5,.5);const base=(rings.length-1)*n;for(let j=0;j<n;j++)indices.push(center,base+j,base+(j+1)%n);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}

function ribbon(contour,inner,outer,map) {
  const positions=[],uv=[],indices=[],n=contour.length;
  for(const scale of [inner,outer])for(const [x,y] of contour) {positions.push(...map(x*scale,y*scale));uv.push(x+.5,y+.5);}
  for(let j=0;j<n;j++) {const k=(j+1)%n;indices.push(j,n+k,n+j,j,k,n+k);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}

function beam(start,end,width,depth) {
  const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end),v=b.clone().sub(a);
  const g=new THREE.BoxGeometry(width,v.length(),depth);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
  g.translate(...a.add(b).multiplyScalar(.5));return g;
}

export function merge(geometries) {
  const positions=[],normals=[],uv=[],indices=[];let offset=0;
  for(const g of geometries) {
    const p=g.attributes.position,n=g.attributes.normal,t=g.attributes.uv;
    positions.push(...p.array);normals.push(...n.array);uv.push(...(t?t.array:new Float32Array(p.count*2)));
    if(g.index)for(const i of g.index.array)indices.push(i+offset);else for(let i=0;i<p.count;i++)indices.push(i+offset);
    offset+=p.count;
  }
  const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));result.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));result.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));result.setIndex(indices);result.computeBoundingBox();result.computeBoundingSphere();return result;
}
