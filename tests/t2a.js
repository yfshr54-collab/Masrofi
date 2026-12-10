// المرحلة A (أونلاين): أول فتح + تنزيل المحرك الصوتي من صفحة "المزيد"
const {launch,prep}=require('./common');const model=process.argv[3]||'base';
(async()=>{const {ctx,p,logs}=await launch({dir:process.argv[2],online:true});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:20000}).catch(()=>console.log('no controller yet'));
await p.evaluate(()=>A.tab({id:'more'}));await p.waitForSelector('[data-act="vDl"]');
await p.check(`input[name="vModel"][value="${model}"]`);
const t0=Date.now();await p.click('[data-act="vDl"]');
await p.waitForTimeout(4000);await p.screenshot({path:process.argv[2]+'/../s-voice-download.png'});
console.log('progress text:',await p.evaluate(()=>(document.querySelector('[data-vprogt]')||{}).textContent));
await p.waitForFunction(()=>!VOICE_STATE.busy,null,{timeout:600000,polling:1000});
console.log('download+verify secs:',((Date.now()-t0)/1000).toFixed(1),'err:',await p.evaluate(()=>VOICE_STATE.err),'ready:',await p.evaluate(()=>voiceReady()));
console.log('caches:',await p.evaluate(async()=>{const o={};for(const n of await caches.keys()){const k=await (await caches.open(n)).keys();o[n]=k.length}return JSON.stringify(o)}));
console.log('storage:',await p.evaluate(async()=>{const e=await navigator.storage.estimate();return Math.round(e.usage/1e6)+'MB used, persisted='+await navigator.storage.persisted()}));
await p.screenshot({path:process.argv[2]+'/../s-voice-ready.png',fullPage:false});
console.log('logs:',logs.join('\n')||'none');await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
