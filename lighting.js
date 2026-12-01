import * as THREE from 'three';
import { RectAreaLightUniformsLib } from './vendor/lights/RectAreaLightUniformsLib.js';
import { ARCH } from './architecture.js';

/** Fit the static map to the room, rather than wasting pixels on a symmetric box. */
export function fitAuditoriumShadow(light,{backstage=false}={}) {
  const points=[];
  for(const bay of ARCH.bays) for(const z of [bay.z0,bay.z1])
    for(const x of [-ARCH.wallX(z),ARCH.wallX(z)])
      for(const y of [Math.min(0,ARCH.floorY(z)),bay.ceilingY+.35])
        points.push(new THREE.Vector3(x,y,z));
  for(const z of [0,ARCH.roomRearZ]) for(const x of [-ARCH.wallX(z),ARCH.wallX(z)])
    for(const y of [-1.3,ARCH.ceilingY(z)+.35]) points.push(new THREE.Vector3(x,y,z));
  // The house key serves the auditorium; a second, forward-facing source covers
  // the deep stage as well. This also avoids a 75 m house-map footprint.
  if(backstage) for(const z of [-19.2,0]) for(const x of [-16.8,16.8])
    for(const y of [1.0,16.4]) points.push(new THREE.Vector3(x,y,z));
  light.updateWorldMatrix(true,false);light.target.updateWorldMatrix(true,false);
  light.shadow.updateMatrices(light);
  const bounds=new THREE.Box3();
  for(const point of points) {
    point.applyMatrix4(light.shadow.camera.matrixWorldInverse);
    if(point.z<-.1) bounds.expandByPoint(point);
  }
  const pad=1.25,camera=light.shadow.camera;
  Object.assign(camera,{left:bounds.min.x-pad,right:bounds.max.x+pad,
    bottom:bounds.min.y-pad,top:bounds.max.y+pad,near:.15,far:Math.max(30,-bounds.min.z+2)});
  camera.updateProjectionMatrix();light.shadow.updateMatrices(light);
  // Constant depth bias is kept in millimetres when the frustum changes.
  light.shadow.bias=-.0035/(camera.far-camera.near);
  light.shadow.normalBias=.012;
  light.userData.shadowFit={width:camera.right-camera.left,height:camera.top-camera.bottom,
    depth:camera.far-camera.near,backstage,padding:pad};
  return light.userData.shadowFit;
}

/** Photograph-informed light design. Fixtures and output are artistic estimates. */
export function buildLighting(scene, materials, decor) {
  RectAreaLightUniformsLib.init();
  const lights = new THREE.Group();
  lights.name = 'Auditorium lighting';
  scene.add(lights);
  const house = [];
  const shadowLights = [];
  const add = (light, position, target, performanceFactor = .23) => {
    light.position.set(...position);
    lights.add(light);
    if (target && light.target) {
      light.target.position.set(...target);
      lights.add(light.target);
    } else if (target) light.lookAt(...target);
    light.userData.houseIntensity = light.intensity;
    light.userData.performanceFactor = performanceFactor;
    house.push(light);
    return light;
  };

  // Quiet diffuse fill preserves dark recesses rather than washing out relief.
  add(new THREE.HemisphereLight(0xffead2, 0x493039, .28), [0,20,18], null, .46);
  add(new THREE.AmbientLight(0xc7c5c8, .055), [0,0,0], null, .7);

  // Only two lights render shadows. Their maps are cached between scene changes.
  const key = add(new THREE.DirectionalLight(0xffe4c5, 2.5), [-6,20.3,21], [1,0,26], .25);
  const stageWash = add(new THREE.DirectionalLight(0xffeedc, 1.45), [4,17,29], [0,9,0], .42);
  key.name='Soft house key';stageWash.name='Soft proscenium wash';
  for (const light of [key, stageWash]) {
    light.castShadow = true;
    light.shadow.mapSize.set(2048,2048);
    fitAuditoriumShadow(light,{backstage:light===stageWash});
    // Estimated angular half-width of broad, reflected house illumination.
    // The custom directional filter uses separation × tan(angle), in metres.
    light.shadow.radius=light===key?.045:.032;
    shadowLights.push(light);
  }

  // Long, soft sources approximate light bouncing from the ornamental coves.
  // They add broad specular highlights; the shadow lights provide occlusion.
  for (const side of [-1,1]) {
    for (const z of [14.7,35.2]) {
      add(new THREE.RectAreaLight(0xffd6a6, 4.5, 2.0, 12),
        [side*(ARCH.wallX(z)-.7),ARCH.ceilingY(z)-2.1,z], [0,10,z+2], .17);
    }
  }
  for (const z of [9.5,24.9,43.5]) {
    add(new THREE.PointLight(0xffd4a1,100,28,2), [0,ARCH.ceilingY(z)-1.3,z], null, .15);
  }
  // A small amount of warm illumination beneath the box circle.
  for (const x of [-11,0,11]) {
    add(new THREE.PointLight(0xffddbb,35,14,2), [x,5.5,36], null, .25);
  }
  for (const [x,color] of [[-6,0xffe1bb],[6,0xd8e4ff]]) {
    const spot = new THREE.SpotLight(color,230,32,.70,.75,2);
    spot.position.set(x,9.5,2);
    spot.target.position.set(-x*.35,1.4,-6);
    lights.add(spot,spot.target);
  }
  const stageLight = new THREE.PointLight(0xd8e1f3,65,24,2);
  stageLight.position.set(0,7,-8);
  lights.add(stageLight);

  let performance = false;
  return {
    group:lights, shadowLights,
    setPerformance(enabled) {
      performance = enabled;
      for (const light of house) light.intensity = light.userData.houseIntensity * (enabled ? light.userData.performanceFactor : 1);
      materials.lamp.emissiveIntensity = enabled ? 1.4 : 3.2;
      decor.materials.glow.emissiveIntensity = enabled ? 1.6 : 3.6;
      scene.environmentIntensity = enabled ? .28 : .65;
      const seen = new Set();
      scene.traverse(object => {
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!material || seen.has(material) || material.userData.reflectionBaseIntensity === undefined) continue;
          seen.add(material);
          material.envMapIntensity = material.userData.reflectionBaseIntensity * scene.environmentIntensity;
        }
      });
    },
    setQuality(quality) {
      const size = quality === 'high' ? 4096 : quality === 'light' ? 1024 : 2048;
      for (const light of shadowLights) {
        if (light.shadow.mapSize.x !== size) {
          light.shadow.mapSize.set(size,size);
          light.shadow.map?.dispose();
          light.shadow.map = null;
          light.shadow.needsUpdate = true;
        }
      }
    },
    get performance() { return performance; }
  };
}
