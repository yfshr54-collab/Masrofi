// قياس سرعة الشاشات ببيانات كبيرة (سنتين: ~4000 مصروف). node bench.js
const {launch,prep}=require('./common');
(async()=>{const {ctx,p}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-b-'),noSW:true});
await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
await p.evaluate(()=>{S.profile={name:'ت',photo:''};S.accSet=true;const acc=['كاش','Instapay','Vodafone Cash'];let r=1;const rnd=()=>(r=r*16807%2147483647)/2147483647;
 for(let i=0;i<730;i++){const d=new Date();d.setDate(d.getDate()-i);const ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  for(let j=0;j<5;j++)S.expenses.push({id:'e'+i+'_'+j,cat:'c'+Math.floor(rnd()*9),amount:Math.round(rnd()*300),date:ds,note:'',pay:acc[Math.floor(rnd()*3)]});
  if(d.getDate()===1)S.income.push({id:'i'+i,month:ds.slice(0,7),date:ds,label:'المرتب',amount:15000,wallet:'Instapay'});
  if(i%7===0)S.transfers.push({id:'t'+i,date:ds,from:'Instapay',to:'كاش',amount:1000})}
 save()});
const t=await p.evaluate(()=>{const o={};for(const tb of ['home','month','more','fixed']){tab=tb;openDD=tb==='more'?'m_المحافظوالأرصدة':null;render();const n=8,t0=performance.now();for(let i=0;i<n;i++)render();o[tb]=Math.round((performance.now()-t0)/n)}tab='home';return o});
console.log('ms/render',JSON.stringify(t),'expenses',await p.evaluate(()=>S.expenses.length));await ctx.close()})();
