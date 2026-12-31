/* مصروفي — الكود الأساسي (كان جوه index.html): الحالة S، الحفظ والتشفير والمزامنة، الشاشات، والأزرار A */
'use strict';
try{const th=localStorage.getItem('masrofi_theme');if(th)document.documentElement.setAttribute('data-theme',th)}catch(e){}
/* ========== أدوات مساعدة ========== */
const KEY='masrofi_v1';
const $=s=>document.querySelector(s);
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let HIDEAMT=(()=>{try{return localStorage.getItem('masrofi_hide')==='1'}catch(e){return false}})(); // وضع إخفاء المبالغ
// المبلغ بالقروش لو فيه (12.5). والتقديرات والمتوسطات بـ fmtA من غير قروش
const fmt=n=>HIDEAMT?'•••':(Math.round((+n||0)*100)/100||0).toLocaleString('en-US',{maximumFractionDigits:2});
const fmtA=n=>fmt(Math.round(+n||0));
const pad=n=>String(n).padStart(2,'0');
const sum=(a,k)=>a.reduce((s,x)=>s+(k?x[k]:x),0);
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const MN=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const mIdx=m=>{const p=m.split('-').map(Number);return p[0]*12+p[1]-1};
const addM=(m,n)=>{const i=mIdx(m)+n;return Math.floor(i/12)+'-'+pad(i%12+1)};
const mName=m=>MN[+m.slice(5)-1]+' '+m.slice(0,4);
const mdiff=(a,b)=>mIdx(b)-mIdx(a);
const CUR='ج.م';
const money=n=>fmt(n)+' '+CUR,moneyA=n=>fmtA(n)+' '+CUR;

/* ========== الحالة والتخزين ========== */
const DEF=[['سكن','🏠','#6366f1'],['مواصلات','🚌','#0ea5e9'],['أكل وشرب','🍽️','#f59e0b'],['ملابس','👕','#ec4899'],['فواتير','💡','#14b8a6'],['صحة','💊','#ef4444'],['ترفيه','🎮','#8b5cf6'],['تعليم','📚','#22c55e'],['مناسبات وهدايا','🎁','#f97316'],['أخرى','📦','#64748b']];
function defState(){return{cats:DEF.map((c,i)=>({id:'c'+i,name:c[0],icon:c[1],color:c[2],limit:0})),income:[],expenses:[],debts:[],goals:[],fixed:[],dayLimit:0,quick:[],seasons:[],profile:{name:'',photo:''}}}
let S=defState(),CK=null,SALT=null,LOCKED=false,LASTP=null,DOCREF=null,LOADING=false,syncState='local';
/* --- تشفير (AES-GCM + PBKDF2) --- */
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)};
const unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
const hasCrypto=()=>!!(globalThis.crypto&&crypto.subtle);
async function deriveKey(pw,salt){const km=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:200000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
function readRaw(){try{if(LASTP)return JSON.parse(LASTP);SEEN=storeTs();const r=JSON.parse(localStorage.getItem(KEY)||'null');SEENENC=!!(r&&r.enc);return r}catch(e){return null}}
function localTs(){try{return +localStorage.getItem(KEY+'_ts')||0}catch(e){return 0}}
let saveChain=Promise.resolve();
/* ---------- التطبيق مفتوح في نافذتين ----------
 * BASE = آخر نسخة النافذة دي قرتها أو حفظتها، و SEEN = وقتها. لو الوقت المخزّن اتغيّر، يبقى نافذة تانية حفظت:
 * بندمج التلاتة (BASE + اللي هنا + المخزّن) بدل ما نكتب فوقه. الدمج جوه نفس الكائنات، فأي فورم مفتوح يفضل شغال. */
let BASE='null',SEEN=null,SEENENC=false;
const storeTs=()=>{try{return localStorage.getItem(KEY+'_ts')}catch(e){return SEEN}};
function merge3(b,m,t){
  if(same(m,t)||same(t,b))return m;
  const ob=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  if(Array.isArray(m)&&Array.isArray(t))return mergeArr(Array.isArray(b)?b:[],m,t);
  if(!ob(m)||!ob(t))return same(m,b)?t:m; // نفس الخانة اتعدّلت في الاتنين: اللي هنا
  if(!ob(b))b={};
  new Set(Object.keys(m).concat(Object.keys(t))).forEach(k=>{
    if(BADK.has(k))return;
    if(!(k in t)){if(k in b&&same(m[k],b[k]))delete m[k]}
    else if(!(k in m)){if(!(k in b)||!same(t[k],b[k]))m[k]=t[k]}
    else m[k]=merge3(b[k],m[k],t[k])});
  return m;
}
function mergeArr(b,m,t){
  const key=x=>x&&typeof x==='object'&&x.id!=null?'i'+x.id:'v'+JSON.stringify(x),map=a=>new Map(a.map(x=>[key(x),x]));
  const B=map(b),X=map(m),T=map(t),keep=new Map();
  // نفس المصروف الثابت أو المرتب اتسجل تلقائي في النافذتين: واحد بس
  const twin=x=>x&&x.auto&&(x.fid||x.rid)&&m.some(y=>y&&y.auto&&!B.has(key(y))&&y.fid===x.fid&&y.rid===x.rid&&y.date===x.date);
  X.forEach((x,k)=>{if(T.has(k))keep.set(k,merge3(B.get(k),x,T.get(k)));else if(!B.has(k)||!same(x,B.get(k)))keep.set(k,x)});
  T.forEach((x,k)=>{if(!X.has(k)&&(B.has(k)?!same(x,B.get(k)):!twin(x)))keep.set(k,x)});
  // الترتيب: بتاع اللي غيّره، والزيادات بتتحط جنب جيرانها
  const mine=!same([...X.keys()].filter(k=>B.has(k)),[...B.keys()].filter(k=>X.has(k)));
  const [p,s]=(mine?[X,T]:[T,X]).map(a=>[...a.keys()].filter(k=>keep.has(k))),has=new Set(p);
  s.forEach((k,i)=>{if(!has.has(k)){p.splice(i?p.indexOf(s[i-1])+1:0,0,k);has.add(k)}});
  m.length=0;p.forEach(k=>m.push(keep.get(k)));
  return m;
}
// بترجّع true لو اتدمج جديد، و'locked' لو النافذة التانية غيّرت كلمة السر
async function pullOther(){
  const ts=storeTs();if(LOCKED||ts===SEEN)return false;
  let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  if(!raw||ts===null)return false; // التخزين اتمسح: اللي هنا هو النسخة الوحيدة
  if(raw.enc){
    let pt=null;if(CK&&SALT&&raw.salt===b64(SALT))try{pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(raw.iv)},CK,unb64(raw.ct))}catch(e){}
    if(LOCKED)return'locked';
    if(!pt){CK=null;SALT=null;LASTP=null;LOCKED=true;S=defState();showLock(readRaw());toast('🔐 كلمة السر اتغيّرت من نافذة تانية');return'locked'}
    raw=Object.assign(defState(),JSON.parse(dec.decode(pt)));SEENENC=true;
  }else{raw=Object.assign(defState(),raw);if(SEENENC){CK=null;SALT=null}SEENENC=false}
  const theirs=JSON.stringify(raw);
  S=merge3(JSON.parse(BASE),S,raw);BASE=theirs;SEEN=ts;LASTP=null;
  return true;
}
function syncIn(){
  clearTimeout(syncIn.t);if(LOADING||storeTs()===SEEN)return;
  if(LOCKED){LASTP=null;const r=readRaw();if(r)reloadFromStorage();return}
  if(AD||$('#dlg').open){syncIn.t=setTimeout(syncIn,800);return} // بيكتب حاجة دلوقتي: نستنى لما يخلص
  saveChain=saveChain.then(pullOther).then(r=>{if(r===true)render()}).catch(()=>{});
}
window.addEventListener('storage',e=>{if(e.key===null)location.reload();else if(e.key===KEY+'_ts')syncIn()});
window.addEventListener('focus',()=>syncIn());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncIn()});
function save(){
  if(LOCKED)return;
  let json=JSON.stringify(S),key=CK,salt=SALT;
  saveChain=saveChain.then(async()=>{
    let payload,merged=false;
    for(let i=0;i<5;i++){
      if(storeTs()!==SEEN){const r=await pullOther();if(r==='locked')return;if(r){merged=true;key=CK;salt=SALT}}
      if(!LOCKED&&CK===key)json=JSON.stringify(S); // حفظة قبلها ممكن تكون دمجت جديد
      if(!key){payload=json;break}
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(json));
      payload=JSON.stringify({v:1,enc:true,salt:b64(salt),iv:b64(iv),ct:b64(ct)});
      if(storeTs()===SEEN)break;
    }
    const ts=Math.max(Date.now(),(+SEEN||0)+1);LASTP=payload;let ok=false;
    try{localStorage.setItem(KEY,payload);localStorage.setItem(KEY+'_ts',String(ts));SEEN=String(ts);SEENENC=!!key;BASE=json;ok=true}catch(e){}
    if(merged)setTimeout(()=>{if(!AD&&!$('#dlg').open&&!LOCKED)render()},0);
    if(DOCREF){try{await DOCREF.set({ts,payload});ok=true;syncState='cloud'}catch(e){syncState='error'}}
    if(!ok)toast('⚠️ مفيش مكان للحفظ - اعمل نسخة احتياطية');
    const el=$('#syncst');if(el)el.textContent=syncLabel();
  }).catch(()=>toast('⚠️ فشل الحفظ - اعمل نسخة احتياطية'));
  return saveChain;
}
function syncLabel(){return syncState==='cloud'?'☁️ متزامن مع حسابك على كل أجهزتك':syncState==='error'?'⚠️ فشلت المزامنة، البيانات محفوظة على الجهاز':'📱 محفوظ على الجهاز ده بس (سجّل دخول عشان المزامنة)'}
async function reloadFromStorage(){
  const raw=readRaw();if(!raw)return;
  if(raw.enc){
    if(CK&&SALT&&raw.salt===b64(SALT)){try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(raw.iv)},CK,unb64(raw.ct));S=Object.assign(defState(),JSON.parse(dec.decode(pt)));BASE=JSON.stringify(S);render();return}catch(e){}}
    CK=null;SALT=null;LOCKED=true;S=defState();showLock(raw);return;
  }
  CK=null;SALT=null;LOCKED=false;S=Object.assign(defState(),raw);BASE=JSON.stringify(S);$('#lock').hidden=true;$('#lock').innerHTML='';render();
}
function applyRemote(d){LASTP=d.payload;try{localStorage.setItem(KEY,d.payload);localStorage.setItem(KEY+'_ts',String(d.ts));SEEN=String(d.ts)}catch(e){}return reloadFromStorage()}
function endLoading(){if(!LOADING)return;LOADING=false;if(!LOCKED){$('#lock').hidden=true;$('#lock').innerHTML='';render()}}
async function dbInit(){
  const c=window.claude;if(!c||!c.use){endLoading();return}
  const timer=setTimeout(endLoading,8000);
  try{
    const db=await c.use('db'),user=await c.use('user');
    if(!db||!user){endLoading();return}
    const id=await user.id();
    DOCREF=db.collection('data/users/'+id).doc('budget');
    let first=true;
    DOCREF.onSnapshot(async snap=>{
      try{
        syncState='cloud';
        const d=snap.exists?snap.data():null;
        if(d&&d.payload&&d.ts>localTs()&&!snap.metadata.hasPendingWrites)await applyRemote(d);
        else if(first&&!d&&!snap.metadata.fromCache&&localTs()>0&&LASTP===null){const raw=localStorage.getItem(KEY);if(raw)await DOCREF.set({ts:localTs(),payload:raw})}
      }catch(e){}
      first=false;clearTimeout(timer);endLoading();
      const el=$('#syncst');if(el)el.textContent=syncLabel();
    },()=>{syncState='error';endLoading()});
  }catch(e){endLoading()}
}
function askC(msg,yes,label){
  const f=$('#dform');
  f.innerHTML='<p style="margin-top:0">'+esc(msg)+'</p><div class="row"><button class="btn bad" id="cyes" type="button" style="flex:1">'+esc(label||'تأكيد')+'</button><button class="btn sec" id="cno" type="button">إلغاء</button></div>';
  f.onsubmit=e=>e.preventDefault();
  $('#cno').onclick=()=>$('#dlg').close();
  $('#cyes').onclick=()=>{$('#dlg').close();yes()};
  $('#dlg').showModal();
}
function showLock(raw){
  const L=$('#lock');L.hidden=false;
  L.innerHTML=`<div class="lockbox"><div style="font-size:42px">🔒</div><input id="lpw" type="password" placeholder="كلمة السر" autocomplete="current-password"><div id="lerr" class="bad" style="min-height:24px;font-size:13px"></div><button class="btn" id="lgo" style="width:100%">فتح</button><button class="btn sec sm" id="lforgot" style="margin-top:14px">نسيت كلمة السر</button></div>`;
  const go=async()=>{
    const pw=$('#lpw').value;if(!pw)return;
    $('#lgo').disabled=true;
    try{
      const salt=unb64(raw.salt),key=await deriveKey(pw,salt);
      const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(raw.iv)},key,unb64(raw.ct));
      S=Object.assign(defState(),JSON.parse(dec.decode(pt)));BASE=JSON.stringify(S);CK=key;SALT=salt;LOCKED=false;L.hidden=true;L.innerHTML='';render();
    }catch(e){$('#lerr').textContent='كلمة السر غلط';$('#lgo').disabled=false;$('#lpw').select()}
  };
  $('#lgo').onclick=go;$('#lpw').onkeydown=e=>{if(e.key==='Enter')go()};
  $('#lforgot').onclick=()=>askC('مفيش طريقة لاسترجاع كلمة السر لأن البيانات مشفّرة بيها. التأكيد هيمسح كل البيانات (على الجهاز وفي حسابك) ويبدأ من جديد، أو تقدر تستورد نسخة احتياطية بعدها. متأكد؟',async()=>{S=defState();CK=null;SALT=null;LOCKED=false;$('#lock').hidden=true;$('#lock').innerHTML='';await save();render()});
  $('#lpw').focus();
}
function boot(){
  const raw=readRaw();
  if(raw&&raw.enc){
    if(!hasCrypto()){$('#lock').hidden=false;$('#lock').innerHTML='<div class="lockbox">البيانات مشفّرة والمتصفح الحالي مش بيدعم فك التشفير. افتح الملف من Chrome أو Safari عادي.</div>';return}
    LOCKED=true;showLock(raw);return;
  }
  if(raw)S=Object.assign(defState(),raw);
  BASE=JSON.stringify(S);
  if(!raw&&window.claude&&window.claude.use){LOADING=true;const L=$('#lock');L.hidden=false;L.innerHTML='<div class="lockbox"><div style="font-size:36px">☁️</div><div class="mut">بنحمّل بياناتك...</div></div>';return}
  render();
}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),2200)}

let M=calMonth(),LASTCUR=M; // CURM (الفترة الحالية) متعرّفة في period.js
let tab='home',filterCat='all',D=null;
let Q={text:'',min:'',max:'',from:'',to:'',all:false,fixed:false},remindShown=false;

/* ========== الحسابات ========== */
// خطة السداد: المطلوب الشهري = المتبقي أول الشهر ÷ الشهور المتبقية (شاملة الشهر الحالي)
function planFor(total,paidBefore,paidNow,end,m){
  const diff=mdiff(m,end);
  const left=Math.max(1,diff+1);
  const rem=Math.max(0,total-paidBefore);
  const inst=left===1?rem:Math.round(rem/left)||rem; // قسط من غير قروش، وآخر شهر بيقفل الباقي بالظبط
  return{left,inst,due:Math.max(0,inst-paidNow),late:diff<0&&rem>paidNow};
}
function debtCalc(d,m){
  const items=d.items.map(it=>{
    const ps=d.pays.filter(p=>p.item===it.id);
    const all=sum(ps,'amount');
    const paid=Math.min(it.amount,all);
    const before=sum(ps.filter(p=>mOf(p.date)<m),'amount');
    const now=sum(ps.filter(p=>mOf(p.date)===m),'amount');
    const pl=planFor(it.amount,before,now,d.end,m);
    return Object.assign({},it,{paid,paidAll:all,over:Math.max(0,all-it.amount),remaining:Math.max(0,it.amount-all),now,pays:ps.slice().sort((a,b)=>a.date.localeCompare(b.date))},pl);
  }).sort((a,b)=>b.remaining-a.remaining||b.amount-a.amount); // الترتيب التلقائي: الأكبر متبقي أولاً
  const total=sum(items,'amount'),remaining=sum(items,'remaining');
  const inst=sum(items,'inst'),due=sum(items,'due'),now=sum(items,'now');
  return{d,items,total,paid:total-remaining,remaining,inst,due,now,left:Math.max(1,mdiff(m,d.end)+1),late:items.some(i=>i.late)};
}
function goalCalc(g,m){
  const cs=g.contribs||[];
  const before=(g.initial||0)+sum(cs.filter(c=>mOf(c.date)<m),'amount');
  const now=sum(cs.filter(c=>mOf(c.date)===m),'amount');
  const saved=(g.initial||0)+sum(cs,'amount');
  const pl=planFor(g.target,before,now,g.end,m);
  return Object.assign({g,saved,now,done:saved>=g.target,pct:Math.min(100,saved/g.target*100)},pl);
}
function calc(m){
  const income=sum(S.income.filter(x=>incM(x)===m),'amount');
  const ex=S.expenses.filter(e=>mOf(e.date)===m);
  const spent=sum(ex,'amount');
  const byCat={};ex.forEach(e=>byCat[e.cat]=(byCat[e.cat]||0)+e.amount);
  const debts=S.debts.map(d=>debtCalc(d,m));
  const goals=S.goals.map(g=>goalCalc(g,m));
  const debtPaid=sum(debts,'now'),debtInst=sum(debts.filter(x=>x.remaining+x.now>0),'inst'),debtDue=sum(debts,'due');
  const saveNow=sum(goals,'now'),saveInst=sum(goals.filter(x=>!x.done||x.now>0),'inst'),saveDue=sum(goals,'due');
  const fixedList=S.fixed.filter(f=>f.start<=m&&(!f.end||f.end>=m)).map(f=>({f,paid:ex.some(e=>e.fid===f.id)}));
  const fixedDue=sum(fixedList.filter(x=>!x.paid).map(x=>x.f),'amount');
  const fixedTotal=sum(fixedList.map(x=>x.f),'amount');
  const cash=income-spent-debtPaid-saveNow;       // الفاضل فعلاً
  const free=cash-fixedDue-debtDue-saveDue;       // الفاضل بعد كل التزامات الشهر
  // توزيع المتاح على الديون حسب الأولوية (ترتيبها في القائمة)
  const availDebt=Math.max(0,cash-fixedDue-saveDue);let a=availDebt;
  const alloc={};debts.forEach(x=>{const v=Math.min(x.due,a);alloc[x.d.id]=v;a-=v});
  let daysLeft=null,daily=null;
  if(m===CURM){daysLeft=daysBetween(todayStr(),mLast(m))+1;daily=free/daysLeft}
  return{m,income,ex,spent,byCat,debts,goals,debtPaid,debtInst,debtDue,saveNow,saveInst,saveDue,cash,free,daysLeft,daily,fixedList,fixedDue,fixedTotal,availDebt,alloc};
}
// المرتجع: e.ref=[{id,date,amount,pay}] و e.amount = الصافي بعد المرتجع (فكل الشاشات بتحسب صح من غير تعديل)
const r2=n=>Math.round(n*100)/100,refSum=e=>r2(sum(e.ref||[],'amount')),grossOf=e=>r2(e.amount+refSum(e));
const catOf=id=>S.cats.find(c=>c.id===id)||{name:'غير مصنف',icon:'❔',color:'#64748b',limit:0};

/* ========== رسومات SVG ========== */
function donut(items,center){
  const tot=sum(items,'v');const r=56,C=2*Math.PI*r;let off=0;
  if(!tot)return`<svg viewBox="0 0 150 150" width="150" height="150"><circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--bd)" stroke-width="20"/><text x="75" y="80" text-anchor="middle" font-size="12" fill="var(--mut)">لا يوجد</text></svg>`;
  const arcs=items.map(it=>{const len=it.v/tot*C;const s=`<circle cx="75" cy="75" r="${r}" fill="none" stroke="${it.color}" stroke-width="20" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"/>`;off+=len;return s}).join('');
  return`<svg viewBox="0 0 150 150" width="150" height="150">${arcs}<text x="75" y="72" text-anchor="middle" font-size="11" fill="var(--mut)">${esc(center[0])}</text><text x="75" y="90" text-anchor="middle" font-size="15" font-weight="bold" fill="var(--tx)">${esc(center[1])}</text></svg>`;
}
function bars(data,colors,labels){ // data:[{l,v:[a,b]}]
  const W=320,H=150,pb=22,max=Math.max(1,...data.flatMap(d=>d.v));
  const n=data.length,gw=W/n,bw=Math.min(18,gw/(data[0].v.length+1));
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr">`;
  data.forEach((d,i)=>{
    d.v.forEach((v,j)=>{const h=(H-pb-14)*v/max;const x=i*gw+gw/2-(d.v.length*bw)/2+j*bw;
      s+=`<rect x="${x}" y="${H-pb-h}" width="${bw-2}" height="${h}" rx="3" fill="${colors[j]}"/>`});
    s+=`<text x="${i*gw+gw/2}" y="${H-6}" text-anchor="middle" font-size="9.5" fill="var(--mut)">${esc(d.l)}</text>`;
  });
  s+='</svg>';
  if(labels)s+=`<div class="row mut" style="justify-content:center;gap:14px">${labels.map((l,i)=>`<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${colors[i]};margin-inline-end:4px"></i>${l}</span>`).join('')}</div>`;
  return s;
}
function line(pts,labels){ // pts: أرقام تنازلية
  const W=320,H=120,p=8,max=Math.max(1,...pts),n=pts.length;
  const xy=pts.map((v,i)=>[p+(n===1?0:i*(W-2*p)/(n-1)),H-18-(H-30)*v/max]);
  const d=xy.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join(' ');
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr"><path d="${d} L${xy[n-1][0]} ${H-18} L${xy[0][0]} ${H-18}Z" fill="var(--pri2)" opacity=".15"/><path d="${d}" fill="none" stroke="var(--pri)" stroke-width="2.5"/>${xy.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="2.8" fill="var(--pri)"/>`).join('')}<text x="${p}" y="${H-4}" font-size="9.5" fill="var(--mut)">${esc(labels[0])}</text><text x="${W-p}" y="${H-4}" text-anchor="end" font-size="9.5" fill="var(--mut)">${esc(labels[1])}</text></svg>`;
}
function prog(pct,color){return`<div class="bar"><i style="width:${Math.max(0,Math.min(100,pct))}%;background:${color||'var(--pri)'}"></i></div>`}
const empty=t=>`<div class="card" style="text-align:center;color:var(--mut)">${t}</div>`;

/* ========== نماذج الإدخال (Dialog) ========== */
function openForm(title,fields,cb,extra){
  const f=$('#dform');
  f.innerHTML=`<h2 style="margin-top:0">${esc(title)}</h2>`+fields.map(x=>{
    let inp;
    if(x.t==='select')inp=`<select name="${x.k}">${x.opts.map(o=>`<option value="${esc(o[0])}" ${String(o[0])===String(x.v)?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
    else inp=`<input name="${x.k}" type="${x.t||'text'}" value="${esc(x.v==null?'':x.v)}" ${x.t==='number'?'inputmode="decimal" step="any" min="0"':''} ${x.req===false?'':'required'} ${x.ph?`placeholder="${esc(x.ph)}"`:''}>`;
    return`<label>${esc(x.l)}</label>${inp}`}).join('')+(extra||'')+`<div class="row" style="margin-top:14px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>`;
  f.onsubmit=e=>{e.preventDefault();const o={};fields.forEach(x=>{let v=f.elements[x.k].value;if(x.t==='number')v=parseFloat(v)||0;o[x.k]=v});$('#dlg').close();cb(o)};
  $('#dcancel').onclick=()=>$('#dlg').close();
  if(!$('#dlg').open)$('#dlg').showModal();
}
const monthOpts=(from,n)=>Array.from({length:n},(_,i)=>{const m=addM(from,i);return[m,mName(m)]});
const defDate=()=>M===CURM?todayStr():mFirst(M);

/* ========== الشاشات ========== */
function incomeNudge(c){
  if(c.income)return'';
  const prev=S.income.some(x=>incM(x)===addM(M,-1));
  return`<div>👋 ابدأ بتسجيل مرتب شهر ${mName(M)}.<div class="row" style="margin-top:8px"><button class="btn sm" data-act="addIncome">+ إضافة المرتب</button>${prev?'<button class="btn sm sec" data-act="copyIncome">نسخ دخل الشهر اللي فات</button>':''}</div></div>`;
}
function viewHome(c){
  let h=''; // تنبيهات الثابت والنسخة الاحتياطية بقت جوه «محتاج انتباهك» (home.js)
  // تذكير «سجّل مرتب الشهر» بقى جوه «محتاج انتباهك» (incomeNudge في home.js)
  // الملخص
  const tot=Math.max(c.income,c.spent+c.debtPaid+c.saveNow,1);
  h+=`<div class="card"><div class="row between"><h3>ملخص ${mName(M)}</h3><button class="btn sm" data-act="addIncome">+ دخل</button></div>
  <div class="grid">
   <div class="kpi"><small>الدخل</small><b>${fmt(c.income)}</b></div>
   <div class="kpi"><small>المصروفات</small><b>${fmt(c.spent)}</b></div>
   <div class="kpi"><small>سداد ديون (اتدفع)</small><b>${fmt(c.debtPaid)}</b></div>
   <div class="kpi"><small>ادخار (اتحوّش)</small><b>${fmt(c.saveNow)}</b></div>
  </div>
  <div style="margin:12px 0 4px" class="bar"><i style="width:${c.spent/tot*100}%;background:#f59e0b"></i><i style="width:${c.debtPaid/tot*100}%;background:#ef4444"></i><i style="width:${c.saveNow/tot*100}%;background:#22c55e"></i></div>
  <div class="row mut wrapx" style="gap:12px"><span>🟧 مصاريف</span><span>🟥 ديون</span><span>🟩 ادخار</span><span>⬜ فاضل</span></div>
  <div class="grid" style="margin-top:12px">
   <div class="kpi"><small>الفاضل فعلاً</small><b class="${c.cash<0?'bad':'ok'}">${fmt(c.cash)}</b></div>
   <div class="kpi"><small>الفاضل بعد التزامات الشهر</small><b class="${c.free<0?'bad':'ok'}">${fmt(c.free)}</b></div>
  </div>
  <div class="mut" style="margin-top:8px">التزامات لسه مطلوبة الشهر ده: ثابتة ${money(c.fixedDue)} + ديون ${money(c.debtDue)} + ادخار ${money(c.saveDue)}</div></div>`;
  // الميزانية اليومية
  if(c.daily!==null&&c.income>0){
    const cls=c.free<0?'red':c.daily<50?'':'good';
    h+=`<div class="call ${cls}">${c.free<0?`⚠️ الالتزامات والمصاريف عدّت دخلك بـ <b>${money(-c.free)}</b>. راجع المصاريف أو أجّل ادخار.`:`📅 تقدر تصرف حوالي <b>${moneyA(c.daily)}</b> في اليوم لباقي الشهر (${c.daysLeft} يوم) وتفضل ماشي على الخطة.`}</div>`;
  }
  h+=forecastCard(c)+seasonCard();
  // الدخل
  const inc=S.income.filter(x=>incM(x)===M);
  if(inc.length)h+=`<div class="card"><h3>💵 الدخل</h3>${inc.slice().reverse().map(x=>`<div class="item"><span>${esc(x.label)}${x.sm?' <span class="tag" title="بداية الشهر">📅 بداية الشهر</span>':''}${x.date?`<br><span class="mut">${shortD(x.date)}</span>`:''}</span><span class="row"><b>${money(x.amount)}</b><button class="btn sec sm" data-act="incEdit" data-id="${x.id}" aria-label="تعديل الدخل">✎</button><button class="btn bad sm" data-act="delIncome" data-id="${x.id}" aria-label="حذف الدخل">✕</button></span></div>`).join('')}</div>`;
  // توزيع المصاريف
  const items=S.cats.map(k=>({v:c.byCat[k.id]||0,color:k.color,name:k.name,icon:k.icon})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  h+=`<div class="card"><h3>🍩 المصاريف حسب النوع</h3>${c.spent?`<div class="row" style="gap:14px">${donut(items,['الإجمالي',fmt(c.spent)])}<div class="legend">${items.map(x=>`<div><span><i style="background:${x.color}"></i>${x.icon} ${esc(x.name)}</span><b>${fmt(x.v)} <span class="mut">(${Math.round(x.v/c.spent*100)}%)</span></b></div>`).join('')}</div></div>`:'<div class="mut">مفيش مصاريف متسجلة الشهر ده لسه.</div>'}</div>`;
  // مقارنة 6 شهور
  const hist=Array.from({length:6},(_,i)=>{const m=addM(M,i-5);const x=sum(S.income.filter(y=>incM(y)===m),'amount');const s=sum(S.expenses.filter(e=>mOf(e.date)===m),'amount');return{l:MN[+m.slice(5)-1].slice(0,4),v:[x,s]}});
  if(hist.some(x=>x.v[0]||x.v[1]))h+=`<div class="card"><h3>📈 آخر 6 شهور (دخل مقابل مصاريف)</h3>${bars(hist,['#0f766e','#f59e0b'],['الدخل','المصاريف'])}</div>`;
  // الديون
  if(c.debts.length)h+=`<div class="card"><h3>💳 الديون</h3>${c.debts.map(x=>{const pct=x.total?x.paid/x.total*100:0;return`<div style="margin-bottom:12px"><div class="row between"><b>${esc(x.d.title)}</b><span class="mut">${Math.round(pct)}% اتسدد</span></div>${prog(pct,'var(--ok)')}<div class="row between mut" style="margin-top:4px"><span>فاضل ${money(x.remaining)} من ${money(x.total)}</span><span>${x.remaining>0?`القسط ${money(x.inst)} × ${x.left} شهر`:'✅ خلصت'}</span></div></div>`}).join('')}<div class="row between"><b>إجمالي المتبقي</b><b class="bad">${money(sum(c.debts,'remaining'))}</b></div></div>`;
  // الأهداف
  if(c.goals.length)h+=`<div class="card"><h3>🎯 المدخرات</h3>${c.goals.map(x=>`<div style="margin-bottom:12px"><div class="row between"><b>${x.g.icon} ${esc(x.g.name)}</b><span class="mut">${Math.round(x.pct)}%</span></div>${prog(x.pct,'var(--pri2)')}<div class="row between mut" style="margin-top:4px"><span>${money(x.saved)} من ${money(x.g.target)}</span><span>${x.done?'✅ وصلت':`المطلوب ${money(x.inst)}/شهر`}</span></div></div>`).join('')}</div>`;
  // نصايح تلقائية
  const tips=[];
  if(c.spent&&items.length)tips.push(`أكبر بند صرف: ${items[0].icon} ${esc(items[0].name)} (${Math.round(items[0].v/c.spent*100)}% من مصاريفك).`);
  S.cats.forEach(k=>{if(k.limit>0&&(c.byCat[k.id]||0)>limOf(k))tips.push(`⚠️ عدّيت حد "${esc(k.name)}" بـ ${money(c.byCat[k.id]-limOf(k))}.`)});
  if(c.income&&c.debtInst/c.income>.4)tips.push(`قسط الديون ${Math.round(c.debtInst/c.income*100)}% من دخلك - ممكن تطوّل مدة السداد لو الضغط عالي.`);
  if(c.income&&c.spent/c.income>.7)tips.push('مصاريفك فوق 70% من الدخل. قاعدة 50/30/20: احتياجات 50 - رغبات 30 - ادخار/ديون 20.');
  if(!S.goals.some(g=>/طوارئ|احتياط/.test(g.name))&&c.income)tips.push('💡 فكّر تعمل هدف "صندوق طوارئ" بقيمة 3 شهور من مصاريفك.');
  const si=smartInsights(c);
  if(si.length)h+=`<div class="card"><h3>🧠 ملاحظات ذكية</h3>${si.map(t=>`<div class="item" style="display:block">${t}</div>`).join('')}</div>`;
  if(tips.length)h+=`<div class="card"><h3>💡 ملاحظات</h3>${tips.map(t=>`<div class="item" style="display:block">${t}</div>`).join('')}</div>`;
  return h;
}

/* ========== اليومي / الأسبوعي / الشهري (من غير المصاريف الثابتة) ========== */
const WD=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const toD=s=>{const p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2],12)};
const toS=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const addD=(s,n)=>{const d=toD(s);d.setDate(d.getDate()+n);return toS(d)};
const weekStart=s=>addD(s,-((toD(s).getDay()+1)%7)); // الأسبوع من السبت للجمعة
const dayName=s=>WD[toD(s).getDay()];
const shortD=s=>+s.slice(8)+' '+MN[+s.slice(5,7)-1];
const daily=(from,to)=>S.expenses.filter(e=>!e.fid&&e.date>=from&&e.date<=to);
function byCatOf(list){const m={};list.forEach(e=>{const id=S.cats.some(k=>k.id===e.cat)?e.cat:'?';m[id]=(m[id]||0)+e.amount});
  return Object.keys(m).map(id=>Object.assign({},catOf(id),{id,v:m[id]})).sort((a,b)=>b.v-a.v)}
const reportBtn='<button class="btn noprint" data-act="monthReport" style="width:100%;margin-bottom:8px">📄 تقرير شهري منسّق (PDF)</button>';
const printBtn='<button class="btn sec noprint" data-act="print" style="width:100%;margin-bottom:12px">🖨️ طباعة التقرير / حفظ PDF</button>';
function catBreak(list){
  const tot=sum(list,'amount');if(!tot)return'<div class="mut">مفيش مصاريف.</div>';
  return byCatOf(list).map(k=>`<div style="margin-bottom:8px"><div class="row between"><span>${k.icon} ${esc(k.name)}</span><span><b>${fmt(k.v)}</b> <span class="mut">(${Math.round(k.v/tot*100)}%)</span></span></div>${prog(k.v/tot*100,k.color)}</div>`).join('');
}
function expRow(x){const k=catOf(x.cat);return`<div class="item"><span><span class="tag" style="background:${k.color}22;color:${k.color}">${k.icon} ${esc(k.name)}</span> <span class="mut">${esc(x.note)}</span>${x.pay?` <span class="mut">• ${esc(x.pay)}</span>`:''}${x.ref&&x.ref.length?` <span class="tag ok">↩️ رجع ${fmt(refSum(x))}</span>`:''}${x.grp?' <span class="mut" title="جزء من فاتورة مقسومة">✂️</span>':''}</span><span class="row"><b>${fmt(x.amount)}</b><button class="btn sec sm" data-act="rowMenu" data-id="${x.id}" aria-label="خيارات: مرتجع، تقسيم، تكرار">⋯</button><button class="btn sec sm" data-act="editExpense" data-id="${x.id}" aria-label="تعديل">✎</button><button class="btn bad sm" data-act="delExpense" data-id="${x.id}" aria-label="حذف">✕</button></span></div>`}
const CHEV_R='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',CHEV_L='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; // أسهم التنقل المشتركة: اليمين يشير يمين، الشمال يشير شمال
const navBar=(label,prev,next,isNow,nowAct,nowText)=>`<div class="card noprint"><div class="dnav"><button class="btn sec" data-act="${prev}" aria-label="السابق">${CHEV_R}</button><b>${label}</b><button class="btn sec" data-act="${next}" aria-label="التالي">${CHEV_L}</button></div>${isNow?'':`<div style="text-align:center;margin-top:8px"><button class="btn sm" data-act="${nowAct}">${nowText}</button></div>`}</div>`;

/* ---------- أزرار الإضافة السريعة ---------- */
const qKey=x=>x.cat+'|'+x.amount+'|'+(x.note||'').trim();
// المتكرر: نفس النوع والمبلغ والتفاصيل مرتين أو أكتر في آخر 60 يوم
function frequent(){
  const from=addD(todayStr(),-60),m={},pinned=new Set(S.quick.map(qKey));
  daily(from,todayStr()).forEach(e=>{if(!S.cats.some(k=>k.id===e.cat))return;const k=qKey(e);(m[k]=m[k]||{cat:e.cat,amount:e.amount,note:(e.note||'').trim(),n:0}).n++});
  return Object.keys(m).filter(k=>m[k].n>=2&&!pinned.has(k)).map(k=>m[k]).sort((a,b)=>b.n-a.n).slice(0,4);
}
let quickList=[];
/* ---------- المقارنة بالفترة اللي قبلها ---------- */
function compareCard(title,now,prev,nowLabel,prevLabel,note){
  const a=sum(now,'amount'),b=sum(prev,'amount'),head=`<div class="card long"><h3>⚖️ ${title}</h3>`;
  if(!b)return head+'<div class="mut">مفيش مصاريف في الفترة اللي قبلها نقارن بيها.</div></div>';
  const diff=a-b,cls=v=>v>0?'bad':v<0?'ok':'mut',sign=v=>v>0?'▲ '+fmt(v):v<0?'▼ '+fmt(-v):'—';
  const A_=byCatOf(now),B=byCatOf(prev),ids=[...new Set(A_.concat(B).map(k=>k.id))];
  const rows=ids.map(id=>{const x=A_.find(k=>k.id===id),y=B.find(k=>k.id===id),k=x||y,v=x?x.v:0,w=y?y.v:0;return{k,v,w,d:v-w}}).sort((p,q)=>Math.abs(q.d)-Math.abs(p.d));
  const msg=Math.round(diff)===0?'صرفت نفس المبلغ تقريباً':`صرفت ${diff>0?'أكتر':'أقل'} بـ ${money(Math.abs(diff))} (${Math.round(Math.abs(diff)/b*100)}%)`;
  return head+`<div class="grid"><div class="kpi"><small>${nowLabel}</small><b>${fmt(a)}</b></div><div class="kpi"><small>${prevLabel}</small><b>${fmt(b)}</b></div></div>
  <div class="${cls(Math.round(diff))}" style="margin:10px 0 4px;font-weight:bold">${msg}</div>${note?`<div class="mut">${note}</div>`:''}
  <div class="tbl"><table><thead><tr><th>النوع</th><th>${nowLabel}</th><th>${prevLabel}</th><th>الفرق</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.k.icon} ${esc(r.k.name)}</td><td>${fmt(r.v)}</td><td>${fmt(r.w)}</td><td class="${cls(r.d)}">${sign(r.d)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

function viewDay(){
  const day=D||todayStr(),isToday=day===todayStr();
  const list=daily(day,day),tot=sum(list,'amount'),lim=+S.dayLimit||0;
  const title=`${dayName(day)} ${shortD(day)} ${day.slice(0,4)}`;
  let h=`<h2 class="phead">تقرير يومي — ${title}</h2>`+navBar(title,'prevD','nextD',isToday,'today','ارجع للنهاردة');
  h+=`<div class="card hero"><details class="menu noprint"><summary aria-label="خيارات اليوم">⚙️</summary><div class="menu-b"><button type="button" class="btn sec sm" data-act="setLimit">🚦 ${lim?'تعديل':'تحديد'} حد الصرف اليومي</button></div></details><span class="mut">${isToday?'صرفت النهاردة لحد دلوقتي':'إجمالي صرف اليوم'}</span><b class="${lim&&tot>lim?'bad':''}">${money(tot)}</b><span class="mut">${list.length} عملية</span>`;
  if(lim){const p=tot/lim*100;h+=`<div style="margin:10px 0 4px">${prog(p,p>100?'var(--bad)':p>=80?'var(--warn)':'var(--ok)')}</div><div class="${p>100?'bad':p>=80?'warn':'mut'}">${p>100?`⚠️ عدّيت حد اليوم بـ ${money(tot-lim)}`:p>=80?`قربت من حد اليوم، فاضل ${money(lim-tot)}`:`فاضل ${money(lim-tot)} من حد اليوم (${money(lim)})`}</div>`}
  h+='</div>';
  h+=foldCard('log','🧾 اللي اتسجل',list.length?list.slice().reverse().map(expRow).join(''):'<div class="mut">لسه مفيش مصاريف في اليوم ده.</div>',{cls:'long',def:true,sum:`${list.length} • ${money(tot)}`});
  if(list.length)h+=foldCard('cats','📊 اليوم حسب النوع',catBreak(list),{def:true})+printBtn;
  h+='<button type="button" class="fab noprint" data-act="fab" aria-label="إضافة عملية جديدة">+</button>';
  return h;
}

function viewWeek(){
  const start=weekStart(D||todayStr()),end=addD(start,6),today=todayStr();
  const list=daily(start,end),tot=sum(list,'amount'),cats=byCatOf(list);
  const days=Array.from({length:7},(_,i)=>{const d=addD(start,i),l=list.filter(e=>e.date===d);return{d,l,t:sum(l,'amount')}});
  const max=Math.max(1,...days.map(x=>x.t));
  const passed=end<today?7:start>today?0:days.filter(x=>x.d<=today).length;
  const soFar=sum(days.filter(x=>x.d<=today),'t');
  const top=days.reduce((a,b)=>b.t>a.t?b:a);
  const label=`${shortD(start)} ← ${shortD(end)}`;
  const catSum=(l,id)=>sum(l.filter(e=>(S.cats.some(k=>k.id===e.cat)?e.cat:'?')===id),'amount');
  let h=`<h2 class="phead">تقرير أسبوعي — من ${shortD(start)} إلى ${shortD(end)} ${end.slice(0,4)}</h2>`+navBar(label,'prevW','nextW',start===weekStart(today),'today','ارجع للأسبوع ده');
  h+=`<div class="card"><div class="grid g3"><div class="kpi"><small>إجمالي الأسبوع</small><b>${fmt(tot)}</b></div><div class="kpi"><small>متوسط اليوم</small><b>${fmtA(passed?soFar/passed:0)}</b></div><div class="kpi"><small>أعلى يوم</small><b>${top.t?dayName(top.d):'—'}</b></div></div></div>`;
  h+=`<div class="card"><h3>📊 صرف كل يوم حسب النوع</h3><div class="chart">${days.map(x=>`<button class="col ${x.d===today?'today':''}" data-act="goDay" data-id="${x.d}" title="${dayName(x.d)}: ${money(x.t)}"><span class="plot"><em>${x.t?fmt(x.t):''}</em>${byCatOf(x.l).map(k=>`<i style="height:${k.v/max*165}px;background:${k.color}" title="${esc(k.name)}: ${money(k.v)}"></i>`).join('')}</span><small>${dayName(x.d)}</small><small>${+x.d.slice(8)}</small></button>`).join('')}</div>
  <div class="keys">${cats.map(k=>`<span><i class="dot" style="background:${k.color}"></i>${k.icon} ${esc(k.name)}</span>`).join('')}</div><div class="mut noprint" style="text-align:center;margin-top:6px">دوس على أي يوم تشوف تفاصيله.</div></div>`;
  h+=`<div class="card"><h3>📋 جدول الأسبوع</h3><div class="tbl"><table><thead><tr><th>اليوم</th>${cats.map(k=>`<th>${k.icon} ${esc(k.name)}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>${days.map(x=>`<tr><td><button class="link" data-act="goDay" data-id="${x.d}">${dayName(x.d)} ${+x.d.slice(8)}</button></td>${cats.map(k=>{const v=catSum(x.l,k.id);return`<td>${v?fmt(v):'—'}</td>`}).join('')}<td><b>${fmt(x.t)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>الإجمالي</td>${cats.map(k=>`<td>${fmt(k.v)}</td>`).join('')}<td>${fmt(tot)}</td></tr></tfoot></table></div></div>`;
  if(passed){
    const running=passed<7,pStart=addD(start,-7);
    h+=compareCard('مقارنة بالأسبوع اللي فات',daily(start,addD(start,passed-1)),daily(pStart,addD(pStart,passed-1)),running?'الأسبوع ده':'الأسبوع المعروض','اللي قبله',running?`المقارنة من السبت لحد ${dayName(addD(start,passed-1))} في الأسبوعين.`:'');
  }
  return h+printBtn;
}

/* ========== تاب المقارنة ========== */
const WCOL=['#2a78d6','#eb6834','#1baf7a','#eda100','#e5679b','#8b6fe8'];
let cmpMode='day',CY=+todayStr().slice(0,4);
function monthWeeks(m){
  const first=mFirst(m),last=mLast(m),out=[];
  for(let w=weekStart(first);w<=last;w=addD(w,7)){const a=w<first?first:w,e=addD(w,6),b=e>last?last:e;out.push({a,b,n:daysBetween(a,b)+1,color:WCOL[out.length%6]})}
  return out;
}
// rows: [{act,id,label,sub,parts:[{v,color,name}],total,lim,cls,title}]
function cmpChart(rows,avg){
  const max=Math.max(1,avg||0,...rows.map(r=>Math.max(r.total,r.lim||0)))*1.02;
  const pc=v=>(v/max*100).toFixed(2)+'%';
  return`<div class="cmp">${rows.map(r=>`<button class="cb ${r.cls||''}" data-act="${r.act}" data-id="${r.id}" title="${esc(r.title)}"><span class="l">${r.label}${r.sub?`<small>${r.sub}</small>`:''}</span><span class="t">${r.parts.filter(x=>x.v>0).map(x=>`<i style="--s:${pc(x.v)};background:${x.color}"></i>`).join('')}${avg?`<u class="ref" style="--p:${pc(avg)}"></u>`:''}${r.lim?`<u class="ref lim" style="--p:${pc(r.lim)}"></u>`:''}</span><span class="v ${r.over?'bad':''}">${r.total?fmt(r.total):'—'}</span></button>`).join('')}</div>`;
}
const kpis=a=>`<div class="card"><div class="grid">${a.map(x=>`<div class="kpi"><small>${x[0]}</small><b>${x[1]}</b>${x[2]?`<small>${x[2]}</small>`:''}</div>`).join('')}</div></div>`;
const lineKeys=(avgText,limText)=>`<div class="keys">${avgText?`<span><i class="key-line"></i>${avgText}</span>`:''}${limText?`<span><i class="key-line lim"></i>${limText}</span>`:''}</div>`;
const extremes=a=>{const l=a.filter(x=>x.v>0);return l.length?[l.reduce((p,q)=>q.v>p.v?q:p),l.reduce((p,q)=>q.v<p.v?q:p)]:[null,null]};

function viewCompare(){
  const today=todayStr(),lim=+S.dayLimit||0;
  let h=`<div class="seg noprint">${[['day','يوم بيوم'],['week','أسبوع بأسبوع'],['month','شهر بشهر']].map(x=>`<button class="${cmpMode===x[0]?'on':''}" aria-pressed="${cmpMode===x[0]}" data-act="cmpMode" data-id="${x[0]}">${x[1]}</button>`).join('')}</div>`;
  const limBtn=`<div class="noprint" style="text-align:center;margin-top:8px"><button class="btn sec sm" data-act="setLimit">🚦 ${lim?'تعديل':'حدّد'} حد الصرف اليومي</button></div>`;

  if(cmpMode==='month'){
    h+=navBar(String(CY),'prevY','nextY',CY===+today.slice(0,4),'thisY','ارجع للسنة دي');
    const cur=CURM;
    const ms=Array.from({length:12},(_,i)=>{const m=CY+'-'+pad(i+1),ex=S.expenses.filter(e=>mOf(e.date)===m),d=sum(ex.filter(e=>!e.fid),'amount'),f=sum(ex.filter(e=>e.fid),'amount');return{m,i,d,f,t:d+f,dim:mLen(m)}});
    const done=ms.filter(x=>x.t>0&&x.m<cur),base=done.length?done:ms.filter(x=>x.t>0&&x.m===cur);
    const avg=base.length?sum(base,'d')/base.length:0;
    const[hi,lo]=extremes((done.length?done:base).map(x=>({v:x.t,x})));
    const name=o=>o?MN[o.x.i]:'—',val=o=>o?money(o.v):'';
    h+=kpis([['إجمالي السنة',fmt(sum(ms,'t')),`يومي ${fmt(sum(ms,'d'))} + ثابت ${fmt(sum(ms,'f'))}`],['متوسط اليومي في الشهر',fmtA(avg),done.length?'من الشهور الكاملة':'الشهر لسه مخلصش'],['أعلى شهر',name(hi),val(hi)],['أقل شهر',name(lo),val(lo)]]);
    h+=`<div class="card"><h3>📊 شهور ${CY}</h3>${cmpChart(ms.map(x=>({act:'goMonth',id:x.m,label:MN[x.i],parts:[{v:x.d,color:'var(--pri)'},{v:x.f,color:'#94a3b8'}],total:x.t,lim:lim?lim*x.dim:0,over:lim&&x.d>lim*x.dim,cls:x.m>cur?'future':x.m===cur?'today':'',title:`${MN[x.i]}: يومي ${money(x.d)} + ثابت ${money(x.f)}`})),avg)}
    <div class="keys"><span><i class="dot" style="background:var(--pri)"></i>مصاريف يومية</span><span><i class="dot" style="background:#94a3b8"></i>ثابتة</span></div>${lineKeys(avg?'متوسط اليومي':'',lim?'حد الشهر (الحد اليومي × أيامه)':'')}<div class="mut" style="text-align:center">الخطوط بتتقاس على المصاريف اليومية بس.</div>${limBtn}</div>`;
    return h;
  }

  const weeks=monthWeeks(M),first=weeks[0].a,last=weeks[weeks.length-1].b,dim=mLen(M);
  const list=daily(first,last),tot=sum(list,'amount');
  const passed=mPassed(M);
  const avgDay=passed?sum(list.filter(e=>e.date<=today),'amount')/passed:0;
  const legend=`<div class="keys">${weeks.map((w,i)=>`<span><i class="dot" style="background:${w.color}"></i>أسبوع ${i+1} (${+w.a.slice(8)}-${+w.b.slice(8)})</span>`).join('')}</div>`;

  if(cmpMode==='day'){
    const days=mDates(M).map(d=>{const w=weeks.findIndex(x=>d>=x.a&&d<=x.b);return{d,w,t:sum(list.filter(e=>e.date===d),'amount')}});
    const[hi,lo]=extremes(days.filter(x=>x.d<=today).map(x=>({v:x.t,x})));
    const name=o=>o?`${dayName(o.x.d)} ${+o.x.d.slice(8)}`:'—',val=o=>o?money(o.v):'';
    const overN=lim?days.filter(x=>x.t>lim).length:0;
    h+=kpis([['إجمالي الشهر',fmt(tot),lim?`عدّيت الحد في ${overN} يوم`:''],['متوسط اليوم',fmtA(avgDay),passed?`على ${passed} يوم`:''],['أعلى يوم',name(hi),val(hi)],['أقل يوم صرفت فيه',name(lo),val(lo)]]);
    h+=`<div class="card long"><h3>📊 أيام ${mName(M)}</h3>${cmpChart(days.map(x=>({act:'goDay',id:x.d,label:`<span class="num">${+x.d.slice(8)}</span>`,sub:dayName(x.d).replace(/^ال/,''),parts:[{v:x.t,color:weeks[x.w].color}],total:x.t,lim,over:lim&&x.t>lim,cls:x.d>today?'future':x.d===today?'today':'',title:`${dayName(x.d)} ${shortD(x.d)}: ${money(x.t)}`})),avgDay)}${legend}${lineKeys(avgDay?`المتوسط ${fmtA(avgDay)}`:'',lim?`الحد ${fmt(lim)}`:'')}${limBtn}</div>`;
    return h;
  }

  const ws=weeks.map((w,i)=>{const t=sum(list.filter(e=>e.date>=w.a&&e.date<=w.b),'amount');const el=w.b<today?w.n:w.a>today?0:daysBetween(w.a,today)+1;return Object.assign({i,t,el,per:el?sum(list.filter(e=>e.date>=w.a&&e.date<=w.b&&e.date<=today),'amount')/el:0},w)});
  const[hi,lo]=extremes(ws.map(x=>({v:x.per,x})));
  const name=o=>o?'أسبوع '+(o.x.i+1):'—',val=o=>o?`${fmt(o.v)} في اليوم`:'';
  const avgW=avgDay*7;
  h+=kpis([['إجمالي الشهر',fmt(tot)],['متوسط اليوم',fmtA(avgDay)],['أعلى أسبوع',name(hi),val(hi)],['أقل أسبوع',name(lo),val(lo)]]);
  h+=`<div class="card"><h3>📊 أسابيع ${mName(M)}</h3>${cmpChart(ws.map(x=>({act:'goWeek',id:x.a,label:'أسبوع '+(x.i+1),sub:`${+x.a.slice(8)}-${+x.b.slice(8)} (${x.n} يوم)`,parts:[{v:x.t,color:x.color}],total:x.t,lim:lim*x.n,over:lim&&x.t>lim*x.n,cls:x.el===0?'future':x.el<x.n?'today':'',title:`أسبوع ${x.i+1}: ${money(x.t)}`})),avgW)}${lineKeys(avgW?`متوسط أسبوع كامل ${fmtA(avgW)}`:'',lim?'حد الأسبوع (الحد اليومي × أيامه)':'')}
  <div class="tbl"><table><thead><tr><th>الأسبوع</th><th>عدد الأيام</th><th>متوسط اليوم</th></tr></thead><tbody>${ws.map(x=>`<tr><td><i class="dot" style="background:${x.color}"></i>أسبوع ${x.i+1}</td><td>${x.el<x.n&&x.el?x.el+' من '+x.n:x.n}</td><td><b>${x.el?fmtA(x.per):'—'}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="mut">أعلى وأقل أسبوع محسوبين بمتوسط اليوم، عشان الأسابيع الناقصة متظلمش المقارنة.</div>${limBtn}</div>`;
  return h;
}

function viewMonth(c){
  const dim=mLen(M),first=mFirst(M),last=mLast(M),today=todayStr();
  const list=daily(first,last),tot=sum(list,'amount'),fixedPaid=c.spent-tot;
  const passed=mPassed(M);
  const soFar=sum(list.filter(e=>e.date<=today),'amount');
  let h=`<h2 class="phead">تقرير شهري — ${mName(M)}</h2>`;
  h+=`<div class="card"><div class="grid"><div class="kpi"><small>المصاريف اليومية</small><b>${fmt(tot)}</b></div><div class="kpi"><small>متوسط اليوم</small><b>${fmtA(passed?soFar/passed:0)}</b></div><div class="kpi"><small>ثابتة اتدفعت</small><b>${fmt(fixedPaid)}</b></div><div class="kpi"><small>الفاضل من الدخل</small><b class="${!c.income?'':c.cash<0?'bad':'ok'}">${c.income?fmt(c.cash):'—'}</b></div></div>
  <div class="mut" style="margin-top:8px">الفاضل محسوب بعد كل المصاريف والديون والادخار.${c.income?'':' سجّل الدخل من الرئيسية عشان يظهر.'}</div></div>`;
  h+=`<div class="card"><h3>📊 حسب النوع</h3>${catBreak(list)}</div>`;
  h+=monthCharts(list,dim,passed);
  if(passed){
    const running=passed<dim,pm=addM(M,-1),pdim=mLen(pm);
    const upto=running?Math.min(passed,pdim):pdim;
    h+=compareCard('مقارنة بالشهر اللي فات',daily(first,addD(first,passed-1)),daily(mFirst(pm),addD(mFirst(pm),upto-1)),mName(M),mName(pm),running?(msPlain()?`المقارنة من يوم 1 لـ ${passed} في ${mName(M)}، ومن 1 لـ ${upto} في ${mName(pm)}.`:`المقارنة لأول ${passed} يوم في ${mName(M)}، وأول ${upto} يوم في ${mName(pm)}.`):'');
  }
  const lim=S.cats.filter(k=>k.limit>0);
  h+=`<div class="card"><div class="row between"><h3>🚦 ميزانيات الأنواع (شاملة الثابتة)</h3><button class="btn sec sm" data-act="budgetsEdit">${lim.length?'✎ تعديل':'+ حدد'}</button></div>${lim.length?(window.budgetRows?budgetRows(M).map(budgetRowHtml).join(''):''):'<div class="mut">حدد أقصى مبلغ لكل نوع في الشهر (أكل، مواصلات...) والتطبيق هينبهك لما توصل 80% ولما تعدّيه.</div>'}</div>`;
  const weeks=[];for(let w=weekStart(first);w<=last;w=addD(w,7)){const a=w<first?first:w,e=addD(w,6),b=e>last?last:e;weeks.push({a,b,t:sum(list.filter(x=>x.date>=a&&x.date<=b),'amount')})}
  const wmax=Math.max(1,...weeks.map(w=>w.t));
  h+=`<div class="card"><h3>🗓️ ملخص الأسابيع</h3>${weeks.map((w,i)=>`<div style="margin-bottom:8px"><div class="row between"><button class="link" data-act="goWeek" data-id="${w.a}">الأسبوع ${i+1} (${+w.a.slice(8)} - ${+w.b.slice(8)})</button><b>${fmt(w.t)}</b></div>${prog(w.t/wmax*100)}</div>`).join('')}</div>`;
  const dates=[...new Set(list.map(e=>e.date))].sort();
  h+=`<div class="card long"><h3>📅 يوم بيوم</h3>${dates.length?`<div class="tbl"><table><thead><tr><th>اليوم</th><th>عدد العمليات</th><th>الأنواع</th><th>الإجمالي</th></tr></thead><tbody>${dates.map(d=>{const l=list.filter(e=>e.date===d),t=sum(l,'amount');return`<tr><td><button class="link" data-act="goDay" data-id="${d}">${dayName(d)} ${+d.slice(8)}</button></td><td>${l.length}</td><td>${byCatOf(l).map(k=>k.icon).join(' ')}</td><td class="${S.dayLimit&&t>S.dayLimit?'bad':''}"><b>${fmt(t)}</b></td></tr>`}).join('')}</tbody></table></div>`:'<div class="mut">مفيش مصاريف الشهر ده.</div>'}</div>`;
  if(filterCat!=='all'&&!S.cats.some(k=>k.id===filterCat))filterCat='all';
  h+=`<div class="card long"><h3>🔎 كل العمليات والبحث</h3>
  <div class="srch noprint"><div class="full"><input type="search" data-q="text" placeholder="ابحث في التفاصيل أو اسم النوع..." value="${esc(Q.text)}" aria-label="بحث"></div>
  <div><label for="qmin">من مبلغ</label><input id="qmin" type="number" min="0" inputmode="decimal" data-q="min" value="${esc(Q.min)}"></div><div><label for="qmax">لحد مبلغ</label><input id="qmax" type="number" min="0" inputmode="decimal" data-q="max" value="${esc(Q.max)}"></div>
  <div><label for="qfrom">من تاريخ</label><input id="qfrom" type="date" data-q="from" value="${esc(Q.from)}"></div><div><label for="qto">لحد تاريخ</label><input id="qto" type="date" data-q="to" value="${esc(Q.to)}"></div>
  <label class="sw full"><input type="checkbox" data-q="all" ${Q.all?'checked':''}> ابحث في كل الشهور</label>
  <label class="sw full"><input type="checkbox" data-q="fixed" ${Q.fixed?'checked':''}> شمّل المصاريف الثابتة</label>
  <div class="full"><button type="button" class="btn sec sm" data-act="clearQ">مسح البحث</button></div></div>
  <div class="chips"><span class="chip ${filterCat==='all'?'on':''}" data-act="filter" data-id="all">الكل</span>${S.cats.map(k=>`<span class="chip ${filterCat===k.id?'on':''}" data-act="filter" data-id="${k.id}" title="${esc(k.name)}">${k.icon}</span>`).join('')}</div>
  <div id="qres">${qRes()}</div></div>`;
  return h+reportBtn+printBtn;
}

function viewFixed(c){
  let h=`<div class="row between"><h2>📌 المصاريف الثابتة</h2><button class="btn" data-act="addFixed">+ ثابت جديد</button></div>
  <div class="mut" style="margin-bottom:10px">اللي بيتكرر كل شهر بنفس الشكل: إيجار سكن، مواصلات شهرية، أقساط، اشتراكات، فواتير. بتتسجل مرة واحدة وبتظهر كل شهر، وتدوس "دفعت" لما تسددها.</div>`;
  if(!c.fixedList.length)return h+empty('لسه مفيش مصاريف ثابتة. اضغط "ثابت جديد" وضيف الإيجار مثلاً.');
  h+=`<div class="card"><div class="grid"><div class="kpi"><small>إجمالي ثابت الشهر ده</small><b>${fmt(c.fixedTotal)}</b></div><div class="kpi"><small>لسه متدفعش</small><b class="${c.fixedDue?'bad':'ok'}">${fmt(c.fixedDue)}</b></div></div>
  ${c.income?`<div class="mut" style="margin-top:8px">بتاخد ${Math.round(c.fixedTotal/c.income*100)}% من دخلك الشهر ده.</div>`:''}</div>
  <div class="card"><h3>قائمة الشهر</h3>`;
  c.fixedList.forEach(x=>{const f=x.f,k=catOf(f.cat);const left=f.end?mdiff(M,f.end):null;
    h+=`<div class="item"><span>${k.icon} <b>${esc(f.name)}</b><br><span class="mut">يوم ${f.day} • ${f.auto?'🔁 تلقائي من '+esc(f.pay||'')+' • ':''}${f.end?(left>0?'باقي '+left+' شهر بعد ده':'آخر قسط'):'مستمر'}</span></span><span class="row"><b>${fmt(f.amount)}</b>${x.paid?'<span class="tag ok">✅ اتدفع</span>':`<button class="btn sm" data-act="payFixed" data-id="${f.id}">دفعت</button>`}<button class="btn sec sm" data-act="editFixed" data-id="${f.id}">✎</button><button class="btn bad sm" data-act="delFixed" data-id="${f.id}">✕</button></span></div>`});
  h+='</div>';
  const fut=Array.from({length:6},(_,i)=>{const m=addM(M,i);return{l:MN[+m.slice(5)-1].slice(0,4),v:[sum(S.fixed.filter(f=>f.start<=m&&(!f.end||f.end>=m)),'amount')]}});
  h+=`<div class="card"><h3>📊 الثابت في الـ 6 شهور الجاية</h3>${bars(fut,['#6366f1'])}<div class="mut">لو نزل في شهر معين يبقى قسط خلص.</div></div>`;
  return h;
}

function viewDebts(c){
  let h=`<div class="row between"><h2>💳 الديون</h2><button class="btn" data-act="addDebt">+ دين جديد</button></div>`;
  if(!c.debts.length)return h+empty('مفيش ديون متسجلة. اضغط "دين جديد" وسمّيه (مثلاً: مصاريف الفرح) وضيف الأشخاص اللي ليهم فلوس.');
  h+=`<div class="card"><div class="grid"><div class="kpi"><small>إجمالي الديون</small><b>${fmt(sum(c.debts,'total'))}</b></div><div class="kpi"><small>المتبقي</small><b class="bad">${fmt(sum(c.debts,'remaining'))}</b></div></div></div>`;
  if(c.debtDue>0||c.debts.length>1){
    h+=`<div class="card"><h3>🥇 ترتيب السداد وتوزيع المتاح</h3>
    <div class="mut">المتاح للسداد بعد الثابتة والادخار: <b>${money(c.availDebt)}</b> • المطلوب الشهر ده: <b>${money(c.debtDue)}</b></div>
    ${c.debts.map((x,i)=>{const a=c.alloc[x.d.id]||0;const ok=a+0.5>=x.due;return`<div style="margin-top:10px"><div class="row between"><span><b>#${i+1}</b> ${esc(x.d.title)}</span><span class="${ok?'ok':'bad'}">${x.due<=0?'✅ لا شيء مطلوب':ok?'✅ متغطي':'⚠️ ناقص '+fmt(x.due-a)}</span></div>${prog(x.due?a/x.due*100:100,ok?'var(--ok)':'var(--warn)')}<div class="mut">مطلوب ${fmt(x.due)} • مخصص ${fmt(a)}</div></div>`}).join('')}
    ${c.debts.length>1?`<div class="row wrapx" style="margin-top:12px"><button class="btn sec sm" data-act="sortDebts" data-id="small">الأصغر أولاً</button><button class="btn sec sm" data-act="sortDebts" data-id="soon">الأقرب موعداً أولاً</button><span class="mut">أو اضغط مطوّل على الدين واسحبه، أو بالأسهم ▲▼</span></div>`:''}</div>`;
  }
  c.debts.forEach((x,ix)=>{
    const d=x.d,pct=x.total?x.paid/x.total*100:0;
    const pts=[];let r=x.remaining+x.now;for(let i=0;i<=x.left;i++){pts.push(Math.max(0,r-x.inst*i))}
    h+=`<div class="card" data-ent="debts" data-id="${d.id}"><div class="row between"><h3 style="margin:0"><span class="tag">#${ix+1}</span> ${esc(d.title)}</h3><span class="row">${c.debts.length>1?`<button class="btn sec sm" data-act="moveDebt" data-id="${d.id}" data-dir="-1" ${ix===0?'disabled':''}>▲</button><button class="btn sec sm" data-act="moveDebt" data-id="${d.id}" data-dir="1" ${ix===c.debts.length-1?'disabled':''}>▼</button>`:''}<button class="btn sec sm" data-act="editDebt" data-id="${d.id}">تعديل الخطة</button><button class="btn bad sm" data-act="delDebt" data-id="${d.id}">حذف</button></span></div>
    <div class="grid" style="margin:10px 0"><div class="kpi"><small>الإجمالي</small><b>${fmt(x.total)}</b></div><div class="kpi"><small>اتسدد</small><b class="ok">${fmt(x.paid)}</b></div><div class="kpi"><small>المتبقي</small><b class="bad">${fmt(x.remaining)}</b></div><div class="kpi"><small>القسط الشهري المطلوب</small><b>${fmt(x.inst)}</b></div></div>
    ${prog(pct,'var(--ok)')}
    <div class="mut" style="margin:6px 0">الهدف: خلاص السداد في <b>${mName(d.end)}</b> (فاضل ${x.left} شهر)${x.late?' <span class="bad">— الموعد عدّى! عدّل الخطة</span>':''}${x.remaining>0?` — لسه مطلوب منك الشهر ده <b>${money(x.due)}</b>`:' ✅'}</div>
    ${x.remaining>0?`<div class="mut" style="margin-top:8px">المتبقي على مدى الشهور:</div>${line(pts,[mName(M),mName(addM(M,x.left))])}`:''}
    <h3 style="margin-top:12px">الأشخاص</h3>`;
    if(x.items.length>1)h+='<div class="mut" style="margin-bottom:6px">مرتّبين تلقائياً: صاحب أكبر مبلغ متبقي أولاً.</div>';
    x.items.forEach(it=>{const isOpen=openItem===it.id,p=it.amount?Math.min(100,it.paidAll/it.amount*100):0;
      h+=`<div class="acc ${isOpen?'open':''}"><button type="button" class="acc-h" data-act="toggleItem" data-id="${it.id}" aria-expanded="${isOpen}"><span class="acc-n">👤 ${esc(it.creditor)}${it.over>0?' <span class="warn">⚠️</span>':''}</span><span class="acc-v ${it.remaining?'bad':'ok'}">${it.remaining?money(it.remaining):'✅ اتسدد'}</span><span class="acc-a" aria-hidden="true">▾</span></button>`;
      if(isOpen){
        h+=`<div class="acc-b">${it.note?`<div class="mut">${esc(it.note)}</div>`:''}${prog(p,'var(--ok)')}
        <div class="pk"><div><small>إجمالي الدين الأصلي</small><b>${fmt(it.amount)}</b></div><div><small>إجمالي المدفوع</small><b class="ok">${fmt(it.paidAll)}</b></div><div><small>المتبقي له عندي</small><b class="${it.remaining?'bad':'ok'}">${fmt(it.remaining)}</b></div><div><small>عدد الدفعات</small><b>${it.pays.length}</b></div></div>
        ${it.over>0?`<div class="warnbox">⚠️ السداد زاد عن قيمة الدين بـ <b>${money(it.over)}</b> (المدفوع ${money(it.paidAll)} من ${money(it.amount)}). راجع الدفعات أو عدّل قيمة الدين.</div>`:''}
        ${it.remaining?`<div class="mut">حصته الشهر ده: ${fmt(it.inst)} (باقي ${fmt(it.due)})</div>`:''}
        <h3 style="margin:12px 0 4px">🧾 سجل الدفعات</h3>
        ${it.pays.length?`<div class="tbl"><table><thead><tr><th>#</th><th>القيمة</th><th>التاريخ</th><th>الشهر</th><th></th></tr></thead><tbody>${it.pays.map((q,n)=>`<tr><td>${ORD[n]||('الدفعة '+(n+1))}</td><td><b>${fmt(q.amount)}</b></td><td>${q.date}</td><td>${mName(mOf(q.date))}</td><td><button class="btn bad sm" data-act="delPay" data-d="${d.id}" data-id="${q.id}" aria-label="حذف الدفعة">✕</button></td></tr>${q.note?`<tr><td colspan="5" class="mut" style="text-align:right;white-space:normal">📝 ${esc(q.note)}</td></tr>`:''}`).join('')}</tbody></table></div>`:'<div class="mut">لسه مفيش دفعات.</div>'}
        <div class="row wrapx" style="margin-top:12px"><button class="btn sm" data-act="payItem" data-d="${d.id}" data-id="${it.id}">+ إضافة دفعة</button><button class="btn sec sm" data-act="editItem" data-d="${d.id}" data-id="${it.id}">✎ تعديل</button><button class="btn bad sm" data-act="delItem" data-d="${d.id}" data-id="${it.id}">✕ حذف الشخص</button></div></div>`;
      }
      h+='</div>'});
    h+=`<div class="row" style="margin-top:10px"><button class="btn sec sm" data-act="addItem" data-id="${d.id}">+ شخص جديد</button></div>`;
    if(x.remaining>0)h+=`<h3 style="margin-top:14px">🧮 جرّب سيناريو سداد</h3><div class="grid"><div><label>لو هسدد على (شهور)</label><input type="number" min="1" data-sim="${d.id}" data-k="m" placeholder="مثلاً 10" aria-label="عدد الشهور"></div><div><label>أو لو هدفع شهرياً (${CUR})</label><input type="number" min="1" data-sim="${d.id}" data-k="a" placeholder="مثلاً 15000" aria-label="القسط الشهري"></div></div><div class="mut" id="sim-${d.id}" style="margin-top:6px">اكتب رقم وهتشوف النتيجة.</div>`;
    if(d.pays.length)h+=`<details style="margin-top:12px"><summary class="mut">سجل الدفعات (${d.pays.length})</summary>${d.pays.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p=>{const it=d.items.find(i=>i.id===p.item);return`<div class="item"><span>${p.date} — ${esc(it?it.creditor:'؟')}${p.note?` <span class="mut">(${esc(p.note)})</span>`:''}</span><span class="row"><b>${fmt(p.amount)}</b><button class="btn bad sm" data-act="delPay" data-d="${d.id}" data-id="${p.id}">✕</button></span></div>`}).join('')}</details>`;
    h+='</div>';
  });
  return h;
}

function viewGoals(c){
  let h=`<div class="row between"><h2>🎯 المدخرات</h2><button class="btn" data-act="addGoal">+ هدف جديد</button></div>`;
  if(!c.goals.length)return h+empty('مفيش أهداف. ضيف هدف زي "عمرة" أو "صندوق طوارئ" وحدد المبلغ والموعد وأنا أحسبلك تحوّش كام كل شهر.');
  c.goals.forEach(x=>{const g=x.g;
    h+=`<div class="card" data-ent="goals" data-id="${g.id}"><div class="row between"><h3 style="margin:0">${g.icon} ${esc(g.name)}</h3><span class="row"><button class="btn sec sm" data-act="editGoal" data-id="${g.id}">تعديل</button><button class="btn bad sm" data-act="delGoal" data-id="${g.id}">حذف</button></span></div>
    <div class="grid" style="margin:10px 0"><div class="kpi"><small>المستهدف</small><b>${fmt(g.target)}</b></div><div class="kpi"><small>اتحوّش</small><b class="ok">${fmt(x.saved)}</b></div><div class="kpi"><small>المتبقي</small><b>${fmt(Math.max(0,g.target-x.saved))}</b></div><div class="kpi"><small>المطلوب شهرياً</small><b>${x.done?'—':fmt(x.inst)}</b></div></div>
    ${prog(x.pct,'var(--pri2)')}
    <div class="mut" style="margin:6px 0">الموعد: <b>${mName(g.end)}</b> (فاضل ${x.left} شهر) ${x.done?'— 🎉 وصلت للهدف':`— الشهر ده حوّشت ${money(x.now)}، باقي ${money(x.due)}`}</div>
    <div class="row"><button class="btn sm" data-act="contrib" data-id="${g.id}">+ حوّشت مبلغ</button></div>
    ${(g.contribs||[]).length?`<details style="margin-top:10px"><summary class="mut">سجل التحويشة (${g.contribs.length})</summary>${g.contribs.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<div class="item"><span>${p.date}</span><span class="row"><b>${fmt(p.amount)}</b><button class="btn bad sm" data-act="delContrib" data-d="${g.id}" data-id="${p.id}">✕</button></span></div>`).join('')}</details>`:''}</div>`});
  return h;
}

let openDD=null;
function catDrops(){
  const drop=(id,title,body)=>{const open=openDD===id;return`<div class="acc${open?' open':''}"><button type="button" class="acc-h" data-act="toggleDD" data-id="${id}" aria-expanded="${open}"><span class="acc-n">${title}</span><span class="acc-a" aria-hidden="true">▾</span></button>${open?`<div class="acc-b">${body}</div>`:''}</div>`};
  const types=S.cats.map(k=>`<div class="item"><span>${k.icon} ${esc(k.name)}</span><span class="row"><button class="btn sec sm" data-act="editCat" data-id="${k.id}">تعديل</button><button class="btn bad sm" data-act="delCat" data-id="${k.id}">✕</button></span></div>`).join('')+'<button class="btn sm" data-act="addCat" style="margin-top:10px">+ نوع</button>';
  const limits=S.cats.map(k=>`<div class="item"><span>${k.icon} ${esc(k.name)}</span><span class="row"><span class="mut">${k.limit?(k.roll?'🔄 ':'')+money(k.limit):'بدون حد'}</span><button class="btn sec sm" data-act="editCat" data-id="${k.id}">تعديل</button></span></div>`).join('');
  return drop('types','🗂️ أنواع المصاريف',types)+drop('limits','🚦 ميزانيات الأنواع الشهرية','<button class="btn sm" data-act="budgetsEdit" style="margin:4px 0 8px">✎ ظبط كل الميزانيات مرة واحدة</button>'+limits);
}
// صفحة "المزيد": كل قسم بيبقى قائمة منسدلة (واحدة مفتوحة في المرة)، بنفس شكل «أنواع المصاريف»
function viewMore(){
  if(calcPage)return viewCalc();
  const t=document.createElement('template');t.innerHTML=viewMoreCards();
  const items=[],head=[];
  t.content.childNodes.forEach(n=>{
    if(n.nodeType!==1)return;
    if(!n.classList.contains('card')){head.push(n.outerHTML);return}
    const accs=n.querySelectorAll(':scope > .acc');
    if(accs.length){accs.forEach(a=>items.push(a.outerHTML));return} // أنواع المصاريف والحدود: هي أصلاً منسدلة
    const h=n.querySelector('h3');if(!h){items.push(n.innerHTML);return}
    const title=h.innerHTML,id='m_'+h.textContent.replace(/[^؀-ۿA-Za-z0-9]+/g,'').slice(0,24);
    const row=h.parentElement!==n&&h.parentElement.classList.contains('row')?h.parentElement:null;
    h.remove();if(row&&!row.children.length)row.remove();
    const open=openDD===id;
    items.push(`<div class="acc${open?' open':''}"><button type="button" class="acc-h" data-act="toggleDD" data-id="${id}" aria-expanded="${open}"><span class="acc-n">${title}</span><span class="acc-a" aria-hidden="true">▾</span></button>${open?`<div class="acc-b">${n.innerHTML}</div>`:''}</div>`);
  });
  return head.join('')+`<div class="card" style="padding-top:2px;padding-bottom:2px">${items.join('')}</div>`;
}
function viewMoreCards(){
  const pwa=isStandalone()?'<div class="mut">✅ التطبيق متثبّت وبيشتغل أوفلاين.</div>':/iphone|ipad|ipod/i.test(navigator.userAgent)?'<div class="mut">على iPhone: دوس زرار المشاركة ثم "إضافة إلى الشاشة الرئيسية".</div>':'<button class="btn" data-act="installApp">📲 تثبيت التطبيق على الموبايل</button><div class="mut" style="margin-top:6px">'+(deferredPrompt?'✅ جاهز للتثبيت كتطبيق مستقل.':'لو المتصفح ما عرضش نافذة التثبيت، الزرار هيشرحلك السبب والطريقة البديلة.')+'</div>';
  return`<h2>☰ المزيد</h2>
  <div class="card"><div class="row between"><h3 style="margin:0">👤 حسابك</h3><button class="btn sm" data-act="editProfile">تعديل الاسم والصورة</button></div></div>
  <div class="card" style="padding-top:2px;padding-bottom:2px">${catDrops()}</div>
  <div class="card"><div class="row between"><h3 style="margin:0">🧮 آلة حاسبة علمية</h3><button class="btn sm" data-act="cpOpen">فتح</button></div><div class="mut" style="margin-top:6px">آلة كاملة بشكل Casio fx-991ES، موجودة هنا بس.</div></div>
  ${themeCard()}
  ${seasonsCard()}
  <div class="card"><h3>📲 التطبيق والأوفلاين</h3>${pwa}</div>
  ${typeof voiceCard==='function'?voiceCard():''}
  ${typeof updateCard==='function'?updateCard():''}
  ${typeof walletCard==='function'?walletCard():''}
  ${typeof protectCard==='function'?protectCard():secCard()+pinCard()}
  <div class="card"><h3>💾 النسخ الاحتياطي</h3><div class="mut" style="margin-bottom:8px" id="syncst">${syncLabel()}</div><div class="mut" style="margin-bottom:8px"> خد نسخة بشكل دوري عشان لو مسحت بيانات المتصفح أو غيّرت الموبايل.</div><div class="mut" style="margin-bottom:8px"><b>${bakLabel()}</b></div>
  <div class="row wrapx"><button class="btn" data-act="export">تصدير نسخة (JSON)</button><button class="btn sec" data-act="shareBackup">📤 مشاركة لـ Google Drive</button><button class="btn sec" data-act="csv">تصدير المصاريف (CSV)</button><button class="btn sec" data-act="copyBackup">نسخ النسخة كنص</button><button class="btn sec" data-act="import">استيراد نسخة احتياطية</button>${snapTs()?'<button class="btn sec" data-act="undoImport">↩️ رجوع لقبل آخر استيراد</button>':''}</div>${snapTs()?`<div class="mut" style="margin-top:6px">آخر نسخة تلقائية قبل استيراد: ${new Date(snapTs()).toLocaleString('ar-EG-u-nu-latn')}</div>`:''}</div>
  ${typeof snapCard==='function'?snapCard():''}
  <div class="card"><h3>🗑️ إعادة ضبط</h3><button class="btn bad" data-act="reset">مسح كل البيانات</button></div>`;
}

function secCard(){return`<div class="card"><h3>🔐 الأمان</h3>${!hasCrypto()?'<div class="mut">التشفير مش متاح في المتصفح ده (لازم الملف يتفتح في متصفح حديث).</div>':CK?`<div class="mut" style="margin-bottom:8px">✅ بياناتك مشفّرة (AES-256) بكلمة سر. لو نسيتها مفيش طريقة لاسترجاعها.</div><div class="row wrapx"><button class="btn" data-act="lockNow">🔒 قفل الآن</button><button class="btn sec" data-act="changePw">تغيير الكلمة</button><button class="btn bad" data-act="removePw">إلغاء الحماية</button></div>`:`<div class="mut" style="margin-bottom:8px">بياناتك حالياً مش محمية. فعّل كلمة سر وهتتشفّر بياناتك فعلاً، مش مجرد شاشة قفل.</div><button class="btn" data-act="setPw">تفعيل كلمة سر</button>`}</div>`}
/* ========== المستخدم ========== */
let welcomed=false,WEL=true;
function closeWelcome(){WEL=false;const w=$('#welcome');if(w)w.hidden=true;if(!LOCKED&&!LOADING)render()}
const okPhoto=p=>typeof p==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p);
function avatar(cls,name,photo){
  const pr=S.profile||{};name=name===undefined?pr.name:name;photo=photo===undefined?pr.photo:photo;
  return okPhoto(photo)?`<img class="av ${cls||''}" src="${photo}" alt="">`:`<span class="av ${cls||''}">${esc((name||'').trim().charAt(0)||'👤')}</span>`;
}
function paintUser(){
  const n=(S.profile&&S.profile.name)||'';
  document.querySelectorAll('.who').forEach(el=>el.innerHTML=`${avatar()}<span class="nm"><b>${esc(n||'اكتب اسمك')}</b></span>`);
  document.title=n||'مدير ميزانيتي';
}
// قص الصورة مربع من النص وتصغيرها قبل الحفظ
function shrinkPhoto(file){return new Promise((ok,no)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{const side=Math.min(img.width,img.height),c=document.createElement('canvas');c.width=c.height=384;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,384,384);x.imageSmoothingQuality='high';x.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,384,384);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.88))};
  img.onerror=()=>{URL.revokeObjectURL(url);no()};img.src=url;
})}
function profileForm(first){
  const f=$('#dform');let photo=S.profile.photo||'';
  f.innerHTML=`<h2 style="margin-top:0">${first?'👋 أهلاً بيك':'الاسم والصورة'}</h2>${first?'<div class="mut">اكتب اسمك وضيف صورتك عشان يظهروا فوق.</div>':''}
  <div style="text-align:center;margin:12px 0" id="pprev"></div>
  <label for="pphoto">الصورة (اختياري)</label><input type="file" id="pphoto" accept="image/*">
  <button type="button" class="btn bad sm" id="pdel" style="margin-top:8px">شيل الصورة</button>
  <label for="pname">اسمك</label><input id="pname" type="text" maxlength="40" autocomplete="name" value="${esc(S.profile.name)}">
  <div id="perr" class="bad" role="alert" style="min-height:22px;font-size:13px"></div>
  <div class="row"><button class="btn" style="flex:1">${first?'ابدأ':'حفظ'}</button><button type="button" class="btn sec" id="dcancel">${first?'بعدين':'إلغاء'}</button></div>`;
  const prev=()=>{$('#pprev').innerHTML=avatar('big',$('#pname').value,photo);$('#pdel').hidden=!photo};prev();
  $('#pname').oninput=prev;
  $('#pphoto').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{photo=await shrinkPhoto(file);$('#perr').textContent='';prev()}catch(x){$('#perr').textContent='معرفتش أفتح الصورة، جرّب صورة JPG أو PNG'}};
  $('#pdel').onclick=()=>{photo='';$('#pphoto').value='';prev()};
  $('#dcancel').onclick=()=>$('#dlg').close();
  f.onsubmit=e=>{e.preventDefault();const name=$('#pname').value.trim();if(!name){$('#perr').textContent='اكتب اسمك الأول';return}
    S.profile={name,photo};$('#dlg').close();save();render()};
  $('#dlg').showModal();
}

/* ========== العرض الرئيسي ========== */
const TABS=[['home','🏠','الرئيسية'],['day','📝','اليومي'],['week','📊','الأسبوعي'],['month','🗓️','الشهري'],['cmp','⚖️','المقارنة'],['fixed','📌','الثابتة'],['debt','💳','الديون'],['goal','🎯','المدخرات'],['notes','🗒️','ملاحظات'],['more','☰','المزيد']];
// إضافة نوع "سجاير" مرة واحدة للبيانات القديمة والجديدة
function upgrade(){
  if(S.v2)return;
  if(!S.cats.some(k=>/سجا|سيجار|تدخين/.test(k.name)))S.cats.splice(Math.max(0,S.cats.length-1),0,{id:'cig',name:'سجاير',icon:'🚬',color:'#a16207',limit:0});
  S.v2=1;
}
function render(){
  upgrade();
  if(tab!=='more'){calcPage=false;openDD=null}
  if(AD)setTimeout(adQuickPaint,0);
  const cm=CURM;if(M===LASTCUR)M=cm;LASTCUR=cm; // الشهر قلب والتطبيق مفتوح، أو يوم البداية اتغيّر
  ROLLMEMO=null;ROLLMEMO=catSpent();
  const c=calc(M);
  $('#mlabel').innerHTML=esc(mName(M))+(mRange(M)?`<small class="mrng">${mRange(M)}</small>`:'');
  paintUser();
  $('.mnav').classList.toggle('off',tab==='day'||tab==='week'||tab==='notes'||(tab==='cmp'&&cmpMode==='month'));
  $('#ptitle').textContent=TABS.find(t=>t[0]===tab)[2];
  const NB=fixedAlerts().length;
  $('#nav').innerHTML=TABS.map(t=>`<button class="${tab===t[0]?'on':''}" ${tab===t[0]?'aria-current="page"':''} data-act="tab" data-id="${t[0]}"><span>${t[1]}</span>${t[2]}${t[0]==='fixed'&&NB?`<i class="bdg" aria-label="${NB} مصروف ثابت محتاج انتباه">${NB}</i>`:''}</button>`).join('');
  const v={home:viewHome,day:viewDay,week:viewWeek,month:viewMonth,cmp:viewCompare,fixed:viewFixed,debt:viewDebts,goal:viewGoals,notes:window.viewNotes,more:viewMore}[tab];
  $('#app').innerHTML=v(c);ROLLMEMO=null;
  const open=tab==='more',mb=$('#morebtn');
  mb.classList.toggle('on',open);mb.setAttribute('aria-expanded',open);mb.querySelector('em').textContent=open?'رجوع':'المزيد';
  document.body.classList.toggle('sub',tab!=='home');
  if(!remindShown&&!WEL&&!LOCKED&&!LOADING){remindShown=true;const n=fixedAlerts();if(n.length)setTimeout(()=>toast('🔔 عندك '+n.length+' مصروف ثابت محتاج انتباه'),400)}
  if(!WEL&&!welcomed&&!S.profile.name&&!LOCKED&&!LOADING){welcomed=true;profileForm(true)}
  const on=$('#nav .on');if(on&&on.offsetParent)on.scrollIntoView({block:'nearest',inline:'nearest'});
}
// D = اليوم المختار، وفاضي معناه "النهاردة" حتى لو التاريخ اتغير والتطبيق مفتوح
function setDay(d){D=d===todayStr()?null:d;M=mOf(d);render()}

/* ========== فتح وقفل المزيد ========== */
let back={tab:'home',y:0};
const calm=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function slide(el,from,delay){if(!calm()&&el.animate)el.animate([{opacity:0,transform:`translateX(${from}px)`},{opacity:1,transform:'none'}],{duration:280,delay:delay||0,easing:'cubic-bezier(.2,.7,.3,1)',fill:'backwards'})}
function toggleMore(){
  if(tab!=='more'){
    back={tab,y:scrollY};tab='more';render();scrollTo(0,0);
    // الزرار على الشمال، فالكروت بتدخل من الشمال ورا بعض
    [...$('#app').children].forEach((el,i)=>slide(el,-70,i*55));
  }else{
    tab=back.tab;render();scrollTo(0,back.y);slide($('#app'),50);
  }
}

/* ========== تذكير المصاريف الثابتة ========== */
function fixedAlerts(){
  const today=todayStr(),m=CURM;
  const paid=new Set(S.expenses.filter(e=>e.fid&&mOf(e.date)===m).map(e=>e.fid));
  return S.fixed.filter(f=>f.start<=m&&(!f.end||f.end>=m)&&!paid.has(f.id)).map(f=>{
    const due=mDay(m,f.day),diff=daysBetween(today,due);
    return{f,due,diff,st:diff<0?'late':diff<=3?'soon':'ok'};
  }).filter(x=>x.st!=='ok'&&!(x.f.auto&&(x.f.autoFrom||'')<=m&&x.diff>=0)).sort((a,b)=>a.diff-b.diff);
}
function alertCard(){
  if(M!==CURM)return'';
  const a=fixedAlerts();if(!a.length)return'';
  const late=a.some(x=>x.st==='late');
  return`<div class="call ${late?'red':''}"><b>${late?'⏰ عندك مصاريف ثابتة متأخرة':'🔔 مصاريف ثابتة قربت'}</b>${a.map(x=>{const k=catOf(x.f.cat);return`<div class="item"><span>${k.icon} ${esc(x.f.name)} <span style="opacity:.8">— ${x.diff<0?'اتأخر '+(-x.diff)+' يوم':x.diff===0?'النهاردة':'بعد '+x.diff+' يوم'}</span></span><span class="row"><b>${fmt(x.f.amount)}</b><button class="btn sm" data-act="payFixed" data-id="${x.f.id}">دفعت</button></span></div>`}).join('')}</div>`;
}

/* ========== البحث والفلتر المتقدم ========== */
function qRes(){
  const mf=mFirst(M),ml=mLast(M),txt=Q.text.trim().toLowerCase(),mn=parseFloat(Q.min),mx=parseFloat(Q.max),wide=Q.all||Q.from||Q.to;
  const l=S.expenses.filter(e=>{
    if(!Q.fixed&&e.fid)return false;
    if(wide){if(Q.from&&e.date<Q.from)return false;if(Q.to&&e.date>Q.to)return false}
    else if(e.date<mf||e.date>ml)return false;
    if(filterCat!=='all'&&e.cat!==filterCat)return false;
    if(mn>=0&&e.amount<mn)return false;
    if(mx>=0&&e.amount>mx)return false;
    if(txt&&!((e.note||'')+' '+catOf(e.cat).name).toLowerCase().includes(txt))return false;
    return true}).sort((a,b)=>b.date.localeCompare(a.date));
  const cap=l.slice(0,200);
  let h=`<div class="row between" style="margin:6px 0"><span class="mut">${l.length} عملية ${wide?'(كل الفترة)':'(الشهر ده)'}</span><b>${money(sum(l,'amount'))}</b></div>`,pd='';
  cap.forEach(x=>{if(x.date!==pd){pd=x.date;h+=`<div class="mut" style="margin-top:8px">${dayName(x.date)} ${shortD(x.date)} ${x.date.slice(0,4)}</div>`}h+=expRow(x)});
  if(!l.length)h+='<div class="mut">مفيش نتايج.</div>';
  else if(l.length>cap.length)h+='<div class="mut" style="margin-top:8px">معروض أول 200 نتيجة بس، ضيّق البحث.</div>';
  return h;
}

/* ========== رسوم الشهر الإضافية ========== */
function monthCharts(list,dim,passed){
  let h='';const today=todayStr(),ds=mDates(M);
  if(list.length){
    const upto=passed>0?passed:dim;let run=0;const pts=[];
    for(let i=1;i<=upto;i++){const d=ds[i-1];run+=sum(list.filter(e=>e.date===d),'amount');pts.push(run)}
    if(pts.length>1)h+=`<div class="card"><h3>📈 تراكم الصرف خلال الشهر</h3>${line(pts,[shortD(ds[0]),shortD(ds[upto-1])])}<div class="mut">كل نقطة = إجمالي اللي صرفته لحد اليوم ده (مصاريف يومية بس).</div></div>`;
    const ord=[6,0,1,2,3,4,5],tot=Array(7).fill(0),cnt=Array(7).fill(0);
    for(let i=1;i<=upto;i++)cnt[toD(ds[i-1]).getDay()]++;
    list.forEach(e=>{if(e.date<=today)tot[toD(e.date).getDay()]+=e.amount});
    const av=ord.map(i=>cnt[i]?tot[i]/cnt[i]:0),mxI=av.indexOf(Math.max(...av));
    h+=`<div class="card"><h3>📆 متوسط الصرف حسب يوم الأسبوع</h3>${bars(ord.map((i,j)=>({l:WD[i],v:[av[j]]})),['#0f766e'])}<div class="mut">${av[mxI]>0?`أغلى يوم عندك: <b>${WD[ord[mxI]]}</b> بمتوسط ${moneyA(av[mxI])}.`:''}</div></div>`;
    const top=list.slice().sort((a,b)=>b.amount-a.amount).slice(0,5);
    h+=`<div class="card long"><h3>🏆 أكبر 5 مصاريف</h3>${top.map((x,i)=>`<div class="mut" style="margin-top:6px">#${i+1} • ${dayName(x.date)} ${shortD(x.date)}</div>${expRow(x)}`).join('')}</div>`;
  }
  const t12=Array.from({length:12},(_,i)=>{const m=addM(M,i-11);return sum(S.expenses.filter(e=>!e.fid&&mOf(e.date)===m),'amount')});
  if(t12.some(v=>v>0))h+=`<div class="card"><h3>📉 اتجاه الصرف اليومي آخر 12 شهر</h3>${line(t12,[mName(addM(M,-11)),mName(M)])}</div>`;
  return h;
}

/* ========== التقرير الشهري المنسّق (للطباعة / PDF) ========== */
function buildReport(){
  const c=calc(M),dim=mLen(M),first=mFirst(M),last=mLast(M),today=todayStr();
  const list=daily(first,last),tot=sum(list,'amount'),fixedPaid=c.spent-tot;
  const passed=mPassed(M);
  const avg=passed?sum(list.filter(e=>e.date<=today),'amount')/passed:0;
  const mAll=S.expenses.filter(e=>mOf(e.date)===M),cats=byCatOf(mAll),all=c.spent||1;
  const weeks=[];for(let w=weekStart(first);w<=last;w=addD(w,7)){const a=w<first?first:w,e=addD(w,6),b=e>last?last:e;weeks.push({a,b,t:sum(list.filter(x=>x.date>=a&&x.date<=b),'amount')})}
  const top=mAll.slice().sort((a,b)=>b.amount-a.amount).slice(0,10);
  const pm=addM(M,-1),pc=sum(S.expenses.filter(e=>mOf(e.date)===pm),'amount'),dif=c.spent-pc;
  const K=(l,v,col)=>`<div><small>${l}</small><b${col?` style="color:${col}"`:''}>${v}</b></div>`;
  const nm=(S.profile&&S.profile.name)||'';
  const cmp=pc?(Math.round(dif)===0?'نفس مصاريف '+mName(pm)+' تقريباً':'المصاريف '+(dif>0?'أكتر':'أقل')+' من '+mName(pm)+' بـ '+money(Math.abs(dif))+' ('+Math.round(Math.abs(dif)/pc*100)+'%)'):'';
  const inc=S.income.filter(x=>incM(x)===M);
  let h=`<div class="rp-h"><div><h1>تقرير ${mName(M)}</h1><small>${esc(nm)}</small></div><small>مدير ميزانيتي</small></div>
  <div class="rp-k">${K('الدخل',c.income?money(c.income):'—')}${K('إجمالي المصروفات',money(c.spent))}${K('مصاريف يومية',money(tot))}${K('مصاريف ثابتة اتدفعت',money(fixedPaid))}${K('سداد ديون',money(c.debtPaid))}${K('ادخار',money(c.saveNow))}${K('متوسط اليوم',moneyA(avg))}${K('الفاضل فعلاً',c.income?money(c.cash):'—',c.income&&c.cash<0?'#dc2626':'#16a34a')}${K('الفاضل بعد التزامات الشهر',c.income?money(c.free):'—',c.income&&c.free<0?'#dc2626':'#16a34a')}</div>${cmp?`<p>⚖️ ${cmp}.</p>`:''}`;
  if(inc.length)h+=`<section><h3>الدخل</h3><table><tbody>${inc.map(x=>`<tr><td>${esc(x.label)}</td><td class="n">${fmt(x.amount)}</td></tr>`).join('')}</tbody></table></section>`;
  h+=`<section><h3>المصاريف حسب النوع</h3>${cats.length?`<table><thead><tr><th>النوع</th><th class="n">المبلغ</th><th class="n">النسبة</th><th class="n">الحد الشهري</th><th></th></tr></thead><tbody>${cats.map(k=>`<tr><td>${k.icon} ${esc(k.name)}</td><td class="n">${fmt(k.v)}</td><td class="n">${Math.round(k.v/all*100)}%</td><td class="n" ${k.limit&&k.v>limOf(k)?'style="color:#dc2626;font-weight:bold"':''}>${k.limit?fmt(limOf(k)):'—'}</td><td><div class="rp-b"><i style="width:${k.v/all*100}%;background:${k.color}"></i></div></td></tr>`).join('')}</tbody><tfoot><tr><td><b>الإجمالي</b></td><td class="n"><b>${fmt(c.spent)}</b></td><td></td><td></td><td></td></tr></tfoot></table>`:'<div>مفيش مصاريف.</div>'}</section>`;
  h+=`<section><h3>ملخص الأسابيع (يومية)</h3><table><thead><tr><th>الأسبوع</th><th class="n">الإجمالي</th></tr></thead><tbody>${weeks.map((w,i)=>`<tr><td>الأسبوع ${i+1} (${+w.a.slice(8)} - ${+w.b.slice(8)})</td><td class="n">${fmt(w.t)}</td></tr>`).join('')}</tbody></table></section>`;
  if(top.length)h+=`<section><h3>أكبر 10 مصاريف</h3><table><thead><tr><th>التاريخ</th><th>النوع</th><th>التفاصيل</th><th class="n">المبلغ</th></tr></thead><tbody>${top.map(x=>{const k=catOf(x.cat);return`<tr><td>${shortD(x.date)}</td><td>${k.icon} ${esc(k.name)}</td><td>${esc(x.note||'')}${x.fid?' (ثابت)':''}</td><td class="n">${fmt(x.amount)}</td></tr>`}).join('')}</tbody></table></section>`;
  if(c.fixedList.length)h+=`<section><h3>المصاريف الثابتة</h3><table><thead><tr><th>البند</th><th class="n">المبلغ</th><th>الحالة</th></tr></thead><tbody>${c.fixedList.map(x=>`<tr><td>${esc(x.f.name)}</td><td class="n">${fmt(x.f.amount)}</td><td>${x.paid?'✅ اتدفع':'⏳ لسه'}</td></tr>`).join('')}</tbody></table></section>`;
  if(c.debts.length)h+=`<section><h3>الديون</h3><table><thead><tr><th>الدين</th><th class="n">الإجمالي</th><th class="n">اتسدد</th><th class="n">المتبقي</th><th class="n">دفعت الشهر ده</th></tr></thead><tbody>${c.debts.map(x=>`<tr><td>${esc(x.d.title)}</td><td class="n">${fmt(x.total)}</td><td class="n">${fmt(x.paid)}</td><td class="n">${fmt(x.remaining)}</td><td class="n">${fmt(x.now)}</td></tr>`).join('')}</tbody></table></section>`;
  if(c.goals.length)h+=`<section><h3>المدخرات</h3><table><thead><tr><th>الهدف</th><th class="n">المستهدف</th><th class="n">اتحوّش</th><th class="n">النسبة</th><th class="n">حوّشت الشهر ده</th></tr></thead><tbody>${c.goals.map(x=>`<tr><td>${x.g.icon} ${esc(x.g.name)}</td><td class="n">${fmt(x.g.target)}</td><td class="n">${fmt(x.saved)}</td><td class="n">${Math.round(x.pct)}%</td><td class="n">${fmt(x.now)}</td></tr>`).join('')}</tbody></table></section>`;
  h+=`<div class="rp-f">تم إنشاء التقرير ${new Date().toLocaleDateString('ar-EG-u-nu-latn')} • Design by Eng_Sherif El Mokhtar</div>`;
  $('#rpt').innerHTML=h;
}

/* ========== كروت قابلة للطي (بتفتكر حالتها) ========== */
let UI={};try{UI=JSON.parse(localStorage.getItem('masrofi_ui')||'{}')||{}}catch(e){UI={}}
const saveUI=()=>{try{localStorage.setItem('masrofi_ui',JSON.stringify(UI))}catch(e){}};
const foldOpen=(id,def)=>UI[id]===undefined?!!def:!!UI[id];
function foldCard(id,title,body,o){o=o||{};const open=!!o.force||foldOpen(id,o.def);
  return`<div class="card fold ${open?'open':''} ${o.cls||''}" data-fold="${id}"><button type="button" class="fold-h" data-act="fold" data-id="${id}" aria-expanded="${open}"><span class="ft">${title}</span>${o.sum?`<span class="sum">${o.sum}</span>`:''}<span class="chv2" aria-hidden="true">▾</span></button><div class="fold-b" ${open?'':'hidden'}>${body}</div></div>`}

/* ========== أدوات الإدخال السريع ========== */
const fmt2=fmt;
function normAr(s){return String(s||'').toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))}
// الفاصلة: «1,250» و«1,250,000» آلاف، و«12,50» و«12,5» كسور
function cleanNum(t){
  t=t.replace(/،/g,',');
  if(/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t))return t.replace(/,/g,'');
  if(/^\d+,\d{1,2}$/.test(t)||/^0,\d+$/.test(t))return t.replace(',','.');
  if(/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t))return t.replace(/\./g,'').replace(',','.');
  return t;
}
// آلة حاسبة آمنة (من غير eval): 25+30*2 → 85
function calcVal(t){
  t=String(t||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/[−–—]/g,'-').replace(/٫/g,'.').replace(/\s+/g,'').replace(/[\d][\d.,،]*\d/g,cleanNum).replace(/[،,]/g,'');
  if(!t||!/^[0-9+\-*\/().]+$/.test(t))return NaN;
  let i=0;
  const E=()=>{let v=T();while(t[i]==='+'||t[i]==='-'){const o=t[i++],r=T();v=o==='+'?v+r:v-r}return v};
  const T=()=>{let v=F();while(t[i]==='*'||t[i]==='/'){const o=t[i++],r=F();v=o==='*'?v*r:v/r}return v};
  const F=()=>{if(t[i]==='-'){i++;return -F()}if(t[i]==='+'){i++;return F()}if(t[i]==='('){i++;const v=E();if(t[i]!==')')throw 0;i++;return v}const m=/^(?:\d+\.?\d*|\.\d+)/.exec(t.slice(i));if(!m)throw 0;i+=m[0].length;return parseFloat(m[0])};
  try{const v=E();if(i!==t.length||!isFinite(v))return NaN;return Math.round(v*100)/100}catch(e){return NaN}
}
const KWM=[['مواصلات',['تاكسي','اوبر','كريم','ميكروباص','بنزين','مترو','اتوبيس','قطر','قطار','موقف','تذكره','توكتوك','جراج','سولار','ركنه']],['اكل',['غدا','غداء','عشا','عشاء','فطار','فطور','سحور','قهوه','شاي','سوبرماركت','بقاله','مطعم','عصير','ساندوتش','سندوتش','بيتزا','خضار','فاكهه','لحمه','فراخ','عيش','لبن','طلبات','دليفري','كافيه']],['ملابس',['هدوم','جزمه','حذاء','قميص','بنطلون','فستان','شنطه']],['فواتير',['فاتوره','فواتير','كهربا','كهرباء','مياه','ميه','غاز','انترنت','موبايل','رصيد','شحن','فودافون','اورنج']],['صحه',['دواء','دوا','صيدليه','دكتور','كشف','تحليل','تحاليل','علاج','اشعه']],['ترفيه',['سينما','لعبه','العاب','خروجه','فسحه','نتفليكس','رحله','كوره']],['تعليم',['كتاب','كورس','دروس','درس','مدرسه','جامعه']],['مناسبات',['هديه','هدايا','عيديه','فرح','مناسبه','عزا','نقوط']],['سكن',['ايجار','سكن']],['سجاير',['سجاير','سجائر','سيجاره','دخان','شيشه']]].map(x=>[normAr(x[0]),x[1].map(normAr)]);
const CURW=new Set(['جم','ج.م','جنيه','جنيها','egp','le']);
function catFromWords(words){
  const nw=words.map(normAr);
  for(let i=0;i<nw.length;i++){const w=nw[i];if(w.length<2)continue;const k=S.cats.find(k=>{const n=normAr(k.name);return n===w||n.split(' ').includes(w)||(w.length>=4&&n.includes(w))});if(k)return{cat:k.id,idx:i,byName:true}}
  for(let i=0;i<nw.length;i++){for(const x of KWM){if(x[1].includes(nw[i])){const k=S.cats.find(k=>normAr(k.name).includes(x[0]));if(k)return{cat:k.id,idx:i,byName:false}}}}
  return null;
}
// رسالة البنك → مبلغ + تاريخ + مكان
function parseSms(text){
  const raw=String(text||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/ /g,' ');
  if(!raw.trim())return{err:'الزق نص الرسالة الأول'};
  const low=normAr(raw),re=/(?:(?:egp|le|ج\.?م|جنيه)\s*([0-9][0-9,]*(?:\.[0-9]+)?)|([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:egp|le|ج\.?م|جنيه)|(?:مبلغ|قيمه|amount)\s*:?\s*([0-9][0-9,]*(?:\.[0-9]+)?))/gi;
  let amount=null,m;
  while((m=re.exec(low))){const v=parseFloat((m[1]||m[2]||m[3]).replace(/,/g,'')),ctx=low.slice(Math.max(0,m.index-18),m.index);if(/(رصيد|balance|avail|المتاح)/.test(ctx))continue;if(v>0){amount=v;break}}
  if(!amount)return{err:'معرفتش ألاقي مبلغ في الرسالة'};
  let date='',d=raw.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if(d)date=d[1]+'-'+pad(+d[2])+'-'+pad(+d[3]);
  else{d=raw.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);if(d){let y=+d[3];if(y<100)y+=2000;const dn=+d[1],mo=+d[2];if(mo>=1&&mo<=12&&dn>=1&&dn<=31)date=y+'-'+pad(mo)+'-'+pad(dn)}}
  if(date&&isNaN(toD(date).getTime()))date='';
  let note='';const mm=raw.match(/(?:\bat\b|لدى|لدي|عند|merchant[:\s]+)\s*([^\n.,;|]{2,40})/i);
  if(mm)note=mm[1].replace(/\s+(?:on|at|في|بتاريخ|date|using|card|بطاقة|بطاقه|رصيد|balance|egp)(?=\s|$).*$/i,'').trim().slice(0,40);
  const r=catFromWords((note+' '+raw).split(/[^A-Za-z؀-ۿ0-9]+/).filter(Boolean));
  return{amount,date,note,cat:r?r.cat:null,income:/(ايداع|credited|received|deposit|وارد|استلام)/.test(low)};
}

/* ========== ملاحظات ذكية + توقع آخر الشهر ========== */
function smartInsights(c){
  const out=[],first=mFirst(M),dim=mLen(M);
  const passed=mPassed(M);
  if(passed<3)return out;
  const pm=addM(M,-1),pdim=mLen(pm),upto=Math.min(passed,pdim);
  const cur=daily(first,addD(first,passed-1)),prev=daily(mFirst(pm),addD(mFirst(pm),upto-1));
  if(!cur.length)return out;
  const cc=byCatOf(cur),pc=byCatOf(prev),up=[],dn=[];
  cc.forEach(k=>{const p=(pc.find(x=>x.id===k.id)||{v:0}).v;if(p>0&&k.v>=100){const r=(k.v-p)/p;if(r>=.2)up.push([r,`📈 صرفت في ${k.icon} ${esc(k.name)} أكتر ${Math.round(r*100)}% من نفس الفترة الشهر اللي فات (${fmt(k.v)} مقابل ${fmt(p)}).`]);else if(r<=-.2)dn.push([-r,`📉 وفّرت في ${k.icon} ${esc(k.name)} حوالي ${Math.round(-r*100)}% عن نفس الفترة الشهر اللي فات.`])}});
  up.sort((a,b)=>b[0]-a[0]).slice(0,2).forEach(x=>out.push(x[1]));dn.sort((a,b)=>b[0]-a[0]).slice(0,1).forEach(x=>out.push(x[1]));
  const tot=sum(cur,'amount'),top=cur.reduce((a,b)=>b.amount>a.amount?b:a);
  if(cur.length>=4&&top.amount/tot>=.25)out.push(`💸 أكبر مصروف (${fmt(top.amount)}${top.note?' - '+esc(top.note):''}) لوحده بيمثّل ${Math.round(top.amount/tot*100)}% من مصاريفك اليومية.`);
  const small=cur.filter(e=>e.amount<=50),sm=sum(small,'amount');
  if(small.length>=8&&sm/tot>=.2)out.push(`🪙 ${small.length} مصروف صغير (50 أو أقل) جمعوا ${money(sm)} (${Math.round(sm/tot*100)}%). الصغير بيتراكم.`);
  if(passed>=10){const w=Array(7).fill(0);cur.forEach(e=>w[toD(e.date).getDay()]+=e.amount);const i=w.indexOf(Math.max(...w));if(w[i]/tot>=.25)out.push(`📆 أغلى يوم عندك: ${WD[i]} (${Math.round(w[i]/tot*100)}% من الصرف).`)}
  if(S.dayLimit>0){const days={};cur.forEach(e=>days[e.date]=(days[e.date]||0)+e.amount);const over=Object.keys(days).filter(k=>days[k]>S.dayLimit).length;if(over)out.push(`🚦 عدّيت حد الصرف اليومي في ${over} يوم من ${passed}.`)}
  if(M===CURM)S.cats.forEach(k=>{if(k.limit>0){const v=c.byCat[k.id]||0,pr=v/passed*dim;if(v<=limOf(k)&&pr>limOf(k))out.push(`⏳ على الوتيرة دي هتعدّي حد ${k.icon} ${esc(k.name)} (${fmt(limOf(k))}) قبل آخر الشهر — المتوقع ${fmtA(pr)}.`)}});
  return out.slice(0,6);
}
function forecastCard(c){
  if(M!==CURM||!(c.income>0))return'';
  const t=todayStr(),dnow=mPassed(M),dim=mLen(M),rem=dim-dnow,dl=sum(daily(mFirst(M),t),'amount');
  if(rem<=0||dnow<3||dl<=0)return'';
  const avg=dl/dnow,end=c.free-avg*rem,spendEnd=dl+avg*rem;
  let msg;
  if(end>=0)msg=`لو كملت بنفس الوتيرة (${moneyA(avg)} في اليوم) هتخلص الشهر بفاضل حوالي <b>${moneyA(end)}</b> ✅`;
  else{const dz=c.free>0?Math.floor(c.free/avg):0;msg=`لو كملت بنفس الوتيرة هتعدّي دخلك بحوالي <b>${moneyA(-end)}</b> ⚠️. فلوسك الفاضلة (بعد الالتزامات) هتخلص ${dz>0?'بعد حوالي '+dz+' يوم':'دلوقتي'}.`}
  return`<div class="card"><h3>🔮 توقع آخر الشهر</h3><div class="grid"><div class="kpi"><small>متوسط اليومي لحد دلوقتي</small><b>${fmtA(avg)}</b></div><div class="kpi"><small>مصاريف يومية متوقعة للشهر</small><b>${fmtA(spendEnd)}</b></div></div><div class="${end<0?'bad':'ok'}" style="margin-top:8px">${msg}</div><div class="mut" style="margin-top:4px">الحساب بعد الالتزامات اللي لسه مطلوبة (ثابتة + ديون + ادخار).</div></div>`;
}

/* ========== المواسم (رمضان، العيد، المدارس...) ========== */
let fHN;try{fHN=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric',year:'numeric'})}catch(e){fHN=null}
function hijN(s){if(!fHN)return null;try{const o={};fHN.formatToParts(toD(s)).forEach(x=>{if(x.type==='day'||x.type==='month'||x.type==='year')o[x.type[0]]=+x.value});return o.d&&o.m?o:null}catch(e){return null}}
const SEASONS={ram:{n:'رمضان',i:'🌙',m:9,d1:1,d2:30},fitr:{n:'عيد الفطر',i:'🎉',m:10,d1:1,d2:3},adha:{n:'عيد الأضحى',i:'🐑',m:12,d1:10,d2:13},school:{n:'المدارس',i:'🎒',greg:[9,1,10,15]}};
const daysBetween=(a,b)=>Math.round((toD(b)-toD(a))/864e5);
function seasonRange(key){
  const P=SEASONS[key],t=todayStr();if(!P)return null;
  if(P.greg){let y=+t.slice(0,4);const mk=yy=>({start:yy+'-'+pad(P.greg[0])+'-'+pad(P.greg[1]),end:yy+'-'+pad(P.greg[2])+'-'+pad(P.greg[3])});let r=mk(y);if(r.end<t)r=mk(y+1);return r}
  let start=null,end=null;
  for(let i=-40;i<=420;i++){const d=addD(t,i),h=hijN(d);if(!h)return null;
    if(h.m===P.m&&h.d>=P.d1&&h.d<=P.d2){if(!start)start=d;end=d}else if(start){if(end>=t)break;start=null;end=null}}
  return start&&end>=t?{start,end}:null;
}
function seasonCalc(sn,t){
  const spent=sum(S.expenses.filter(e=>!e.fid&&e.date>=sn.start&&e.date<=sn.end&&(sn.cat==='all'||e.cat===sn.cat)),'amount');
  const st=t<sn.start?'upcoming':t>sn.end?'ended':'active',left=sn.budget-spent,daysLeft=st==='active'?daysBetween(t,sn.end)+1:0;
  return{sn,spent,st,left,pct:sn.budget?spent/sn.budget*100:0,daysLeft,toStart:st==='upcoming'?daysBetween(t,sn.start):0,sinceEnd:st==='ended'?daysBetween(sn.end,t):0,perDay:daysLeft?Math.max(0,left)/daysLeft:0};
}
function seasonCard(){
  if(M!==CURM)return'';
  const t=todayStr();let h='';
  S.seasons.forEach(sn=>{const c=seasonCalc(sn,t);if(c.st==='ended'&&c.sinceEnd>3)return;if(c.st==='upcoming'&&c.toStart>45)return;
    const col=c.pct>100?'var(--bad)':c.pct>=80?'var(--warn)':'var(--ok)';
    h+=`<div class="card"><div class="row between"><h3 style="margin:0">${sn.icon} ${esc(sn.name)}</h3><span class="mut">${shortD(sn.start)} ← ${shortD(sn.end)}</span></div><div style="margin:10px 0 4px">${prog(c.pct,col)}</div><div class="row between mut"><span>صرفت ${money(c.spent)} من ${money(sn.budget)}</span><b class="${c.left<0?'bad':'ok'}">${c.left<0?'عدّيت بـ '+money(-c.left):'فاضل '+money(c.left)}</b></div><div class="mut" style="margin-top:4px">${c.st==='active'?`باقي ${c.daysLeft} يوم${c.left>0?' — تقدر تصرف حوالي '+moneyA(c.perDay)+' في اليوم':''}`:c.st==='upcoming'?`يبدأ بعد ${c.toStart} يوم`:'الموسم خلص'}</div></div>`});
  const r=seasonRange('ram');
  if(r){const n=daysBetween(t,r.start);if(n<=30&&!S.seasons.some(x=>x.key==='ram'&&x.start===r.start)&&UI.noRam!==r.start)
    h+=`<div class="call">🌙 رمضان ${n>0?'قرّب (بعد '+n+' يوم)':'شغّال'}. عايز تحدد ميزانية له وتتابع صرفه لوحده؟<div class="row" style="margin-top:8px"><button class="btn sm" data-act="addSeason" data-id="ram">حدد ميزانية رمضان</button><button class="btn sm sec" data-act="hideNudge" data-id="${r.start}">مش دلوقتي</button></div></div>`}
  return h;
}
function seasonsCard(){
  const t=todayStr();
  return`<div class="card"><div class="row between"><h3 style="margin:0">🌙 المواسم والمناسبات</h3><button class="btn sm" data-act="addSeason">+ موسم</button></div><div class="mut" style="margin:6px 0">ميزانية لرمضان أو العيد أو المدارس، وبتتحسب لوحدها من مصاريفك في الفترة دي (التواريخ الهجرية تقريبية ممكن تختلف يوم).</div>${S.seasons.length?S.seasons.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(sn=>{const c=seasonCalc(sn,t);return`<div class="item"><span>${sn.icon} <b>${esc(sn.name)}</b><br><span class="mut">${shortD(sn.start)} ← ${shortD(sn.end)} ${sn.start.slice(0,4)} • ${fmt(c.spent)} / ${fmt(sn.budget)}</span></span><span class="row"><button class="btn sec sm" data-act="editSeason" data-id="${sn.id}">✎</button><button class="btn bad sm" data-act="delSeason" data-id="${sn.id}">✕</button></span></div>`}).join(''):'<div class="mut">لسه مفيش مواسم.</div>'}</div>`;
}
function seasonForm(sn,presetKey){
  openForm(sn?'تعديل الموسم':'موسم جديد',[
    {k:'key',l:'النوع',t:'select',opts:[['ram','🌙 رمضان'],['fitr','🎉 عيد الفطر'],['adha','🐑 عيد الأضحى'],['school','🎒 المدارس'],['custom','✏️ موسم مخصص']],v:sn?sn.key:(presetKey||'ram')},
    {k:'name',l:'الاسم (اختياري)',v:sn?sn.name:'',req:false},
    {k:'budget',l:'الميزانية ('+CUR+')',t:'number',v:sn?sn.budget:''},
    {k:'cat',l:'يحسب أي مصاريف؟',t:'select',opts:[['all','كل الأنواع']].concat(S.cats.map(k=>[k.id,k.icon+' '+k.name])),v:sn?sn.cat:'all'},
    {k:'start',l:'من تاريخ (للموسم المخصص بس)',t:'date',v:sn&&sn.key==='custom'?sn.start:'',req:false},
    {k:'end',l:'لحد تاريخ (للموسم المخصص بس)',t:'date',v:sn&&sn.key==='custom'?sn.end:'',req:false}
  ],o=>{
    if(!(o.budget>0)){toast('اكتب الميزانية');return}
    let start,end,icon='🎯',name=(o.name||'').trim();
    if(o.key==='custom'){if(!o.start||!o.end||o.end<o.start){toast('حدد تاريخ البداية والنهاية صح');return}start=o.start;end=o.end;name=name||'موسم مخصص'}
    else if(sn&&sn.key===o.key){start=sn.start;end=sn.end;icon=sn.icon;name=name||sn.name}
    else{const r=seasonRange(o.key);if(!r){toast('معرفتش أحسب تواريخ الموسم، اختار مخصص');return}start=r.start;end=r.end;icon=SEASONS[o.key].i;name=name||SEASONS[o.key].n}
    const rec={id:sn?sn.id:uid(),key:o.key,name,icon,budget:o.budget,start,end,cat:o.cat};
    if(sn)Object.assign(sn,rec);else S.seasons.push(rec);
    save();render();
  });
}

/* ========== المظهر + تذكير النسخ الاحتياطي + قفل PIN ========== */
function themeCard(){
  let t='auto';try{t=localStorage.getItem('masrofi_theme')||'auto'}catch(e){}
  return`<div class="card"><h3>🎨 المظهر</h3><div class="seg" style="margin:0">${[['auto','تلقائي'],['light','☀️ فاتح'],['dark','🌙 داكن']].map(x=>`<button type="button" class="${t===x[0]?'on':''}" aria-pressed="${t===x[0]}" data-act="theme" data-id="${x[0]}">${x[1]}</button>`).join('')}</div></div>`;
}
const BAKKEY='masrofi_lastbak',BAKSN='masrofi_baksnooze',BAKFIRST='masrofi_first';
function markBackup(){try{localStorage.setItem(BAKKEY,String(Date.now()));localStorage.removeItem(BAKSN)}catch(e){}}
function bakInfo(){try{return{last:+localStorage.getItem(BAKKEY)||0,snooze:+localStorage.getItem(BAKSN)||0,first:+localStorage.getItem(BAKFIRST)||0}}catch(e){return{last:0,snooze:0,first:0}}}
function bakLabel(){const b=bakInfo();return b.last?'آخر نسخة احتياطية: '+new Date(b.last).toLocaleDateString('ar-EG-u-nu-latn'):'لسه مأخدتش نسخة احتياطية.'}
function bakCard(){
  if(M!==CURM||syncState==='cloud'||S.expenses.length<5)return'';
  const b=bakInfo(),now=Date.now(),base=b.last||b.first;
  if(!base){try{localStorage.setItem(BAKFIRST,String(now))}catch(e){}return''}
  if(now-base<(b.last?7:3)*864e5||now<b.snooze)return'';
  const days=Math.floor((now-base)/864e5);
  return`<div class="call"><b>💾 ${b.last?'آخر نسخة احتياطية من '+days+' يوم':'لسه مأخدتش نسخة احتياطية'}</b><div style="margin-top:2px;opacity:.85">لو مسحت بيانات المتصفح أو غيّرت الموبايل هتخسر بياناتك.</div><div class="row" style="margin-top:8px"><button class="btn sm" data-act="export">خد نسخة الآن</button><button class="btn sm sec" data-act="snoozeBak">فكّرني بعد أسبوع</button></div></div>`;
}
// قفل PIN: قفل شاشة على الجهاز ده بس (مش تشفير)
const PINKEY='masrofi_pin';
const pinCfg=()=>{try{return JSON.parse(localStorage.getItem(PINKEY)||'null')}catch(e){return null}};
async function pinHash(pin,saltB64){const km=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unb64(saltB64),iterations:150000,hash:'SHA-256'},km,256))}
const numIn=()=>$('#dform').querySelectorAll('input[type="password"]').forEach(i=>{i.inputMode='numeric';i.maxLength=6;i.autocomplete='off'});
function verifyPin(cb){openForm('اكتب الـ PIN الحالي',[{k:'pin',l:'PIN',t:'password'}],async o=>{const c=pinCfg();if(c&&await pinHash(o.pin,c.salt)===c.hash)cb();else toast('الـ PIN غلط')});numIn()}
function pinCard(){
  if(!hasCrypto())return'';
  const c=pinCfg();
  return`<div class="card"><h3>🔢 قفل التطبيق بـ PIN</h3>${c?`<div class="mut" style="margin-bottom:8px">✅ مفعّل. بيتطلب الـ PIN لما تفتح التطبيق وبعد الخروج منه حسب الإعداد.</div><label for="pinAuto">يتقفل تاني</label><select id="pinAuto">${[[0,'أول ما تخرج من التطبيق'],[1,'بعد دقيقة'],[5,'بعد 5 دقايق'],[15,'بعد 15 دقيقة']].map(x=>`<option value="${x[0]}" ${+c.auto===x[0]?'selected':''}>${x[1]}</option>`).join('')}</select><div class="row wrapx" style="margin-top:10px"><button class="btn sm" data-act="lockPin">🔒 قفل الآن</button><button class="btn sec sm" data-act="changePin">تغيير الـ PIN</button><button class="btn bad sm" data-act="removePin">إلغاء</button></div>`:`<div class="mut" style="margin-bottom:8px">رقم من 4 لـ 6 أرقام يمنع أي حد يفتح التطبيق لو معاه موبايلك. ده قفل شاشة بس مش تشفير، ولو عايز بياناتك نفسها تتشفّر استخدم "كلمة سر" في الأمان.</div><button class="btn" data-act="setPin">تفعيل PIN</button>`}</div>`;
}
let pinBuf='',pinFails=0,pinWait=0,hiddenAt=0,pinOpen=false;
function paintPin(msg){const c=pinCfg(),n=c?c.len:4;$('#pinlock').innerHTML=`<div class="lockbox"><div style="font-size:42px">🔢</div><div class="pdots" aria-label="${pinBuf.length} من ${n}">${'●'.repeat(pinBuf.length)}${'○'.repeat(n-pinBuf.length)}</div><div class="bad" role="alert" style="min-height:22px;font-size:13px">${msg||''}</div><div class="pad">${[1,2,3,4,5,6,7,8,9].map(d=>`<button type="button" data-pk="${d}">${d}</button>`).join('')}<button type="button" data-pk="x" aria-label="مسح">⌫</button><button type="button" data-pk="0">0</button><button type="button" data-pk="f" style="font-size:13px">نسيت؟</button></div></div>`}
function showPin(){if(!hasCrypto()||!pinCfg())return;pinOpen=true;pinBuf='';$('#pinlock').hidden=false;paintPin('')}
async function pinKey(k){
  const c=pinCfg();if(!pinOpen||!c)return;
  if(Date.now()<pinWait){paintPin('استنى '+Math.ceil((pinWait-Date.now())/1000)+' ثانية');return}
  if(k==='f'){askC('نسيت الـ PIN؟ الحل الوحيد إننا نمسح بيانات الجهاز ده (لو معاك نسخة احتياطية أو حساب متزامن هترجع منهم). متأكد؟',()=>{try{localStorage.removeItem(KEY);localStorage.removeItem(KEY+'_ts');localStorage.removeItem(PINKEY)}catch(e){}location.reload()},'نعم، امسح بيانات الجهاز');return}
  if(k==='x')pinBuf=pinBuf.slice(0,-1);else if(pinBuf.length<c.len)pinBuf+=k;
  paintPin('');
  if(pinBuf.length===c.len){
    const ok=(await pinHash(pinBuf,c.salt))===c.hash;
    if(ok){pinOpen=false;pinFails=0;pinBuf='';$('#pinlock').hidden=true;$('#pinlock').innerHTML=''}
    else{pinBuf='';if(++pinFails>=5){pinWait=Date.now()+30000;pinFails=0;paintPin('محاولات كتير، استنى 30 ثانية')}else paintPin('الـ PIN غلط')}
  }
}

/* ========== الأحداث ========== */
/* ========== الآلة الحاسبة العلمية: المحرك (في "المزيد" بس) ========== */
class CErr extends Error{constructor(t){super(t);this.type=t}}
const CM=()=>{throw new CErr('math')},CS=()=>{throw new CErr('syntax')};
const CVARS=new Set(['A','B','C','D','E','F','X','Y','M']);
const CFUN=new Set(['sin(','cos(','tan(','asin(','acos(','atan(','sinh(','cosh(','tanh(','asinh(','acosh(','atanh(','log(','ln(','√(','∛(','Abs(','Int(','Intg(','Rnd(','Pol(','Rec(','GCD(','LCM(','RanInt(','∫(','d/dx(','Σ(']);
const cchk=v=>{if(!isFinite(v)||Math.abs(v)>=1e100)CM();return v};
const cRad=(x,u)=>u==='D'?x*Math.PI/180:u==='G'?x*Math.PI/200:x;
const cFromRad=(r,u)=>u==='D'?r*180/Math.PI:u==='G'?r*200/Math.PI:r;
const cSnap=(v,r)=>(Math.abs(v)<1e-15&&Math.abs(r)>1e-10)?0:v;
function cTrig(fn,x,u){
  const full=u==='D'?360:u==='G'?400:0,q4=u==='D'?90:u==='G'?100:0;
  if(q4){const m=((x%full)+full)%full;if(Number.isInteger(m/q4)){const q=m/q4;
    if(fn==='sin')return[0,1,0,-1][q];if(fn==='cos')return[1,0,-1,0][q];
    if(q===1||q===3)CM();return 0}}
  const r=cRad(x,u);let v;
  if(fn==='sin')v=Math.sin(r);else if(fn==='cos')v=Math.cos(r);else{if(Math.abs(Math.cos(r))<1e-15)CM();v=Math.tan(r)}
  return cSnap(v,r);
}
function cPow(a,b){
  if(a===0&&b<=0)CM();
  if(a<0&&!Number.isInteger(b)){const r=1/b;if(Number.isInteger(r)&&Math.abs(r%2)===1)return cchk(-Math.pow(-a,b));CM()}
  return cchk(Math.pow(a,b));
}
function cRoot(n,x){if(n===0)CM();if(x<0){if(Number.isInteger(n)&&Math.abs(n%2)===1)return cchk(-Math.pow(-x,1/n));CM()}return cchk(Math.pow(x,1/n))}
function cFact(n){if(!Number.isInteger(n)||n<0||n>69)CM();let r=1;for(let i=2;i<=n;i++)r*=i;return r}
function cNpr(n,r){if(!Number.isInteger(n)||!Number.isInteger(r)||n<0||r<0||r>n||n>=1e10)CM();let p=1n;for(let i=0;i<r;i++)p*=BigInt(n-i);return cchk(Number(p))}
function cNcr(n,r){if(!Number.isInteger(n)||!Number.isInteger(r)||n<0||r<0||r>n||n>=1e10)CM();r=Math.min(r,n-r);let p=1n;for(let i=0;i<r;i++){p=p*BigInt(n-i)/BigInt(i+1)}return cchk(Number(p))}
function cGcd(a,b){if(!Number.isInteger(a)||!Number.isInteger(b)||Math.abs(a)>=1e10||Math.abs(b)>=1e10)CM();a=Math.abs(a);b=Math.abs(b);while(b){const t=a%b;a=b;b=t}return a}
function cLcm(a,b){const g=cGcd(a,b);if(g===0)return 0;return cchk(Math.abs(a/g*b))}
function cLog(b,x){if(b===undefined){if(x<=0)CM();return Math.log10(x)}if(b<=0||b===1||x<=0)CM();return Math.log(x)/Math.log(b)}
const cTrunc=x=>x<0?Math.ceil(x):Math.floor(x);
function cInt(f,a,b,e){
  if(a===b)return 0;let sg=1;if(a>b){const t=a;a=b;b=t;sg=-1}
  const old=e.vars.X;let n=0;
  const g=x=>{if(++n>400000)CM();e.vars.X=x;return f(e)};
  const asr=(a,b,fa,fm,fb,whole,eps,d)=>{const m=(a+b)/2,l=(a+m)/2,r=(m+b)/2,fl=g(l),fr=g(r),L=(m-a)/6*(fa+4*fl+fm),R=(b-m)/6*(fm+4*fr+fb),dl=L+R-whole;
    if(d<=0||Math.abs(dl)<=15*eps)return L+R+dl/15;return asr(a,m,fa,fl,fm,L,eps/2,d-1)+asr(m,b,fm,fr,fb,R,eps/2,d-1)};
  try{
    const P=8,h=(b-a)/P;let tot=0;
    for(let k=0;k<P;k++){const x0=a+k*h,x1=x0+h,xm=(x0+x1)/2,fa=g(x0),fb=g(x1),fm=g(xm),w=(x1-x0)/6*(fa+4*fm+fb);tot+=asr(x0,x1,fa,fm,fb,w,1e-12*Math.max(1,Math.abs(w)),20)}
    return cchk(sg*tot);
  }finally{e.vars.X=old}
}
function cDeriv(f,a,e){
  const h=1e-3*Math.max(1,Math.abs(a)),old=e.vars.X,g=x=>{e.vars.X=x;return f(e)};
  try{return cchk((-g(a+2*h)+8*g(a+h)-8*g(a-h)+g(a-2*h))/(12*h))}finally{e.vars.X=old}
}
function cpParse(tk){
  let i=0;
  const pk=()=>tk[i];
  const isD=t=>t!==undefined&&t.length===1&&t>='0'&&t<='9';
  const startsF=t=>t!==undefined&&(isD(t)||t==='.'||t==='('||t==='π'||t==='e'||t==='Ans'||t==='PreAns'||t==='Ran#'||CVARS.has(t)||CFUN.has(t));
  function digits(){let s='';while(isD(pk())||pk()==='.')s+=tk[i++];return s}
  function numTok(){
    const s=digits();
    if(s===''||s==='.'||(s.match(/\./g)||[]).length>1)CS();
    let v=parseFloat(s);
    if(pk()==='ᴇ'){i++;let sg=1;if(pk()==='−'){sg=-1;i++}else if(pk()==='+')i++;
      const d=digits();if(d===''||d.includes('.'))CS();v=v*Math.pow(10,sg*parseInt(d,10))}
    else if(pk()==='ᶠ'){i++;const d=digits();if(d===''||d.includes('.'))CS();if(+d===0)CM();v=v/(+d)}
    else if(pk()==='⌟'){i++;const n=digits();if(n===''||n.includes('.')||pk()!=='⌟')CS();i++;const d=digits();if(d===''||d.includes('.'))CS();if(+d===0)CM();v=v+(+n)/(+d)}
    else if(pk()==='°'){i++;let d1=digits();let m=0,sec=0;if(d1!==''){m=parseFloat(d1);if(pk()==='°'){i++;const d2=digits();if(d2!==''){sec=parseFloat(d2);if(pk()==='°')i++}}}v=v+m/60+sec/3600}
    return()=>v;
  }
  function expr(){let l=term();while(pk()==='+'||pk()==='−'){const o=tk[i++],r=term(),a=l;l=o==='+'?e=>cchk(a(e)+r(e)):e=>cchk(a(e)-r(e))}return l}
  function term(){let l=comb();while(pk()==='×'||pk()==='÷'){const o=tk[i++],r=comb(),a=l;l=o==='×'?e=>cchk(a(e)*r(e)):e=>{const d=r(e);if(d===0)CM();return cchk(a(e)/d)}}return l}
  function comb(){let l=impl();while(pk()==='nPr'||pk()==='nCr'){const o=tk[i++],r=impl(),a=l;l=o==='nPr'?e=>cNpr(a(e),r(e)):e=>cNcr(a(e),r(e))}return l}
  function impl(){let l=sign();while(startsF(pk())){const r=sign(),a=l;l=e=>cchk(a(e)*r(e))}return l}
  function sign(){if(pk()==='−'){i++;const v=sign();return e=>-v(e)}if(pk()==='+'){i++;return sign()}return pw()}
  function pw(){
    let base=post();
    while(pk()==='ˣ√'){i++;const r=post(),a=base;base=e=>cRoot(a(e),r(e))}
    if(pk()==='^'){i++;const b=base,x=pwExp();return e=>cPow(b(e),x(e))}
    return base;
  }
  function pwExp(){
    if(pk()==='−'){i++;const v=pwExp();return e=>-v(e)}
    if(pk()==='+'){i++;return pwExp()}
    const b=post();
    if(pk()==='^'){i++;const c=pwExp();return e=>cPow(b(e),c(e))}
    return b;
  }
  function post(){
    let v=prim();
    for(;;){const t=pk(),a=v;
      if(t==='²'){i++;v=e=>cchk(a(e)*a(e))}
      else if(t==='³'){i++;v=e=>{const x=a(e);return cchk(x*x*x)}}
      else if(t==='⁻¹'){i++;v=e=>{const x=a(e);if(x===0)CM();return 1/x}}
      else if(t==='!'){i++;v=e=>cFact(a(e))}
      else if(t==='%'){i++;v=e=>a(e)/100}
      else if(t==='ᴰ'||t==='ᴿ'||t==='ᴳ'){i++;const from=t==='ᴰ'?'D':t==='ᴿ'?'R':'G';v=e=>cFromRad(cRad(a(e),from),e.u)}
      else break}
    return v;
  }
  function args(){const a=[expr()];while(pk()===','){i++;a.push(expr())}if(pk()===')')i++;else if(i<tk.length)CS();return a}
  function prim(){
    const t=pk();
    if(t===undefined)CS();
    if(isD(t)||t==='.')return numTok();
    if(t==='('){i++;const v=expr();if(pk()===')')i++;else if(i<tk.length)CS();return v}
    if(t==='π'){i++;return()=>Math.PI}
    if(t==='e'){i++;return()=>Math.E}
    if(t==='Ans'){i++;return e=>e.ans}
    if(t==='PreAns'){i++;return e=>e.preans}
    if(t==='Ran#'){i++;return()=>Math.floor(Math.random()*1000)/1000}
    if(CVARS.has(t)){i++;return e=>e.vars[t]}
    if(CFUN.has(t)){i++;return callFn(t,args())}
    CS();
  }
  function one(a){if(a.length!==1)CS();return a[0]}
  function callFn(n,a){
    switch(n){
      case 'sin(':case 'cos(':case 'tan(':{const f=one(a),k=n.slice(0,3);return e=>cTrig(k,f(e),e.u)}
      case 'asin(':{const f=one(a);return e=>{const x=f(e);if(Math.abs(x)>1)CM();return cFromRad(Math.asin(x),e.u)}}
      case 'acos(':{const f=one(a);return e=>{const x=f(e);if(Math.abs(x)>1)CM();return cFromRad(Math.acos(x),e.u)}}
      case 'atan(':{const f=one(a);return e=>cFromRad(Math.atan(f(e)),e.u)}
      case 'sinh(':{const f=one(a);return e=>cchk(Math.sinh(f(e)))}
      case 'cosh(':{const f=one(a);return e=>cchk(Math.cosh(f(e)))}
      case 'tanh(':{const f=one(a);return e=>Math.tanh(f(e))}
      case 'asinh(':{const f=one(a);return e=>Math.asinh(f(e))}
      case 'acosh(':{const f=one(a);return e=>{const x=f(e);if(x<1)CM();return Math.acosh(x)}}
      case 'atanh(':{const f=one(a);return e=>{const x=f(e);if(Math.abs(x)>=1)CM();return Math.atanh(x)}}
      case 'ln(':{const f=one(a);return e=>{const x=f(e);if(x<=0)CM();return Math.log(x)}}
      case 'log(':{if(a.length===1){const f=a[0];return e=>cLog(undefined,f(e))}if(a.length===2){const[b,f]=a;return e=>cLog(b(e),f(e))}CS()}
      case '√(':{const f=one(a);return e=>{const x=f(e);if(x<0)CM();return Math.sqrt(x)}}
      case '∛(':{const f=one(a);return e=>Math.cbrt(f(e))}
      case 'Abs(':{const f=one(a);return e=>Math.abs(f(e))}
      case 'Int(':{const f=one(a);return e=>cTrunc(f(e))}
      case 'Intg(':{const f=one(a);return e=>Math.floor(f(e))}
      case 'Rnd(':{const f=one(a);return e=>cRnd(f(e),e.cfg)}
      case 'GCD(':{if(a.length!==2)CS();return e=>cGcd(a[0](e),a[1](e))}
      case 'LCM(':{if(a.length!==2)CS();return e=>cLcm(a[0](e),a[1](e))}
      case 'RanInt(':{if(a.length!==2)CS();return e=>{const lo=a[0](e),hi=a[1](e);if(!Number.isInteger(lo)||!Number.isInteger(hi)||hi<lo)CM();return lo+Math.floor(Math.random()*(hi-lo+1))}}
      case 'Pol(':{if(a.length!==2)CS();return e=>{const x=a[0](e),y=a[1](e),r=Math.hypot(x,y);e.vars.X=r;e.vars.Y=cFromRad(Math.atan2(y,x),e.u);return r}}
      case 'Rec(':{if(a.length!==2)CS();return e=>{const r=a[0](e),t=a[1](e);const x=r*cTrig('cos',t,e.u),y=r*cTrig('sin',t,e.u);e.vars.X=cClean(x);e.vars.Y=cClean(y);return cClean(x)}}
      case '∫(':{if(a.length!==3)CS();const[f,lo,hi]=a;return e=>cInt(f,lo(e),hi(e),e)}
      case 'd/dx(':{if(a.length!==2)CS();const[f,pt]=a;return e=>cDeriv(f,pt(e),e)}
      case 'Σ(':{if(a.length!==3)CS();const[f,lo,hi]=a;return e=>{const s=lo(e),t=hi(e);if(!Number.isInteger(s)||!Number.isInteger(t)||t<s||t-s>1e6)CM();const old=e.vars.X;let sum=0;try{for(let k=s;k<=t;k++){e.vars.X=k;sum+=f(e)}}finally{e.vars.X=old}return cchk(sum)}}
    }
    CS();
  }
  const ast=expr();
  if(i<tk.length)CS();
  return ast;
}
const cClean=v=>Number(v.toPrecision(15));
function cRnd(x,cfg){
  if(cfg.fmt==='fix')return Number(x.toFixed(cfg.fixN));
  if(cfg.fmt==='sci')return Number(x.toExponential(cfg.sciN-1));
  return Number(x.toPrecision(10));
}
// حساب تعبير عادي (COMP)
function cpEvalTokens(tk,env){
  const ast=cpParse(tk);
  const v=ast(env);
  if(typeof v!=='number'||isNaN(v))CM();
  return cClean(cchk(v));
}
/* ---------- BASE-N ---------- */
const CBITS={DEC:32,HEX:32,OCT:32,BIN:16},CBN={DEC:10,HEX:16,OCT:8,BIN:2};
const CLOG=new Set(['and','or','xor','xnor']);
function cpEvalBase(tk,base){
  const w=CBITS[base],rad=CBN[base],max=Math.pow(2,w-1)-1,min=-Math.pow(2,w-1),mod=Math.pow(2,w);
  const wrapU=v=>{v=((v%mod)+mod)%mod;return v>max?v-mod:v};
  const rng=v=>{if(v>max||v<min)CM();return v};
  let i=0;const pk=()=>tk[i];
  const isDg=t=>t!==undefined&&t.length===1&&/[0-9A-F]/.test(t)&&parseInt(t,16)<rad;
  const toS=v=>wrapU(v);
  function lor(){let l=land();while(CLOG.has(pk())&&pk()!=='and'){const o=tk[i++],r=land(),a=l;
    l=o==='or'?toS(a|r):o==='xor'?toS(a^r):toS(~(a^r))}return l}
  function land(){let l=add();while(pk()==='and'){i++;const r=add();l=toS(l&r)}return l}
  function add(){let l=mul();while(pk()==='+'||pk()==='−'){const o=tk[i++],r=mul();l=rng(o==='+'?l+r:l-r)}return l}
  function mul(){let l=un();while(pk()==='×'||pk()==='÷'){const o=tk[i++],r=un();if(o==='×')l=rng(l*r);else{if(r===0)CM();l=rng(cTrunc(l/r))}}return l}
  function un(){if(pk()==='−'){i++;return rng(-un())}if(pk()==='Not('){i++;const v=lor();if(pk()===')')i++;else if(i<tk.length)CS();return toS(~v)}
    if(pk()==='Neg('){i++;const v=lor();if(pk()===')')i++;else if(i<tk.length)CS();return rng(-v)}
    if(pk()==='('){i++;const v=lor();if(pk()===')')i++;else if(i<tk.length)CS();return v}
    let s='';while(isDg(pk()))s+=tk[i++];
    if(s==='')CS();
    const v=parseInt(s,rad);
    if(base==='DEC'){if(v>max)CM();return v}
    if(v>=mod)CM();return wrapU(v);
  }
  const v=lor();if(i<tk.length)CS();return v;
}
const cBaseStr=(v,base)=>{const mod=Math.pow(2,CBITS[base]);if(base==='DEC')return String(v);const u=v<0?v+mod:v;let s=u.toString(CBN[base]).toUpperCase();if(base==='BIN')s=s.replace(/\B(?=(\d{4})+(?!\d))/g,' ');return s};
/* ---------- عرض الأرقام ---------- */
const CSUP={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻'};
const cSup=n=>String(n).split('').map(c=>CSUP[c]||c).join('');
function cExpand(mant,exp){ // "1.2345" , -8 → 0.000000012345
  const neg=mant[0]==='-';if(neg)mant=mant.slice(1);
  const dg=mant.replace('.','');let s;
  if(exp<0)s='0.'+'0'.repeat(-exp-1)+dg;
  else{const pt=1+exp;s=dg.length<=pt?dg+'0'.repeat(pt-dg.length):dg.slice(0,pt)+'.'+dg.slice(pt)}
  if(s.includes('.'))s=s.replace(/0+$/,'').replace(/\.$/,'');
  return(neg?'-':'')+s;
}
function cSci(a,digits){ // a>0
  const s=a.toExponential(digits),[m,e]=s.split('e');
  return{mant:m.includes('.')?m.replace(/0+$/,'').replace(/\.$/,''):m,exp:+e};
}
function cFmt(x,cfg,engOff){
  if(x===0)return'0';
  const neg=x<0,a=Math.abs(x),sg=neg?'-':'';
  if(engOff!==null&&engOff!==undefined){
    const{exp}=cSci(a,9);let e3=Math.floor(exp/3)*3+3*engOff;
    const ms=Number((a/Math.pow(10,e3)).toPrecision(10));
    return sg+String(ms)+(e3?'×10'+cSup(e3):'');
  }
  if(cfg.fmt==='fix')return sg+a.toFixed(cfg.fixN);
  if(cfg.fmt==='sci'){const{mant,exp}=cSci(a,cfg.sciN-1);return sg+mant+'×10'+cSup(exp)}
  const r=Number(a.toPrecision(10));
  const lo=cfg.fmt==='norm2'?1e-9:1e-2;
  if(r>=1e10||r<lo){const{mant,exp}=cSci(r,9);return sg+mant+'×10'+cSup(exp)}
  if(r<1e-6){const{mant,exp}=cSci(r,9);return sg+cExpand(mant,exp)}
  return sg+String(r);
}
function cFrac(x){ // → {n,d} أو null
  if(!isFinite(x)||Number.isInteger(x)||Math.abs(x)>=1e10)return null;
  const neg=x<0;let v=Math.abs(x),h1=1,h0=0,k1=0,k0=1,b=v;
  for(let it=0;it<40;it++){const a=Math.floor(b),h2=a*h1+h0,k2=a*k1+k0;h0=h1;h1=h2;k0=k1;k1=k2;
    if(k1>99999)return null;
    if(Math.abs(v-h1/k1)<=1e-12*v)return k1===1?null:{n:neg?-h1:h1,d:k1};
    const f=b-a;if(f<1e-15)break;b=1/f}
  return null;
}
function cFracStr(fr,mixed){
  const n=Math.abs(fr.n),sg=fr.n<0?'-':'';
  if(mixed&&n>fr.d){const w=Math.floor(n/fr.d),r=n%fr.d;return sg+w+'⌟'+r+'⌟'+fr.d}
  return sg+n+'/'+fr.d;
}
function cDms(x){
  const neg=x<0;let a=Math.abs(x),d=Math.floor(a+1e-12),rest=(a-d)*60,m=Math.floor(rest+1e-9),s=Number(((rest-m)*60).toFixed(2));
  if(s>=60){s-=60;m++}if(m>=60){m-=60;d++}
  return(neg?'-':'')+d+'°'+m+'′'+s+'″';
}
function cFactor(n){
  if(!Number.isInteger(n)||n<2||n>9999999999)return null;
  const out=[];let k=n;
  for(let p=2;p*p<=k;p+=(p===2?1:2)){let c=0;while(k%p===0){k/=p;c++}if(c)out.push([p,c])}
  if(k>1)out.push([k,1]);
  return out.map(([p,c])=>c>1?p+cSup(c):String(p)).join('×');
}
/* ---------- SOLVE ---------- */
function cSolve(fTok,guess,env){
  const eqi=fTok.indexOf('=');
  const L=eqi>=0?fTok.slice(0,eqi):fTok,R=eqi>=0?fTok.slice(eqi+1):[];
  const la=cpParse(L),ra=R.length?cpParse(R):()=>0;
  const old=env.vars.X;
  const f=x=>{env.vars.X=x;return la(env)-ra(env)};
  try{
    const ok=(x)=>{try{return Math.abs(f(x))<1e-9*Math.max(1,Math.abs(x))}catch(e){return false}};
    let x=guess;
    for(let it=0;it<80;it++){
      let fx;try{fx=f(x)}catch(e){break}
      if(Math.abs(fx)<1e-13)return{x,fx};
      const h=1e-6*Math.max(1,Math.abs(x));let d;try{d=(f(x+h)-f(x-h))/(2*h)}catch(e){break}
      if(!d||!isFinite(d))break;
      const nx=x-fx/d;if(!isFinite(nx)||Math.abs(nx)>1e50)break;
      if(Math.abs(nx-x)<1e-14*Math.max(1,Math.abs(x))){x=nx;if(ok(x))return{x,fx:f(x)};break}
      x=nx;
    }
    if(ok(x))return{x,fx:f(x)};
    for(const r of[1,10,100,1e3,1e4,1e6]){
      const N=800;let px=guess-r,pf=null;try{pf=f(px)}catch(e){}
      for(let k=1;k<=N;k++){const cx=guess-r+2*r*k/N;let cf=null;try{cf=f(cx)}catch(e){}
        if(pf!==null&&cf!==null&&(pf===0||pf*cf<0)){let lo=px,hi=cx,flo=pf;
          for(let q=0;q<200;q++){const mid=(lo+hi)/2,fm=f(mid);if(fm===0){lo=hi=mid;break}if(flo*fm<0)hi=mid;else{lo=mid;flo=fm}}
          const rx=(lo+hi)/2;return{x:rx,fx:f(rx)}}
        px=cx;pf=cf}
    }
    CM();
  }finally{env.vars.X=old}
}

let calcPage=false,AD=null,REC=null;
const CP={tok:[],cur:0,shift:false,alpha:false,hyp:false,ins:true,res:null,ans:0,preans:0,M:0,vars:{A:0,B:0,C:0,D:0,E:0,F:0,X:0,Y:0,M:0},u:'D',cfg:{fmt:'norm1',fixN:2,sciN:3},mathIO:true,mode:'COMP',base:'DEC',hist:[],hi:-1,menu:null,pend:null,err:null,eng:null,dec:false,off:false,msg:''};

const A={
 tab(d){
  if(d.id==='more'){toggleMore();return}
  tab=d.id;openItem=null;render();scrollTo(0,0)},
 prevD(){setDay(addD(D||todayStr(),-1))},nextD(){setDay(addD(D||todayStr(),1))},
 prevW(){setDay(addD(D||todayStr(),-7))},nextW(){setDay(addD(D||todayStr(),7))},
 today(){setDay(todayStr())},
 goDay(d){tab='day';setDay(d.id);scrollTo(0,0)},
 goWeek(d){tab='week';setDay(d.id);scrollTo(0,0)},
 print(){window.print()},
 editProfile(){profileForm(false)},
 cmpMode(d){cmpMode=d.id;render()},
 prevY(){CY--;render()},nextY(){CY++;render()},thisY(){CY=+todayStr().slice(0,4);render()},
 goMonth(d){M=d.id;tab='month';render();scrollTo(0,0)},
 addQuick(){openForm('زرار إضافة سريعة',[{k:'cat',l:'النوع',t:'select',opts:S.cats.map(k=>[k.id,k.icon+' '+k.name]),v:S.cats[0].id},{k:'amount',l:'المبلغ',t:'number'},{k:'note',l:'اسم على الزرار (اختياري)',req:false}],o=>{
  if(!(o.amount>0)){toast('اكتب مبلغ صحيح');return}
  const q={cat:o.cat,amount:o.amount,note:o.note.trim()};
  if(S.quick.some(x=>qKey(x)===qKey(q))){toast('الزرار ده موجود');return}
  S.quick.push(q);save();render()})},
 manageQuick(){const f=$('#dform');
  f.innerHTML='<h2 style="margin-top:0">أزرارك السريعة</h2>'+(S.quick.map((q,i)=>{const k=catOf(q.cat);return`<div class="item"><span>${k.icon} ${esc(q.note||k.name)} <b>${fmt(q.amount)}</b></span><button type="button" class="btn bad sm" data-act="delQuick" data-id="${i}">مسح</button></div>`}).join('')||'<div class="mut">مفيش أزرار.</div>')+'<button type="button" class="btn sec" id="dcancel" style="width:100%;margin-top:12px">تم</button>';
  f.onsubmit=e=>e.preventDefault();$('#dcancel').onclick=()=>$('#dlg').close();if(!$('#dlg').open)$('#dlg').showModal()},
 delQuick(d){S.quick.splice(+d.id,1);save();render();A.manageQuick()},
 setLimit(){openForm('حد الصرف اليومي',[{k:'v',l:'المبلغ في اليوم (0 = من غير حد)',t:'number',v:S.dayLimit||'',req:false}],o=>{S.dayLimit=Math.max(0,o.v);save();render()})},
 prevM(){M=addM(M,-1);render()},nextM(){M=addM(M,1);render()},
 filter(d){filterCat=d.id;render()},
 delExpense(d){askC('مسح المصروف ده؟',()=>{S.expenses=S.expenses.filter(x=>x.id!==d.id);save();render()})},
 copyIncome(){S.income.filter(x=>incM(x)===addM(M,-1)).forEach(x=>S.income.push({id:uid(),month:M,date:M===CURM?todayStr():mFirst(M),label:x.label,amount:x.amount,wallet:x.wallet||ACC_BANK,...(x.rid?{rid:x.rid}:{})}));S.income.filter(x=>incM(x)===M).forEach(msAuto);save();render()},
 delIncome(d){A.incDel(d)}, // بتأكيد (movements.js)
 /* ديون */
 addDebt(){openForm('دين جديد',[{k:'title',l:'اسم الدين (مثلاً: مصاريف الفرح)'},{k:'end',l:'عايز تخلصه في',t:'select',opts:monthOpts(M,60),v:addM(M,11)}],o=>{S.debts.push({id:uid(),title:o.title,end:o.end,items:[],pays:[]});save();render();A.addItem({id:S.debts[S.debts.length-1].id})})},
 editDebt(d){const x=S.debts.find(y=>y.id===d.id);const opts=monthOpts(addM(M,-6),72);openForm('تعديل خطة السداد',[{k:'title',l:'الاسم',v:x.title},{k:'end',l:'تاريخ الانتهاء المستهدف',t:'select',opts,v:x.end}],o=>{x.title=o.title;x.end=o.end;save();render()})},
 delDebt(d){askC('مسح الدين بكل تفاصيله؟',()=>{S.debts=S.debts.filter(x=>x.id!==d.id);save();render()})},
 addItem(d){const x=S.debts.find(y=>y.id===d.id);openForm('إضافة شخص لـ '+x.title,[{k:'creditor',l:'اسم الشخص'},{k:'amount',l:'المبلغ اللي له',t:'number'},{k:'note',l:'ملاحظة (اختياري)',req:false}],o=>{x.items.push({id:uid(),creditor:o.creditor,amount:o.amount,note:o.note});save();render()})},
 delItem(d){askC('مسح الشخص وكل دفعاته؟',()=>{const x=S.debts.find(y=>y.id===d.d);x.items=x.items.filter(i=>i.id!==d.id);x.pays=x.pays.filter(p=>p.item!==d.id);save();render()})},
 payItem(d){const x=S.debts.find(y=>y.id===d.d);const cc=debtCalc(x,M).items.find(i=>i.id===d.id);
  openForm('إضافة دفعة لـ '+cc.creditor,[{k:'amount',l:`المبلغ (إجمالي الدين ${fmt(cc.amount)}، المتبقي ${fmt(cc.remaining)}، حصته الشهر ده ≈ ${fmt(cc.inst)})`,t:'number',v:r2(cc.due)||''},{k:'date',l:'تاريخ السداد',t:'date',v:defDate()},accField('الدفع من أنهي حساب؟','من غير خصم من حساباتي'),{k:'note',l:'ملاحظات (اختياري)',req:false}],o=>{
   if(!(o.amount>0)){toast('اكتب مبلغ صحيح');return}
   const add=amt=>{x.pays.push({id:uid(),item:d.id,date:o.date,amount:amt,note:(o.note||'').trim(),pay:o.pay||''});accUsed(o.pay);save();toast('تم تسجيل الدفعة ✅');render()};
   if(o.amount>cc.remaining+0.0001){ // تنبيه: السداد هيعدّي قيمة الدين
    const f=$('#dform'),over=o.amount-cc.remaining;
    f.innerHTML=`<div class="warnbox">⚠️ المبلغ (${money(o.amount)}) أكبر من المتبقي لـ ${esc(cc.creditor)} (${money(cc.remaining)}) بـ ${money(over)}. لو سجلته كامل هيعدّي السداد قيمة الدين.</div><div class="row wrapx" style="margin-top:10px">${cc.remaining>0?'<button type="button" class="btn" id="wcap" style="flex:1">سجّل المتبقي بس ('+fmt(cc.remaining)+')</button>':''}<button type="button" class="btn sec" id="wfull">سجّله كامل</button><button type="button" class="btn sec" id="wno">إلغاء</button></div>`;
    f.onsubmit=e=>e.preventDefault();
    $('#wno').onclick=()=>$('#dlg').close();
    $('#wfull').onclick=()=>{$('#dlg').close();add(o.amount)};
    const cap=$('#wcap');if(cap)cap.onclick=()=>{$('#dlg').close();add(cc.remaining)};
    $('#dlg').showModal();return;
   }
   add(o.amount)})},
 editItem(d){const x=S.debts.find(y=>y.id===d.d);const it=x.items.find(i=>i.id===d.id);
  openForm('تعديل '+it.creditor,[{k:'creditor',l:'اسم الشخص',v:it.creditor},{k:'amount',l:'إجمالي الدين المستحق له',t:'number',v:it.amount},{k:'note',l:'ملاحظة (اختياري)',v:it.note||'',req:false}],o=>{
   if(!(o.amount>0)){toast('اكتب مبلغ صحيح');return}
   it.creditor=o.creditor;it.amount=o.amount;it.note=o.note;save();
   const c=debtCalc(x,M).items.find(i=>i.id===it.id);toast(c&&c.over>0?'⚠️ المدفوع بقى أكتر من الدين الجديد':'تم التعديل ✅');render()})},
 delPay(d){askC('مسح الدفعة دي من السجل؟',()=>{const x=S.debts.find(y=>y.id===d.d);x.pays=x.pays.filter(p=>p.id!==d.id);save();render()})},
 async undoImport(){const raw=localStorage.getItem(SNAPKEY);if(!raw)return;let rec;try{rec=JSON.parse(raw)}catch(e){return}
  askC('هترجّع بياناتك زي ما كانت قبل آخر استيراد ('+new Date(rec.ts).toLocaleString('ar-EG-u-nu-latn')+'). البيانات الحالية هتتحفظ برضه كنسخة تقدر ترجعلها. متأكد؟',async()=>{
   let json;try{if(rec.enc){if(!CK||b64(SALT)!==rec.salt){toast('كلمة السر اتغيّرت من وقتها، استخدم ملف النسخة بدل كده');return}json=dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(rec.iv)},CK,unb64(rec.ct)))}else json=rec.data;json=JSON.parse(json)}catch(e){toast('معرفتش أقرا النسخة المحفوظة');return}
   await takeSnap();S=Object.assign(defState(),json);await save();render();toast('اتسترجعت البيانات ✅')},'نعم، رجّع')},
 toggleItem(d){openItem=openItem===d.id?null:d.id;render()},
 /* التقويم */
 openCal(){if(LOCKED||LOADING)return;const s=D||todayStr();cal={y:+s.slice(0,4),m:+s.slice(5,7)-1,sel:s};drawCal()},
 calPrev(){cal.m--;if(cal.m<0){cal.m=11;cal.y--}drawCal()},
 calNext(){cal.m++;if(cal.m>11){cal.m=0;cal.y++}drawCal()},
 calPick(d){cal.sel=d.id;cal.y=+d.id.slice(0,4);cal.m=+d.id.slice(5,7)-1;drawCal()},
 calToday(){const s=todayStr();cal={y:+s.slice(0,4),m:+s.slice(5,7)-1,sel:s};drawCal()},
 calGo(d){const s=cal.sel;$('#dlg').close();if(d.id==='day')tab='day';else if(d.id==='week')tab='week';else if(d.id==='month')tab='month';else if(tab==='more')tab=back.tab;setDay(s);scrollTo(0,0)},
 /* مدخرات */
 addGoal(){openForm('هدف ادخار جديد',[{k:'icon',l:'الشكل',t:'select',opts:[['🕋','🕋 عمرة / حج'],['🛡️','🛡️ طوارئ'],['🚗','🚗 سيارة'],['🏠','🏠 بيت'],['📱','📱 جهاز'],['✈️','✈️ سفر'],['🎯','🎯 أخرى']]},{k:'name',l:'اسم الهدف',ph:'مثلاً: عمرة'},{k:'target',l:'المبلغ المطلوب',t:'number'},{k:'initial',l:'عندك منه كام دلوقتي؟',t:'number',v:0,req:false},{k:'end',l:'عايز توصله في',t:'select',opts:monthOpts(addM(M,1),60),v:addM(M,12)}],o=>{S.goals.unshift({id:uid(),icon:o.icon,name:o.name,target:o.target,initial:o.initial,end:o.end,contribs:[]});save();render()})},
 editGoal(d){const g=S.goals.find(y=>y.id===d.id);openForm('تعديل الهدف',[{k:'name',l:'الاسم',v:g.name},{k:'target',l:'المبلغ',t:'number',v:g.target},{k:'end',l:'الموعد',t:'select',opts:monthOpts(addM(M,-6),72),v:g.end}],o=>{Object.assign(g,{name:o.name,target:o.target,end:o.end});save();render()})},
 delGoal(d){askC('مسح الهدف؟',()=>{S.goals=S.goals.filter(x=>x.id!==d.id);save();render()})},
 contrib(d){const g=S.goals.find(y=>y.id===d.id);const c=goalCalc(g,M);openForm('تحويش لـ '+g.name,[{k:'amount',l:`المبلغ (المطلوب الشهر ده ≈ ${fmt(c.due)})`,t:'number',v:r2(c.due)||''},{k:'date',l:'التاريخ',t:'date',v:defDate()},accField('تتخصم من أنهي حساب؟','من غير خصم من حساباتي')],o=>{if(o.amount>0){g.contribs.push({id:uid(),date:o.date,amount:o.amount,pay:o.pay||''});accUsed(o.pay);save();toast('برافو 💪');render()}})},
 delContrib(d){const g=S.goals.find(y=>y.id===d.d);g.contribs=g.contribs.filter(p=>p.id!==d.id);save();render()},
 /* أنواع */
 toggleDD(d){openDD=openDD===d.id?null:d.id;render()},
 addCat(){openDD=null;render();openForm('نوع جديد',[{k:'icon',l:'إيموجي',v:'📌'},{k:'name',l:'الاسم'},{k:'limit',l:'حد شهري (اختياري، 0 = بدون)',t:'number',v:0,req:false}],o=>{S.cats.push({id:uid(),name:o.name,icon:o.icon||'📌',color:'#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0'),limit:o.limit});save();render()})},
 editCat(d){openDD=null;render();const k=S.cats.find(x=>x.id===d.id);openForm('تعديل '+k.name,[{k:'icon',l:'إيموجي',v:k.icon},{k:'name',l:'الاسم',v:k.name},{k:'limit',l:'حد شهري (0 = بدون)',t:'number',v:k.limit,req:false}],o=>{Object.assign(k,{icon:o.icon,name:o.name});setCatLimit(k,o.limit);save();render()})},
 delCat(d){openDD=null;render();if(S.cats.length<2)return;askC('مسح النوع؟ المصاريف القديمة هتبقى "غير مصنف".',()=>{S.cats=S.cats.filter(x=>x.id!==d.id);save();render()})},
 /* مصاريف ثابتة */
 addFixed(){fixedForm(null)},
 editFixed(d){fixedForm(S.fixed.find(x=>x.id===d.id))},
 delFixed(d){askC('مسح المصروف الثابت؟ (اللي اتدفع قبل كده هيفضل في السجل)',()=>{S.fixed=S.fixed.filter(x=>x.id!==d.id);save();render()})},
 payFixed(d){const f=S.fixed.find(x=>x.id===d.id);
  const date=M===CURM?todayStr():mDay(M,f.day);
  openForm('دفع «'+f.name+'» — '+money(f.amount),[accField()],o=>{
   S.expenses.push({id:uid(),amount:f.amount,cat:f.cat,date,note:f.name,fid:f.id,pay:o.pay});accUsed(o.pay);save();toast('اتسجل من '+o.pay+' ✅');render()})},
 /* أولويات السداد */
 moveDebt(d){const i=S.debts.findIndex(x=>x.id===d.id),j=i+(+d.dir);if(j<0||j>=S.debts.length)return;[S.debts[i],S.debts[j]]=[S.debts[j],S.debts[i]];save();render()},
 sortDebts(d){const rem=x=>debtCalc(x,M).remaining;S.debts.sort(d.id==='small'?(a,b)=>rem(a)-rem(b):(a,b)=>a.end.localeCompare(b.end)||rem(a)-rem(b));save();toast('اتعاد الترتيب');render()},
 /* كلمة السر */
 setPw(){pwForm('تفعيل كلمة سر',false,async pw=>{SALT=crypto.getRandomValues(new Uint8Array(16));CK=await deriveKey(pw,SALT);await save();toast('🔐 البيانات اتشفّرت');render()})},
 changePw(){verifyThen(()=>pwForm('كلمة سر جديدة',false,async pw=>{SALT=crypto.getRandomValues(new Uint8Array(16));CK=await deriveKey(pw,SALT);await save();toast('اتغيّرت الكلمة');render()}))},
 removePw(){verifyThen(()=>askC('إلغاء الحماية؟ البيانات هتتخزّن من غير تشفير.',async()=>{CK=null;SALT=null;await save();toast('اتلغت الحماية');render()}))},
 async lockNow(){await saveChain;const raw=readRaw();if(!raw||!raw.enc)return;LOCKED=true;S=defState();showLock(raw)},
 /* نسخ احتياطي */
 async export(){await saveChain;markBackup();setTimeout(render,0);const raw=CK?(LASTP||localStorage.getItem(KEY)):JSON.stringify(S);dl('masrofi-backup-'+todayStr()+(CK?'-encrypted':'')+'.json',raw,'application/json');toast(CK?'تم التصدير (مشفّر)':'تم التصدير')},
 csv(){const r=['التاريخ,النوع,المبلغ,ملاحظة'].concat(S.expenses.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[e.date,catOf(e.cat).name,e.amount,'"'+String(e.note).replace(/"/g,'""')+'"'].join(',')));dl('expenses.csv','\ufeff'+r.join('\n'),'text/csv')},
 import(){const f=$('#dform');
  f.innerHTML='<h2 style="margin-top:0">استيراد نسخة احتياطية</h2><label for="imp">اختار ملف النسخة (masrofi-backup...json)</label><input type="file" id="imp"><label for="imptxt">أو الزق نص النسخة هنا</label><textarea id="imptxt" rows="4" dir="ltr"></textarea><div id="imperr" class="bad" role="alert" style="min-height:22px;font-size:13px"></div><div class="row"><button type="button" class="btn" id="impgo" style="flex:1">استيراد النص</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>';
  f.onsubmit=e=>e.preventDefault();$('#dcancel').onclick=()=>$('#dlg').close();
  $('#impgo').onclick=()=>importText($('#imptxt').value);$('#dlg').showModal()},
 async copyBackup(){await saveChain;markBackup();const raw=CK?(LASTP||localStorage.getItem(KEY)):JSON.stringify(S);
  try{await navigator.clipboard.writeText(raw);toast('اتنسخت ✅ الزقها في مكان تحفظها فيه')}
  catch(e){const f=$('#dform');f.innerHTML='<h2 style="margin-top:0">انسخ النص ده كله</h2><textarea id="bktxt" rows="8" dir="ltr" readonly></textarea><button type="button" class="btn sec" id="dcancel" style="width:100%;margin-top:10px">تم</button>';
   f.onsubmit=x=>x.preventDefault();$('#bktxt').value=raw;$('#dcancel').onclick=()=>$('#dlg').close();$('#dlg').showModal();$('#bktxt').select()}},
 reset(){askC('هتمسح كل البيانات نهائياً (ومن حسابك كمان). متأكد؟',()=>{S=defState();save();render()})}
};
function fixedForm(f){
  const opts=[['','بدون نهاية (مستمر)']].concat(monthOpts(addM(M,-6),72));
  openForm(f?'تعديل مصروف ثابت':'مصروف ثابت جديد',[
    {k:'name',l:'الاسم (إيجار، قسط موبايل...)',v:f?f.name:''},
    {k:'amount',l:'المبلغ الشهري',t:'number',v:f?f.amount:''},
    {k:'cat',l:'النوع',t:'select',opts:S.cats.map(k=>[k.id,k.icon+' '+k.name]),v:f?f.cat:S.cats[0].id},
    {k:'day',l:'يوم الاستحقاق (1-28)',t:'number',v:f?f.day:1},
    {k:'start',l:'يبدأ من',t:'select',opts:monthOpts(addM(M,-12),84),v:f?f.start:M},
    {k:'end',l:'آخر شهر (للأقساط)',t:'select',opts,v:f?f.end:''},
    {k:'auto',l:'التسجيل',t:'select',opts:[['','يدوي: أدوس «دفعت» بنفسي'],['1','🔁 تلقائي: يتسجل لوحده يوم الاستحقاق']],v:f&&f.auto?'1':''},
    Object.assign(accField('الحساب اللي يتخصم منه (للتلقائي)'),{v:f&&f.pay&&accNames().includes(f.pay)?f.pay:accDefault()})
  ],o=>{
    const day=Math.min(28,Math.max(1,Math.round(o.day)||1)),auto=o.auto==='1';
    const x=f||{id:uid()};const was=!!x.auto;
    Object.assign(x,{name:o.name,amount:o.amount,cat:o.cat,day,start:o.start,end:o.end,auto:auto?1:0,pay:o.pay});
    if(auto&&!was){x.autoFrom=autoFromFor(x);const d=fixedDueOf(x,x.autoFrom<x.start?x.start:x.autoFrom);toast('🔁 هيتسجل تلقائيًا من '+dayName(d)+' '+shortD(d))}
    if(!f)S.fixed.unshift(x);
    save();render();
  });
}
/* ========== التقويم (يفتح من التاريخ والوقت فوق) ========== */
let cal={y:0,m:0,sel:''};
// التاريخ الهجري (أم القرى): يرجّع {d,m,y} أو null لو المتصفح مش بيدعمه
const hij=s=>{if(!fH)return null;try{const o={};fH.formatToParts(toD(s)).forEach(x=>{if(x.type==='day'||x.type==='month'||x.type==='year')o[x.type[0]]=x.value});return o.d?o:null}catch(e){return null}};
const ORD=['الدفعة الأولى','الدفعة الثانية','الدفعة الثالثة','الدفعة الرابعة','الدفعة الخامسة','الدفعة السادسة','الدفعة السابعة','الدفعة الثامنة','الدفعة التاسعة','الدفعة العاشرة'];
let openItem=null;
const CWD=['سبت','أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة'];
function drawCal(){
  const f=$('#dform'),today=todayStr(),first=cal.y+'-'+pad(cal.m+1)+'-01';
  const dim=new Date(cal.y,cal.m+1,0).getDate(),off=(toD(first).getDay()+1)%7; // الأسبوع من السبت
  const has=new Set(S.expenses.map(e=>e.date));
  const yrs=[];for(let y=Math.min(2000,cal.y);y<=Math.max(2100,cal.y);y++)yrs.push(y);
  let cells=CWD.map(x=>`<div class="wd">${x}</div>`).join('')+'<span></span>'.repeat(off);
  for(let i=1;i<=dim;i++){const s=cal.y+'-'+pad(cal.m+1)+'-'+pad(i);
    const h=hij(s);
    cells+=`<button type="button" class="${s===cal.sel?'s':''} ${s===today?'t':''} ${has.has(s)?'d':''}" data-act="calPick" data-id="${s}" aria-label="${dayName(s)} ${shortD(s)}${h?' — '+h.d+' '+h.m+' '+h.y+' هـ':''}" ${s===cal.sel?'aria-pressed="true"':''}><span>${i}</span>${h?`<small>${h.d==='1'?esc(h.m):h.d}</small>`:''}</button>`}
  const h1=hij(first),h2=hij(cal.y+'-'+pad(cal.m+1)+'-'+pad(dim));
  const hr=h1&&h2?(h1.m===h2.m&&h1.y===h2.y?`${h1.m} ${h1.y}`:h1.y===h2.y?`${h2.m} - ${h1.m} ${h1.y}`:`${h2.m} ${h2.y} - ${h1.m} ${h1.y}`)+' هـ':'';
  let hj='';if(fH){try{hj=fH.format(toD(cal.sel)).replace(/\s*هـ?$/,'')+' هـ'}catch(e){}}
  f.innerHTML=`<h2 style="margin-top:0">📅 التقويم</h2>
  <div class="cal-h"><button type="button" data-act="calPrev" aria-label="الشهر اللي قبله">${CHEV_L}</button><select id="calM" aria-label="الشهر">${MN.map((n,i)=>`<option value="${i}" ${i===cal.m?'selected':''}>${n}</option>`).join('')}</select><select id="calY" aria-label="السنة" style="max-width:96px">${yrs.map(y=>`<option value="${y}" ${y===cal.y?'selected':''}>${y}</option>`).join('')}</select><button type="button" data-act="calNext" aria-label="الشهر اللي بعده">${CHEV_R}</button></div>
  ${hr?`<div class="mut" style="text-align:center;margin:-2px 0 8px">🌙 ${esc(hr)}</div>`:''}
  <div class="cal-g">${cells}</div>
  <div style="text-align:center;margin:12px 0 4px"><b>${dayName(cal.sel)} ${shortD(cal.sel)} ${cal.sel.slice(0,4)}</b>${hj?`<div class="mut">${hj}</div>`:''}<div class="mut" style="font-size:12px">الرقم الكبير ميلادي والصغير هجري • 🟠 نقطة = فيه مصاريف مسجلة</div></div>
  <div class="row wrapx" style="margin-top:8px"><button type="button" class="btn sm" style="flex:1" data-act="calGo" data-id="day">عرض اليوم</button><button type="button" class="btn sm sec" style="flex:1" data-act="calGo" data-id="week">عرض الأسبوع</button><button type="button" class="btn sm sec" style="flex:1" data-act="calGo" data-id="month">عرض الشهر</button></div>
  <div class="row" style="margin-top:8px"><button type="button" class="btn sec sm" style="flex:1" data-act="calToday">النهاردة</button><button type="button" class="btn sec sm" id="dcancel" style="flex:1">إغلاق</button></div>`;
  f.onsubmit=e=>e.preventDefault();
  $('#dcancel').onclick=()=>$('#dlg').close();
  $('#calM').onchange=e=>{cal.m=+e.target.value;drawCal()};
  $('#calY').onchange=e=>{cal.y=+e.target.value;drawCal()};
  if(!$('#dlg').open)$('#dlg').showModal();
}
function pwForm(title,_,cb){
  openForm(title,[{k:'p1',l:'كلمة السر (6 حروف على الأقل)',t:'password'},{k:'p2',l:'أعد كتابتها',t:'password'}],o=>{
    if(o.p1.length<6){toast('كلمة السر قصيرة');return}
    if(o.p1!==o.p2){toast('الكلمتين مش متطابقتين');return}
    cb(o.p1);
  });
}
function verifyThen(cb){
  openForm('اكتب كلمة السر الحالية',[{k:'pw',l:'كلمة السر',t:'password'}],async o=>{
    try{await saveChain;const raw=readRaw();
      await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(raw.iv)},await deriveKey(o.pw,unb64(raw.salt)),unb64(raw.ct));
      cb();
    }catch(e){toast('كلمة السر غلط')}
  });
}
async function dl(name,txt,type){
  try{const d=window.claude&&window.claude.use?await window.claude.use('downloads'):null;if(d){await d.save({filename:name,data:txt});return}}catch(e){toast('اتلغى الحفظ');return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='eAmt'||e.target.id==='eNote'))A.saveExpense();if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('clk')){e.preventDefault();A.openCal()}});
/* ========== الآلة الحاسبة العلمية: الواجهة (صفحة في "المزيد" بس) ========== */
const CPSAVE='masrofi_calc';
const CPK={ // id:[label, shift, alpha, class, normal, shift-action, alpha-action]
 calc:['CALC','SOLVE','=','dk','x:calc','x:solve','t:='],
 int:['∫▪','d/dx','','dk','t:∫(','t:d/dx(',''],
 inv:['x⁻¹','x!','','dk','t:⁻¹','t:!',''],
 logb:['log▪','Σ▪','','dk','t:log(','t:Σ(',''],
 frac:['▪⁄▪','▪⌟▪','','dk','t:ᶠ','t:⌟',''],
 sqrt:['√▪','∛▪','','dk','t:√(','t:∛(',''],
 sq:['x²','x³','DEC','dk','t:²','t:³',''],
 pow:['x▪','▪√▪','HEX','dk','t:^','t:ˣ√',''],
 log:['log','10ˣ','BIN','dk','t:log(','t:1|0|^',''],
 ln:['ln','eˣ','OCT','dk','t:ln(','t:e|^',''],
 neg:['(−)','∠','A','dk','t:−','x:na','t:A'],
 dms:['°′″','FACT','B','dk','x:dms','x:fact','t:B'],
 hyp:['hyp','Abs','C','dk','x:hyp','t:Abs(','t:C'],
 sin:['sin','sin⁻¹','D','dk','x:trig:sin','x:trig:asin','t:D'],
 cos:['cos','cos⁻¹','E','dk','x:trig:cos','x:trig:acos','t:E'],
 tan:['tan','tan⁻¹','F','dk','x:trig:tan','x:trig:atan','t:F'],
 rcl:['RCL','STO','','dk','x:rcl','x:sto',''],
 eng:['ENG','←','i','dk','x:eng','x:engback','x:na'],
 lp:['(','%','','dk','t:(','t:%',''],
 rp:[')',',','X','dk','t:)','t:,','t:X'],
 sd:['S⇔D','a b/c','Y','dk','x:sd','x:sd','t:Y'],
 mp:['M+','M−','M','dk','x:mplus','x:mminus','t:M'],
 d7:['7','CONST','','lt','t:7','x:const',''],
 d8:['8','CONV','','lt','t:8','x:conv',''],
 d9:['9','CLR','','lt','t:9','x:clr',''],
 del:['DEL','INS','','or','x:del','x:ins',''],
 ac:['AC','OFF','','or','x:ac','x:off',''],
 d4:['4','MATRIX','','lt','t:4','x:na',''],
 d5:['5','VECTOR','','lt','t:5','x:na',''],
 d6:['6','VERIFY','','lt','t:6','x:na',''],
 mul:['×','nPr','GCD','lt','t:×','t:nPr','t:GCD('],
 div:['÷','nCr','LCM','lt','t:÷','t:nCr','t:LCM('],
 d1:['1','STAT/DIST','','lt','t:1','x:na',''],
 d2:['2','CMPLX','','lt','t:2','x:na',''],
 d3:['3','BASE','','lt','t:3','x:basemode',''],
 plus:['+','Pol','Int','lt','t:+','t:Pol(','t:Int('],
 minus:['−','Rec','Intg','lt','t:−','t:Rec(','t:Intg('],
 d0:['0','Rnd','','lt','t:0','t:Rnd(',''],
 dot:['·','Ran#','RanInt','lt','t:.','t:Ran#','t:RanInt('],
 exp:['×10<sup>x</sup>','π','e','lt','t:ᴇ','t:π','t:e'],
 ans:['Ans','DRG▸','PreAns','lt','t:Ans','x:drg','t:PreAns'],
 eq:['=','','','lt','x:eq','x:eq','x:eq']
};
const CPG6=[['frac','sqrt','sq','pow','log','ln'],['neg','dms','hyp','sin','cos','tan'],['rcl','eng','lp','rp','sd','mp']];
const CPG5=[['d7','d8','d9','del','ac'],['d4','d5','d6','mul','div'],['d1','d2','d3','plus','minus'],['d0','dot','exp','ans','eq']];
const CPVAR={neg:'A',dms:'B',hyp:'C',sin:'D',cos:'E',tan:'F',rp:'X',sd:'Y',mp:'M'};
const CPOPS=['+','−','×','÷','^','²','³','⁻¹','!','%','ˣ√','nPr','nCr','ᴰ','ᴿ','ᴳ'];
const CPNEED=['sin','cos','tan'];
const CPCONST=[['c₀ سرعة الضوء',299792458],['G الجاذبية',6.6743e-11],['h بلانك',6.62607015e-34],['e شحنة الإلكترون',1.602176634e-19],['Nₐ أفوجادرو',6.02214076e23],['R الغازات',8.314462618],['k بولتزمان',1.380649e-23],['g الجاذبية الأرضية',9.80665],['mₑ كتلة الإلكترون',9.1093837015e-31],['mₚ كتلة البروتون',1.67262192369e-27],['mₙ كتلة النيوترون',1.67492749804e-27],['ε₀ سماحية الفراغ',8.8541878128e-12],['μ₀ نفاذية الفراغ',1.25663706212e-6],['F فاراداي',96485.33212],['atm الضغط الجوي',101325],['σ ستيفان',5.670374419e-8]];
const CPCONV=[['in▸cm',2.54],['cm▸in',0.3937007874],['ft▸m',0.3048],['m▸ft',3.280839895],['yd▸m',0.9144],['mile▸km',1.609344],['km▸mile',0.6213711922],['lb▸kg',0.45359237],['kg▸lb',2.204622622],['oz▸g',28.34952313],['gal▸L',3.785411784],['L▸gal',0.2641720524],['acre▸m²',4046.856422],['kgf▸N',9.80665],['hp▸W',745.6998716],['cal▸J',4.1868],['km/h▸m/s',0.2777777778],['m/s▸km/h',3.6]];
const CPDEF=()=>({u:'D',cfg:{fmt:'norm1',fixN:2,sciN:3},mathIO:true});
function cpLoad(){try{const o=JSON.parse(localStorage.getItem(CPSAVE)||'{}');if(o.u)CP.u=o.u;if(o.cfg)CP.cfg=Object.assign(CP.cfg,o.cfg);if(typeof o.mathIO==='boolean')CP.mathIO=o.mathIO;if(o.vars)for(const k in CP.vars)if(typeof o.vars[k]==='number')CP.vars[k]=o.vars[k];if(typeof o.M==='number')CP.M=o.M;if(typeof o.ans==='number')CP.ans=o.ans}catch(e){}}
function cpSave(){try{localStorage.setItem(CPSAVE,JSON.stringify({u:CP.u,cfg:CP.cfg,mathIO:CP.mathIO,vars:CP.vars,M:CP.M,ans:CP.ans}))}catch(e){}}
cpLoad();
const cpEnv=()=>({u:CP.u,ans:CP.ans,preans:CP.preans,vars:CP.vars,cfg:CP.cfg});
const cpBase=()=>CP.mode==='BASE';
function numToks(v){return String(v).replace('e+','e').replace('e','ᴇ').replace(/-/g,'−').split('')}
/* ---------- إدخال ---------- */
function cpIns(tks){
  if(CP.err)CP.err=null;
  if(CP.res&&!CP.pend){const op=!cpBase()&&CPOPS.includes(tks[0]);CP.tok=op?['Ans']:[];CP.cur=CP.tok.length}
  CP.res=null;CP.eng=null;CP.dec=false;
  if(cpBase()){const rad=CBN[CP.base],okd=t=>t.length!==1||!/[0-9A-F]/.test(t)||parseInt(t,16)<rad;tks=tks.filter(okd);if(!tks.length)return}
  if(!CP.ins&&CP.cur<CP.tok.length)CP.tok.splice(CP.cur,tks.length,...tks);else CP.tok.splice(CP.cur,0,...tks);
  CP.cur+=tks.length;
}
function cpErr(e){CP.err=e&&e.type==='syntax'?'Syntax ERROR':'Math ERROR';CP.res=null}
function cpNa(){toast('الخاصية دي مش متاحة في النسخة دي')}
function cpFinish(){if(CP.hist[CP.hist.length-1]+''!==CP.tok+''){CP.hist.push(CP.tok.slice());if(CP.hist.length>30)CP.hist.shift()}CP.hi=-1;CP.cur=CP.tok.length;cpSave()}
function cpEq(){
  const p=CP.pend;
  if(p&&p.type==='confirm'){CP.pend=null;p.fn();return}
  if(p&&(p.type==='var'||p.type==='guess')){
    try{
      const v=CP.tok.length?cpEvalTokens(CP.tok,cpEnv()):0;
      if(p.type==='guess'){const ex=p.expr;CP.pend=null;CP.tok=ex;const r=cSolve(ex,v,cpEnv());r.x=cClean(r.x);if(Math.abs(r.fx)<1e-9*Math.max(1,Math.abs(r.x)))r.fx=0;CP.res={v:r.x,solve:r};CP.preans=CP.ans;CP.ans=r.x;CP.vars.X=r.x;cpFinish();return}
      CP.vars[p.names[p.i]]=v;p.i++;
      if(p.i<p.names.length){CP.tok=[];CP.cur=0;return}
      CP.pend=null;CP.tok=p.expr;
    }catch(e){CP.pend=null;if(p.expr)CP.tok=p.expr;cpErr(e);return}
  }
  const tk=CP.tok;if(!tk.length)return;
  try{
    const v=cpBase()?cpEvalBase(tk,CP.base):cpEvalTokens(tk,cpEnv());
    CP.res={v};CP.preans=CP.ans;CP.ans=v;CP.eng=null;CP.dec=false;cpFinish();
  }catch(e){cpErr(e);if(e&&e.type==='syntax')CP.cur=Math.min(CP.cur,tk.length)}
}
function cpUsedVars(tk){const s=[];tk.forEach(t=>{if(CVARS.has(t)&&!s.includes(t))s.push(t)});return s}
function cpCalc(){
  const tk=CP.tok.slice();if(!tk.length||cpBase())return;
  const names=cpUsedVars(tk);
  if(!names.length){cpEq();return}
  try{cpParse(tk)}catch(e){cpErr(e);return}
  CP.res=null;CP.pend={type:'var',names,i:0,expr:tk};CP.tok=[];CP.cur=0;
}
function cpSolve(){
  const tk=CP.tok.slice();if(!tk.length||cpBase())return;
  if(!tk.includes('X')){CP.err='Syntax ERROR';return}
  try{const ei=tk.indexOf('=');if(ei>=0){cpParse(tk.slice(0,ei));cpParse(tk.slice(ei+1))}else cpParse(tk)}catch(e){cpErr(e);return}
  CP.res=null;CP.pend={type:'guess',expr:tk};CP.tok=[];CP.cur=0;
}
function cpMenu(title,items,cols){CP.menu={t:title,items,cols:cols||1}}
function cpPickMenu(i){const m=CP.menu;if(!m||!m.items[i])return;CP.menu=null;m.items[i][1]()}
function cpModeMenu(){cpMenu('MODE',[['1 COMP',()=>cpSetMode('COMP')],['2 CMPLX 🚧',cpNa],['3 STAT 🚧',cpNa],['4 BASE-N',()=>cpSetMode('BASE')],['5 EQN 🚧',cpNa],['6 MATRIX 🚧',cpNa],['7 TABLE 🚧',cpNa],['8 VECTOR 🚧',cpNa]],2)}
function cpSetMode(m){CP.mode=m;CP.tok=[];CP.cur=0;CP.res=null;CP.err=null;CP.pend=null;if(m==='BASE')CP.base='DEC'}
function cpSetup(){cpMenu('SETUP',[['1 MthIO',()=>{CP.mathIO=true;cpSave()}],['2 LineIO',()=>{CP.mathIO=false;cpSave()}],['3 Deg',()=>{CP.u='D';cpSave()}],['4 Rad',()=>{CP.u='R';cpSave()}],['5 Gra',()=>{CP.u='G';cpSave()}],['6 Fix',()=>{CP.pend={type:'fix'};CP.msg='Fix 0~9 ؟ اضغط رقم'}],['7 Sci',()=>{CP.pend={type:'sci'};CP.msg='Sci 1~10 ؟ اضغط رقم (0=10)'}],['8 Norm',()=>cpMenu('Norm',[['1 Norm1',()=>{CP.cfg.fmt='norm1';cpSave()}],['2 Norm2',()=>{CP.cfg.fmt='norm2';cpSave()}]],2)]],2)}
function cpClr(){cpMenu('CLR',[['1 Setup',()=>cpConfirm(()=>{Object.assign(CP,CPDEF());CP.cfg=CPDEF().cfg;cpSave()})],['2 Memory',()=>cpConfirm(()=>{for(const k in CP.vars)CP.vars[k]=0;CP.M=0;CP.ans=0;CP.preans=0;cpSave()})],['3 All',()=>cpConfirm(()=>{Object.assign(CP,CPDEF());CP.cfg=CPDEF().cfg;for(const k in CP.vars)CP.vars[k]=0;CP.M=0;CP.ans=0;CP.preans=0;CP.hist=[];CP.tok=[];CP.cur=0;CP.res=null;cpSave()})]],1)}
function cpConfirm(fn){CP.pend={type:'confirm',fn};CP.msg='تأكيد؟  [=] نعم   [AC] لأ'}
function cpMemAdd(sign){
  try{let v;if(CP.res||!CP.tok.length)v=CP.ans;else{v=cpBase()?cpEvalBase(CP.tok,CP.base):cpEvalTokens(CP.tok,cpEnv());CP.preans=CP.ans;CP.ans=v;cpFinish()}
    CP.M=cClean(CP.M+sign*v);CP.res={v:CP.M};cpSave()}catch(e){cpErr(e)}
}
/* ---------- الضغط على زرار ---------- */
function cpPress(id){
  if(CP.off){if(id==='on'){CP.off=false}cpPaint();return}
  if(id==='on'){cpPaint();return}
  if(id==='shift'){CP.shift=!CP.shift;CP.alpha=false;cpPaint();return}
  if(id==='alpha'){CP.alpha=!CP.alpha;CP.shift=false;cpPaint();return}
  const sh=CP.shift,al=CP.alpha;CP.shift=CP.alpha=false;
  const nav=['up','down','left','right'].includes(id);
  // قايمة مفتوحة
  if(CP.menu){
    if(id==='ac'){CP.menu=null}
    else if(/^d[1-9]$/.test(id)){cpPickMenu(+id[1]-1)}
    cpPaint();return}
  const k=CPK[id];
  // حالات انتظار
  const p=CP.pend;
  if(p&&(p.type==='fix'||p.type==='sci')){
    if(/^d\d$/.test(id)){const n=+id[1];if(p.type==='fix')CP.cfg.fmt='fix',CP.cfg.fixN=n;else CP.cfg.fmt='sci',CP.cfg.sciN=n||10;CP.pend=null;CP.msg='';cpSave()}
    else if(id==='ac'){CP.pend=null;CP.msg=''}
    cpPaint();return}
  if(p&&(p.type==='rcl'||p.type==='sto')){
    CP.pend=null;
    if(CPVAR[id]){const v=CPVAR[id];
      if(p.type==='rcl')cpIns([v]);
      else{CP.vars[v]=v==='M'?CP.M:CP.ans;if(v==='M')CP.M=CP.ans;toast(v+' = '+cFmt(CP.ans,CP.cfg))}
      cpSave()}
    cpPaint();return}
  if(p&&p.type==='confirm'&&id!=='eq'){if(id==='ac'||k){CP.pend=null;CP.msg=''}cpPaint();return}
  if(id==='up'||id==='down'){
    if(CP.pend){cpPaint();return}
    if(id==='up'&&CP.hi<CP.hist.length-1){CP.hi++;CP.tok=CP.hist[CP.hist.length-1-CP.hi].slice();CP.cur=CP.tok.length;CP.res=null;CP.err=null}
    else if(id==='down'&&CP.hi>0){CP.hi--;CP.tok=CP.hist[CP.hist.length-1-CP.hi].slice();CP.cur=CP.tok.length;CP.res=null;CP.err=null}
    else if(id==='down'&&CP.hi===0){CP.hi=-1;CP.tok=[];CP.cur=0;CP.res=null}
    cpPaint();return}
  if(id==='left'||id==='right'){
    if(CP.err){CP.err=null;CP.cur=CP.tok.length}
    else if(CP.res&&!CP.pend){CP.res=null;CP.cur=id==='left'?CP.tok.length:0}
    else CP.cur=Math.max(0,Math.min(CP.tok.length,CP.cur+(id==='left'?-1:1)));
    cpPaint();return}
  if(!k){cpPaint();return}
  // في BASE-N أزرار الحروف والأساسات مباشرة
  let act=sh?k[5]:al?k[6]:k[4];
  if(cpBase()&&!sh&&!al){
    const L={neg:'A',dms:'B',hyp:'C',sin:'D',cos:'E',tan:'F'};
    if(L[id])act='t:'+L[id];
    const B={sq:'DEC',pow:'HEX',log:'BIN',ln:'OCT'};
    if(B[id])act='x:base:'+B[id];
  }
  if(!act){cpPaint();return}
  const kind=act[0],arg=act.slice(2);
  if(kind==='t'){
    if(cpBase()&&!/^[0-9A-F]$|^[+−×÷()]$|^and$|^or$|^xor$|^xnor$|^Not\($|^Neg\($/.test(arg)){cpNa();cpPaint();return}
    cpIns(arg.split('|'))}
  else cpAction(arg,id);
  cpPaint();
}
function cpAction(a,id){
  const [n,x]=a.split(':');
  switch(n){
    case 'na':cpNa();break;
    case 'eq':cpEq();break;
    case 'calc':cpCalc();break;
    case 'solve':cpSolve();break;
    case 'ac':CP.tok=[];CP.cur=0;CP.res=null;CP.err=null;CP.pend=null;CP.menu=null;CP.hyp=false;CP.msg='';CP.eng=null;break;
    case 'del':{
      if(CP.err)CP.err=null;
      if(CP.pend&&CP.pend.type==='confirm')break;
      if(CP.res&&!CP.pend){CP.res=null;CP.cur=CP.tok.length}
      if(CP.cur>0){CP.tok.splice(CP.cur-1,1);CP.cur--}break}
    case 'ins':CP.ins=!CP.ins;toast(CP.ins?'وضع الإدراج':'وضع الاستبدال');break;
    case 'off':CP.off=true;CP.tok=[];CP.cur=0;CP.res=null;CP.err=null;break;
    case 'hyp':CP.hyp=!CP.hyp;break;
    case 'trig':{const nm=CP.hyp?(x[0]==='a'?'a'+x.slice(1)+'h':x+'h'):x;CP.hyp=false;if(cpBase()){cpNa();break}cpIns([nm+'(']);break}
    case 'dms':{
      if(CP.res&&!CP.err){CP.res.fmt=CP.res.fmt==='dms'?null:'dms'}
      else cpIns(['°']);break}
    case 'fact':{if(CP.res&&!CP.err){if(cFactor(CP.res.v)){CP.res.fmt='fact'}else CP.err='Math ERROR'}else cpNa();break}
    case 'sd':{if(CP.res&&!CP.err&&!CP.res.solve)CP.dec=!CP.dec;break}
    case 'eng':{if(CP.res&&!CP.err&&!CP.res.solve&&!CP.res.fmt){CP.eng=CP.eng===null?0:CP.eng+1}break}
    case 'engback':{if(CP.res&&!CP.err&&!CP.res.solve&&!CP.res.fmt){CP.eng=CP.eng===null?0:CP.eng-1}else cpNa();break}
    case 'rcl':CP.pend={type:'rcl'};CP.msg='RCL → اضغط زرار متغير (A B C D E F X Y M)';break;
    case 'sto':CP.pend={type:'sto'};CP.msg='STO → اضغط زرار متغير (Ans تتحفظ فيه)';break;
    case 'mplus':cpMemAdd(1);break;
    case 'mminus':cpMemAdd(-1);break;
    case 'mode':cpModeMenu();break;
    case 'setup':cpSetup();break;
    case 'basemode':cpSetMode('BASE');break;
    case 'base':{CP.base=x;CP.menu=null;if(!CP.res){CP.tok=[];CP.cur=0}CP.err=null;break}
    case 'drg':cpMenu('DRG▸',[['1 ° (درجة)',()=>cpIns(['ᴰ'])],['2 ʳ (راديان)',()=>cpIns(['ᴿ'])],['3 ᵍ (جراد)',()=>cpIns(['ᴳ'])]],1);break;
    case 'const':if(cpBase()){cpNa();break}cpMenu('CONST',CPCONST.map((c,i)=>[(i+1)+' '+c[0],()=>cpIns(numToks(c[1]))]),1);break;
    case 'conv':if(cpBase()){cpNa();break}cpMenu('CONV (بتضرب في المعامل)',CPCONV.map((c,i)=>[(i+1)+' '+c[0],()=>cpIns(['×'].concat(numToks(c[1])))]),2);break;
    case 'clr':cpClr();break;
  }
}
/* ---------- العرض ---------- */
const CPDSP={'nPr':'P','nCr':'C','ᴇ':'×10','ᶠ':'⁄','Ran#':'Ran#','ᴰ':'°','ᴿ':'ʳ','ᴳ':'ᵍ','ˣ√':'ˣ√','Σ(':'Σ(','d/dx(':'d/dx(','asin(':'sin⁻¹(','acos(':'cos⁻¹(','atan(':'tan⁻¹(','asinh(':'sinh⁻¹(','acosh(':'cosh⁻¹(','atanh(':'tanh⁻¹('};
function cpDisp(tk,cur,showCur){
  let h='',sup=0,dm=0;
  for(let i=0;i<=tk.length;i++){
    if(showCur&&i===cur)h+='<span class="cu'+(CP.ins?'':' ov')+'"></span>';
    if(i===tk.length)break;
    const t=tk[i];let s=CPDSP[t]!==undefined?CPDSP[t]:t;
    const isd=/^[0-9.]$/.test(t);
    if(t==='°'){dm++;s=['°','′','″'][(dm-1)%3]}else if(!isd)dm=0;
    if(sup===1&&(t==='−'||t==='+')){h+='<sup>'+esc(s)+'</sup>';sup=2;continue}
    if(sup&&isd){h+='<sup>'+s+'</sup>';sup=2;continue}
    sup=t==='ᴇ'?1:0;
    h+=esc(s);
  }
  return h;
}
function cpFrHtml(fr,mixed){
  const n=Math.abs(fr.n),sg=fr.n<0?'−':'';
  if(mixed&&n>fr.d){const w=Math.floor(n/fr.d),r=n%fr.d;return sg+w+'<span class="fr"><i>'+r+'</i><i>'+fr.d+'</i></span>'}
  return sg+'<span class="fr"><i>'+n+'</i><i>'+fr.d+'</i></span>';
}
function cpResHtml(){
  if(CP.err)return '<span class="er">'+CP.err+'</span>';
  const r=CP.res;if(!r)return '';
  if(r.solve){const so=r.solve;return '<div class="sv">X = '+esc(cFmt(so.x,CP.cfg))+'</div><div class="sv sm">L−R = '+esc(cFmt(so.fx,CP.cfg))+'</div>'}
  const v=r.v;
  if(cpBase()){return esc(cBaseStr(v,CP.base))}
  if(r.fmt==='dms')return esc(cDms(v));
  if(r.fmt==='fact')return esc(String(v)+' = '+cFactor(v));
  const fr=cFrac(v),showFr=fr&&(CP.mathIO?!CP.dec:CP.dec);
  if(showFr)return CP.mathIO?cpFrHtml(fr,true):esc(cFracStr(fr,true));
  return esc(cFmt(v,CP.cfg,CP.eng));
}
function cpScreen(){
  if(CP.off)return '<div class="lcd off"></div>';
  const ind=[];
  if(CP.shift)ind.push('S');if(CP.alpha)ind.push('A');if(CP.hyp)ind.push('hyp');
  if(CP.M)ind.push('M');if(CP.pend&&CP.pend.type==='sto')ind.push('STO');if(CP.pend&&CP.pend.type==='rcl')ind.push('RCL');
  if(!CP.ins)ind.push('OVR');
  const right=[cpBase()?CP.base:(CP.u==='D'?'D':CP.u==='R'?'R':'G'),CP.cfg.fmt==='fix'?'FIX':CP.cfg.fmt==='sci'?'SCI':'',cpBase()?'BASE':(CP.mathIO?'Math':'Line')].filter(Boolean);
  let body;
  if(CP.menu){
    const m=CP.menu;
    body='<div class="mt">'+esc(m.t)+'</div><div class="mn c'+m.cols+'">'+m.items.map((it,i)=>'<button type="button" data-act="cpMenu" data-i="'+i+'">'+esc(it[0])+'</button>').join('')+'</div>';
  }else{
    const p=CP.pend,editing=p&&(p.type==='var'||p.type==='guess');
    let l1,l2;
    if(editing){
      const lab=p.type==='guess'?'X (تخمين)':p.names[p.i];
      l1=cpDisp(p.expr,0,false);
      l2='<span class="lb2">'+esc(lab)+'?</span> '+cpDisp(CP.tok,CP.cur,true);
    }else if(p&&(p.type==='fix'||p.type==='sci'||p.type==='rcl'||p.type==='sto'||p.type==='confirm')){
      l1=cpDisp(CP.tok,CP.cur,false);l2='<span class="msg">'+esc(CP.msg)+'</span>';
    }else{l1=cpDisp(CP.tok,CP.cur,!CP.res&&!CP.err);l2=cpResHtml()}
    body='<div class="l1" id="cpl1">'+l1+'</div><div class="l2">'+l2+'</div>';
  }
  return '<div class="ind"><span>'+ind.join(' ')+'</span><span>'+right.join(' ')+'</span></div>'+body;
}
function cpPaint(){
  const s=$('#cpscr');if(!s)return;
  s.innerHTML=cpScreen();
  const l=$('#cpl1');if(l){const c=l.querySelector('.cu');if(c)l.scrollLeft=Math.max(0,c.offsetLeft-l.clientWidth+30);else l.scrollLeft=0}
  const root=$('.cp');if(root){root.classList.toggle('cpbase',cpBase());
    root.querySelectorAll('[data-id=shift]').forEach(b=>b.classList.toggle('act',CP.shift));
    root.querySelectorAll('[data-id=alpha]').forEach(b=>b.classList.toggle('act',CP.alpha));
    root.querySelectorAll('[data-b]').forEach(b=>b.classList.toggle('act',cpBase()&&b.dataset.b===CP.base))}
  cpSave();
}
function cpKeyHtml(id){
  const k=CPK[id],al=k[2];
  return '<div class="ky"><div class="lb"><span class="sl">'+k[1]+'</span><span class="al'+(/^(DEC|HEX|BIN|OCT)$/.test(al)?' bs':'')+'">'+al+'</span></div><button type="button" class="kb '+k[3]+'" data-act="cpKey" data-id="'+id+'" aria-label="'+esc(k[0].replace(/<[^>]+>/g,''))+'">'+k[0]+'</button></div>';
}
function viewCalc(){
  const sp=(c)=>'<div style="grid-column:'+c+'"></div>';
  return `<div class="row between" style="margin-bottom:10px"><button class="btn sec sm" data-act="cpBack">→ رجوع للمزيد</button><h2 style="margin:0">🧮 الآلة الحاسبة العلمية</h2></div>
  <div class="cp${cpBase()?' cpbase':''}" dir="ltr">
   <div class="brand"><span>CASIO-style</span><i>NATURAL-V.P.A.M.</i></div>
   <div class="lcd" id="cpscr">${cpScreen()}</div>
   <div class="g6 top">
    <div class="ky"><div class="lb"><span class="sl">&nbsp;</span></div><button type="button" class="kb sh" data-act="cpKey" data-id="shift">SHIFT</button></div>
    <div class="ky"><div class="lb"><span class="al">&nbsp;</span></div><button type="button" class="kb ap" data-act="cpKey" data-id="alpha">ALPHA</button></div>
    <div class="padw"><div class="pad"><button type="button" class="pu" data-act="cpKey" data-id="up" aria-label="أعلى">▲</button><button type="button" class="pl" data-act="cpKey" data-id="left" aria-label="يسار">◀</button><span>REPLAY</span><button type="button" class="pr" data-act="cpKey" data-id="right" aria-label="يمين">▶</button><button type="button" class="pd" data-act="cpKey" data-id="down" aria-label="أسفل">▼</button></div></div>
    <div class="ky"><div class="lb"><span class="sl">SETUP</span></div><button type="button" class="kb sh" data-act="cpKey" data-id="mode" aria-label="MODE">MODE</button></div>
    <div class="ky"><div class="lb"><span class="al">&nbsp;</span></div><button type="button" class="kb sh" data-act="cpKey" data-id="on">ON</button></div>
   </div>
   <div class="g6">${cpKeyHtml('calc').replace('class="ky"','class="ky" style="grid-column:1"')}${cpKeyHtml('int').replace('class="ky"','class="ky" style="grid-column:2"')}${cpKeyHtml('inv').replace('class="ky"','class="ky" style="grid-column:5"')}${cpKeyHtml('logb').replace('class="ky"','class="ky" style="grid-column:6"')}</div>
   ${CPG6.map(r=>'<div class="g6">'+r.map(cpKeyHtml).join('')+'</div>').join('')}
   <div class="g6 lg"><button type="button" class="kb sm2" data-b="DEC" data-act="cpBase" data-id="DEC">DEC</button><button type="button" class="kb sm2" data-b="HEX" data-act="cpBase" data-id="HEX">HEX</button><button type="button" class="kb sm2" data-b="BIN" data-act="cpBase" data-id="BIN">BIN</button><button type="button" class="kb sm2" data-b="OCT" data-act="cpBase" data-id="OCT">OCT</button><button type="button" class="kb sm2" data-act="cpLog" data-id="and">and</button><button type="button" class="kb sm2" data-act="cpLog" data-id="or">or</button></div>
   <div class="g6 lg"><button type="button" class="kb sm2" data-act="cpLog" data-id="xor">xor</button><button type="button" class="kb sm2" data-act="cpLog" data-id="xnor">xnor</button><button type="button" class="kb sm2" data-act="cpLog" data-id="Not(">Not</button><button type="button" class="kb sm2" data-act="cpLog" data-id="Neg(">Neg</button><span style="grid-column:5/7" class="mut2">BASE-N</span></div>
   ${CPG5.map(r=>'<div class="g5">'+r.map(cpKeyHtml).join('')+'</div>').join('')}
  </div>
  <details class="card" style="margin-top:14px"><summary><b>إزاي أستخدمها؟</b></summary>
   <div class="mut" style="line-height:1.9;margin-top:8px">
   • <b>SHIFT</b> بتفعّل الوظيفة الصفراء فوق الزرار، و<b>ALPHA</b> بتفعّل الحرف الأحمر (A–F, X, Y, M). كل واحدة بتتطبّق على ضغطة واحدة.<br>
   • <b>MODE</b>: COMP للحساب العادي، <b>BASE-N</b> للنظام الثنائي والسداسي عشر (SHIFT+3 برضه). <b>SHIFT+MODE</b>: الإعدادات (درجات/راديان، Fix/Sci/Norm، شكل العرض).<br>
   • <b>S⇔D</b> بتبدّل النتيجة بين الكسر والعشري، و<b>°′″</b> (بعد النتيجة) بتحوّلها لدرجات/دقايق/ثواني.<br>
   • <b>CALC</b> بتحسب تعبير فيه متغيرات، و<b>SHIFT+CALC</b> (SOLVE) بتحل معادلة بـ X (اكتب = بـ ALPHA+CALC). <b>STO</b>/<b>RCL</b> للتخزين والاسترجاع.<br>
   • الأسهم ◀ ▶ للتنقل جوه التعبير، و▲ ▼ للتعبيرات السابقة. من الكيبورد: الأرقام والعمليات و Enter و Backspace و Esc.<br>
   • 🚧 المصفوفات والمتجهات والإحصاء والأعداد المركبة والمعادلات لسه مش متاحة.</div></details>`;
}
Object.assign(A,{
  cpOpen(){calcPage=true;render()},
  cpBack(){calcPage=false;render();window.scrollTo(0,0)},
  cpKey(d){cpPress(d.id==='mode'?(CP.shift?'setupx':'modex'):d.id)},
  cpMenu(d){cpPickMenu(+d.i);cpPaint()},
  cpBase(d){if(CP.mode!=='BASE'){cpSetMode('BASE')}cpAction('base:'+d.id);cpPaint()},
  cpLog(d){if(CP.mode!=='BASE'){cpSetMode('BASE')}cpIns([d.id]);cpPaint()}
});
// MODE / SETUP بيتعاملوا مع SHIFT عن طريق الأسماء دي
CPK.modex=['MODE','SETUP','','sh','x:mode','x:setup',''];CPK.setupx=CPK.modex;
document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('.cp button'))e.preventDefault()});
document.addEventListener('keydown',e=>{
  if(!(tab==='more'&&calcPage)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target.closest&&e.target.closest('input,textarea,select,button,a,summary,dialog[open]'))return;
  const m={'0':'d0','1':'d1','2':'d2','3':'d3','4':'d4','5':'d5','6':'d6','7':'d7','8':'d8','9':'d9','.':'dot','+':'plus','-':'minus','*':'mul','/':'div','(':'lp',')':'rp','^':'pow','Enter':'eq','=':'eq','Backspace':'del','Escape':'ac','ArrowLeft':'left','ArrowRight':'right','ArrowUp':'up','ArrowDown':'down','%':'pct'}[e.key];
  if(!m)return;e.preventDefault();
  if(m==='pct'){CP.shift=true;cpPress('lp');return}
  if(m==='pow'){cpPress('pow');return}
  cpPress(m);
});

/* ===== شاشة "إضافة عملية جديدة" (صوت / كتابة / يدوي) ===== */
const DEFPAYS=['كاش','Instapay','Vodafone Cash'];
const payList=()=>S.pays&&S.pays.length?S.pays:DEFPAYS;
const SRC=window.SpeechRecognition||window.webkitSpeechRecognition;
const PAYKW=[['محفظ',['محفظه','فودافون','اتصالات','اورنج','wallet']],['كاش',['كاش','نقدي','نقدا','cash']],['انستا',['انستاباي','انستا','instapay','البنك']],['بطاق',['فيزا','كارت','بطاقه','ماستر','visa','ائتمان']],['بنك',['بنك','تحويل','انستاباي','instapay']]];
const NUMW=(()=>{const m={};const add=(v,...w)=>w.forEach(x=>m[normAr(x)]=v);
 add(0,'صفر');add(1,'واحد','واحده');add(2,'اتنين','اثنين','اثنان');add(3,'تلاته','ثلاثه');add(4,'اربعه','اربع');add(5,'خمسه','خمس');add(6,'سته','ست');add(7,'سبعه','سبع');add(8,'تمانيه','ثمانيه','تمن','تمان','ثمان');add(3,'تلات','ثلاث');add(9,'تسعه','تسع');add(10,'عشره','عشر');
 add(11,'احداشر','احدعشر');add(12,'اتناشر','اثناعشر');add(13,'تلتاشر','ثلاثهعشر');add(14,'اربعتاشر');add(15,'خمستاشر');add(16,'ستاشر');add(17,'سبعتاشر');add(18,'تمنتاشر');add(19,'تسعتاشر');
 add(20,'عشرين');add(30,'ثلاثين','تلاتين');add(40,'اربعين');add(50,'خمسين');add(60,'ستين');add(70,'سبعين');add(80,'ثمانين','تمانين');add(90,'تسعين');
 add(100,'ميه','مايه','مئه','مائه');add(200,'ميتين','مئتين','مائتين');add(300,'تلتميه','ثلاثمائه','تلاتميه');add(400,'ربعميه','اربعمائه');add(500,'خمسميه','خمسمائه');add(600,'ستميه','ستمائه');add(700,'سبعميه','سبعمائه');add(800,'تمنميه','ثمانميه','ثمانمائه');add(900,'تسعميه','تسعمائه');
 add(11,'حداشر');add(12,'اطناشر');add(13,'تلطاشر');add(14,'اربعطاشر');add(15,'خمسطاشر');add(16,'سطاشر');add(17,'سبعطاشر');add(18,'تمنطاشر');add(19,'تسعطاشر');
 add(100,'ميت');add(300,'تلتميت','تلاتميت');add(400,'ربعميت');add(500,'خمسميت');add(600,'ستميت');add(700,'سبعميت');add(800,'تمنميت');add(900,'تسعميت');
 add(1000,'الف','الفا');add(2000,'الفين');add(1001,'الاف','تلاف','تالاف');add(1e6,'مليون','ملايين');add(2e6,'مليونين');
 // «تلات تلاف» و«خمستلاف»: الآلاف زي ما بتتنطق (كلمة أو كلمتين)
 [[3,'تلات','تلت'],[4,'اربع','ربع'],[5,'خمس'],[6,'ست'],[7,'سبع'],[8,'تمن','تمان'],[9,'تسع'],[10,'عشر']].forEach(([n,...st])=>st.forEach(s=>{
  add(n*1000,s+'تلاف',s+'تالاف',s+'الاف',...(s.endsWith('ت')?[s+'لاف']:[]));if(!s.endsWith('ت')&&s!=='ربع')add(n,s+'ت')}));
 return m})();
// كلمات ليها معنى تاني («ست»، «ميت»): بتتحسب رقم بس لو اللي بعدها آلاف أو مئات
const NUMCOND=new Set(['ست','تمن','تمان','عشر','ميت','خمست','اربعت','سبعت','تسعت','تمنت','تمانت','عشرت','تلتميت','تلاتميت','ربعميت','خمسميت','ستميت','سبعميت','تمنميت','تسعميت'].map(normAr));
const FRACW={'نص':.5,'نصف':.5,'ربع':.25};
const UNITW=new Set(['كيلو','ك','لتر','متر','ساعه','دسته','وقيه','جرام','طن','يوم','شهر','سنه'].map(normAr));
const FILLW=['دفعت','صرفت','اشتريت','جبت','دفعنا','صرفنا','حاسب','حسبت','سجل','ضيف','اضف','عملت','خدت','دفع','صرف','اشترينا','وصرفت','ودفعت'];
const CONNW=['و','وكمان','كمان','بعدين','وبعدين','ثم','وايضا','كذلك'];
const GENW=['مصروف','مصاريف','مصروفات','حاجه','حاجات','عام','متفرقات'];
function wordNums(toks){
  const N=toks.map(normAr),isD=i=>/^\d+(\.\d+)?$/.test(toks[i]||'');
  const raw=n=>NUMW[n]!==undefined?[n,NUMW[n]]:n&&n.length>2&&n[0]==='و'&&NUMW[n.slice(1)]!==undefined?[n.slice(1),NUMW[n.slice(1)]]:null;
  const big=i=>{const r=raw(N[i]||'');return!!r&&(r[1]===1000||r[1]===1001||r[1]===1e6)};
  const val=i=>{const r=raw(N[i]||'');return!r||(NUMCOND.has(r[0])&&!big(i+1))?undefined:r[1]};
  // «ونص» / «و ربع» / «الا ربع» بعد الرقم على طول، ومش قبل وحدة («ونص كيلو»)
  const frac=i=>{
    let n=N[i]||'',k=1,sg=1;
    if(n==='و'||n==='الا'){sg=n==='الا'?-1:1;n=N[i+1]||'';k=2}else if(n[0]==='و'&&FRACW[n.slice(1)])n=n.slice(1);else return null;
    return FRACW[n]&&!UNITW.has(N[i+k]||'')?{v:sg*FRACW[n],k}:null};
  const cur$=i=>CURW.has(N[i]);
  const out=[];let i=0;
  while(i<toks.length){
    // «نص جنيه» لوحدها
    if(FRACW[N[i]]&&cur$(i+1)){out.push(String(FRACW[N[i]]));i++;continue}
    const dig=isD(i);
    if(dig?!(big(i+1)||frac(i+1)||(cur$(i+1)&&frac(i+2))):val(i)===undefined){out.push(toks[i]);i++;continue}
    let total=0,cur=0,j=i,unit=1;
    if(dig){cur=parseFloat(toks[i]);j++}
    while(j<toks.length){
      const x=val(j);
      if(x===undefined){if(N[j]==='و'&&j+1<toks.length&&val(j+1)!==undefined&&(cur||total)){j++;continue}break}
      if(x===1e6){total=(total+cur||1)*1e6;cur=0;unit=1e6}
      else if(x===1000||x===1001){total+=(cur||1)*1000;cur=0;unit=1000}
      else if(x>=1000){total+=x;unit=x>=1e6?1e6:1000}else{cur+=x;unit=1}
      j++;
    }
    let f=frac(j);
    if(!f&&cur$(j)){f=frac(j+1);if(f){j++;unit=1}}
    if(f){cur+=f.v*unit;j+=f.k} // «ألف ونص» = 1500، «خمسة ونص» = 5.5
    out.push(String(Math.round((total+cur)*100)/100));i=j;
  }
  return out;
}
function parseMulti(text){
  let s=String(text||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/[\d][\d.,،]*\d/g,cleanNum);
  s=s.replace(/[،؛;,]/g,' , ').replace(/(\d)\s*(?:ج\.?م|جم|ج)(?=\s|$)/g,'$1 جنيه').replace(/(^|\s)و(?=\d)/g,'$1و ').replace(/(\d)(?=[؀-ۿ])/g,'$1 ').replace(/([؀-ۿ])(?=\d)/g,'$1 ');
  let toks=s.split(/\s+/).filter(Boolean);
  const known=w=>!!catFromWords([w])||PAYKW.some(g=>g[1].includes(normAr(w)))||FILLW.map(normAr).includes(normAr(w))||GENW.map(normAr).includes(normAr(w));
  toks=toks.flatMap(t=>{const n=normAr(t);if(n.length>2&&n[0]==='و'&&!/^\d/.test(n)&&known(t.slice(1))&&!known(t))return['و',t.slice(1)];return[t]});
  toks=wordNums(toks);
  const isAmt=t=>/^\d+(\.\d+)?$/.test(t),FILL=new Set(FILLW.map(normAr)),CONN=new Set(CONNW.map(normAr));
  const isConn=w=>w===','||CONN.has(normAr(w));
  const clean=ws=>ws.filter(w=>{const n=normAr(w);return w!==','&&!CURW.has(n)&&!CURW.has(w)&&!FILL.has(n)});
  const idx=[];toks.forEach((t,i)=>{if(isAmt(t))idx.push(i)});
  if(!idx.length){const w=clean(toks.filter(x=>!isConn(x)));return w.length?[mkDraft(null,w)]:[]}
  const descs=idx.map(()=>[]);
  const patB=clean(toks.slice(0,idx[0]).filter(w=>!isConn(w))).length>0;
  if(patB){
    idx.forEach((ai,k)=>{descs[k]=toks.slice(k?idx[k-1]+1:0,ai).filter(w=>!isConn(w))});
    const L=idx.length-1;descs[L]=descs[L].concat(toks.slice(idx[L]+1).filter(w=>!isConn(w)));
  }else{
    idx.forEach((ai,k)=>{
      const W=toks.slice(ai+1,k+1<idx.length?idx[k+1]:toks.length),ci=W.findIndex(isConn);
      const left=(ci<0?W:W.slice(0,ci)).filter(w=>!isConn(w)),right=ci<0?[]:W.slice(ci+1).filter(w=>!isConn(w));
      descs[k]=descs[k].concat(left);
      if(k+1<idx.length)descs[k+1]=right.concat(descs[k+1]);else descs[k]=descs[k].concat(right);
    });
  }
  return idx.map((ai,k)=>mkDraft(parseFloat(toks[ai]),descs[k]));
}
// اسم الحساب لو اتقال مع المصروف: بيتشال من الوصف ويتخصم منه
function findAcc(words){
  const n=words.map(normAr),hit=new Set();let acc='';
  const take=(re,name)=>{if(acc)return;for(let i=0;i<n.length;i++)for(let len=2;len>=1;len--){if(i+len<=n.length&&re.test(n.slice(i,i+len).join(' '))){acc=name;for(let k=0;k<len;k++)hit.add(i+k);return}}};
  const P='^(?:و)?(?:ب)?(?:ال)?';
  const visa=accNames().find(x=>normAr(x).includes('فيزا'));
  take(new RegExp(P+'(?:فودافون كاش|vodafone cash|محفظه|wallet)$','i'),'Vodafone Cash');
  take(new RegExp(P+'(?:انستا ?باي|insta ?pay|بنك|حساب البنكي)$','i'),'Instapay');
  take(new RegExp(P+'(?:فيزا|visa)$','i'),visa||'Instapay');
  for(const x of accNames())if(!['كاش','Instapay','Vodafone Cash'].includes(x)){const k=normAr(x);if(k)take(new RegExp('^(?:و)?(?:ب)?'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$','i'),x)}
  take(new RegExp(P+'(?:كاش|نقدي|نقدا|cash)$','i'),'كاش');
  return{acc,words:words.filter((_,i)=>!hit.has(i))};
}
function mkDraft(amount,words){
  const found=findAcc(clean2(words));words=found.words;
  let cat=null,drop=-1,guess=false;
  if(words.length){const nn=normAr(words.join(' ')),h=S.expenses.slice().reverse().find(e=>e.note&&normAr(e.note)===nn&&S.cats.some(k=>k.id===e.cat));if(h)cat=h.cat}
  if(!cat){const r=catFromWords(words);if(r){cat=r.cat;drop=r.byName?r.idx:-1}}
  let note=words.filter((_,i)=>i!==drop).join(' ');
  if(!cat){
    const o=S.cats.find(k=>/اخر/.test(normAr(k.name)))||S.cats[S.cats.length-1];
    cat=o.id;
    if(words.length&&words.every(w=>GENW.map(normAr).includes(normAr(w)))){note=''}else guess=true;
  }
  const pay=found.acc;
  return{amount:amount>0?amount:null,cat,note,guess,pay};
}
function clean2(ws){const F=new Set(FILLW.map(normAr));return ws.filter(w=>{const n=normAr(w);return w!==','&&!CURW.has(n)&&!CURW.has(w)&&!F.has(n)&&!CONNW.map(normAr).includes(n)})}
const draftOk=d=>d.amount>0&&!d.guess;
/* ---------- فتح وقفل ---------- */
function openAdd(o){
  o=o||{};
  const ex=o.edit&&S.expenses.find(x=>x.id===o.edit);
  AD={acc:o.edit?((ex&&ex.pay)||''):((o.fill&&o.fill.pay)||accDefault()),tab:o.edit?'manual':(o.tab||'manual'),date:o.date||D||todayStr(),edit:o.edit||null,review:null,fill:o.fill||null};
  let el=document.getElementById('addscr');if(el)el.remove();
  el=document.createElement('div');el.id='addscr';el.className='addscr';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','adt');
  document.body.appendChild(el);document.body.classList.add('adopen');
  adPaint();
  const f=el.querySelector('.adtabs .on')||el.querySelector('button');if(f&&!o.edit)f.focus();
}
function closeAdd(){
  recCancel();
  const el=document.getElementById('addscr');if(el)el.remove();
  document.body.classList.remove('adopen');AD=null;
}
function adTabs(){
  if(AD.edit)return'';
  return`<div class="adtabs" role="tablist">${[['manual','✍️ يدوي','Manual'],['voice','🎤 صوت','Voice'],['text','⌨️ كتابة','Text']].map(t=>`<button type="button" role="tab" aria-selected="${AD.tab===t[0]}" class="${AD.tab===t[0]?'on':''}" data-act="adTab" data-id="${t[0]}">${t[1]} <small>${t[2]}</small></button>`).join('')}</div>`;
}
function adVoice(){
  const R=REC,txt=esc(R?recText()||R.prev:AD.voiceText||''),F=!R&&AD.vfail;
  const top=R?`<button type="button" class="mic rec" id="rstop" data-act="adRecStop" aria-label="إيقاف التسجيل" ${R.stopping?'disabled':''}><b></b></button>
  <div class="recbox" style="margin-top:18px"><div class="row between"><span class="row"><span class="rdot"></span><b id="vlab" aria-live="polite">${recLabel()}</b></span><span class="rtime" id="rtime" dir="ltr">${recClock()}</span></div>
  <div class="row" style="margin-top:10px"><button type="button" class="btn sec" data-act="adRecCancel">إلغاء</button><div class="wave" id="rwave" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="animation-delay:-${(i*7%11)/10}s"></i>`).join('')}</div></div>
  <div class="mut" id="rhint" style="text-align:center;margin-top:8px">${recHint()}</div></div>`:`<button type="button" class="mic" data-act="adMic" aria-label="ابدأ التسجيل"><svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg></button>
  <div class="vlab" id="vlab" aria-live="polite">اضغط للتسجيل</div>${F?`<div class="vfail" role="alert"><b>⚠️ ${esc(F.msg)}</b><div style="margin:8px 0">البديل المتاح: دوس الزرار ده، وبعدين دوس 🎤 اللي في كيبورد الموبايل واتكلم.</div><button type="button" class="btn sm" data-act="adKb">⌨️ اتكلم من الكيبورد</button><details style="margin-top:10px"><summary class="mut">تفاصيل الفحص (صوّرها لو المشكلة مستمرة)</summary><pre>${esc(F.log)}</pre></details></div>`:''}`;
  return`<div class="vbox">${top}</div>
  <label for="vTxt">راجع النص (تقدر تعدّله قبل التحليل)</label><textarea id="vTxt" rows="3" placeholder="مثال: دفعت 20 جنيه فطار و15 جنيه مواصلات و50 جنيه غداء">${txt}</textarea>
  ${R?'':'<button type="button" class="btn" style="width:100%;margin-top:10px" data-act="adVoiceGo">تحليل ومراجعة</button>'}
  <div class="mut" style="margin-top:8px">تقدر تقول أكتر من مصروف في جملة واحدة، ومفيش حاجة بتتحفظ قبل ما تراجعها وتدوس «حفظ».</div>`;
}
/* ---------- التسجيل الصوتي ---------- */
let MICPERM='';
try{navigator.permissions.query({name:'microphone'}).then(p=>{MICPERM=p.state;p.onchange=()=>MICPERM=p.state},()=>{})}catch(e){}
const isAndroid=()=>/android/i.test(navigator.userAgent);
const recText=()=>REC?(REC.done+' '+REC.cur).trim():'';
const recLabel=()=>REC.stopping?'بنوقف التسجيل…':REC.started?'جاري التسجيل… اتكلم':'بنفتح الميكروفون…';
function recSecs(){return REC&&REC.t0?Math.floor((Date.now()-REC.t0)/1000):0}
function recClock(){const s=recSecs();return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
const recHint=()=>!recText()&&recSecs()>=8?'لسه مفيش كلام واصل. قرّب الموبايل واتكلم بوضوح.':'لما تخلص كلامك دوس على المربع الأحمر';
function recPaint(){if(!REC)return;const t=$('#rtime'),l=$('#vlab'),b=$('#rstop'),h=$('#rhint');if(t)t.textContent=recClock();if(l)l.textContent=recLabel();if(b)b.disabled=REC.stopping;if(h)h.textContent=recHint()}
function recTalk(){const w=$('#rwave');if(!w)return;w.classList.add('talk');clearTimeout(recTalk.t);recTalk.t=setTimeout(()=>w.classList.remove('talk'),900)}
// سجل أحداث للتشخيص على الموبايل
function recLog(R,m){if(R.log.length<40)R.log.push(((Date.now()-R.born)/1000).toFixed(1)+'s '+m)}
function recDiag(R){return['page: '+location.protocol+' secure='+window.isSecureContext,'SpeechRecognition: '+(SRC?'yes':'no'),'mic permission: '+(MICPERM||'unknown'),navigator.userAgent].concat(R?R.log:[]).join('\n')}
function micFail(code,R){
  if(!AD)return;
  const M_={nosupport:'المتصفح ده مفيهوش تحويل الكلام لنص.',
    'not-allowed':'إذن الميكروفون مرفوض. اسمح بيه من إعدادات الموقع جنب العنوان، ومن إعدادات الموبايل ← التطبيقات ← المتصفح ← الأذونات.',
    'service-not-allowed':'خدمة التعرف على الكلام مقفولة. تأكد إن تطبيق Google متفعّل وليه إذن الميكروفون.',
    'audio-capture':'الميكروفون مش متاح، أو في تطبيق تاني مستخدمه.',
    network:'تحويل الكلام محتاج نت، والاتصال بالخدمة فشل.',
    'language-not-supported':'خدمة المتصفح دي مش بتدعم العربي المصري.',
    nostart:'خدمة التعرف على الكلام في المتصفح ده ما اشتغلتش.',
    nosound:'التسجيل خلص ومفيش أي صوت وصل للمتصفح.',
    nomatch:'التسجيل خلص، بس الكلام ما اتحولش لنص.'};
  let msg=M_[code]||'التسجيل الصوتي ما اشتغلش ('+code+').';
  if(/^(file|content):$/.test(location.protocol))msg='إنت فاتح التطبيق كملف من الموبايل، والميكروفون مش بيشتغل بالطريقة دي حتى في Chrome. لازم تفتحه من رابط يبدأ بـ https.';
  AD.vfail={msg,log:recDiag(R)+'\nresult: '+code};adPaint();
}
function recStart(){
  if(REC||!AD)return;
  AD.vfail=null;
  if(!SRC){micFail('nosupport');return}
  const R=REC={r:null,prev:AD.voiceText||'',done:'',cur:'',born:Date.now(),t0:0,started:false,sound:false,stopping:false,err:'',quick:0,timer:0,watch:0,log:[]};
  R.timer=setInterval(recPaint,250);
  const md=navigator.mediaDevices;
  // الإذن متاخد قبل كده: نبدأ فوراً من نفس الضغطة
  if(MICPERM==='granted'||!md||!md.getUserMedia){recLog(R,md?'permission already granted':'getUserMedia unavailable');recGo();return}
  adPaint();recLog(R,'asking permission');
  md.getUserMedia({audio:true}).then(st=>{
    // لازم نقفل الميكروفون قبل التعرف على الكلام: أندرويد مش بيديه لاتنين مع بعض
    st.getTracks().forEach(t=>t.stop());MICPERM='granted';
    if(REC!==R)return;recLog(R,'permission ok');
    setTimeout(()=>{if(REC===R)recGo()},300);
  },err=>{
    if(REC!==R)return;recLog(R,'getUserMedia '+err.name);recCancel();
    micFail(err.name==='NotAllowedError'||err.name==='SecurityError'?'not-allowed':'audio-capture',R);
  });
}
function recGo(){
  const R=REC;
  if(!recListen()){recCancel();micFail('nostart',R);return}
  R.watch=setTimeout(()=>{if(REC===R&&!R.started){recCancel();micFail('nostart',R)}},8000);
  adPaint();
}
// بنسمع على جلسات ورا بعض لحد ما المستخدم يدوس إيقاف، والنص بيتجمع ومش بيتمسح
function recListen(){
  const R=REC,r=new SRC(),began=Date.now();
  r.lang='ar-EG';r.interimResults=true;r.maxAlternatives=1;
  r.continuous=!isAndroid(); // الوضع المستمر على أندرويد مش مستقر
  const mine=()=>REC===R&&R.r===r;
  const live=()=>{R.started=true;if(!R.t0)R.t0=Date.now();recPaint()};
  r.onstart=()=>{if(!mine())return;recLog(R,'onstart');live()};
  r.onaudiostart=()=>{if(mine())recLog(R,'onaudiostart')};
  r.onsoundstart=()=>{if(mine()){R.sound=true;recLog(R,'onsoundstart');recTalk()}};
  r.onspeechstart=()=>{if(mine()){R.sound=true;recLog(R,'onspeechstart');recTalk()}};
  r.onnomatch=()=>{if(mine()){R.sound=true;recLog(R,'onnomatch')}};
  r.onresult=e=>{
    if(!mine())return;
    const segs=[];
    for(let i=0;i<e.results.length;i++){
      const t=((e.results[i][0]||{}).transcript||'').trim();if(!t)continue;
      // أندرويد أحياناً بيكرر الجملة وهي بتطول: ناخد الأطول بس
      if(isAndroid()&&segs.length&&t.startsWith(segs[segs.length-1]))segs[segs.length-1]=t;else segs.push(t);
    }
    recLog(R,'onresult '+segs.join(' ').length+' chars');
    if(!segs.length)return; // نتيجة فاضية ما تمسحش اللي اتسمع
    R.cur=segs.join(' ');R.sound=true;live();
    const box=$('#vTxt');if(box)box.value=recText();recTalk();
  };
  r.onerror=e=>{
    if(!mine())return;recLog(R,'onerror '+e.error);
    if(['not-allowed','service-not-allowed','audio-capture','network','language-not-supported'].includes(e.error)){
      R.err=e.error;setTimeout(()=>{if(REC===R)recFinish()},300); // بعض المتصفحات ما بتبعتش onend
    }
  };
  r.onend=()=>{
    if(!mine())return;recLog(R,'onend');
    R.done=recText();R.cur='';
    if(R.stopping||R.err){recFinish();return}
    R.quick=Date.now()-began<700?R.quick+1:0;
    if(R.quick>=4||!recListen()){R.err=R.err||'nostart';recFinish()}
  };
  R.r=r;
  try{r.start();return true}catch(e){recLog(R,'start() threw '+e.name);return false}
}
function recStop(){
  const R=REC;if(!R||R.stopping)return;
  recLog(R,'stop pressed');
  if(!R.r){recCancel();adPaint();return} // لسه بنطلب الإذن
  R.stopping=true;recPaint();
  try{R.r.stop()}catch(e){}
  // بنستنى آخر نتيجة، ولو المتصفح ما ردّش بننهي بنفسنا
  setTimeout(()=>{if(REC===R)recFinish()},recText()?2000:5000);
}
function recCancel(){
  const R=REC;if(!R)return null;
  REC=null;clearInterval(R.timer);clearTimeout(R.watch);
  const r=R.r;if(r){try{r.onstart=r.onaudiostart=r.onsoundstart=r.onspeechstart=r.onnomatch=r.onresult=r.onerror=r.onend=null;r.abort()}catch(e){}}
  return R;
}
// نهاية التسجيل: النص بيروح لخانة المراجعة، ومفيش حفظ تلقائي
function recFinish(){
  const R=recCancel();if(!R||!AD)return;
  const heard=(R.done+' '+R.cur).trim();
  if(heard){AD.voiceText=heard;adPaint();toast(R.err?'التسجيل وقف، راجع النص اللي وصل':'راجع النص وبعدين دوس «تحليل ومراجعة»');return}
  micFail(R.err||(R.sound?'nomatch':'nosound'),R);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&REC&&REC.started)recFinish()});
document.addEventListener('input',e=>{if(e.target.id==='vTxt'&&AD)AD.voiceText=e.target.value});
function adText(){
  return`<label for="tTxt">اكتب المصروف في جملة عادية</label><textarea id="tTxt" rows="3" placeholder="مثال: دفعت 75 جنيه غداء"></textarea>
  <button type="button" class="btn" style="width:100%;margin-top:10px" data-act="adTextGo">تحليل وإضافة</button>
  <div class="mut" style="margin-top:8px">ممكن أكتر من مصروف: «20 فطار و15 مواصلات». لو مش متأكد من المبلغ أو النوع هعرضه عليك تراجعه الأول.</div>`;
}
function adManual(){
  const e=AD.edit?S.expenses.find(x=>x.id===AD.edit):null,f=AD.fill||{};
  const cat=e?e.cat:(f.cat&&S.cats.some(k=>k.id===f.cat)?f.cat:S.cats[0].id);
  return`<label for="eAmt">المبلغ (${CUR})</label><input id="eAmt" type="text" inputmode="decimal" dir="ltr" placeholder="0" autocomplete="off" value="${e?grossOf(e):f.amount||''}">${e&&e.ref&&e.ref.length?`<div class="mut" style="margin-top:4px">↩️ رجعلك منه ${money(refSum(e))}، والمحسوب في المصاريف ${money(e.amount)}</div>`:''}
  <label for="eCat">التصنيف</label><select id="eCat">${S.cats.map(k=>`<option value="${k.id}" ${k.id===cat?'selected':''}>${k.icon} ${esc(k.name)}</option>`).join('')}</select>
  <label for="eNote">وصف العملية</label><input id="eNote" type="text" value="${e?esc(e.note):esc(f.note||'')}">
  <div class="row" style="margin-top:14px"><button type="button" class="btn" style="flex:1" data-act="saveExpense">${e?'حفظ التعديل':'إضافة'}</button>${e?'<button type="button" class="btn sec" data-act="adClose">إلغاء</button>':''}</div>
  ${e?'':'<div class="row wrapx" style="margin-top:10px"><button type="button" class="btn sec sm" data-act="splitAdd">✂️ قسّم الفاتورة على أنواع</button><button type="button" class="btn sec sm" data-act="pasteSms">📩 لصق رسالة بنك</button></div>'}`;
}
function adReview(){
  const rows=AD.review.map((d,i)=>{const bad=!draftOk(d);return`<div class="rv${bad?' warn':''}">
   <div class="rvl"><input class="rvA" dir="ltr" inputmode="decimal" placeholder="المبلغ" aria-label="المبلغ" data-rv="amount" data-i="${i}" value="${d.amount||''}"><select aria-label="التصنيف" data-rv="cat" data-i="${i}">${S.cats.map(k=>`<option value="${k.id}" ${k.id===d.cat?'selected':''}>${k.icon} ${esc(k.name)}</option>`).join('')}</select></div>
   <div class="rvl"><input type="text" placeholder="وصف" aria-label="الوصف" data-rv="note" data-i="${i}" value="${esc(d.note)}"><select aria-label="وسيلة الدفع" data-rv="pay" data-i="${i}">${accNames().map(p=>`<option value="${esc(p)}" ${p===(d.pay||(d.kind==='income'?ACC_BANK:AD.acc))?'selected':''}>${esc(p)}</option>`).join('')}</select><button type="button" class="btn bad sm" data-act="adRvDel" data-i="${i}" aria-label="حذف">✕</button></div>
   ${bad?`<div class="warn" style="font-size:12.5px">⚠️ ${!(d.amount>0)?'المبلغ مش واضح':'النوع مش واضح (اخترت '+esc(catOf(d.cat).name)+')'}، راجعه.</div>`:''}</div>`}).join('');
  return`<div class="card"><b>راجع قبل الحفظ</b><div class="mut" style="margin:4px 0 8px">عدّل أي حاجة، وبعدين احفظ.</div>${rows}
  <div class="row" style="margin-top:12px"><button type="button" class="btn" style="flex:1" data-act="adRvSave">حفظ (${AD.review.length})</button><button type="button" class="btn sec" data-act="adRvBack">رجوع</button></div></div>`;
}
function adQuickHtml(){
  if(AD.edit||AD.review)return'';
  quickList=S.quick.filter(q=>S.cats.some(k=>k.id===q.cat)).concat(frequent());
  const label=q=>{const k=catOf(q.cat);return`${k.icon} ${esc(q.note||k.name)} <b>${fmt(q.amount)}</b>`};
  return`<div class="card" id="adquick"><div class="row between" style="margin-bottom:8px"><b>⚡ إضافة سريعة</b><span class="row"><button type="button" class="btn sec sm" data-act="addQuick">+ زرار</button>${S.quick.length?'<button type="button" class="btn sec sm" data-act="manageQuick">تعديل</button>':''}</span></div>${quickList.length?`<div class="quick">${quickList.map((q,i)=>`<button type="button" class="btn sec" data-act="adUseQuick" data-id="${i}">${label(q)}</button>`).join('')}</div>`:'<div class="mut">دوس "+ زرار" واعمل مثلاً: مواصلات 50.</div>'}</div>`;
}
function adPaint(){
  const el=document.getElementById('addscr');if(!el||!AD)return;
  const body=AD.review?adReview():AD.tab==='voice'?adVoice():AD.tab==='text'?adText():adManual();
  const day=AD.date;
  el.innerHTML=`<div class="adin"><div class="adhead"><button type="button" class="adback" data-act="adClose" aria-label="رجوع">${CHEV_R}</button><h2 id="adt">${AD.edit?'تعديل عملية':'إضافة عملية جديدة'} <small>${AD.edit?'Edit Transaction':'Add Transaction'}</small></h2></div>
  ${AD.review?'':adTabs()}
  <div class="card adate" id="adwhen"><label for="eDate">📅 تاريخ العملية</label><input id="eDate" type="date" value="${day}"><div class="mut" style="margin-top:4px">${dayName(day)} ${shortD(day)}</div>${adAccHtml()}</div>
  <div class="card" id="adbody">${AD.review?'':body}</div>
  ${AD.review?body:''}${adQuickHtml()}</div>`;
  if(AD.review)el.querySelector('#adbody').remove();
  if(window.adOrder)adOrder();
}
function adQuickPaint(){const q=document.getElementById('adquick');if(!q||!AD)return;const t=document.createElement('div');t.innerHTML=adQuickHtml();if(t.firstElementChild)q.replaceWith(t.firstElementChild)}
/* ---------- حفظ ---------- */
function toastUndo(msg,ids){
  let el=document.getElementById('toastu');if(!el){el=document.createElement('div');el.id='toastu';document.body.appendChild(el)}
  el.innerHTML='<span></span><button type="button">تراجع</button>';el.firstChild.textContent=msg;el.classList.add('show');
  el.querySelector('button').onclick=()=>{S.expenses=S.expenses.filter(x=>!ids.includes(x.id));save();el.classList.remove('show');toast('اتلغى ✅');render()};
  clearTimeout(toastUndo.t);toastUndo.t=setTimeout(()=>el.classList.remove('show'),7000);
}
function adCommit(drafts,date){
  const ids=[];
  const from=new Set();
  drafts.forEach(d=>{const id=uid();ids.push(id);const x={id,amount:d.amount,cat:d.cat,date,note:d.note||'',pay:d.pay||(AD&&AD.acc)||accDefault()};from.add(x.pay);S.expenses.push(x)});
  saveUI();save();closeAdd();setDay(date);
  const over=S.dayLimit&&sum(daily(date,date),'amount')>S.dayLimit;
  toastUndo((over?'⚠️ عدّيت حد اليوم • ':'')+'اتسجل '+(ids.length>1?ids.length+' عمليات':catOf(drafts[0].cat).icon+' '+catOf(drafts[0].cat).name+' '+fmt2(drafts[0].amount))+' من '+[...from].join(' و '),ids);
}
function adAnalyze(text){
  if(!AD)return;
  const ds=parseMulti(text);
  if(!ds.length){toast('مفهمتش المصروف، جرّب تكتب المبلغ والنوع');return}
  if(ds.every(draftOk)){adCommit(ds,AD.date);return}
  AD.review=ds;adPaint();
}
const readPay=()=>(AD&&AD.acc)||'';
function adAccHtml(){return`<div style="margin-top:10px"><b style="font-size:14px">💳 الدفع من حساب</b><div class="accpick">${accNames().map(n=>`<button type="button" data-act="adAcc" data-id="${esc(n)}" aria-pressed="${AD.acc===n}" class="${AD.acc===n?'on':''}">${esc(n)}<small>${accMoney(walletBalance(n))}</small></button>`).join('')}</div></div>`}
document.addEventListener('input',e=>{
  const t=e.target;if(!AD)return;
  if(t.dataset&&t.dataset.rv&&AD.review){const d=AD.review[+t.dataset.i];if(!d)return;const k=t.dataset.rv;
    if(k==='amount'){const v=calcVal(t.value);d.amount=v>0?v:null}else{d[k]=t.value}
    if(k==='cat')d.guess=false;
    const row=t.closest('.rv');if(row)row.classList.toggle('warn',!draftOk(d))}
});
document.addEventListener('change',e=>{
  const t=e.target;if(!AD)return;
  if(t.id==='eDate'&&t.value)AD.date=t.value;
  if(t.dataset&&t.dataset.rv==='cat'&&AD.review){const d=AD.review[+t.dataset.i];if(d){d.guess=false;const row=t.closest('.rv');if(row)row.classList.toggle('warn',!draftOk(d))}}
});
document.addEventListener('keydown',e=>{
  if(!AD)return;
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){closeAdd();return}
  if(e.key==='Enter'&&!e.shiftKey&&e.target.id==='tTxt'){e.preventDefault();A.adTextGo()}
});

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&A[b.dataset.act])A[b.dataset.act](b.dataset)});
/* ========== استيراد النسخ الاحتياطية: دمج أو استبدال ========== */
const SNAPKEY=KEY+'_prebak';
const clone=o=>JSON.parse(JSON.stringify(o));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const emptyV=v=>v===undefined||v===null||v===''||(typeof v==='number'&&isNaN(v));
const BADK=new Set(['__proto__','constructor','prototype']);
const SEC={notes:'الملاحظات',recInc:'الدخل الثابت',gam:'الجمعيات',inst:'أقساط الجمعيات',accMeta:'إعدادات الحسابات',adjust:'تسويات الأرصدة',layout:'ترتيب الكروت',transfers:'التحويلات',wallets:'أرصدة الحسابات',cats:'أنواع المصاريف',income:'الدخل',expenses:'المصروفات',fixed:'المصروفات الثابتة',goals:'المدخرات',contribs:'تحويشات المدخرات',debts:'الديون',items:'أشخاص الديون',pays:'دفعات الديون',quick:'الأزرار السريعة',seasons:'المواسم',profile:'الحساب',settings:'الإعدادات',other:'بيانات أخرى'};
const NEST={goals:['contribs'],debts:['items','pays'],gam:['inst']};
const FL={amount:'المبلغ',date:'التاريخ',note:'الملاحظة',name:'الاسم',title:'الاسم',creditor:'الاسم',end:'آخر شهر',start:'أول شهر',target:'المستهدف',cat:'النوع',month:'الشهر',label:'البيان',day:'اليوم',limit:'الحد',icon:'الشكل',color:'اللون',initial:'المبلغ الحالي',item:'الشخص',fid:'مصروف ثابت مرتبط',dayLimit:'حد الصرف اليومي',text:'النص',ref:'المرتجع',pay:'الحساب',wallet:'الحساب',roll:'ترحيل الميزانية',sm:'بداية شهر جديد',pre:'الدفع مقدم'};
const NAMEOF={
  notes:r=>(r.date||'')+' — '+String(r.text||'').slice(0,40),
  cats:r=>(r.icon||'')+' '+(r.name||''),
  income:r=>(r.label||'دخل')+' — '+(r.month||''),
  expenses:r=>{const k=S.cats.find(c=>c.id===r.cat);return(r.date||'')+' — '+(r.note||(k&&k.name)||'مصروف')+' ('+fmt(r.amount)+')'},
  fixed:r=>r.name||'',seasons:r=>(r.icon||'')+' '+(r.name||''),goals:r=>(r.icon||'')+' '+(r.name||''),
  contribs:r=>'تحويشة '+(r.date||'')+' ('+fmt(r.amount)+')',
  debts:r=>r.title||'',items:r=>r.creditor||'',
  pays:r=>'دفعة '+(r.date||'')+' ('+fmt(r.amount)+')',
  recInc:r=>r.label||'دخل ثابت',gam:r=>r.name||'جمعية',inst:r=>'قسط '+(r.m||'')+' ('+fmt(r.amount)+')'
};
function bump(st,sec,kind){st[kind]++;(st.sec[sec]=st.sec[sec]||{add:0,upd:0,dup:0})[kind]++}
// دمج قائمة سجلات بالمعرّف الفريد (id). مفيش حاجة بتتمسح: الجديد بيتضاف، المطابق بيتتجاهل، والمختلف بيتحوّل لتعارض.
function mergeList(cur,imp,sec,ctx,st,cf){
  const subs=NEST[sec]||[];
  const scal=o=>{const c={};Object.keys(o).forEach(k=>{if(!subs.includes(k)&&!BADK.has(k))c[k]=o[k]});return c};
  const noid=o=>{const c=scal(o);delete c.id;return c};
  imp.forEach(r0=>{
    if(!r0||typeof r0!=='object'||Array.isArray(r0))return;
    const r=clone(r0);let ex=null;
    if(r.id!=null)ex=cur.find(x=>x&&x.id===r.id)||null;
    else{ex=cur.find(x=>x&&same(noid(x),noid(r)))||null;if(!ex)r.id=uid()}
    if(!ex){cur.push(r);bump(st,sec,'add');return}
    const a=scal(ex),b=scal(r),diff=[];let fill=false;
    Object.keys(b).forEach(k=>{if(same(a[k],b[k])||emptyV(b[k]))return;if(emptyV(a[k])){ex[k]=b[k];fill=true}else diff.push(k)});
    const nm=(NAMEOF[sec]||(()=>''))(ex);
    if(fill)bump(st,sec,'upd');
    if(diff.length)cf.push({sec,ctx,name:nm,obj:ex,diff,cur:diff.map(k=>a[k]),imp:diff.map(k=>b[k])});
    else if(!fill)bump(st,sec,'dup');
    subs.forEach(sk=>{if(Array.isArray(r[sk])){if(!Array.isArray(ex[sk]))ex[sk]=[];mergeList(ex[sk],r[sk],sk,nm,st,cf)}});
  });
}
function mergeAll(I){
  const R=clone(S),st={sec:{},add:0,upd:0,dup:0,keep:0},cf=[];
  I=accUpgrade(clone(I));accUpgrade(R);
  (I.transfers||[]).forEach(t=>{if(!t||!t.id)return;if(R.transfers.some(x=>x.id===t.id))bump(st,'transfers','dup');else{R.transfers.push(clone(t));bump(st,'transfers','add')}});
  if(!R.wallets)R.wallets={};
  Object.entries(I.wallets||{}).forEach(([k,v])=>{if(BADK.has(k))return;const c=R.wallets[k];if(!c||(c.auto&&!v.auto)){R.wallets[k]=clone(v);bump(st,'wallets','upd')}});
  if(Array.isArray(I.pays)){const p=[...new Set((R.pays&&R.pays.length?R.pays:DEFPAYS).concat(I.pays))];if(p.length>DEFPAYS.length)R.pays=p}
  if(I.accSet)R.accSet=true;
  if(I.sms&&typeof I.sms==='object'){if(!R.sms||typeof R.sms!=='object')R.sms={};if(!R.sms.seen)R.sms.seen={};if(!R.sms.map)R.sms.map={};Object.entries(I.sms.seen||{}).forEach(([k,v])=>{if(!BADK.has(k)&&!(k in R.sms.seen))R.sms.seen[k]=v});Object.entries(I.sms.map||{}).forEach(([k,v])=>{if(!BADK.has(k)&&!(k in R.sms.map))R.sms.map[k]=v})}
  if(!Array.isArray(R.adjust))R.adjust=[];
  (I.adjust||[]).forEach(a=>{if(!a||!a.id)return;if(R.adjust.some(x=>x.id===a.id))bump(st,'adjust','dup');else{R.adjust.push(clone(a));bump(st,'adjust','add')}});
  if(I.layout&&typeof I.layout==='object'){if(!R.layout||typeof R.layout!=='object')R.layout={};['order','hide'].forEach(g=>{const ig=I.layout[g];if(!ig||typeof ig!=='object')return;if(!R.layout[g])R.layout[g]={};Object.keys(ig).forEach(t=>{if(!BADK.has(t)&&R.layout[g][t]===undefined&&Array.isArray(ig[t])){R.layout[g][t]=ig[t].slice();bump(st,'layout','add')}})});if(I.layout.mig)R.layout.mig=1}
  if(I.accMeta&&typeof I.accMeta==='object'){if(!R.accMeta||typeof R.accMeta!=='object')R.accMeta={};Object.entries(I.accMeta).forEach(([k,v])=>{if(BADK.has(k)||!v||typeof v!=='object')return;if(!R.accMeta[k]){R.accMeta[k]=clone(v);bump(st,'accMeta','add')}})}
  ['cats','income','expenses','fixed','goals','debts','seasons','recInc','gam','notes'].forEach(k=>{
    if(!Array.isArray(I[k]))return;if(!Array.isArray(R[k]))R[k]=[];
    mergeList(R[k],I[k],k,'',st,cf)});
  if(Array.isArray(I.quick)){if(!Array.isArray(R.quick))R.quick=[];
    I.quick.forEach(q=>{if(!q||typeof q!=='object')return;if(R.quick.some(x=>qKey(x)===qKey(q)))bump(st,'quick','dup');else{R.quick.push(clone(q));bump(st,'quick','add')}})}
  const il=+I.dayLimit||0,cl=+R.dayLimit||0;
  if(il&&!cl){R.dayLimit=il;bump(st,'settings','upd')}
  else if(il&&cl&&il!==cl)cf.push({sec:'settings',ctx:'',name:'حد الصرف اليومي',obj:R,diff:['dayLimit'],cur:[cl],imp:[il]});
  const ip=(I.profile&&typeof I.profile==='object')?I.profile:{};
  if(!R.profile||typeof R.profile!=='object')R.profile={name:'',photo:''};
  if(!R.profile.name&&ip.name){R.profile.name=String(ip.name).slice(0,40);bump(st,'profile','upd')}
  if(!R.profile.photo&&okPhoto(ip.photo)){R.profile.photo=ip.photo;bump(st,'profile','upd')}
  const known=new Set(['cats','income','expenses','fixed','goals','debts','quick','dayLimit','profile','v2','wallets','transfers','pays','accV','accSet','adjust','layout','sms','accMeta','recInc','gam','notes']);
  Object.keys(I).forEach(k=>{if(BADK.has(k)||known.has(k)||R[k]!==undefined)return;R[k]=clone(I[k]);bump(st,'other','add')});
  return{R,st,cf};
}
// نسخة تلقائية من البيانات الحالية قبل أي استيراد (بتتشفّر لو الحماية شغّالة)
async function takeSnap(){
  const json=JSON.stringify(S);
  try{
    let rec;
    if(CK){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},CK,enc.encode(json));rec={ts:Date.now(),enc:true,salt:b64(SALT),iv:b64(iv),ct:b64(ct)}}
    else rec={ts:Date.now(),enc:false,data:json};
    localStorage.setItem(SNAPKEY,JSON.stringify(rec));return 'local';
  }catch(e){
    try{await saveChain;const raw=CK?(LASTP||localStorage.getItem(KEY)):json;await dl('masrofi-before-import-'+todayStr()+'.json',raw,'application/json');return 'file'}catch(x){return 'none'}
  }
}
const snapTs=()=>{try{const r=JSON.parse(localStorage.getItem(SNAPKEY)||'null');return r&&r.ts||0}catch(e){return 0}};
const snapNote=w=>w==='local'?'🛟 اتحفظت نسخة تلقائية من بياناتك قبل الاستيراد، وتقدر ترجع لها من «المزيد ← النسخ الاحتياطي».':w==='file'?'🛟 معرفتش أحفظ نسخة جوه المتصفح، فنزّلتلك ملف بنسخة بياناتك القديمة.':'⚠️ مقدرتش آخد نسخة تلقائية قبل الاستيراد.';
function importError(t){const el=$('#imperr');if(el&&$('#dlg').open)el.textContent=t;else toast(t)}
const sumry=d=>(d.expenses||[]).length+' مصروف • '+(d.debts||[]).length+' دين • '+(d.income||[]).length+' دخل • '+(d.goals||[]).length+' هدف';
function startImport(o){
  if(!o||typeof o!=='object'||!Array.isArray(o.cats)||!Array.isArray(o.expenses)){toast('الملف ده مفيهوش بيانات مصاريف');return}
  const f=$('#dform');
  f.innerHTML=`<h2 style="margin-top:0">كيف تريد استيراد البيانات؟</h2>
  <div class="mut">في النسخة: ${sumry(o)}<br>عندك حالياً: ${sumry(S)}</div>
  <button type="button" class="btn" id="imerge" style="width:100%;margin-top:12px;padding:12px;text-align:right">🔀 دمج البيانات مع الحالية <small>(الاختيار الموصى به)</small><small>بيحتفظ بكل بياناتك الحالية ويضيف الجديد بس من النسخة، من غير حذف ومن غير تكرار.</small></button>
  <button type="button" class="btn bad" id="irep" style="width:100%;margin-top:10px;padding:12px;text-align:right">♻️ استبدال جميع البيانات الحالية<small>بيمسح بياناتك الحالية ويحط بيانات النسخة مكانها.</small></button>
  <button type="button" class="btn sec" id="dcancel" style="width:100%;margin-top:10px">إلغاء</button>`;
  f.onsubmit=e=>e.preventDefault();
  $('#dcancel').onclick=()=>$('#dlg').close();
  $('#imerge').onclick=()=>{$('#dlg').close();runMerge(o)};
  $('#irep').onclick=()=>{$('#dlg').close();
    askC('أنت على وشك حذف جميع البيانات الحالية واستبدالها ببيانات النسخة الاحتياطية. هل أنت متأكد من المتابعة؟',()=>applyImport(o),'نعم، استبدال جميع البيانات')};
  $('#dlg').showModal();
}
function runMerge(o){
  let m;try{m=mergeAll(o)}catch(e){toast('⚠️ حصل خطأ أثناء الدمج، ومفيش حاجة اتغيّرت');return}
  if(!m.cf.length){finishMerge(m.R,m.st);return}
  const{R,st,cf}=m,f=$('#dform');
  const val=(k,v)=>['amount','target','initial','limit','dayLimit'].includes(k)?fmt(v):k==='ref'?fmt(sum(v||[],'amount')):k==='roll'?'مفعّل':k==='cat'?((S.cats.concat(R.cats).find(c=>c.id===v)||{}).name||v):String(v);
  f.innerHTML=`<h2 style="margin-top:0">⚠️ فيه ${cf.length} تعارض</h2><div class="mut">نفس السجل موجود عندك وفي النسخة بقيم مختلفة، ومفيش وسيلة أعرف بيها أنهي أحدث. اختار لكل واحد، والافتراضي إنك تحتفظ بالحالي ومفيش حاجة بتتمسح.</div>
  <div class="row wrapx" style="margin:8px 0"><button type="button" class="btn sec sm" id="cfcur">الحالي للكل</button><button type="button" class="btn sec sm" id="cfimp">المستورد للكل</button></div>`+
  cf.map((c,i)=>`<div class="card" style="padding:10px;margin-bottom:8px"><b>${esc(SEC[c.sec]||'')}: ${esc(c.name)}</b>${c.ctx?`<div class="mut">${esc(c.ctx)}</div>`:''}${c.diff.map((k,j)=>`<div class="mut">${esc(FL[k]||k)}: الحالي <b>${esc(val(k,c.cur[j]))}</b> ← المستورد <b>${esc(val(k,c.imp[j]))}</b></div>`).join('')}<select data-cf="${i}" style="margin-top:6px"><option value="cur">احتفظ بالحالي</option><option value="imp">خد اللي في النسخة</option></select></div>`).join('')+
  `<div class="row"><button type="button" class="btn" id="cfgo" style="flex:1">متابعة الدمج</button><button type="button" class="btn sec" id="dcancel">إلغاء الاستيراد</button></div>`;
  f.onsubmit=e=>e.preventDefault();
  const all=v=>f.querySelectorAll('select[data-cf]').forEach(s=>s.value=v);
  $('#cfcur').onclick=()=>all('cur');$('#cfimp').onclick=()=>all('imp');
  $('#dcancel').onclick=()=>$('#dlg').close();
  $('#cfgo').onclick=()=>{
    cf.forEach((c,i)=>{const v=f.querySelector(`select[data-cf="${i}"]`).value;
      if(v==='imp'){c.diff.forEach((k,j)=>{c.obj[k]=c.imp[j]});bump(st,c.sec,'upd')}else st.keep++});
    $('#dlg').close();finishMerge(R,st)};
  $('#dlg').showModal();
}
async function finishMerge(R,st){
  const w=await takeSnap();
  S=R;await save();render();
  const rows=Object.keys(st.sec).filter(k=>st.sec[k].add||st.sec[k].upd||st.sec[k].dup);
  const f=$('#dform');
  f.innerHTML=`<h2 style="margin-top:0">✅ تم دمج البيانات</h2>
  <div class="grid g3"><div class="kpi"><small>سجلات جديدة</small><b class="ok">${st.add}</b></div><div class="kpi"><small>سجلات محدّثة</small><b>${st.upd}</b></div><div class="kpi"><small>متجاهلة (مكررة)</small><b>${st.dup}</b></div></div>
  ${st.keep?`<div class="mut" style="margin-top:8px">تعارضات احتفظت فيها بالبيانات الحالية: ${st.keep}</div>`:''}
  ${rows.length?`<div class="tbl" style="margin-top:8px"><table><thead><tr><th>القسم</th><th>جديد</th><th>محدّث</th><th>مكرر</th></tr></thead><tbody>${rows.map(k=>`<tr><td>${esc(SEC[k]||k)}</td><td>${st.sec[k].add}</td><td>${st.sec[k].upd}</td><td>${st.sec[k].dup}</td></tr>`).join('')}</tbody></table></div>`:''}
  <div class="mut" style="margin-top:8px">${snapNote(w)}</div>
  <button type="button" class="btn" id="dcancel" style="width:100%;margin-top:12px">تم</button>`;
  f.onsubmit=e=>e.preventDefault();$('#dcancel').onclick=()=>$('#dlg').close();
  if(!$('#dlg').open)$('#dlg').showModal();
}
// استبدال كامل (بعد تأكيد صريح)
async function applyImport(o){
  const w=await takeSnap();const me=S.profile;
  const n=defState();Object.keys(o).forEach(k=>{if(!BADK.has(k))n[k]=o[k]});
  S=n;if(!(S.profile&&S.profile.name))S.profile=me;
  await save();render();
  const f=$('#dform');
  f.innerHTML=`<h2 style="margin-top:0">✅ تم استبدال البيانات</h2><div class="mut">البيانات دلوقتي هي بيانات النسخة: ${sumry(S)}.</div><div class="mut" style="margin-top:8px">${snapNote(w)}</div><button type="button" class="btn" id="dcancel" style="width:100%;margin-top:12px">تم</button>`;
  f.onsubmit=e=>e.preventDefault();$('#dcancel').onclick=()=>$('#dlg').close();
  if(!$('#dlg').open)$('#dlg').showModal();
}
function importText(txt){
  txt=String(txt||'').replace(/^﻿/,'').trim();
  if(!txt){importError('اختار ملف أو الزق نص النسخة الأول');return}
  let o;try{o=JSON.parse(txt)}catch(x){importError('ده مش ملف نسخة احتياطية (لازم ملف JSON، مش CSV ولا الملف html نفسه)');return}
  if(o&&o.enc){ // نسخة مشفّرة: محتاجة كلمة سرها
    if(!hasCrypto()){importError('المتصفح مش بيدعم فك التشفير');return}
    $('#dlg').close();
    openForm('النسخة دي مشفّرة',[{k:'pw',l:'كلمة سر النسخة',t:'password'}],async p=>{
      let d;try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(o.iv)},await deriveKey(p.pw,unb64(o.salt)),unb64(o.ct));d=JSON.parse(dec.decode(pt))}
      catch(x){toast('كلمة السر غلط أو الملف تالف');return}
      startImport(d);
    });return;
  }
  if(!o||!Array.isArray(o.cats)||!Array.isArray(o.expenses)){importError('الملف ده مفيهوش بيانات مصاريف');return}
  $('#dlg').close();startImport(o);
}
document.addEventListener('change',e=>{if(e.target.id!=='imp'||!e.target.files[0])return;
  const r=new FileReader();r.onload=()=>importText(r.result);r.onerror=()=>importError('معرفتش أقرا الملف');r.readAsText(e.target.files[0]);e.target.value='';
});
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset.sim)return;
  const d=S.debts.find(x=>x.id===t.dataset.sim);const rem=debtCalc(d,M).remaining;const v=parseFloat(t.value);const out=$('#sim-'+d.id);
  document.querySelectorAll(`[data-sim="${d.id}"]`).forEach(i=>{if(i!==t)i.value=''});
  if(!(v>0)){out.textContent='اكتب رقم وهتشوف النتيجة.';return}
  if(t.dataset.k==='m')out.innerHTML=`على ${Math.round(v)} شهر: القسط <b>${moneyA(rem/Math.round(v))}</b> شهرياً، وتخلص في <b>${mName(addM(M,Math.round(v)-1))}</b>.`;
  else{const n=Math.ceil(rem/v);out.innerHTML=`بدفع ${money(v)} شهرياً: تخلص بعد <b>${n} شهر</b> في <b>${mName(addM(M,n-1))}</b>.`}
});
const fD=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const fT=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});
let fH;try{fH=new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'long',year:'numeric'})}catch(e){fH=null}
function tick(){const n=new Date();const put=(k,v)=>document.querySelectorAll(`[data-clk="${k}"]`).forEach(e=>e.textContent=v);put('d',fD.format(n));put('t',fT.format(n));if(fH)put('h',fH.format(n).replace(/\s*هـ?$/,'')+' هـ')}
tick();setInterval(tick,1000);
document.documentElement.setAttribute('dir','rtl');document.documentElement.setAttribute('lang','ar');
/* ========== أحداث إضافية: بحث، تقرير، تثبيت وأوفلاين ========== */
Object.assign(A,{
 theme(d){try{if(d.id==='auto'){localStorage.removeItem('masrofi_theme');document.documentElement.removeAttribute('data-theme')}else{localStorage.setItem('masrofi_theme',d.id);document.documentElement.setAttribute('data-theme',d.id)}}catch(e){}render()},
 snoozeBak(){try{localStorage.setItem(BAKSN,String(Date.now()+7*864e5))}catch(e){}render()},
 setPin(){openForm('تفعيل PIN',[{k:'p1',l:'الـ PIN (4 لـ 6 أرقام)',t:'password'},{k:'p2',l:'أعد كتابته',t:'password'}],async o=>{
   if(!/^\d{4,6}$/.test(o.p1)){toast('الـ PIN لازم 4 لـ 6 أرقام');return}
   if(o.p1!==o.p2){toast('الرقمين مش متطابقين');return}
   const old=pinCfg(),salt=b64(crypto.getRandomValues(new Uint8Array(16)));
   try{localStorage.setItem(PINKEY,JSON.stringify({salt,hash:await pinHash(o.p1,salt),len:o.p1.length,auto:old?+old.auto:1}))}catch(e){toast('معرفتش أحفظ الـ PIN');return}
   toast('🔢 اتفعّل قفل الـ PIN');render()});numIn()},
 changePin(){verifyPin(()=>A.setPin())},
 removePin(){verifyPin(()=>{try{localStorage.removeItem(PINKEY)}catch(e){}toast('اتلغى قفل الـ PIN');render()})},
 lockPin(){showPin()},
 rowMenu(d){const x=S.expenses.find(y=>y.id===d.id);if(!x)return;const k=catOf(x.cat),date=tab==='day'?(D||todayStr()):todayStr(),f=$('#dform');
  f.innerHTML=`<h2 style="margin-top:0">${k.icon} ${esc(x.note||k.name)} — ${fmt(x.amount)}</h2><button type="button" class="btn" id="rdup" style="width:100%;margin-top:6px">⧉ كرّر في ${date===todayStr()?'النهاردة':shortD(date)}</button><button type="button" class="btn sec" data-act="refund" data-id="${x.id}" style="width:100%;margin-top:8px">↩️ مرتجع (رجعلي فلوس منه)</button><button type="button" class="btn sec" data-act="splitEx" data-id="${x.id}" style="width:100%;margin-top:8px">✂️ قسّمه على أكتر من نوع</button>${window.rcAdd?`<button type="button" class="btn sec" data-act="rcAdd" data-id="${x.id}" style="width:100%;margin-top:8px">📷 صورة الفاتورة</button>`:''}<button type="button" class="btn sec" id="rtpl" style="width:100%;margin-top:8px">⚡ احفظه كزرار إضافة سريعة</button><button type="button" class="btn sec" id="dcancel" style="width:100%;margin-top:8px">إلغاء</button>`;
  f.onsubmit=e=>e.preventDefault();$('#dcancel').onclick=()=>$('#dlg').close();
  $('#rdup').onclick=()=>{$('#dlg').close();const id=uid();S.expenses.push({id,amount:grossOf(x),cat:x.cat,date,note:x.note||'',...(x.pay?{pay:x.pay}:{})});save();toast('اتكرر ✅');render()};
  $('#rtpl').onclick=()=>{$('#dlg').close();const q={cat:x.cat,amount:x.amount,note:(x.note||'').trim()};if(S.quick.some(z=>qKey(z)===qKey(q))){toast('الزرار ده موجود');return}S.quick.push(q);save();toast('اتضاف زرار سريع ✅');render()};
  $('#dlg').showModal()},
 addSeason(d){seasonForm(null,d&&d.id)},
 editSeason(d){const sn=S.seasons.find(x=>x.id===d.id);if(sn)seasonForm(sn)},
 delSeason(d){askC('مسح الموسم؟ المصاريف نفسها مش هتتمسح.',()=>{S.seasons=S.seasons.filter(x=>x.id!==d.id);save();render()})},
 hideNudge(d){UI.noRam=d.id;saveUI();render()},
 fold(d){const el=document.querySelector('[data-fold="'+d.id+'"]');if(!el)return;const open=!el.classList.contains('open');el.classList.toggle('open',open);el.querySelector('.fold-b').hidden=!open;el.querySelector('.fold-h').setAttribute('aria-expanded',open);UI[d.id]=open;saveUI()},
 clearQ(){Q={text:'',min:'',max:'',from:'',to:'',all:false,fixed:false};filterCat='all';render()},
 monthReport(){buildReport();document.body.classList.add('rp');setTimeout(()=>window.print(),120)},
 async installApp(){
  const p=deferredPrompt||window.__bip;
  if(!p){installHelp();return}
  try{
   await p.prompt();
   const c=await p.userChoice;
   if(c&&c.outcome==='accepted')toast('جاري تثبيت التطبيق… هيظهر على الشاشة الرئيسية خلال ثواني');
   else toast('اتلغى التثبيت. تقدر تثبّته في أي وقت من هنا.');
  }catch(err){installHelp(err)}
  finally{deferredPrompt=null;window.__bip=null;render()}
 }
});
document.addEventListener('input',e=>{const t=e.target;const k=t.dataset&&t.dataset.q;if(!k)return;Q[k]=t.type==='checkbox'?t.checked:t.value;const r=$('#qres');if(r)r.innerHTML=qRes()});
document.addEventListener('click',e=>{document.querySelectorAll('details.menu[open]').forEach(m=>{if(!m.contains(e.target)||e.target.closest('[data-act]'))m.open=false})});
window.addEventListener('afterprint',()=>{document.body.classList.remove('rp');const r=$('#rpt');if(r)r.innerHTML=''});
let deferredPrompt=window.__bip||null;
const isStandalone=()=>!!MZN||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
document.addEventListener('masrofi-bip',()=>{deferredPrompt=window.__bip;if(tab==='more')render();installNudge()});
window.addEventListener('appinstalled',()=>{deferredPrompt=null;window.__bip=null;toast('اتثبّت التطبيق ✅ افتحه من الشاشة الرئيسية');if(tab==='more')render()});
/* ===== تشخيص التثبيت: لو المتصفح ما بعتش حدث التثبيت بنقول السبب والطريقة البديلة ===== */
async function installChecks(){
  const ua=navigator.userAgent,out=[];
  const add=(ok,label,fix)=>out.push({ok,label,fix});
  add(!!window.isSecureContext,'الرابط آمن (https)','افتح التطبيق من الرابط https://yfshr54-collab.github.io/Masrofi/ مش من ملف على الموبايل.');
  const inApp=/FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|; wv\)|WhatsApp/i.test(ua);
  add(!inApp,'مفتوح في متصفح كامل','إنت فاتح الرابط من جوه تطبيق (واتساب/فيسبوك…). افتحه في Google Chrome من قائمة ⋮ ← "فتح في Chrome".');
  const chrome=/Chrome\/\d+/.test(ua)&&!/SamsungBrowser|EdgA|OPR|Firefox|YaBrowser|UCBrowser|MiuiBrowser|HeyTap/i.test(ua);
  add(chrome||!/android/i.test(ua),'Google Chrome','المتصفح ده ممكن ما يدعمش نافذة التثبيت المباشرة. استخدم Google Chrome أو الطريقة اليدوية تحت.');
  let mOk=false,mMsg='';
  try{const r=await fetch('manifest.json',{cache:'no-store'});if(r.ok){const m=await r.json();mOk=!!(m.name&&m.icons&&m.icons.some(i=>/512/.test(i.sizes))&&m.start_url&&m.display==='standalone')}else mMsg=' (HTTP '+r.status+')'}catch(e){mMsg=navigator.onLine?' ('+e.message+')':' (مفيش نت دلوقتي)'}
  add(mOk,'ملف manifest.json سليم'+mMsg,'ملف manifest.json مش واصل. اتأكد إنه مرفوع جنب index.html على GitHub.');
  let sw=false,swMsg='';
  if('serviceWorker' in navigator){try{const r=await navigator.serviceWorker.getRegistration();sw=!!(r&&(r.active||r.waiting||r.installing))}catch(e){swMsg=e.message}}else swMsg=' (المتصفح ما بيدعمهوش)';
  add(sw,'Service Worker شغال (للأوفلاين)'+(SWERR?' — '+SWERR:swMsg),'ملف service-worker.js مش واصل أو فيه خطأ. اتأكد إنه مرفوع جنب index.html، وبعدين اقفل الصفحة وافتحها تاني.');
  let inst=false;
  try{if(navigator.getInstalledRelatedApps){const a=await navigator.getInstalledRelatedApps();inst=a&&a.length>0}}catch(e){}
  if(!inst){try{inst=!!localStorage.getItem('masrofi_installed')}catch(e){}}
  return{list:out,installed:inst,chrome,inApp};
}
async function installHelp(err){
  const f=$('#dform');
  f.innerHTML='<h2 style="margin-top:0">📲 تثبيت التطبيق</h2><div class="mut">بنفحص المتصفح…</div>';
  f.onsubmit=e=>e.preventDefault();
  if(!$('#dlg').open)$('#dlg').showModal();
  const c=await installChecks();
  const bad=c.list.filter(x=>!x.ok);
  const rows=c.list.map(x=>`<div class="item"><span>${x.ok?'✅':'❌'} ${esc(x.label)}</span></div>${x.ok?'':`<div class="mut" style="margin:-2px 0 8px;font-size:13px">${esc(x.fix)}</div>`}`).join('');
  const why=err?`<div class="vfail" role="alert" style="margin:0 0 10px"><b>⚠️ فشل فتح نافذة التثبيت:</b> ${esc(err.message||String(err))}</div>`
   :c.installed?`<div class="mut" style="margin-bottom:10px"><b>✅ التطبيق متثبّت بالفعل على الموبايل ده.</b> عشان كده المتصفح مش بيعرض نافذة التثبيت تاني. افتح «مصروفي» من الشاشة الرئيسية أو قائمة التطبيقات.</div>`
   :`<div class="mut" style="margin-bottom:10px"><b>المتصفح ما عرضش نافذة التثبيت لسه.</b> ${bad.length?'السبب غالباً في البنود اللي عليها ❌ تحت.':'كل الشروط سليمة؛ Chrome أحياناً بيأخر النافذة لحد ما تتفاعل مع الصفحة شوية، أو لو رفضت التثبيت قبل كده بيوقفها فترة. استخدم الطريقة اليدوية، وهي بتثبّت نفس التطبيق المستقل.'}</div>`;
  f.innerHTML=`<h2 style="margin-top:0">📲 تثبيت التطبيق</h2>${why}${rows}
  <h3 style="margin:14px 0 6px">الطريقة اليدوية (Google Chrome على أندرويد)</h3>
  <ol style="margin:0;padding-inline-start:20px;line-height:1.9">
   <li>دوس على قائمة Chrome <b>⋮</b> (فوق على الشمال/اليمين).</li>
   <li>اختار <b>«تثبيت التطبيق»</b> (Install app). لو مش ظاهرة اختار <b>«إضافة إلى الشاشة الرئيسية»</b>.</li>
   <li>دوس <b>«تثبيت»</b>. هيظهر «مصروفي» في الشاشة الرئيسية وقائمة التطبيقات، ويفتح من غير شريط المتصفح.</li>
  </ol>
  <div class="mut" style="margin-top:8px;font-size:13px">Samsung Internet: القائمة ☰ ← «إضافة الصفحة إلى» ← «الشاشة الرئيسية». iPhone: زرار المشاركة ← «إضافة إلى الشاشة الرئيسية».</div>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" id="ihRetry" style="flex:1">🔄 جرّب تاني</button><button type="button" class="btn sec" id="ihClose">تمام</button></div>`;
  $('#ihClose').onclick=()=>$('#dlg').close();
  $('#ihRetry').onclick=()=>{$('#dlg').close();if(window.__bip||deferredPrompt)A.installApp();else{toast('لسه المتصفح ما بعتش نافذة التثبيت');setTimeout(()=>installHelp(),300)}};
}
// تنبيه صغير مرة في الأسبوع بالكتير لما التثبيت يبقى متاح
function installNudge(){
  if(isStandalone())return;
  let last=0;try{last=+localStorage.getItem('masrofi_inudge')||0}catch(e){}
  if(Date.now()-last<7*864e5)return;
  try{localStorage.setItem('masrofi_inudge',String(Date.now()))}catch(e){}
  let el=document.getElementById('inudge');if(el)el.remove();
  el=document.createElement('div');el.id='inudge';el.setAttribute('role','status');
  el.style.cssText='position:fixed;bottom:90px;inset-inline:0;margin:auto;width:max-content;max-width:92vw;background:#111;color:#fff;padding:6px 8px 6px 16px;border-radius:20px;font-size:14px;display:flex;align-items:center;gap:10px;z-index:72';
  el.innerHTML='<span>📲 ثبّت «مصروفي» على موبايلك ويشتغل من غير نت</span><button type="button" style="background:#fff;color:#111;border:0;border-radius:14px;padding:6px 12px;font:inherit;font-size:13px;min-height:32px">تثبيت</button><button type="button" aria-label="إغلاق" style="background:none;color:#fff;border:0;font-size:18px;min-height:32px;padding:0 6px">×</button>';
  const [ok,x]=el.querySelectorAll('button');ok.onclick=()=>{el.remove();A.installApp()};x.onclick=()=>el.remove();
  document.body.appendChild(el);setTimeout(()=>el.remove(),12000);
}
window.addEventListener('offline',()=>toast('مفيش نت - التطبيق شغال أوفلاين'));
window.addEventListener('online',()=>toast('رجع النت ✅'));
let SWERR='';
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){window.addEventListener('load',()=>{navigator.serviceWorker.register('service-worker.js',{scope:'./'}).then(r=>{r.update&&r.update().catch(()=>{})}).catch(e=>{SWERR=(e&&e.message)||String(e)})})}
// نطلب تخزين دائم عشان المتصفح ما يمسحش البيانات أو النموذج الصوتي لما المساحة تقل
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persisted().then(p=>{if(!p)navigator.storage.persist()})}catch(e){}
document.addEventListener('click',e=>{const b=e.target.closest('[data-pk]');if(b)pinKey(b.dataset.pk)});
document.addEventListener('keydown',e=>{if(!pinOpen||$('#dlg').open)return;if(/^[0-9]$/.test(e.key))pinKey(e.key);else if(e.key==='Backspace')pinKey('x')});
document.addEventListener('change',e=>{if(e.target.id==='pinAuto'){const c=pinCfg();if(c){c.auto=+e.target.value;try{localStorage.setItem(PINKEY,JSON.stringify(c))}catch(x){}}}});
document.addEventListener('visibilitychange',()=>{const c=pinCfg();if(!c)return;if(document.hidden)hiddenAt=Date.now();else if(!pinOpen&&hiddenAt&&Date.now()-hiddenAt>=(+c.auto)*60000)showPin()});
$('#wlgo').onclick=closeWelcome;
showPin();boot();dbInit();
/* معالجات شاشة الإضافة */
Object.assign(A,{
  fab(){openAdd()},
  adClose(){closeAdd()},
  adTab(d){recCancel();AD.tab=d.id;adPaint()},
  adMic(){recStart()},
  adRecStop(){recStop()},
  adRecCancel(){recCancel();adPaint()},
  adKb(){const b=$('#vTxt');if(b){b.focus();b.scrollIntoView({block:'center'})}},
  adVoiceGo(){
    const t=($('#vTxt')||{}).value||'';if(!t.trim()){toast('سجّل أو اكتب المصروف الأول');return}
    const ds=parseMulti(t);if(!ds.length){toast('مفهمتش المصروف، جرّب تكتب المبلغ والنوع');return}
    AD.voiceText=t;AD.review=ds;adPaint(); // دايماً مراجعة قبل الحفظ
  },
  adTextGo(){const t=($('#tTxt')||{}).value||'';if(!t.trim()){toast('اكتب المصروف الأول');return}adAnalyze(t)},
  adRvDel(d){AD.review.splice(+d.i,1);if(!AD.review.length){AD.review=null}adPaint()},
  adRvBack(){AD.review=null;adPaint()},
  adRvSave(){
    const bad=AD.review.findIndex(d=>!(d.amount>0));if(bad>=0){toast('اكتب المبلغ في العملية رقم '+(bad+1));return}
    adCommit(AD.review,AD.date);
  },
  adUseQuick(d){const q=quickList[+d.id];if(!q||!AD)return;adCommit([{amount:q.amount,cat:q.cat,note:q.note||''}],AD.date)},
  saveExpense(){
    const amt=calcVal($('#eAmt').value);if(!(amt>0)){toast('اكتب مبلغ صحيح');return}
    const cat=$('#eCat').value,date=$('#eDate').value||(AD&&AD.date)||D||todayStr(),note=$('#eNote').value.trim(),pay=readPay();
    if(AD&&AD.edit){const e=S.expenses.find(x=>x.id===AD.edit);if(e){const rs=refSum(e);if(amt<rs){toast('المبلغ أقل من اللي رجعلك منه ('+fmt2(rs)+')');return}Object.assign(e,{amount:r2(amt-rs),cat,date,note});if(pay)e.pay=pay;else delete e.pay}}
    else{const x={id:uid(),amount:amt,cat,date,note};if(pay)x.pay=pay;S.expenses.push(x)}
    if(pay)UI.lastPay=pay;saveUI();save();
    const over=S.dayLimit&&sum(daily(date,date),'amount')>S.dayLimit;
    closeAdd();toast(pay&&walletBalance(pay)<0?'⚠️ اتسجل، ورصيد '+pay+' بقى بالسالب':over?'⚠️ اتسجل، وعدّيت حد اليوم':'تم الحفظ ✅'+(pay?' من '+pay:''));setDay(date);
  },
  editExpense(d){const x=S.expenses.find(y=>y.id===d.id);if(!x)return;tab='day';D=x.date===todayStr()?null:x.date;M=mOf(x.date);render();openAdd({edit:d.id,date:x.date})}
});
