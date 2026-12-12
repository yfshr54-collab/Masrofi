// علامة التحديث التلقائي: node t9.js (بيشتغل بسيرفر خاص بيه على نسخة مؤقتة من المشروع)
const {launch,prep}=require('./common');const fs=require('fs'),http=require('http'),path=require('path');
const root=fs.mkdtempSync('/tmp/mz-upd-');fs.cpSync(path.join(__dirname,'..'),path.join(root,'Masrofi'),{recursive:true,filter:s=>!/\.git|vendor|tests/.test(path.basename(s))});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.css':'text/css','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u.endsWith('/'))u+='index.html';fs.readFile(path.join(root,u),(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[path.extname(u)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(8091,r));
  const {ctx,p,logs}=await launch({dir:fs.mkdtempSync('/tmp/mz-updp-')});
  await p.goto('http://127.0.0.1:8091/Masrofi/');await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await prep(p);
  await p.evaluate(()=>localStorage.setItem('masrofi_logseen',JSON.stringify(CHANGELOG.map(e=>e.v))));await p.reload();await prep(p);
  await p.waitForTimeout(4000);
  const dots=()=>p.locator('#morebtn .updot').count();
  console.log('before release, dot:',await dots());
  const f=path.join(root,'Masrofi/service-worker.js');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/const VERSION = '[^']+'/,"const VERSION = 'v9.9.9'"));
  // رجوع للتطبيق بعد أكتر من دقيقة
  await p.evaluate(()=>{localStorage.setItem('masrofi_updbadge',JSON.stringify({at:Date.now()-61000}));document.dispatchEvent(new Event('visibilitychange'))});
  await p.waitForTimeout(1500);console.log('after return, dot:',await dots());
  await p.reload();await prep(p);await p.waitForTimeout(4500);console.log('after reopen, dot:',await dots());
  await p.click('#morebtn');await p.waitForTimeout(700);await p.screenshot({path:'/tmp/mz-upd-more.png'});
  console.log('console',JSON.stringify(logs));await ctx.close();srv.close();
})();
