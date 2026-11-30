import * as THREE from 'three';
import { ARCH } from './architecture.js';
import { createOrnamentLibrary, makeCeilingStencilMaterial } from './ornament.js';
import { createWallDetailLibrary, makeGreenInlayMaterial } from './wall-details.js';

/**
 * The eight ascending ceiling bays and their decorated wall fields follow the
 * public Deep3Ds section and reflected ceiling plan. Ornament is reconstructed
 * from Architectural Forum plates 87/88 and contemporary Schuler Shook photos.
 * Raster-scaled architectural estimates, not a survey or a scanned mesh.
 */
export function buildDecor({ materials = {} } = {}) {
  const group = new THREE.Group();
  group.name = 'Drawing-informed auditorium architecture';
  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'Eight ascending coffers and rolled cornices';
  const wallGroup = new THREE.Group();
  wallGroup.name = 'Rising Art Deco wall bays';
  group.add(ceilingGroup, wallGroup);
  const sideGroups = [-1, 1].map(sign => {
    const g = new THREE.Group();
    g.name = sign > 0 ? 'House right ornament' : 'House left ornament';
    wallGroup.add(g);
    return g;
  });
  const standard = (color, roughness = .57, metalness = 0) =>
    new THREE.MeshStandardMaterial({color, roughness, metalness});
  const tinted = (material,color) => {
    const result=material.clone(); result.color.set(color); return result;
  };
  const M = {
    gold: materials.gold || standard(0xb89553,.42,.5),
    highlight: materials.goldLight || standard(0xd8bd7c,.43,.38),
    antique: materials.bronze || standard(0x76572b,.6,.43),
    dark: materials.teal || standard(0x263c38,.81,.05),
    ivory: materials.ivory || standard(0xc5b294,.91),
    blush: materials.rose || standard(0xb57d71,.84),
    coral: materials.rose ? tinted(materials.rose,0xc39383) : standard(0xc39383,.78),
    wood: materials.walnut || materials.wood || standard(0x38251b,.65),
    woodLight: materials.wood || standard(0x694c30,.65),
    velvet: materials.curtain || new THREE.MeshPhysicalMaterial({
      color:0x6e1021,roughness:.96,metalness:0,sheen:.5,
      sheenColor:new THREE.Color(0x9a3a35),sheenRoughness:.9,side:THREE.DoubleSide
    }),
    glow: new THREE.MeshStandardMaterial({
      color:0xffe6b3,emissive:0xffca78,emissiveIntensity:2.3,roughness:.45
    })
  };
  M.grille=tinted(M.dark,0x283c3d); M.grille.roughness=.79;
  M.painted=makeCeilingStencilMaterial(M.ivory);
  M.inlay=makeGreenInlayMaterial(M.ivory);
  M.exit=makeExitSignMaterial();
  const ornament=createOrnamentLibrary(M);
  const details=createWallDetailLibrary(M);
  const boxGeo = new THREE.BoxGeometry(1,1,1);
  const cylinderGeo = new THREE.CylinderGeometry(1,1,1,10,1);
  const fineCylinderGeo = new THREE.CylinderGeometry(1,1,1,6,1);
  const beadGeo = new THREE.SphereGeometry(1,8,4);
  const leafGeo = ornament.smallLeaf, curtainGeo = makeCurtain();
  const batches = new Map(), surfaces = new Map();
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  const up = new THREE.Vector3(0,1,0);
  const lightFixtures = [];
  function add(parent, geometry, material, position, scale=[1,1,1], rotation=[0,0,0]) {
    const key=parent.uuid+':'+geometry.uuid+':'+material.uuid;
    let batch=batches.get(key);
    if(!batch){batch={parent,geometry,material,transforms:[]};batches.set(key,batch);}
    p.set(...position);s.set(...scale);
    if(rotation instanceof THREE.Quaternion)q.copy(rotation);else q.setFromEuler(e.set(...rotation));
    matrix.compose(p,q,s);batch.transforms.push(matrix.clone());
  }
  const box=(parent,mat,pos,scale,rotation=[0,0,0])=>add(parent,boxGeo,mat,pos,scale,rotation);
  function rod(parent,mat,a,b,radius=.025) {
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
    const orient=new THREE.Quaternion().setFromUnitVectors(up,delta.clone().normalize());
    add(parent,radius<.03?fineCylinderGeo:cylinderGeo,mat,start.add(end).multiplyScalar(.5).toArray(),[radius,delta.length(),radius],orient);
  }
  // Structural quads are merged by material; a cornice does not cost one draw
  // call per rib, diamond or curved surface patch.
  function quad(parent,mat,points,desiredNormal=null,textureProject=null) {
    const key=parent.uuid+':'+mat.uuid;
    let batch=surfaces.get(key);
    if(!batch){batch={parent,material:mat,position:[],normal:[],uv:[],index:[]};surfaces.set(key,batch);}
    let vertices=points.map(v=>new THREE.Vector3(...v));
    let n=vertices[1].clone().sub(vertices[0]).cross(vertices[2].clone().sub(vertices[0])).normalize();
    if(desiredNormal&&n.dot(new THREE.Vector3(...desiredNormal))<0){vertices=[vertices[0],vertices[3],vertices[2],vertices[1]];n.negate();}
    const o=batch.position.length/3;
    for(const v of vertices){batch.position.push(...v.toArray());batch.normal.push(...n.toArray());}
    if(textureProject)for(const v of vertices)batch.uv.push(...textureProject(v));
    else batch.uv.push(0,0,1,0,1,1,0,1);
    batch.index.push(o,o+1,o+2,o,o+2,o+3);
  }

  function reliefOrientation(normal,tangent,turn=0){
    const n=new THREE.Vector3(...normal).normalize(),v=new THREE.Vector3(...tangent).normalize();
    const u=v.clone().cross(n).normalize();v.crossVectors(n,u).normalize();
    const orientation=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u,v,n));
    if(turn)orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),turn));
    return orientation;
  }
  // A bay is a flat coffer at its own elevation, with a substantial rolled
  // front cornice. This is the stair-step silhouette visible in Sheet 009.
  for(const bay of ARCH.bays){
    const {index,z0,z1,ceilingY:H}=bay;
    const previousH=index?ARCH.bays[index-1].ceilingY:ARCH.proscenium.outerTop;
    const x0=ARCH.wallX(z0),x1=ARCH.wallX(z1);
    quad(ceilingGroup,M.ivory,[[-x0,H,z0],[x0,H,z0],[x1,H,z1],[-x1,H,z1]],[0,-1,0]);
    // Close every step instead of leaving a light leak between ceiling slabs.
    quad(ceilingGroup,M.gold,[[-x0,previousH,z0],[x0,previousH,z0],[x0,H+.12,z0],[-x0,H+.12,z0]],[0,0,1]);
    const frontPoint=(x,t,offset=.0)=>{
      const y=H-1.15+1.05*Math.sin(t),z=z0+.08+.74*(1-Math.cos(t));
      return [x,y-offset*Math.sin(t),z+offset*Math.cos(t)];
    };
    const N=18;
    for(let j=0;j<N;j++){
      const t0=j/N*Math.PI/2,t1=(j+1)/N*Math.PI/2;
      const a=frontPoint(0,t0),b=frontPoint(0,t1);
      const wa=ARCH.wallX(a[2])-.03,wb=ARCH.wallX(b[2])-.03;
      quad(ceilingGroup,M.gold,[[-wa,a[1],a[2]],[wa,a[1],a[2]],[wb,b[1],b[2]],[-wb,b[1],b[2]]],[0,-1,1]);
      if(t0>.24&&t1<1.30)quad(ceilingGroup,M.grille,[frontPoint(-wa+.03,t0,.012),frontPoint(wa-.03,t0,.012),frontPoint(wb-.03,t1,.012),frontPoint(-wb+.03,t1,.012)],[0,-1,1]);
    }
    const beamHalf=ARCH.wallX(z0+.45)-.15;
    const frontOrient=(t,turn=0)=>reliefOrientation([0,-Math.sin(t),Math.cos(t)],[0,Math.cos(t),Math.sin(t)],turn);
    // Star-centred pierced grilles and broad laurel-carved straps follow the
    // rolled surface, including its changing normal, instead of flat decals.
    for(let x=-beamHalf+.24;x<beamHalf-.2;x+=.38){
      for(const tc of [.48,1.03]){
        const pts=[frontPoint(x-.19,tc,.045),frontPoint(x,tc-.24,.045),frontPoint(x+.19,tc,.045),frontPoint(x,tc+.24,.045)];
        for(let j=0;j<4;j++)rod(ceilingGroup,M.highlight,pts[j],pts[(j+1)%4],.023);
        for(const t of [tc-.24,tc+.24])add(ceilingGroup,ornament.star,M.highlight,frontPoint(x,t,.065),[.17,.17,.50],frontOrient(t));
        add(ceilingGroup,ornament.star,M.gold,frontPoint(x+.19,tc,.064),[.15,.15,.45],frontOrient(tc));
      }
    }
    for(let x=-beamHalf+.85;x<beamHalf-.5;x+=1.8){
      for(let j=0;j<N;j++){
        const t0=j/N*Math.PI/2,t1=(j+1)/N*Math.PI/2;
        quad(ceilingGroup,M.gold,[frontPoint(x-.145,t0,.06),frontPoint(x+.145,t0,.06),frontPoint(x+.145,t1,.06),frontPoint(x-.145,t1,.06)],[0,-1,1]);
        for(const edge of [-.135,.135])rod(ceilingGroup,M.highlight,frontPoint(x+edge,t0,.080),frontPoint(x+edge,t1,.080),.013);
        rod(ceilingGroup,M.antique,frontPoint(x,t0,.074),frontPoint(x,t1,.074),.009);
      }
      for(let t=.15;t<1.50;t+=.14)for(const sign of [-1,1])
        add(ceilingGroup,leafGeo,M.highlight,frontPoint(x+sign*.046,t,.088),[.29,.175,.48],frontOrient(t,-sign*.63));
    }
    rod(ceilingGroup,M.highlight,frontPoint(-beamHalf,0,.025),frontPoint(beamHalf,0,.025),.055);
    rod(ceilingGroup,M.highlight,frontPoint(-beamHalf,Math.PI/2,.025),frontPoint(beamHalf,Math.PI/2,.025),.045);
    box(ceilingGroup,M.antique,[0,H-1.29,z0+.08],[beamHalf*2,.23,.18]);
    box(ceilingGroup,M.gold,[0,H-1.31,z0+.17],[beamHalf*2,.18,.08]);
    box(ceilingGroup,M.highlight,[0,H-1.43,z0+.10],[beamHalf*2+.07,.048,.25]);
    for(let x=-beamHalf+.10;x<beamHalf;x+=.255){
      for(const k of [-1,0,1])add(ceilingGroup,leafGeo,k?M.gold:M.highlight,[x+k*.041,H-1.31,z0+.225],[.18,.19,.27],[0,0,-k*.43]);
      add(ceilingGroup,beadGeo,M.highlight,[x,H-1.45,z0+.22],[.022,.022,.019]);
    }
    for(let x=-beamHalf+1.3;x<beamHalf-1.0;x+=3.0){
      add(ceilingGroup,beadGeo,M.glow,[x,H-1.49,z0+.18],[.046,.025,.046]);
      lightFixtures.push({position:new THREE.Vector3(x,H-1.51,z0+.18),kind:'ceiling'});
    }

    // Rolled cornices continue along the splayed side walls. Their profiles
    // follow wallX(z), so the front ceiling is substantially narrower.
    for(const sign of [-1,1]){
      const sidePoint=(z,t,offset=.0)=>[
        sign*(ARCH.wallX(z)-.035-.94*(1-Math.cos(t))-offset*Math.cos(t)),
        H-1.17+1.07*Math.sin(t)-offset*Math.sin(t),z
      ];
      const sideOrient=(t,turn=0)=>reliefOrientation([-sign*Math.cos(t),-Math.sin(t),0],[-sign*Math.sin(t),Math.cos(t),0],turn);
      const za=z0+.80,zb=z1-.015;
      for(let j=0;j<N;j++){
        const t0=j/N*Math.PI/2,t1=(j+1)/N*Math.PI/2;
        quad(ceilingGroup,M.gold,[sidePoint(za,t0),sidePoint(zb,t0),sidePoint(zb,t1),sidePoint(za,t1)],[-sign,-1,0]);
        if(t0>.24&&t1<1.30)quad(ceilingGroup,M.grille,[sidePoint(za,t0,.012),sidePoint(zb,t0,.012),sidePoint(zb,t1,.012),sidePoint(za,t1,.012)],[-sign,-1,0]);
      }
      for(let z=za+.22;z<zb-.20;z+=.38){
        for(const tc of [.48,1.03]){
          const pts=[sidePoint(z-.19,tc,.045),sidePoint(z,tc-.24,.045),sidePoint(z+.19,tc,.045),sidePoint(z,tc+.24,.045)];
          for(let j=0;j<4;j++)rod(ceilingGroup,M.highlight,pts[j],pts[(j+1)%4],.023);
          for(const t of [tc-.24,tc+.24])add(ceilingGroup,ornament.star,M.highlight,sidePoint(z,t,.065),[.17,.17,.50],sideOrient(t));
          add(ceilingGroup,ornament.star,M.gold,sidePoint(z+.19,tc,.064),[.15,.15,.45],sideOrient(tc));
        }
      }
      for(let z=za+.8;z<zb-.3;z+=1.75){
        for(let j=0;j<N;j++){
          const t0=j/N*Math.PI/2,t1=(j+1)/N*Math.PI/2;
          quad(ceilingGroup,M.gold,[sidePoint(z-.145,t0,.06),sidePoint(z+.145,t0,.06),sidePoint(z+.145,t1,.06),sidePoint(z-.145,t1,.06)],[-sign,-1,0]);
          for(const edge of [-.135,.135])rod(ceilingGroup,M.highlight,sidePoint(z+edge,t0,.08),sidePoint(z+edge,t1,.08),.013);
        }
        for(let t=.15;t<1.50;t+=.14)for(const lr of [-1,1])
          add(ceilingGroup,leafGeo,M.highlight,sidePoint(z+sign*lr*.046,t,.088),[.29,.175,.48],sideOrient(t,-lr*.63));
      }
      for(const t of [0,Math.PI/2])rod(ceilingGroup,M.highlight,sidePoint(za,t,.025),sidePoint(zb,t,.025),.05);
      const a=sidePoint(za,0),b=sidePoint(zb,0);
      rod(ceilingGroup,M.antique,[a[0],H-1.25,za],[b[0],H-1.25,zb],.075);
    }

    // Pale stencilled leafwork is painted, while the seams, rosette collars,
    // mouldings and beads stand proud of it. This matches the detail photograph.
    const ca=z0+1.02,cb=z1-.26,cols=18,rows=3;
    const usable=z=>ARCH.wallX(z)-1.18;
    const point=(u,z,y=H-.065)=>[u*usable(z),y,z];
    quad(ceilingGroup,M.painted,[point(-1,ca),point(1,ca),point(1,cb),point(-1,cb)],[0,-1,0],v=>[v.x/1.45,v.z/1.45]);
    for(let col=0;col<=cols;col++){
      const u=-1+2*col/cols,major=col%3===0;
      rod(ceilingGroup,M.antique,point(u,ca,H-.095),point(u,cb,H-.095),major?.040:.019);
      rod(ceilingGroup,M.highlight,point(u,ca,H-.123),point(u,cb,H-.123),major?.024:.010);
    }
    for(let row=0;row<=rows;row++){
      const z=ca+(cb-ca)*row/rows;
      rod(ceilingGroup,M.antique,point(-1,z,H-.095),point(1,z,H-.095),.034);
      rod(ceilingGroup,M.highlight,point(-1,z,H-.123),point(1,z,H-.123),.019);
    }
    const midZ=(ca+cb)/2;
    for(let col=1;col<cols;col+=3){
      const u=-1+2*(col+.5)/cols;
      box(ceilingGroup,M.antique,point(u,midZ,H-.115),[.66,.045,.66]);
      box(ceilingGroup,M.gold,point(u,midZ,H-.145),[.61,.035,.61]);
      box(ceilingGroup,M.ivory,point(u,midZ,H-.17),[.53,.025,.53]);
      for(const part of ornament.rosette)add(ceilingGroup,part.geometry,part.material,point(u,midZ,H-.185),[1,1,1],[Math.PI/2,0,0]);
    }
    // A substantial outer border makes the large repeated architectural bays
    // read before the small flower pattern does.
    for(const inset of [0,.12]){
      const za=ca-inset,zb=cb+inset,ua=usable(za)+inset,ub=usable(zb)+inset;
      rod(ceilingGroup,inset?M.antique:M.highlight,[-ua,H-.14,za],[ua,H-.14,za],inset?.035:.06);
      rod(ceilingGroup,inset?M.antique:M.highlight,[-ub,H-.14,zb],[ub,H-.14,zb],inset?.035:.06);
      for(const sign of [-1,1])rod(ceilingGroup,inset?M.antique:M.highlight,[sign*ua,H-.14,za],[sign*ub,H-.14,zb],inset?.035:.06);
    }
    for(const z of [ca-.11,cb+.11]){
      const w=usable(z)+.11;
      for(let x=-w+.06;x<w-.02;x+=.145)
        add(ceilingGroup,leafGeo,M.gold,[x,H-.165,z],[.21,.14,.30],[Math.PI/2,0,-.65]);
    }
  }

  // The last seating row has a shallow passage behind it. Close that rear
  // strip as well as the eight ornamental bays, preserving an opaque roof.
  const lastBay=ARCH.bays[ARCH.bays.length-1];
  if(ARCH.roomRearZ>lastBay.z1){
    const za=lastBay.z1,zb=ARCH.roomRearZ,H=lastBay.ceilingY;
    const xa=ARCH.wallX(za),xb=ARCH.wallX(zb);
    quad(ceilingGroup,M.ivory,[[-xa,H,za],[xa,H,za],[xb,H,zb],[-xb,H,zb]],[0,-1,0]);
    rod(ceilingGroup,M.highlight,[-xb+.4,H-.16,zb-.10],[xb-.4,H-.16,zb-.10],.075);
  }

  // Each wall field grows with its ceiling bay. These octagonal lyres form
  // the conspicuous ascending diagonal visible in the real auditorium.
  [-1,1].forEach((sign,sideIndex)=>{
    const wall=sideGroups[sideIndex];
    function wallBasis(z){
      const d=(ARCH.wallX(z+.025)-ARCH.wallX(z-.025))/.05;
      const normal=new THREE.Vector3(-sign,0,d).normalize();
      const xAxis=new THREE.Vector3(d,0,sign).normalize();
      const orient=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis,up,normal));
      return {normal,orient,widthFactor:Math.hypot(1,d)};
    }
    function wallPoint(z,y,depth=.0){
      const n=wallBasis(z).normal;
      return [sign*ARCH.wallX(z)+n.x*depth,y,z+n.z*depth];
    }
    function wallBox(mat,z,y,w,h,d=.06,depth=.06){
      const basis=wallBasis(z);
      box(wall,mat,wallPoint(z,y,depth),[w*basis.widthFactor,h,d],basis.orient);
    }
    function wrod(mat,a,b,r=.025,depth=.20){rod(wall,mat,wallPoint(a[0],a[1],depth),wallPoint(b[0],b[1],depth),r);}
    function frame(z,y,w,h,mat=M.gold,t=.08,depth=.13){
      wallBox(mat,z-w/2,y,t,h,t,depth);wallBox(mat,z+w/2,y,t,h,t,depth);
      wallBox(mat,z,y-h/2,w,t,t,depth);wallBox(mat,z,y+h/2,w,t,t,depth);
    }
    function relief(parts,z,y,depth,scale=[1,1,1],turn=0){
      const orient=wallBasis(z).orient.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),turn));
      for(const part of parts)add(wall,part.geometry,part.material,wallPoint(z,y,depth),scale,orient);
    }
    function leafBorder(z,y,w,h,depth=.205){
      const step=.16;
      for(const side of [-1,1])for(let yy=y-h/2+.095;yy<y+h/2-.05;yy+=step)
        relief(details.pair,z+side*w/2,yy,depth,[.69,.73,.50]);
      for(const side of [-1,1])for(let zz=z-w/2+.095;zz<z+w/2-.05;zz+=step)
        relief(details.pair,zz,y+side*h/2,depth,[.69,.73,.50],Math.PI/2);
    }
    for(const bay of ARCH.bays){
      const {z0,z1,ceilingY:H}=bay,z=(z0+z1)*.5;
      const floor=ARCH.floorY(z),bottom=floor+3.52,top=H-1.38,height=top-bottom;
      const width=(z1-z0)-.42,center=(top+bottom)*.5;
      wallBox(M.blush,z,center,width,height,.055,.018);
      frame(z,center,width-.06,height-.08,M.gold,.115,.095);
      frame(z,center,width-.40,height-.43,M.ivory,.14,.115);
      frame(z,center,width-.73,height-.76,M.gold,.075,.16);
      frame(z,center,width-.91,height-.94,M.antique,.04,.18);
      // Narrow herringbone leaf ribbons are visible on all four sides of
      // the real rose/ivory fields. They are shallow repeating relief, not
      // another heavy rectangular molding around the photograph's emblems.
      leafBorder(z,center,width-.71,height-.76,.208);
      const medY=H-3.86,medWidth=Math.min(3.24,width-.91);
      // The original close-up reveals a slender openwork torch/candelabrum.
      // Its carved frame, ray fans, laurel clasps and turned bowls are shared
      // meshes, so all sixteen emblems retain depth without excessive calls.
      for(const part of ornament.emblem)
        add(wall,part.geometry,part.material,wallPoint(z,medY),[medWidth/3.24,1,1],wallBasis(z).orient);
      // The projecting pedestal has four receding courses under the fixture.
      for(const [dy,w,h] of [[5.52,medWidth+.26,.13],[5.69,medWidth+.18,.15],[5.87,medWidth+.07,.17],[6.07,medWidth,.13]])
        wallBox(M.gold,z,H-dy,w,h,.24,.27);
      wallBox(M.gold,z,H-6.16,medWidth+.02,.11,.20,.23);
      for(let zz=z-medWidth/2+.08;zz<z+medWidth/2-.05;zz+=.18){
        for(const k of [-1,0,1]){
          const orient=wallBasis(zz).orient.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-k*.48));
          add(wall,leafGeo,k?M.gold:M.highlight,wallPoint(zz+k*.027,H-5.81,.415),[.16,.19,.34],orient);
        }
        add(wall,beadGeo,M.highlight,wallPoint(zz,H-6.17,.35),[.018,.018,.014]);
      }
      wallBox(M.inlay,z,H-6.61,medWidth-.12,.60,.045,.17);
      frame(z,H-6.61,medWidth-.08,.67,M.gold,.075,.24);
      frame(z,H-6.61,medWidth-.22,.50,M.antique,.017,.225);
      for(let zz=z-medWidth/2+.09;zz<z+medWidth/2-.05;zz+=.10)
        add(wall,beadGeo,M.highlight,wallPoint(zz,H-7.005,.32),[.017,.022,.014]);
      const curtainBottom=bottom+.37,curtainTop=H-7.12,curtainHeight=curtainTop-curtainBottom;
      if(curtainHeight>.5){
        const curtainWidth=medWidth-.22;
        wallBox(M.dark,z,(curtainTop+curtainBottom)/2,curtainWidth+.08,curtainHeight+.15,.05,.12);
        frame(z,(curtainTop+curtainBottom)/2,curtainWidth+.15,curtainHeight+.2,M.highlight,.085,.25);
        add(wall,curtainGeo,M.velvet,wallPoint(z,curtainBottom,.23),[curtainWidth,curtainHeight,1],wallBasis(z).orient);
        // A narrow gilded hanging bar and stitched top gathers cast a small
        // contact shadow, while the bottom remains the soft uneven hem seen
        // in the reference instead of a solid plank across the opening.
        wrod(M.antique,[z-curtainWidth/2,curtainTop+.055],[z+curtainWidth/2,curtainTop+.055],.026,.32);
        for(const end of [-1,1])add(wall,leafGeo,M.gold,wallPoint(z+end*(curtainWidth/2+.025),curtainTop-.055,.32),[.19,.27,.45],wallBasis(z).orient);
      }
      for(let k=-3;k<=3;k++)add(wall,beadGeo,M.glow,wallPoint(z+k*.31,H-6.03,.31),[.044,.028,.044]);
      lightFixtures.push({position:new THREE.Vector3(...wallPoint(z,H-5.98,.38)),kind:'wall-medallion'});
      // The dark walnut dado has narrow vertical panels and a shallow
      // geometric frieze. Its base follows the rising main-floor datum.
      wallBox(M.wood,z,floor+1.72,width+.20,3.36,.075,.06);
      frame(z,floor+1.74,width-.14,2.92,M.woodLight,.07,.135);
      wallBox(M.gold,z,floor+3.47,width+.22,.12,.15,.16);
      wallBox(M.woodLight,z,floor+.18,width+.22,.14,.15,.14);
      for(let zz=z-width/2+.18;zz<z+width/2-.1;zz+=.25){
        wallBox(M.woodLight,zz,floor+1.67,.018,2.78,.025,.111);
        wrod(M.antique,[zz-.125,floor+3.26],[zz,floor+3.39],.009,.15);
        wrod(M.antique,[zz,floor+3.39],[zz+.125,floor+3.26],.009,.15);
        wrod(M.antique,[zz-.125,floor+3.39],[zz,floor+3.26],.009,.15);
      }
      for(const side of [-1,1])frame(z+side*(width/2-.55),floor+1.66,.66,2.65,M.woodLight,.025,.132);
      const zp=z0+.04,fp=ARCH.floorY(zp),pilasterTop=H-1.35;
      wallBox(M.ivory,zp,(pilasterTop+fp+3.30)/2,.30,pilasterTop-fp-3.30,.13,.20);
      for(const dz of [-.23,.23])wallBox(M.gold,zp+dz,(pilasterTop+fp+3.27)/2,.065,pilasterTop-fp-3.27,.13,.22);
      wallBox(M.gold,zp,pilasterTop-.03,.57,.14,.22,.23);
      wallBox(M.highlight,zp,fp+3.32,.85,.16,.23,.23);
      for(let yy=fp+3.55;yy<pilasterTop-.20;yy+=.19)
        relief(details.pair,zp,yy,.293,[1.03,.90,.72]);
      for(const [yy,ww] of [[fp+3.41,.58],[fp+3.57,.48],[pilasterTop-.21,.49]])
        wallBox(M.antique,zp,yy,ww,.055,.21,.22);
      // Renovation photography places these paired wooden doors under the
      // curtain centre. The prior model incorrectly put them on pilasters.
      const doorZ=z,doorFloor=floor;
      wallBox(M.woodLight,doorZ,doorFloor+1.51,1.56,2.94,.11,.155);
      wallBox(M.wood,doorZ,doorFloor+1.40,1.30,2.67,.08,.225);
      frame(doorZ,doorFloor+1.48,1.45,2.90,M.woodLight,.07,.285);
      for(const side of [-1,1]){
        const dz=doorZ+side*.332;
        frame(dz,doorFloor+1.38,.54,2.46,M.woodLight,.023,.28);
        wrod(M.dark,[dz-side*.11,doorFloor+1.09],[dz+side*.19,doorFloor+1.09],.017,.35);
        wrod(M.dark,[dz+side*.19,doorFloor+1.09],[dz+side*.19,doorFloor+1.22],.014,.35);
        for(const yy of [.60,2.16])wallBox(M.dark,doorZ+side*.64,doorFloor+yy,.025,.13,.04,.30);
      }
      wrod(M.woodLight,[doorZ,doorFloor+.12],[doorZ,doorFloor+2.74],.020,.29);
      wallBox(M.dark,doorZ,doorFloor+2.91,1.18,.20,.035,.23);
      for(let zz=doorZ-.52;zz<doorZ+.53;zz+=.13){
        wrod(M.antique,[zz-.045,doorFloor+2.84],[zz+.045,doorFloor+2.98],.009,.272);
        wrod(M.antique,[zz+.045,doorFloor+2.84],[zz-.045,doorFloor+2.98],.009,.273);
      }
      wallBox(M.woodLight,doorZ,doorFloor+2.72,.43,.19,.035,.30);
      wallBox(M.exit,doorZ,doorFloor+2.72,.32,.115,.025,.327);
      relief(details.doorCrown,doorZ,doorFloor+3.17,.20);
      for(const side of [-1,1]){
        const sz=doorZ+side*1.24;
        relief(details.sconce,sz,doorFloor+2.72,.16);
      }
      // Preserve the lighting API and one logical aisle fixture per bay;
      // its centre lies between the two reconstructed visible sconces.
      lightFixtures.push({position:new THREE.Vector3(...wallPoint(doorZ,doorFloor+2.85,.44)),kind:'aisle-sconce'});
    }
  });

  let triangles=0,instances=0;
  for(const batch of batches.values()){
    const mesh=new THREE.InstancedMesh(batch.geometry,batch.material,batch.transforms.length);
    mesh.name=`${batch.parent.name} / ${batch.material===M.glow?'lamps':batch.geometry.name||'moulding'}`;
    batch.transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=batch.material!==M.glow;
    mesh.computeBoundingSphere();batch.parent.add(mesh);
    instances+=batch.transforms.length;
    triangles+=(batch.geometry.index?batch.geometry.index.count:batch.geometry.attributes.position.count)/3*batch.transforms.length;
  }
  for(const batch of surfaces.values()){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(batch.position,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(batch.normal,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uv,2));geo.setIndex(batch.index);
    const mesh=new THREE.Mesh(geo,batch.material);mesh.name=`${batch.parent.name} / curved architectural shell`;
    mesh.receiveShadow=true;mesh.castShadow=true;batch.parent.add(mesh);triangles+=batch.index.length/3;
  }
  group.userData.stats={drawCalls:batches.size+surfaces.size,instances,triangles,bays:ARCH.bays.length};
  group.userData.v5Details={greenVeinedInsets:ARCH.bays.length*2,splitPediments:ARCH.bays.length*2,visibleLeafSconces:ARCH.bays.length*4,doorAlignment:'Curtain-bay centres',curtainPleats:19};
  group.userData.reference='Photo close-ups supplied 2026-11-30 (torch medallion and star-grille ceiling); Deep3Ds section 009 and reflected ceiling plan 022.1; Architectural Forum April 1930 plates 87/88; Schuler Shook Lyric Opera 1588_03 (green veined panels, borders, walnut dado, split door pediments and leaf sconces). Geometry is a drawing interpretation, decorative relief is approximate.';
  return {group,ceilingGroup,wallGroup,sideGroups,lightFixtures,materials:M};
}

function makeCurtain() {
  const geometry=new THREE.PlaneGeometry(1,1,192,24);
  geometry.name='Gathered side-wall velvet with stitched hem';
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i)+.5;
    const t=x+.5,phase=t*Math.PI*38+.16*Math.sin(y*5.4+t*11),gather=.72+.28*(1-Math.exp(-y*12));
    const pleat=(Math.cos(phase)*.052+Math.cos(phase*2+.3)*.010)*gather;
    const hem=Math.pow(1-y,12)*(.0035*Math.cos(t*45)+.002*Math.sin(t*89));
    const topGather=Math.pow(y,15)*(-.0045*(1+Math.cos(phase*1.07)));
    pos.setXYZ(i,x,y+hem+topGather,pleat);
  }
  pos.needsUpdate=true;
  geometry.computeVertexNormals();
  return geometry;
}

function makeExitSignMaterial(){
  const material=new THREE.MeshStandardMaterial({color:0xe8d3bc,roughness:.78});
  material.name='Small EXIT plaque';
  if(typeof document==='undefined')return material;
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=92;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#e7dbc4';ctx.fillRect(0,0,256,92);
  ctx.fillStyle='#8b3b34';ctx.font='600 64px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('EXIT',128,48);
  material.map=new THREE.CanvasTexture(canvas);material.map.colorSpace=THREE.SRGBColorSpace;material.map.anisotropy=4;material.color.set(0xffffff);
  return material;
}
