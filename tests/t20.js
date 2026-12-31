// حراسة الإصدار: كل ملف بيتحمّل لازم يكون في قايمة الـ Service Worker، والأرقام متطابقة
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(R,f),'utf8');
let bad=0;const eq=(n,g,w)=>{const ok=JSON.stringify(g)===JSON.stringify(w);if(!ok)bad++;console.log((ok?'ok  ':'BAD ')+n+(ok?'':' '+JSON.stringify(g)+' ≠ '+JSON.stringify(w)))};
const sw=rd('service-worker.js'),core=[...sw.slice(sw.indexOf('CORE_FILES')).split('];')[0].matchAll(/'\.\/([^']*)'/g)].map(m=>m[1]);
const scripts=[...rd('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
eq('كل سكريبت في index.html موجود في CORE_FILES',scripts.filter(s=>!core.includes(s)),[]);
eq('كل ملف في CORE_FILES موجود فعلًا',core.filter(f=>f&&!fs.existsSync(path.join(R,f))),[]);
eq('كل ملف js في المشروع بيتحمّل',fs.readdirSync(R).filter(f=>f.endsWith('.js')&&!scripts.includes(f)&&!['service-worker.js','asr-worker.js'].includes(f)),[]);
const v=sw.match(/VERSION = '([^']+)'/)[1],log=new Function(rd('changelog.js').split('];')[0]+'];return CHANGELOG')();
eq('أحدث إصدار في changelog = VERSION',log[0].v,v);
eq('مفيش date.slice(0,7) في ملفات الميزانية (استخدم mOf)',['app.js','budget.js','income.js','notify.js','xlsx.js'].filter(f=>/date\.slice\(0, ?7\)/.test(rd(f))),[]);
process.exit(bad?1:0);
