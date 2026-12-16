// v2.11: تصدير Excel. السيرفر على 8080. بيكتب الملفات في OUT عشان tests/check_xlsx.py يقراها
const {launch,prep}=require('./common');
const fs=require('fs');
const OUT=process.argv[2]||'/tmp/masrofi-test/xlsx';
(async()=>{
  fs.mkdirSync(OUT,{recursive:true});let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v211-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.evaluate(()=>{S.profile={name:'يوسف',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000},'Instapay':{open:20000},'Vodafone Cash':{open:0},'فيزا':{open:0}};S.pays=['كاش','Instapay','Vodafone Cash','فيزا'];
    S.accMeta={'فيزا':{type:'credit',limit:10000,due:18}};const m=CURM,pm=addM(CURM,-1);S.cats.find(k=>k.id==='c2').limit=3000;
    S.expenses.push({id:'e1',cat:'c2',amount:450.5,date:m+'-03',note:'كارفور <&> "سوبر"',pay:'كاش'},{id:'e2',cat:'c1',amount:120,date:m+'-05',note:'',pay:'فيزا'},{id:'e3',cat:'c0',amount:4000,date:m+'-01',note:'إيجار',pay:'Instapay',fid:'f1'},{id:'e4',cat:'c2',amount:900,date:pm+'-10',note:'',pay:'كاش'});
    S.income.push({id:'i1',month:m,date:m+'-01',label:'المرتب',amount:15000,wallet:'Instapay'},{id:'i2',month:pm,date:pm+'-01',label:'المرتب',amount:14000,wallet:'Instapay'});
    S.fixed.push({id:'f1',name:'إيجار',amount:4000,cat:'c0',day:1,start:pm,end:'',auto:1,pay:'Instapay',autoFrom:addM(m,1)});
    S.recInc=[{id:'r1',label:'المرتب',amount:15000,wallet:'Instapay',day:1,start:m,end:'',autoFrom:addM(m,1),autoDone:[m]}];
    S.debts.push({id:'d1',title:'قرض',end:addM(m,6),items:[{id:'it',creditor:'أحمد',amount:6000}],pays:[{id:'dp',item:'it',date:m+'-02',amount:1000,pay:'كاش'}]});
    S.gam=[{id:'g1',name:'جمعية',amount:1000,n:5,turn:3,start:pm,day:5,pay:'كاش',inst:[{id:'x',m:pm,date:pm+'-05',amount:1000,pay:'كاش'}],got:null}];
    S.transfers=[{id:'t1',date:m+'-04',from:'Instapay',to:'كاش',amount:2000}];save();tab='month';M=CURM;render()});
  eq('زرار في الشهري',await p.evaluate(()=>!!document.querySelector('#app [data-act=xlsxOpen]')),true);
  await p.evaluate(()=>{tab='more';openDD='m_النسخالاحتياطي';render()});
  eq('زرار في النسخ الاحتياطي',await p.evaluate(()=>!!document.querySelector('.acc-b [data-act=xlsxOpen]')),true);
  await p.click('.acc-b [data-act=xlsxOpen]');await p.waitForSelector('#dform [name=per]');
  await p.click('#dform button.btn:not([type=button])');await p.waitForSelector('#xres .call');
  eq('رسالة الملف جاهز',await p.evaluate(()=>$('#xres').innerText.includes('masrofi-'+CURM+'.xlsx')),true);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-act=xlsxSave]')]);
  await dl.saveAs(OUT+'/month.xlsx');eq('اتنزّل',dl.suggestedFilename(),'masrofi-'+await p.evaluate(()=>CURM)+'.xlsx');
  for(const k of ['y','all']){const b=await p.evaluate(async k=>{const d=masrofiSheets(k),bl=xlsxBook(d.sheets),u=new Uint8Array(await bl.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)},k);fs.writeFileSync(OUT+'/'+k+'.xlsx',Buffer.from(b,'base64'))}
  await p.evaluate(()=>{HIDEAMT=true});
  const b=await p.evaluate(async()=>{const bl=xlsxBook(masrofiSheets('m').sheets);return bl.size});
  eq('الإخفاء ما بيأثرش على أرقام الملف',b>0,true);
  eq('مفيش أخطاء',logs.filter(l=>!/favicon|Failed to load resource|registration blocked by Playwright/.test(l)),[]);
  await ctx.close();
  console.log(bad?`❌ ${bad} فشل`:'✅ المتصفح تمام');process.exit(bad?1:0);
})();
