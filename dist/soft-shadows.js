/**
 * Contact-hardening directional shadows for the pinned Three.js r170 renderer.
 *
 * The stock PCFSoft kernel is only a few texels wide and ignores shadow.radius.
 * This keeps Three's RGBA depth maps and cached shadow renders, but replaces the
 * directional lookup with a small blocker search and bilinearly filtered disk.
 * Light.shadow.radius is the tangent of the estimated source half-angle here.
 * World scale is recovered from the existing directional shadow matrix, so a
 * rectangular, tightly fitted camera does not distort the penumbra.
 *
 * Algorithm references: NVIDIA's PCSS integration paper (2008), and Three's
 * official webgl_shadowmap_pcss example. This is an orthographic implementation;
 * it deliberately does not copy the perspective depth formula from that demo.
 */

const marker = 'LYRIC_CONTACT_SHADOWS_V4';
const disk = Array.from({length:16},(_,i)=>{
  const r=Math.sqrt((i+.5)/16), a=(i+.5)*2.399963229728653;
  return `vec2(${(Math.cos(a)*r).toFixed(8)},${(Math.sin(a)*r).toFixed(8)})`;
}).join(',\n  ');

export const DIRECTIONAL_SOFT_SHADOW_GLSL = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
#define ${marker}
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
const vec2 lyricShadowDisk[16] = vec2[16](
  ${disk}
);

// Recover dz/du and dz/dv of the receiver plane. Comparing against the plane at
// each sample prevents a wider filter from falsely shadowing the surface itself.
vec2 lyricReceiverGradient( vec3 coord ) {
  vec3 dx=dFdx(coord), dy=dFdy(coord);
  float determinant=dx.x*dy.y-dx.y*dy.x;
  if(abs(determinant)<1e-12) return vec2(0.0);
  vec2 g=vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/determinant;
  return clamp(g,vec2(-16.0),vec2(16.0));
}
float lyricShadowDepth( sampler2D shadowMap, vec2 uv ) {
  return unpackRGBAToDepth(texture2D(shadowMap,clamp(uv,vec2(0.0),vec2(1.0))));
}
float lyricPlaneCompare( sampler2D shadowMap, vec2 sampleUV, vec3 receiver, vec2 gradient ) {
  float compare=receiver.z+clamp(dot(gradient,sampleUV-receiver.xy),-.025,.025);
  return step(compare,lyricShadowDepth(shadowMap,sampleUV));
}
// Interpolate comparisons, never packed RGBA depths. Four nearest depth reads
// eliminate the stairstep edge even when the camera is close to a chair or rail.
float lyricBilinearShadow( sampler2D shadowMap, vec2 uv, vec3 receiver, vec2 gradient, vec2 mapSize ) {
  vec2 pixel=uv*mapSize-.5;
  vec2 f=fract(pixel), p=(floor(pixel)+.5)/mapSize, texel=1.0/mapSize;
  float a=lyricPlaneCompare(shadowMap,p,receiver,gradient);
  float b=lyricPlaneCompare(shadowMap,p+vec2(texel.x,0.0),receiver,gradient);
  float c=lyricPlaneCompare(shadowMap,p+vec2(0.0,texel.y),receiver,gradient);
  float d=lyricPlaneCompare(shadowMap,p+texel,receiver,gradient);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float getLyricDirectionalShadow( sampler2D shadowMap, vec2 mapSize, float intensity,
  float bias, float sourceAngle, vec4 shadowCoord, mat4 shadowMatrix ) {
  vec3 receiver=shadowCoord.xyz/shadowCoord.w;
  // Derivatives must be evaluated before receiver-dependent early returns.
  vec2 gradient=lyricReceiverGradient(receiver);
  if(receiver.x<=0.0||receiver.x>=1.0||receiver.y<=0.0||receiver.y>=1.0||receiver.z<=0.0||receiver.z>=1.0) return 1.0;
  vec2 texel=1.0/mapSize;
  receiver.z+=bias;

  vec2 inverseWorldSize=vec2(
    length(vec3(shadowMatrix[0][0],shadowMatrix[1][0],shadowMatrix[2][0])),
    length(vec3(shadowMatrix[0][1],shadowMatrix[1][1],shadowMatrix[2][1])));
  float depthRange=1.0/max(1e-6,length(vec3(shadowMatrix[0][2],shadowMatrix[1][2],shadowMatrix[2][2])));
  // These source sizes are artistic estimates. Clamp the far penumbra to 65 cm
  // to retain architectural definition and bound mobile filtering work.
  float angle=clamp(sourceAngle,.001,.10);
  float maximumRadius=.65;
  vec2 searchRadius=max(texel*1.6,inverseWorldSize*min(maximumRadius,receiver.z*depthRange*angle));
  int blockers=mapSize.x>=4000.0?12:(mapSize.x>=2000.0?8:4);
  int samples=mapSize.x>=4000.0?16:(mapSize.x>=2000.0?8:4);
  float blockerDistance=0.0, blockerCount=0.0;
  // A centre sample preserves thin chair legs that a sparse disk might miss.
  vec2 centreUV=(floor(receiver.xy*mapSize)+.5)/mapSize;
  float centreCompare=receiver.z+clamp(dot(gradient,centreUV-receiver.xy),-.025,.025);
  float centreDepth=lyricShadowDepth(shadowMap,centreUV);
  if(centreDepth<centreCompare){blockerDistance+=centreCompare-centreDepth;blockerCount+=1.0;}
  for(int i=0;i<12;i++) {
    if(i>=blockers) break;
    vec2 offset=lyricShadowDisk[i]*sqrt(16.0/float(blockers))*searchRadius;
    vec2 sampleUV=(floor((receiver.xy+offset)*mapSize)+.5)/mapSize;
    float compare=receiver.z+clamp(dot(gradient,sampleUV-receiver.xy),-.025,.025);
    float depth=lyricShadowDepth(shadowMap,sampleUV);
    if(depth<compare){blockerDistance+=compare-depth;blockerCount+=1.0;}
  }
  if(blockerCount<.5) return 1.0;
  float separation=blockerDistance/blockerCount*depthRange;
  float worldRadius=min(maximumRadius,separation*angle);
  // Minimum footprint is an antialiasing filter, not a detached soft shadow.
  vec2 radius=max(texel*.85,inverseWorldSize*worldRadius);
  float visibility=0.0;
  for(int i=0;i<16;i++) {
    if(i>=samples) break;
    vec2 offset=lyricShadowDisk[i]*sqrt(16.0/float(samples))*radius;
    visibility+=lyricBilinearShadow(shadowMap,receiver.xy+offset,receiver,gradient,mapSize);
  }
  return mix(1.0,visibility/float(samples),intensity);
}
#endif
`;

/** Patch only directional lookup sites; all other Three shadow paths stay intact. */
export function installSoftShadows(THREE) {
  if(THREE.ShaderChunk.shadowmap_pars_fragment.includes(marker)) return false;
  if(String(THREE.REVISION)!=='170') throw new Error('Lyric shadow shader requires Three.js r170.');
  const patches=[
    ['lights_fragment_begin','directionalLightShadow'],
    ['shadowmask_pars_fragment','directionalLight'],
  ];
  const replacements=[];
  for(const [name,variable] of patches) {
    const from=`getShadow( directionalShadowMap[ i ], ${variable}.shadowMapSize, ${variable}.shadowIntensity, ${variable}.shadowBias, ${variable}.shadowRadius, vDirectionalShadowCoord[ i ] )`;
    const to=`getLyricDirectionalShadow( directionalShadowMap[ i ], ${variable}.shadowMapSize, ${variable}.shadowIntensity, ${variable}.shadowBias, ${variable}.shadowRadius, vDirectionalShadowCoord[ i ], directionalShadowMatrix[ i ] )`;
    const source=THREE.ShaderChunk[name];
    if(source.split(from).length!==2) throw new Error(`Unexpected Three.js directional shadow chunk: ${name}`);
    replacements.push([name,source.replace(from,to)]);
  }
  THREE.ShaderChunk.shadowmap_pars_fragment+=DIRECTIONAL_SOFT_SHADOW_GLSL;
  for(const [name,source] of replacements) THREE.ShaderChunk[name]=source;
  return true;
}

/** Exposed pure helper for bounds/softness checks and documentation. */
export function shadowPenumbraRadius(separation,sourceAngle) {
  return Math.min(.65,Math.max(0,separation)*Math.min(.10,Math.max(.001,sourceAngle)));
}
