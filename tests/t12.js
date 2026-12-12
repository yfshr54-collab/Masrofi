// ترتيب الكروت بالضغطة المطولة (لمس حقيقي عن طريق CDP). السيرفر على 8080
const {launch,prep}=require('./common');
(async()=>{
  const {ctx,p,logs}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-ord-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g))};
  await p.evaluate(()=>{const m=todayStr().slice(0,7);S.profile={name:'ت',photo:''};S.income.push({id:'i',month:m,label:'م',amount:9000,wallet:'Instapay'});S.expenses.push({id:'e',cat:S.cats[0].id,amount:50,date:todayStr(),note:'x',pay:'كاش'});
    UI.homeShow={summary:1,donut:1,history:1,daily:1};saveUI();save();render()});
  const titles=()=>p.evaluate(()=>[...document.querySelectorAll('#app > .card,#app > .call,#app > details,#app > section')].map(e=>((e.querySelector('h3,b')||{}).textContent||e.id).trim().slice(0,12)));
  const cdp=await ctx.newCDPSession(p);
  const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:200,y}]});
  const t0=await titles();console.log(t0);
  const rects=()=>p.evaluate(()=>[...document.querySelectorAll('#app > .card,#app > .call,#app > details,#app > section')].map(e=>{const r=e.getBoundingClientRect();return[r.top,r.bottom]}));
  // ضغطة عادية: ما تحرّكش حاجة
  let R=await rects();await touch('touchStart',R[1][0]+20);await p.waitForTimeout(100);await touch('touchEnd');await p.waitForTimeout(200);
  eq('ضغطة عادية',await titles(),t0);
  // ضغطة مطولة على الكارت التاني وسحب لتحت لحد بعد الكارت الرابع
  R=await rects();const sy=R[1][0]+20;
  await touch('touchStart',sy);await p.waitForTimeout(700);
  eq('وضع السحب اشتغل',await p.evaluate(()=>!!document.querySelector('.rdrag')),true);
  const ty=R[3][1]+10;for(let i=1;i<=12;i++){await touch('touchMove',sy+(ty-sy)*i/12);await p.waitForTimeout(40)}
  await p.screenshot({path:'/tmp/mz-ord-mid.png'});
  await touch('touchEnd');await p.waitForTimeout(400);
  const t1=await titles();console.log(t1);
  eq('الكارت اتحرك',t1[1]!==t0[1]&&t1.length===t0.length&&[...t1].sort().join()===[...t0].sort().join(),true);
  eq('اتحفظ',await p.evaluate(()=>S.layout.order.home.length),t0.length);
  await p.reload();await prep(p);
  eq('بعد إعادة الفتح',await titles(),t1);
  // سحب لفوق في شاشة تانية (الشهري)
  await p.evaluate(()=>{tab='month';render()});const m0=await titles();console.log(m0);
  await p.evaluate(()=>scrollTo(0,0));R=await rects();const n=3;
  await touch('touchStart',R[n][0]+15);await p.waitForTimeout(700);const ty0=R[0][0]-60;
  for(let i=1;i<=14;i++){await touch('touchMove',R[n][0]+15+(ty0-R[n][0]-15)*i/14);await p.waitForTimeout(40)}
  await touch('touchEnd');await p.waitForTimeout(400);const m1=await titles();console.log(m1.slice(0,5));
  eq('الشهري: الكارت الرابع بقى الأول',m1[0],m0[n]);
  await p.evaluate(()=>{tab='home';render()});eq('الرئيسية ما اتأثرتش',await titles(),t1);
  console.log('console',logs);console.log('bad',bad);await ctx.close();process.exit(bad?1:0)
})();
