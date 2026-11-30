// Lyric Opera recovery utility. Run only on the authenticated original site.
// Fetches same-origin runtime assets and downloads a ZIP locally; does not upload anything.
// The recovered runtime is not the original authoring workspace. Review manifest failures and
// third-party reference permissions before committing the captured assets.

function zipStore(entries) {
  const utf8 = s => Uint8Array.from(encodeURIComponent(s).replace(/%([0-9A-F]{2})/g, (_,h)=>String.fromCharCode(parseInt(h,16))), c=>c.charCodeAt(0));
  const table = Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0});
  const crc32 = b => {let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0};
  const parts=[], central=[]; let offset=0, centralSize=0;
  if(entries.length>65535) throw Error("ZIP entry limit");
  for(const [path, bytes] of entries){
    const name=utf8(path), crc=crc32(bytes);
    if(!name.length||name.length>65535||bytes.length>0xffffffff||offset>0xffffffff)throw Error("ZIP32 limit");
    const local=new Uint8Array(30+name.length), l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(6,0x0800,true);
    l.setUint16(12,0x21,true);l.setUint32(14,crc,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,name.length,true);local.set(name,30);
    const c=new Uint8Array(46+name.length), d=new DataView(c.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);
    d.setUint16(14,0x21,true);d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);c.set(name,46);
    parts.push(local,bytes);central.push(c);offset+=local.length+bytes.length;centralSize+=c.length;
  }
  if(offset+centralSize>0xffffffff)throw Error("ZIP32 size limit");
  const end=new Uint8Array(22), e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return [...parts,...central,end];
}

async function recoverLyric() {
  if(!location.hostname.startsWith("lyric-opera-explorer.")) throw Error("Open the original Lyric Opera Explorer site before running this script.");
  const base=new URL("/",location.origin), queue=[], seen=new Set(), files=new Map(), failed=[], mappings={};
  const MAX_BYTES=300*1024*1024, MAX_FILES=2000;let totalBytes=0;
  const extension=/\.(?:m?js|css|json|map|png|jpe?g|webp|avif|gif|svg|ico|pdf|woff2?|ttf|otf|bin|glb|gltf|hdr|ktx2|wasm|txt|html)$/i;
  const textExt=/\.(?:m?js|css|json|html|svg|txt)$/i;
  const decoder=new TextDecoder(), encoder=new TextEncoder();
  function enqueue(spec,from=base){
    if(typeof spec!=="string"||spec.length>500)return;
    spec=spec.trim();
    if(!spec||/^(?:data:|blob:|javascript:|mailto:|#)/i.test(spec)||/[\r\n{}<>]/.test(spec))return;
    for(const key of Object.keys(mappings).sort((a,b)=>b.length-a.length)){
      if(spec===key){spec=mappings[key];break}
      if(key.endsWith("/")&&spec.startsWith(key)){spec=mappings[key]+spec.slice(key.length);break}
    }
    if(/^(assets|vendor)\//.test(spec))spec="/"+spec;
    let url,path;try{url=new URL(spec,from);path=decodeURIComponent(url.pathname.slice(1));}catch{return}
    if(url.origin!==base.origin||url.username||url.password||!extension.test(path)||path.split("/").some(p=>p===".."||p==="."||!p)||/[\\\x00-\x1f]/.test(path))return;
    if(!/^(?:assets\/|vendor\/|[^/]+\.[a-z0-9]+$)/i.test(path))return;
    if(path!=="index.html"&&/\.html$/i.test(path))return;
    if(seen.has(path)||seen.size>=MAX_FILES)return;
    seen.add(path);url.hash="";queue.push({path,url});
  }
  function scan(path,src,url){
    if(/\.html$/i.test(path)){
      const doc=new DOMParser().parseFromString(src,"text/html");
      for(const script of doc.querySelectorAll('script[type="importmap"]')){
        try{const map=JSON.parse(script.textContent).imports||{};for(const [k,v] of Object.entries(map))if(typeof v==="string")mappings[k]=new URL(v,url).href}catch(e){failed.push({path,reason:"Import map parse: "+e.message})}
      }
      for(const el of doc.querySelectorAll("[src],[href],[poster]"))for(const attr of ["src","href","poster"]){const v=el.getAttribute(attr);if(v)enqueue(v,url)}
      for(const el of doc.querySelectorAll("[srcset]"))for(const v of el.getAttribute("srcset").split(","))enqueue(v.trim().split(/\s+/)[0],url);
      for(const script of doc.querySelectorAll('script[type="module"]'))if(!script.src)scan("inline.js",script.textContent,url);
    }
    if(/\.json$/i.test(path)){
      try{const walk=x=>{if(typeof x==="string")enqueue(x,url);else if(x&&typeof x==="object")for(const y of Object.values(x))walk(y)};walk(JSON.parse(src))}catch(e){failed.push({path,reason:"JSON parse: "+e.message})}
    }
    // Static/dynamic imports, re-exports, and local literal asset references.
    for(const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)(["'])([^"'\r\n]+)\1/g))enqueue(m[2],url);
    for(const m of src.matchAll(/(["'`])([^"'`\r\n]{1,400})\1/g))if(extension.test(m[2].split(/[?#]/)[0]))enqueue(m[2],url);
    for(const m of src.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g))enqueue(m[1],url);
  }
  async function get(path,url){
    try{
      const response=await fetch(url,{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw Error("HTTP "+response.status);
      if(new URL(response.url||url).origin!==base.origin)throw Error("Cross-origin redirect");
      const type=response.headers.get("content-type")||"";
      if(path!=="index.html"&&type.includes("text/html"))throw Error("HTML fallback instead of asset");
      const size=Number(response.headers.get("content-length")||0);if(size&&totalBytes+size>MAX_BYTES)throw Error("Archive size cap");
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(!bytes.length)throw Error("Empty response");
      if(path!=="index.html"&&/^\s*(?:<!doctype html|<html[\s>])/i.test(decoder.decode(bytes.subarray(0,200))))throw Error("HTML fallback instead of asset");
      if(totalBytes+bytes.length>MAX_BYTES)throw Error("Archive size cap");
      if(path==="index.html"&&!/lyric\s+opera|lyric-opera/i.test(decoder.decode(bytes)))throw Error("Not the expected site HTML");
      totalBytes+=bytes.length;files.set("dist/"+path,bytes);
      if(textExt.test(path))scan(path,decoder.decode(bytes),url);
    }catch(e){failed.push({path,reason:String(e.message||e)})}
  }
  await get("index.html",base);seen.add("index.html");
  if(!files.has("dist/index.html"))throw Error("The authenticated website HTML could not be recovered: "+JSON.stringify(failed));
  const known=[
    "startup.js","main.js","architecture.js","balconies.js","aisles.js","batching.js","theatre.js","seats.js","chairs.js","stage-details.js","proscenium.js","materials.js","lighting.js","rendering.js","soft-shadows.js","proximity.js","navigation.js","touch-input.js","decor.js","ornament.js","wall-details.js",
    "assets/seating-data.json","assets/architecture-notes.json","assets/pbr/sources.json","vendor/THREE-LICENSE.txt",
    "assets/references/deep3ds-section-009.jpg","assets/references/deep3ds-section-011.jpg","assets/references/deep3ds-ceiling-plan-022-1.jpg","assets/references/lyric-house-curtain.jpg","assets/lyric-joffrey.jpg","assets/lyric-cac.jpg","assets/lyric-renovated.jpg","assets/lyric-seating-chart.pdf"
  ];
  for(const p of known)enqueue(p,base);
  // Include resources already requested by the original, possibly stalled, application.
  for(const r of performance.getEntriesByType("resource"))enqueue(r.name,base);
  while(queue.length){
    await Promise.all(queue.splice(0,6).map(x=>get(x.path,x.url)));
    console.info("Lyric recovery:",files.size,"files,",queue.length,"queued,",failed.length,"failed");
  }
  const inventory=[];
  for(const [path,bytes] of files){
    let sha256=null;
    try{sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("")}catch{}
    inventory.push({path,bytes:bytes.length,sha256});
  }
  const manifest={capturedAt:new Date().toISOString(),scope:"Deployed runtime only; not the original development workspace. References are not necessarily licensed for republication.",count:files.size,totalBytes,limits:{maxFiles:MAX_FILES,maxBytes:MAX_BYTES,reachedFileCap:seen.size>=MAX_FILES},files:inventory.sort((a,b)=>a.path.localeCompare(b.path)),failed};
  files.set("recovery-manifest.json",encoder.encode(JSON.stringify(manifest,null,2)));
  const archive=new Blob(zipStore([...files]),{type:"application/zip"});
  const link=document.createElement("a");link.href=URL.createObjectURL(archive);link.download="lyric-opera-recovered-dist.zip";document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  console.info("Lyric recovery finished. Inspect recovery-manifest.json for missing paths.",manifest);
}

recoverLyric().catch(e=>console.error('Lyric recovery failed:',e));
