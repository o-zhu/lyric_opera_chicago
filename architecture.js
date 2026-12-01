/**
 * Public-drawing reconstruction, metres, +Y up, +Z from stage to auditorium.
 * These are raster-scaled estimates, not survey coordinates. Sheet 009 supplies
 * the longitudinal profile; Sheet 011 the transverse scale; Sheet 022.1 the
 * fan-shaped plan. The separate raster axes are calibrated independently.
 * Sources and pixel measurements are recorded in docs/architecture-v3.
 */
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const lerp = (a,b,t) => a+(b-a)*t;
const zBreaks = [7.0,12.14,17.28,22.42,27.56,32.70,37.84,42.98,48.25];
const halfWidths = [11.2,12.55,13.65,14.55,15.25,15.80,16.0,16.0,16.0];
const ceilings = [18.10,19.33,20.56,21.80,23.03,24.26,25.49,27.18];
function wallX(z) {
  if(z<=7) return lerp(7.85,11.2,clamp(z/7,0,1));
  for(let i=0;i<zBreaks.length-1;i++) if(z<=zBreaks[i+1])
    return lerp(halfWidths[i],halfWidths[i+1],(z-zBreaks[i])/(zBreaks[i+1]-zBreaks[i]));
  return 16;
}
function floorY(z) { const d=Math.max(0,z-6.1);return .047*d+.00116*d*d; }
const bays = ceilings.map((ceilingY,i)=>({index:i,z0:zBreaks[i],z1:zBreaks[i+1],ceilingY,halfWidth0:halfWidths[i],halfWidth1:halfWidths[i+1]}));
// The front curves flatten at the centre and roll forward into the side wings.
function tierFront(name,x) {
  const d=tiers[name],u=clamp(Math.abs(x)/15.8,0,1);
  return d.frontZ-d.sweep*(.26*u*u+.74*u**6);
}
const tiers={
  box:{name:'box',frontZ:31.6,sideTipZ:26.7,sweep:4.9,y:6.2,rows:3,step:.10,rowSpacing:.96,rearZ:37.2},
  first:{name:'first',frontZ:32.8,sideTipZ:27.9,sweep:4.9,y:9.8,rows:19,step:.35,rowSpacing:.80,rearZ:48.25},
  upper:{name:'upper',frontZ:34.5,sideTipZ:28.7,sweep:5.8,y:15.8,rows:17,step:.46,rowSpacing:.80,rearZ:48.25}
};
export const ARCH={
  version:'3.0.0',units:'metres',status:'Reconstructed from public drawings and photographs; dimensions are approximate.',
  bays,wallX,floorY,tierFront,tiers,roomRearZ:49.25,mainRearZ:43.2,
  proscenium:{innerX:7.62,innerBottom:1.3,innerTop:11.95,outerX:11.2,outerBottom:0,outerTop:17.0,outerZ:7.0,technicalWidth:15.24,technicalHeight:9.144},
  pit:{halfWidth:10.9,centreZ:5.25,edgeZ:3.55,floorY:1.3-2.5654},
  sourceSection:'Deep3Ds Sheet 009',sourceTransverse:'Deep3Ds Sheet 011',sourcePlan:'Deep3Ds Sheet 022.1',
  ceilingY(z){return bays.find(b=>z>=b.z0&&z<b.z1)?.ceilingY??(z<7?17:27.18);}
};
export const FLOOR=floorY;
