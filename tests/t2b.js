// المرحلة B (أوفلاين بالكامل: السيرفر مقفول + المتصفح offline + مفيش بروكسي)
const {launch,prep}=require('./common');
(async()=>{const dir=process.argv[2],audio=process.argv[3],shot=process.argv[4]||'x';
const {ctx,p,logs}=await launch({dir,offline:true,audio});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
console.log('online?',await p.evaluate(()=>navigator.onLine),'| title:',await p.title(),'| app rendered:',(await p.textContent('#app')).length>100);
const n0=await p.evaluate(()=>S.expenses.length);
if(process.argv[5]==='typed'){
  // تسجيل مصروف بالكتابة
  await p.evaluate(()=>openAdd({tab:'text'}));await p.fill('#tTxt','دفعت 75 جنيه غداء');await p.click('[data-act="adTextGo"]');await p.waitForTimeout(500);
  const last=await p.evaluate(()=>S.expenses[S.expenses.length-1]);console.log('typed saved:',JSON.stringify(last),'| count',n0,'->',await p.evaluate(()=>S.expenses.length));
}
// تسجيل صوتي
await p.evaluate(()=>openAdd({tab:'voice'}));await p.waitForSelector('.mic[data-act="adMic"]');
console.log('voice tab shows offline badge:',(await p.textContent('#addscr')).includes('بيشتغل من غير نت'));
await p.click('.mic[data-act="adMic"]');
await p.waitForFunction(()=>REC&&REC.started,null,{timeout:10000});
const dur=+process.argv[6]||8;await p.waitForTimeout(dur*1000*0.5);await p.screenshot({path:shot+'-recording.png'});await p.waitForTimeout(dur*1000*0.5);
const t0=Date.now();await p.click('#rstop');
await p.waitForTimeout(300);console.log('label after stop:',await p.evaluate(()=>(document.getElementById('vlab')||{}).textContent));
await p.waitForFunction(()=>!REC,null,{timeout:180000,polling:200});
console.log('transcribe secs (stop→result):',((Date.now()-t0)/1000).toFixed(1));
const r=await p.evaluate(()=>({text:AD.voiceText,review:AD.review&&AD.review.map(d=>({amount:d.amount,cat:catOf(d.cat).name,note:d.note,guess:d.guess})),fail:AD.vfail&&AD.vfail.msg,log:AD.vfail&&AD.vfail.log}));
console.log('TEXT:',r.text);console.log('REVIEW:',JSON.stringify(r.review));if(r.fail)console.log('FAIL:',r.fail,'\n',r.log);
await p.screenshot({path:shot+'-review.png'});
const saved=await p.evaluate(()=>S.expenses.length);console.log('nothing saved before review confirm:',saved===n0+(process.argv[5]==='typed'?1:0));
if(r.review){await p.click('[data-act="adRvSave"]');await p.waitForTimeout(400);console.log('after save count:',await p.evaluate(()=>S.expenses.length))}
console.log('logs:',logs.join('\n')||'none');await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
