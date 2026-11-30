import * as THREE from 'three';

/**
 * A local, order-independent dissolve for passing through the balcony shells.
 * The nearest REAL tread / soffit triangle activates it, not a level's bounding
 * box. Normal seated views stay opaque. Shadow casters stay intact: this is a
 * camera convenience, not a hole in the architecture or a moving light source.
 */
export const CROSSING = Object.freeze({
  approach: .62, clear: .38, innerRadius: 1.16, outerRadius: 2.28,
  cellSize: 1.6, recovery: 10,
});

const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export function smooth01(x) { const t=clamp(x,0,1);return t*t*(3-2*t); }
export function crossingStrength(distance) {
  return 1-smooth01((distance-CROSSING.clear)/(CROSSING.approach-CROSSING.clear));
}
export function crossingOpacity(distanceToCamera,strength) {
  return 1-clamp(strength,0,1)*(1-smooth01((distanceToCamera-CROSSING.innerRadius)/(CROSSING.outerRadius-CROSSING.innerRadius)));
}

/** A compact uniform grid gives exact triangle distances in nearby cells. */
export function createSurfaceIndex(meshes,{cellSize=CROSSING.cellSize}={}) {
  const cells=new Map(),triangles=[],p=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const ab=new THREE.Vector3(),ac=new THREE.Vector3(),n=new THREE.Vector3();
  const key=(x,y,z)=>`${x},${y},${z}`;
  for(const mesh of meshes) {
    mesh.updateWorldMatrix(true,false);
    const g=mesh.geometry,pos=g?.attributes.position,idx=g?.index;
    if(!pos)continue;
    const count=idx?.count??pos.count;
    for(let i=0;i<count;i+=3) {
      a.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos,idx?idx.getX(i+1):i+1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos,idx?idx.getX(i+2):i+2).applyMatrix4(mesh.matrixWorld);
      n.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a));
      // Vertical fascias and risers must not dissolve a normal front-row view.
      if(n.lengthSq()<1e-14 || Math.abs(n.y)/n.length()<.42)continue;
      const triangle=new THREE.Triangle(a.clone(),b.clone(),c.clone()),id=triangles.length;
      triangles.push(triangle);
      const x0=Math.floor(Math.min(a.x,b.x,c.x)/cellSize),x1=Math.floor(Math.max(a.x,b.x,c.x)/cellSize);
      const y0=Math.floor(Math.min(a.y,b.y,c.y)/cellSize),y1=Math.floor(Math.max(a.y,b.y,c.y)/cellSize);
      const z0=Math.floor(Math.min(a.z,b.z,c.z)/cellSize),z1=Math.floor(Math.max(a.z,b.z,c.z)/cellSize);
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++) {
        const k=key(x,y,z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(id);
      }
    }
  }
  const visited=new Uint32Array(triangles.length);let queryId=0;
  return {
    triangleCount:triangles.length,cellCount:cells.size,
    distance(point,maxDistance=CROSSING.approach) {
      let best=maxDistance*maxDistance;
      if(++queryId===0xffffffff){visited.fill(0);queryId=1;}
      const x0=Math.floor((point.x-maxDistance)/cellSize),x1=Math.floor((point.x+maxDistance)/cellSize);
      const y0=Math.floor((point.y-maxDistance)/cellSize),y1=Math.floor((point.y+maxDistance)/cellSize);
      const z0=Math.floor((point.z-maxDistance)/cellSize),z1=Math.floor((point.z+maxDistance)/cellSize);
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++) {
        const ids=cells.get(key(x,y,z));if(!ids)continue;
        for(const id of ids) {
          if(visited[id]===queryId)continue;visited[id]=queryId;
          triangles[id].closestPointToPoint(point,p);best=Math.min(best,p.distanceToSquared(point));
        }
      }
      return Math.sqrt(best);
    },
  };
}

const vertexDeclarations=`
attribute float lyricTransitMask;
varying vec3 vLyricTransitWorld;
varying float vLyricTransitMask;
`;
const vertexPosition=`
  vec4 lyricTransitPosition = vec4(transformed,1.0);
  #ifdef USE_BATCHING
    lyricTransitPosition = batchingMatrix * lyricTransitPosition;
  #endif
  #ifdef USE_INSTANCING
    lyricTransitPosition = instanceMatrix * lyricTransitPosition;
  #endif
  vLyricTransitWorld = (modelMatrix * lyricTransitPosition).xyz;
  vLyricTransitMask = lyricTransitMask;
`;
const fragmentDeclarations=`
uniform vec3 uLyricTransitCamera;
uniform float uLyricTransitStrength;
varying vec3 vLyricTransitWorld;
varying float vLyricTransitMask;
float lyricTransitOpacity() {
  float radial = smoothstep(${CROSSING.innerRadius.toFixed(3)},${CROSSING.outerRadius.toFixed(3)},distance(vLyricTransitWorld,uLyricTransitCamera));
  return 1.0-uLyricTransitStrength*vLyricTransitMask*(1.0-radial);
}
// Spatially stable screen coverage: no animation noise, transparent-object sort,
// second geometry pass, or full-room transparency. FXAA softens the transition.
float lyricTransitThreshold(vec2 pixel) {
  return fract(52.9829189*fract(dot(floor(pixel),vec2(0.06711056,0.00583715))));
}
`;
const fragmentDiscard=`
  if(uLyricTransitStrength>0.0001 && vLyricTransitMask>0.5) {
    float lyricOpacity=lyricTransitOpacity();
    if(lyricOpacity<0.9999 && lyricOpacity<=lyricTransitThreshold(gl_FragCoord.xy)) discard;
  }
`;

/** Patch a color OR GTAO normal shader with the identical geometry coverage. */
export function patchCrossingShader(shader,uniforms) {
  if(!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <clipping_planes_fragment>'))
    throw new Error('Balcony crossing shader does not match the pinned Three.js shader.');
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=vertexDeclarations+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+vertexPosition);
  shader.fragmentShader=fragmentDeclarations+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+fragmentDiscard);
}

export function createBalconyCrossing({targets,surfaces,surfaceIndex}) {
  const index=surfaceIndex||createSurfaceIndex(surfaces),clones=new Map(),patched=new Set();
  const uniforms={uLyricTransitCamera:{value:new THREE.Vector3(0,-1000,0)},uLyricTransitStrength:{value:0}};
  let distance=CROSSING.approach,enabled=true;
  function patchMaterial(material) {
    if(!material || patched.has(material))return;
    patched.add(material);
    // The override normal pass also sees unmarked geometry. Zero is explicit,
    // preventing stale GL vertex-attribute state from fading unrelated walls.
    material.defaultAttributeValues={...material.defaultAttributeValues,lyricTransitMask:[0]};
    const before=material.onBeforeCompile,cacheKey=material.customProgramCacheKey.bind(material);
    material.onBeforeCompile=function(shader,renderer){before.call(this,shader,renderer);patchCrossingShader(shader,uniforms);};
    const baseKey=cacheKey();
    material.customProgramCacheKey=()=>baseKey+'|lyric-balcony-crossing-v1';
    material.needsUpdate=true;
  }
  for(const target of targets)target.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.geometry?.attributes.position)return;
    const original=mesh.geometry;
    if(!clones.has(original)) {
      // Clone only the attribute container; immutable buffers can still be
      // shared with the ordinary material and shadow passes without duplication.
      const g=new THREE.BufferGeometry();
      for(const [name,attr]of Object.entries(original.attributes))g.setAttribute(name,attr);
      g.setIndex(original.index);g.groups=original.groups.map(x=>({...x}));
      g.drawRange={...original.drawRange};g.boundingBox=original.boundingBox?.clone()??null;g.boundingSphere=original.boundingSphere?.clone()??null;
      g.setAttribute('lyricTransitMask',new THREE.Uint8BufferAttribute(new Uint8Array(original.attributes.position.count).fill(1),1));
      clones.set(original,g);
    }
    mesh.geometry=clones.get(original);mesh.userData.balconyCrossing=true;
    for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])patchMaterial(material);
  });
  return {
    patchNormalMaterial:patchMaterial,
    update(camera,dt=1/60) {
      uniforms.uLyricTransitCamera.value.copy(camera.position);
      distance=enabled?index.distance(camera.position):CROSSING.approach;
      const goal=enabled?crossingStrength(distance):0;
      const old=uniforms.uLyricTransitStrength.value;
      // Immediate spatial approach keeps even a fast crossing clear. Recovery
      // gently trails the geometric boundary; it never leaves motion running.
      uniforms.uLyricTransitStrength.value=Math.max(goal,THREE.MathUtils.damp(old,goal,CROSSING.recovery,Math.max(0,dt)));
      if(uniforms.uLyricTransitStrength.value<.00005)uniforms.uLyricTransitStrength.value=0;
      return uniforms.uLyricTransitStrength.value;
    },
    setEnabled(value){enabled=!!value;if(!enabled)uniforms.uLyricTransitStrength.value=0;},
    opacityAt(point){return crossingOpacity(point.distanceTo(uniforms.uLyricTransitCamera.value),uniforms.uLyricTransitStrength.value);},
    getInfo(){return {distance,strength:uniforms.uLyricTransitStrength.value,triangles:index.triangleCount,cells:index.cellCount,materials:patched.size};},
  };
}
