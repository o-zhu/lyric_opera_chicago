import * as THREE from 'three';
import { RoomEnvironment } from './vendor/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/postprocessing/ShaderPass.js';
import { FXAAShader } from './vendor/shaders/FXAAShader.js';
import { installSoftShadows } from './soft-shadows.js';

/** All passes use the pinned r170 API and one final display-color conversion. */
export function createRendering(renderer, scene, camera) {
  installSoftShadows(THREE);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  // Directional lookups are replaced by contact-hardening PCF. Keep the standard
  // packed-depth shadow target; the point/spot paths retain their regular PCF.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // FXAA resolves edges without assuming a multisample RGBA16F target is supported.
  const target = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:0});
  const composer = new EffectComposer(renderer,target);
  composer.addPass(new RenderPass(scene,camera));
  const ao = new GTAOPass(scene,camera,512,512,undefined,
    {radius:.55,thickness:.9,distanceFallOff:.9,scale:1,distanceExponent:1,samples:12},
    {lumaPhi:8,depthPhi:2,normalPhi:3,radius:5,rings:2,samples:12});
  ao.blendIntensity = .58;
  ao.normalMaterial.side = THREE.DoubleSide;
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(512,512),.14,.32,1.65);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fxaa = new ShaderPass(FXAAShader);
  composer.addPass(fxaa);
  let quality = 'balanced';

  function resize(width,height) {
    const ratio = renderer.getPixelRatio();
    composer.setPixelRatio(ratio);
    composer.setSize(width,height);
    fxaa.material.uniforms.resolution.value.set(1/(width*ratio),1/(height*ratio));
    // AO remains contact-scale; half-resolution is ample while moving.
    const aoRatio = quality === 'high' ? 1 : .65;
    ao.setSize(Math.max(1,Math.round(width*ratio*aoRatio)),Math.max(1,Math.round(height*ratio*aoRatio)));
  }
  return {
    composer, ao, bloom,
    setQuality(value) {
      quality = value;
      ao.enabled = value !== 'light';
      bloom.enabled = value !== 'light';
      ao.updateGtaoMaterial({samples:value === 'high' ? 24 : 12});
      ao.updatePdMaterial({samples:value === 'high' ? 16 : 12,radius:value === 'high' ? 6 : 5});
    },
    resize,
    invalidateShadows() { renderer.shadowMap.needsUpdate = true; },
    async captureEnvironment(theatre) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const neutralRoom = new RoomEnvironment();
      const seed = pmrem.fromScene(neutralRoom,.08);
      let captured = null;
      scene.environment = seed.texture;
      scene.environmentIntensity = .28;
      neutralRoom.dispose();
      // Capture actual room colors, balcony shapes and luminous ceiling strips.
      // A single rough-reflection probe is an approximation, not ray tracing.
      const cubeTarget = new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType,generateMipmaps:false});
      const probe = new THREE.CubeCamera(.15,110,cubeTarget);
      probe.position.set(0,9,16);
      const ringVisible = theatre.selectGroup.visible;
      theatre.selectGroup.visible = false;
      const tone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      scene.updateMatrixWorld(true);
      try {
        await renderer.compileAsync(scene,camera);
        probe.update(renderer,scene);
        captured = pmrem.fromCubemap(cubeTarget.texture);
        scene.environment = captured.texture;
        scene.environmentIntensity = .65;
        // Explicit maps preserve the different reflection strengths of wood,
        // cloth and gilding; scene.environmentIntensity alone overrides them in r170.
        const seen = new Set();
        theatre.root.traverse(object => {
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            if (!material?.isMeshStandardMaterial || seen.has(material)) continue;
            seen.add(material);
            material.userData.reflectionBaseIntensity = material.envMapIntensity;
            material.envMap = captured.texture;
            material.envMapIntensity = material.userData.reflectionBaseIntensity * .65;
            material.needsUpdate = true;
          }
        });
      } finally {
        renderer.toneMapping = tone;
        theatre.selectGroup.visible = ringVisible;
        // If capture failed, the neutral seed is still the active environment.
        if(captured && scene.environment === captured.texture)seed.dispose();
        cubeTarget.dispose(); pmrem.dispose();
      }
    }
  };
}
