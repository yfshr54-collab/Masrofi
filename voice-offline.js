/* مدير ميزانيتي — التسجيل الصوتي بالعربي من غير إنترنت
 * بيتحمّل بعد الكود الأساسي، وبيستبدل محرك التسجيل بس (الواجهة وشاشة المراجعة زي ما هي):
 *   الميكروفون ← MediaRecorder ← تحويل لـ 16kHz ← Whisper على الجهاز (asr-worker.js) ← نص عربي
 *   ← تحليل المبلغ والوصف والتصنيف (parseMulti الموجودة) ← شاشة مراجعة ← حفظ بإيد المستخدم بس.
 * خدمة المتصفح القديمة (Web Speech API) فاضلة كاختيار احتياطي أونلاين بس، لو المحرك المحلي مش متنزّل.
 */
(function () {
  'use strict';
  const VKEY = 'masrofi_voice';
  const LIB_CACHE = 'masrofi-voice-lib-v1';
  const MODEL_CACHE = 'transformers-cache';
  const LIB = ['vendor/transformers/transformers.min.js', 'vendor/transformers/ort-wasm-simd-threaded.jsep.mjs', 'vendor/transformers/ort-wasm-simd-threaded.jsep.wasm', 'asr-worker.js'];
  const LIB_BYTES = 22.6e6;
  const MAX_SEC = 90;
  const MODELS = {
    base: { id: 'onnx-community/whisper-base', name: 'قياسي', mb: 98, bytes: 76e6, note: 'أسرع وأخف (≈ 98 ميجا). الجملة القصيرة بتتحول في حوالي 5–10 ثواني على موبايل متوسط. ممكن يغلط أحياناً في كلمة، وإنت بتراجع قبل الحفظ.' },
    small: { id: 'onnx-community/whisper-small', name: 'دقيق', mb: 265, bytes: 241e6, note: 'أدق بكتير في العربي والأرقام (≈ 265 ميجا)، لكنه أبطأ حوالي 3–4 مرات (ممكن 20–40 ثانية للجملة) ويحتاج موبايل رامات 6 جيجا أو أكتر.' }
  };
  const FILES = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];

  // نحتفظ بالدوال الأصلية (خدمة المتصفح) كاحتياطي
  const L = { recStart: window.recStart, recStop: window.recStop, recCancel: window.recCancel, recPaint: window.recPaint, adVoice: window.adVoice, adReview: window.adReview, micFail: window.micFail, recFinish: window.recFinish };

  const vget = () => { try { return JSON.parse(localStorage.getItem(VKEY) || '{}') || {}; } catch (e) { return {}; } };
  const vset = o => { try { localStorage.setItem(VKEY, JSON.stringify(Object.assign(vget(), o))); } catch (e) {} };
  const recommended = () => 'base'; // الأنسب لأغلب الموبايلات (السرعة اتقاست فعلياً)
  const supported = () => !!(window.Worker && window.caches && window.WebAssembly && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && (window.AudioContext || window.webkitAudioContext));

  /* ---------- حالة التنزيل ---------- */
  const VS = { busy: false, step: '', pct: 0, err: '', model: null, verified: null };
  window.VOICE_STATE = VS;

  async function isCached(model) {
    if (!window.caches) return false;
    try {
      for (const u of LIB) { if (!(await caches.match(new URL(u, location.href).href))) return false; }
      const c = await caches.open(MODEL_CACHE);
      const keys = (await c.keys()).map(r => r.url);
      const id = MODELS[model].id;
      return FILES.every(f => keys.some(k => k.includes('/' + id + '/') && k.endsWith('/' + f)));
    } catch (e) { return false; }
  }
  async function verify() {
    const st = vget();
    if (!st.ready || !st.model) { VS.verified = false; return false; }
    VS.verified = await isCached(st.model);
    if (!VS.verified) vset({ ready: false });
    return VS.verified;
  }
  window.voiceReady = () => { const st = vget(); return !!(st.ready && st.model && VS.verified !== false); };

  /* ---------- الـ Worker ---------- */
  let W = null, seq = 0;
  const pend = {};
  let onProg = null;
  function worker() {
    if (W) return W;
    W = new Worker('asr-worker.js', { type: 'module' });
    W.onmessage = e => {
      const m = e.data || {};
      if (m.type === 'progress') { if (onProg) onProg(m); return; }
      const p = pend[m.id]; if (!p) return; delete pend[m.id];
      if (m.type === 'error') p.rej(new Error(m.message)); else p.res(m);
    };
    W.onerror = e => {
      const msg = (e && e.message) || 'تعذر تشغيل محرك الصوت';
      Object.keys(pend).forEach(k => { pend[k].rej(new Error(msg)); delete pend[k]; });
      try { W.terminate(); } catch (x) {} W = null;
    };
    return W;
  }
  // WebGPU (تجريبي): لو متفعّل بنطلبه، والـ worker بيرجع لـ WASM لوحده لو ما نفعش
  const GPUKEY = 'masrofi_gpu';
  const gpuPref = () => { try { return localStorage.getItem('masrofi_gpu_lab') === '1' && localStorage.getItem(GPUKEY) === '1'; } catch (e) { return false; } };
  const GPU = { last: '', ms: 0 };
  function rawCall(msg, transfer) {
    return new Promise((res, rej) => {
      const id = ++seq;
      pend[id] = { res: m => { if (m && m.device) { GPU.last = m.device; if (m.type === 'result') GPU.ms = m.ms; } res(m); }, rej };
      worker().postMessage(Object.assign({ id }, msg), transfer || []);
    });
  }
  function call(msg, transfer) {
    if (!((msg.type === 'load' || msg.type === 'run') && gpuPref())) return rawCall(msg, transfer);
    // حارس: لو WebGPU علّق أو بطّأ جداً، نقفله ونعيد نفس الطلب بالطريقة العادية
    const backup = msg.audio ? new Float32Array(msg.audio) : null;
    const lim = msg.type === 'load' ? 60000 : 45000;
    let t;
    const guard = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('gpu-timeout')), lim); });
    return Promise.race([rawCall(Object.assign({}, msg, { device: 'webgpu' }), transfer), guard])
      .then(r => { clearTimeout(t); return r; }, e => {
        clearTimeout(t);
        if (!e || e.message !== 'gpu-timeout') throw e;
        try { localStorage.setItem(GPUKEY, '0'); } catch (x) {}
        killWorker(); GPU.last = 'wasm'; GPU.off = true;
        toast('⚡ WebGPU كان بطيء على الموبايل ده، فقفلناه ورجعنا للطريقة العادية');
        return rawCall(backup ? Object.assign({}, msg, { audio: backup }) : msg, []);
      });
  }
  // بعد دقيقة ونص من غير استخدام بنقفل المحرك عشان نرجّع الذاكرة كلها ونوفّر البطارية
  let idleT = 0;
  function idleKill() { clearTimeout(idleT); idleT = setTimeout(() => { if (!REC && !VS.busy) killWorker(); }, 90000); }
  function killWorker() { if (W) { try { W.terminate(); } catch (e) {} W = null; } Object.keys(pend).forEach(k => { pend[k].rej(new Error('stopped')); delete pend[k]; }); }

  /* ---------- تنزيل المحرك والنموذج (مرة واحدة) ---------- */
  function paintProg() {
    document.querySelectorAll('[data-vprog]').forEach(el => { el.style.width = Math.round(VS.pct) + '%'; });
    document.querySelectorAll('[data-vprogt]').forEach(el => { el.textContent = VS.step + (VS.pct ? ' — ' + Math.round(VS.pct) + '%' : ''); });
  }
  function repaint() { if (typeof AD !== 'undefined' && AD) adPaint(); else if (typeof tab !== 'undefined' && tab === 'more') render(); }

  async function download(model) {
    if (VS.busy) return;
    if (!supported()) { toast('المتصفح ده ما بيدعمش التسجيل الصوتي المحلي. استخدم Google Chrome حديث.'); return; }
    if (!navigator.onLine) { toast('التنزيل محتاج نت مرة واحدة بس. شغّل النت وجرّب تاني.'); return; }
    const M = MODELS[model]; if (!M) return;
    Object.assign(VS, { busy: true, err: '', pct: 0, model, step: 'بنجهز…' }); repaint();
    try {
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
      if (navigator.storage && navigator.storage.estimate) {
        try { const est = await navigator.storage.estimate(); const free = (est.quota || 0) - (est.usage || 0); if (est.quota && free < (M.bytes + LIB_BYTES) * 1.2) throw new Error('المساحة الفاضية على الموبايل مش كفاية (محتاج حوالي ' + M.mb + ' ميجا).'); } catch (e) { if (/المساحة/.test(e.message)) throw e; }
      }
      // 1) محرك التشغيل (ملفات المكتبة) → كاش التطبيق
      const total = LIB_BYTES + M.bytes;
      let got = 0;
      const cache = await caches.open(LIB_CACHE);
      for (const u of LIB) {
        const abs = new URL(u, location.href).href;
        if (await cache.match(abs)) { got += u.endsWith('.wasm') ? 21.6e6 : 0.5e6; continue; }
        VS.step = 'بننزّل محرك التشغيل'; paintProg();
        const res = await fetch(abs, { cache: 'reload' });
        if (!res.ok) throw new Error('ملف ناقص على السيرفر: ' + u + ' (HTTP ' + res.status + ')');
        const reader = res.body.getReader(); const parts = [];
        for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; VS.pct = Math.min(99, got / total * 100); paintProg(); }
        await cache.put(abs, new Response(new Blob(parts), { headers: { 'Content-Type': res.headers.get('Content-Type') || (u.endsWith('.wasm') ? 'application/wasm' : 'text/javascript') } }));
      }
      // 2) النموذج نفسه (Whisper) → transformers-cache
      const libDone = got; const per = {};
      VS.step = 'بننزّل نموذج الصوت العربي (' + M.name + ')'; paintProg();
      onProg = m => {
        if (!m.file) return;
        if (m.status === 'progress') per[m.file] = m.loaded; else if (m.status === 'done' && per[m.file] === undefined) per[m.file] = 0;
        const sum = Object.values(per).reduce((a, b) => a + b, 0);
        VS.pct = Math.min(99, (libDone + sum) / total * 100); paintProg();
      };
      killWorker();
      await call({ type: 'load', model });
      onProg = null;
      // 3) تجربة فعلية للمحرك على ثانية صمت (بتتأكد إن كل حاجة شغالة قبل ما نقول جاهز)
      VS.step = 'بنجرّب المحرك على الموبايل'; VS.pct = 99; paintProg();
      await call({ type: 'run', model, audio: new Float32Array(16000) });
      if (!(await isCached(model))) throw new Error('الملفات اتنزلت بس ما اتخزنتش على الموبايل. اتأكد إن التصفح الخفي مقفول وإن في مساحة.');
      // نمسح النموذج التاني لو كان متنزّل عشان المساحة
      const other = model === 'base' ? 'small' : 'base';
      await deleteModel(other, true);
      vset({ ready: true, model, at: Date.now() }); VS.verified = true; killWorker();
      Object.assign(VS, { busy: false, pct: 100, step: '' });
      toast('✅ التسجيل الصوتي بقى جاهز من غير نت');
    } catch (e) {
      onProg = null; killWorker();
      Object.assign(VS, { busy: false, err: (e && e.message) || String(e), step: '' });
      if (!navigator.onLine) VS.err = 'النت فصل أثناء التنزيل. شغّله ودوس تنزيل تاني (هيكمّل من اللي اتنزل).';
    }
    repaint();
  }
  async function deleteModel(model, silent) {
    try {
      const c = await caches.open(MODEL_CACHE); const id = MODELS[model].id;
      for (const r of await c.keys()) if (r.url.includes('/' + id + '/')) await c.delete(r);
    } catch (e) {}
    const st = vget();
    if (st.model === model) { vset({ ready: false, model: null }); VS.verified = false; killWorker(); }
    if (!silent) { toast('اتمسح النموذج الصوتي'); repaint(); }
  }

  /* ---------- واجهة الإعداد ---------- */
  function setupHtml(where) {
    const st = vget(), ready = window.voiceReady(), pick = VS.model || st.pickModel || recommended();
    if (!supported()) return '<div class="mut">⚠️ المتصفح ده ما بيدعمش التسجيل الصوتي المحلي. استخدم Google Chrome حديث على أندرويد.</div>';
    if (VS.busy) return `<div class="mut" style="margin-bottom:6px"><b data-vprogt>${esc(VS.step)}${VS.pct ? ' — ' + Math.round(VS.pct) + '%' : ''}</b></div>
      <div style="height:10px;border-radius:6px;background:var(--bd);overflow:hidden"><div data-vprog style="height:100%;width:${Math.round(VS.pct)}%;background:var(--pri);transition:width .3s"></div></div>
      <div class="mut" style="margin-top:6px;font-size:12.5px">خلي التطبيق مفتوح والنت شغال لحد ما يخلص. ده بيحصل مرة واحدة بس.</div>`;
    if (ready && where === 'more') {
      const M = MODELS[st.model];
      return `<div class="mut" style="margin-bottom:8px">✅ جاهز ويشتغل من غير نت — النموذج: <b>${M.name}</b> (≈ ${M.mb} ميجا متخزنين على الموبايل). الكلام بيتحول لنص على الموبايل نفسه ومش بيتبعت لأي سيرفر.</div>
      <div class="row wrapx"><button class="btn sec sm" data-act="vDl" data-id="${st.model === 'base' ? 'small' : 'base'}">تغيير لـ «${MODELS[st.model === 'base' ? 'small' : 'base'].name}»</button><button class="btn bad sm" data-act="vDel" data-id="${st.model}">مسح النموذج</button></div>`;
    }
    const opts = Object.keys(MODELS).map(k => `<label style="display:flex;align-items:flex-start;gap:10px;width:100%;margin:0;padding:10px 0;border-bottom:1px dashed var(--bd);cursor:pointer;color:var(--tx);font-size:14px;text-align:right"><input type="radio" name="vModel" value="${k}" ${k === pick ? 'checked' : ''} style="margin-top:4px;flex:none;width:18px;height:18px;accent-color:var(--pri)"><span style="flex:1;min-width:0"><b>${MODELS[k].name}</b>${k === recommended() ? ' <small class="mut">(مُقترح)</small>' : ''}<br><span class="mut" style="font-size:12.5px">${MODELS[k].note}</span></span></label>`).join('');
    const off = !navigator.onLine;
    return `<div class="mut" style="margin-bottom:8px">عشان تسجّل مصروفاتك بصوتك <b>من غير إنترنت</b>، نزّل محرك التعرف على الكلام العربي مرة واحدة (والنت شغال). بعد كده بيشتغل على الموبايل نفسه من غير نت، وكلامك ما بيتبعتش لأي سيرفر.</div>
      ${VS.err ? `<div class="vfail" role="alert" style="margin:0 0 8px"><b>⚠️ ${esc(VS.err)}</b></div>` : ''}
      ${opts}
      <button type="button" class="btn" style="width:100%;margin-top:10px" data-act="vDl" ${off ? 'disabled' : ''}>⬇️ تنزيل المحرك الصوتي</button>
      ${off ? '<div class="mut" style="margin-top:6px">📴 مفيش نت دلوقتي. التنزيل محتاج نت مرة واحدة بس. لحد ما تنزّله، استخدم «كتابة» أو «يدوي».</div>' : ''}`;
  }
  function gpuHtml() {
    if (!('gpu' in navigator)) return '';
    try { if (localStorage.getItem('masrofi_gpu_lab') !== '1') return ''; } catch (e) { return ''; } // مخفي لحد ما يتجرب على موبايل حقيقي
    const on = gpuPref();
    const st = GPU.last ? `<div class="mut" style="font-size:12.5px;margin-top:4px">آخر تشغيل كان على: <b>${GPU.last === 'webgpu' ? 'كارت الشاشة (WebGPU)' : 'المعالج (WASM)'}</b>${GPU.ms ? ' • ' + (GPU.ms / 1000).toFixed(1) + ' ثانية' : ''}${(on || GPU.off) && GPU.last !== 'webgpu' ? ' — WebGPU ما اشتغلش كويس على الموبايل ده فرجعنا للطريقة العادية' : ''}</div>` : '';
    return `<label class="row" style="gap:8px;align-items:flex-start;margin-top:12px;cursor:pointer"><input type="checkbox" id="vGpu" ${on ? 'checked' : ''} style="width:auto;margin-top:3px"><span>⚡ تسريع بكارت الشاشة (WebGPU) — تجريبي<br><span class="mut" style="font-size:12.5px">ممكن يسرّع التحويل على موبايلات كتير، وعلى غيرها ممكن يبطّأ. لو ما اشتغلش بيرجع للطريقة العادية لوحده. جرّبه وقارن الوقت.</span></span></label>${st}`;
  }
  document.addEventListener('change', e => {
    if (!e.target || e.target.id !== 'vGpu') return;
    try { localStorage.setItem(GPUKEY, e.target.checked ? '1' : '0'); } catch (x) {}
    killWorker(); GPU.last = ''; GPU.ms = 0;
    toast(e.target.checked ? '⚡ هنجرب WebGPU في التسجيل الجاي' : 'رجعنا للطريقة العادية');
  });
  window.voiceCard = function () { return `<div class="card"><h3>🎙️ التسجيل الصوتي من غير نت</h3>${setupHtml('more')}${window.voiceReady() ? gpuHtml() : ''}</div>`; };
  document.addEventListener('change', e => { if (e.target && e.target.name === 'vModel') { VS.model = e.target.value; vset({ pickModel: e.target.value }); } });

  /* ---------- التسجيل والتحويل ---------- */
  const vLabel = () => REC.processing ? 'بنحوّل الكلام لنص على الموبايل…' : REC.stopping ? 'بنوقف التسجيل…' : REC.started ? 'جاري التسجيل… اتكلم' : 'بنفتح الميكروفون…';
  const vHint = () => REC.processing ? 'من غير نت — ممكن ياخد ثواني حسب سرعة الموبايل' : (!REC.sound && recSecs() >= 6 ? 'مش سامعين صوت واضح. قرّب الموبايل واتكلم بوضوح.' : (recSecs() >= MAX_SEC - 10 ? 'التسجيل هيقف تلقائياً بعد ' + (MAX_SEC - recSecs()) + ' ثانية' : 'لما تخلص كلامك دوس على المربع الأحمر'));
  function localPaint() {
    if (!REC) return;
    const t = $('#rtime'), l = $('#vlab'), b = $('#rstop'), h = $('#rhint');
    if (t && !REC.processing) t.textContent = recClock();
    if (l) l.textContent = vLabel(); if (h) h.textContent = vHint();
    if (b) b.disabled = !!(REC.stopping || REC.processing);
    if (REC.an && !REC.stopping) {
      const a = REC.an, buf = REC.lvl || (REC.lvl = new Float32Array(a.fftSize)); a.getFloatTimeDomainData(buf);
      let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const rms = Math.sqrt(s / buf.length); if (rms > 0.015) { REC.sound = true; recTalk(); }
    }
    if (REC.started && !REC.stopping && recSecs() >= MAX_SEC) window.recStop();
  }
  window.recPaint = function () { if (REC && REC.engine === 'local') localPaint(); else if (L.recPaint) L.recPaint(); };

  window.recStart = function () {
    if (REC || !AD) return;
    AD.vfail = null;
    if (!window.voiceReady()) { AD.vsetup = true; adPaint(); return; }
    const model = vget().model;
    const R = REC = { engine: 'local', model, prev: AD.voiceText || '', done: '', cur: '', born: Date.now(), t0: 0, started: false, sound: false, stopping: false, processing: false, err: '', log: [], chunks: [], mr: null, stream: null, ctx: null, an: null, timer: 0, watch: 0 };
    R.timer = setInterval(window.recPaint, 150);
    adPaint(); recLog(R, 'local engine ' + model);
    // بنحمّل النموذج في الخلفية وإنت بتتكلم عشان النتيجة تطلع أسرع
    call({ type: 'load', model }).catch(() => {});
    navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(stream => {
      if (REC !== R) { stream.getTracks().forEach(t => t.stop()); return; }
      MICPERM = 'granted'; R.stream = stream;
      let mr;
      try { mr = new MediaRecorder(stream); } catch (e) { recLog(R, 'MediaRecorder ' + e.name); stream.getTracks().forEach(t => t.stop()); window.recCancel(); micFail('audio-capture', R); return; }
      R.mr = mr;
      mr.ondataavailable = e => { if (e.data && e.data.size) R.chunks.push(e.data); };
      mr.onstop = () => transcribe(R);
      mr.onerror = e => { recLog(R, 'recorder error ' + ((e.error && e.error.name) || '')); };
      try {
        const C = window.AudioContext || window.webkitAudioContext; const ctx = new C(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an); R.ctx = ctx; R.an = an;
      } catch (e) {}
      mr.start(250); R.started = true; R.t0 = Date.now(); recLog(R, 'recording ' + mr.mimeType);
      adPaint();
    }, err => {
      if (REC !== R) return; recLog(R, 'getUserMedia ' + err.name); window.recCancel();
      micFail(err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'not-allowed' : 'audio-capture', R);
    });
  };
  window.recStop = function () {
    const R = REC; if (!R) return;
    if (R.engine !== 'local') return L.recStop();
    if (R.stopping) return;
    if (!R.mr) { window.recCancel(); adPaint(); return; }
    R.stopping = true; localPaint(); recLog(R, 'stop pressed');
    try { R.mr.stop(); } catch (e) { transcribe(R); }
  };
  function releaseMic(R) {
    if (R.stream) R.stream.getTracks().forEach(t => t.stop());
    if (R.ctx) { try { R.ctx.close(); } catch (e) {} }
    R.stream = null; R.ctx = null; R.an = null;
  }
  window.recCancel = function () {
    const R = REC; if (!R) return null;
    if (R.engine !== 'local') return L.recCancel();
    REC = null; clearInterval(R.timer);
    if (R.mr) { R.mr.onstop = null; R.mr.ondataavailable = null; try { if (R.mr.state !== 'inactive') R.mr.stop(); } catch (e) {} }
    releaseMic(R);
    return R;
  };

  // لو المستخدم خرج من التطبيق أثناء التسجيل: بنحوّل اللي اتسجل بدل ما نضيّعه
  window.recFinish = function () { if (REC && REC.engine === 'local') { window.recStop(); return; } return L.recFinish(); };

  async function to16k(blob) {
    const arr = await blob.arrayBuffer();
    const C = window.AudioContext || window.webkitAudioContext;
    let buf;
    try { const ctx = new C({ sampleRate: 16000 }); buf = await ctx.decodeAudioData(arr.slice(0)); ctx.close(); }
    catch (e) {
      const ctx = new C(); const b0 = await ctx.decodeAudioData(arr.slice(0)); ctx.close();
      const off = new OfflineAudioContext(1, Math.ceil(b0.duration * 16000), 16000);
      const s = off.createBufferSource(); s.buffer = b0; s.connect(off.destination); s.start(); buf = await off.startRendering();
    }
    if (buf.numberOfChannels === 1) return buf.getChannelData(0);
    const a = buf.getChannelData(0), b = buf.getChannelData(1), out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2;
    return out;
  }
  async function transcribe(R) {
    if (REC !== R) return;
    releaseMic(R);
    R.processing = true; adPaint();
    try {
      const blob = new Blob(R.chunks, { type: (R.mr && R.mr.mimeType) || 'audio/webm' });
      recLog(R, 'audio ' + Math.round(blob.size / 1024) + 'KB');
      if (!blob.size) throw { code: 'nosound' };
      const audio = await to16k(blob);
      let peak = 0; for (let i = 0; i < audio.length; i += 4) { const v = Math.abs(audio[i]); if (v > peak) peak = v; }
      recLog(R, 'decoded ' + (audio.length / 16000).toFixed(1) + 's peak ' + peak.toFixed(3));
      if (audio.length < 16000 * 0.4 || peak < 0.01) throw { code: 'nosound' };
      const r = await call({ type: 'run', model: R.model, audio }, [audio.buffer]);
      recLog(R, 'asr ' + r.ms + 'ms');
      idleKill();
      if (REC !== R) return;
      const text = window.asrFix(r.text); // ممكن تكون متوسّعة (تصحيح بكلماتك) من features.js
      window.recCancel();
      if (!text) { micFail('nomatch', R); return; }
      AD.voiceText = text;
      const ds = parseMulti(text);
      if (ds.length) { AD.review = ds; adPaint(); toast('راجع البيانات وبعدين دوس «حفظ»'); }
      else { adPaint(); toast('مفهمتش المبلغ، عدّل النص ودوس «تحليل ومراجعة»'); }
    } catch (e) {
      if (REC !== R) return;
      window.recCancel();
      if (e && e.code) { micFail(e.code, R); return; }
      recLog(R, 'error ' + ((e && e.message) || e));
      VS.verified = null; verify();
      micFail('asr', R, (e && e.message) || String(e));
    }
  }

  // رسائل الأخطاء: بنضيف أخطاء المحرك المحلي على الموجودة
  window.micFail = function (code, R, detail) {
    if (code === 'asr') {
      if (!AD) return;
      AD.vfail = { msg: 'محرك التحويل على الموبايل ما اشتغلش' + (detail ? ': ' + detail : '') + '. لو المشكلة مستمرة امسح النموذج من «المزيد» ونزّله تاني.', log: recDiag(R) + '\nresult: asr' };
      adPaint(); return;
    }
    if (R && R.engine === 'local' && code === 'nomatch') { if (!AD) return; AD.vfail = { msg: 'التسجيل خلص بس ما قدرناش نطلع منه كلام. اتكلم بوضوح وقرّب الموبايل.', log: recDiag(R) }; adPaint(); return; }
    return L.micFail(code, R);
  };

  /* ---------- تصحيح أخطاء Whisper الشائعة قبل التحليل ---------- */
  (function extendNumbers() {
    const put = (v, ...w) => w.forEach(x => { const k = normAr(x); if (NUMW[k] === undefined) NUMW[k] = v; });
    put(3, 'ثلاث', 'تلات'); put(8, 'ثمان', 'ثماني', 'تمن'); put(10, 'عشر');
    put(20, 'عشرون'); put(30, 'ثلاثون', 'تلاتون'); put(40, 'اربعون'); put(50, 'خمسون'); put(60, 'ستون'); put(70, 'سبعون'); put(80, 'ثمانون'); put(90, 'تسعون');
    put(100, 'ماءة', 'مأة', 'ماية', 'مائة', 'ماه'); put(200, 'مأتين', 'ماتين', 'مئتي', 'مائتي', 'مئتان', 'مائتان', 'مأتي', 'ماتي');
    put(2000, 'ألفان'); put(1000, 'ألف');
    const ST = { 3: ['ثلاث', 'تلات', 'تلت', 'ثلث'], 4: ['اربع', 'ربع'], 5: ['خمس'], 6: ['ست'], 7: ['سبع'], 8: ['ثمان', 'تمان', 'تمن', 'ثمن'], 9: ['تسع'] };
    const HF = ['مائه', 'مئه', 'ماءه', 'ماه', 'ميه', 'مايه', 'ميت'];
    for (const n in ST) for (const s of ST[n]) for (const h of HF) put(n * 100, s + h);
    window.__HSTEMS = new Set([].concat(...Object.values(ST)).map(normAr));
    window.__HFORMS = new Set(HF.map(normAr));
    // كلمات بيكتبها Whisper بشكل مختلف شوية
    const food = KWM.find(x => x[0] === 'اكل'); if (food) food[1].push('غداه', 'عشاه', 'فطاره', 'الغدا', 'غدي', 'عشي');
    ['جنيهات', 'جنيهم', 'جنيهن', 'جني', 'جنين', 'جوني', 'جنيا', 'جنيهه', 'جنيهاً'].forEach(w => CURW.add(normAr(w)));
  })();
  const HALLU = [/ترجمة\s+نانسي\s+قنقر/g, /اشتركوا?\s+(في\s+)?القناة/g, /شكرا\s+(لكم\s+)?(على|لل)\s*المشاهدة/g, /^\s*\[?موسيقى\]?\s*$/g, /\[[^\]]*\]/g];
  function asrFix(t) {
    t = String(t || '');
    HALLU.forEach(r => { t = t.replace(r, ' '); });
    t = t.replace(/[.!؟?"«»]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    let toks = t.split(' ');
    // "بمية" → "مية" ، "ب50" → "50"
    toks = toks.map(w => { if (w.length > 2 && w[0] === 'ب') { const r = w.slice(1); if (/^[0-9٠-٩]/.test(r) || NUMW[normAr(r)] !== undefined) return r; } return w; });
    // كتابات تقريبية للمئات والعملة: "مئاتين/مياتين" → "مئتين" ، "جنئهم/جوني" → "جنيه"
    toks = toks.map(w => {
      const n = normAr(w), pre = n[0] === 'و' && n.length > 3 ? 'و' : '', b = pre ? n.slice(1) : n;
      if (NUMW[n] !== undefined || CURW.has(n)) return w;
      if (/^م[يئاء]{1,3}تين$/.test(b)) return pre + 'مئتين';
      if (/^م[يئاء]{1,3}ه$/.test(b) && b.length <= 5) return pre + 'مائة';
      if (!pre && (/^ج[نئ][يئ]?[ها]?(م|ن|ات|ا|ه)?$/.test(n) || n === 'جوني')) return 'جنيه';
      return w;
    });
    // "ثلاث مائة" → "ثلاثمائة"
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i], n = normAr(w), pre = n[0] === 'و' && window.__HSTEMS.has(n.slice(1)) ? 'و' : '', base = pre ? w.slice(1) : w;
      if (i + 1 < toks.length && window.__HSTEMS.has(normAr(base)) && window.__HFORMS.has(normAr(toks[i + 1]))) { out.push(pre + base + toks[i + 1]); i++; continue; }
      out.push(w);
    }
    // "فطارو 15" → "فطار و 15" (Whisper أحياناً بيلزق واو العطف في آخر الكلمة)
    const split = [];
    out.forEach((w, i) => {
      if (w.length > 3 && w.endsWith('و') && !catFromWords([w]) && catFromWords([w.slice(0, -1)])) { split.push(w.slice(0, -1)); if (!/^و/.test(out[i + 1] || '')) split.push('و'); } else split.push(w);
    });
    // "المواصلات" → "مواصلات" لو ده اللي بيطابق تصنيف
    const fixed = split.map(w => {
      const n = normAr(w);
      for (const p of ['وال', 'بال', 'ال', 'لل']) {
        if (n.startsWith(p) && n.length - p.length >= 3) { const r = w.slice(p.length); if (!catFromWords([w]) && catFromWords([r])) return (p[0] === 'و' ? 'و' : '') + r; }
      }
      return w;
    });
    // أول كلمة "دفعة/دفاع" غالباً هي "دفعت"
    if (fixed.length && /^(دفعة|دفعه|دفاع)$/.test(fixed[0])) fixed[0] = 'دفعت';
    return dedupe(fixed).join(' ').trim();
  }
  // Whisper أحياناً بيكرر آخر كلام قاله: بنشيل التكرار (من غير ما نلمس الأرقام)
  function dedupe(w) {
    const key = a => a.map(normAr).join(' ');
    for (let n = 6; n >= 2; n--) {               // تكرار ورا بعض: "أ ب أ ب" → "أ ب"
      for (let i = 0; i + 2 * n <= w.length; i++) {
        if (key(w.slice(i, i + n)) === key(w.slice(i + n, i + 2 * n))) { w.splice(i + n, n); i--; }
      }
    }
    for (let n = Math.min(6, Math.floor(w.length / 2)); n >= 2; n--) { // الجملة رجعت تعيد أولها في الآخر
      const tail = w.slice(-n);
      if (tail.some(x => /[0-9٠-٩]/.test(x) || NUMW[normAr(x)] !== undefined)) continue;
      const bare = x => normAr(x).replace(/^(وال|ال)/, '');
      const head = w.slice(0, n);
      // نفس الكلمات (من غير "ال")، وآخر كلمة ممكن تكون مقطوعة: "فاتورة الكهرب"
      if (tail.every((x, i) => { const a = bare(x), b = bare(head[i]); return a === b || (i === n - 1 && a.length >= 3 && b.startsWith(a)); })) { w = w.slice(0, -n); break; }
    }
    return w;
  }
  window.asrFix = asrFix;

  /* ---------- شاشة الصوت ---------- */
  const WAVE = Array.from({ length: 24 }, (_, i) => `<i style="animation-delay:-${(i * 7 % 11) / 10}s"></i>`).join('');
  window.adVoice = function () {
    const R = REC;
    if (R && R.engine !== 'local') return L.adVoice();
    if (R) {
      const txt = esc(R.prev || '');
      return `<div class="vbox"><button type="button" class="mic rec" id="rstop" data-act="adRecStop" aria-label="إيقاف التسجيل" ${R.stopping || R.processing ? 'disabled' : ''}><b></b></button>
      <div class="recbox" style="margin-top:18px"><div class="row between"><span class="row">${R.processing ? '<span aria-hidden="true">⏳</span>' : '<span class="rdot"></span>'}<b id="vlab" aria-live="polite">${vLabel()}</b></span><span class="rtime" id="rtime" dir="ltr">${recClock()}</span></div>
      <div class="row" style="margin-top:10px"><button type="button" class="btn sec" data-act="adRecCancel">إلغاء</button><div class="wave" id="rwave" aria-hidden="true">${WAVE}</div></div>
      <div class="mut" id="rhint" style="text-align:center;margin-top:8px">${vHint()}</div></div></div>
      <label for="vTxt">راجع النص (تقدر تعدّله قبل التحليل)</label><textarea id="vTxt" rows="3" placeholder="مثال: دفعت 20 جنيه فطار و15 جنيه مواصلات و50 جنيه غداء">${txt}</textarea>
      <div class="mut" style="margin-top:8px">🔒 التحويل بيتم على الموبايل نفسه من غير إنترنت.</div>`;
    }
    if (!window.voiceReady()) {
      const legacy = !!SRC && navigator.onLine && !VS.busy;
      return `<div class="vbox" style="align-items:stretch;padding-top:0">${setupHtml('voice')}
        ${legacy ? '<button type="button" class="btn sec" style="width:100%" data-act="vLegacy">🎤 أو سجّل دلوقتي بخدمة المتصفح (محتاجة نت)</button>' : ''}
        ${AD.vfail ? `<div class="vfail" role="alert"><b>⚠️ ${esc(AD.vfail.msg)}</b><details style="margin-top:10px"><summary class="mut">تفاصيل الفحص</summary><pre>${esc(AD.vfail.log || '')}</pre></details></div>` : ''}</div>
        <label for="vTxt">أو اكتب/اتكلم من الكيبورد</label><textarea id="vTxt" rows="3" placeholder="مثال: دفعت 20 جنيه فطار و15 جنيه مواصلات و50 جنيه غداء">${esc(AD.voiceText || '')}</textarea>
        <button type="button" class="btn" style="width:100%;margin-top:10px" data-act="adVoiceGo">تحليل ومراجعة</button>`;
    }
    const M = MODELS[vget().model] || MODELS.base;
    return L.adVoice().replace('<div class="vlab" id="vlab" aria-live="polite">اضغط للتسجيل</div>',
      `<div class="vlab" id="vlab" aria-live="polite">اضغط للتسجيل</div><div class="mut" style="font-size:12.5px;text-align:center">🔒 بيشتغل من غير نت على الموبايل (نموذج ${M.name})</div>`);
  };
  // تبويب الصوت كقائمة منسدلة: «التسجيل الصوتي» وتحته «اتكلم من مايك الكيبورد»
  const voiceInner = window.adVoice;
  const KB_TIP = `<div class="mut" style="margin-bottom:8px">دوس على الزرار، وبعدين دوس 🎤 اللي في كيبورد الموبايل واتكلم. الكلام هيتكتب في خانة النص تحت، وبعدين دوس «تحليل ومراجعة».</div>
    <button type="button" class="btn" style="width:100%" data-act="adKbMic">⌨️ افتح الكيبورد واتكلم</button>
    <div class="mut" style="margin-top:8px;font-size:12.5px">مايك الكيبورد بيستخدم خدمة الكيبورد نفسه (زي Gboard). عشان يشتغل من غير نت لازم يكون متفعّل فيه «التعرف على الكلام بدون اتصال» ومنزّل اللغة العربية.</div>`;
  window.adVoice = function () {
    const h = voiceInner(), i = h.indexOf('<label for="vTxt">');
    if (i < 0) return h;
    const mode = REC ? 'rec' : (AD.vmode !== undefined ? AD.vmode : (UI.vmode || 'rec'));
    const drop = (id, title, sub, body) => { const open = mode === id; return `<div class="acc${open ? ' open' : ''}"><button type="button" class="acc-h" data-act="adVMode" data-id="${id}" aria-expanded="${open}"><span class="acc-n">${title} <small class="mut" style="font-weight:normal">${sub}</small></span><span class="acc-a" aria-hidden="true">▾</span></button>${open ? `<div class="acc-b">${body}</div>` : ''}</div>`; };
    return `<div class="vmodes" style="margin-bottom:6px">${drop('rec', '🎙️ التسجيل الصوتي', window.voiceReady() ? '(من غير نت)' : '', h.slice(0, i))}${drop('kb', '⌨️ اتكلم من مايك الكيبورد', '', KB_TIP)}</div>${h.slice(i)}`;
  };
  Object.assign(A, {
    adVMode(d) { if (REC) return; AD.vmode = AD.vmode === d.id || (AD.vmode === undefined && (UI.vmode || 'rec') === d.id) ? null : d.id; if (AD.vmode) { UI.vmode = AD.vmode; saveUI(); } adPaint(); },
    adKbMic() { const b = $('#vTxt'); if (!b) return; b.focus(); b.scrollIntoView({ block: 'center' }); try { b.setSelectionRange(b.value.length, b.value.length); } catch (e) {} }
  });

  // بنعرض النص اللي اتسمع فوق شاشة المراجعة
  window.adReview = function () {
    const h = L.adReview();
    if (!AD || !AD.voiceText || AD.tab !== 'voice') return h;
    return h.replace('<b>راجع قبل الحفظ</b>', `<b>راجع قبل الحفظ</b><div class="mut" style="margin:6px 0 2px;font-size:13px">🎙️ اللي اتسمع: «${esc(AD.voiceText)}»</div>`);
  };

  Object.assign(A, {
    vDl(d) {
      const pick = (d && d.id) || (document.querySelector('input[name="vModel"]:checked') || {}).value || VS.model || recommended();
      download(pick);
    },
    vDel(d) { askC('مسح النموذج الصوتي من الموبايل؟ هتحتاج نت عشان تنزّله تاني. بياناتك مش هتتأثر.', () => deleteModel(d.id), 'مسح'); },
    vLegacy() { if (REC || !AD) return; AD.vfail = null; L.recStart(); }
  });

  window.addEventListener('online', () => { if ((typeof AD !== 'undefined' && AD && AD.tab === 'voice' && !REC) || (typeof tab !== 'undefined' && tab === 'more')) repaint(); });
  window.addEventListener('offline', () => { if ((typeof AD !== 'undefined' && AD && AD.tab === 'voice' && !REC) || (typeof tab !== 'undefined' && tab === 'more')) repaint(); });

  verify().then(() => { if ((typeof tab !== 'undefined' && tab === 'more') || (typeof AD !== 'undefined' && AD)) repaint(); });

  // اختصار "إضافة مصروف" من أيقونة التطبيق (ضغطة طويلة)
  try {
    if (new URLSearchParams(location.search).get('action') === 'add') {
      const go = () => { if (typeof LOCKED !== 'undefined' && LOCKED) return; if (typeof pinOpen !== 'undefined' && pinOpen) return; if (typeof AD !== 'undefined' && !AD) openAdd(); };
      const w = document.getElementById('welcome');
      if (w && !w.hidden) { const b = document.getElementById('wlgo'); if (b) b.addEventListener('click', () => setTimeout(go, 50)); } else setTimeout(go, 600);
    }
  } catch (e) {}
})();
