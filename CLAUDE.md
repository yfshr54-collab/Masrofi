# مصروفي (مدير ميزانيتي)

تطبيق مصاريف شخصي بالعربي المصري (RTL). JavaScript عادي من غير build ولا مكتبات، منشور على GitHub Pages من `main`:
https://yfshr54-collab.github.io/Masrofi/ . البيانات كلها على جهاز المستخدم، ومفيش سيرفر.
كلّم صاحب المشروع والمستخدم بالمصري البسيط.

## الأوامر
- `bash tests/run-all.sh` كل الاختبارات (Playwright + Chromium). اختبار واحد: `bash tests/run-all.sh t19`
- `FAKE=2026-12-31T12:00:00 node tests/t19.js` نفس الاختبار في يوم تاني (السيرفر لازم يكون شغال على 8080)
- `bash tests/run-voice.sh` اختبارات الصوت، بتنزّل النموذج
- `bash android/build.sh` بناء الـ APK (الشرح فوق الملف)

## الهيكل
السكريبتات عادية (مش modules) وبتشارك نفس المتغيرات العامة، فـ **الترتيب في `index.html` مهم**: الملف اللي بعد بيقدر يستبدل دوال اللي قبله (`window.x = …` أو `A.x = …`).
- `core.js` الـ hooks: `onHook('beforeRender'|'afterRender'|'afterSave')`، `homeSlot`، `attnAdd`. استخدمهم بدل ما تلف `render`/`save`.
- `period.js` بداية الشهر وترحيل الميزانية. `native.js` جسر أندرويد (`MZN` = null في المتصفح).
- `app.js` الأساس: البيانات `S`، الشاشات `view*`، والأوامر `A` (أي زرار فيه `data-act="x"` بينده `A.x(dataset)`).
- `accounts.js`/`accmeta.js` الأرصدة والحسابات، `movements.js` تعديل الدخل والتحويل والمرتجع والتقسيم، `budget.js`، `income.js`، `gameya.js`، `notes.js`، `notify.js`، `reorder.js` السحب والترتيب، `voice-offline.js` + `asr-worker.js` الصوت.

## البيانات
- `S` في localStorage (`masrofi_v1`)، وممكن تكون مشفّرة (`CK`، `LOCKED`). بعد أي تعديل: `save(); render();`
- حقل جديد في `S` لازم يستحمل نسخ قديمة من غيره (`Array.isArray(S.x)`)، ويتضاف لقايمة الدمج `mergeAll`.
- الأرصدة محسوبة من الحركات (`accounts.js`)، مش مخزّنة.
- `e.amount` = صافي المصروف بعد المرتجع. الأصلي `grossOf(e)`.

## قواعد
- شهر المصروف = `mOf(date)`، **مش** `date.slice(0,7)`. وأول وآخر يوم `mFirst/mLast`، ويوم الاستحقاق `mDay(m, d)`. الشهر ممكن يبدأ من قبض فعلي (`x.sm`)، فطوله مش ثابت. ميعاد دفع الجمعيات والكروت وتقويم الفلوس بس على الشهر العادي (`calMonth()`)، وقسط الجمعية بيتحسب على شهره `p.m`.
- أي مبلغ بيكتبه المستخدم يتقري بـ `calcVal` (بيفهم الفاصلة والأرقام العربي)، وأي نص منه يتعرض بـ `esc()`.
- المبالغ بتتخفي بـ `HIDEAMT`، فاعرضها بـ `money`/`fmt`. الإشعارات من غير مبالغ خالص.

## إصدار جديد
1. `VERSION` و`NOTES` في `service-worker.js`، ولو فيه ملف جديد ضيفه في `CORE_FILES` هناك وفي `index.html`.
2. سطر فوق في `changelog.js` بنفس الرقم، وقسم «الجديد في» في `README.md`.
3. `bash tests/run-all.sh` (‏t14 وt20 بيمسكوا نسيان الخطوتين دول).
4. لما يوصل `main`: الموقع بيتحدّث، والمستخدم بيوافق على التحديث من «المزيد ← التحديث»، وGitHub Actions بيبني الـ APK.

ما ترفعش على `main` من غير موافقة صاحب المشروع: ده نشر فوري. ومفتاح توقيع أندرويد ما يدخلش المشروع.
