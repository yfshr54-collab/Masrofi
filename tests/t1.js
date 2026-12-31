// اختبار 1: شروط التثبيت + Service Worker + زر التثبيت
const {chromium,devices}=require('playwright');
(async()=>{
const b=await chromium.launch(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}}:{});
const ctx=await b.newContext({...devices['Pixel 7']});
const p=await ctx.newPage();const errs=[];
p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.type()+': '+m.text())});
p.on('pageerror',e=>errs.push('pageerror: '+e.message));
await p.goto('http://localhost:8080/Masrofi/');
await p.waitForFunction(()=>navigator.serviceWorker.controller||navigator.serviceWorker.getRegistration().then(r=>r&&r.active),null,{timeout:20000});
await p.waitForTimeout(1500);
const cdp=await ctx.newCDPSession(p);
const inst=await cdp.send('Page.getInstallabilityErrors');
const man=await cdp.send('Page.getAppManifest');
console.log('installability errors:',JSON.stringify(inst.installabilityErrors));
console.log('manifest errors:',JSON.stringify(man.errors));
console.log('SW:',await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return r&&r.active&&r.active.scriptURL+' scope='+r.scope}));
console.log('caches:',await p.evaluate(async()=>{const o={};for(const n of await caches.keys()){o[n]=(await (await caches.open(n)).keys()).length}return JSON.stringify(o)}));
console.log('bip fired:',await p.evaluate(()=>!!window.__bip));
console.log('font Amiri loaded:',await p.evaluate(async()=>{await document.fonts.load('20px Amiri','بسم');return document.fonts.check('20px Amiri','بسم')}));
// زر التثبيت في صفحة المزيد
await p.click('#wlgo').catch(()=>{});await p.waitForTimeout(400);await p.evaluate(()=>{const d=document.getElementById('dlg');if(d.open)d.close()});
await p.evaluate(()=>{A.tab({id:'more'});if(openDD!=='m_التطبيقوالأوفلاين')A.toggleDD({id:'m_التطبيقوالأوفلاين'})});
await p.waitForSelector('[data-act="installApp"]');
await p.click('[data-act="installApp"]');
await p.waitForSelector('#ihClose',{timeout:10000});
console.log('fallback dialog:\n'+(await p.textContent('#dform')).replace(/\s+\n/g,'\n').slice(0,900));
await p.screenshot({path:(process.argv[2]||'.')+'/s-install-help.png'});
await p.click('#ihClose');
// محاكاة حدث beforeinstallprompt حقيقي البنية: لازم الزر ينادي prompt() ويتعامل مع النتيجة
await p.evaluate(()=>{window.__calls=[];const e=new Event('beforeinstallprompt');e.prompt=()=>{__calls.push('prompt');return Promise.resolve()};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)});
await p.waitForTimeout(300);
console.log('deferred saved:',await p.evaluate(()=>!!deferredPrompt),' card text:',(await p.textContent('#app')).includes('جاهز للتثبيت'));
await p.click('[data-act="installApp"]');await p.waitForTimeout(500);
console.log('prompt called:',await p.evaluate(()=>__calls.join()),' toast:',await p.textContent('#toast'));
// prompt بيرمي خطأ → لازم رسالة واضحة
await p.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>Promise.reject(new Error('The prompt() method must be called with a user gesture'));e.userChoice=new Promise(()=>{});window.dispatchEvent(e)});
await p.waitForTimeout(300);await p.click('[data-act="installApp"]');await p.waitForSelector('#ihClose');
console.log('error shown:',(await p.textContent('#dform')).includes('فشل فتح نافذة التثبيت'));
console.log('console errors/warnings:',errs.length?errs.join('\n'):'none');
await b.close()})().catch(e=>{console.error('TEST FAIL',e);process.exit(1)});
