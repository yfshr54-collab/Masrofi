const {chromium,devices}=require('playwright');
// التاريخ ثابت (نص الشهر) عشان النتيجة ما تتغيرش حسب يوم التشغيل. لتجربة يوم تاني: FAKE=2026-12-31T12:00:00 node t19.js
// الـ Service Worker ساعته حقيقية، فالاختبارات اللي بتستخدمه (من غير noSW) بتمشي على التاريخ الحقيقي.
const FAKE=process.env.FAKE||'2026-12-14T12:00:00';
const shim=off=>{const D=Date;globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}};
exports.launch=async(o)=>{
  const args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'];
  if(o.audio)args.push('--use-file-for-fake-audio-capture='+o.audio);
  const opt={...devices['Pixel 7'],args,permissions:['microphone'].concat(o.perms||[])};if(o.channel)opt.channel=o.channel;if(o.noSW)opt.serviceWorkers='block';
  if(o.online&&process.env.HTTPS_PROXY)opt.proxy={server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'};
  const ctx=await chromium.launchPersistentContext(o.dir,opt);
  if(o.noSW)await ctx.addInitScript(shim,new Date(FAKE).getTime()-Date.now());
  if(o.offline)await ctx.setOffline(true);
  const p=ctx.pages()[0]||await ctx.newPage();
  const logs=[];p.on('console',m=>{if(['error','warning'].includes(m.type()))logs.push(m.type()+': '+m.text())});p.on('pageerror',e=>logs.push('pageerror: '+e.message));
  return {ctx,p,logs};
};
exports.prep=async(p)=>{await p.waitForFunction(()=>typeof A!=='undefined'&&typeof render==='function');await p.waitForTimeout(500);
  await p.evaluate(()=>{const w=document.getElementById('welcome');if(w&&!w.hidden)closeWelcome();const d=document.getElementById('dlg');if(d.open)d.close()});await p.waitForTimeout(300);
  await p.evaluate(()=>{const d=document.getElementById('dlg');if(d.open)d.close()});};
