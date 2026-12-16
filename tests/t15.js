// v2.9: ميزانيات الأنواع + الثابت التلقائي + الإشعارات. السيرفر على 8080
const {launch,prep}=require('./common');
const fs=require('fs');
(async()=>{
  let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
  {
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v29-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.evaluate(()=>{localStorage.setItem('masrofi_show_on_open','1')});await p.reload();await prep(p);
  const toastTxt=()=>p.evaluate(()=>{const t=$('#toast');return t.classList.contains('show')?t.textContent:''});
  const clearToast=()=>p.evaluate(()=>{const t=$('#toast');t.textContent='';t.classList.remove('show')});

  // ---------- الميزانيات ----------
  await p.evaluate(()=>{S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:10000}};
    const cur=todayStr().slice(0,7);
    for(let i=1;i<=3;i++){const m=addM(cur,-i);S.expenses.push({id:'p'+i,cat:'c2',amount:400+i*20,date:m+'-10',note:'',pay:'كاش'},{id:'q'+i,cat:'c1',amount:300,date:m+'-11',note:'',pay:'كاش'})}
    S.cats.find(k=>k.id==='c2').limit=500;save();render()});
  await p.reload();await prep(p);
  eq('أول تحميل: المستوى اتسجل من غير تنبيه',await p.evaluate(()=>JSON.parse(localStorage.getItem('masrofi_budget_lv')).lv),{c2:0});
  const addExp=(amt,cat)=>p.evaluate(([a,c])=>{S.expenses.push({id:uid(),cat:c,amount:a,date:todayStr(),note:'',pay:'كاش'});save();render()},[amt,cat]);
  await clearToast();await addExp(300,'c2');eq('أقل من 80%: مفيش تنبيه',await toastTxt(),'');
  await addExp(110,'c2');eq('تنبيه 80%',await toastTxt(),'⚠️ صرفت 82% من ميزانية 🍽️ أكل وشرب');
  await clearToast();await addExp(20,'c2');eq('90%: مفيش تنبيه تاني',await toastTxt(),'');
  await addExp(100,'c2');eq('تنبيه 100%',await toastTxt(),'🚨 عدّيت ميزانية 🍽️ أكل وشرب (106%)');
  await clearToast();await addExp(5,'c2');eq('بعد ما عدّى: مفيش تكرار',await toastTxt(),'');
  await p.evaluate(()=>{tab='home';M=CURM;render()});
  eq('تنبيه في الرئيسية جوه «محتاج انتباهك» تحت إجمالي فلوسي',await p.evaluate(()=>{const b=$('#bcall'),a=$('#attn');return b&&a?[a.classList.contains('red'),b.closest('#attn')===a&&/^(hcash|guide)$/.test(a.previousElementSibling.id),b.textContent.includes('أكل وشرب')]:null}),[true,true,true]);
  await p.evaluate(()=>{UI.homeShow=Object.assign({},UI.homeShow,{budgets:true});render()});
  eq('الكارت الكامل من التخصيص',await p.evaluate(()=>[!!$('#bcall'),[...document.querySelectorAll('#app h3')].some(h=>h.textContent.startsWith('🚦 ميزانيات'))]),[false,true]);
  await p.evaluate(()=>{HIDEAMT=true;render()});
  eq('الخصوصية: الكارت من غير مبالغ',await p.evaluate(()=>{const t=document.body.innerText;return['535','500'].filter(n=>t.includes(n))}),[]);
  await p.evaluate(()=>{HIDEAMT=false;tab='month';render()});
  eq('كارت الشهر فيه زرار التعديل',await p.evaluate(()=>!!document.querySelector('#app [data-act=budgetsEdit]')),true);
  await p.click('#app [data-act=budgetsEdit]');await p.waitForSelector('#bSug');
  await p.click('#bSug');
  eq('الاقتراح من متوسط 3 شهور (لأقرب 50)',await p.evaluate(()=>[$('#dform').elements.b_c2.value,$('#dform').elements.b_c1.value,$('#dform').elements.b_c0.value]),['450','300','']);
  await p.fill('#dform [name=b_c0]','2000');await p.click('#dform button.btn:not(.sec)');await p.waitForTimeout(300);
  eq('اتحفظت',await p.evaluate(()=>['c0','c1','c2'].map(i=>S.cats.find(k=>k.id===i).limit)),[2000,300,450]);
  await p.evaluate(()=>{S.cats.forEach(k=>k.limit=0);save();tab='month';render()});
  eq('من غير ميزانيات: دعوة للتحديد',await p.evaluate(()=>document.querySelector('#app [data-act=budgetsEdit]').textContent),'+ حدد');
  await p.evaluate(()=>{tab='more';openDD='limits';render()});
  eq('المزيد: زرار ظبط الكل',await p.evaluate(()=>!!document.querySelector('.acc-b [data-act=budgetsEdit]')),true);

  // ---------- الثابت التلقائي ----------
  await p.evaluate(()=>{tab='fixed';openDD=null;M=CURM;render()});
  const today=await p.evaluate(()=>todayStr()),dnow=+today.slice(8);
  const addFixed=async(name,day,auto)=>{await p.click('[data-act=addFixed]');await p.waitForSelector('#dform [name=auto]');
    await p.fill('#dform [name=name]',name);await p.fill('#dform [name=amount]','1500');await p.fill('#dform [name=day]',String(day));
    await p.selectOption('#dform [name=auto]',auto?'1':'');await p.selectOption('#dform [name=pay]','كاش');await p.click('#dform button.btn:not(.sec)');await p.waitForTimeout(300)};
  await clearToast();
  await addFixed('إيجار',Math.max(1,dnow-3),true);
  const f1=await p.evaluate(()=>{const f=S.fixed.at(-1);return{auto:f.auto,pay:f.pay,from:f.autoFrom}});
  const cur=today.slice(0,7),nextM=await p.evaluate(()=>addM(CURM,1));
  eq('الميعاد عدّى الشهر ده: التلقائي من الشهر الجاي',f1,{auto:1,pay:'كاش',from:dnow>3?nextM:cur});
  eq('رسالة «هيتسجل تلقائيًا من»',(await toastTxt()).startsWith('🔁 هيتسجل تلقائيًا من'),true);
  eq('ما اتسجلش حاجة لسه',await p.evaluate(()=>S.expenses.filter(e=>e.fid).length),0);
  eq('الشهر ده لسه متأخر (يدوي)',await p.evaluate(()=>fixedAlerts().map(x=>x.st)),dnow>3?['late']:[]);
  const soonDay=Math.min(28,dnow+2);
  await addFixed('نت',soonDay,true);
  eq('تلقائي قرب ميعاده: مش في التنبيهات',await p.evaluate(()=>fixedAlerts().some(x=>x.f.name==='نت')),false);
  eq('علامة 🔁 في القائمة',await p.evaluate(()=>document.body.innerText.includes('🔁 تلقائي من كاش')),true);
  // نرجّع الزمن: التلقائي بدأ من شهرين فاتوا
  const bal0=await p.evaluate(()=>walletBalance('كاش'));
  await p.evaluate(()=>{const f=S.fixed.find(x=>x.name==='إيجار');f.start=addM(CURM,-2);f.autoFrom=addM(CURM,-2);render()});
  await p.waitForFunction(()=>{const e=$('#toastu');return e&&e.classList.contains('show')&&e.textContent.includes('🔁')},null,{timeout:20000});
  eq('اتسجل 3 شهور',await p.evaluate(()=>S.expenses.filter(e=>e.auto).map(e=>e.date.slice(0,7))),await p.evaluate(()=>[addM(CURM,-2),addM(CURM,-1),CURM]));
  eq('رسالة مع تراجع',await p.textContent('#toastu span'),'🔁 اتسجل تلقائيًا 3 مصاريف ثابتة');
  eq('الرصيد نزل',await p.evaluate(()=>walletBalance('كاش')),bal0-4500);
  eq('تاني render: مفيش تكرار',await p.evaluate(()=>{render();render();return S.expenses.filter(e=>e.auto).length}),3);
  await p.click('#toastu button');await p.waitForTimeout(300);
  eq('تراجع = اتشالوا ومش بيرجعوا',await p.evaluate(()=>{render();return S.expenses.filter(e=>e.auto).length}),0);
  // شهر اتدفع يدوي + آخر شهر للقسط
  await p.evaluate(()=>{const m1=addM(CURM,-1);S.fixed.push({id:'fz',name:'قسط',amount:700,cat:'c0',day:1,start:addM(CURM,-3),end:CURM,auto:1,pay:'كاش',autoFrom:addM(CURM,-3)});
    S.expenses.push({id:'man',amount:700,cat:'c0',date:m1+'-02',note:'قسط',fid:'fz',pay:'كاش'});render()});
  eq('اللي اتدفع يدوي ما يتكررش',await p.evaluate(()=>S.expenses.filter(e=>e.fid==='fz').map(e=>[e.date.slice(0,7),!!e.auto]).sort()),await p.evaluate(()=>[[addM(CURM,-3),true],[addM(CURM,-2),true],[addM(CURM,-1),false],[CURM,true]]));
  await p.evaluate(()=>{const f=S.fixed.find(x=>x.id==='fz');f.end=addM(CURM,-1);f.autoDone=[];S.expenses=S.expenses.filter(e=>!(e.fid==='fz'&&e.auto));render()});
  eq('بعد آخر شهر ما يتسجلش',await p.evaluate(()=>S.expenses.some(e=>e.fid==='fz'&&e.date.slice(0,7)===CURM)),false);
  eq('تعديل الثابت بيحافظ على التلقائي',await p.evaluate(()=>{const f=S.fixed.find(x=>x.name==='إيجار');fixedForm(f);return[$('#dform [name=auto]').value,$('#dform [name=pay]').value]}),['1','كاش']);
  await p.selectOption('#dform [name=auto]','');await p.click('#dform button.btn:not(.sec)');await p.waitForTimeout(200);
  eq('يدوي تاني',await p.evaluate(()=>S.fixed.find(x=>x.name==='إيجار').auto),0);

  // ---------- قايمة الإشعارات ----------
  await p.evaluate(()=>{UI.notif={on:true};saveUI()});
  const q=await p.evaluate(()=>notifQueue());
  eq('مفيش مبالغ في الإشعارات',q.filter(x=>/\d{3}/.test(x.title+x.body)).length,0);
  eq('سجلت النهاردة: مفيش تذكير الليلة',q.some(x=>x.id==='ev:'+today),false);
  eq('تذكير بكرة الساعة 9',await p.evaluate(()=>{const q=notifQueue(),d=new Date();d.setDate(d.getDate()+1);const x=q.find(y=>y.id==='ev:'+d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()));return x&&new Date(x.at).getHours()}),21);
  const netId=await p.evaluate(()=>S.fixed.find(f=>f.name==='نت').id);
  const net=q.filter(x=>x.id.includes(':'+netId+':'));
  eq('الثابت التلقائي: إشعار يوم الميعاد بس',net.map(x=>x.title),['🔁 نت هيتسجل النهاردة']);
  await p.evaluate(()=>{S.fixed.find(f=>f.name==='نت').auto=0});
  eq('اليدوي: قبلها بيوم + يومها',(await p.evaluate(()=>notifQueue())).filter(x=>x.title.includes('نت')).map(x=>x.title),['⏰ بكرة ميعاد نت','📌 ميعاد نت النهاردة']);
  eq('بيانات مشفّرة: من غير أسماء',await p.evaluate(()=>{CK='x';const r=notifQueue().some(x=>x.title.includes('نت'));CK=null;return r}),false);
  await p.evaluate(()=>{UI.notif={on:false};saveUI()});
  eq('مقفولة: القايمة فاضية',await p.evaluate(()=>notifQueue().length),0);
  await p.evaluate(()=>{tab='more';openDD='m_الإشعارات';render()});
  eq('كارت الإشعارات في المزيد',await p.evaluate(()=>document.querySelector('.acc.open .acc-n').textContent),'🔔 الإشعارات');
  await p.screenshot({path:'/tmp/masrofi-test/v29-notif.png'});
  eq('مفيش أخطاء',logs.filter(l=>!/favicon|Failed to load resource|registration blocked by Playwright/.test(l)),[]);
  await ctx.close();
  }

  // ---------- الإشعارات مع الـ Service Worker ----------
  {
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v29sw-'),channel:'chromium',perms:['notifications']});
  await ctx.grantPermissions(['notifications'],{origin:'http://127.0.0.1:8080'});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000}).catch(()=>{});
  if(!await p.evaluate(()=>!!navigator.serviceWorker.controller)){await p.reload();await prep(p)}
  await p.evaluate(()=>{S.profile={name:'ت',photo:''};S.accSet=true;S.fixed.push({id:'ff',name:'إيجار',amount:3000,cat:'c0',day:28,start:CURM,end:''});save();tab='more';openDD='m_الإشعارات';render()});
  await p.click('.acc-b [data-act=notifOn]');await p.waitForTimeout(800);
  eq('اتفعّلت',await p.evaluate(()=>UI.notif.on),true);
  const stored=await p.evaluate(async()=>{const r=await (await caches.open('masrofi-meta')).match('./__notif_queue');return r?(await r.json()).q.length:0});
  eq('القايمة اتكتبت للـ SW',stored>0,true);
  // عنصر جه ميعاده والتطبيق في الخلفية
  const ask=quiet=>p.evaluate(q=>new Promise(res=>{const h=e=>{if(e.data&&e.data.type==='notif-due'){navigator.serviceWorker.removeEventListener('message',h);res(e.data.due.map(x=>x.id))}};navigator.serviceWorker.addEventListener('message',h);navigator.serviceWorker.controller.postMessage({type:'notif-check',quiet:q});setTimeout(()=>res('timeout'),5000)}),quiet);
  const put=items=>p.evaluate(async it=>{const n=Date.now();await (await caches.open('masrofi-meta')).put('./__notif_queue',new Response(JSON.stringify({q:it.map(x=>({...x,at:n+x.at,until:n+x.until}))})))},items);
  await put([{id:'t1',at:-1000,until:60000,title:'📌 تجربة',body:'ب'},{id:'t2',at:3600e3,until:7200e3,title:'لسه',body:''}]);
  eq('اللي جه ميعاده بس',await ask(false),['t1']);
  eq('الإشعار ظهر',await p.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).map(n=>n.title)),['📌 تجربة']);
  eq('ما بيتكررش',await ask(false),[]);
  await put([{id:'t3',at:-1000,until:60000,title:'جوه التطبيق',body:''},{id:'t4',at:-90000,until:-1000,title:'فات',body:''}]);
  eq('التطبيق قدامك: بيرجع للصفحة من غير إشعار، واللي فات وقته ما يظهرش',await ask(true),['t3']);
  await p.waitForTimeout(200);
  eq('ظهر كرسالة جوه التطبيق',await p.textContent('#toast'),'جوه التطبيق');
  eq('عدد الإشعارات لسه 1',await p.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).length),1);
  await p.click('.acc-b [data-act=notifTest]').catch(async()=>{await p.evaluate(()=>{openDD='m_الإشعارات';render()});await p.click('.acc-b [data-act=notifTest]')});
  await p.waitForTimeout(500);
  eq('إشعار التجربة',await p.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).some(n=>n.tag==='test')),true);
  console.log('periodicSync:',await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return 'periodicSync' in r}),'| النص:',(await p.textContent('.acc-b .mut')).slice(0,80));
  await p.click('.acc-b [data-act=notifOff]');await p.waitForTimeout(500);
  eq('اتقفلت والقايمة فضيت',await p.evaluate(async()=>[UI.notif.on,(await (await (await caches.open('masrofi-meta')).match('./__notif_queue')).json()).q.length]),[false,0]);
  eq('مفيش أخطاء (SW)',logs.filter(l=>!/favicon|Failed to load resource|registration blocked by Playwright/.test(l)),[]);
  await ctx.close();
  }
  console.log(bad?`❌ ${bad} فشل`:'✅ كله تمام');process.exit(bad?1:0);
})();
