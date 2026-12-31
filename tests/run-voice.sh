#!/usr/bin/env bash
# اختبارات الصوت: بتنزّل نموذج Whisper من Hugging Face (100+ ميجا) وبتجرّبه من غير نت
# الاستخدام: bash tests/run-voice.sh   (من مجلد المشروع)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"; OUT="${OUT:-/tmp/masrofi-test}"
rm -rf "$OUT" && mkdir -p "$OUT/www" && ln -s "$ROOT" "$OUT/www/Masrofi"
start(){ (cd "$OUT/www" && python3 -m http.server 8080 --bind 127.0.0.1 >/dev/null 2>&1 &) ; sleep 1; }
stop(){ pkill -f "http.server 8080" || true; sleep 0.5; }
cd "$HERE"; start
echo "== 1) شروط التثبيت + زر التثبيت";            node t1.js "$OUT"
echo "== 2) بدون نموذج + بدون نت";                 node t7.js "$OUT/p-nomodel" "$OUT/nomodel.png"
echo "== 3) تحليل نصوص Whisper";                    node t3.js "$OUT/p-nosw"
echo "== 4) أول فتح أونلاين + تنزيل النموذج";        node t2a.js "$OUT/p/u" base
stop; echo "(السيرفر اتقفل: من هنا مفيش أي اتصال)"
node t2b.js "$OUT/p/u" "$HERE/audio/t1.wav" "$OUT/t1" typed 8
for i in 2 3 4 5; do node t2b.js "$OUT/p/u" "$HERE/audio/t$i.wav" "$OUT/t$i" x 8; done
echo "== 5) إعادة تشغيل أوفلاين";                   node t2c.js "$OUT/p/u" "$OUT/final"
echo "== 6) سرعة المحرك";                           node t5.js "$OUT/p/u" base
echo "تم. اللقطات في $OUT"
