// بعد إعادة التشغيل أوفلاين: البيانات موجودة + كل الصفحات والتقارير شغالة
const {launch,prep}=require('./common');
(async()=>{const {ctx,p,logs}=await launch({dir:process.argv[2],offline:true});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
const ex=await p.evaluate(()=>S.expenses.map(e=>e.amount+' '+catOf(e.cat).name+' '+(e.note||'')));
console.log('online?',await p.evaluate(()=>navigator.onLine),'| persisted expenses ('+ex.length+'):',ex.join(' | '));
for(const t of ['home','day','week','month','cmp','fixed','debt','goal','more']){await p.evaluate(t=>A.tab({id:t}),t);await p.waitForTimeout(250);const txt=await p.textContent('#app');console.log('tab',t,'chars',txt.length, t==='month'?'| has total 75? '+/75/.test(txt):'')}
await p.evaluate(()=>A.tab({id:'month'}));await p.waitForTimeout(300);await p.screenshot({path:process.argv[3]+'-month.png'});
await p.evaluate(()=>A.tab({id:'more'}));await p.waitForTimeout(300);
console.log('more page voice card:',(await p.textContent('#app')).match(/✅ جاهز ويشتغل من غير نت[^.]*/)?.[0]);
console.log('logs:',logs.filter(l=>!/content-length/.test(l)).join('\n')||'none');await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
