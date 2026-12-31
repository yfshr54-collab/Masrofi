// v2.14: تأكيد حذف الدخل + من غير قروش + فتح التطبيق في نافذتين
const {launch,prep}=require('./common');const fs=require('fs');
(async()=>{let bad=0;const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-win-'),noSW:true});const URL='http://127.0.0.1:8080/Masrofi/';
await p.goto(URL);await prep(p);await p.evaluate(()=>localStorage.setItem('masrofi_show_on_open','1'));await p.reload();await prep(p);
await p.evaluate(()=>{UI.guide='off';UI.homeShow={income:1,summary:1};saveUI();S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000}};const d=todayStr();
  S.income=[{id:'i1',month:CURM,date:d,label:'المرتب',amount:1000.5,wallet:'كاش'}];S.expenses=[{id:'e1',amount:12.5,cat:S.cats[0].id,date:d,note:'شاي',pay:'كاش'}];tab='home';save();render()});

// 1) حذف الدخل
await p.click('#app [data-act=delIncome]');await p.click('#cno');eq('«إلغاء» ما بيحذفش',await p.evaluate(()=>S.income.length),1);
await p.click('#app [data-act=delIncome]');await p.click('#cyes');eq('بعد التأكيد بيتحذف',await p.evaluate(()=>S.income.length),0);

// 2) القروش
eq('fmt',await p.evaluate(()=>[12.5,1250.75,3000,.1+.2,-.001,99.999,'x'].map(fmt)),['13','1,251','3,000','0','0','100','0']);
eq('والمتخزن بالقروش زي ما هو',await p.evaluate(()=>[S.expenses[0].amount,calc(M).spent]),[12.5,12.5]);
eq('القسط من غير قروش، وآخر شهر بالظبط',await p.evaluate(()=>[planFor(1000,0,0,addM(M,2),M).inst,planFor(100.5,0,0,M,M).inst,planFor(1000,0,0,addM(M,2),M).due]),[333,100.5,333]);
await p.evaluate(()=>{tab='day';render()});eq('المصروف في «اليومي»',await p.evaluate(()=>document.querySelector('[data-fold=log] .item b').textContent),'13');
for(const t of ['home','day','week','month','cmp','fixed','debt','goal','more'])eq('مفيش قروش: '+t,await p.evaluate(t=>{tab=t;render();return(document.getElementById('app').innerText.match(/\d\.\d+(?= *(ج|$))/g)||[]).length},t),0);

// 3) الدمج نفسه
eq('إضافة وتعديل وحذف من الناحيتين',await p.evaluate(()=>{const b=[{id:1,a:1,n:'x'},{id:2,a:1},{id:3,a:1}];return merge3(b,[{id:9,a:0},{id:1,a:5,n:'x'},{id:3,a:1}],[{id:1,a:1,n:'y'},{id:2,a:1},{id:4,a:1}])}),[{id:9,a:0},{id:1,a:5,n:'y'},{id:4,a:1}]);
eq('اتحذف هنا واتعدّل هناك: بيفضل',await p.evaluate(()=>merge3([{id:1,a:1}],[],[{id:1,a:2}])),[{id:1,a:2}]);
eq('ترتيب واحدة وإضافة التانية',await p.evaluate(()=>merge3([1,2,3],[3,1,2],[1,2,3,4])),[3,4,1,2]);
eq('التلقائي ما بيتكررش',await p.evaluate(()=>merge3([],[{id:'a',auto:1,fid:'f',date:'d'}],[{id:'b',auto:1,fid:'f',date:'d'}]).length),1);

// 4) نافذتين
await p.evaluate(()=>{$('#dlg').open&&$('#dlg').close();tab='day';render()});
const q=await ctx.newPage();const errs=[];q.on('pageerror',e=>errs.push(e.message));await q.goto(URL);await prep(q);
const add=(pg,id,amt)=>pg.evaluate(async([id,amt])=>{S.expenses.push({id,amount:amt,cat:S.cats[0].id,date:todayStr(),note:id,pay:'كاش'});await save();render()},[id,amt]);
const ids=pg=>pg.evaluate(()=>S.expenses.map(e=>e.id).sort());const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('masrofi_v1')).expenses.map(e=>e.id).sort());
await add(p,'p1',10);await q.waitForTimeout(500);eq('التانية اتحدّثت لوحدها',await ids(q),['e1','p1']);
// فورم مفتوح في التانية والأولى بتحفظ
await q.evaluate(()=>{tab='day';D=null;render();A.editExpense({id:'e1'})});await q.fill('#eNote','شاي بلبن');
await add(p,'p2',20);await p.evaluate(async()=>{S.expenses.find(e=>e.id==='e1').amount=15;await save()});
await q.fill('#eAmt','12.5');await q.click('[data-act=saveExpense]');await q.waitForTimeout(600);
eq('الاتنين محفوظين',[await stored(),await ids(q),await ids(p)],Array(3).fill(['e1','p1','p2']));
eq('تعديل الوصف هنا والمبلغ هناك',await p.evaluate(()=>{const e=S.expenses.find(x=>x.id==='e1');return[e.note,e.amount]}),['شاي بلبن',15]);
for(const [w,i] of [[p,1],[q,2],[p,3],[q,4]]){await add(w,'x'+i,i);await p.waitForTimeout(150)}await p.waitForTimeout(700);
eq('حفظ ورا بعض بسرعة من الاتنين',[await stored(),await ids(p),await ids(q)],Array(3).fill(['e1','p1','p2','x1','x2','x3','x4']));
await p.evaluate(async()=>{S.expenses=S.expenses.filter(e=>!/^x/.test(e.id));await save()});await q.waitForTimeout(500);await add(q,'q9',9);await p.waitForTimeout(500);
eq('المحذوف ما بيرجعش',[await stored(),await ids(p)],Array(2).fill(['e1','p1','p2','q9']));
await q.evaluate(()=>{window.__s=syncIn;syncIn=()=>{}});await add(p,'n1',1);await p.waitForTimeout(150);const h=await ids(q);await add(q,'n2',2);await p.waitForTimeout(400);
eq('نافذة ما وصلهاش الخبر وحفظت: ما مسحتش',[h.includes('n1'),(await stored()).filter(x=>/^n/.test(x))],[false,['n1','n2']]);
await p.evaluate(async()=>{S.expenses=S.expenses.filter(e=>!/^n/.test(e.id));await save()});await q.evaluate(()=>{syncIn=__s;syncIn()});await q.waitForTimeout(400);
// كلمة سر من نافذة
await p.evaluate(async()=>{SALT=crypto.getRandomValues(new Uint8Array(16));CK=await deriveKey('secret1',SALT);await save()});await q.waitForTimeout(700);
eq('التانية اتقفلت وما كتبتش من غير تشفير',[await q.evaluate(()=>LOCKED),await p.evaluate(()=>!!JSON.parse(localStorage.getItem('masrofi_v1')).enc)],[true,true]);
await q.fill('#lpw','secret1');await q.click('#lgo');await q.waitForFunction(()=>!LOCKED);
await add(p,'c1',1);await p.waitForTimeout(150);await add(q,'c2',2);await p.waitForTimeout(900);
eq('والدمج شغال مع التشفير',[await ids(p),await ids(q)],Array(2).fill(['c1','c2','e1','p1','p2','q9']));
await p.evaluate(async()=>{CK=null;SALT=null;await save()});await q.waitForTimeout(700);await add(q,'z',1);await p.waitForTimeout(500);
eq('إلغاء كلمة السر بيوصل للتانية',[await q.evaluate(()=>!!CK),(await stored()).length,(await ids(p)).length],[false,7,7]);
await p.reload();await prep(p);eq('بعد الفتح من جديد',(await ids(p)).length,7);

eq('مفيش أخطاء',logs.filter(l=>/pageerror/.test(l)).concat(errs),[]);
await ctx.close();process.exit(bad?1:0)})().catch(e=>{console.error('CRASH',e);process.exit(1)});
