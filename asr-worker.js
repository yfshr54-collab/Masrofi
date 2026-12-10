/* مدير ميزانيتي — محرك التعرف على الكلام العربي على الجهاز (Whisper عبر transformers.js + ONNX Runtime WASM)
 * بيشتغل في Web Worker عشان الواجهة ما تقفش أثناء التحويل.
 * أول مرة: بينزّل ملفات النموذج من Hugging Face وبيخزنها في Cache Storage ("transformers-cache").
 * بعد كده: بيقراها من الكاش من غير أي اتصال بالإنترنت.
 */
import { pipeline, env } from './vendor/transformers/transformers.min.js';

env.allowLocalModels = false;      // الملفات بتيجي من الكاش أو من Hugging Face بس
env.allowRemoteModels = true;      // مسموح بالتنزيل أول مرة (وقت الإعداد)
env.useBrowserCache = true;        // ودايماً بندوّر في الكاش الأول، فبيشتغل أوفلاين
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/transformers/', import.meta.url).href; // ملفات WASM محلية
env.backends.onnx.wasm.numThreads = 1; // GitHub Pages مش بيدعم cross-origin isolation، فخيط واحد
env.backends.onnx.wasm.proxy = false;

const MODELS = {
  base: 'onnx-community/whisper-base',
  small: 'onnx-community/whisper-small'
};
const DTYPE = { encoder_model: 'q8', decoder_model_merged: 'q8' }; // نسخة int8 المضغوطة: أصغر وأسرع

let asr = null, current = null, loading = null;

async function load(model) {
  if (asr && current === model) return asr;
  if (loading && loading.model === model) return loading.p;
  if (asr) { try { await asr.dispose(); } catch (e) {} asr = null; current = null; }
  const p = pipeline('automatic-speech-recognition', MODELS[model], {
    dtype: DTYPE,
    device: 'wasm',
    progress_callback: d => {
      if (d && (d.status === 'progress' || d.status === 'done' || d.status === 'initiate')) {
        postMessage({ type: 'progress', status: d.status, file: d.file, loaded: d.loaded || 0, total: d.total || 0 });
      }
    }
  });
  loading = { model, p };
  try {
    asr = await p; current = model; return asr;
  } finally { loading = null; }
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.type === 'load') {
      const t = performance.now();
      await load(m.model);
      postMessage({ type: 'ready', id: m.id, model: m.model, ms: Math.round(performance.now() - t) });
    } else if (m.type === 'run') {
      const a = await load(m.model);
      const t = performance.now();
      const r = await a(m.audio, {
        language: 'arabic',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        max_new_tokens: 160
      });
      postMessage({ type: 'result', id: m.id, text: String((r && r.text) || '').trim(), ms: Math.round(performance.now() - t) });
    } else if (m.type === 'unload') {
      if (asr) { try { await asr.dispose(); } catch (x) {} }
      asr = null; current = null;
      postMessage({ type: 'unloaded', id: m.id });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, message: String((err && err.message) || err) });
  }
};
