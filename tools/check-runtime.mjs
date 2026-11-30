import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
const root=path.resolve(process.argv[2]||'dist');
const ctx=vm.createContext({});
const modules=new Map();
async function load(filename){
  if(modules.has(filename))return modules.get(filename);
  if(!filename.startsWith(root+path.sep))throw Error('Module escapes dist: '+filename);
  const src=await fs.readFile(filename,'utf8');
  const mod=new vm.SourceTextModule(src,{context:ctx,identifier:filename});
  modules.set(filename,mod);return mod;
}
const html=await fs.readFile(path.join(root,'index.html'),'utf8');
if(!html.includes('src="./startup.js"')||!html.includes('"three":"./vendor/three.module.js"'))throw Error('Startup entry or import map missing');
new vm.Script(await fs.readFile(path.join(root,'startup.js'),'utf8'));
const entry=await load(path.join(root,'main.js'));
await entry.link((specifier,ref)=>{
  if(specifier==='three')return load(path.join(root,'vendor/three.module.js'));
  if(!specifier.startsWith('.'))throw Error('Unmapped bare import '+specifier+' from '+ref.identifier);
  return load(path.resolve(path.dirname(ref.identifier),specifier));
});
const seats=JSON.parse(await fs.readFile(path.join(root,'assets/seating-data.json'),'utf8')).seats;
if(seats.length!==2988||![103,104].every(n=>seats.some(s=>s.level==='main'&&s.row==='F'&&s.number===n)))throw Error('Seat data changed');
for(const name of ['walnut','velvet','gilding','plaster','carpet','curtain'])for(const [role,ext] of [['albedo','webp'],['normal','png'],['roughness','png']]){
  const data=await fs.readFile(path.join(root,'assets/pbr',name+'-'+role+'.'+ext));
  if(ext==='png'&&!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Invalid PNG '+name);
  if(ext==='webp'&&!(data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WEBP'))throw Error('Invalid WebP '+name);
}
console.log('Verified: '+modules.size+' linked ESM modules, 2,988 numbered seats, 18 material maps, independent startup entry.');
