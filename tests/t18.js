// v2.12: «محتاج انتباهك» + «ابدأ هنا» + بحث وترتيب المزيد. السيرفر على 8080
const {launch,prep}=require('./common');
const fs=require('fs');
(async()=>{
  let bad=0;
  const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+' '+JSON.stringify(g)+(ok?'':' ≠ '+JSON.stringify(w)))};
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-v212-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  await p.evaluate(()=>{localStorage.setItem('masrofi_show_on_open','1')});await p.reload();await prep(p);
  const home=()=>p.evaluate(()=>{tab='home';M=CURM;render()});

  // ---------- 1) «ابدأ هنا» لمستخدم جديد ----------
  eq('مستخدم جديد: «ابدأ هنا» ظاهر و0 من 5',await p.evaluate(()=>{const g=$('#guide');return g?[UI.guide,g.innerText.includes('خلصت 0 من 5'),g.querySelectorAll('.item .btn').length]:null}),['on',true,5]);
  eq('طلب ظبط الأرصدة مش متكرر في الكارت الكبير',await p.evaluate(()=>[!!$('#hcash [data-act=accSetup]'),!!$('#guide [data-act=accSetup]')]),[false,true]);
  eq('الخطوة بتتعلّم لوحدها لما تسجّل مصروف',await p.evaluate(()=>{S.expenses.push({id:uid(),amount:50,cat:S.cats[0].id,date:todayStr(),note:'',pay:'كاش'});save();render();return $('#guide').innerText.includes('خلصت 1 من 5')}),true);
  await p.click('#guide [data-act=tab][data-id=fixed]');await p.waitForTimeout(200);
  eq('زرار «الثابتة» بيفتح التاب',await p.evaluate(()=>tab),'fixed');
  await home();await p.click('#guide [data-act=guideOff]');await p.waitForTimeout(200);
  eq('✕ بيخفيه ومش بيرجع',await p.evaluate(()=>{render();return[UI.guide,!!$('#guide'),!!$('#hcash [data-act=accSetup]')]}),['off',false,true]);
  eq('اللي عنده 20 مصروف أو أكتر ما بيشوفوش',await p.evaluate(()=>{delete UI.guide;for(let i=0;i<20;i++)S.expenses.push({id:uid(),amount:10,cat:S.cats[0].id,date:todayStr(),note:'',pay:'كاش'});save();render();return[UI.guide,!!$('#guide')]}),['off',false]);

  // ---------- 2) «محتاج انتباهك» ----------
  await p.evaluate(()=>{
    const t=todayStr(),m=t.slice(0,7),d=n=>{const x=new Date(t);x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
    S.profile={name:'ت',photo:''};S.accSet=true;S.wallets={'كاش':{open:5000},'Instapay':{open:20000},'Vodafone Cash':{open:0},'فيزا':{open:0}};S.pays=['كاش','Instapay','Vodafone Cash','فيزا'];
    S.accMeta={'فيزا':{type:'credit',limit:10000,stmt:1,due:+d(2).slice(8)}};
    S.expenses.push({id:uid(),amount:700,cat:S.cats[0].id,date:t,note:'',pay:'فيزا'});
    S.gam=[{id:uid(),name:'جمعية',amount:1000,n:10,turn:addM(m,3),start:addM(m,-2),day:1,pay:'كاش',inst:[],got:null}];
    S.fixed=[{id:uid(),name:'النت',amount:250,cat:S.cats[0].id,day:+d(1).slice(8),start:addM(m,-3)}];
    save();render();
  });
  const at=()=>p.evaluate(()=>{const a=$('#attn');return a?{red:a.classList.contains('red'),ids:[...a.querySelectorAll(':scope > .attg')].map(x=>x.id),n:a.querySelector('.attn-n').textContent,more:!!a.querySelector('[data-act=attnMore]')}:null});
  const A1=await at();
  eq('كارت واحد بدل تنبيهات متفرقة',await p.evaluate(()=>[...document.querySelectorAll('#app > .call')].map(x=>x.id)),['attn']);
  eq('تذكير المرتب جوه الكارت',await p.evaluate(()=>!!$('#at_income [data-act=addIncome]')),true);
  eq('العاجل (جمعية متأخرة) الأول والكارت أحمر',[A1.red,A1.ids[0]],[true,'gcall']);
  eq('الكارت والثابت جوه نفس الكارت',['at_cc','at_fixed'].every(x=>A1.ids.includes(x)),true);
  eq('العداد',A1.n,String(A1.ids.length));
  eq('الكارت تحت إجمالي فلوسي',await p.evaluate(()=>$('#attn').previousElementSibling.id),'hcash');
  // الزراير جوه الكارت شغالة: «دفعت» للثابت
  await p.click('#at_fixed [data-act=payFixed]');await p.waitForTimeout(250);
  if(await p.evaluate(()=>$('#dlg').open))await p.click('#dform button.btn:not(.sec):not([type=button])').catch(()=>{});
  await p.waitForTimeout(250);
  eq('«دفعت» من جوه الكارت بيشيل الثابت',await p.evaluate(()=>{render();return !$('#at_fixed')}),true);
  // أكتر من 4: بيتلم
  await p.evaluate(()=>{const c=S.cats[0].id;S.cats[0].limit=100;
    S.fixed.push(...[2,3].map(k=>({id:uid(),name:'ثابت'+k,amount:50,cat:c,day:+todayStr().slice(8),start:addM(CURM,-1)})));
    try{localStorage.setItem('masrofi_first',String(Date.now()-10*864e5));for(let i=0;i<5;i++)S.expenses.push({id:uid(),amount:1,cat:c,date:todayStr(),note:'',pay:'كاش'})}catch(e){}save();render()});
  const A2=await at();
  eq('أكتر من 4 تنبيهات: 3 ظاهرين وزرار «عرض الكل»',[A2.ids.length,A2.more],[3,true]);
  await p.click('#attn [data-act=attnMore]');await p.waitForTimeout(150);
  eq('«عرض الكل» بيفتح الباقي',await at().then(a=>a.ids.length>3),true);
  eq('الجاي في 7 أيام ما بيكررش المتأخر',await p.evaluate(()=>{const u=$('#upc');return u?[u.innerText.includes('قسط جمعية'),u.innerText.includes('متأخر محسوب')]:null}),[false,true]);
  eq('شهر قديم: تذكير المرتب بس (التنبيهات للشهر الحالي)',await p.evaluate(()=>{M=addM(CURM,-1);render();const a=$('#attn'),r=a?[...a.querySelectorAll('.attg')].map(x=>x.id):[];M=CURM;render();return r.filter(x=>x!=='at_income')}),[]);

  // ---------- 3) المزيد ----------
  await p.evaluate(()=>{tab='more';calcPage=false;render()});await p.waitForTimeout(200);
  eq('ترتيب المجموعات',await p.evaluate(()=>[...document.querySelectorAll('.mgrp')].map(g=>g.textContent.trim())),['💰 الفلوس','🛡️ بياناتك وأمانها','🔔 التنبيهات','📲 التطبيق','👤 الحساب والشكل','⚙️ أخرى']);
  eq('التحديث وسجل الإصدارات جنب بعض',await p.evaluate(()=>{const g=[...document.querySelectorAll('.mgrp')].find(x=>x.textContent.includes('التطبيق')).nextElementSibling;return[...g.querySelectorAll('[data-act=toggleDD]')].map(b=>b.dataset.id).slice(0,2)}),['m_التحديث','m_سجلالإصدارات']);
  const vis=()=>p.evaluate(()=>[...document.querySelectorAll('#app .acc')].filter(a=>a.offsetParent).map(a=>a.querySelector('[data-act=toggleDD]').dataset.id));
  await p.fill('#msearch','بصمة');await p.waitForTimeout(100);
  eq('بحث «بصمة» (كلمة مش في العنوان)',await vis(),['m_الحماية']);
  await p.fill('#msearch','اكسل');await p.waitForTimeout(100);
  eq('بحث «اكسل» → النسخ الاحتياطي',await vis(),['m_النسخالاحتياطي']);
  await p.click('[data-act=toggleDD][data-id=m_النسخالاحتياطي]');await p.waitForTimeout(200);
  eq('فتح نتيجة البحث بيفضل مفلتر ومفتوح',await p.evaluate(()=>[openDD,$('#msearch').value,!!document.querySelector('[data-act=xlsxOpen]')]),['m_النسخالاحتياطي','اكسل',true]);
  await p.fill('#msearch','زززز');await p.waitForTimeout(100);
  eq('مفيش نتايج',await p.evaluate(()=>[!$('#mnone').hidden,[...document.querySelectorAll('.mgrp')].every(g=>g.hidden)]),[true,true]);
  await p.fill('#msearch','');await p.waitForTimeout(100);
  eq('مسح البحث بيرجّع كله',await vis().then(v=>v.length>=15),true);

  eq('مفيش أخطاء',logs.filter(l=>!/Service Worker registration blocked/.test(l)),[]);
  await ctx.close();
  console.log(bad?'❌ '+bad+' فشل':'✅ كله تمام');process.exit(bad?1:0);
})();
