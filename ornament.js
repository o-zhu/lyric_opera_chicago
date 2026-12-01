import * as THREE from 'three';

/** Reusable sculpted details, reconstructed from the supplied photographic
 * close-ups. These are compact shared meshes, not a flattened photo decal. */
export function createOrnamentLibrary(M) {
  const leaf = leafGeometry();
  const star = starGeometry();
  const emblem = createEmblem(M, leaf);
  const rosette = createRosette(M, leaf);
  for(const part of emblem)part.geometry.name='Photograph-informed torch medallion relief';
  for(const part of rosette)part.geometry.name='Carved twelve-leaf ceiling rosette';
  return { leaf, smallLeaf:leafGeometry(8,3), star, emblem, rosette };
}

function assembler() {
  const parts = new Map();
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  const temp = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  function add(g, mat, pos=[0,0,0], scale=[1,1,1], rot=[0,0,0]) {
    let out = parts.get(mat);
    if (!out) { out={position:[],normal:[],uv:[],index:[]}; parts.set(mat,out); }
    p.set(...pos);s.set(...scale);q.setFromEuler(e.set(...rot));matrix.compose(p,q,s);
    normalMatrix.getNormalMatrix(matrix);
    const a=g.attributes, offset=out.position.length/3;
    if(!a.normal)g.computeVertexNormals();
    for(let i=0;i<a.position.count;i++){
      temp.fromBufferAttribute(a.position,i).applyMatrix4(matrix);out.position.push(temp.x,temp.y,temp.z);
      normal.fromBufferAttribute(a.normal,i).applyMatrix3(normalMatrix).normalize();out.normal.push(normal.x,normal.y,normal.z);
      out.uv.push(a.uv?a.uv.getX(i):0,a.uv?a.uv.getY(i):0);
    }
    if(g.index)for(const i of g.index.array)out.index.push(offset+i);
    else for(let i=0;i<a.position.count;i++)out.index.push(offset+i);
  }
  function finish(){
    return [...parts].map(([material,a])=>{
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(a.position,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(a.normal,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(a.uv,2));geometry.setIndex(a.index);
      geometry.computeBoundingBox();geometry.computeBoundingSphere();
      return {geometry,material};
    });
  }
  return {add,finish};
}

function polygon(a,b) {
  return [[-b,-a],[b,-a],[a,-b],[a,b],[b,a],[-b,a],[-a,b],[-a,-b]];
}
function shapeFrom(points,holes=[]) {
  const s=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
  for(const h of holes)s.holes.push(new THREE.Path([...h].reverse().map(p=>new THREE.Vector2(...p))));
  return s;
}
function relief(shape,depth=.02,bevel=.008) {
  return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,steps:1,curveSegments:12});
}
function ring(a,b,innerA,innerB,depth=.018,bevel=.008){return relief(shapeFrom(polygon(a,b),[polygon(innerA,innerB)]),depth,bevel);}
function rectangle(w,h,depth=.018,bevel=.008){return relief(shapeFrom([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]),depth,bevel);}
function tube(points,radius=.012,segments=24){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');
  return new THREE.TubeGeometry(curve,segments,radius,6,false);
}
function rod(a,b,radius=.008){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
  const g=new THREE.CylinderGeometry(radius,radius,delta.length(),6,1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
  g.translate(...start.add(end).multiplyScalar(.5).toArray());return g;
}
function ellipseRing(rx,ry,thickness,depth=.015){
  const shape=new THREE.Shape();shape.absellipse(0,0,rx,ry,0,Math.PI*2,false,0);
  const hole=new THREE.Path();hole.absellipse(0,0,rx-thickness,ry-thickness,0,Math.PI*2,true,0);shape.holes.push(hole);
  return relief(shape,depth,.006);
}
function ridgeRay(x0,y0,x1,y1,width0,width1,z,height=.014) {
  const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy),nx=-dy/l,ny=dx/l;
  const a=[x0-nx*width0,y0-ny*width0,z],b=[x1-nx*width1,y1-ny*width1,z];
  const c=[x1+nx*width1,y1+ny*width1,z],d=[x0+nx*width0,y0+ny*width0,z];
  const e=[x0,y0,z+height*.3],f=[x1,y1,z+height];
  const p=[...a,...b,...f,...e,...e,...f,...c,...d];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,.5,0,.5,0,.5,1,.5,1,1,0,1],2));
  g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);g.computeVertexNormals();return g;
}

function createEmblem(M,leaf) {
  const A=assembler(),add=A.add;
  const bead=new THREE.SphereGeometry(1,8,5);
  const octRadius=(a,b,t)=>Math.min(a/Math.max(Math.abs(Math.cos(t)),Math.abs(Math.sin(t))), (a+b)/(Math.abs(Math.cos(t))+Math.abs(Math.sin(t))));
  // Pierced rays are raised facets over a blue-green recessed field.
  add(rectangle(3.13,3.15,.02),M.grille,[0,-.04,.12]);
  add(rectangle(3.24,.048,.025),M.gold,[0,1.56,.23]);
  add(rectangle(3.24,.048,.025),M.gold,[0,-1.64,.23]);
  for(const x of [-1.60,1.60])add(rectangle(.048,3.24,.025),M.gold,[x,-.04,.23]);
  for(let i=0;i<112;i++){
    const a=i*Math.PI*2/112,inner=octRadius(1.34,.57,a),outer=Math.min(1.53/Math.max(.001,Math.abs(Math.cos(a))),1.50/Math.max(.001,Math.abs(Math.sin(a))));
    if(outer<inner+.015)continue;
    const ca=Math.cos(a),sa=Math.sin(a),width=Math.PI/112*.87;
    add(ridgeRay(ca*inner,sa*inner,ca*outer,sa*outer,inner*width,outer*width,.205,.028),i%7===0?M.highlight:M.gold);
    if(i%4===0)add(rod([ca*(inner+.04),sa*(inner+.04),.24],[ca*(outer-.02),sa*(outer-.02),.25],.005),M.highlight);
  }
  // A bevelled, layered octagonal surround: gold ovolo, ivory fascia, beaded inner lip.
  add(relief(shapeFrom(polygon(1.35,.57)),.025,.012),M.antique,[0,0,.20]);
  add(ring(1.35,.57,1.292,.545,.034,.013),M.gold,[0,0,.228]);
  add(ring(1.284,.542,1.080,.455,.033,.012),M.ivory,[0,0,.259]);
  add(ring(1.082,.456,1.030,.434,.030,.009),M.highlight,[0,0,.285]);
  add(relief(shapeFrom(polygon(1.027,.433)),.025,.006),M.coral,[0,0,.272]);
  add(ring(1.023,.431,1.001,.423,.012,.004),M.antique,[0,0,.308]);
  const border=polygon(1.054,.445);
  for(let edge=0;edge<8;edge++){
    const a=border[edge],b=border[(edge+1)%8],d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(2,Math.round(d/.073));
    for(let j=0;j<n;j++){const t=(j+.5)/n;add(bead,M.gold,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.338],[.021,.021,.014]);}
  }
  // Eight families of fine rays; rose wedges remain visible between the fans.
  for(let sector=0;sector<8;sector++)for(let j=0;j<15;j++){
    const a=sector*Math.PI/4+(j-7)*.041,ca=Math.cos(a),sa=Math.sin(a);
    const outer=octRadius(.984,.414,a),inner=.11+Math.abs(j-7)*.006;
    add(ridgeRay(ca*inner,sa*inner+.045,ca*outer,sa*outer,.0025,.009,.321,.012),j%4?M.gold:M.highlight);
  }
  // Three laurel clasps lie over the octagonal moulding, not plain cross bars.
  for(const [x,y,angle] of [[-1.30,0,Math.PI/2],[1.30,0,-Math.PI/2],[0,1.30,0]]){
    const clasp=assembler();clasp.add(rectangle(.205,.48,.03,.007),M.antique,[0,0,0]);
    clasp.add(rectangle(.165,.455,.025,.005),M.gold,[0,0,.027]);
    for(let k=0;k<5;k++)for(const sign of [-1,1])clasp.add(leaf,M.highlight,[sign*.043,-.17+k*.076,.055],[.20,.14,.32],[0,0,-sign*.68]);
    clasp.add(rod([0,-.22,.056],[0,.21,.056],.008),M.highlight);
    for(const part of clasp.finish())add(part.geometry,part.material,[x,y,.331],[1,1,1],[0,0,angle]);
  }
  // Slender openwork torch/candelabrum, read from the close-up photograph.
  add(rectangle(.27,.94,.022,.012),M.grille,[0,-.42,.38]);
  for(const x of [-.145,.145])add(rod([x,-.91,.44],[x,.12,.44],.019),M.highlight);
  for(let row=0;row<8;row++)for(let col=0;col<3;col++){
    const x=-.105+col*.105,y=-.83+row*.095,r=.048;
    const pts=[[x-r,y,.435],[x,y+r,.435],[x+r,y,.435],[x,y-r,.435]];
    for(let j=0;j<4;j++)add(rod(pts[j],pts[(j+1)%4],.0065),M.gold);
    if(row%2===0)add(bead,M.highlight,[x,y,.45],[.012,.012,.011]);
  }
  // Turned columns, fluted stems, paired dishes and the small central upper cup.
  const columnProfile=[[.055,-.91],[.055,-.86],[.039,-.83],[.031,-.74],[.026,.18],[.043,.21],[.048,.25],[.031,.28],[.031,.32]];
  const column=new THREE.LatheGeometry(columnProfile.map(p=>new THREE.Vector2(...p)),12);
  const cup=new THREE.LatheGeometry([[.028,-.07],[.043,-.03],[.078,0],[.149,.035],[.177,.045],[.178,.065],[.149,.075]].map(p=>new THREE.Vector2(...p)),16);
  for(const x of [-.245,.245]){
    add(column,M.gold,[x,0,.46]);add(cup,M.highlight,[x,.34,.46]);
    for(const y of [-.86,-.75,.18,.24])add(new THREE.TorusGeometry(y<0?.043:.044,.007,5,12),M.highlight,[x,y,.46],[1,1,1],[Math.PI/2,0,0]);
    for(const sign of [-1,1])add(rod([x+sign*.018,-.71,.477],[x+sign*.018,.15,.477],.005),M.highlight);
  }
  add(rod([0,.26,.425],[0,.60,.425],.022),M.gold);
  add(cup,M.highlight,[0,.63,.425],[.80,.80,.80]);
  for(let k=0;k<7;k++)for(const sign of [-1,1]){
    const y=-.10+k*.077;
    add(leaf,M.gold,[sign*(.053-.004*k),y,.474],[.34-.016*k,.192-.012*k,.55],[0,0,-sign*.54]);
  }
  add(leaf,M.highlight,[0,.43,.47],[.22,.26,.55]);
  for(const y of [-.90,-.81,-.26])add(rectangle(.36,.031,.03,.005),M.gold,[0,y,.445]);
  // Acanthus feet and curled volutes; the front oval is a hollow moulded ring.
  for(const sign of [-1,1]){
    const scroll=[[sign*.17,-.91,.45],[sign*.37,-.94,.46],[sign*.48,-1.03,.47],[sign*.46,-1.12,.48],[sign*.35,-1.14,.48],[sign*.30,-1.08,.49],[sign*.35,-1.045,.49],[sign*.39,-1.08,.49]];
    add(tube(scroll,.018,34),M.highlight);
    for(let k=0;k<4;k++)add(leaf,M.gold,[sign*(.19+k*.075),-1.13+k*.025,.435],[.35,.29,.6],[0,0,-sign*(.50+k*.20)]);
    add(tube([[sign*.07,-1.18,.43],[sign*.31,-1.23,.45],[sign*.51,-1.18,.43],[sign*.55,-1.12,.42]],.017,18),M.gold);
  }
  add(rectangle(1.10,.059,.06,.009),M.antique,[0,-1.25,.395]);
  add(rectangle(1.06,.042,.04,.009),M.gold,[0,-1.214,.444]);
  add(ellipseRing(.18,.153,.026,.03),M.highlight,[0,-1.08,.48]);
  const oval=new THREE.CircleGeometry(1,24);add(oval,M.antique,[0,-1.08,.488],[.148,.124,1]);
  for(let j=-2;j<=2;j++)add(rod([j*.04,-1.17,.495],[j*.04,-.99,.495],.005),M.gold);
  for(const x of [-.094,.094])add(leaf,M.highlight,[x,-.98,.47],[.20,.20,.4],[0,0,-Math.sign(x)*.6]);
  return A.finish();
}

function createRosette(M,leaf){
  const A=assembler();
  const base=new THREE.CircleGeometry(.25,32);
  A.add(base,M.antique,[0,0,.01]);
  A.add(ellipseRing(.255,.255,.018,.015),M.gold,[0,0,.018]);
  A.add(ellipseRing(.214,.214,.010,.012),M.highlight,[0,0,.028]);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    A.add(leaf,i%2?M.gold:M.highlight,[-Math.sin(a)*.115,Math.cos(a)*.115,.039],[.37,.24,.45],[0,0,a]);
  }
  A.add(new THREE.SphereGeometry(.047,12,6),M.highlight,[0,0,.059],[1,1,.65]);
  return A.finish();
}

export function leafGeometry(segments=10,acrossCount=5) {
  const positions=[],uv=[],index=[];
  for(let j=0;j<=segments;j++){
    const t=j/segments,y=t-.5;
    const width=.23*Math.sin(Math.PI*t)*(.87+.13*Math.cos(t*Math.PI*8));
    for(let across=0;across<acrossCount;across++){
      const u=across/(acrossCount-1)*2-1;
      const lift=Math.sin(Math.PI*t)*(.012+(1-Math.abs(u))*.068)+.009*Math.sin(t*Math.PI*2);
      positions.push(u*width,y,lift);uv.push(across/(acrossCount-1),t);
    }
  }
  for(let j=0;j<segments;j++)for(let k=0;k<acrossCount-1;k++){
    const a=j*acrossCount+k,b=a+1,c=a+acrossCount,d=c+1;index.push(a,b,d,a,d,c);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}

function starGeometry(){
  const p=[],uv=[],idx=[];
  // Eight slender, folded spear points, with smaller diagonal rays.
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,r=i%2?.43:.58,w=.095,ca=Math.cos(a),sa=Math.sin(a),o=p.length/3;
    const pts=[[0,0,.050],[ca*r,sa*r,0],[-sa*w,ca*w,0],[sa*w,-ca*w,0]];
    for(const q of pts){p.push(...q);uv.push(q[0]+.5,q[1]+.5);}
    idx.push(o,o+1,o+2,o,o+3,o+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}

/** Hand-stencilled leafwork is a painted surface in the reference. A small
 * original deterministic canvas tile reproduces that material vocabulary. */
export function makeCeilingStencilMaterial(base) {
  if(typeof document==='undefined')return base.clone();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#e5d6bd';ctx.fillRect(0,0,768,768);
  let seed=8279;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<9000;i++){
    ctx.fillStyle=`rgba(${random()>.5?'95,66,37':'255,249,226'},${.014+random()*.025})`;
    ctx.fillRect(random()*768,random()*768,1+random()*4,1+random()*4);
  }
  function leaf(x,y,length,width,angle,tone){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=tone;
    ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-width,-length*.2,-width*.6,-length*.75,0,-length);
    ctx.bezierCurveTo(width*.6,-length*.75,width,-length*.2,0,0);ctx.fill();
    ctx.strokeStyle='rgba(228,206,158,.64)';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(0,-3);ctx.lineTo(0,-length*.84);ctx.stroke();ctx.restore();
  }
  for(let row=-1;row<5;row++)for(let col=-1;col<5;col++){
    const x=col*192+(row%2?96:0),y=row*192;
    for(let branch=0;branch<6;branch++){
      const angle=branch*Math.PI/3;
      for(let tier=0;tier<2;tier++)for(const sign of [-1,1]){
        const r=22+tier*26,bx=x+Math.sin(angle)*r,by=y-Math.cos(angle)*r;
        leaf(bx,by,40-tier*8,13-tier*2,angle+sign*.53,'rgba(134,101,59,.31)');
      }
      leaf(x+Math.sin(angle)*56,y-Math.cos(angle)*56,29,8,angle,'rgba(140,103,53,.34)');
    }
    ctx.fillStyle='rgba(133,100,57,.28)';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.name='Original leaf stencil / photograph-informed';
  texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;texture.generateMipmaps=true;
  const material=base.clone();material.name='Lyric / ivory with hand-stencilled leafwork';
  material.color.set(0xffffff);material.map=texture;material.metalness=.12;material.roughness=.72;
  material.normalScale?.set(.11,.11);material.envMapIntensity=.70;
  return material;
}
