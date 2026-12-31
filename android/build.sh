#!/usr/bin/env bash
# بيبني APK من ملفات التطبيق نفسها، من غير Gradle ولا مكتبات.
# على GitHub: بيستخدم Android SDK الموجود (ANDROID_HOME).
# من غير SDK (أوبونتو): apt install aapt zipalign apksigner dalvik-exchange ، و ANDROID_JAR=مسار android-all من Maven Central (robolectric)
# التوقيع: KEYSTORE + KEYSTORE_PASS (الاسم المستعار masrofi). من غيرهم بيتوقّع بمفتاح تجربة مؤقت.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"; OUT="${OUT:-/tmp/masrofi-apk}"
rm -rf "$OUT/w"; mkdir -p "$OUT/w"/{gen,cls,dex,assets/www,res}; W="$OUT/w"
if [ -z "${ANDROID_JAR:-}" ]; then
  BT="$(ls -d "$ANDROID_HOME"/build-tools/3[4-9]* | grep -v rc | sort -V | tail -1)"; export PATH="$BT:$PATH"
  ANDROID_JAR="$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]*/android.jar | sort -V | head -1)"
fi
VER="$(sed -n "s/.*const VERSION *= *'v\([0-9.]*\)'.*/\1/p" "$ROOT/service-worker.js")"; IFS=. read -r A B C <<<"$VER"; CODE=$((A*10000+B*100+C))
# ملفات التطبيق (الـ Service Worker مالوش لازمة جوه الـ APK)
cp "$ROOT"/*.js "$ROOT"/*.css "$ROOT"/index.html "$ROOT"/manifest.json "$W/assets/www/"; rm "$W/assets/www/service-worker.js"
cp -r "$ROOT"/vendor "$ROOT"/fonts "$ROOT"/icons "$W/assets/www/"
cp -r "$HERE/res/." "$W/res/"; mkdir -p "$W/res/drawable-nodpi"; cp "$ROOT/icons/icon-maskable-512.png" "$W/res/drawable-nodpi/icon_fg.png"
aapt2 compile --dir "$W/res" -o "$W/res.zip"
aapt2 link -o "$W/base.apk" -I "$ANDROID_JAR" --manifest "$HERE/AndroidManifest.xml" --java "$W/gen" -A "$W/assets" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$CODE" --version-name "$VER" "$W/res.zip"
javac -nowarn --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$W/cls" $(find "$HERE/src" "$W/gen" -name '*.java') 2>&1 | grep -v '^warning\|^Note\|^Picked\|^[0-9]* warning' || true
[ -f "$W/cls/app/masrofi/budget/MainActivity.class" ]
if command -v d8 >/dev/null; then d8 --release --min-api 26 --lib "$ANDROID_JAR" --output "$W/dex" $(find "$W/cls" -name '*.class')
else dalvik-exchange --dex --min-sdk-version=26 --output="$W/dex/classes.dex" "$W/cls"; fi
(cd "$W/dex" && zip -q -X "$W/base.apk" classes.dex)
zipalign -f 4 "$W/base.apk" "$W/aligned.apk"
if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE="$W/test.jks"; KEYSTORE_PASS=testtest
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYSTORE_PASS" -alias masrofi -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Masrofi Test" 2>/dev/null
fi
export KEYSTORE_PASS
apksigner sign --ks "$KEYSTORE" --ks-key-alias masrofi --ks-pass env:KEYSTORE_PASS --out "$OUT/masrofi-$VER.apk" "$W/aligned.apk"
apksigner verify --min-sdk-version 26 "$OUT/masrofi-$VER.apk"
echo "$OUT/masrofi-$VER.apk"
