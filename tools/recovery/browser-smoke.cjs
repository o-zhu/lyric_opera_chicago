const {chromium}=require(process.env.PLAYWRIGHT_CORE);
const {spawn}=require('node:child_process');
const path=require('node:path');
(async()=>{
  const server=spawn('node',['tools/serve.mjs'],{stdio:'inherit'});
  let browser;
  try{
    for(let i=0;i<40;i++){try{if((await fetch('http://127.0.0.1:4173/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:800,height:600},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|Lyric Opera startup/i.test(m.text()))errors.push(m.text());});
    await page.goto('http://127.0.0.1:4173/?safe=1',{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#loader').classList.contains('loaded')||document.querySelector('#loader').classList.contains('failed'),{},{timeout:90000});
    const info=await page.evaluate(()=>({status:document.querySelector('#load-status').textContent,loader:document.querySelector('#loader').className,info:window.lyricExplorer?.getInfo()}));
    console.log('Startup',JSON.stringify(info));
    if(!info.loader.includes('loaded')||!info.info?.ready||info.info.numberedSeats!==2988||info.info.drawCalls===0)throw Error('First render not confirmed: '+JSON.stringify(info));
    await page.locator('#myseats-btn').click({force:true,timeout:20000});
    await page.waitForFunction(()=>window.lyricExplorer?.getInfo()?.selected==='main/F/104',{},{timeout:30000});
    console.log('F104 selection',JSON.stringify(await page.evaluate(()=>window.lyricExplorer.getInfo())));
    if(errors.length)throw Error(errors.join('\n'));
    await page.screenshot({path:'lyric-opera-browser-smoke.png',timeout:30000});
    console.log('Browser smoke passed');
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
