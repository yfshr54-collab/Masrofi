package app.masrofi.budget;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * التذكيرات: notify.js بيبعت قايمة أسبوعين (من غير مبالغ)، وهنا بنظبط منبّه أندرويد على أقرب واحد،
 * ولما ييجي بنعرض اللي جه ميعاده ونظبط اللي بعده. بيشتغل والتطبيق مقفول وبعد إعادة تشغيل الموبايل.
 */
public class Reminders extends BroadcastReceiver {
    private static final String CHANNEL = "reminders";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminders", Context.MODE_PRIVATE); }

    @Override public void onReceive(Context c, Intent i) { run(c); }

    static void setQueue(Context c, String json) {
        prefs(c).edit().putString("q", json).apply();
        run(c);
    }

    static synchronized void run(Context c) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
        List<String> shown = new ArrayList<String>(Arrays.asList(p.getString("shown", "").split("\n")));
        try {
            JSONArray q = new JSONArray(p.getString("q", "[]"));
            for (int i = 0; i < q.length(); i++) {
                JSONObject x = q.getJSONObject(i);
                long at = x.getLong("at");
                String id = x.getString("id");
                if (at > now) { next = Math.min(next, at); continue; }
                if (now >= x.getLong("until") || shown.contains(id)) continue;
                show(c, id, x.getString("title"), x.optString("body"));
                shown.add(id);
            }
        } catch (JSONException e) { /* قايمة تالفة: هتتكتب من جديد أول ما التطبيق يتفتح */ }
        while (shown.size() > 200) shown.remove(0);
        StringBuilder sb = new StringBuilder();
        for (String s : shown) if (!s.isEmpty()) sb.append(sb.length() > 0 ? "\n" : "").append(s);
        p.edit().putString("shown", sb.toString()).apply();

        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Reminders.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (next == Long.MAX_VALUE) return;
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
    }

    static void show(Context c, String id, String title, String body) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "التذكيرات", NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        nm.notify(id, 1, new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat).setColor(0xFF0F766E).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
