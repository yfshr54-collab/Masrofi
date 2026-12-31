// v2.13: فهم المبالغ + اليدوي الأول + سحب كروت الإضافة + الملاحظات + تعديل الدخل والتحويل + الرسوم + المرتجع + التقسيم + بداية الشهر + ترحيل الميزانية
const {launch,prep}=require('./common');
const fs=require('fs');
(async()=>{
  let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v213-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.evaluate(()=>{localStorage.setItem('masrofi_show_on_open','1')});await p.reload();await prep(p);
  const submit=async()=>{await p.click('#dform button.btn:not(.sec):not([type=button])');await p.waitForTimeout(250)};
  await p.evaluate(()=>{UI.guide='off';S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000},'Instapay':{open:20000},'Vodafone Cash':{open:0}};save();render()});

  // ---------- 1) المبالغ ----------
  const say=t=>p.evaluate(t=>parseMulti(t).map(d=>d.amount),t);
  for(const [t,w] of [['تلات تلاف جنيه ايجار',[3000]],['اربع تلاف ايجار',[4000]],['خمستلاف ايجار',[5000]],['خمس تلاف وخمسميه ايجار',[5500]],['ست الاف',[6000]],['عشرتلاف ايجار',[10000]],
    ['3 تلاف ايجار',[3000]],['15 الف ايجار',[15000]],['الف وخمسمية ايجار',[1500]],['الف ونص ايجار',[1500]],['تلات تلاف ونص ايجار',[3500]],['خمسة ونص شاي',[5.5]],['خمسه وربع شاي',[5.25]],
    ['5 ونص شاي',[5.5]],['عشرين جنيه ونص شاي',[20.5]],['خمسه الا ربع شاي',[4.75]],['نص جنيه عيش',[.5]],['خمسين ونص كيلو لحمه',[50]],['مواصلات 12,50',[12.5]],['ايجار 3,000',[3000]],
    ['ايجار 1,250.50',[1250.5]],['١٢٫٥ شاي',[12.5]],['20 فطار و15 مواصلات و50 غدا',[20,15,50]],['20 فطار، 15 مواصلات',[20,15]],['خمسة وعشرين جنيه شاي',[25]],['ميتين وخمسين بنزين',[250]],['ميت الف عربيه',[100000]],
    ['مليون ونص شقه',[1500000]],['حداشر الف ايجار',[11000]]]) eq('«'+t+'»',await say(t),w);
  eq('الوصف سليم',await p.evaluate(()=>parseMulti('خمسة ونص شاي')[0].note),'شاي');
  eq('«ست» و«ميت» مش أرقام لوحدهم',await say('هدية ست الكل 200'),[200]);
  eq('خانة المبلغ',await p.evaluate(()=>['12,50','12,5','1,250','1,250,000','1.250,50','١٢،٥٠','25+30*2','1,000+12,5'].map(calcVal)),[12.5,12.5,1250,1250000,1250.5,12.5,85,1012.5]);

  // ---------- 2) اليدوي الأول + ترتيب كروت الإضافة ----------
  await p.evaluate(()=>{S.quick=[{cat:S.cats[1].id,amount:20,note:'مترو'}];tab='day';render()});
  await p.click('.fab');await p.waitForTimeout(200);
  eq('شاشة الإضافة بتفتح على اليدوي',await p.evaluate(()=>[AD.tab,!!$('#eAmt'),$('.adtabs button').dataset.id]),['manual',true,'manual']);
  const order=()=>p.evaluate(()=>[...document.querySelectorAll('#addscr .adin>.card[id]')].map(e=>e.id));
  eq('الترتيب الأصلي',await order(),['adwhen','adbody','adquick']);
  const drag=async(sel,toY,hold)=>{const b=await p.locator(sel).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+8);await p.mouse.down();await p.waitForTimeout(600);for(let i=1;i<=10;i++){await p.mouse.move(b.x+b.width/2,b.y+8+(toY-b.y-8)*i/10);await p.waitForTimeout(30)}await p.waitForTimeout(hold||150);await p.mouse.up();await p.waitForTimeout(450)};
  await p.evaluate(()=>{$('#addscr').scrollTop=9999});await p.waitForTimeout(100);
  await drag('#adquick b >> nth=0',50,1200);await p.waitForTimeout(200);
  eq('سحب «إضافة سريعة» لفوق',(await order())[0],'adquick');
  await p.evaluate(()=>closeAdd());await p.click('.fab');
  eq('الترتيب اتحفظ',(await order())[0],'adquick');
  await p.click('#addscr [data-act=adTab][data-id=text]');eq('والترتيب ثابت في باقي التابات',(await order())[0],'adquick');
  await p.click('#addscr [data-act=adClose]');
  await p.evaluate(()=>{S.expenses=['أ','ب','ج'].map((n,i)=>({id:'o'+i,amount:10+i,cat:S.cats[0].id,date:todayStr(),note:n,pay:'كاش'}));save();tab='day';render()});
  const rows=()=>p.evaluate(()=>[...document.querySelectorAll('[data-fold=log] .item [data-act=editExpense]')].map(b=>b.dataset.id));
  eq('اللي اتسجل: الأحدث فوق',await rows(),['o2','o1','o0']);
  await p.evaluate(()=>document.querySelector('[data-fold=log]').scrollIntoView({block:'center'}));
  const top=await p.locator('[data-fold=log] .item').first().boundingBox();
  await drag('[data-fold=log] .item >> nth=2',top.y+2);
  eq('سحب مصروف لفوق',await rows(),['o0','o2','o1']);
  await p.evaluate(()=>render());eq('وبيفضل بعد الرسم',await rows(),['o0','o2','o1']);

  // ---------- 3) الملاحظات ----------
  await p.click('#nav [data-id=notes]');await p.fill('#nText','في البيت 2000 وأنا معايا 500');await p.click('[data-act=noteSave]');await p.waitForTimeout(150);
  await p.fill('#nText','سطر أول\nسطر <b>تاني</b>');await p.fill('#nDate','2026-01-05');await p.evaluate(()=>render());
  eq('المسودة ما بتضيعش مع الرسم',await p.evaluate(()=>[$('#nText').value,$('#nDate').value]),['سطر أول\nسطر <b>تاني</b>','2026-01-05']);
  await p.click('[data-act=noteSave]');await p.waitForTimeout(150);
  eq('متقسمة بالتاريخ والأحدث فوق',await p.evaluate(()=>[S.notes.length,[...document.querySelectorAll('#nlist h3')].map(h=>/النهاردة/.test(h.textContent)?'today':h.textContent.includes('5 يناير 2026'))]),[2,['today',true]]);
  eq('النص بيتعرض كنص',await p.evaluate(()=>[document.querySelectorAll('.ntx b').length,document.querySelectorAll('.ntx br').length]),[0,1]);
  eq('إخفاء المبالغ بيخفي الأرقام',await p.evaluate(()=>{HIDEAMT=true;render();const t=$('#nlist').innerText;HIDEAMT=false;render();return[t.includes('2000'),t.includes('•••')]}),[false,true]);
  await p.locator('[data-act=noteEdit]').first().click();await p.fill('#nText','في البيت 3000');await p.click('[data-act=noteSave]');
  eq('تعديل',await p.evaluate(()=>S.notes.map(n=>n.text)[0]),'في البيت 3000');
  await p.evaluate(()=>{const n=performance.now.bind(performance);performance.now=()=>n()+5000});
  await p.locator('[data-act=noteDel]').first().click();await p.waitForTimeout(300);eq('حذف',await p.evaluate(()=>S.notes.length),1);
  await p.waitForFunction(()=>/الملاحظة/.test(($('#toastu')||{}).textContent||''),null,{timeout:15000});await p.click('#toastu button');await p.waitForTimeout(200);eq('تراجع',await p.evaluate(()=>S.notes.length),2);
  eq('في «اليومي»',await p.evaluate(()=>{tab='day';D=null;render();return !!$('#dnotes')&&$('#dnotes').innerText.includes('3000')}),true);
  eq('الدمج: من غير تكرار',await p.evaluate(()=>{const I=JSON.parse(JSON.stringify(S));I.notes.push({id:'zz',date:'2026-02-02',text:'جديدة',ts:1});const m=mergeAll(I);return[m.R.notes.length,m.cf.length]}),[3,0]);

  // ---------- 4) تعديل الدخل والتحويل والرسوم ----------
  await p.evaluate(()=>{S.expenses=[];S.transfers=[];S.income=[{id:'i1',month:CURM,date:todayStr(),label:'المرتب',amount:1000,wallet:'Instapay'}];save();tab='home';render();A.accLog({id:'Instapay'})});
  await p.click('#dform [data-act=incEdit]');await p.fill('#dform [name=amount]','1500');await p.fill('#dform [name=date]','2026-03-10');await p.selectOption('#dform [name=wallet]','كاش');await submit();
  eq('الدخل: المبلغ والتاريخ والحساب',await p.evaluate(()=>[S.income[0].amount,S.income[0].month,walletBalance('كاش'),walletBalance('Instapay')]),[1500,'2026-03',6500,20000]);
  await p.evaluate(()=>A.wTransfer());await p.fill('#dform [name=amount]','1000');await p.fill('#dform [name=fee]','7.5');await submit();
  eq('تحويل برسوم',await p.evaluate(()=>[walletBalance('كاش'),walletBalance('Instapay'),S.expenses.length,S.expenses[0].amount,calc(CURM).spent]),[7500,18992.5,1,7.5,7.5]);
  await p.evaluate(()=>A.trEdit({id:S.transfers[0].id}));eq('التعديل متعبّي',await p.evaluate(()=>[$('#dform [name=amount]').value,$('#dform [name=fee]').value]),['1000','7.5']);
  await p.fill('#dform [name=amount]','2000');await p.fill('#dform [name=fee]','10');await submit();
  eq('بعد التعديل',await p.evaluate(()=>[walletBalance('كاش'),walletBalance('Instapay'),S.expenses.length]),[8500,17990,1]);
  await p.evaluate(()=>A.trEdit({id:S.transfers[0].id}));await p.click('#dform [data-act=wTrDel]');await p.click('#cyes');await p.waitForTimeout(200);
  eq('الحذف بيشيل الرسوم',await p.evaluate(()=>[walletBalance('كاش'),walletBalance('Instapay'),S.expenses.length,S.transfers.length]),[6500,20000,0,0]);

  // ---------- 5) المرتجع ----------
  await p.evaluate(()=>{S.expenses=[{id:'x1',amount:500,cat:S.cats[3].id,date:todayStr(),note:'جزمة',pay:'كاش'}];save();tab='day';render()});
  await p.click('[data-act=rowMenu]');await p.click('#dform [data-act=refund]');await p.fill('#dform [name=amount]','200');await p.selectOption('#dform [name=pay]','Instapay');await submit();
  eq('المرتجع: الصافي والأرصدة',await p.evaluate(()=>[S.expenses[0].amount,calc(CURM).spent,walletBalance('كاش'),walletBalance('Instapay')]),[300,300,6000,20200]);
  await p.click('[data-act=editExpense]');eq('التعديل بيعرض المبلغ الأصلي',await p.inputValue('#eAmt'),'500');
  await p.fill('#eAmt','600');await p.click('#addscr [data-act=saveExpense]');await p.waitForTimeout(200);
  eq('تعديل الأصل',await p.evaluate(()=>[S.expenses[0].amount,walletBalance('كاش')]),[400,5900]);
  await p.evaluate(()=>A.refund({id:'x1'}));await p.fill('#dform [name=amount]','999');await submit();
  eq('أكبر من المصروف: مرفوض',await p.evaluate(()=>S.expenses[0].ref.length),1);
  await p.evaluate(()=>{if($('#dlg').open)$('#dlg').close();A.refund({id:'x1'})});await p.click('#dform [data-act=refundDel]');await p.waitForTimeout(200);
  eq('إلغاء المرتجع',await p.evaluate(()=>[S.expenses[0].amount,!!S.expenses[0].ref,walletBalance('Instapay')]),[600,false,20000]);
  await p.evaluate(()=>$('#dlg').close());

  // ---------- 6) التقسيم ----------
  await p.click('[data-act=rowMenu]');await p.click('#dform [data-act=splitEx]');
  await p.selectOption('#dform [data-sp=cat]',await p.evaluate(()=>S.cats[5].id));await p.fill('#dform [data-sp=amount]','150');await p.click('#dform [data-sp=add]');await p.locator('#dform [data-sp=amount]').nth(1).fill('50');
  eq('الباقي',await p.textContent('#spRest'),'400');await submit();
  eq('اتقسم: المجموع والرصيد ثابتين',await p.evaluate(()=>[S.expenses.map(e=>e.amount),new Set(S.expenses.map(e=>e.grp)).size,calc(CURM).spent,walletBalance('كاش')]),[[400,150,50],1,600,5900]);
  await p.click('.fab');await p.fill('#eAmt','300');await p.fill('#eNote','كارفور');await p.click('[data-act=splitAdd]');await p.fill('#dform [data-sp=amount]','400');await submit();
  eq('أجزاء أكبر من الإجمالي: مرفوض',await p.evaluate(()=>[S.expenses.length,$('#dlg').open]),[3,true]);
  await p.fill('#dform [data-sp=amount]','100');await submit();
  eq('تقسيم من شاشة الإضافة',await p.evaluate(()=>[S.expenses.slice(3).map(e=>[e.amount,e.note]),!!AD]),[[[200,'كارفور'],[100,'كارفور']],false]);

  // ---------- 7) بداية الشهر ----------
  eq('بداية 25: الفترات',await p.evaluate(()=>{const f=D=>[mOf('2026-12-24',D),mOf('2026-12-25',D),mFirst('2027-01',D),mLast('2027-01',D),mDay('2027-01',27,D),mDay('2027-01',3,D)];return f(25)}),['2026-12','2027-01','2026-12-25','2027-01-24','2026-12-27','2027-01-03']);
  eq('بداية 5: الفترات',await p.evaluate(()=>[mOf('2027-01-04',5),mOf('2027-01-05',5),mFirst('2027-01',5),mLast('2027-01',5),mDay('2027-01',3,5)]),['2026-12','2027-01','2027-01-05','2027-02-04','2027-02-03']);
  eq('كل يوم في فترة واحدة صح (سنتين × 28 بداية)',await p.evaluate(()=>{let e=0;for(let D=1;D<=28;D++)for(let d='2027-01-01';d<'2029-01-01';d=addD(d,1)){const m=mOf(d,D);if(d<mFirst(m,D)||d>mLast(m,D)||(+d.slice(8)<=28&&mDay(m,+d.slice(8),D)!==d))e++}return e}),0);
  const mv=await p.evaluate(()=>{
    const t=todayStr(),k=S.cats[0];S.expenses=[{id:'a',amount:100,cat:k.id,date:t,note:'',pay:'كاش'},{id:'b',amount:40,cat:k.id,date:addD(t,-40),note:'',pay:'كاش'}];
    S.recInc=[];S.fixed=[{id:'f',name:'نت',amount:50,cat:k.id,day:3,start:'2026-01',end:'2027-06',auto:0,autoDone:['2026-05']}];S.income=[{id:'s',date:t,month:CURM,label:'م',amount:900,wallet:'كاش'}];save();
    const bal=walletBalance('كاش'),due=mDay('2027-06',3);const out=[];
    for(const D of [25,5,28,1]){setMonthStart(D);render();out.push([calc(CURM).income,calc(CURM).spent>=100,mDay(S.fixed[0].end,3)===due,walletBalance('كاش')===bal,M===CURM])}
    return[out,S.fixed[0].start,S.fixed[0].end,S.fixed[0].autoDone[0]]});
  eq('تغيير البداية رايح جاي: الفلوس والمواعيد ثابتة',mv,[Array(4).fill([900,true,true,true,true]),'2026-01','2027-06','2026-05']);
  for(const D of [25,5]){await p.evaluate(D=>{setMonthStart(D);save()},D);for(const t of ['home','day','week','month','cmp','fixed','debt','goal','notes','more'])await p.evaluate(t=>{tab=t;for(const c of ['day','week','month']){cmpMode=c;render()}buildReport();masrofiSheets('m');masrofiSheets('y');A.calMoney();$('#dlg').close()},t)}
  eq('العنوان فيه الفترة',await p.evaluate(()=>!!$('#mlabel .mrng')),true);
  await p.evaluate(()=>{tab='more';openDD='m_بدايةالشهر';render()});await p.click('[data-act=monthStart]');await p.selectOption('#dform [name=d]','1');await submit();
  eq('الرجوع ليوم 1 من الإعدادات',await p.evaluate(()=>[S.mStart,!!$('#mlabel .mrng')]),[1,false]);

  // ---------- 8) ترحيل الميزانية ----------
  const roll=await p.evaluate(()=>{const k=S.cats[0],m=addM(CURM,-2);S.cats.forEach(c=>{c.limit=0;delete c.roll});k.limit=1000;k.roll={from:m,base:0};
    S.expenses=[{id:'1',amount:700,cat:k.id,date:mFirst(m),note:''},{id:'2',amount:1500,cat:k.id,date:mFirst(addM(m,1)),note:''}];
    const a=[carryOf(k,m),carryOf(k,addM(m,1)),carryOf(k,CURM)];S.expenses[1].amount=600;a.push(carryOf(k,CURM),limOf(k,CURM),budgetRows(CURM)[0].lim);
    setCatLimit(k,500);a.push(limOf(k,CURM),limOf(k,addM(CURM,1)));setCatLimit(k,500,false);a.push(limOf(k,CURM),!!k.roll);return a});
  eq('الفاضل بيترحّل، والزيادة مش بتتخصم، وتغيير الرقم ما بيلخبطش',roll,[0,300,0,700,1700,1700,1200,1700,500,false]);
  await p.evaluate(()=>{$('#dlg').open&&$('#dlg').close();A.budgetsEdit()});await p.locator('#dform input[type=checkbox]').first().check();await submit();
  eq('التفعيل من الشاشة',await p.evaluate(()=>S.cats[0].roll&&S.cats[0].roll.from===CURM),true);

  console.log('failures',bad,'console',JSON.stringify(logs));await ctx.close();process.exit(bad||logs.some(l=>/pageerror/.test(l))?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
