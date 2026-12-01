/* Independent entry point: catches module resolution errors before main.js can run. */
(() => {
  const loader = document.getElementById('loader');
  const status = document.getElementById('load-status');
  let ready = false;
  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px;max-width:320px';
  const button = (label, action) => {
    const b=document.createElement('button');
    b.type='button';b.className='secondary-button';
    b.style.cssText='width:auto;padding:10px 14px';
    b.textContent=label;b.addEventListener('click',action);controls.append(b);
  };
  button('Retry',()=>location.reload());
  button('Start in Lightweight mode',()=>{
    const u=new URL(location.href);u.searchParams.set('safe','1');location.href=u.href;
  });
  button('Drawings & references',()=>{
    const d=document.getElementById('references-dialog');
    if(d && !d.open){d.showModal();d.querySelector('.close-dialog').onclick=()=>d.close();}
  });
  const fail = (error) => {
    if (ready) return;
    console.error('Lyric Opera startup:',error);
    loader.classList.remove('loaded');
    loader.classList.add('failed');
    status.textContent='The auditorium could not finish loading. '+String(error?.message||error).slice(0,300);
    if (!controls.isConnected) loader.append(controls);
  };
  const timeout=setTimeout(()=>{
    fail(new Error('Startup exceeded 45 seconds at: '+status.textContent));
  },45000);
  window.addEventListener('lyric:render-error',event=>{ready=false;clearTimeout(timeout);fail(event.detail);});
  // A slow but successful startup may recover from the timeout.
  (async()=>{
    try {
      status.textContent='Loading the auditorium modules…';
      const app=await import('./main.js');
      if(typeof app.boot!=='function')throw new Error('Application entry point unavailable');
      await app.boot();
      if(!window.lyricExplorer?.getInfo()?.ready)throw new Error('Application did not report a rendered first frame');
      ready=true;clearTimeout(timeout);controls.remove();loader.classList.remove('failed');loader.classList.add('loaded');
    } catch(error) {clearTimeout(timeout);fail(error);}
  })();
})();
