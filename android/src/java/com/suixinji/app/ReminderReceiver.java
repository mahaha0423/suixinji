package com.suixinji.app;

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

import org.json.JSONObject;

/** 每日记账提醒 + 预算进度通知;配置由网页经 Bridge 推送 */
public class ReminderReceiver extends BroadcastReceiver {
    private static final String CH_ID = "sxj_remind";
    private static final int REQ = 9101;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (intent != null && Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
                schedule(ctx);
                return;
            }
            SharedPreferences sp = ctx.getSharedPreferences("sxj_remind", Context.MODE_PRIVATE);
            boolean daily = false;
            try {
                JSONObject o = new JSONObject(sp.getString("cfg", ""));
                daily = o.optBoolean("daily", false);
            } catch (Exception ignored) { }
            if (!daily) return;
            String info = sp.getString("info", "");
            String body = (info == null || info.isEmpty())
                ? "今天记账了吗?点开记一笔"
                : info + "\n点开记一笔";
            post(ctx, "随心记 · 记账提醒", body);
        } catch (Throwable ignored) { }
    }

    private void post(Context ctx, String title, String body) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CH_ID, "记账提醒",
                    NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("每日记账提醒与预算进度");
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(ctx, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(ctx, REQ, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
                ? new Notification.Builder(ctx, CH_ID)
                : new Notification.Builder(ctx);
            b.setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(Notification.PRIORITY_DEFAULT);
            nm.notify(REQ, b.build());
        } catch (Throwable ignored) { }
    }

    /** 由网页配置驱动:开启/关闭每日提醒(每天固定时间,间隔一天重复) */
    public static void schedule(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, REQ,
                new Intent(ctx, ReminderReceiver.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.cancel(pi);
            SharedPreferences sp = ctx.getSharedPreferences("sxj_remind", Context.MODE_PRIVATE);
            boolean daily = false;
            int hh = 21, mm = 0;
            try {
                JSONObject o = new JSONObject(sp.getString("cfg", ""));
                daily = o.optBoolean("daily", false);
                String[] p = o.optString("time", "21:00").split(":");
                hh = Integer.parseInt(p[0]);
                mm = Integer.parseInt(p[1]);
            } catch (Exception ignored) { }
            if (!daily) return;
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.set(java.util.Calendar.HOUR_OF_DAY, hh);
            c.set(java.util.Calendar.MINUTE, mm);
            c.set(java.util.Calendar.SECOND, 0);
            c.set(java.util.Calendar.MILLISECOND, 0);
            if (c.getTimeInMillis() <= System.currentTimeMillis()) {
                c.add(java.util.Calendar.DAY_OF_YEAR, 1);
            }
            am.setInexactRepeating(AlarmManager.RTC_WAKEUP, c.getTimeInMillis(),
                AlarmManager.INTERVAL_DAY, pi);
        } catch (Throwable ignored) { }
    }
}
