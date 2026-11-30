import * as THREE from 'three';
import { leafGeometry } from './ornament.js';

/** Small reusable architectural studies, drawn from the public renovation
 * photographs. These are original geometric approximations, not image cutouts.
 * Coordinates are metres, with +Z facing into the auditorium. */
export function createWallDetailLibrary(M) {
  const leaf=leafGeometry(10,5);
  // The ribbons repeat thousands of times at a width of only 10–15 cm.
  // A 20-triangle ridged blade preserves the silhouette and relief while
  // reserving the denser leaf mesh for prominent door and sconce sculpture.
  const borderLeaf=leafGeometry(5,3);
  const pair=assemble();
  for(const sign of [-1,1]) {
    pair.add(borderLeaf,M.gold,[sign*.052,.012,.0],[.29,.205,.42],[0,0,-sign*.76]);
  }
  pair.add(rod([0,-.09,.008],[0,.115,.008],.008),M.gold);
  const door=assemble();
  // The split segmental pediment is dark wood, with a fine gilt inner bead.
  // Its scroll returns leave the centre open for the fluted fountain finial.
  for(const sign of [-1,1]) {
    const points=[[-.96,.055],[-.80,.21],[-.52,.39],[-.26,.47],[-.12,.405],[-.09,.28],[-.18,.235],[-.26,.30],[-.29,.35],[-.50,.285],[-.72,.145],[-.80,.04]];
    const shape=new THREE.Shape();
    shape.moveTo(sign*points[0][0],points[0][1]);
    shape.bezierCurveTo(sign*points[1][0],points[1][1],sign*points[2][0],points[2][1],sign*points[3][0],points[3][1]);
    shape.bezierCurveTo(sign*points[4][0],points[4][1],sign*points[5][0],points[5][1],sign*points[6][0],points[6][1]);
    shape.quadraticCurveTo(sign*points[7][0],points[7][1],sign*points[8][0],points[8][1]);
    shape.quadraticCurveTo(sign*points[9][0],points[9][1],sign*points[10][0],points[10][1]);
    shape.lineTo(sign*points[11][0],points[11][1]);shape.closePath();
    door.add(extrude(shape,.09,.012),M.woodLight,[0,0,.10]);
    door.add(tube([[-.92*sign,.075,.217],[-.70*sign,.245,.217],[-.47*sign,.37,.217],[-.27*sign,.422,.217],[-.16*sign,.35,.217],[-.19*sign,.29,.217]],.013,24),M.antique);
    door.add(tube([[-.80*sign,.051,.224],[-.59*sign,.21,.224],[-.40*sign,.30,.224],[-.29*sign,.35,.224]],.012,18),M.highlight);
    for(let k=0;k<10;k++) {
      const t=k/10,x=sign*(.82-.54*t),y=.105+.26*Math.sin(t*Math.PI*.51);
      door.add(rod([x,y,.219],[x-sign*.027,y+.047,.219],.009),M.gold);
    }
  }
  for(const [w,y,h,d] of [[1.90,0,.085,.24],[1.74,-.09,.10,.19],[1.60,-.17,.07,.15]])
    door.add(new THREE.BoxGeometry(w,h,d),M.woodLight,[0,y,.08]);
  door.add(new THREE.BoxGeometry(1.91,.023,.26),M.antique,[0,.038,.08]);
  // Narrow ribs flare out of a central stem into a fan-shaped cup, rather
  // than the seven disconnected spikes in the earlier reconstruction.
  const fountain=new THREE.Shape();
  fountain.moveTo(-.065,-.10);fountain.lineTo(.065,-.10);
  fountain.bezierCurveTo(.07,.18,.08,.42,.43,.67);fountain.lineTo(.46,.70);
  fountain.quadraticCurveTo(.22,.76,0,.72);fountain.quadraticCurveTo(-.22,.76,-.46,.70);
  fountain.lineTo(-.43,.67);fountain.bezierCurveTo(-.08,.42,-.07,.18,-.065,-.10);fountain.closePath();
  door.add(extrude(fountain,.036,.006),M.gold,[0,0,.25]);
  for(let i=-7;i<=7;i++) {
    const t=i/7,tip=[t*.427,.70-.027*Math.abs(t),.301];
    door.add(tube([[t*.043,-.07,.301],[t*.055,.18,.309],[t*.20,.49,.311],tip],.0075,18),i%3?M.highlight:M.antique);
  }
  door.add(tube([[-.45,.704,.306],[-.23,.737,.314],[0,.735,.317],[.23,.737,.314],[.45,.704,.306]],.014,28),M.highlight);
  for(const sign of [-1,1])for(let i=0;i<4;i++) {
    const angle=-sign*(.54+i*.24);
    door.add(leaf,M.gold,[sign*(.10+i*.076),.025-i*.025,.32],[.29,.42-i*.034,.5],[0,0,angle]);
  }
  door.add(new THREE.SphereGeometry(1,12,7),M.highlight,[0,-.105,.34],[.16,.07,.026]);
  // A compact leaf-and-bowl wall light, with a visible glass lamp and a
  // perforated-looking collar. Physical light positions remain decor-owned.
  const sconce=assemble();
  sconce.add(leaf,M.antique,[0,-.13,0],[.31,.36,.8]);
  sconce.add(leaf,M.gold,[0,-.12,.035],[.19,.29,.5]);
  const bowlShape=new THREE.Shape();
  bowlShape.moveTo(-.135,.08);bowlShape.lineTo(.135,.08);bowlShape.quadraticCurveTo(.102,-.055,0,-.075);bowlShape.quadraticCurveTo(-.102,-.055,-.135,.08);
  sconce.add(extrude(bowlShape,.072,.006),M.gold,[0,0,.06]);
  sconce.add(tube([[-.142,.084,.138],[0,.069,.18],[.142,.084,.138]],.014,16),M.highlight);
  for(let i=-2;i<=2;i++)sconce.add(leaf,M.gold,[i*.037,.10+Math.abs(i)*.012,.11],[.11,.20,.4],[0,0,-i*.22]);
  sconce.add(new THREE.SphereGeometry(1,12,8),M.glow,[0,.13,.155],[.060,.095,.049]);
  const pairParts=pair.finish('Gilded paired-leaf border repeat');
  const doorParts=door.finish('Split pediment and fluted fountain finial');
  const sconceParts=sconce.finish('Leaf and bowl aisle sconce');
  return {pair:pairParts,doorCrown:doorParts,sconce:sconceParts};
}

/** The reference has a green veined rectangular inset above the curtains.
 * Its material identity is uncertain: this restrained original texture
 * reproduces the visible colour and branching veins without asserting stone. */
export function makeGreenInlayMaterial(base) {
  const material=base.clone();material.name='Lyric / green veined inset';
  material.color.set(0xb5bc9f);material.metalness=.08;material.roughness=.69;
  material.normalMap=null;material.bumpMap=null;material.roughnessMap=null;
  if(typeof document==='undefined'){material.map=null;return material;}
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  let seed=191929;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const data=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const noise=Math.sin(x*.023+y*.027)+.57*Math.sin(x*.057-y*.049)+.35*Math.sin(x*.131+y*.09)+random()*.3;
    const i=(y*w+x)*4;data.data[i]=141+noise*12;data.data[i+1]=159+noise*11;data.data[i+2]=141+noise*8;data.data[i+3]=255;
  }
  ctx.putImageData(data,0,0);
  for(let i=0;i<30;i++) {
    let x=random()*w,y=random()*h;
    const direction=random()>.5?1:-1;
    ctx.beginPath();ctx.moveTo(x,y);
    for(let j=0;j<11;j++) {x+=direction*(8+random()*25);y+=(random()-.48)*32;ctx.lineTo(x,y);}
    ctx.lineWidth=.7+random()*2.3;ctx.strokeStyle=i%3?'rgba(76,108,92,.32)':'rgba(231,230,199,.63)';ctx.stroke();
  }
  for(let i=0;i<7;i++) {
    const x=(i+.25)*w/7;ctx.beginPath();ctx.moveTo(x,-10);
    ctx.bezierCurveTo(x+24,42,x-47,80,x+65,205);ctx.lineWidth=2.6;ctx.strokeStyle='rgba(218,222,193,.44)';ctx.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.name='Original green veined panel study';texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=8;texture.generateMipmaps=true;material.map=texture;material.color.set(0xffffff);
  return material;
}

function extrude(shape,depth=.025,bevel=.005){return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,steps:1,curveSegments:14});}
function tube(points,r=.01,segments=20){return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),segments,r,6,false);}
function rod(a,b,r=.01){const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),d=q.clone().sub(p);const g=new THREE.CylinderGeometry(r,r,d.length(),6,1);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));g.translate(...p.add(q).multiplyScalar(.5).toArray());return g;}
function assemble(){
  const batches=new Map(),m=new THREE.Matrix4(),q=new THREE.Quaternion(),nmat=new THREE.Matrix3(),v=new THREE.Vector3(),n=new THREE.Vector3();
  function add(g,material,position=[0,0,0],scale=[1,1,1],rotation=[0,0,0]){
    let b=batches.get(material);if(!b){b={p:[],n:[],uv:[],index:[]};batches.set(material,b);}
    m.compose(new THREE.Vector3(...position),q.setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(...scale));nmat.getNormalMatrix(m);
    if(!g.attributes.normal)g.computeVertexNormals();const a=g.attributes,offset=b.p.length/3;
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i).applyMatrix4(m);b.p.push(...v.toArray());n.fromBufferAttribute(a.normal,i).applyMatrix3(nmat).normalize();b.n.push(...n.toArray());b.uv.push(a.uv?.getX(i)||0,a.uv?.getY(i)||0);
    }
    if(g.index)for(const i of g.index.array)b.index.push(offset+i);else for(let i=0;i<a.position.count;i++)b.index.push(offset+i);
  }
  function finish(name){return [...batches].map(([material,b])=>{const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));geometry.setIndex(b.index);geometry.computeBoundingSphere();geometry.name=name;return{geometry,material};});}
  return{add,finish};
}
