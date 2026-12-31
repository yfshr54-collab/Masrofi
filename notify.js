/* v2.9: إشعارات على الموبايل — مواعيد المصاريف الثابتة، وتذكير تسجيل مصاريف اليوم.
 * مفيش سيرفر: التطبيق بيكتب قايمة التذكيرات الجاية (أسبوعين) في كاش 'masrofi-meta' من غير أي مبالغ،
 * والـ Service Worker بيعرض اللي جه ميعاده:
 *   1) لما كروم يصحّيه في الخلفية (Periodic Background Sync: أندرويد + التطبيق متثبّت، والمتصفح بيحدد الوقت)،
 *   2) أو من مؤقّت جوه الصفحة طول ما التطبيق مفتوح أو في الخلفية.
 * لو التطبيق قدامك وقت التذكير، بيظهر كرسالة جوه التطبيق بدل إشعار.
 */
(() => {
  const META = 'masrofi-meta', QKEY = './__notif_queue', TAG = 'masrofi-reminders';
  const DEF = { on: false, fixed: true, pre: true, evening: true, eveAt: '21:00' };
  const cfg = () => Object.assign({}, DEF, UI.notif || {});
  const setCfg = o => { UI.notif = Object.assign(cfg(), o); saveUI(); };
  const canSW = () => 'serviceWorker' in navigator && window.isSecureContext;
  const supported = () => !!MZN || 'Notification' in window && canSW();
  const perm = () => MZN ? MZN.notifState() : ('Notification' in window ? Notification.permission : 'unsupported');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const tsOf = (ds, hm) => { const p = ds.split('-').map(Number), t = String(hm || '00:00').split(':').map(Number); return new Date(p[0], p[1] - 1, p[2], t[0] || 0, t[1] || 0).getTime(); };
  const endOf = ds => tsOf(ds, '23:59') + 59000;
  const addDay = (ds, n) => { const d = toD(ds); d.setDate(d.getDate() + n); return ymd(d); };

  // التذكيرات الجاية. بدون مبالغ، ولو البيانات مشفّرة بكلمة سر من غير أسماء كمان
  window.notifQueue = function () {
    const c = cfg(); if (!c.on || LOCKED || LOADING) return [];
    const q = [], now = Date.now(), today = todayStr(), priv = !!CK;
    const paidIn = (f, m) => S.expenses.some(e => e.fid === f.id && mOf(e.date) === m);
    for (let i = 0; i < 15; i++) {
      const ds = addDay(today, i), m = mOf(ds);
      if (c.fixed) (S.fixed || []).forEach(f => {
        if (f.start > m || (f.end && f.end < m) || fixedDueOf(f, m) !== ds || paidIn(f, m)) return;
        const name = priv ? 'مصروف ثابت' : f.name, auto = f.auto && (f.autoFrom || '') <= m;
        q.push({ id: 'fx:' + f.id + ':' + ds, at: tsOf(ds, '10:00'), until: endOf(addDay(ds, 1)),
          title: auto ? '🔁 ' + name + ' هيتسجل النهاردة' : '📌 ميعاد ' + name + ' النهاردة',
          body: auto ? 'افتح مصروفي عشان يتسجل من الحساب اللي اخترته.' : 'بعد ما تدفعه دوس «دفعت» في مصروفي.' });
        if (c.pre && !auto) { const pd = addDay(ds, -1); q.push({ id: 'fp:' + f.id + ':' + ds, at: tsOf(pd, '20:00'), until: endOf(pd), title: '⏰ بكرة ميعاد ' + name, body: 'جهّز المبلغ في الحساب اللي هتدفع منه.' }); }
      });
      if (c.fixed) (window.reminderHooks || []).forEach(h => { try { h(ds, priv, x => q.push(x), endOf, tsOf, addDay); } catch (e) {} });
      if (c.evening && !(ds === today && S.expenses.some(e => e.date === today && !e.fid)))
        q.push({ id: 'ev:' + ds, at: tsOf(ds, c.eveAt), until: endOf(ds), title: '📝 سجّلت مصاريف النهاردة؟', body: 'ثواني وتسجل اللي صرفته عشان حساباتك تفضل مظبوطة.' });
    }
    return q.filter(x => x.until > now).sort((a, b) => a.at - b.at);
  };

  async function swReg(ms) {
    if (!canSW()) return null;
    try { return await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), ms || 3000))]); } catch (e) { return null; }
  }
  // اطلب من الـ SW يعرض اللي جه ميعاده (quiet = التطبيق قدامك: يتعلّم عليه ويظهر جوه التطبيق بس)
  async function check() {
    const r = await swReg(); const w = r && r.active; if (!w) return;
    w.postMessage({ type: 'notif-check', quiet: document.visibilityState === 'visible' });
  }
  if (canSW()) navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data; if (!d || d.type !== 'notif-due' || !d.quiet || !d.due || !d.due.length) return;
    toast(d.due[0].title + (d.due.length > 1 ? ' (+' + (d.due.length - 1) + ')' : ''));
  });

  let timer = 0, deb = 0;
  async function sync() {
    const q = notifQueue();
    // أندرويد بيظبط المنبّه بنفسه. والبيانات مقفولة = القايمة القديمة تفضل زي ما هي
    if (MZN) { if (!LOCKED && !LOADING) MZN.queue(q); return q; }
    if (window.caches) { try { const c = await caches.open(META); await c.put(QKEY, new Response(JSON.stringify({ q, ts: Date.now() }), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {} }
    clearTimeout(timer);
    if (!q.length) return q;
    check();
    const next = q.find(x => x.at > Date.now());
    if (next && next.at - Date.now() < 864e5) timer = setTimeout(sync, next.at - Date.now() + 1000);
    return q;
  }
  window.notifSync = sync;
  const soon = () => { clearTimeout(deb); deb = setTimeout(sync, 600); };

  let bg = '?';
  async function regPeriodic() {
    const r = await swReg(); if (!r || !('periodicSync' in r)) return (bg = 'no');
    try {
      const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
      if (st.state !== 'granted') return (bg = 'off');
      await r.periodicSync.register(TAG, { minInterval: 4 * 3600e3 }); return (bg = 'ok');
    } catch (e) { return (bg = 'no'); }
  }

  A.notifOn = async () => {
    if (!supported()) { toast('المتصفح ده مش بيدعم الإشعارات'); return; }
    let p = perm();
    if (p === 'default') { try { p = MZN ? await MZN.notifAsk() : await Notification.requestPermission(); } catch (e) {} }
    if (p !== 'granted') { toast('🚫 الإذن مرفوض. فعّل الإشعارات لمصروفي من إعدادات الموبايل أو المتصفح'); render(); return; }
    setCfg({ on: true }); await regPeriodic(); await sync(); toast('🔔 الإشعارات اتفعّلت'); render();
  };
  A.notifOff = async () => {
    setCfg({ on: false }); await sync();
    try { const r = await swReg(); if (r && r.periodicSync) await r.periodicSync.unregister(TAG); } catch (e) {}
    toast('🔕 الإشعارات اتقفلت'); render();
  };
  A.notifTest = async () => {
    if (MZN) { if (perm() === 'granted') { MZN.notifTest(); toast('اتبعت إشعار تجربة'); } else toast('لازم تفعّل الإشعارات الأول'); return; }
    const r = await swReg();
    if (!r || perm() !== 'granted') { toast('لازم تفعّل الإشعارات الأول'); return; }
    try { await r.showNotification('🔔 تجربة من مصروفي', { body: 'الإشعارات شغالة ✅', tag: 'test', lang: 'ar', dir: 'rtl', icon: './icons/icon-192.png', badge: './icons/icon-192.png' }); toast('اتبعت إشعار تجربة'); }
    catch (e) { toast('ما قدرتش أبعت الإشعار: ' + (e.message || e)); }
  };

  function card() {
    const c = cfg(), p = perm(), on = c.on && p === 'granted';
    const st = !supported() ? '⚠️ المتصفح ده مش بيدعم الإشعارات.'
      : p === 'denied' ? '🚫 الإشعارات مرفوضة لمصروفي. فعّلها من إعدادات الموبايل (التطبيقات ← مصروفي/كروم ← الإشعارات) وبعدين ارجع هنا.'
      : on ? '✅ مفعّلة' + (MZN || bg === 'ok' ? '، وبتشتغل كمان والتطبيق مقفول.' : bg === 'no' || bg === 'off' ? '. ⚠️ المتصفح هنا مش بيسمح بالتذكير والتطبيق مقفول خالص، فهتوصلك وهو مفتوح أو في الخلفية.' : '.')
      : '🔕 مقفولة';
    const chk = (k, l) => `<label class="row" style="gap:10px;cursor:pointer;margin:6px 0"><input type="checkbox" data-nf="${k}" ${c[k] ? 'checked' : ''} ${on ? '' : 'disabled'} style="width:auto"><span>${l}</span></label>`;
    return `<div class="card"><h3>🔔 الإشعارات</h3>
      <div class="mut" style="margin-bottom:8px">${st}</div>
      ${chk('fixed', '📌 مواعيد الثابت والجمعيات وسداد الكارت (10 الصبح)')}
      ${chk('pre', '⏰ قبل الميعاد بيوم (8 بالليل)')}
      ${chk('evening', '📝 تذكير آخر اليوم لو ما سجلتش مصاريف')}
      <label class="row" style="gap:10px;margin:6px 0"><span>ميعاد تذكير آخر اليوم</span><input type="time" id="nfEve" value="${esc(c.eveAt)}" ${on ? '' : 'disabled'} style="width:auto"></label>
      <div class="row wrapx" style="margin-top:8px">${on ? '<button class="btn sec sm" data-act="notifTest">جرّب إشعار</button><button class="btn bad sm" data-act="notifOff">قفل الإشعارات</button>' : supported() && p !== 'denied' ? '<button class="btn sm" data-act="notifOn">🔔 تفعيل الإشعارات</button>' : ''}</div>
      <div class="mut" style="margin-top:8px;font-size:12.5px">الإشعار مفيهوش أي مبالغ${CK ? ' ولا أسماء (بياناتك مشفّرة)' : ''}. ${MZN ? 'بيوصلك في ميعاده والتطبيق مقفول. افتح مصروفي مرة كل أسبوعين على الأقل عشان المواعيد الجاية تتحدّث.' : 'عشان توصلك والتطبيق مقفول لازم يكون متثبّت على الشاشة الرئيسية، وأندرويد هو اللي بيحدد إمتى يصحّيه في الخلفية، فممكن الإشعار يتأخر شوية عن ميعاده بالظبط.'}</div></div>`;
  }
  const oldCards = window.viewMoreCards;
  window.viewMoreCards = function () { return oldCards.apply(this, arguments) + card(); };

  document.addEventListener('change', e => {
    const t = e.target; if (!t) return;
    if (t.dataset && t.dataset.nf) { setCfg({ [t.dataset.nf]: t.checked }); soon(); }
    else if (t.id === 'nfEve' && /^\d\d:\d\d$/.test(t.value)) { setCfg({ eveAt: t.value }); soon(); }
  });
  onHook('afterSave', () => { if (cfg().on) soon(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg().on) soon(); });
  // أول ما البيانات تتحمّل
  let first = true;
  onHook('afterRender', () => { if (first && !LOCKED && !LOADING) { first = false; if (cfg().on) { soon(); regPeriodic(); } } });
})();
