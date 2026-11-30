import * as THREE from 'three';

/**
 * Photograph-informed material studies, not measured venue BRDFs.
 * Real CC0 walnut/velour surface maps are combined with small deterministic
 * gilding, plaster, carpet and curtain maps. See assets/pbr/sources.json.
 * All textures are local; nothing is requested from a third-party CDN.
 */
export async function createMaterials({ renderer, manager, onProgress } = {}) {
  const loader = new THREE.TextureLoader(manager);
  const anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loaded = new Map();
  let complete = 0;
  const names = ['walnut', 'velvet', 'gilding', 'plaster', 'carpet', 'curtain'];

  async function load(name, role) {
    const file = `${name}-${role}.${role === 'albedo' ? 'webp' : 'png'}`;
    const sourcePath = `assets/pbr/${file}`;
    const sourceURL = new URL(`./${sourcePath}`, import.meta.url).href;
    let texture;
    try {
      texture = await loader.loadAsync(sourceURL);
    } catch (cause) {
      const error = new Error(`Could not load material texture ${sourcePath}.`, { cause });
      error.textureURL = sourceURL;
      throw error;
    }
    texture.name = `Lyric / ${name} / ${role}`;
    texture.colorSpace = role === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    texture.userData = {
      sourceURL, sourcePath, source: sourceURL,
      colorSpaceRole: role === 'albedo' ? 'albedo' : 'linear',
      normalConvention: role === 'normal' ? 'OpenGL' : undefined,
    };
    loaded.set(`${name}-${role}`, texture);
    onProgress?.(++complete, names.length * 3);
    return texture;
  }

  await Promise.all(names.flatMap(name => ['albedo', 'normal', 'roughness'].map(role => load(name, role))));

  function surface(name, repeat = [1, 1]) {
    const textures = {};
    for (const [property, role] of [['map', 'albedo'], ['normalMap', 'normal'], ['roughnessMap', 'roughness']]) {
      const source = loaded.get(`${name}-${role}`);
      // Separate UV transforms let floor, upholstered seats and curtains
      // share a source without one material changing another's scale.
      const texture = source.clone();
      texture.name = `${source.name} / ${repeat.join('x')}`;
      texture.userData = { ...source.userData };
      texture.repeat.set(...repeat);
      texture.needsUpdate = true;
      textures[property] = texture;
    }
    return textures;
  }

  const gilding = surface('gilding', [3, 3]);
  const plaster = surface('plaster', [3, 3]);
  const walnut = surface('walnut');
  const velvet = surface('velvet', [2, 2]);
  const carpet = surface('carpet', [64, 64]);
  const curtain = surface('curtain', [7, 12]);

  const M = {
    gold: new THREE.MeshStandardMaterial({
      ...gilding, color: 0xd5b47b, metalness: .88, roughness: 1,
      normalScale: new THREE.Vector2(.42, .42), envMapIntensity: 1.0,
    }),
    goldLight: new THREE.MeshStandardMaterial({
      ...gilding, color: 0xe3c78f, metalness: .86, roughness: .82,
      normalScale: new THREE.Vector2(.32, .32), envMapIntensity: 1.05,
    }),
    bronze: new THREE.MeshStandardMaterial({
      ...gilding, color: 0x76543b, metalness: .78, roughness: 1,
      normalScale: new THREE.Vector2(.26, .26), envMapIntensity: .9,
    }),
    ivory: new THREE.MeshStandardMaterial({
      ...plaster, color: 0xd0c0a6, roughness: 1,
      normalScale: new THREE.Vector2(.3, .3), side: THREE.DoubleSide,
    }),
    rose: new THREE.MeshStandardMaterial({
      ...plaster, color: 0xb78b7a, roughness: 1,
      normalScale: new THREE.Vector2(.28, .28),
    }),
    dark: new THREE.MeshStandardMaterial({
      color: 0x171419, roughness: .96,
    }),
    walnut: new THREE.MeshPhysicalMaterial({
      ...walnut, color: 0x9a6e56, roughness: .69,
      normalScale: new THREE.Vector2(.28, .28),
      clearcoat: .24, clearcoatRoughness: .36, ior: 1.48,
      envMapIntensity: .72,
    }),
    wood: new THREE.MeshPhysicalMaterial({
      ...walnut, color: 0xbd9973, roughness: .76,
      normalScale: new THREE.Vector2(.32, .32),
      clearcoat: .12, clearcoatRoughness: .42, ior: 1.48,
      envMapIntensity: .6,
    }),
    carpet: new THREE.MeshStandardMaterial({
      ...carpet, color: 0x922c36, roughness: 1,
      normalScale: new THREE.Vector2(.50, .50), side: THREE.DoubleSide,
    }),
    velvet: new THREE.MeshPhysicalMaterial({
      ...velvet, color: 0xffffff, roughness: 1,
      normalScale: new THREE.Vector2(.42, .42),
      sheen: .18, sheenColor: 0x9a6a50, sheenRoughness: .88,
      ior: 1.45, specularIntensity: .32, envMapIntensity: .7,
    }),
    curtain: new THREE.MeshPhysicalMaterial({
      ...curtain, color: 0x741d2a, roughness: 1,
      normalScale: new THREE.Vector2(.55, .55),
      sheen: .23, sheenColor: 0x713b32, sheenRoughness: .87,
      ior: 1.45, specularIntensity: .28, side: THREE.DoubleSide,
    }),
    // The regular house drape has a broad silk-fringe foot. It is woven
    // ochre thread, so its response is softer than the architectural gilding.
    curtainFringe: new THREE.MeshPhysicalMaterial({
      ...surface('curtain', [7, 2]), color: 0xc29a53, roughness: .88,
      normalScale: new THREE.Vector2(.20, .20), metalness: .12,
      sheen: .5, sheenColor: 0xc3a77d, sheenRoughness: .7,
      side: THREE.DoubleSide,
    }),
    masking: new THREE.MeshStandardMaterial({
      ...surface('curtain', [4, 9]), color: 0x18191d, roughness: 1,
      normalScale: new THREE.Vector2(.16, .16), side: THREE.DoubleSide,
    }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0xffe9bd, emissive: 0xffdfa6, emissiveIntensity: 2.4,
      roughness: .42, toneMapped: false,
    }),
    teal: new THREE.MeshStandardMaterial({
      ...plaster, color: 0x40544b, roughness: .95,
      normalScale: new THREE.Vector2(.22, .22),
    }),
    selected: new THREE.MeshStandardMaterial({
      color: 0x87d6bc, emissive: 0x1f5c4c, emissiveIntensity: .28,
      roughness: .52, metalness: .12,
    }),
    // Painted concrete under the fixed chairs, confirmed by the renovation
    // account. Fine plaster grain suggests its shallow mottling, without the
    // carpet weave formerly used for this surface.
    concrete: new THREE.MeshStandardMaterial({
      ...surface('plaster', [38, 38]), color: 0x777568,
      roughness: .91, normalScale: new THREE.Vector2(.065, .065),
      side: THREE.DoubleSide,
    }),
    // Dark painted stage boards: grain only catches low grazing highlights.
    stagewood: new THREE.MeshStandardMaterial({
      ...surface('walnut', [9, 7]), color: 0x505a61,
      roughness: .79, normalScale: new THREE.Vector2(.10, .10),
      envMapIntensity: .48,
    }),
    stageSeam: new THREE.MeshStandardMaterial({color:0x24282d,roughness:.95}),
    seatShell: new THREE.MeshPhysicalMaterial({
      ...surface('walnut', [.65, .65]), color: 0xaf8066,
      roughness: .65, normalScale: new THREE.Vector2(.25, .25),
      clearcoat: .28, clearcoatRoughness: .34, ior: 1.48,
      envMapIntensity: .65,
    }),
    seatPiping: new THREE.MeshPhysicalMaterial({
      ...velvet, color: 0x88523b, roughness: 1,
      normalScale: new THREE.Vector2(.25, .25),
      sheen: .12, sheenColor: 0x8a583e, sheenRoughness: .9,
      ior: 1.45, specularIntensity: .25,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: 0x282523, metalness: .78, roughness: .43,
      envMapIntensity: .65,
    }),
  };

  for (const [name, material] of Object.entries(M)) {
    material.name = `Lyric / ${name}`;
    material.userData = {
      ...material.userData,
      materialLibrary: 'assets/pbr/sources.json',
      calibration: 'Photo-informed appearance; not a measured venue material.',
    };
  }
  // Compatibility for older gallery helpers; both keys share one material.
  M.parquet = M.concrete;
  return M;
}
