// بدون نموذج + بدون نت: لازم رسالة واضحة، والكتابة/اليدوي شغالين
const {launch,prep}=require('./common');
(async()=>{const {ctx,p}=await launch({dir:process.argv[2],online:true});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:20000});await ctx.setOffline(true);await p.waitForTimeout(300);
await p.evaluate(()=>openAdd({tab:'voice'}));await p.waitForTimeout(300);
const t=await p.textContent('#addscr');console.log('setup shown:',t.includes('تنزيل المحرك الصوتي'),'| offline msg:',t.includes('مفيش نت دلوقتي'),'| download disabled:',await p.$eval('[data-act="vDl"]',b=>b.disabled));
await p.screenshot({path:process.argv[3]});await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
