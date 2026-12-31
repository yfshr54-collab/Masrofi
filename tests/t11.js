// أرصدة الحسابات: أمثلة المستخدم + ترقية البيانات القديمة + الدمج. السيرفر لازم يكون على 8080
const {launch,prep}=require('./common');
(async()=>{
  const out=process.argv[2]||'/tmp';let fail=0;
  const eq=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)fail++;console.log((ok?'✓':'✗ FAIL')+' '+name+': '+JSON.stringify(got)+(ok?'':' (المتوقع '+JSON.stringify(want)+')'))};
  const {ctx,p,logs}=await launch({dir:out+'/p-acc-'+Date.now(),noSW:true});
  const url='http://127.0.0.1:8080/Masrofi/';
  await p.goto(url);await prep(p);
  const bal=()=>p.evaluate(()=>['كاش','Instapay','Vodafone Cash'].map(walletBalance).concat(accTotal()));
  const click=s=>p.click(s);
  const submit=async v=>{for(const[k,val]of Object.entries(v)){const el=p.locator('#dform [name="'+k+'"]');if((await el.evaluate(e=>e.tagName))==='SELECT')await el.selectOption(val);else await el.fill(String(val))}await p.click('#dform button:not([type="button"])');await p.waitForTimeout(250)};
  eq('بداية فاضية',await bal(),[0,0,0,0]);

  // 1) الدخل بيروح Instapay تلقائياً
  await click('#hcash [data-act="addIncome"]');
  eq('الحساب الافتراضي للدخل',await p.inputValue('#dform [name="wallet"]'),'Instapay');
  await submit({amount:40000});
  eq('بعد المرتب',await bal(),[0,40000,0,40000]);
  // 2) تحويل
  await click('#hcash [data-act="wTransfer"]');await submit({from:'Instapay',to:'كاش',amount:20000});
  eq('بعد التحويل',await bal(),[20000,20000,0,40000]);
  eq('التحويل مش مصروف ولا دخل',await p.evaluate(()=>{const c=calc(CURM);return[c.income,c.spent]}),[40000,0]);
  // 3) مصروف من كاش ومن Instapay (يدوي)
  const manual=async(acc,amt)=>{await p.evaluate(()=>openAdd({tab:'manual'}));await click('#addscr [data-act="adAcc"][data-id="'+acc+'"]');await p.fill('#eAmt',String(amt));await click('#addscr [data-act="saveExpense"]');await p.waitForTimeout(250)};
  await manual('كاش',20);await manual('Instapay',1000);
  eq('بعد المصروفين',await bal(),[19980,19000,0,38980]);
  // 4) محفظة: تحويل 500 ليها
  await click('#hcash [data-act="wTransfer"]');await submit({from:'كاش',to:'Vodafone Cash',amount:500});
  eq('بعد تحويل للمحفظة',await bal(),[19480,19000,500,38980]);
  // 5) اسم الحساب من النص
  const parse=t=>p.evaluate(t=>parseMulti(t).map(d=>[d.amount,d.pay,d.note]),t);
  eq('نص: فودافون كاش',(await parse('اكل 50 فودافون كاش'))[0].slice(0,2),[50,'Vodafone Cash']);
  eq('نص: من المحفظة',(await parse('مواصلات 30 من المحفظة'))[0].slice(0,2),[30,'Vodafone Cash']);
  eq('نص: انستا باي',(await parse('جمعية 1000 انستا باي'))[0].slice(0,2),[1000,'Instapay']);
  eq('نص: بالكاش',(await parse('اكل 20 بالكاش'))[0].slice(0,2),[20,'كاش']);
  eq('نص: باقة فودافون مش محفظة',(await parse('باقة فودافون 100'))[0].slice(0,2),[100,'']);
  // 6) كتابة بحساب مذكور، ومن غير حساب = المختار
  await p.evaluate(()=>openAdd({tab:'text'}));await click('#addscr [data-act="adAcc"][data-id="Instapay"]');
  await p.fill('#tTxt','اكل 50 فودافون كاش');await click('#addscr [data-act="adTextGo"]');await p.waitForTimeout(300);
  if(await p.$('#addscr [data-act="adRvSave"]')){await click('#addscr [data-act="adRvSave"]');await p.waitForTimeout(250)}
  eq('بعد مصروف من المحفظة',await bal(),[19480,19000,450,38930]);
  // 7) ثابت + دين + تحويش
  await p.evaluate(()=>{S.fixed.push({id:'f1',name:'إيجار',amount:100,cat:S.cats[0].id,day:1,start:CURM,end:''});S.debts.push({id:'d1',title:'دين',end:addM(CURM,3),items:[{id:'i1',creditor:'أ',amount:900}],pays:[]});S.goals.push({id:'g1',name:'طوارئ',icon:'🛡️',target:5000,end:addM(CURM,5),contribs:[]});save();A.payFixed({id:'f1'})});
  await submit({pay:'Instapay'});
  await p.evaluate(()=>A.payItem({d:'d1',id:'i1'}));await submit({amount:300,pay:'كاش'});
  await p.evaluate(()=>A.contrib({id:'g1'}));await submit({amount:200,pay:'Instapay'});
  eq('بعد الثابت والدين والتحويش',await bal(),[19180,18700,450,38330]);
  // 8) حذف مصروف بيرجع الفلوس، وتغيير حساب الدخل
  await p.evaluate(()=>{S.expenses=S.expenses.filter(e=>e.amount!==20);save();render()});
  eq('بعد حذف مصروف الكاش',await bal(),[19200,18700,450,38350]);
  await p.evaluate(()=>A.accLog({id:'Instapay'}));await p.selectOption('#dform [data-incacc]','كاش');await p.waitForTimeout(250);
  eq('بعد نقل المرتب لكاش',await bal(),[59200,-21300,450,38350]);
  await p.selectOption('#dform [data-incacc]',{value:'Instapay'}).catch(async()=>{await p.evaluate(()=>A.accLog({id:'كاش'}));await p.selectOption('#dform [data-incacc]','Instapay')});
  await p.waitForTimeout(250);await p.evaluate(()=>$('#dlg').close());
  eq('رجع المرتب',await bal(),[19200,18700,450,38350]);
  // 9) يفضل زي ما هو بعد إعادة الفتح
  await p.waitForTimeout(400);await p.reload();await prep(p);
  eq('بعد إعادة الفتح',await bal(),[19200,18700,450,38350]);
  eq('الإجمالي في الرئيسية',(await p.textContent('#htotal')).trim().split(' ')[0],await p.evaluate(()=>fmt(38350)));
  await p.screenshot({path:out+'/acc-home.png',fullPage:true});
  await p.evaluate(()=>openAdd({tab:'manual'}));await p.screenshot({path:out+'/acc-add.png'});await p.evaluate(()=>closeAdd());

  // 10) بيانات قديمة: ولا سجل بيضيع، والأرصدة المتحددة زي ما هي
  await p.evaluate(()=>{const c=defState().cats[0].id,m=CURM;localStorage.setItem(KEY,JSON.stringify(Object.assign(defState(),{
    income:[{id:'n1',month:m,label:'المرتب',amount:9000},{id:'n2',month:m,label:'حافز',amount:500,wallet:'حساب بنكي'}],
    expenses:[{id:'e1',amount:100,cat:c,date:m+'-01',note:'a',pay:'حساب بنكي'},{id:'e2',amount:70,cat:c,date:m+'-01',note:'b',pay:'محفظة إلكترونية'},{id:'e3',amount:40,cat:c,date:m+'-01',note:'c'},{id:'e4',amount:60,cat:c,date:m+'-01',note:'d',pay:'كاش'}],
    wallets:{'حساب بنكي':{open:1000}},transfers:[]})));UI.lastPay='حساب بنكي';saveUI()});
  await p.waitForTimeout(400);await p.reload();await prep(p);
  // Instapay: 1000 + 500 - 100 = 1400 (كان متتبّع) ، والباقي يبدأ من صفر
  eq('أرصدة بعد الترقية',await bal(),[0,1400,0,1400]);
  eq('عدد السجلات',await p.evaluate(()=>[S.income.length,S.expenses.length]),[2,4]);
  eq('الأسماء اتوحدت',await p.evaluate(()=>[...new Set(S.expenses.map(e=>e.pay||'-'))].sort()),['-','Instapay','Vodafone Cash','كاش'].sort());
  eq('طلب ظبط الأرصدة ظاهر',await p.isVisible('#hcash [data-act="accSetup"], #guide [data-act="accSetup"]'),true);
  await click('#hcash [data-act="accSetup"], #guide [data-act="accSetup"]');
  await p.evaluate(()=>{const f=$('#dform').elements,n=accNames();f['b'+n.indexOf('كاش')].value='19980';f['b'+n.indexOf('Instapay')].value='19000';f['b'+n.indexOf('Vodafone Cash')].value='500'});
  await submit({});
  eq('مثال الإجمالي',await bal(),[19980,19000,500,39480]);
  eq('طلب الظبط اختفى',await p.$('#hcash [data-act="accSetup"]'),null);

  // 11) دمج نسخة على موبايل جديد بيرجّع الأرصدة والتحويلات
  await click('#hcash [data-act="wTransfer"]');await submit({from:'Instapay',to:'كاش',amount:1000});
  const r=await p.evaluate(()=>{const backup=clone(S),keep=S;S=defState();render();const m=mergeAll(backup);S=m.R;const b=['كاش','Instapay','Vodafone Cash'].map(walletBalance).concat(accTotal());const again=mergeAll(backup);const dup=again.R.transfers.length;S=keep;render();return[b,dup]});
  eq('بعد الدمج',r,[[20980,18000,500,39480],1]);
  console.log('console:',logs.filter(l=>!/Service Worker registration blocked/.test(l)));console.log('failures:',fail);
  await ctx.close();process.exit(fail?1:0);
})();
