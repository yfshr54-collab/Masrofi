// v2.10: الحسابات (النوع، الائتمان، الرصيد الافتتاحي، الأرشفة) + الدخل الثابت + الجمعيات + تقويم الفلوس. السيرفر على 8080
const {launch,prep}=require('./common');
const fs=require('fs');
(async()=>{
  let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v210-'),noSW:true});p.on('console',m=>{if(m.text().startsWith('LEAK'))console.log(m.text())});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.evaluate(()=>{localStorage.setItem('masrofi_show_on_open','1')});await p.reload();await prep(p);
  const today=await p.evaluate(()=>todayStr()),dnow=+today.slice(8);
  const submit=async()=>{await p.click('#dform button.btn:not(.sec):not([type=button])');await p.waitForTimeout(250)};
  await p.evaluate(()=>{S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000},'Instapay':{open:20000},'Vodafone Cash':{open:0}};save();render()});

  // ---------- 1) الحسابات ----------
  eq('الأنواع المتخمنة',await p.evaluate(()=>['كاش','Instapay','Vodafone Cash','بنك مصر','فيزا مشتريات','حاجة'].map(accType)),['cash','bank','ewallet','bank','debit','other']);
  await p.evaluate(()=>A.wAdd());await p.waitForSelector('#atype');
  await p.fill('#dform [name=name]','كارت CIB');await p.selectOption('#atype','credit');
  eq('بلوك الائتمان بيظهر',await p.evaluate(()=>!$('#accc').hidden),true);
  await p.fill('#dform [name=bal]','1500');await p.fill('#dform [name=limit]','10000');
  await p.selectOption('#dform [name=stmt]','20');await p.selectOption('#dform [name=due]',String(Math.min(28,dnow+2)));
  await submit();
  eq('الكارت: الرصيد بالسالب = عليك',await p.evaluate(()=>walletBalance('كارت CIB')),-1500);
  eq('معلومات الكارت',await p.evaluate(()=>{const c=ccInfo('كارت CIB');return[c.owed,c.lim,c.avail]}),[1500,10000,8500]);
  eq('الإجمالي = الأرصدة ناقص الكارت',await p.evaluate(()=>accTotal()),25000-1500);
  await p.evaluate(()=>{S.expenses.push({id:'cc1',cat:'c2',amount:500,date:todayStr(),note:'',pay:'كارت CIB'});save();tab='home';render()});
  eq('المتاح بعد مصروف بالكارت',await p.evaluate(()=>ccInfo('كارت CIB').avail),8000);
  const heroTxt=await p.evaluate(()=>$('#hcash').innerText);
  eq('الرئيسية: أيقونة + متاح + ملخص الأنواع',[heroTxt.includes('💳 كارت CIB'),heroTxt.includes('متاح 8,000 من 10,000'),/🏦 20,000/.test(heroTxt)],[true,true,true]);
  eq('تنبيه السداد في الرئيسية',await p.evaluate(()=>[...document.querySelectorAll('#app .call')].some(e=>e.textContent.includes('سداد كارت CIB'))),true);
  await p.evaluate(()=>A.ccPay({id:'كارت CIB'}));await p.waitForSelector('#dform [name=from]');
  eq('السداد: المبلغ = المستحق ومن غير الكروت',await p.evaluate(()=>[$('#dform [name=amount]').value,[...$('#dform [name=from]').options].map(o=>o.value)]),['2000',['كاش','Instapay','Vodafone Cash']]);
  await p.selectOption('#dform [name=from]','Instapay');await submit();
  eq('بعد السداد: الكارت صفر والإجمالي ما اتغيرش',await p.evaluate(()=>[walletBalance('كارت CIB'),walletBalance('Instapay'),accTotal()]),[0,18000,23000]);
  // رصيد افتتاحي في تاريخ
  await p.evaluate(()=>{S.expenses.push({id:'old',cat:'c2',amount:300,date:'2026-01-05',note:'',pay:'كاش'},{id:'new',cat:'c2',amount:200,date:todayStr(),note:'',pay:'كاش'});save()});
  const k0=await p.evaluate(()=>walletBalance('كاش'));
  await p.evaluate(()=>A.accEdit({id:'كاش'}));await p.waitForSelector('#dform [name=obal]');
  await p.fill('#dform [name=obal]','1000');await p.fill('#dform [name=since]','2026-06-01');await submit();
  eq('الرصيد من التاريخ: 1000 − مصروف النهاردة بس',await p.evaluate(()=>walletBalance('كاش')),800);
  await p.evaluate(()=>A.accLog({id:'كاش'}));await p.waitForTimeout(200);
  eq('سجل الحساب: من غير الحركة القديمة + سطر التاريخ',await p.evaluate(()=>{const t=$('#dform').innerText;return[t.includes('2026-01-05'),t.includes('الرصيد محسوب من'),!!$('#dform [data-act=accEdit]')]}),[false,true,true]);
  await p.evaluate(()=>$('#dlg').close());
  await p.evaluate(()=>A.accEdit({id:'كاش'}));await p.waitForSelector('#dform [name=since]');
  await p.fill('#dform [name=since]','');await submit();
  eq('مسح التاريخ: الرصيد زي ما هو',await p.evaluate(()=>[walletBalance('كاش'),!!(S.accMeta['كاش']||{}).since]),[800,false]);
  // الأرشفة
  await p.evaluate(()=>A.accEdit({id:'Vodafone Cash'}));await p.waitForSelector('#dform [name=arch]');
  await p.check('#dform [name=arch]');await submit();
  eq('المؤرشف: مش في الاختيارات وموجود في الكل',await p.evaluate(()=>[accNames().includes('Vodafone Cash'),accAll().includes('Vodafone Cash'),accField().opts.some(o=>o[0]==='Vodafone Cash')]),[false,true,false]);
  await p.evaluate(()=>{tab='more';openDD='m_المحافظوالأرصدة';render()});
  eq('المزيد: قسم مؤرشفة',await p.evaluate(()=>document.querySelector('.acc.open').innerText.includes('🗄️ مؤرشفة')),true);

  // ---------- 4) الدخل الثابت ----------
  await p.evaluate(()=>{tab='home';M=CURM;render();A.addIncome()});await p.waitForSelector('#dform [name=rec]');
  await p.fill('#dform [name=amount]','15000');await p.selectOption('#dform [name=wallet]','Instapay');await p.selectOption('#dform [name=rec]','1');await p.fill('#dform [name=day]','1');await submit();
  eq('الدخل اتسجل الشهر ده + اتعمل متكرر',await p.evaluate(()=>[S.income.filter(x=>x.month===CURM).length,S.recInc.length,S.recInc[0].autoFrom===addM(CURM,1)]),[1,1,true]);
  eq('render تاني: مفيش تكرار',await p.evaluate(()=>{render();render();return S.income.length}),1);
  // نرجّع الزمن: المتكرر بدأ من شهرين
  await p.evaluate(()=>{const r=S.recInc[0];r.start=addM(CURM,-2);r.autoFrom=addM(CURM,-2);r.autoDone=[CURM];render()});
  await p.waitForFunction(()=>{const e=$('#toastu');return e&&e.classList.contains('show')&&e.textContent.includes('💰')},null,{timeout:20000});
  eq('اتسجل الشهرين اللي فاتوا بس',await p.evaluate(()=>S.income.filter(x=>x.auto).map(x=>x.month).sort()),await p.evaluate(()=>[addM(CURM,-2),addM(CURM,-1)]));
  await p.click('#toastu button');await p.waitForTimeout(300);
  eq('تراجع ومش بيرجع',await p.evaluate(()=>{render();return S.income.filter(x=>x.auto).length}),0);
  await p.evaluate(()=>{tab='fixed';render()});
  eq('قسم الدخل الثابت في الثابتة',await p.evaluate(()=>document.body.innerText.includes('💵 الدخل الثابت')&&!!document.querySelector('[data-act=recEdit]')),true);

  // ---------- 5) الجمعيات ----------
  await p.evaluate(()=>{tab='goal';render()});
  await p.click('[data-act=gamAdd]');await p.waitForSelector('#dform [name=turn]');
  await p.fill('#dform [name=name]','جمعية الشغل');await p.fill('#dform [name=amount]','1000');await p.fill('#dform [name=n]','5');await p.fill('#dform [name=turn]','3');
  await p.selectOption('#dform [name=start]',await p.evaluate(()=>addM(CURM,-1)));await p.fill('#dform [name=day]',String(Math.min(28,dnow+1)));await p.selectOption('#dform [name=pay]','كاش');await submit();
  eq('اتضافت + هتقبض 5000 بعد شهر',await p.evaluate(()=>{const i=gamInfo(S.gam[0]);return[i.total,i.turn===addM(CURM,1),i.late.length,i.next===addM(CURM,-1)]}),[5000,true,1,true]);
  eq('كارت الجمعية + المتأخر',await p.evaluate(()=>{const t=document.body.innerText;return[t.includes('🤝 جمعية الشغل'),t.includes('متأخر 1 قسط'),t.includes('هتقبض 5,000')]}),[true,true,true]);
  const cash0=await p.evaluate(()=>walletBalance('كاش')),c0=await p.evaluate(()=>{const c=calc(CURM);return[c.saveNow,c.saveDue]});
  await p.click('[data-act=gamPay]');await p.waitForSelector('#dform [name=m]');await submit();
  await p.click('[data-act=gamPay]');await p.waitForSelector('#dform [name=m]');await submit();
  eq('دفعت قسطين: الرصيد نزل 2000',await p.evaluate(()=>walletBalance('كاش')),cash0-2000);
  eq('حساب الشهر: القسط ادخار، والمتأخر على شهره هو',await p.evaluate(c0=>{const c=calc(CURM);return[c.saveNow-c0[0],c.spent]},c0),[1000,await p.evaluate(()=>calc(CURM).spent)]);
  eq('مفيش متأخر، والشهر ده اتدفع',await p.evaluate(()=>{const i=gamInfo(S.gam[0]);return[i.late.length,i.paid,document.body.innerText.includes('قسط الشهر ده اتدفع')]}),[0,2,true]);
  await p.evaluate(()=>{S.gam[0].turn=2;render()});
  eq('دورك: زرار قبضت',await p.evaluate(()=>!!document.querySelector('[data-act=gamGot]')),true);
  await p.click('#app [data-act=gamGot]');await p.waitForSelector('#dform [name=wallet]');await submit();
  eq('القبض دخل على الحساب ومش دخل شهري',await p.evaluate(()=>[walletBalance('كاش'),calc(CURM).income]),[cash0-2000+5000,15000]);
  await p.evaluate(()=>{tab='home';render()});
  eq('الرئيسية: مفيش تنبيه جمعية بعد الدفع والقبض',await p.evaluate(()=>!!$('#gcall')),false);

  // ---------- 12) التقويم ----------
  await p.evaluate(()=>{S.fixed.push({id:'fx',name:'نت',amount:400,cat:'c4',day:Math.min(28,+todayStr().slice(8)+3),start:CURM,end:''});
    S.expenses.push({id:'cc2',cat:'c2',amount:700,date:todayStr(),note:'',pay:'كارت CIB'});save();render()});
  const up=await p.evaluate(()=>upcomingItems(todayStr().slice(0,8)+'28').map(x=>[x.icon,x.label,x.amt,!!x.neutral]));
  eq('العناصر الجاية فيها الثابت والكارت والجمعية',[up.some(x=>x[1]==='نت'&&x[2]===-400),up.some(x=>x[0]==='💳'&&x[3]),up.some(x=>x[0]==='🤝')],[true,dnow+2<=28,false]);
  const pr=await p.evaluate(()=>{const P=projection(todayStr().slice(0,8)+'28',false);return[accTotal(),P.end,P.items.filter(x=>!x.neutral).reduce((a,x)=>a+x.amt,0)]});
  eq('الرصيد المتوقع = النهاردة + الحركات (الكارت تحويل)',pr[1],Math.round((pr[0]+pr[2])*100)/100);
  eq('كارت «الجاي في 7 أيام»',await p.evaluate(()=>{const u=$('#upc');return u?u.innerText.includes('نت'):null}),true);
  await p.click('#upc [data-act=calMoney]');await p.waitForSelector('.calg');
  eq('التقويم: 7 عناوين + أيام الشهر',await p.evaluate(()=>[document.querySelectorAll('.calh').length,document.querySelectorAll('.calc2').length]),[7,await p.evaluate(()=>new Date(+CURM.slice(0,4),+CURM.slice(5),0).getDate())]);
  const fxDay=await p.evaluate(()=>S.fixed.find(f=>f.id==='fx').day);
  if(fxDay>dnow){await p.click(`.calc2[data-id="${today.slice(0,8)}${String(fxDay).padStart(2,'0')}"]`);
    eq('تفاصيل اليوم',await p.evaluate(()=>$('#dform .card').innerText.includes('نت')),true);}
  await p.click('[data-act=calNav][data-id="1"]');
  eq('الشهر الجاي',await p.evaluate(()=>$('#dform b').textContent),await p.evaluate(()=>mName(addM(CURM,1))));
  await p.click('[data-act=calAvgTog]');await p.waitForTimeout(100);
  eq('تبديل متوسط الصرف',await p.evaluate(()=>UI.calAvg),false);
  await p.screenshot({path:'/tmp/masrofi-test/v210-cal.png'});
  await p.evaluate(()=>$('#dlg').close());
  // سالب
  eq('تنبيه السالب',await p.evaluate(()=>{S.fixed.push({id:'big',name:'كبير',amount:999999,cat:'c0',day:28,start:CURM,end:''});A.calMoney();const r=$('#dform').innerText.includes('فلوسك هتخلص');S.fixed.pop();$('#dlg').close();return r}).catch(e=>String(e).slice(0,200)),true);

  // ---------- الإشعارات + الدمج + الخصوصية ----------
  await p.evaluate(()=>{UI.notif={on:true};saveUI()});
  eq('الإشعارات فيها الجمعية والكارت',await p.evaluate(()=>{S.gam.push({id:'gx',name:'تجربة',amount:100,n:3,turn:3,start:CURM,day:Math.min(28,+todayStr().slice(8)+1),pay:'كاش',inst:[],got:null});const q=notifQueue().map(x=>x.id.split(':')[0]);S.gam.pop();return[q.includes('cc')||q.includes('cp'),q.includes('gm')]}),[true,true]);
  await p.evaluate(()=>{UI.notif={on:false};saveUI()});
  const merged=await p.evaluate(()=>{const I=JSON.parse(JSON.stringify(S));I.gam[0].id='g2';I.gam[0].name='جمعية تانية';I.recInc[0].id='r2';I.accMeta['بنك جديد']={type:'bank'};const m=mergeAll(I);return[m.R.gam.length,m.R.recInc.length,!!m.R.accMeta['بنك جديد'],m.cf.length]});
  eq('الدمج',merged.slice(0,3),[2,2,true]);
  await p.evaluate(()=>{HIDEAMT=true});
  const leak=[];for(const t of ['home','fixed','goal']){await p.evaluate(t=>{tab=t;render()},t);const tx=await p.evaluate(()=>{const c=document.body.cloneNode(true);c.querySelectorAll('#toast,#toastu').forEach(e=>e.remove());const hit=[...document.querySelectorAll('body *')].filter(e=>!e.children.length&&!e.closest('#toast,#toastu,#dlg')&&e.textContent.includes('5,000')).map(e=>e.outerHTML.slice(0,120));if(hit.length)console.log('LEAK',hit.join(' | '));return [...document.querySelectorAll('body *')].filter(e=>!e.children.length&&!e.closest('#toast,#toastu,#dlg')).map(e=>e.textContent).join('\n')});['5,000','15,000','1,000','10,000'].forEach(n=>{if(tx.includes(n))leak.push(t+':'+n)})}
  await p.evaluate(()=>{A.calMoney()});const ct=await p.evaluate(()=>$('#dform').innerText);['15,000','10,000'].forEach(n=>{if(ct.includes(n))leak.push('cal:'+n)});
  eq('الخصوصية',leak,[]);
  eq('مفيش أخطاء',logs.filter(l=>!/favicon|Failed to load resource|registration blocked by Playwright/.test(l)),[]);
  await ctx.close();
  console.log(bad?`❌ ${bad} فشل`:'✅ كله تمام');process.exit(bad?1:0);
})();
