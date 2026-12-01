const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const url = process.env.LYRIC_URL || 'http://127.0.0.1:4173/';
const output = 'browser-evidence';
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const server=process.env.LYRIC_URL?null:spawn('node',['tools/serve.mjs'],{stdio:'inherit'});
 let browser, page;const errors=[],badRequests=[],result={url,renderer:'unknown',checks:[]};
 const check=(name,value)=>{result.checks.push({name,...value});console.log(name,JSON.stringify(value));};
 const info=()=>page.evaluate(()=>window.lyricExplorer?.getInfo());
 const wait=async(fn,arg,timeout=120000)=>page.waitForFunction(fn,arg,{timeout,polling:250});
 const picture=async(name)=>page.screenshot({path:output+'/'+name+'.png',timeout:120000});
 const selected=async(id)=>wait(id=>window.lyricExplorer?.getInfo()?.selected===id&&!window.lyricExplorer.getInfo().transitioning,id);
 const expectRender=async(prior)=>wait(prior=>window.lyricExplorer?.getInfo()?.renderedFrames>prior,prior);
 const openQuality=async(q)=>{
  const prior=(await info()).renderedFrames;
  await page.locator('#settings-btn').click({timeout:30000});
  await page.locator('#quality').selectOption(q);
  await page.locator('#settings-dialog .close-dialog').click({timeout:30000});
  await wait(q=>window.lyricExplorer?.getInfo()?.quality===q,q);
  await expectRender(prior);
  check('quality '+q,await info());
 };
 try{
  if(server){let ok=false;for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ok=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert(ok,'server did not start');}
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  page=await browser.newPage({viewport:{width:1024,height:768},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|Lyric Opera startup/i.test(m.text()))errors.push(m.text());});
  page.on('requestfailed',r=>{if(r.url().startsWith(url))badRequests.push({url:r.url(),failure:r.failure()});});
  page.on('response',r=>{if(r.url().startsWith(url)&&r.status()>=400)badRequests.push({url:r.url(),status:r.status()});});
  const u=new URL(url);if(process.env.LYRIC_SAFE_MODE==='0')u.searchParams.delete('safe');else u.searchParams.set('safe','1');
  result.actualUrl=u.href;
  await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:60000});
  await wait(()=>document.querySelector('#loader').classList.contains('loaded')||document.querySelector('#loader').classList.contains('failed'),null);
  const startup=await info();check('startup',startup||{status:await page.locator('#load-status').textContent()});
  assert(startup?.ready&&startup.numberedSeats===2988&&startup.drawCalls>0&&startup.triangles>0&&startup.firstFrameMs!==null,'first frame not proven');
  assert.equal(startup.flooring?.strategy,'single-surface-atlas');assert.equal(startup.flooring.atlasSurfaces,37);assert.equal(startup.flooring.legacyOverlays,0);
  assert.equal(startup.quality,'light');assert(await page.locator('#loader').isHidden(),'loading overlay still visible');
  await picture('01-overview');
  await page.locator('#myseats-btn').click({timeout:30000});
  await selected('main/F/104');check('F104',await info());await picture('02-F104');
  if(process.env.LYRIC_STARTUP_ONLY==='1'){
   assert.deepEqual(errors,[],'browser errors');assert.deepEqual(badRequests,[],'missing local runtime assets');result.passed=true;return;
  }
  await page.locator('[data-seat="103"]').click({timeout:30000});
  await selected('main/F/103');check('F103',await info());await picture('03-F103');
  await page.locator('#orbit-mode').click({timeout:30000});assert.equal((await info()).mode,'orbit');
  await page.locator('[data-view="upper"]').click({timeout:30000});
  await wait(()=>window.lyricExplorer.getInfo().view==='upper'&&!window.lyricExplorer.getInfo().transitioning,null);
  check('upper balcony',await info());await picture('04-upper-balcony');
  await page.locator('#fly-mode').click({timeout:30000});assert.equal((await info()).mode,'fly');
  const before=(await info()).camera;await page.keyboard.down('w');await page.waitForTimeout(800);await page.keyboard.up('w');
  await wait(before=>window.lyricExplorer.getInfo().camera.some((v,i)=>Math.abs(v-before[i])>.001),before);
  check('free flight',await info());
  await openQuality('balanced');await picture('05-balanced');
  await openQuality('high');await picture('06-cinematic');
  await openQuality('light');
  await page.setViewportSize({width:390,height:844});
  await wait(()=>window.innerWidth===390,null);await picture('07-mobile-layout');
  check('responsive',{width:390,height:844});
  assert.deepEqual(errors,[],'browser errors');assert.deepEqual(badRequests,[],'missing local runtime assets');
  result.passed=true;
 }catch(e){result.passed=false;result.error=String(e);if(page){try{await picture('failure');}catch{}}throw e;}
 finally{
  result.errors=errors;result.badRequests=badRequests;fs.writeFileSync(output+'/report.json',JSON.stringify(result,null,2)+'\n');
  if(browser)await browser.close();if(server)server.kill();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
