#!/usr/bin/env python3
"""Recover publicly served Lyric Opera runtime files without executing them."""
import hashlib, json, re, sys, urllib.error, urllib.parse, urllib.request
from collections import deque
from html.parser import HTMLParser
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

ROOT="https://lyric-opera-explorer.zhuou557737.chatgpt.site/"
ORIGIN=urllib.parse.urlsplit(ROOT).netloc
OUT=Path("recovery-output")
EXT=re.compile(r"\.(?:m?js|css|json|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|bin|glb|gltf|hdr|ktx2|wasm|txt|html)$",re.I)
SOURCE=re.compile(r"\.(?:m?js|css|json|html|txt|svg)$",re.I)
KNOWN="""main.js architecture.js balconies.js aisles.js batching.js theatre.js seats.js chairs.js stage-details.js proscenium.js materials.js lighting.js rendering.js soft-shadows.js proximity.js navigation.js touch-input.js decor.js ornament.js wall-details.js assets/seating-data.json assets/architecture-notes.json assets/pbr/sources.json vendor/THREE-LICENSE.txt""".split()
KNOWN += [f"assets/pbr/{name}-{role}.{ext}" for name in ("walnut","velvet","gilding","plaster","carpet","curtain") for role,ext in (("albedo","webp"),("normal","png"),("roughness","png"))]
MAX_FILE=32*1024*1024
MAX_TOTAL=250*1024*1024
MAX_PATHS=1500
q=deque(); seen=set(); files=[]; failed=[]; skipped=set(); imports={}; total=0

class SameOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u=urllib.parse.urlsplit(newurl)
        if u.scheme!="https" or u.netloc!=ORIGIN:
            raise ValueError("redirect outside published site")
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def enqueue(spec, parent=ROOT):
    if not isinstance(spec,str) or not spec or len(spec)>500 or any(c in spec for c in "\r\n{}<>\\"):
        return
    spec=spec.strip()
    for k in sorted(imports,key=len,reverse=True):
        if spec==k or (k.endswith("/") and spec.startswith(k)):
            spec=imports[k]+spec[len(k):];break
    if spec.startswith(("assets/","vendor/")):spec="/"+spec
    u=urllib.parse.urlsplit(urllib.parse.urljoin(parent,spec))
    if u.scheme!="https" or u.netloc!=ORIGIN:return
    p=urllib.parse.unquote(u.path).lstrip("/")
    if p=="":p="index.html"
    if any(x in ("",".","..") for x in p.split("/")) or any(ord(x)<32 or x=="\\" for x in p):return
    # Avoid copying reference photos/drawings/PDFs into a public repository.
    # Keep the URLs in the recovered source and list skipped paths in the manifest.
    if p.startswith("assets/references/") or p.startswith("assets/lyric-") or p.lower().endswith(".pdf"):
        skipped.add(p);return
    if not EXT.search(p) or ("/" in p and not p.startswith(("assets/","vendor/"))):return
    if p.endswith(".html") and p!="index.html":return
    if p in seen or len(seen)>=MAX_PATHS:return
    seen.add(p);q.append((p,urllib.parse.urlunsplit(u._replace(fragment=""))))

class Page(HTMLParser):
    def __init__(self,url):
        super().__init__();self.url=url;self.mode=None;self.body="";self.links=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="script":
            self.mode=a.get("type","");self.body=""
        for key in ("src","href","poster"):
            if a.get(key):self.links.append(a[key])
        if a.get("srcset"):
            self.links.extend(x.strip().split()[0] for x in a["srcset"].split(",") if x.strip())
    def handle_data(self,data):
        if self.mode is not None:self.body+=data
    def handle_endtag(self,tag):
        if tag=="script":
            if self.mode=="importmap":
                for k,v in json.loads(self.body).get("imports",{}).items():
                    if isinstance(v,str):imports[k]=urllib.parse.urljoin(self.url,v)
            elif self.mode=="module":scan("inline.js",self.body,self.url)
            self.mode=None;self.body=""
    def finish(self):
        for x in self.links:enqueue(x,self.url)

def scan(path,s,url):
    if path.endswith(".html"):
        p=Page(url);p.feed(s);p.finish()
    if path.endswith(".json"):
        def visit(obj):
            if isinstance(obj,str) and EXT.search(obj.split("?")[0]):enqueue(obj,url)
            elif isinstance(obj,dict):
                for v in obj.values():visit(v)
            elif isinstance(obj,list):
                for v in obj:visit(v)
        visit(json.loads(s))
    for m in re.finditer(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)(["'])([^"'\r\n]+)\1""",s):enqueue(m[2],url)
    for m in re.finditer(r"""(["'\x60])([^"'\x60\r\n]{1,400})\1""",s):
        if EXT.search(re.split(r"[?#]",m[2])[0]):enqueue(m[2],url)
    for m in re.finditer(r"""url\(\s*["']?([^"')\s]+)["']?\s*\)""",s):enqueue(m[1],url)

def fetch(item):
    p,url=item
    try:
        opener=urllib.request.build_opener(SameOrigin())
        req=urllib.request.Request(url,headers={"User-Agent":"LyricOperaOwnerRuntimeRecovery/1.0","Accept":"*/*"})
        with opener.open(req,timeout=15) as r:
            typ=r.headers.get("Content-Type","")
            if p!="index.html" and "text/html" in typ.lower():raise ValueError("HTML fallback instead of asset")
            b=r.read(MAX_FILE+1)
            if not b or len(b)>MAX_FILE:raise ValueError("empty response or per-file size cap")
            if p!="index.html" and re.match(rb"\s*(?:<!doctype html|<html[\s>])",b[:200],re.I):
                raise ValueError("HTML fallback instead of asset")
            if p=="index.html" and not (b"lyric" in b.lower() and b"opera" in b.lower() and re.search(rb"<script\b",b,re.I)):
                raise ValueError("response is not the expected application HTML")
            return p,url,b,typ,None
    except Exception as e:
        return p,url,None,None,str(e)[:250]

def accept(result):
    global total
    p,url,b,typ,error=result
    if error or total+len(b or b"")>MAX_TOTAL:
        failed.append({"path":p,"error":error or "total byte cap"});return
    dest=OUT/"dist"/p
    dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b);total+=len(b)
    files.append({"path":"dist/"+p,"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest(),"content_type":typ})
    if SOURCE.search(p):
        try:scan(p,b.decode("utf-8"),url)
        except (ValueError,UnicodeError) as e:failed.append({"path":p,"error":"dependency scan: "+str(e)[:200]})

def main():
    OUT.mkdir(exist_ok=True)
    enqueue(ROOT);accept(fetch(q.popleft()))
    if files:
        for p in KNOWN:enqueue(p)
        with ThreadPoolExecutor(max_workers=6) as pool:
            while q:
                batch=[q.popleft() for _ in range(min(len(q),24))]
                for result in pool.map(fetch,batch):accept(result)
                print(f"Captured {len(files)} files; {len(failed)} failures; {len(q)} queued",flush=True)
    present={f["path"] for f in files}
    mandatory=["dist/index.html","dist/main.js","dist/assets/seating-data.json"] + ["dist/"+p for p in KNOWN if p.startswith("assets/pbr/") and p!="assets/pbr/sources.json"]
    summary={"source":ROOT,"scope":"Published runtime; original workspace and unpublished files not included","files":sorted(files,key=lambda f:f["path"]),"failed":failed,"skipped_reference_assets":sorted(skipped),"total_bytes":total,"missing_required":[x for x in mandatory if x not in present],"path_cap_reached":len(seen)>=MAX_PATHS}
    (OUT/"recovery-manifest.json").write_text(json.dumps(summary,indent=2)+"\n")
    print(json.dumps({k:v for k,v in summary.items() if k!="files"},indent=2))
    return 0 if not summary["missing_required"] else 1

if __name__=="__main__":sys.exit(main())
