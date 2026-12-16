const {chromium,devices}=require('playwright');
exports.launch=async(o)=>{
  const args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'];
  if(o.audio)args.push('--use-file-for-fake-audio-capture='+o.audio);
  const opt={...devices['Pixel 7'],args,permissions:['microphone'].concat(o.perms||[])};if(o.channel)opt.channel=o.channel;if(o.noSW)opt.serviceWorkers='block';
  if(o.online)opt.proxy={server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'};
  const ctx=await chromium.launchPersistentContext(o.dir,opt);
  if(o.offline)await ctx.setOffline(true);
  const p=ctx.pages()[0]||await ctx.newPage();
  const logs=[];p.on('console',m=>{if(['error','warning'].includes(m.type()))logs.push(m.type()+': '+m.text())});p.on('pageerror',e=>logs.push('pageerror: '+e.message));
  return {ctx,p,logs};
};
exports.prep=async(p)=>{await p.waitForFunction(()=>typeof A!=='undefined'&&typeof render==='function');await p.waitForTimeout(500);
  await p.evaluate(()=>{const w=document.getElementById('welcome');if(w&&!w.hidden)closeWelcome();const d=document.getElementById('dlg');if(d.open)d.close()});await p.waitForTimeout(300);
  await p.evaluate(()=>{const d=document.getElementById('dlg');if(d.open)d.close()});};
