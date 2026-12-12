// v2.7: مفاتيح ثابتة، وضع الترتيب، إخفاء، ترتيب القوائم، سحب الصفوف، مطابقة الرصيد، النسخ الاحتياطي
const {launch,prep}=require('./common');
(async()=>{
  const {ctx,p,logs}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-v27-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g))};
  await p.evaluate(()=>{const m=todayStr().slice(0,7);S.profile={name:'ت',photo:''};S.income.push({id:'i',month:m,label:'م',amount:9000,wallet:'Instapay'});
    S.expenses.push({id:'e1',cat:S.cats[0].id,amount:50,date:todayStr(),note:'أول',pay:'كاش'},{id:'e2',cat:S.cats[1].id,amount:70,date:todayStr(),note:'تاني',pay:'كاش'});
    S.quick.push({cat:S.cats[0].id,amount:10,note:'ا'},{cat:S.cats[1].id,amount:20,note:'ب'},{cat:S.cats[2].id,amount:30,note:'ج'});
    UI.homeShow={summary:1,donut:1,history:1,daily:1};saveUI();save();render()});
  const SELC='#app > .card,#app > .call,#app > details,#app > section';
  const titles=()=>p.evaluate(s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent).map(e=>{const h=e.querySelector('h3,summary,.acc-n,b');return h?h.textContent.trim().slice(0,10):e.id}).filter(Boolean),SELC);
  const cdp=await ctx.newCDPSession(p);
  const T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const rect=sel=>p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r.top,r.bottom]},sel);
  const dragTo=async(x,y0,y1,hold)=>{await T('touchStart',x,y0);await p.waitForTimeout(hold);for(let i=1;i<=12;i++){await T('touchMove',x,y0+(y1-y0)*i/12);await p.waitForTimeout(35)}await T('touchEnd',0,0);await p.waitForTimeout(400)};

  // 1) وضع الترتيب بالمقبض
  const t0=await titles();console.log(t0);
  await p.click('[data-act=rEdit]');await p.waitForTimeout(300);
  eq('ظهرت المقابض',await p.locator('.rg').count(),t0.length);
  const cardsRects=()=>p.evaluate(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.querySelector('.rg').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]}),SELC);
  let cr=await cardsRects();
  await dragTo(cr[3][0],cr[3][1],cr[1][1]-30,50);
  const t1=await titles();console.log(t1);
  eq('المقبض حرّك الكارت الرابع لتحت الأول',t1.indexOf(t0[3])<t1.indexOf(t0[2]),true);
  // ضغطة على كارت في وضع الترتيب ما تنفّذش حاجة
  const before=await p.evaluate(()=>tab);await p.click('#hcash [data-act=wTransfer]').catch(()=>{});await p.waitForTimeout(200);
  eq('الأزرار متعطلة في وضع الترتيب',await p.evaluate(()=>document.querySelector('dialog[open]')?1:0),0);
  // 2) إخفاء
  await p.click('.rh [data-act=rToggle] >> nth=2');await p.waitForTimeout(300);
  eq('كارت مخفي ظاهر باهت في الترتيب',await p.locator('.rhid').count(),1);
  await p.click('.rbar [data-act=rEdit]');await p.waitForTimeout(300);
  const t2=await titles();eq('بعد «تم» الكارت اختفى',t2.length,t0.length-1);
  // 3) المفاتيح ثابتة لما الشهر يتغير
  await p.evaluate(()=>{M=addM(M,-1);render()});const t3=await titles();
  eq('المفاتيح من غير اسم شهر',await p.evaluate(()=>S.layout.order.home.some(k=>/ديسمبر|يناير|نوفمبر/.test(k))),false);
  await p.evaluate(()=>{M=todayStr().slice(0,7);render()});
  eq('الترتيب لسه زي ما هو',await titles(),t2);
  // 4) تخصيص الشاشة في شاشة تانية
  await p.evaluate(()=>{tab='month';render()});const m0=await titles();
  await p.click('[data-act=rCfg]');await p.waitForTimeout(200);await p.uncheck('#dform [data-k="1"]');await p.click('#dform button:not([type=button])');await p.waitForTimeout(300);
  eq('إخفاء من التخصيص',(await titles()).length,m0.length-1);
  // 5) التخزين في البيانات + الدمج
  eq('التخطيط جوه S',await p.evaluate(()=>Object.keys(S.layout.order).sort().join()+'|'+Object.keys(S.layout.hide).sort().join()),'home|home,month');
  const mr=await p.evaluate(()=>{const b=clone(S);S=defState();const m=mergeAll(b);const ok=JSON.stringify(m.R.layout.order.home)===JSON.stringify(b.layout.order.home)&&JSON.stringify(m.R.layout.hide.month)===JSON.stringify(b.layout.hide.month);S=b;return ok});
  eq('الدمج بيرجع الترتيب والإخفاء',mr,true);
  await p.evaluate(()=>{tab='home';render()});
  // 6) ترتيب الحسابات من الرئيسية (ضغطة مطولة على صف)
  const accs=()=>p.evaluate(()=>[...document.querySelectorAll('#hcash .item[data-act=accLog]')].map(r=>r.dataset.id));
  await p.setViewportSize({width:412,height:2400});await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(500);const a0=await accs();
  const rows=await p.evaluate(()=>[...document.querySelectorAll('#hcash .item[data-act=accLog]')].map(r=>{const b=r.getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]}));
  console.log('dbg',rows,await p.evaluate(()=>[document.querySelector('dialog[open]')?'dlg':'-',!!document.getElementById('addscr'),document.body.className,scrollY]));
  await dragTo(rows[2][0],rows[2][1],rows[0][1]-25,700);
  const a1=await accs();eq('ترتيب الحسابات اتغير',a1[0],a0[2]);
  eq('اتحفظ في S.pays',await p.evaluate(()=>S.pays[0]),a0[2]);
  eq('بيظهر في شاشة الإضافة بنفس الترتيب',await p.evaluate(()=>{openAdd({tab:'manual'});const r=[...document.querySelectorAll('#addscr .accpick button')].map(b=>b.dataset.id);closeAdd();return r[0]}),a0[2]);
  // 7) ترتيب الأنواع وأزرار سريعة
  await p.evaluate(()=>{tab='more';openDD='types';render()});await p.waitForTimeout(200);
  const c0=await p.evaluate(()=>S.cats.map(k=>k.id));
  const cr2=await p.evaluate(()=>[...document.querySelectorAll('.acc-b .item')].slice(0,3).map(r=>{const b=r.getBoundingClientRect();return[b.left+60,b.top+b.height/2]}));
  await p.evaluate(()=>document.querySelector('.acc-b').scrollIntoView({block:'center'}));await p.waitForTimeout(200);
  const cr3=await p.evaluate(()=>[...document.querySelectorAll('.acc-b .item')].slice(0,3).map(r=>{const b=r.getBoundingClientRect();return[b.left+60,b.top+b.height/2]}));
  await dragTo(cr3[2][0],cr3[2][1],cr3[0][1]-22,700);
  eq('ترتيب الأنواع',await p.evaluate(()=>S.cats[0].id),c0[2]);
  await p.evaluate(()=>{tab='home';render();A.manageQuick()});await p.waitForTimeout(200);
  const qr=await p.evaluate(()=>[...document.querySelectorAll('#dform .item')].map(r=>{const b=r.getBoundingClientRect();return[b.left+60,b.top+b.height/2]}));
  await dragTo(qr[2][0],qr[2][1],qr[0][1]-22,700);
  eq('ترتيب الأزرار السريعة',await p.evaluate(()=>S.quick.map(q=>q.note).join('')),'جاب');
  await p.evaluate(()=>$('#dlg').close());

  // 8) سحب الصف: مسح مع تراجع، وتعديل
  await p.evaluate(()=>{tab='day';render()});await p.waitForTimeout(200);
  const row=async n=>p.evaluate(n=>{const r=[...document.querySelectorAll('#app .item')].filter(x=>x.querySelector('[data-act=editExpense]'))[n];r.scrollIntoView({block:'center'});const b=r.getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]},n);
  let rr=await row(0);const n0=await p.evaluate(()=>S.expenses.length);
  await T('touchStart',rr[0]+60,rr[1]);for(let i=1;i<=10;i++){await T('touchMove',rr[0]+60-i*14,rr[1]+1);await p.waitForTimeout(30)}await T('touchEnd',0,0);await p.waitForTimeout(400);
  eq('سحب شمال مسح',await p.evaluate(()=>S.expenses.length),n0-1);
  await p.click('#toastu button');await p.waitForTimeout(300);
  eq('تراجع رجّعه',await p.evaluate(()=>S.expenses.length),n0);
  rr=await row(0);
  await T('touchStart',rr[0]-60,rr[1]);for(let i=1;i<=10;i++){await T('touchMove',rr[0]-60+i*14,rr[1]+1);await p.waitForTimeout(30)}await T('touchEnd',0,0);await p.waitForTimeout(500);
  eq('سحب يمين فتح التعديل',await p.evaluate(()=>!!AD&&!!AD.edit),true);await p.evaluate(()=>closeAdd());
  // سحب قصير ما يعملش حاجة، وتمرير رأسي عادي
  rr=await row(0);await T('touchStart',rr[0],rr[1]);for(let i=1;i<=5;i++){await T('touchMove',rr[0]+i*8,rr[1]+1);await p.waitForTimeout(30)}await T('touchEnd',0,0);await p.waitForTimeout(300);
  eq('سحب قصير',await p.evaluate(()=>[S.expenses.length,!!AD]),[n0,false]);

  // 9) مطابقة الرصيد
  await p.evaluate(()=>{tab='home';render();A.accRec({id:'كاش'})});await p.waitForTimeout(200);
  const calcB=await p.evaluate(()=>walletBalance('كاش'));
  await p.fill('#rcAct',String(calcB-30));await p.waitForTimeout(100);
  eq('الفرق ظاهر',(await p.textContent('#rcDiff')).includes('30'),true);
  await p.click('#rcAdj');await p.waitForTimeout(300);
  eq('بعد التسوية الرصيد مطابق',await p.evaluate(()=>walletBalance('كاش')),calcB-30);
  eq('التسوية مش مصروف',await p.evaluate(()=>calc(CURM).spent),120);
  await p.evaluate(()=>A.accRec({id:'كاش'}));await p.fill('#rcAct',String(calcB-30-5));await p.click('#rcAlt');await p.waitForTimeout(300);
  eq('كمصروف غير مسجل',await p.evaluate(()=>[walletBalance('كاش'),calc(CURM).spent]),[calcB-35,125]);
  await p.evaluate(()=>A.accLog({id:'كاش'}));await p.click('[data-act=adjDel]');await p.waitForTimeout(300);
  eq('إلغاء التسوية',await p.evaluate(()=>walletBalance('كاش')),calcB-5);
  await p.screenshot({path:'/tmp/mz-v27.png'});
  console.log('console',logs.filter(l=>!/Service Worker registration/.test(l)));console.log('bad',bad);await ctx.close();process.exit(bad?1:0)
})();
