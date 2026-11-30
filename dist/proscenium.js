import * as THREE from 'three';
import { ARCH } from './architecture.js';
import { leafGeometry } from './ornament.js';

/**
 * The Lyric's architectural proscenium is a deep, splayed room transition,
 * separate from the smaller 50 × 30 ft operational aperture. Public as-built
 * Sheet 009 anchors the approximately 7 m flare and 12 / 17 m inner / outer
 * heads; the other dimensions and relief are reconstructed estimates.
 *
 * This module owns shell, plinths, molding and relief. theatre.js owns the
 * operational masking, curtains, stage and pit; decor.js owns the cove above
 * the outer mouth. There is no invented tall blank rectangular header.
 */
export function buildStageSurround({ materials = {}, architecture = ARCH } = {}) {
  const group = new THREE.Group();
  group.name = 'Lyric / deep splayed architectural proscenium';
  const P = { ...ARCH.proscenium, ...architecture.proscenium };
  const M = resolveMaterials(materials), B = meshBuilder(group), G = surroundCoordinates(P);
  const { sidePoint, sideNormal, sideLength, sideTop, topPoint, topNormal, topLength, topHalf } = G;
  // Sheet 009 places the cheek's lower molding about 2.4 m above the front
  // seating datum. This raster estimate is independent of the stage floor.
  const panelBottom = Math.max(P.innerBottom + .90, 2.40);
  function sideInset(side, inset, offset, material, name) {
    const u = inset / sideLength;
    const points = [
      sidePoint(side, u, panelBottom + inset, offset),
      sidePoint(side, 1 - u, panelBottom + inset, offset),
      sidePoint(side, 1 - u, sideTop(1 - u) - inset, offset),
      sidePoint(side, u, sideTop(u) - inset, offset),
    ];
    B.quad(points, sideNormal(side), material, name);
    return points;
  }
  function topInset(inset, offset, material, name) {
    const u0 = inset / topLength, u1 = 1 - u0;
    const points = [
      topPoint(-topHalf(u0) + inset, u0, offset),
      topPoint(topHalf(u0) - inset, u0, offset),
      topPoint(topHalf(u1) - inset, u1, offset),
      topPoint(-topHalf(u1) + inset, u1, offset),
    ];
    B.quad(points, topNormal, material, name);
    return points;
  }

  for (const side of [-1, 1]) {
    const normal = sideNormal(side);
    B.quad([
      sidePoint(side, 0, P.innerBottom, -.035),
      sidePoint(side, 1, P.outerBottom, -.035),
      sidePoint(side, 1, P.outerTop, -.035),
      sidePoint(side, 0, P.innerTop, -.035),
    ], normal, M.ivory, 'Splayed cheek shell');
    B.quad([
      sidePoint(side, 0, P.innerBottom, .01),
      sidePoint(side, 1, P.outerBottom, .01),
      sidePoint(side, 1, panelBottom, .01),
      sidePoint(side, 0, panelBottom, .01),
    ], normal, M.plinth, 'Dark cheek plinth');
    for (const [y, width, depth, material] of [
      [panelBottom - .60, .065, .09, M.plinthEdge],
      [panelBottom - .30, .12, .13, M.plinthEdge],
      [panelBottom - .07, .11, .16, M.bronze],
    ]) B.bar(sidePoint(side, 0, y, .04), sidePoint(side, 1, y, .04), width, depth, normal, material);
    // The lower cheek is a dark paneled dado, visible above the orchestra
    // pit. Fine recessed fields replace the previous uninterrupted slab.
    for(let k=0;k<5;k++) {
      const ua=(k+.12)/5,ub=(k+.88)/5;
      const bottom=Math.max(.20,P.innerBottom*(1-ua)+.17),top=panelBottom-.42;
      if(top-bottom<.17)continue;
      const points=[sidePoint(side,ua,bottom,.033),sidePoint(side,ub,bottom,.033),sidePoint(side,ub,top,.033),sidePoint(side,ua,top,.033)];
      B.quad(points,normal,M.plinthInset,'Recessed proscenium dado panels');
      B.frame(points,.023,.032,normal,M.plinthEdge);
    }

    // Broad pale/rose framing remains visible from the far upper balcony.
    // Fine gold leaf chains occupy an inset field, not the whole wall plane.
    sideInset(side, 0, .028, M.ivory, 'Pale outer cheek frame');
    sideInset(side, .19, .043, M.rose, 'Rose cheek border');
    sideInset(side, .38, .055, M.ivory, 'Pale inset cheek border');
    sideInset(side, .58, .068, M.field, 'Inset cheek leaf field');
    for (const [inset, width, depth, mat] of [
      [.035, .10, .13, M.gold], [.15, .055, .10, M.goldLight],
      [.37, .055, .09, M.gold], [.52, .075, .12, M.goldLight], [.65, .035, .075, M.bronze],
    ]) {
      const u = inset / sideLength;
      B.frame([
        sidePoint(side, u, panelBottom + inset, .08),
        sidePoint(side, 1 - u, panelBottom + inset, .08),
        sidePoint(side, 1 - u, sideTop(1 - u) - inset, .08),
        sidePoint(side, u, sideTop(u) - inset, .08),
      ], width, depth, normal, mat);
    }
    B.bar(sidePoint(side, 1, panelBottom - .03, .04), sidePoint(side, 1, P.outerTop, .04), .17, .25, normal, M.gold);
    B.beads(
      sidePoint(side, .45 / sideLength, panelBottom + .47, .135),
      sidePoint(side, .45 / sideLength, sideTop(.45 / sideLength) - .47, .135),
      .035, .20, M.goldLight,
    );
  }

  // The roof both tapers in width and falls around five metres toward stage.
  topInset(0, -.035, M.ivory, 'Sloping proscenium soffit');
  topInset(.16, .015, M.rose, 'Rose soffit perimeter');
  topInset(.36, .035, M.ivory, 'Pale soffit perimeter');
  topInset(.58, .055, M.field, 'Inset soffit leaf field');
  for (const [inset, width, depth, mat] of [
    [.035, .10, .15, M.gold], [.13, .055, .11, M.goldLight],
    [.35, .06, .10, M.gold], [.52, .085, .13, M.goldLight], [.65, .035, .075, M.bronze],
  ]) {
    const u0 = inset / topLength, u1 = 1 - u0;
    B.frame([
      topPoint(-topHalf(u0) + inset, u0, .08),
      topPoint(topHalf(u0) - inset, u0, .08),
      topPoint(topHalf(u1) - inset, u1, .08),
      topPoint(-topHalf(u1) + inset, u1, .08),
    ], width, depth, topNormal, mat);
  }
  B.bar(new THREE.Vector3(-P.outerX, P.outerTop, P.outerZ + .08),
    new THREE.Vector3(P.outerX, P.outerTop, P.outerZ + .08),
    .18, .25, new THREE.Vector3(0, 0, 1), M.gold);
  B.bar(new THREE.Vector3(-P.innerX, P.innerTop, .015), new THREE.Vector3(P.innerX, P.innerTop, .015),
    .115, .15, new THREE.Vector3(0, 0, 1), M.bronze);
  for (const side of [-1, 1]) B.bar(
    new THREE.Vector3(side * P.innerX, P.innerBottom, -.015),
    new THREE.Vector3(side * P.innerX, P.innerTop, -.015),
    .115, .18, new THREE.Vector3(0, 0, 1), M.bronze,
  );

  addLeafRelief(B, P, M, G, panelBottom);
  addFrameRelief(B,P,M,G,panelBottom);
  addCheekFootlights(B,M,G,panelBottom);
  addCrest(B, P, M);
  B.finish();
  group.userData.proscenium = { ...P, panelBottom };
  group.userData.v5Details={recessedDadoPanels:10,visibleCheekFootlights:38,leafChainEndCapitals:108};
  group.userData.reference = {
    geometry: 'Deep3Ds as-built Sheet 009 and reflected ceiling plan 022.1; raster-scaled estimates.',
    appearance: 'Schuler Shook Lyric Opera 1588_01, 1588_03 and 1588_07; Joffrey auditorium photograph; Bruce Duffie plscurtain6 (leaf-chain capitals and low cheek footlights).',
    caution: 'Architectural opening width uses the documented technical width as an estimated anchor. This is not a survey model.',
  };
  return group;
}

/** Backwards-compatible detail-only entry point; the main builder includes it. */
export function buildProsceniumRelief({ materials = {}, architecture = ARCH } = {}) {
  const group = new THREE.Group(); group.name = 'Lyric / splayed proscenium leaf relief';
  const P = { ...ARCH.proscenium, ...architecture.proscenium }, B = meshBuilder(group);
  addLeafRelief(B, P, resolveMaterials(materials), surroundCoordinates(P), Math.max(P.innerBottom + .90, 2.40));
  B.finish(); return group;
}

function surroundCoordinates(P) {
  const width = P.outerX - P.innerX, slope = P.outerTop - P.innerTop;
  const sideLength = Math.hypot(width, P.outerZ), topLength = Math.hypot(slope, P.outerZ);
  const sideNormal = side => new THREE.Vector3(-side * P.outerZ, 0, width).normalize();
  const topNormal = new THREE.Vector3(0, -P.outerZ, slope).normalize();
  const sideTop = u => THREE.MathUtils.lerp(P.innerTop, P.outerTop, u);
  const topHalf = u => THREE.MathUtils.lerp(P.innerX, P.outerX, u);
  const sidePoint = (side, u, y, offset = 0) =>
    new THREE.Vector3(side * topHalf(u), y, P.outerZ * u).addScaledVector(sideNormal(side), offset);
  const topPoint = (x, u, offset = 0) =>
    new THREE.Vector3(x, sideTop(u), P.outerZ * u).addScaledVector(topNormal, offset);
  return { sidePoint, sideNormal, sideLength, sideTop, topPoint, topNormal, topLength, topHalf };
}

function addLeafRelief(B, P, M, G, panelBottom) {
  const glyph = leafChainUnit(), up = new THREE.Vector3(0, 1, 0);
  const capitalLeaf=leafGeometry(6,3);
  const { sidePoint, sideNormal, sideLength, sideTop, topPoint, topNormal, topLength, topHalf } = G;
  const margin = .79, columnCount = 27;
  for (const side of [-1, 1]) {
    const normal = sideNormal(side), xAxis = new THREE.Vector3().crossVectors(up, normal).normalize();
    const loU = margin / sideLength, hiU = 1 - loU;
    for (let col = 0; col < columnCount; col++) {
      const u = THREE.MathUtils.lerp(loU, hiU, (col + .5) / columnCount), halfBand = .074 / sideLength;
      const bottom = panelBottom + .80, top = sideTop(u) - .79;
      B.quad([
        sidePoint(side, u - halfBand, bottom, .080),
        sidePoint(side, u + halfBand, bottom, .080),
        sidePoint(side, u + halfBand, sideTop(u + halfBand) - .79, .080),
        sidePoint(side, u - halfBand, sideTop(u - halfBand) - .79, .080),
      ], normal, M.paleGround, 'Pale leaf-chain grounds');
      // The photographed field reads as narrow vertical dark stems within
      // uninterrupted pale reeds. A wide dark ground and broad gold leaves
      // collapse into a honeycomb at auditorium viewing distances.
      const darkHalf = .037 / sideLength;
      B.quad([
        sidePoint(side, u - darkHalf, bottom, .090),
        sidePoint(side, u + darkHalf, bottom, .090),
        sidePoint(side, u + darkHalf, sideTop(u + darkHalf) - .79, .090),
        sidePoint(side, u - darkHalf, sideTop(u - darkHalf) - .79, .090),
      ], normal, M.recess, 'Narrow dark leaf-chain stems');
      for (const edge of [-1, 1]) {
        const eu = u + edge * halfBand;
        B.rod(sidePoint(side, eu, bottom, .105), sidePoint(side, eu, sideTop(eu) - .79, .105), .012, M.goldLight);
      }
      const count = Math.max(1, Math.floor((top - bottom) / .22)), spacing = (top - bottom) / count;
      for (let row = 0; row < count; row++) B.instance(glyph, (row + col) % 7 === 0 ? M.goldLight : M.gold,
        sidePoint(side, u, bottom + row * spacing, .115), xAxis, up, normal,
        [1.0, spacing / .42, 1.0], 'Gilded cheek leaf chains');
      // Each long chain springs from a compact flared foliate capital in
      // the close stage photograph, rather than stopping at an abrupt cut.
      for(const end of [0,1])for(const j of [-1,0,1]){
        const angle=j*.32+(end?Math.PI:0),axis=up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(xAxis,-Math.sin(angle));
        const cross=new THREE.Vector3().crossVectors(axis,normal).normalize();
        B.instance(capitalLeaf,j?M.gold:M.goldLight,sidePoint(side,u,bottom+(end?top-bottom-.10:.10),.123),cross,axis,normal,[.22,.28,.62],'Leaf-chain flared capitals');
      }
    }
  }
  // Repeats turn ninety degrees across the ceiling slope, as in the photos.
  const across = new THREE.Vector3(1, 0, 0);
  const cross = new THREE.Vector3(0, -(P.outerTop - P.innerTop), -P.outerZ).normalize();
  const bandCount = 27, u0 = margin / topLength, u1 = 1 - u0;
  for (let band = 0; band < bandCount; band++) {
    const u = THREE.MathUtils.lerp(u0, u1, (band + .5) / bandCount), halfBand = .075 / topLength;
    B.quad([
      topPoint(-topHalf(u - halfBand) + margin, u - halfBand, .078),
      topPoint(topHalf(u - halfBand) - margin, u - halfBand, .078),
      topPoint(topHalf(u + halfBand) - margin, u + halfBand, .078),
      topPoint(-topHalf(u + halfBand) + margin, u + halfBand, .078),
    ], topNormal, M.paleGround, 'Pale soffit leaf-chain grounds');
    const darkHalf = .037 / topLength;
    B.quad([
      topPoint(-topHalf(u - darkHalf) + margin, u - darkHalf, .090),
      topPoint(topHalf(u - darkHalf) - margin, u - darkHalf, .090),
      topPoint(topHalf(u + darkHalf) - margin, u + darkHalf, .090),
      topPoint(-topHalf(u + darkHalf) + margin, u + darkHalf, .090),
    ], topNormal, M.recess, 'Narrow dark soffit chain stems');
    for (const edge of [-1, 1]) {
      const eu = u + edge * halfBand, half = topHalf(eu) - margin;
      B.rod(topPoint(-half, eu, .103), topPoint(half, eu, .103), .012, M.goldLight);
    }
    const half = topHalf(u) - margin, count = Math.max(1, Math.floor(2 * half / .22)), spacing = 2 * half / count;
    for (let col = 0; col < count; col++) B.instance(glyph, (col + band) % 7 === 0 ? M.goldLight : M.gold,
      topPoint(-half + col * spacing, u, .115), cross, across, topNormal,
      [1.0, spacing / .42, 1.0], 'Gilded soffit leaf chains');
  }
}

function addFrameRelief(B,P,M,G,panelBottom){
  // Small four-leaf lozenges sit in the rose perimeter ribbon. The shape
  // is deliberately shallow so the broad pale architectural frame remains
  // legible, including from the upper balcony.
  const leaf=leafGeometry(5,3),inset=.275;
  const addEdge=(a,b,normal)=>{
    const length=a.distanceTo(b),along=b.clone().sub(a).normalize(),across=new THREE.Vector3().crossVectors(along,normal).normalize();
    const count=Math.max(1,Math.floor(length/.25));
    for(let i=0;i<count;i++){
      const p=a.clone().lerp(b,(i+.5)/count);
      for(let k=0;k<4;k++){
        const angle=k*Math.PI/2+Math.PI/4,axis=along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
        const cross=new THREE.Vector3().crossVectors(axis,normal).normalize();
        B.instance(leaf,k%2?M.gold:M.goldLight,p.clone().addScaledVector(axis,.031),cross,axis,normal,[.14,.095,.27],'Four-leaf proscenium border lozenges');
      }
    }
  };
  const frame=(points,normal)=>points.forEach((p,i)=>addEdge(p,points[(i+1)%points.length],normal));
  for(const side of [-1,1]){
    const u=inset/G.sideLength;
    frame([G.sidePoint(side,u,panelBottom+inset,.12),G.sidePoint(side,1-u,panelBottom+inset,.12),G.sidePoint(side,1-u,G.sideTop(1-u)-inset,.12),G.sidePoint(side,u,G.sideTop(u)-inset,.12)],G.sideNormal(side));
  }
  const u0=inset/G.topLength,u1=1-u0;
  frame([G.topPoint(-G.topHalf(u0)+inset,u0,.12),G.topPoint(G.topHalf(u0)-inset,u0,.12),G.topPoint(G.topHalf(u1)-inset,u1,.12),G.topPoint(-G.topHalf(u1)+inset,u1,.12)],G.topNormal);
}

function addCheekFootlights(B,M,G,panelBottom){
  const glow=new THREE.SphereGeometry(1,10,6),up=new THREE.Vector3(0,1,0);
  for(const side of [-1,1]){
    const n=G.sideNormal(side),across=new THREE.Vector3().crossVectors(up,n).normalize();
    const a=.055,b=.945,count=19;
    B.bar(G.sidePoint(side,a,panelBottom-.015,.16),G.sidePoint(side,b,panelBottom-.015,.16),.075,.12,n,M.plinth);
    for(let i=0;i<count;i++){
      const u=THREE.MathUtils.lerp(a,b,(i+.5)/count),p=G.sidePoint(side,u,panelBottom+.025,.235);
      B.instance(glow,M.bronze,p,across,up,n,[.061,.037,.032],'Recessed cheek uplight rims');
      B.instance(glow,M.glow,p.clone().addScaledVector(n,.027),across,up,n,[.041,.021,.014],'Warm cheek footlight glass');
    }
  }
}

function addCrest(B, P, M) {
  // A small gilded palm-and-shield silhouette hangs from the outer head.
  // This is an ornamental interpretation, not a reproduced heraldic emblem.
  // Stand forward of decor.js's curved first cove, whose soffit reaches
  // z ≈ 7.82 m / y ≈ 18.0 m; otherwise the emblem is buried inside it.
  const y = P.outerTop + .16, z = P.outerZ + .95;
  const front = new THREE.Vector3(0, 0, 1), right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0);
  const leaf = leafGeometry(12,5);
  const oval = new THREE.SphereGeometry(1,12,7);
  for (let i = 0; i < 17; i++) {
    const a = (i / 16 - .5) * Math.PI * .90;
    const stem = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    const cross = new THREE.Vector3().crossVectors(stem, front).normalize();
    B.instance(leaf, i % 3 === 0 ? M.goldLight : M.gold,
      new THREE.Vector3(-Math.sin(a) * .34, y + Math.cos(a) * .36, z),
      cross, stem, front, [.41, .85, .85], 'Crest carved palm relief');
  }
  const shape = new THREE.Shape();
  shape.moveTo(-.31, .22); shape.lineTo(.31, .22); shape.lineTo(.29, -.16);
  shape.quadraticCurveTo(.15, -.44, 0, -.49); shape.quadraticCurveTo(-.15, -.44, -.29, -.16); shape.closePath();
  const shield = new THREE.ExtrudeGeometry(shape, { depth: .065, bevelEnabled: true, bevelThickness: .025, bevelSize: .03, bevelSegments: 2, steps: 1, curveSegments: 8 });
  B.instance(shield, M.gold, new THREE.Vector3(0, y -.03, z + .03), right, up, front, [1, 1, 1], 'Central crest shield');
  B.instance(oval, M.bronze, new THREE.Vector3(0,y+.04,z+.105),right,up,front,[.17,.24,.024],'Crest recessed centre');
  B.instance(leaf, M.goldLight, new THREE.Vector3(0, y + .06, z + .13), right, up, front, [.38, .43, .48], 'Crest central relief');
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
    const t = i / 6, angle = side * (-.1 + t * .65);
    const axis = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
    const cross = new THREE.Vector3().crossVectors(axis, front).normalize();
    B.instance(leaf, M.goldLight, new THREE.Vector3(side * (.21 + t * .18), y -.12 - t * .25, z + .045),
      cross, axis, front, [.25, .31, .50], 'Crest side leaves');
  }
}

function resolveMaterials(materials) {
  const standard = (color, metalness = 0, roughness = .9) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const M = {
    gold: materials.gold || standard(0xc5a26c, .82, .55),
    goldLight: materials.goldLight || standard(0xdfbf86, .80, .47),
    bronze: materials.bronze || standard(0x705440, .65, .65),
    ivory: materials.ivory || standard(0xd6c5ad),
    rose: materials.rose || standard(0xb88b7f),
  };
  M.field = M.ivory.clone(); M.field.color.set(0xc6ba9d); M.field.roughness = 1;
  M.paleGround = M.ivory.clone(); M.paleGround.color.set(0xd7cfb9); M.paleGround.roughness = 1;
  M.recess = M.ivory.clone(); M.recess.color.set(0x42594e); M.recess.roughness = 1;
  M.plinth = (materials.dark || standard(0x353c39)).clone(); M.plinth.color.set(0x35403e); M.plinth.roughness = .88;
  M.plinthEdge = M.plinth.clone(); M.plinthEdge.color.set(0x46504a);
  M.plinthInset=M.plinth.clone();M.plinthInset.color.set(0x29322f);
  M.glow=new THREE.MeshStandardMaterial({color:0xffe6bf,emissive:0xffc784,emissiveIntensity:1.55,roughness:.44});
  for (const material of [M.field, M.paleGround, M.recess, M.plinth, M.plinthEdge,M.plinthInset]) material.side = THREE.DoubleSide;
  return M;
}

function meshBuilder(parent) {
  const batches = new Map(), surfaces = new Map();
  const box = new THREE.BoxGeometry(1, 1, 1), cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
  const bead = new THREE.SphereGeometry(1, 8, 5), up = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  function instance(geometry, material, position, x, y, normal, size = [1, 1, 1], name = 'Proscenium molding') {
    const key = geometry.uuid + ':' + material.uuid;
    if (!batches.has(key)) batches.set(key, { geometry, material, matrices: [], name });
    basis.makeBasis(x, y, normal); quaternion.setFromRotationMatrix(basis);
    scale.set(...size); matrix.compose(position, quaternion, scale);
    batches.get(key).matrices.push(matrix.clone());
  }
  function bar(a, b, width, depth, normal, material) {
    const delta = b.clone().sub(a), length = delta.length();
    const y = delta.multiplyScalar(1 / length), x = new THREE.Vector3().crossVectors(y, normal).normalize();
    instance(box, material, a.clone().add(b).multiplyScalar(.5), x, y, normal, [width, length, depth]);
  }
  function rod(a, b, radius, material) {
    const delta = b.clone().sub(a), length = delta.length();
    quaternion.setFromUnitVectors(up, delta.multiplyScalar(1 / length));
    matrix.compose(a.clone().add(b).multiplyScalar(.5), quaternion, new THREE.Vector3(radius, length, radius));
    const key = cylinder.uuid + ':' + material.uuid;
    if (!batches.has(key)) batches.set(key, { geometry: cylinder, material, matrices: [], name: 'Fine gilded bead moldings' });
    batches.get(key).matrices.push(matrix.clone());
  }
  function beads(a, b, radius, spacing, material) {
    const count = Math.max(2, Math.floor(a.distanceTo(b) / spacing));
    for (let i = 0; i <= count; i++) instance(bead, material, a.clone().lerp(b, i / count),
      new THREE.Vector3(1, 0, 0), up, new THREE.Vector3(0, 0, 1), [radius, radius, radius], 'Gilded border beads');
  }
  function quad(points, normal, material, name) {
    if (!surfaces.has(material.uuid)) surfaces.set(material.uuid, { positions: [], uv: [], indices: [], material, name });
    const b = surfaces.get(material.uuid), base = b.positions.length / 3;
    const w = points[0].distanceTo(points[1]), h = points[1].distanceTo(points[2]);
    for (const p of points) b.positions.push(...p.toArray());
    b.uv.push(0, 0, w / 3, 0, w / 3, h / 3, 0, h / 3);
    const n = new THREE.Vector3().crossVectors(points[1].clone().sub(points[0]), points[2].clone().sub(points[0]));
    if (n.dot(normal) > 0) b.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else b.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  function frame(points, width, depth, normal, material) {
    for (let i = 0; i < points.length; i++) bar(points[i], points[(i + 1) % points.length], width, depth, normal, material);
  }
  function finish() {
    let triangles = 0, instances = 0;
    for (const b of surfaces.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geometry.setIndex(b.indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, b.material); mesh.name = b.name;
      mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); triangles += b.indices.length / 3;
    }
    for (const b of batches.values()) {
      const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length);
      mesh.name = b.name; b.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = !(b.material.emissiveIntensity>1);
      mesh.userData.fineRelief = b.name.includes('leaf') || b.name.includes('bead');
      parent.add(mesh);
      triangles += (b.geometry.index ? b.geometry.index.count : b.geometry.attributes.position.count) / 3 * b.matrices.length;
      instances += b.matrices.length;
    }
    parent.userData.stats = { drawCalls: parent.children.length, instances, triangles };
  }
  return { instance, bar, rod, beads, quad, frame, finish };
}

function leafChainUnit() {
  const positions = [], uv = [], indices = [];
  // Paired low-relief leaves with a rounded central ridge and a small diamond.
  for (const side of [-1, 1]) {
    const offset = positions.length / 3, angle = -side * .20, c = Math.cos(angle), s = Math.sin(angle), steps = 5;
    for (let row = 0; row <= steps; row++) {
      const t = row / steps, y = t * .28, width = Math.sin(Math.PI * t) * .028;
      for (let col = 0; col < 3; col++) {
        const q = col - 1, x = q * width, z = .004 + Math.sin(Math.PI * t) * (.006 + (1 - q * q) * .010);
        positions.push(x * c - y * s, x * s + y * c, z); uv.push(col / 2, t);
      }
    }
    for (let row = 0; row < steps; row++) for (let col = 0; col < 2; col++) {
      const a = offset + row * 3 + col, b = a + 1, c = a + 3, d = c + 1; indices.push(a, b, d, a, d, c);
    }
  }
  const stem = positions.length / 3;
  positions.push(-.005, 0, .004, .005, 0, .004, .005, .42, .004, -.005, .42, .004);
  uv.push(0, 0, 1, 0, 1, 1, 0, 1); indices.push(stem, stem + 1, stem + 2, stem, stem + 2, stem + 3);
  const diamond = positions.length / 3;
  positions.push(0, .305, .005, .024, .337, .005, 0, .369, .005, -.024, .337, .005, 0, .337, .021);
  uv.push(.5, 0, 1, .5, .5, 1, 0, .5, .5, .5);
  for (let j = 0; j < 4; j++) indices.push(diamond + j, diamond + (j + 1) % 4, diamond + 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  return geometry;
}
