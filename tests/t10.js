// الرئيسية المبسطة + ملخص الشهر + مشاركة رسالة البنك (السيرفر على 127.0.0.1:8080/Masrofi/)
const {launch,prep}=require('./common');
(async()=>{
  const {ctx,p,logs}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-home-')});
  const U='http://127.0.0.1:8080/Masrofi/';
  await p.goto(U);await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await prep(p);
  await p.evaluate(()=>{const m=todayStr().slice(0,7);S.profile={name:'تجربة',photo:''};S.income.push({id:'i',month:m,label:'المرتب',amount:12000});
    [['c1',50],['c2',320],['c4',600],['c5',300]].forEach((e,k)=>S.expenses.push({id:'e'+k,cat:e[0],amount:e[1],date:m+'-0'+(k+1),note:''}));save();render()});
  const cards=()=>p.evaluate(()=>document.querySelectorAll('#app > .card, #app > .call').length);
  console.log('home cards default',await cards(),'height',await p.evaluate(()=>document.body.scrollHeight));
  await p.screenshot({path:'/tmp/mz-h1.png'});
  await p.click('[data-act=homeCfg]');await p.check('[name=summary]');await p.check('[name=donut]');await p.click('#dform button:not([type=button])');
  console.log('after choosing 2',await cards());
  await p.click('#hcash [data-act=shareMonth]');await p.waitForSelector('#dform img');await p.waitForTimeout(500);
  await p.screenshot({path:'/tmp/mz-h2.png'});await p.click('#dcancel');
  // مشاركة رسالة بنك: POST زي ما أندرويد بيعملها
  await p.evaluate(()=>{const f=document.createElement('form');f.method='POST';f.action='share-target';f.innerHTML='<input name="text" value="تم خصم 250.50 جنيه من بطاقتك عند CARREFOUR بتاريخ 09/12/2026 الرصيد المتاح 9000 جنيه">';document.body.appendChild(f);f.submit()});
  await p.waitForSelector('#smsOk',{timeout:10000});
  console.log('shared sms ->',await p.inputValue('#dform [name=amount]'),await p.inputValue('#dform [name=note]'),await p.inputValue('#dform [name=date]'),'url',p.url().replace(U,'./'),'saved',await p.evaluate(()=>S.expenses.length));
  await p.screenshot({path:'/tmp/mz-h3.png'});
  console.log('console',JSON.stringify(logs));await ctx.close();
})();
