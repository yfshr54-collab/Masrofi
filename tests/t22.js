// v2.14: بداية الشهر من القبض الفعلي + الجمعية على شهرها + ترتيب كل القوايم + صور الفواتير
const {launch,prep}=require('./common');const fs=require('fs');
(async()=>{let bad=0;const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
const dir=fs.mkdtempSync('/tmp/mz-v214-');
const {ctx,p,logs}=await launch({dir,noSW:true});
await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);await p.evaluate(()=>localStorage.setItem('masrofi_show_on_open','1'));await p.reload();await prep(p);
const submit=async()=>{await p.click('#dform button.btn:not(.sec):not([type=button])');await p.waitForTimeout(200)};
// ساعة الصفحة: at('2027-01-27') بتنقل النهاردة
await p.evaluate(()=>{const D=Date;window.at=d=>{const off=new D(d+'T12:00:00').getTime()-D.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}};msReset();render()}});
eq('الساعة بتتنقل',await p.evaluate(()=>{at('2026-12-24');return[todayStr(),CURM]}),['2026-12-24','2026-12']);
await p.evaluate(()=>{UI.guide='off';S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000}};S.income=[];S.expenses=[];save();tab='home';render()});

// ---------- 1) القبض يوم 24 وبعدين يوم 27 ----------
await p.evaluate(()=>A.addIncome());eq('أول مرة مش مختار لوحده',await p.inputValue('#dform [name=sm]'),'');
await p.fill('#dform [name=amount]','9000');await p.selectOption('#dform [name=sm]','1');await submit();
eq('الشهر بدأ يوم 24',await p.evaluate(()=>[S.mStart,CURM,M,mFirst('2027-01'),S.income[0].month]),[24,'2027-01','2027-01','2026-12-24','2027-01']);
eq('من غير قبض: الشهر مفتوح لحد ما يتسجل',await p.evaluate(()=>{at('2027-01-26');return[CURM,mLast(CURM),mOf('2027-01-25'),calc(CURM).daysLeft]}),['2027-01','2027-01-26','2027-01',1]);
await p.evaluate(()=>{at('2027-01-27');A.addIncome()});
eq('القبض الجديد متقترح لوحده',await p.evaluate(()=>[$('#dform [name=label]').value,$('#dform [name=sm]').value,$('#dform [name=date]').value]),['المرتب','1','2027-01-27']);
await p.fill('#dform [name=amount]','9500');await submit();
eq('الشهر الجديد من 27',await p.evaluate(()=>[CURM,M,mFirst('2027-02'),mLast('2027-01'),mOf('2027-01-26'),mOf('2027-01-27'),calc('2027-01').income,calc('2027-02').income]),['2027-02','2027-02','2027-01-27','2027-01-26','2027-01','2027-02',9000,9500]);
eq('الشهر اللي بعده بالميعاد المعتاد',await p.evaluate(()=>[mLast('2027-02'),mOf('2027-02-24'),mOf('2027-03-24')]),['2027-02-23','2027-03','2027-04']);
eq('كل يوم في شهر واحد، والميعاد جوه شهره',await p.evaluate(()=>{let e=0,pm='';for(let d='2026-10-01';d<'2027-07-01';d=addD(d,1)){const m=mOf(d);if(d<mFirst(m)||d>mLast(m)||m<pm)e++;pm=m;const u=mDay(m,+d.slice(8));if(mOf(u)!==m)e++}return e}),0);
await p.evaluate(()=>A.incEdit({id:S.income[1].id}));eq('التعديل بيبيّنها',await p.inputValue('#dform [name=sm]'),'1');
await p.fill('#dform [name=date]','2027-01-25');await submit();
eq('تعديل تاريخ القبض بيحرّك الشهر',await p.evaluate(()=>[mFirst('2027-02'),mLast('2027-01')]),['2027-01-25','2027-01-24']);
eq('قبض تاني قريب ما بيبدأش شهر',await p.evaluate(()=>{const x={id:'z',date:'2027-02-01',label:'المرتب',amount:1};S.income.push(x);const r=msMark(x);S.income.pop();msReset();return[r,mFirst('2027-02')]}),[false,'2027-01-25']);
eq('الدمج والحذف',await p.evaluate(()=>{const R=mergeAll(JSON.parse(JSON.stringify(S))).R.income.filter(x=>x.sm).length,k=S.income;S.income=[k[0]];const a=mFirst('2027-02');S.income=k;return[R,a,mFirst('2027-02')]}),[2,'2027-01-28','2027-01-25']);
// المرتب الثابت: بيتسجل في ميعاده ويبدأ الشهر، وما بيتكررش لو اتسجل بإيدك
eq('المرتب التلقائي بيبدأ الشهر',await p.evaluate(()=>{S.recInc=[{id:'r',label:'المرتب',amount:9500,wallet:'كاش',day:24,start:'2027-01',end:'',autoFrom:'2027-03',autoDone:[]}];at('2027-02-24');const x=S.income.filter(i=>i.rid==='r');return[x.length,x[0]&&x[0].date,x[0]&&x[0].sm,CURM]}),[1,'2027-02-24',1,'2027-03']);
eq('اتسجل بإيدك: التلقائي ما بيكررش',await p.evaluate(()=>{S.income=S.income.filter(i=>i.rid!=='r');S.recInc[0].autoDone=[];at('2027-02-23');const x={id:'h',date:'2027-02-23',label:'المرتب',amount:9500,wallet:'كاش'};S.income.push(x);msMark(x);at('2027-02-26');return[S.income.filter(i=>i.rid==='r').length,CURM,mFirst(CURM)]}),[0,'2027-03','2027-02-23']);
await p.evaluate(()=>{S.recInc=[];S.income=S.income.filter(x=>x.id!=='h');S.income[1].date='2027-01-27';save()});
for(const t of ['home','day','week','month','cmp','fixed','debt','goal','notes','more'])await p.evaluate(t=>{tab=t;render();buildReport();masrofiSheets('m')},t);

// ---------- 2) الجمعية ----------
eq('قسط يناير اتدفع مقدم 24 ديسمبر: محسوب على يناير بس',await p.evaluate(()=>{at('2026-12-24');S.gam=[{id:'g1',name:'ج',amount:1000,n:5,turn:3,start:'2027-01',day:24,pre:1,pay:'كاش',inst:[{id:'i',m:'2027-01',date:'2026-12-24',amount:1000,pay:'كاش'}],got:null}];save();return['2026-12','2027-01','2027-02'].map(m=>{const c=calc(m);return[c.gamPaid||0,c.gamDue||0]})}),[[0,0],[1000,0],[0,1000]]);
eq('الميعاد الجاي والتقويم',await p.evaluate(()=>{const g=S.gam[0];at('2027-01-20');return[gamDue(g,'2027-02'),gamInfo(g).late.length,upcomingItems('2027-01-31').filter(x=>x.icon==='🤝').map(x=>x.date)]}),['2027-01-24',0,['2027-01-24']]);
eq('قسط يوم 27 في نفس الشهر ما بيروحش للشهر الجديد',await p.evaluate(()=>{Object.assign(S.gam[0],{pre:0,day:27,inst:[]});const a=[calc('2027-01').gamDue,mOf('2027-01-27')];S.gam[0].inst=[{id:'i',m:'2027-01',date:'2027-01-27',amount:1000,pay:'كاش'}];return a.concat(calc('2027-01').gamPaid,calc('2027-02').gamPaid||0)}),[1000,'2027-02',1000,0]);
await p.evaluate(()=>{tab='goal';render()});await p.click('[data-act=gamEdit]');await p.selectOption('#dform [name=pre]','1');await submit();
eq('«مقدم» من الفورم',await p.evaluate(()=>S.gam[0].pre),1);

// ---------- 3) الترتيب ----------
const drag=async(from,to)=>{await p.waitForTimeout(400);await p.locator(to).scrollIntoViewIfNeeded();const a=await p.locator(from).boundingBox(),b=await p.locator(to).boundingBox();const x=a.x+a.width-14,y=a.y+8;await p.mouse.move(x,y);await p.mouse.down();await p.waitForTimeout(550);for(let i=1;i<=10;i++){await p.mouse.move(x,y+(b.y-4-y)*i/10);await p.waitForTimeout(25)}await p.waitForTimeout(150);await p.mouse.up();await p.waitForTimeout(450)};
await p.evaluate(()=>{const t=todayStr();S.notes=['أ','ب','ج'].map((x,i)=>({id:'n'+i,date:t,text:x,ts:i}));S.notes.push({id:'old',date:'2026-01-01',text:'قديم',ts:0});S.goals=[];S.gam=[];S.debts=[];save();tab='notes';render()});
const ids=(sel,k)=>p.evaluate(([s,k])=>[...document.querySelectorAll(s)].map(e=>e.dataset[k||'id']),[sel,k]);
eq('ملاحظات: الجديد فوق',await ids('#nlist [data-act=noteEdit]'),['n2','n1','n0','old']);
await drag('#nlist .nrow >> nth=2','#nlist .nrow >> nth=0');
eq('سحب ملاحظة لفوق',await ids('#nlist [data-act=noteEdit]'),['n0','n2','n1','old']);
await p.evaluate(()=>{S.fixed=['a','b','c'].map(i=>({id:i,name:i,amount:10,cat:S.cats[0].id,day:5,start:'2026-01',end:''}));save();tab='fixed';render()});
await drag('.item:has([data-act=editFixed]) >> nth=2','.item:has([data-act=editFixed]) >> nth=0');
eq('سحب الثابت',[await p.evaluate(()=>S.fixed.map(f=>f.id)),await ids('[data-act=editFixed]')],[['c','a','b'],['c','a','b']]);
await p.evaluate(()=>{S.debts=['d1','d2','d3'].map(i=>({id:i,title:i,end:'2027-12',items:[],pays:[]}));save();tab='debt';render()});
{const h=p.locator('[data-ent=debts][data-id=d3] h3 >> nth=0');await h.scrollIntoViewIfNeeded();const b=await h.boundingBox(),x=b.x+b.width-10;await p.mouse.move(x,b.y+10);await p.mouse.down();await p.waitForTimeout(550);for(let i=1;i<=10;i++){await p.mouse.move(x,b.y+10+(40-b.y-10)*i/10);await p.waitForTimeout(25)}await p.waitForTimeout(1500);await p.mouse.up();await p.waitForTimeout(450)}
eq('سحب دين = ترتيب السداد',[await p.evaluate(()=>S.debts.map(f=>f.id)),await ids('[data-ent=debts]')],[['d3','d1','d2'],['d3','d1','d2']]);
await p.click('[data-act=moveDebt][data-id=d3][data-dir="1"]');eq('والأسهم لسه شغالة بعد السحب',await ids('[data-ent=debts]'),['d1','d3','d2']);
await p.evaluate(()=>{S.goals=['a','b'].map(i=>({id:i,name:i,icon:'🎯',target:100,initial:0,end:'2027-12',contribs:[]}));tab='goal';render();A.addGoal()});
await p.fill('#dform [name=name]','جديد');await p.fill('#dform [name=target]','500');await submit();
eq('الهدف الجديد فوق',await p.evaluate(()=>S.goals.map(g=>g.name)),['جديد','a','b']);
await p.evaluate(()=>{const m=CURM,d=todayStr();S.income.push({id:'x1',month:m,date:d,label:'س',amount:1,wallet:'كاش'},{id:'x2',month:m,date:d,label:'ص',amount:2,wallet:'كاش'});UI.homeShow={income:1};save();tab='home';render()});
const inc=await ids('#app [data-act=incEdit]');await drag('.item:has([data-act=incEdit][data-id=x1])','.item:has([data-act=incEdit][data-id=x2])');
eq('الدخل: الجديد فوق وبيتسحب',[inc.slice(0,2),(await ids('#app [data-act=incEdit]')).slice(0,2)],[['x2','x1'],['x1','x2']]);

// ---------- 4) الصور ----------
const png=n=>({name:n+'.png',mimeType:'image/png',buffer:fs.readFileSync(__dirname+'/../icons/icon-maskable-512.png')});
await p.evaluate(()=>{S.expenses=[];tab='day';D=null;render()});await p.click('.fab');
eq('الصورة قبل التصنيف',await p.evaluate(()=>!!($('#rcbox').compareDocumentPosition($('#eCat'))&4)),true);
await p.fill('#eAmt','120');await p.setInputFiles('#rcGal',[png('a'),png('b')]);await p.waitForSelector('#rcbox img[data-rcp="1"][src]');
eq('المبلغ ما ضاعش',await p.inputValue('#eAmt'),'120');
await p.setInputFiles('#rcIn',png('c'));await p.waitForSelector('#rcbox img[data-rcp="2"][src]');await p.click('#rcbox [data-act=rcRemove][data-id="0"]');
await p.click('[data-act=saveExpense]');await p.waitForSelector('.rcth img[src]');
await p.click('.rcth');await p.waitForSelector('#rcOk');eq('صورتين في العرض',await p.locator('#dform img').count(),2);await p.click('#rcOk');
await p.click('[data-act=editExpense]');await p.waitForSelector('#rcbox img[data-rcp="1"][src]');await p.click('#rcbox [data-act=rcRemove][data-id="0"]');await p.click('[data-act=saveExpense]');await p.waitForTimeout(400);
await p.click('.rcth');await p.waitForSelector('#rcOk');eq('شيل صورة من التعديل',await p.locator('#dform img').count(),1);
await p.setInputFiles('#rvGal',png('d'));await p.waitForTimeout(500);await p.click('[data-act=rowMenu]');await p.click('#dform [data-act=rcAdd]');await p.waitForTimeout(300);
eq('إضافة صورة لمصروف متسجل من ⋯',await p.locator('#dform img').count(),2);await p.click('#rcOk');
await p.evaluate(()=>{HIDEAMT=true;render()});eq('إخفاء المبالغ بيخفي الصورة',await p.locator('.rcth img').count(),0);await p.evaluate(()=>{HIDEAMT=false;render()});
const back=await p.evaluate(async()=>{let txt='';const o=window.dl;window.dl=async(n,t)=>{txt=t};A.fullBackup();for(let i=0;i<50&&!txt;i++)await new Promise(r=>setTimeout(r,60));window.dl=o;const id=S.expenses[0].id,r=JSON.parse(txt).receipts[id];
  const old=await (await fetch(r[0])).blob();await new Promise((ok,no)=>{const q=indexedDB.open('masrofi-extra');q.onsuccess=()=>{const t=q.result.transaction('receipts','readwrite');t.objectStore('receipts').put(old,id);t.oncomplete=()=>{q.result.close();ok()};t.onerror=no}});return r.length});
eq('النسخة الكاملة فيها الصور',back,2);
await p.click('.rcth');await p.waitForSelector('#rcOk');eq('الصورة القديمة (Blob واحد) لسه بتفتح',await p.locator('#dform img').count(),1);await p.click('#rcOk');

eq('مفيش أخطاء',logs.filter(l=>/pageerror/.test(l)),[]);
await ctx.close();process.exit(bad?1:0)})().catch(e=>{console.error('CRASH',e);process.exit(1)});
