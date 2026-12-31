#!/usr/bin/env bash
# كل اختبارات «مدير ميزانيتي» (من غير اللي محتاجة تنزيل نموذج الصوت: دي في run-voice.sh)
# الاستخدام: bash tests/run-all.sh        أو اختبار بعينه: bash tests/run-all.sh t19 t15
# JOBS=عدد الاختبارات اللي تشتغل مع بعض (الافتراضي 4)
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"; OUT="${OUT:-/tmp/masrofi-test}"
TESTS=("$@"); [ ${#TESTS[@]} -eq 0 ] && TESTS=(t1 t3 t8 t9 t10 t11 t12 t13 t14 t15 t16 t17 t18 t19 t20 t21 t22 t23)
mkdir -p "$OUT/www" "$OUT/log"; ln -sfn "$ROOT" "$OUT/www/Masrofi"; rm -f "$OUT"/log/*.log "$OUT"/log/*.fail
for f in "$ROOT"/*.js; do node --check "$f" || exit 1; done
SRV=""
if ! curl -sf -o /dev/null http://127.0.0.1:8080/Masrofi/; then
  python3 -m http.server 8080 --bind 127.0.0.1 --directory "$OUT/www" >/dev/null 2>&1 & SRV=$!
  trap '[ -n "$SRV" ] && kill $SRV 2>/dev/null' EXIT; sleep 1
fi
cd "$HERE"
run(){ mkdir -p "$OUT/$1"; timeout 150 node "$1.js" "$OUT/$1" >"$OUT/log/$1.log" 2>&1 && echo "✅ $1" || { touch "$OUT/log/$1.fail"; echo "❌ $1"; grep -E '^BAD|Error|CRASH' "$OUT/log/$1.log" | head -10; }; }
export -f run; export OUT
printf '%s\n' "${TESTS[@]}" | xargs -P "${JOBS:-4}" -I{} bash -c 'run {}'
if ls "$OUT"/log/*.fail >/dev/null 2>&1; then echo "فيه اختبارات فشلت. التفاصيل في $OUT/log"; exit 1; fi
echo "كل الاختبارات نجحت (${#TESTS[@]})"
