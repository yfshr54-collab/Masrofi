/* الرئيسية المبسطة + ملخص الشهر كصورة + استقبال رسالة البنك من زرار «مشاركة» */
(() => {
  /* ---------- الرئيسية: «الفاضل معايا» بس، والباقي المستخدم يختاره ---------- */
  const CARDS = [
    ['summary', '🧾 ملخص الشهر بالتفصيل'], ['daily', '📅 تقدر تصرف كام في اليوم'],
    ['forecast', '🔮 توقع آخر الشهر'], ['budgets', '🚦 ميزانيات الأنواع (كاملة)'], ['upcoming', '📆 الجاي في 7 أيام'], ['season', '🌙 المواسم'], ['income', '💵 الدخل'], ['donut', '🍩 المصاريف حسب النوع'],
    ['history', '📈 آخر 6 شهور'], ['debts', '💳 الديون'], ['goals', '🎯 المدخرات'], ['tips', '💡 الملاحظات']
  ];
  const shown = () => UI.homeShow || {};

  // بنعرف نوع كل كارت من عنوانه، واللي مش معروف (تنبيهات مهمة) بيفضل ظاهر
  function kind(el) {
    const h = (el.querySelector('h3') || {}).textContent || '';
    if (el.classList.contains('call')) return /^\s*📅/.test(el.textContent) ? 'daily' : null;
    if (h.startsWith('ملخص')) return 'summary';
    const map = [['🔮', 'forecast'], ['💵', 'income'], ['🍩', 'donut'], ['📈', 'history'], ['💳', 'debts'], ['🎯', 'goals'], ['🧠', 'tips'], ['💡', 'tips']];
    const hit = map.find(m => h.includes(m[0]));
    if (hit) return hit[1];
    return /موسم|رمضان|العيد|المدارس/.test(h) ? 'season' : null;
  }

  const origHome = window.viewHome;
  window.viewHome = function (c) {
    const t = document.createElement('template');
    t.innerHTML = origHome.apply(this, arguments);
    const keep = [...t.content.children].filter(el => { const k = kind(el); return !k || shown()[k]; });
    const total = accTotal(), due = c.fixedDue + c.debtDue + c.saveDue;
    const rows = accNames().map(n => { const b = walletBalance(n); return `<div class="item" data-act="accLog" data-id="${esc(n)}" role="button" tabindex="0" style="cursor:pointer;text-align:start"><span>${accLabel(n)}</span><b style="color:${b < 0 ? 'var(--bad)' : 'inherit'}">${accMoney(b)} ‹</b></div>`; }).join('');
    const setup = accNeedsSetup() ? '<div class="call" style="text-align:start">👋 اكتب الفلوس اللي معاك دلوقتي في كل حساب (مرة واحدة)، وبعدها التطبيق بيحسب لوحده.<div class="row" style="margin-top:8px"><button class="btn sm" data-act="accSetup">✎ ظبط الأرصدة</button></div></div>' : '';
    const hero = `<div class="card" id="hcash" style="text-align:center">
      <div class="mut">إجمالي فلوسي دلوقتي</div>
      <div id="htotal" style="font-size:42px;font-weight:bold;line-height:1.4;color:var(--${total < 0 ? 'bad' : 'ok'})">${total < 0 ? '−' : ''}${fmt(Math.abs(total))} <span style="font-size:18px">${CUR}</span></div>${accExtra.summary()}
      ${M === CURM && due > 0 ? `<div class="mut">بعد التزامات الشهر: <b>${accMoney(total - due)}</b></div>` : ''}
      ${setup}<div style="margin-top:8px">${rows}${rows && accExtra.archTotal ? accExtra.archTotal() : ''}</div>
      <div class="row wrapx" style="justify-content:center;margin-top:12px"><button class="btn sm" data-act="addIncome">+ دخل</button><button class="btn sec sm" data-act="wTransfer">🔁 تحويل</button><button class="btn sec sm" data-act="smsPaste">📩 رسالة بنك</button><button class="btn sec sm" data-act="shareMonth">📤 ملخص الشهر</button></div></div>`;
    // التنبيهات اللي بتظهر تحت الكارت الكبير (الكارت، الجمعيات، الميزانيات، الجاي): كل وحدة بتسجل نفسها بـ homeSlot
    return hero + homeSlots(c) + keep.map(el => el.outerHTML).join('') +
      '<div style="text-align:center;margin:4px 0 16px"><button class="btn sec sm" data-act="homeCfg">⚙️ تخصيص الرئيسية</button></div>';
  };

  const origMonth = window.viewMonth;
  window.viewMonth = function (c) {
    return origMonth.apply(this, arguments) + '<button class="btn noprint" style="width:100%;margin-bottom:12px" data-act="shareMonth">📤 شارك ملخص الشهر (واتساب)</button>';
  };

  A.homeCfg = () => {
    const f = $('#dform');
    f.innerHTML = '<h2 style="margin-top:0">⚙️ تخصيص الرئيسية</h2><div class="mut" style="margin-bottom:6px">«إجمالي فلوسي» وأرصدة الحسابات ظاهرين دايماً. علّم على اللي عايز تشوفه معاه.</div>' +
      CARDS.map(([k, l]) => `<label style="display:flex;align-items:center;gap:10px;font-size:15px;color:var(--tx);padding:7px 0;margin:0"><input type="checkbox" name="${k}" style="width:20px;height:20px;flex:none" ${(k in shown() ? shown()[k] : k === 'upcoming') ? 'checked' : ''}> ${l}</label>`).join('') +
      '<div class="row" style="margin-top:12px"><button class="btn" style="flex:1">حفظ</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>';
    f.onsubmit = e => {
      e.preventDefault();
      UI.homeShow = Object.fromEntries(CARDS.map(([k]) => [k, f.elements[k].checked]));
      saveUI(); $('#dlg').close(); render();
    };
    $('#dcancel').onclick = () => $('#dlg').close();
    $('#dlg').showModal();
  };

  /* ---------- ملخص الشهر كصورة ---------- */
  function drawSummary() {
    const hid = HIDEAMT; HIDEAMT = false;
    try { return drawSummary0(); } finally { HIDEAMT = hid; }
  }
  function drawSummary0() {
    const c = calc(M), W = 1080;
    const byCat = Object.entries(c.byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = 900 + (byCat.length ? 90 + byCat.length * 90 : 0);
    const x = cv.getContext('2d');
    const text = (s, px, y, size, color, align, bold) => { x.font = `${bold ? 'bold ' : ''}${size}px Tahoma, "Segoe UI", sans-serif`; x.fillStyle = color; x.textAlign = align; x.direction = 'rtl'; x.fillText(s, px, y); };
    x.fillStyle = '#f3f6f6'; x.fillRect(0, 0, W, cv.height);
    x.fillStyle = '#0f766e'; x.fillRect(0, 0, W, 300);
    text('ملخص ' + mName(M), W / 2, 110, 56, '#fff', 'center', true);
    text('الفاضل من دخل الشهر', W / 2, 180, 34, '#ccfbf1', 'center');
    text((c.cash < 0 ? '−' : '') + money(Math.abs(c.cash)), W / 2, 262, 72, '#fff', 'center', true);
    let y = 345;
    for (const [label, v] of [['الدخل', c.income], ['المصروفات', c.spent], ['سداد ديون', c.debtPaid], ['ادخار', c.saveNow]]) {
      x.fillStyle = '#fff'; x.fillRect(60, y, W - 120, 100);
      text(label, W - 100, y + 65, 38, '#667877', 'right');
      text(money(v), 100, y + 65, 42, '#0f1f1f', 'left', true);
      y += 118;
    }
    if (byCat.length) {
      y += 60; text('أكتر المصاريف', W - 60, y, 42, '#0f1f1f', 'right', true); y += 30;
      for (const [id, v] of byCat) {
        const k = catOf(id);
        text(k.icon + ' ' + k.name, W - 60, y + 36, 34, '#0f1f1f', 'right');
        text(money(v), 60, y + 36, 34, '#0f1f1f', 'left', true);
        x.fillStyle = '#e1e8e8'; x.fillRect(60, y + 54, W - 120, 14);
        const w = (W - 120) * v / byCat[0][1];
        x.fillStyle = k.color; x.fillRect(W - 60 - w, y + 54, w, 14);
        y += 90;
      }
    }
    text('مدير ميزانيتي', W / 2, cv.height - 40, 28, '#667877', 'center');
    return cv;
  }
  A.shareMonth = () => {
    const cv = drawSummary();
    cv.toBlob(blob => {
      if (!blob) { toast('ما قدرتش أعمل الصورة'); return; }
      const file = new File([blob], 'masrofi-' + M + '.png', { type: 'image/png' });
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      const f = $('#dform'), url = URL.createObjectURL(blob);
      f.innerHTML = `<img src="${url}" alt="ملخص ${mName(M)}" style="width:100%;max-height:60vh;object-fit:contain;border-radius:12px"><div class="row" style="margin-top:12px">${canShare ? '<button type="button" class="btn" id="shGo" style="flex:1">📤 مشاركة</button>' : ''}<a class="btn sec" href="${url}" download="${file.name}" style="text-decoration:none">⬇️ حفظ</a><button type="button" class="btn sec" id="dcancel">قفل</button></div>`;
      f.onsubmit = e => e.preventDefault();
      $('#dcancel').onclick = () => $('#dlg').close();
      if (canShare) $('#shGo').onclick = () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') toast('المشاركة ما نفعتش، دوس «حفظ»'); });
      $('#dlg').addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
      $('#dlg').showModal();
    }, 'image/png');
  };

  /* ---------- رسالة البنك من «مشاركة» ---------- */
  const SHARE = 'masrofi_shared';
  try {
    if (location.hash.startsWith('#share=')) {
      sessionStorage.setItem(SHARE, decodeURIComponent(location.hash.slice(7)));
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  } catch (e) {}
  function takeShared() {
    let text = ''; try { text = sessionStorage.getItem(SHARE) || ''; } catch (e) {}
    if (!text) return;
    const w = $('#welcome');
    if (w && !w.hidden) closeWelcome();
    // نستنى فتح القفل وتحميل البيانات وقفل أي نافذة
    if (LOCKED || LOADING || pinOpen || $('#dlg').open) { setTimeout(takeShared, 500); return; }
    try { sessionStorage.removeItem(SHARE); } catch (e) {}
    smsIncoming(text);
  }
  setTimeout(takeShared, 700);
  addEventListener('hashchange', () => { if (location.hash.startsWith('#share=')) location.reload(); });

  render();
})();
