// اختبار التحديث: نسخة جديدة من الـ Service Worker ما تمسحش البيانات ولا النموذج
const {launch,prep}=require('./common');
(async()=>{const {ctx,p}=await launch({dir:process.argv[2],online:true});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
const before=await p.evaluate(()=>S.expenses.length);
await p.waitForFunction(async()=>(await caches.keys()).includes('masrofi-core-v2.0.1'),null,{timeout:30000,polling:500});
await p.waitForTimeout(1500);
await p.reload();await prep(p);
console.log('caches after update:',await p.evaluate(async()=>(await caches.keys()).join(', ')));
console.log('expenses before/after:',before,await p.evaluate(()=>S.expenses.length));
console.log('new JS active:',await p.evaluate(()=>asrFix('صرفت مئتين جنيه على الغدى')));
console.log('voice still ready:',await p.evaluate(async()=>{await new Promise(r=>setTimeout(r,500));return voiceReady()}));
await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
