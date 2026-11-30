#!/usr/bin/env python3
"""Surgical repair of captured v5 runtime; never re-create the geometry."""
import json, re, shutil
from pathlib import Path
root=Path("recovery-output/dist")
def edit(name, fn):
    p=root/name
    before=p.read_text(encoding="utf-8")
    after=fn(before)
    if after==before: raise RuntimeError("Expected patch did not apply: "+name)
    p.write_text(after,encoding="utf-8")
def replace(s,old,new):
    if s.count(old)!=1:raise RuntimeError("Expected exactly one occurrence of "+old[:100])
    return s.replace(old,new,1)
# The deployed import map maps only "three", not "three/addons/".
edit("balconies.js",lambda s:replace(s,"'three/addons/utils/BufferGeometryUtils.js'","'./vendor/utils/BufferGeometryUtils.js'"))
utils=root/"vendor/utils";utils.mkdir(parents=True,exist_ok=True)
shutil.copyfile("tools/recovery/vendor/BufferGeometryUtils.js",utils/"BufferGeometryUtils.js")
def html(s):
    s=replace(s,'<script type="module" src="./main.js"></script>','<script defer src="./startup.js"></script>')
    # Hosting-injected challenge is not part of the authored application.
    s=re.sub(r'<script>\(function\(\)\{function c\(\)\{var b=a\.contentDocument.*?</script>','',s,flags=re.S)
    # Retain attributed reference links without copying third-party photographs into the public repo.
    s=re.sub(r'((?:src|href)=")\./(assets/(?:references/|lyric-)[^"]+)"',r'\1https://lyric-opera-explorer.zhuou557737.chatgpt.site/\2"',s)
    return s
edit("index.html",html)
def main(s):
    s=replace(s,"async function boot(){","export async function boot(){")
    s=replace(s,"const mobile=matchMedia('(max-width: 760px)').matches;","const mobile=matchMedia('(max-width: 760px)').matches;\nconst safeMode=new URLSearchParams(location.search).get('safe')==='1';")
    s=replace(s,"new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false})","new THREE.WebGLRenderer({antialias:!safeMode,powerPreference:safeMode?'default':'high-performance',alpha:false})")
    s=replace(s,"setQuality(mobile?'light':'balanced')","setQuality(safeMode||mobile?'light':'balanced')")
    s=replace(s,"composer.render();if(frame%5","if(state.quality==='light')renderer.render(scene,camera);else composer.render();if(frame%5")
    s=replace(s,"await renderSystem.captureEnvironment(theatre);await renderer.compileAsync(scene,camera);renderMap();animate(performance.now());","if(!safeMode){await renderSystem.captureEnvironment(theatre);await renderer.compileAsync(scene,camera);}$('#load-status').textContent='Rendering the first frame…';renderMap();animate(performance.now());")
    s=replace(s,"requestAnimationFrame(()=>$('#loader').classList.add('loaded'));","")
    s=replace(s,"function animate(t){requestAnimationFrame(animate);if(document.hidden)return;","function animate(t){if(document.hidden){requestAnimationFrame(animate);return;}")
    s=replace(s," frame++;\n}"," frame++;requestAnimationFrame(animate);\n}")
    s=replace(s,"version:'5.0.0'","version:'5.1.1-recovery'")
    # Surface startup errors to the independent guard, including imports and WebGL.
    s,n=re.subn(r" \}catch\(error\)\{console\.error\('Lyric Explorer failed to initialize:'.*?\n\}\nboot\(\);\s*$"," }catch(error){throw error;}\n}\n",s,flags=re.S)
    if n!=1:raise RuntimeError("Expected original boot catch and invocation")
    return s
edit("main.js",main)
shutil.copyfile("tools/recovery/startup.js",root/"startup.js")
# No geometry, chair model, source seat data, or texture changes.
print("Repaired bare import, startup guard, and optional lightweight retry.")
