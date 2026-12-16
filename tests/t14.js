// v2.8: خصوصية، التحديثات، رسائل البنك. السيرفر على 8080
const {launch,prep}=require('./common');
(async()=>{
  const {ctx,p,logs}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-v28-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g))};
  // ---------- الخصوصية ----------
  await p.evaluate(()=>{localStorage.setItem('masrofi_hide','0')});await p.reload();await prep(p);
  eq('بيفتح مخفي حتى لو التخزين القديم يقول ظاهر',await p.evaluate(()=>HIDEAMT),true);
  await p.evaluate(()=>{const m=todayStr().slice(0,7),c=S.cats;S.profile={name:'ت',photo:''};
    S.income.push({id:'i1',month:m,label:'م',amount:73910,wallet:'Instapay'});
    S.expenses.push({id:'e1',cat:c[0].id,amount:4455,date:todayStr(),note:'اختبار',pay:'كاش'});
    S.wallets={'كاش':{open:81230}};
    S.fixed.push({id:'f1',name:'إيجار',amount:6677,cat:c[0].id,day:1,start:m,end:''});
    S.debts.push({id:'d1',title:'دين',end:addM(m,4),items:[{id:'it',creditor:'أحمد',amount:99887}],pays:[]});
    S.goals.push({id:'g1',name:'عمرة',icon:'🕋',target:55443,end:addM(m,8),contribs:[]});S.dayLimit=1357;S.cats[0].limit=2468;save();render()});
  const NUMS=['73910','73,910','4455','4,455','81230','81,230','6677','6,677','99887','99,887','55443','55,443','1357','1,357','2468','2,468'];
  const leak=()=>p.evaluate(nums=>{const hit=new Set(),scan=t=>{for(const n of nums)if(t.includes(n))hit.add(n)};
    const all=document.querySelectorAll('body *');all.forEach(e=>{if(['SCRIPT','STYLE'].includes(e.tagName))return;
      for(const a of ['title','aria-label','placeholder','data-sw'])scan(e.getAttribute(a)||'');
      if(e.children.length===0)scan(e.textContent||'');});
    scan(document.body.textContent);
    return [...hit]},NUMS);
  const tabs=['home','day','week','month','cmp','fixed','debt','goal','more'];
  for(const t of tabs){await p.evaluate(t=>{tab=t;calcPage=false;openDD=null;render()},t);const l=await leak();if(l.length)bad++;console.log((l.length?'BAD ':'ok  ')+'خصوصية '+t+' '+JSON.stringify(l))}
  // المزيد بكل القوائم المنسدلة
  const dds=await p.evaluate(()=>{tab='more';render();return[...document.querySelectorAll('.acc-h')].map(b=>b.dataset.id)});
  let ddLeaks=[];for(const id of dds){await p.evaluate(id=>{tab='more';openDD=id;render()},id);const l=await leak();if(l.length)ddLeaks.push([id,l])}
  eq('المزيد بكل أقسامه',ddLeaks,[]);
  // أرقام بتظهر بعد الضغط على العين
  await p.evaluate(()=>{tab='home';openDD=null;render()});await p.click('.eyebtn');await p.waitForTimeout(200);
  eq('العين بتظهر الأرقام',(await leak()).length>0,true);
  eq('الحساب لسه صح وراء الإخفاء',await p.evaluate(()=>{HIDEAMT=true;const v=accTotal();HIDEAMT=false;return v}),73910+81230-4455);
  // إعادة الإخفاء بعد غياب أكتر من دقيقة
  await p.evaluate(()=>{HIDEAMT=false;let h=false;Object.defineProperty(document,'hidden',{get:()=>h,configurable:true});window.__h=v=>{h=v;document.dispatchEvent(new Event('visibilitychange'))};window.__h(true);const n=Date.now;Date.now=()=>n()+61000;window.__h(false);Date.now=n});
  eq('رجع مخفي بعد غياب دقيقة',await p.evaluate(()=>HIDEAMT),true);
  await p.evaluate(()=>{HIDEAMT=false;const n=Date.now;window.__h(true);Date.now=()=>n()+5000;window.__h(false);Date.now=n});
  eq('غياب قصير ما يخفيش',await p.evaluate(()=>HIDEAMT),false);
  await p.evaluate(()=>{HIDEAMT=true;render()});

  // ---------- التحديثات ----------
  const sw=await p.evaluate(async()=>(await (await fetch('service-worker.js')).text()).match(/VERSION = '([^']+)'/)[1]);
  eq('أحدث إصدار في السجل = إصدار التطبيق',await p.evaluate(()=>CHANGELOG[0].v),sw);
  await p.evaluate(()=>{localStorage.clear()});await p.reload();await prep(p);
  eq('أول مرة: إصدار واحد غير مقروء',await p.evaluate(()=>logUnread()),1);
  eq('إشعار «شوف الجديد»',await p.waitForSelector('#toastu button',{timeout:6000}).then(b=>b.textContent()),'شوف الجديد');
  eq('نقطة على المزيد',await p.locator('#morebtn .updot').count(),1);
  await p.click('#toastu button');await p.waitForTimeout(400);
  eq('فتح القسم وعرض الإصدار',await p.evaluate(()=>[openDD,/مميزات جديدة|تحسينات|إصلاحات/.test(document.body.innerText)]),['m_سجلالإصدارات',true]);
  eq('النقطة اختفت بعد القراءة',[await p.evaluate(()=>logUnread()),await p.locator('#morebtn .updot').count()],[0,0]);
  eq('كل الإصدارات القديمة موجودة',await p.evaluate(()=>document.querySelectorAll('[data-act=wnTog]').length),await p.evaluate(()=>CHANGELOG.length));
  await p.evaluate(()=>{CHANGELOG.unshift({v:'v9.9.9',d:'2030-01-01',new:['ميزة'],better:[],fixed:[]});render()});
  eq('إصدار جديد: النقطة ترجع',[await p.evaluate(()=>logUnread()),await p.locator('#morebtn .updot').count()>0],[1,true]);
  await p.click('[data-act=wnTog][data-id="v9.9.9"]');await p.waitForTimeout(200);
  eq('وبعد فتحه تختفي',await p.evaluate(()=>logUnread()),0);
  await p.evaluate(()=>{CHANGELOG.shift();tab='home';openDD=null;render()});

  // ---------- رسائل البنك ----------
  await p.evaluate(()=>{S.profile={name:'ت',photo:''};S.accSet=true;save();render()});
  const NBE='NBE: تم خصم 250.50 EGP من بطاقتك لدى CARREFOUR بتاريخ 2026-12-09 14:32. رصيدك المتاح 5,000.00 EGP';
  const ATM='تم سحب نقدي 1000 جنيه من ATM بنك مصر بتاريخ 10/12/2026 رصيدك 4000';
  const DEP='CIB: تم إيداع مبلغ 3000 جنيه في حسابك بتاريخ 2026-12-11 رصيدك الحالي 9000';
  const IPN='تم تحويل 1500 جنيه عبر انستاباي إلى احمد محمد بتاريخ 2026-12-11';
  const an=await p.evaluate(a=>a.map(t=>{const r=smsAnalyze(t);return[r.kind,r.amount,r.date,r.time,r.bank,r.to,r.balance]}),[NBE,ATM,DEP,IPN]);
  eq('تحليل الخصم',an[0],['expense',250.5,'2026-12-09','14:32','البنك الأهلي','',5000]);
  eq('تحليل ATM = تحويل لكاش',an[1],['transfer',1000,'2026-12-10','','بنك مصر','كاش',4000]);
  eq('تحليل إيداع',an[2],['income',3000,'2026-12-11','','CIB','',9000]);
  eq('تحليل تحويل لشخص = مصروف',[an[3][0],an[3][1],an[3][4]],['expense',1500,'InstaPay']);
  const cnt=()=>p.evaluate(()=>[S.expenses.length,S.income.length,S.transfers.length]);
  const before=await cnt();
  await p.evaluate(t=>smsIncoming(t),NBE);await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));
  eq('الجملة المطلوبة',(await p.textContent('#smsQ')).includes('تم اكتشاف مصروف بقيمة 250.5')&&(await p.textContent('#smsQ')).includes('هل تريد تسجيل هذه العملية'),true);
  eq('ما اتسجلش قبل الموافقة',await cnt(),before);
  await p.selectOption('#dform [name=acc]','كاش');await p.click('#smsOk');await p.waitForTimeout(400);
  eq('اتسجل مصروف من كاش',await p.evaluate(()=>{const e=S.expenses.at(-1);return[e.amount,e.pay,e.date,!!e.sref]}),[250.5,'كاش','2026-12-09',true]);
  await p.evaluate(t=>smsIncoming(t),NBE);await p.waitForTimeout(400);
  eq('نفس الرسالة تاني: متتكررش',[await p.evaluate(()=>document.getElementById('dlg').open?1:0),(await cnt())[0]],[0,before[0]+1]);
  // البنك اتربط بحساب كاش
  await p.evaluate(t=>smsIncoming(t),NBE.replace('250.50','80.00'));await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));
  eq('البنك الأهلي اتفتكر على كاش',await p.inputValue('#dform [name=acc]'),'كاش');await p.click('#smsNo');await p.waitForTimeout(400);
  eq('الرفض ما سجلش حاجة',(await cnt())[0],before[0]+1);
  await p.evaluate(t=>smsIncoming(t),NBE.replace('250.50','80.00'));await p.waitForTimeout(400);
  eq('المرفوضة ما تتسألش تاني',await p.evaluate(()=>document.getElementById('dlg').open?1:0),0);
  // تحويل داخلي مش مصروف
  const bal0=await p.evaluate(()=>[walletBalance('كاش'),walletBalance('Instapay'),calc(CURM).spent]);
  await p.evaluate(t=>{S.accSet=true;smsIncoming(t)},ATM);await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));
  eq('ATM جاهز كتحويل',await p.inputValue('#dform [name=kind]'),'transfer');
  await p.selectOption('#dform [name=acc]','Instapay');await p.click('#smsOk');await p.waitForTimeout(400);
  const bal1=await p.evaluate(()=>[walletBalance('كاش'),walletBalance('Instapay'),calc(CURM).spent]);
  eq('التحويل: كاش +1000 و Instapay -1000 والمصروف زي ما هو',[bal1[0]-bal0[0],bal1[1]-bal0[1],bal1[2]-bal0[2]],[1000,-1000,0]);
  // إيداع
  await p.evaluate(t=>smsIncoming(t),DEP);await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));await p.click('#smsOk');await p.waitForTimeout(400);
  eq('الإيداع اتسجل دخل',await p.evaluate(()=>{const x=S.income.at(-1);return[x.amount,x.wallet]}),[3000,'Instapay']);
  // تحذير تشابه
  await p.evaluate(()=>S.expenses.push({id:'dupx',cat:S.cats[0].id,amount:1500,date:'2026-12-11',note:'يدوي',pay:'كاش'}));
  await p.evaluate(t=>smsIncoming(t),IPN);await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));
  eq('تحذير عملية مشابهة',await p.locator('#dform .warnbox').count(),1);await p.click('#smsNo');await p.waitForTimeout(300);
  // أكتر من رسالة في لصق واحد
  const q0=await cnt();
  await p.evaluate(t=>smsIncoming(t),'NBE: تم خصم 11 EGP لدى A بتاريخ 2026-12-01\n\nNBE: تم خصم 22 EGP لدى B بتاريخ 2026-12-02');
  await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));await p.click('#smsOk');await p.waitForTimeout(900);await p.waitForFunction(()=>document.getElementById('dlg').open&&document.querySelector('#smsOk'));await p.click('#smsOk');await p.waitForTimeout(500);
  eq('رسالتين اتسجلوا',(await cnt())[0]-q0[0],2);
  // شاشة اللصق
  await p.evaluate(()=>A.smsPaste());await p.fill('#smsTxt','مفيش مبلغ هنا');await p.click('#smsGo');await p.waitForTimeout(500);
  eq('رسالة من غير مبلغ',await p.evaluate(()=>document.getElementById('dlg').open?1:0),0);
  // دمج: seen والخريطة
  const mg=await p.evaluate(()=>{const b=clone(S);S=defState();const m=mergeAll(b);return[Object.keys(m.R.sms.seen).length>3,m.R.sms.map['البنك الأهلي']]});
  eq('الدمج بيرجّع سجل الرسائل والربط',mg,[true,'كاش']);
  console.log('console',logs.filter(l=>!/Service Worker registration/.test(l)));console.log('bad',bad);await ctx.close();process.exit(bad?1:0)
})();
