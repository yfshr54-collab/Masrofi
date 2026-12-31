package app.masrofi.budget;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/** بيعرض ملفات التطبيق اللي جوه الـ APK، وبيوصّل native.js باللي أندرويد بس يقدر عليه. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net"; // نطاق محجوز من جوجل للملفات اللي جوه التطبيقات
    static final String HOME = "https://" + HOST + "/index.html";
    private static final int FILE = 1, SAVE = 2, MIC = 3, NOTIF = 4, ALLOW = 5;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private File photo;
    private byte[] saveData;
    private String saveCb, notifCb, updCb;
    private File apk;
    private volatile boolean updBusy;
    private PermissionRequest micReq;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F766E);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // صور الفواتير والنسخ اللي بيختارها المستخدم
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "MasrofiNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        String shared = shared(getIntent());
        web.loadUrl(shared == null ? HOME : HOME + "#share=" + Uri.encode(shared));
    }

    private static String shared(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return null;
        CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        return t == null || t.length() == 0 ? null : t.toString();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String t = shared(i);
        if (t != null) web.evaluateJavascript("location.hash='share='+encodeURIComponent(" + JSONObject.quote(t) + ")", null);
    }

    // back.js بيسجل خطوة لكل حاجة مفتوحة، فالرجوع بيقفلها واحدة واحدة
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** يرجّع رد لـ native.js: القيمة نص أو null */
    private void reply(final String cb, final String val) {
        if (cb == null) return;
        runOnUiThread(new Runnable() { @Override public void run() {
            web.evaluateJavascript("MZN.done(" + JSONObject.quote(cb) + "," + (val == null ? "null" : JSONObject.quote(val)) + ")", null);
        } });
    }

    /* ---------- الملفات ---------- */
    private static final Map<String, String> MIME = new HashMap<String, String>();
    static {
        String[] m = { "html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json", "wasm", "application/wasm",
            "apk", "application/vnd.android.package-archive", "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "svg", "image/svg+xml", "woff2", "font/woff2", "woff", "font/woff", "ttf", "font/ttf", "csv", "text/csv", "txt", "text/plain",
            "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
        for (int i = 0; i < m.length; i += 2) MIME.put(m[i], m[i + 1]);
    }
    static String mime(String name) {
        String t = MIME.get(name.substring(name.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
        return t == null ? "application/octet-stream" : t;
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath(), type = mime(path);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-store");
            try {
                InputStream in = getAssets().open("www" + path);
                return new WebResourceResponse(type, type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null, 200, "OK", h, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
            }
        }

        // أي رابط برّه التطبيق بيفتح في المتصفح، فالجسر ما بيوصلوش غير ملفاتنا
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && "https".equals(u.getScheme())) return false;
            if (r.isForMainFrame()) openUrl(u);
            return true;
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private void openUrl(Uri u) {
        if (!"https".equals(u.getScheme()) && !"mailto".equals(u.getScheme()) && !"tel".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* مفيش متصفح */ }
    }

    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(final PermissionRequest r) {
            runOnUiThread(new Runnable() { @Override public void run() {
                boolean mic = false;
                for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) mic = true;
                if (!mic || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); return; }
                if (micReq != null) micReq.deny();
                micReq = r;
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MIC);
            } });
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (fileCb != null) fileCb.onReceiveValue(null);
            fileCb = cb;
            boolean img = p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("image/");
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(img ? "image/*" : "*/*");
            Intent all = Intent.createChooser(pick, img ? "صورة الفاتورة" : "اختار الملف");
            photo = null;
            if (img) {
                photo = Files.file(MainActivity.this, "camera.jpg");
                photo.delete();
                Uri out = Files.uri(photo);
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, out).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                cam.setClipData(android.content.ClipData.newRawUri("", out));
                all.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cam });
            }
            // زرار «صوّر» بيفتح الكاميرا على طول
            if (img && p.isCaptureEnabled()) {
                Intent cam = (Intent) all.getParcelableArrayExtra(Intent.EXTRA_INITIAL_INTENTS)[0];
                try { startActivityForResult(cam, FILE); return true; } catch (ActivityNotFoundException e) { /* مفيش كاميرا */ }
            }
            try { startActivityForResult(all, FILE); } catch (ActivityNotFoundException e) { fileCb = null; cb.onReceiveValue(null); }
            return true;
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        Uri u = res == RESULT_OK && d != null ? d.getData() : null;
        if (req == FILE && fileCb != null) {
            if (u == null && res == RESULT_OK && photo != null && photo.length() > 0) u = Files.uri(photo);
            fileCb.onReceiveValue(u == null ? null : new Uri[] { u });
            fileCb = null;
        } else if (req == SAVE && saveData != null) {
            String r = "cancel";
            if (u != null) {
                try { OutputStream o = getContentResolver().openOutputStream(u, "wt"); try { o.write(saveData); } finally { o.close(); } r = "ok"; }
                catch (Exception e) { r = "error"; }
            }
            saveData = null;
            reply(saveCb, r);
        } else if (req == ALLOW && updCb != null) {
            if (getPackageManager().canRequestPackageInstalls()) install(); else updDone("perm");
        }
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
        if (req == MIC && micReq != null) {
            if (ok) micReq.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); else micReq.deny();
            micReq = null;
        } else if (req == NOTIF) reply(notifCb, notifState());
    }

    /* ---------- التحديث من جوه التطبيق ---------- */
    private void updDone(String r) { String cb = updCb; updCb = null; updBusy = false; reply(cb, r); }

    // بينزّل APK الإصدار ده من صفحة إصدارات المشروع بس
    private void download(String v) {
        HttpURLConnection c = null;
        try {
            apk = Files.file(this, "update.apk");
            c = (HttpURLConnection) new URL("https://github.com/yfshr54-collab/Masrofi/releases/download/v" + v + "/masrofi-" + v + ".apk").openConnection();
            c.setConnectTimeout(20000); c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if (code != 200) { updDone(code == 404 ? "wait" : "net"); return; }
            long total = c.getContentLengthLong(), got = 0; int last = -1, n;
            byte[] buf = new byte[65536];
            InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(apk);
            try {
                while ((n = in.read(buf)) > 0) {
                    o.write(buf, 0, n); got += n;
                    final int p = total > 0 ? (int) (got * 100 / total) : 0;
                    if (p != last) { last = p; runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript("MZN.prog&&MZN.prog(" + p + ")", null); } }); }
                }
            } finally { o.close(); in.close(); }
            if (total > 0 && got != total) { updDone("net"); return; }
            // نفس التطبيق وإصدار أحدث. التوقيع نفسه أندرويد بيتأكد منه وقت التثبيت
            PackageInfo i = getPackageManager().getPackageArchiveInfo(apk.getPath(), 0), me = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (i == null || !getPackageName().equals(i.packageName) || i.versionCode <= me.versionCode) { apk.delete(); updDone("bad"); return; }
            runOnUiThread(new Runnable() { @Override public void run() {
                if (getPackageManager().canRequestPackageInstalls()) { install(); return; }
                try { startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())), ALLOW); }
                catch (ActivityNotFoundException e) { updDone("perm"); }
            } });
        } catch (IOException e) { updDone("net"); }
        catch (PackageManager.NameNotFoundException e) { updDone("bad"); }
        finally { if (c != null) c.disconnect(); }
    }

    private void install() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(Files.uri(apk), "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            updDone("ok");
        } catch (ActivityNotFoundException e) { updDone("bad"); }
    }

    private String notifState() {
        if (((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled()) return "granted";
        return Build.VERSION.SDK_INT >= 33 && !Reminders.prefs(this).getBoolean("asked", false) ? "default" : "denied";
    }

    /** اللي native.js بينده عليه. كل دالة هنا بتتنفذ على thread غير الواجهة. */
    private class Bridge {
        @JavascriptInterface public void queue(String json) { Reminders.setQueue(getApplicationContext(), json); }
        @JavascriptInterface public String notifState() { return MainActivity.this.notifState(); }
        @JavascriptInterface public void notifTest() { Reminders.show(MainActivity.this, "test", "🔔 تجربة من مصروفي", "الإشعارات شغالة ✅"); }

        @JavascriptInterface public void notifAsk(final String cb) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (Build.VERSION.SDK_INT < 33) { reply(cb, MainActivity.this.notifState()); return; }
                notifCb = cb;
                Reminders.prefs(MainActivity.this).edit().putBoolean("asked", true).apply();
                requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIF);
            } });
        }

        // حفظ ملف: أندرويد بيسأل المستخدم يحفظه فين
        @JavascriptInterface public void save(final String name, final String b64, final String cb) {
            final byte[] data = Base64.decode(b64, Base64.DEFAULT);
            runOnUiThread(new Runnable() { @Override public void run() {
                saveData = data; saveCb = cb;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime(name)).putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (ActivityNotFoundException e) { saveData = null; reply(cb, "error"); }
            } });
        }

        @JavascriptInterface public void share(final String name, String b64, final String cb) {
            try {
                File[] old = Files.dir(MainActivity.this).listFiles();
                if (old != null) for (File f : old) f.delete();
                final File f = Files.file(MainActivity.this, name);
                FileOutputStream o = new FileOutputStream(f);
                try { o.write(Base64.decode(b64, Base64.DEFAULT)); } finally { o.close(); }
                runOnUiThread(new Runnable() { @Override public void run() {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(mime(name)).putExtra(Intent.EXTRA_STREAM, Files.uri(f)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(android.content.ClipData.newRawUri("", Files.uri(f)));
                    startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                    reply(cb, "ok");
                } });
            } catch (IOException e) { reply(cb, "error"); }
        }

        @JavascriptInterface public void print(final String title) {
            runOnUiThread(new Runnable() { @Override public void run() {
                final PrintDocumentAdapter in = web.createPrintDocumentAdapter(title);
                ((PrintManager) getSystemService(Context.PRINT_SERVICE)).print(title, new PrintDocumentAdapter() {
                    @Override public void onStart() { in.onStart(); }
                    @Override public void onLayout(PrintAttributes a, PrintAttributes b, CancellationSignal c, LayoutResultCallback cb, Bundle x) { in.onLayout(a, b, c, cb, x); }
                    @Override public void onWrite(PageRange[] p, ParcelFileDescriptor f, CancellationSignal c, WriteResultCallback cb) { in.onWrite(p, f, c, cb); }
                    @Override public void onFinish() { in.onFinish(); web.evaluateJavascript("dispatchEvent(new Event('afterprint'))", null); }
                }, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            } });
        }

        @JavascriptInterface public void update(final String v, final String cb) {
            if (updBusy || !v.matches("\\d{1,3}(\\.\\d{1,3}){2}")) { reply(cb, "cancel"); return; }
            updBusy = true; updCb = cb;
            new Thread(new Runnable() { @Override public void run() { download(v); } }).start();
        }

        @JavascriptInterface public void open(final String url) { runOnUiThread(new Runnable() { @Override public void run() { openUrl(Uri.parse(url)); } }); }

        @JavascriptInterface public boolean bioReady() {
            if (Build.VERSION.SDK_INT < 28) return false;
            if (Build.VERSION.SDK_INT < 29) return getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
            android.hardware.biometrics.BiometricManager m = (android.hardware.biometrics.BiometricManager) getSystemService(Context.BIOMETRIC_SERVICE);
            return m != null && m.canAuthenticate() == android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
        }

        @JavascriptInterface public void bio(final String cb) {
            if (Build.VERSION.SDK_INT < 28) { reply(cb, "error"); return; }
            runOnUiThread(new Runnable() { @Override public void run() {
                new BiometricPrompt.Builder(MainActivity.this).setTitle("مصروفي").setSubtitle("أكّد إنك صاحب الموبايل")
                    .setNegativeButton("إلغاء", getMainExecutor(), new android.content.DialogInterface.OnClickListener() { @Override public void onClick(android.content.DialogInterface d, int w) { reply(cb, "cancel"); } })
                    .build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                        @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { reply(cb, "ok"); }
                        @Override public void onAuthenticationError(int code, CharSequence msg) { reply(cb, code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_TIMEOUT ? "cancel" : "error:" + msg); }
                    });
            } });
        }
    }
}
