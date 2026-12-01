import * as THREE from 'three';
import { mergeStaticMeshes } from './batching.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const boxGeometry=new THREE.BoxGeometry(1,1,1);

function box(parent,material,p,s){const m=new THREE.Mesh(boxGeometry,material);m.position.set(...p);m.scale.set(...s);parent.add(m);return m;}
function rod(parent,material,a,b,r=.014,segments=8){
  const start=V(...a),end=V(...b),delta=end.clone().sub(start);
  const g=new THREE.CylinderGeometry(r,r,delta.length(),segments,1);
  const m=new THREE.Mesh(g,material);m.position.copy(start.add(end).multiplyScalar(.5));
  m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());parent.add(m);return m;
}
function quad(parent,material,points){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
  g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();const m=new THREE.Mesh(g,material);parent.add(m);return m;
}
function flatParts(group){
  group.updateMatrixWorld(true);
  const parts=[];group.traverse(o=>{if(o.isMesh){const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);parts.push({geometry:g,material:o.material});}});
  return parts;
}
function placeParts(parent,parts,p=[0,0,0],yaw=0){
  const matrix=new THREE.Matrix4().compose(V(...p),new THREE.Quaternion().setFromAxisAngle(V(0,1,0),yaw),V(1,1,1));
  for(const part of parts){const m=new THREE.Mesh(part.geometry,part.material);m.applyMatrix4(matrix);parent.add(m);}
}

/** A weighted velour drape, with varied gathers and the broad lower silk fringe
 * visible in the regular-curtain reference. No decorative top swags are added. */
export function buildHouseCurtain({materials:M,architecture:ARCH}){
  const h=ARCH.proscenium.innerTop-ARCH.proscenium.innerBottom-.055,w=7.78,folds=23;
  const bottom=-h/2;
  const depth=(x,t)=>{
    const u=(x+w/2)/w,phase=u*folds*Math.PI*2;
    const fullness=.16+.045*Math.sin(u*Math.PI*5+.8)+.012*Math.cos(t*7+u*11);
    return fullness*Math.sin(phase+.10*Math.sin(t*2.1+u*7))+.046*Math.sin(2*phase+.3)+.014*Math.cos(phase/3+t*5);
  };
  function fabric(y0,y1,material,segmentsY){
    const g=new THREE.PlaneGeometry(w,y1-y0,folds*10,segmentsY),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)+(y0+y1)/2,t=(y-bottom)/h;
      const hem=.012*Math.cos(x*9.2)+.008*Math.sin(x*17.3);
      p.setXYZ(i,x,y+hem*(1-t)**3,depth(x,t));
    }
    g.computeVertexNormals();return new THREE.Mesh(g,material);
  }
  function half(name){
    const g=new THREE.Group();g.name=name;
    g.add(fabric(bottom+.60,h/2,M.curtain,32));
    // Two narrow woven headings overlap the main cloth and fringe.
    g.add(fabric(bottom+.03,bottom+.60,M.curtainFringe,5));
    for(const y of [bottom+.55,bottom+.60,bottom+.66]){
      const pts=[];for(let i=0;i<=230;i++){const x=-w/2+w*i/230;pts.push(V(x,y,depth(x,(y-bottom)/h)+.012));}
      const curve=new THREE.CatmullRomCurve3(pts,false,'centripetal');
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,230,.009,5,false),M.curtainFringe));
    }
    // Small uneven silk cords break up the hard straight hem at close range.
    for(let i=0;i<260;i++){
      const x=-w/2+(i+.5)*w/260,y0=bottom+.30,y1=bottom+.005+.018*(.5+.5*Math.sin(i*2.3));
      rod(g,M.curtainFringe,[x,y0,depth(x,.03)+.017],[x+.004*Math.sin(i),y1,depth(x,0)+.019],.0043,5);
    }
    // Turned-over outer edge and centre overlap give the fabric a physical hem.
    for(const x of [-w/2+.014,w/2-.014]){
      const pts=[];for(let i=0;i<=32;i++){const y=bottom+.63+(h-.63)*i/32;pts.push(V(x,y,depth(x,(y-bottom)/h)+.012));}
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),72,.012,6,false),M.curtain));
    }
    mergeStaticMeshes(g);return g;
  }
  const curtainLeft=half('House curtain / left gathered velour and silk foot'),curtainRight=half('House curtain / right gathered velour and silk foot');
  curtainLeft.position.set(-3.78,ARCH.proscenium.innerBottom+h/2,-.25);
  curtainRight.position.set(3.78,ARCH.proscenium.innerBottom+h/2,-.25);
  return {curtainLeft,curtainRight};
}

/** Visible operational stage construction. Masking and pit furniture vary with
 * production; their arrangement is intentionally illustrative, not a plan of
 * any performance. Fixed aperture and pit shape still come from ARCH. */
export function buildStageConstruction({materials:M,architecture:ARCH}){
  const group=new THREE.Group();group.name='Painted stage, black masking and operational details';
  const sy=ARCH.proscenium.innerBottom,pw=ARCH.proscenium.technicalWidth;
  const boardPitch=.305,boardCount=Math.ceil(pw/boardPitch);
  for(let i=0;i<boardCount;i++){
    const x=-pw/2+(i+.5)*pw/boardCount;
    const m=box(group,M.stagewood,[x,sy+.012,-7.35],[pw/boardCount-.004,.022,14.7]);
    m.name='Dark painted stage board';
    // Sparse staggered butt joints; the dark paint leaves these nearly flush.
    for(let j=0;j<3;j++){
      const z=-1.15-j*4.4-(i%4)*.57;
      box(group,M.stageSeam,[x,sy+.024,z],[pw/boardCount-.008,.0018,.004]);
    }
  }
  // Blunt painted apron edge, layered black riser and its thin grazing highlight.
  box(group,M.dark,[0,sy-.14,.14],[pw+.18,.28,.32]);
  box(group,M.stagewood,[0,sy-.012,.21],[pw+.20,.035,.09]);
  box(group,M.stageSeam,[0,sy-.27,.30],[pw+.20,.035,.035]);
  function hangingCloth(w,h,folds){
    const g=new THREE.PlaneGeometry(w,h,folds*6,10),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,.055*Math.sin(x/w*folds*Math.PI*2)+.008*Math.sin(y*2+x*7));}
    g.computeVertexNormals();return g;
  }
  for(let i=0;i<4;i++){
    const z=-2.9-i*3.7;
    for(const side of [-1,1]){
      const m=new THREE.Mesh(hangingCloth(3.5,9.35,10),M.masking);m.position.set(side*9.1,sy+4.68,z);group.add(m);
      rod(group,M.metal,[side*7.35,sy+9.48,z],[side*10.85,sy+9.48,z],.035);
    }
    const border=new THREE.Mesh(hangingCloth(19,1.25,44),M.masking);border.position.set(0,sy+9.32,z-.1);group.add(border);
  }
  const back=new THREE.Mesh(hangingCloth(21,10.4,54),M.masking);back.position.set(0,sy+5.2,-17.9);group.add(back);
  return group;
}

export function buildOrchestraPitDetails({materials:M,architecture:ARCH}){
  const group=new THREE.Group();group.name='Orchestra pit / layered rail and removable furniture';
  const pit=ARCH.pit,front=x=>pit.centreZ-(pit.centreZ-pit.edgeZ)*(x/pit.halfWidth)**2;
  // A broad, dark timber cap replaces the single round tube. Its small bevel
  // and lower brass bead read across the length of the shallow fan.
  for(let i=0;i<80;i++){
    const a=-pit.halfWidth+i*pit.halfWidth/40,b=-pit.halfWidth+(i+1)*pit.halfWidth/40;
    const za=front(a),zb=front(b);
    quad(group,M.walnut,[[a,.435,za+.115],[b,.435,zb+.115],[b,.435,zb-.105],[a,.435,za-.105]]);
    quad(group,M.walnut,[[a,.38,za+.115],[b,.38,zb+.115],[b,.435,zb+.115],[a,.435,za+.115]]);
    quad(group,M.bronze,[[a,.327,za+.113],[b,.327,zb+.113],[b,.344,zb+.113],[a,.344,za+.113]]);
  }
  // Thin vertical timber divisions and a recessed foot rail.
  for(let i=0;i<=36;i++){
    const x=-pit.halfWidth+i*pit.halfWidth/18;
    box(group,M.bronze,[x,(pit.floorY+.22)/2,front(x)+.02],[.022,.22-pit.floorY,.035]);
  }
  // Three-legged music desks, with tilted trays and little ledges.
  const stand=new THREE.Group(),desk=new THREE.Group();stand.add(desk);
  desk.position.y=.99;desk.rotation.x=-.50;
  box(desk,M.metal,[0,0,0],[.52,.37,.018]);
  box(desk,M.metal,[0,-.185,.028],[.54,.025,.075]);
  rod(stand,M.metal,[0,.09,.02],[0,.95,.02],.014);
  rod(stand,M.metal,[0,.12,.02],[0,.63,.02],.021);
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3;rod(stand,M.metal,[0,.14,.02],[Math.sin(a)*.24,.025,Math.cos(a)*.24+.02],.012);}
  const standParts=flatParts(stand);
  // Compact padded orchestra chairs (separate from auditorium seating).
  const chair=new THREE.Group();
  const pad=new THREE.SphereGeometry(1,12,6);
  const pan=new THREE.Mesh(pad,M.dark);pan.scale.set(.23,.045,.22);pan.position.set(0,.46,0);chair.add(pan);
  const backrest=new THREE.Mesh(pad,M.dark);backrest.scale.set(.22,.20,.038);backrest.position.set(0,.75,.16);backrest.rotation.x=-.12;chair.add(backrest);
  for(const x of [-.17,.17]){
    rod(chair,M.metal,[x,.03,-.17],[x,.46,-.12],.014);
    rod(chair,M.metal,[x,.025,.23],[x,.82,.18],.014);
    rod(chair,M.metal,[x,.43,-.16],[x,.43,.18],.014);
  }
  const chairParts=flatParts(chair);
  for(let row=0;row<2;row++)for(let i=0;i<9;i++){
    if(row===0&&i===4)continue; // clear the conductor's rostrum and desk
    const x=(i-4)*1.78,z=1.15+row*1.45+.12*(x/8)**2,yaw=-Math.atan2(x,8)*.48;
    placeParts(group,standParts,[x,pit.floorY,z],yaw);
    placeParts(group,chairParts,[x+.09,pit.floorY,z+.66],yaw);
  }
  // A restrained conductor's rostrum at the stage edge.
  box(group,M.dark,[0,pit.floorY+.10,.80],[1.2,.20,.74]);
  box(group,M.stagewood,[0,pit.floorY+.205,.80],[1.2,.02,.74]);
  placeParts(group,standParts,[0,pit.floorY+.20,1.04],Math.PI);
  quad(group,M.dark,[[-pit.halfWidth,pit.floorY,.33],[pit.halfWidth,pit.floorY,.33],[pit.halfWidth,ARCH.proscenium.innerBottom,.33],[-pit.halfWidth,ARCH.proscenium.innerBottom,.33]]);
  // Padded side closures keep the pit edge readable at the two side landings.
  for(const side of [-1,1]){
    const x=side*(pit.halfWidth-.04);
    const points=[[x,pit.floorY,.33],[x,pit.floorY,pit.edgeZ],[x,.36,pit.edgeZ],[x,sySafe(ARCH),.33]];
    quad(group,M.dark,side<0?points.reverse():points);
  }
  return group;
}
function sySafe(ARCH){return ARCH.proscenium.innerBottom-.08;}

/** Curved rear wall with paired paneled doors and gathered inset curtains.
 * Door counts/positions remain schematic; detailing follows stage-to-house
 * photographs, rather than claiming surveyed joinery. */
export function buildRearWall({materials:M,name,z,y,h,width=31.6,doors=5,kind='gallery'}){
  const g=new THREE.Group();g.name=name;
  const half=width/2,curve=x=>z-.9*(x/half)**2;
  const woodWall=kind==='main'||kind==='box',wallMat=woodWall?M.walnut:M.ivory;
  for(let i=0;i<64;i++){
    const a=-half+i*width/64,b=-half+(i+1)*width/64;
    quad(g,wallMat,[[b,y,curve(b)],[a,y,curve(a)],[a,y+h,curve(a)],[b,y+h,curve(b)]]);
    for(const [dy,t,mat] of [[.10,.13,M.walnut],[h-.15,.09,M.gold],[h-.32,.035,M.bronze]]){
      quad(g,mat,[[b,y+dy-t/2,curve(b)-.055],[a,y+dy-t/2,curve(a)-.055],[a,y+dy+t/2,curve(a)-.055],[b,y+dy+t/2,curve(b)-.055]]);
    }
  }
  const prototype=new THREE.Group(),doorW=1.64,doorH=2.30;
  box(prototype,M.dark,[0,doorH/2,.025],[doorW+.07,doorH+.05,.09]);
  for(const side of [-1,1]){
    const x=side*.412;
    box(prototype,M.walnut,[x,doorH/2,-.02],[.808,doorH,.09]);
    for(const [yy,hh] of [[.60,.86],[1.63,.97]]){
      box(prototype,M.wood,[x,yy,-.071],[.65,hh,.018]);
      box(prototype,M.walnut,[x,yy,-.088],[.565,hh-.10,.025]);
    }
    for(const yy of [.25,1.15,2.08])box(prototype,M.bronze,[side*.804,yy,-.068],[.028,.12,.025]);
    box(prototype,M.bronze,[side*.11,1.09,-.095],[.064,.39,.022]);
    rod(prototype,M.gold,[side*.11,.95,-.14],[side*.11,1.24,-.14],.013);
  }
  for(const side of [-1,1]){
    box(prototype,M.ivory,[side*.90,1.19,-.015],[.14,2.45,.18]);
    box(prototype,M.gold,[side*.84,1.19,-.12],[.026,2.45,.025]);
    box(prototype,M.bronze,[side*.975,1.19,-.065],[.025,2.48,.05]);
  }
  box(prototype,M.ivory,[0,2.44,-.04],[1.96,.15,.21]);
  box(prototype,M.gold,[0,2.535,-.09],[2.06,.065,.24]);
  box(prototype,M.bronze,[0,2.59,-.025],[1.66,.075,.08]);
  box(prototype,M.dark,[0,2.69,-.03],[.42,.16,.08]);
  // A small warm exit light is modeled as a fixture, with no fictitious sign text.
  box(prototype,M.lamp,[0,2.69,-.077],[.34,.10,.01]);
  const doorParts=flatParts(prototype);
  const xs=doors===5?[-12.8,-6.4,0,6.4,12.8]:[-13,-8.7,-4.35,0,4.35,8.7,13];
  for(const x of xs)placeParts(g,doorParts,[x,y,curve(x)-.13],Math.atan(1.8*x/(half*half)));
  for(let i=0;i<xs.length-1;i++){
    const x=(xs[i]+xs[i+1])/2,w=xs[i+1]-xs[i]-2.30;
    const ch=kind==='upper'?1.12:kind==='first'?1.55:Math.min(2.18,h-.78);
    const cy=y+(kind==='upper'?1.86:kind==='first'?2.05:1.56);
    const panel=new THREE.PlaneGeometry(w,ch,Math.ceil(w*16),8),p=panel.attributes.position;
    for(let j=0;j<p.count;j++){
      const xx=p.getX(j),globalX=x+xx;
      p.setXYZ(j,globalX,cy+p.getY(j),curve(globalX)-.15-(.060*Math.sin(xx*28)+.014*Math.sin(xx*56)));
    }
    // Face the audience and keep the gathered cloth wholly in front of its
    // curved backing, even at the outer ends of the wide rear inserts.
    for(let j=0;j<panel.index.count;j+=3){const k=panel.index.getX(j+1);panel.index.setX(j+1,panel.index.getX(j+2));panel.index.setX(j+2,k);}
    panel.computeVertexNormals();g.add(new THREE.Mesh(panel,M.curtain));
    for(const yy of [cy-ch/2,cy+ch/2])for(let j=0;j<16;j++){
      const a=x-(w+.13)/2+j*(w+.13)/16,b=a+(w+.13)/16;
      quad(g,M.gold,[[b,yy-.024,curve(b)-.19],[a,yy-.024,curve(a)-.19],[a,yy+.024,curve(a)-.19],[b,yy+.024,curve(b)-.19]]);
    }
    for(const side of [-1,1]){const xx=x+side*(w/2+.06);box(g,M.walnut,[xx,cy,curve(xx)-.17],[.075,ch+.12,.09]);}
    if(woodWall)for(let k=0;k<Math.floor(w/.23);k++){
      const xx=x-w/2+(k+.5)*w/Math.floor(w/.23);
      box(g,M.bronze,[xx,y+.32,curve(xx)-.04],[.012,.50,.02]);
    }
  }
  return g;
}
