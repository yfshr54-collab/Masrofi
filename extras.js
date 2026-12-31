/* مدير ميزانيتي — إضافات: فتح التطبيق بالبصمة + التحديث اليدوي
 * بيتحمّل بعد الكود الأساسي و voice-offline.js.
 */
(function () {
  'use strict';

  /* =====================================================================
   * 1) فتح التطبيق ببصمة الموبايل (WebAuthn — مفتاح على الجهاز نفسه، بيشتغل من غير نت)
   *    البصمة بتشتغل فوق قفل الـ PIN: الـ PIN لازم يكون مفعّل كبديل لو البصمة ما اشتغلتش.
   *    البصمة نفسها ما بتخرجش من الموبايل؛ التطبيق بيستلم بس توقيع إن صاحب الجهاز اتأكد.
   * ===================================================================== */
  const BIOKEY = 'masrofi_bio';
  const bioCfg = () => { try { return JSON.parse(localStorage.getItem(BIOKEY) || 'null'); } catch (e) { return null; } };
  const bioOn = () => !!(bioCfg() && pinCfg());
  try { if (!pinCfg()) localStorage.removeItem(BIOKEY); } catch (e) {} // الـ PIN اتلغى ← البصمة كمان
  window.bioOn = bioOn;
  let bioAvail = null; // null = لسه بنفحص
  (async () => {
    try { bioAvail = MZN ? MZN.bioReady() : !!(window.PublicKeyCredential && window.isSecureContext && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch (e) { bioAvail = false; }
    if (typeof tab !== 'undefined' && tab === 'more') render();
  })();

  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));

  // توقيع ECDSA من WebAuthn بييجي DER، وWebCrypto محتاجه r||s
  function derToRaw(der) {
    let i = 2; if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
    const part = () => { i++; const l = der[i++]; let v = der.slice(i, i + l); i += l; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
    const r = part(), s = part(), out = new Uint8Array(64); out.set(r, 0); out.set(s, 32); return out;
  }
  async function verifyAssertion(cfg, cred, challenge) {
    const r = cred.response;
    const cd = JSON.parse(new TextDecoder().decode(r.clientDataJSON));
    if (cd.type !== 'webauthn.get' || cd.challenge !== b64u(challenge)) throw new Error('رد البصمة مش مطابق');
    const ad = new Uint8Array(r.authenticatorData);
    if (!(ad[32] & 0x04)) throw new Error('الموبايل ما أكدش هوية صاحبه');      // UV flag
    if (!cfg.pub) return true;
    const hash = await crypto.subtle.digest('SHA-256', r.clientDataJSON);
    const data = new Uint8Array(ad.length + 32); data.set(ad, 0); data.set(new Uint8Array(hash), ad.length);
    const sig = new Uint8Array(r.signature);
    let ok;
    if (cfg.alg === -257) {
      const k = await crypto.subtle.importKey('spki', unb64u(cfg.pub), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, data);
    } else {
      const k = await crypto.subtle.importKey('spki', unb64u(cfg.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derToRaw(sig), data);
    }
    if (!ok) throw new Error('توقيع البصمة مش صحيح');
    return true;
  }
  async function bioCheck(cfg) {
    if (MZN) return MZN.bio();
    const challenge = rnd(32);
    const cred = await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: unb64u(cfg.id), transports: ['internal', 'hybrid'] }], userVerification: 'required', timeout: 60000 } });
    if (!cred) throw new Error('ما وصلش رد');
    return verifyAssertion(cfg, cred, challenge);
  }
  function bioErr(e) {
    const n = e && e.name;
    if (n === 'NotAllowedError') return 'اتلغت أو خلص الوقت';
    if (n === 'InvalidStateError') return 'البصمة دي متسجلة قبل كده';
    if (n === 'NotSupportedError') return 'الموبايل ده ما بيدعمش الفتح بالبصمة من المتصفح';
    if (n === 'SecurityError') return 'لازم التطبيق يتفتح من الرابط الآمن (https)';
    return (e && e.message) || String(e);
  }

  // شاشة القفل: زرار البصمة + طلبها تلقائياً أول ما الشاشة تظهر
  let bioBusy = false, bioDoneAt = 0;
  async function bioUnlock(auto) {
    const cfg = bioCfg();
    if (!cfg || !pinOpen || bioBusy) return;
    bioBusy = true;
    try {
      await bioCheck(cfg);
      bioDoneAt = Date.now();
      pinOpen = false; pinFails = 0; pinBuf = ''; $('#pinlock').hidden = true; $('#pinlock').innerHTML = '';
      if (window.afterUnlock) window.afterUnlock();
    } catch (e) {
      if (window.failLog && !(e && (e.name === 'NotAllowedError' || e.name === 'AbortError'))) window.failLog('bio');
      if (pinOpen) paintPin(auto && e && e.name === 'NotAllowedError' ? 'دوس «افتح بالبصمة» أو اكتب الـ PIN' : '⚠️ ' + bioErr(e) + ' — جرّب تاني أو اكتب الـ PIN');
    } finally { bioBusy = false; bioDoneAt = Date.now(); }
  }
  // العمليات الحساسة (تصدير/مسح/استيراد…): بصمة الأول، ولو ما نفعتش يتطلب الـ PIN
  const SENSKEY = 'masrofi_bio_sens';
  const sensOn = () => { try { return localStorage.getItem(SENSKEY) !== '0'; } catch (e) { return true; } };
  async function bioGuard(fn) {
    if (!bioOn() || !sensOn()) return fn();
    if (bioBusy) return;
    bioBusy = true;
    let ok = false, err = null;
    try { await bioCheck(bioCfg()); ok = true; } catch (e) { err = e; }
    bioBusy = false; bioDoneAt = Date.now();
    if (ok) return fn();
    toast('⚠️ ' + bioErr(err) + ' — اكتب الـ PIN بدلها');
    verifyPin(fn);
  }
  window.bioGuard = bioGuard;
  const origPaint = window.paintPin, origShow = window.showPin;
  window.paintPin = function (msg) {
    origPaint(msg);
    if (!bioOn()) return;
    const box = document.querySelector('#pinlock .lockbox');
    if (box && !box.querySelector('[data-act="bioUnlock"]')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.dataset.act = 'bioUnlock';
      b.style.cssText = 'margin-top:14px;min-width:220px'; b.textContent = '🖐️ افتح بالبصمة';
      box.appendChild(b);
    }
  };
  window.showPin = function () {
    // شاشة البصمة نفسها بتخفي التطبيق ثانية؛ ما نقفلش تاني بسببها
    if (Date.now() - bioDoneAt < 4000 || bioBusy) return;
    origShow();
    if (pinOpen && bioOn()) setTimeout(() => bioUnlock(true), 300);
  };

  async function bioEnable() {
    if (!pinCfg()) { toast('فعّل قفل الـ PIN الأول'); return; }
    verifyPin(async () => {
      try {
        if (MZN) { await MZN.bio(); localStorage.setItem(BIOKEY, JSON.stringify({ native: 1, at: Date.now() })); toast('✅ اتفعّل الفتح بالبصمة'); render(); return; }
        const cred = await navigator.credentials.create({ publicKey: {
          challenge: rnd(32),
          rp: { name: 'مدير ميزانيتي' },
          user: { id: rnd(16), name: 'masrofi', displayName: ((S.profile && S.profile.name) || 'مصروفي') },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
          attestation: 'none', timeout: 60000
        } });
        const r = cred.response;
        const pub = r.getPublicKey ? r.getPublicKey() : null;
        const cfg = { id: b64u(cred.rawId), pub: pub ? b64u(pub) : null, alg: r.getPublicKeyAlgorithm ? r.getPublicKeyAlgorithm() : -7, at: Date.now() };
        // تجربة فعلية قبل التفعيل
        toast('حط صباعك مرة كمان عشان نتأكد');
        await bioCheck(cfg);
        localStorage.setItem(BIOKEY, JSON.stringify(cfg));
        toast('✅ اتفعّل الفتح بالبصمة');
      } catch (e) { toast('ما اتفعلش: ' + bioErr(e)); }
      render();
    });
  }

  window.bioCard = function () {
    if (!hasCrypto()) return '';
    let body;
    if (bioAvail === false) body = '<div class="mut">الموبايل أو المتصفح ده ما بيدعمش الفتح بالبصمة. اتأكد إنك مسجّل بصمة في إعدادات الموبايل وإنك فاتح التطبيق من Chrome.</div>';
    else if (!pinCfg()) body = '<div class="mut">فعّل «قفل التطبيق بـ PIN» الأول، وبعدها تقدر تفتح بالبصمة. الـ PIN بيفضل بديل لو البصمة ما اشتغلتش.</div>';
    else if (bioOn()) body = `<div class="mut" style="margin-bottom:8px">✅ مفعّل. التطبيق بيطلب بصمتك لما يتقفل، والـ PIN متاح كبديل.</div>
      <label class="row" style="gap:8px;align-items:flex-start;margin:4px 0 10px;cursor:pointer"><input type="checkbox" id="bioSens" ${sensOn() ? 'checked' : ''} style="width:auto;margin-top:3px"><span>اطلب البصمة كمان قبل العمليات الحساسة<br><span class="mut" style="font-size:12.5px">تصدير ومشاركة النسخة، الاستيراد والاسترجاع، مسح كل البيانات، وإلغاء البصمة.</span></span></label>
      <button class="btn bad" data-act="bioOff">إلغاء الفتح بالبصمة</button>`;
    else body = `<div class="mut" style="margin-bottom:8px">افتح التطبيق ببصمة صباعك (أو الوش) المسجّلة على الموبايل بدل ما تكتب الـ PIN كل مرة. بيشتغل من غير نت، وبصمتك ما بتخرجش من الموبايل.</div><button class="btn" data-act="bioOn" ${bioAvail === null ? 'disabled' : ''}>🖐️ تفعيل الفتح بالبصمة</button>`;
    return `<div class="card"><h3>🖐️ الفتح بالبصمة</h3>${body}</div>`;
  };
  const origPinCard = window.pinCard;
  window.pinCard = function () { return origPinCard() + window.bioCard(); };

  /* =====================================================================
   * 2) التحديث اليدوي: «المزيد ← 🔄 التحديث»
   * ===================================================================== */
  const UPD = { state: 'idle', current: '', remote: '', notes: '', err: '' };
  window.UPD_STATE = UPD;
  const SITE = 'https://yfshr54-collab.github.io/Masrofi/';
  const SWURL = () => (MZN ? SITE : '') + 'service-worker.js?check=' + Date.now();
  const swOK = () => !!MZN || 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);

  function swAsk(msg, want, ms) {
    return new Promise((res, rej) => {
      const ctl = navigator.serviceWorker.controller;
      if (!ctl) { rej(new Error('nosw')); return; }
      const t = setTimeout(() => { navigator.serviceWorker.removeEventListener('message', h); rej(new Error('timeout')); }, ms || 4000);
      const h = e => { if (e.data && e.data.type === want) { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', h); res(e.data); } };
      navigator.serviceWorker.addEventListener('message', h);
      ctl.postMessage(msg);
    });
  }
  async function currentVersion() {
    if (MZN) return (UPD.current = CHANGELOG[0].v);
    try { const r = await swAsk({ type: 'version' }, 'sw-version'); UPD.current = r.approved || r.version; } catch (e) {}
    return UPD.current;
  }
  currentVersion().then(() => { if (typeof tab !== 'undefined' && tab === 'more') render(); });
  const parseSW = txt => ({ v: (/const VERSION\s*=\s*'([^']+)'/.exec(txt) || [])[1], n: (/const NOTES\s*=\s*'([^']*)'/.exec(txt) || [])[1] || '' });
  const paintUpd = () => { if (typeof tab !== 'undefined' && tab === 'more') render(); };

  async function checkUpdate() {
    if (UPD.state === 'checking' || UPD.state === 'updating') return;
    if (!swOK()) { UPD.state = 'error'; UPD.err = 'التحديث بيشتغل بس لما التطبيق يتفتح من الرابط (https).'; paintUpd(); return; }
    UPD.state = 'checking'; UPD.err = ''; paintUpd();
    await currentVersion();
    if (!navigator.onLine) { UPD.state = 'offline'; paintUpd(); return; }
    try {
      const res = await fetch(SWURL(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const { v, n } = parseSW(await res.text());
      if (!v) throw new Error('مش قادرين نقرا رقم الإصدار');
      UPD.remote = v; UPD.notes = n; badgeSet({ at: Date.now(), remote: v });
      if (UPD.current && v === UPD.current) { UPD.state = 'none'; paintUpd(); return; }
      UPD.state = 'available'; paintUpd();
      askUpdate();
    } catch (e) {
      UPD.state = navigator.onLine ? 'error' : 'offline';
      UPD.err = 'ما قدرناش نوصل لسيرفر التحديث' + (e && e.message ? ' (' + e.message + ')' : '');
      paintUpd();
    }
  }
  function askUpdate() {
    const f = $('#dform');
    f.innerHTML = `<h2 style="margin-top:0">🆕 في تحديث جديد</h2>
      <div class="item"><span>الإصدار الحالي</span><b dir="ltr">${esc(UPD.current || '—')}</b></div>
      <div class="item"><span>الإصدار الجديد</span><b dir="ltr">${esc(UPD.remote)}</b></div>
      ${UPD.notes ? `<div class="mut" style="margin:10px 0 0"><b>الجديد:</b> ${esc(UPD.notes)}</div>` : ''}
      <div class="mut" style="margin:10px 0">بياناتك ومحرك الصوت مش هيتأثروا. ${MZN ? 'هينزل هنا جوه التطبيق، وبعدها دوس «تثبيت» أو «تحديث». أول مرة أندرويد هيطلب إذن التثبيت لمصروفي.' : 'محتاج نت لحد ما التحديث يخلص.'}</div>
      <p style="margin:8px 0 12px"><b>تحب تحدّث دلوقتي؟</b></p>
      <div class="row"><button type="button" class="btn" id="updYes" style="flex:1">🔄 تحديث الآن</button><button type="button" class="btn sec" id="updNo">لاحقاً</button></div>`;
    f.onsubmit = e => e.preventDefault();
    $('#updNo').onclick = () => $('#dlg').close();
    $('#updYes').onclick = () => { $('#dlg').close(); applyUpdate(); };
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  // أندرويد: بينزّل الـ APK جوه التطبيق ويفتح شاشة التثبيت. النظام بيرفض أي ملف مش بنفس التوقيع، والبيانات بتفضل
  async function nativeUpdate() {
    if (UPD.state === 'updating') return;
    UPD.state = 'updating'; UPD.err = ''; UPD.pct = 0; paintUpd();
    const r = await MZN.update(UPD.remote.replace(/^v/, ''), p => { UPD.pct = p; const el = document.getElementById('updPct'); if (el) el.textContent = p + '%'; });
    const MSG = { perm: 'لازم تسمح لمصروفي يثبّت التحديث. دوس «تحديث الآن» تاني وفعّل «السماح من هذا المصدر».', wait: 'النسخة الجديدة لسه بتتجهز. جرّب تاني بعد شوية.', net: 'التنزيل ما كملش. اتأكد من النت وجرّب تاني.', bad: 'الملف اللي نزل مش سليم. جرّب تاني.' };
    if (MSG[r]) { UPD.state = 'error'; UPD.err = MSG[r]; } else UPD.state = 'available';
    paintUpd();
  }
  async function applyUpdate() {
    if (MZN) return nativeUpdate();
    UPD.state = 'updating'; UPD.err = ''; paintUpd();
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error('nosw');
      await reg.update();
      // نستنى لحد ما النسخة الجديدة تتنزل كلها وتبقى جاهزة
      const t0 = Date.now();
      for (;;) {
        let r = null; try { r = await swAsk({ type: 'version' }, 'sw-version', 3000); } catch (e) {}
        if (r && r.version === UPD.remote && r.ready) break;
        if (Date.now() - t0 > 120000) throw new Error('التنزيل خد وقت طويل. اتأكد من النت وجرّب تاني.');
        if (!navigator.onLine) throw new Error('النت فصل أثناء التحديث. جرّب تاني لما يرجع.');
        await new Promise(r => setTimeout(r, 1000));
        if (Date.now() - t0 > 15000 && reg.installing === null && reg.waiting === null) { try { await reg.update(); } catch (e) {} }
      }
      await swAsk({ type: 'approve', version: UPD.remote }, 'approved', 10000);
      try { localStorage.setItem('masrofi_updated', UPD.remote); } catch (e) {}
      location.reload();
    } catch (e) {
      UPD.state = 'error'; UPD.err = 'التحديث ما كملش: ' + ((e && e.message) || e) + '. النسخة الحالية لسه شغالة عادي.';
      paintUpd();
    }
  }
  // تنبيه بس (نقطة حمرا على «المزيد»): بيدوّر لوحده مع كل فتح ورجوع للتطبيق — عمره ما بيحدّث لوحده
  const BADGEKEY = 'masrofi_updbadge';
  const badgeGet = () => { try { return JSON.parse(localStorage.getItem(BADGEKEY) || '{}'); } catch (e) { return {}; } };
  const badgeSet = o => { try { localStorage.setItem(BADGEKEY, JSON.stringify(o)); } catch (e) {} };
  window.updBadge = () => { const b = badgeGet(); return !!(b.remote && UPD.current && b.remote !== UPD.current); };
  async function silentCheck() {
    if (!swOK() || !navigator.onLine) return;
    const b = badgeGet();
    if (Date.now() - (b.at || 0) < 60e3) return; // مش أكتر من مرة في الدقيقة
    try {
      const res = await fetch(SWURL(), { cache: 'no-store' });
      if (!res.ok) return;
      const { v, n } = parseSW(await res.text());
      if (!v) return;
      badgeSet({ at: Date.now(), remote: v });
      await currentVersion();
      if (v !== UPD.current) { UPD.remote = v; UPD.notes = n; }
      // نرسم العلامة بس من غير ما نعيد رسم الصفحة، عشان اللي المستخدم بيكتبه ما يتمسحش
      if (tab === 'more') render(); else if (window.paintChrome) window.paintChrome();
    } catch (e) {}
  }
  setTimeout(silentCheck, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) silentCheck(); });
  window.addEventListener('online', () => silentCheck());
  setInterval(() => { if (!document.hidden) silentCheck(); }, 15 * 60e3);
  try { const u = localStorage.getItem('masrofi_updated'); if (u) { localStorage.removeItem('masrofi_updated'); setTimeout(() => toast('✅ اتحدّث التطبيق لـ ' + u), 800); } } catch (e) {}

  window.updateCard = function () {
    const cur = UPD.current ? `<div class="mut" style="margin-bottom:8px">الإصدار الحالي: <b dir="ltr">${esc(UPD.current)}</b></div>` : '';
    let body;
    switch (UPD.state) {
      case 'checking': body = '<div class="mut">⏳ بندوّر على تحديث…</div>'; break;
      case 'none': body = '<div class="mut">✅ إنت على آخر إصدار. مفيش تحديث متاح.</div>'; break;
      case 'offline': body = '<div class="mut">📴 مفيش نت دلوقتي، فمش قادرين نشوف لو في تحديث. التطبيق شغال عادي من غير نت.</div>'; break;
      case 'available': body = `<div class="mut" style="margin-bottom:8px">🆕 في تحديث متاح: <b dir="ltr">${esc(UPD.remote)}</b>${UPD.notes ? '<br>' + esc(UPD.notes) : ''}</div><button class="btn" data-act="updAsk">🔄 تحديث الآن</button>`; break;
      case 'updating': body = '<div class="mut">⏳ بنحمّل التحديث… ' + (MZN ? `<b id="updPct">${UPD.pct || 0}%</b>` : 'التطبيق هيعيد التشغيل لوحده لما يخلص.') + '</div>'; break;
      case 'error': body = `<div class="vfail" role="alert" style="margin:0 0 8px"><b>⚠️ ${esc(UPD.err)}</b></div>${MZN && UPD.remote && UPD.remote !== UPD.current ? '<button class="btn" data-act="updAsk">🔄 تحديث الآن</button> ' : ''}`; break;
      default: body = '';
    }
    const again = ['none', 'offline', 'error'].includes(UPD.state) ? '<button class="btn sec sm" data-act="updCheck" style="margin-top:8px">🔍 دوّر تاني</button>' : '';
    return `<div class="card"><h3>🔄 التحديث${window.updBadge() ? ' <i class="updot inl" aria-label="في تحديث"></i>' : ''}</h3>${cur}${body}${again}<div class="mut" style="margin-top:8px;font-size:12.5px">التطبيق ما بيتحدّثش لوحده. أي تحديث جديد بيستنى موافقتك من هنا.</div></div>`;
  };

  const origToggle = A.toggleDD;
  Object.assign(A, {
    toggleDD(d) {
      origToggle.call(A, d);
      if (d && d.id === 'm_التحديث' && openDD === d.id && UPD.state !== 'updating') { UPD.state = 'idle'; checkUpdate(); }
    },
    updCheck() { UPD.state = 'idle'; checkUpdate(); },
    updAsk() { askUpdate(); },
    bioOn() { bioEnable(); },
    bioOff() { bioGuard(() => askC('إلغاء الفتح بالبصمة؟ هيفضل قفل الـ PIN شغال.', () => { try { localStorage.removeItem(BIOKEY); } catch (e) {} toast('اتلغى الفتح بالبصمة'); render(); }, 'إلغاء البصمة')); },
    bioUnlock() { bioUnlock(false); }
  });

  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'bioSens') {
      const on = e.target.checked;
      if (on) { try { localStorage.removeItem(SENSKEY); } catch (x) {} toast('✅ العمليات الحساسة محتاجة بصمة'); return; }
      e.target.checked = true; // الإيقاف نفسه عملية حساسة
      bioGuard(() => { try { localStorage.setItem(SENSKEY, '0'); } catch (x) {} toast('اتلغت بصمة العمليات الحساسة'); render(); });
    }
  });
  // لو قفل الـ PIN كان ظاهر قبل ما الملف ده يتحمّل (أول فتح للتطبيق): نضيف زرار البصمة ونطلبها
  if (typeof pinOpen !== 'undefined' && pinOpen && bioOn()) { paintPin(''); setTimeout(() => bioUnlock(true), 400); }
})();
