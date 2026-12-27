package com.suixinji.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONObject;

/** 识别到资金变动 → 通知栏状态卡:支出/收入 + 金额 + 处理状态(待处理/已处理/已忽略),10 秒未操作自动记账 */
public class DetectNotify {
    private static final String CH_ID = "sxj_detect";
    public static final String ACT_SAVE = "com.suixinji.app.DETECT_SAVE";
    private static final long AUTO_MS = 10000L;

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CH_ID, "自动识别提醒",
            NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("识别到支出/收入时弹出:方向 + 金额 + 处理状态;10 秒未操作自动记账");
        nm.createNotificationChannel(ch);
    }

    /** 弹出识别通知 + 排 10 秒自动记账 */
    public static void show(Context ctx, String json) {
        try {
            ensureChannel(ctx);
            JSONObject o = new JSONObject(json);
            long ts = o.optLong("ts", System.currentTimeMillis());
            int nid = autoReqCode(ts);
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(nid, build(ctx, o, nid, ts, null));
            scheduleAuto(ctx, ts, json);
            SxjLog.d(ctx, "notify", "识别通知已发 nid=" + nid);
        } catch (Throwable t) {
            SxjLog.e(ctx, "notify", "识别通知发送失败", t);
        }
    }

    /** 构造通知(前台服务复用):只显示 方向 + 金额 + 状态,不做操作入口;done 为空表示待处理 */
    public static Notification build(Context ctx, JSONObject o, int nid, long ts, String done) {
        boolean in = "in".equals(o.optString("dir"));
        String amount = o.optString("amount", "0");
        String title = (in ? "收入 ¥" : "支出 ¥") + amount;
        String text = (done == null || done.isEmpty()) ? "待处理" : done;
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        boolean terminal = done != null && !done.isEmpty();
        Intent open = new Intent(ctx, MainActivity.class);
        // A1-1:终态卡点击直达该笔编辑态;待处理卡/合并卡保持原预填入口
        if (terminal && !"疑似同单已合并".equals(done)) open.putExtra("edit_det_ts", ts);
        else open.putExtra("quick_fill", o.toString());
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent piOpen = PendingIntent.getActivity(ctx, nid + 2, open, flags);

        Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
            ? new Notification.Builder(ctx, CH_ID) : new Notification.Builder(ctx);
        int tint = 0xFF153C46;
        try {
            boolean dk = ctx.getSharedPreferences("sxj_theme", Context.MODE_PRIVATE).getBoolean("dark", false);
            if (dk) {
                tint = 0xFF8EA2FF;
            } else {
                String hex = ctx.getSharedPreferences("sxj_ui", Context.MODE_PRIVATE).getString("theme", "");
                if (hex != null && hex.matches("#[0-9a-fA-F]{3,8}")) tint = android.graphics.Color.parseColor(hex);
            }
        } catch (Throwable ignored) { }
        b.setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(piOpen)
            .setAutoCancel(true)
            .setPriority(Notification.PRIORITY_HIGH);
        b.setColor(tint);
        // A1:终态卡动作——已处理=查看/修改+撤销记入(事件级,web A3 链路);疑似同单已合并=分开记账(幂等)
        if ("已处理".equals(done)) {
            Intent edit = new Intent(ctx, MainActivity.class);
            edit.putExtra("edit_det_ts", ts);
            edit.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            b.addAction(0, "查看/修改", PendingIntent.getActivity(ctx, nid + 3, edit, flags));
            Intent undo = new Intent(ctx, MainActivity.class);
            undo.putExtra("undo_det_ts", ts);
            undo.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            b.addAction(0, "撤销记入", PendingIntent.getActivity(ctx, nid + 4, undo, flags));
        } else if ("疑似同单已合并".equals(done)) {
            Intent sep = new Intent(ctx, PayActionReceiver.class);
            sep.setAction(PayActionReceiver.ACT_SEP);
            sep.putExtra("merge_id", PayStore.mergeIdOf(ts, o.optString("pkg", "")));
            b.addAction(0, "分开记账", PendingIntent.getBroadcast(ctx, nid + 5, sep, flags));
        }
        return b.build();
    }

    /** 处理完成:同一通知改为终态(已处理/已忽略/未记入),与真实决策结果一致(H5) */
    public static void showDone(Context ctx, String json, int nid, String status) {
        try {
            ensureChannel(ctx);
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (json == null || json.isEmpty()) { nm.cancel(nid); return; }
            JSONObject o = new JSONObject(json);
            long ts = o.optLong("ts", System.currentTimeMillis());
            nm.notify(nid, build(ctx, o, nid, ts, status));
            SxjLog.d(ctx, "notify", "通知终态=" + status + " nid=" + nid);
        } catch (Throwable t) {
            SxjLog.e(ctx, "notify", "通知终态更新失败", t);
        }
    }

    /** 非交易类提示(如补录队列淘汰丢账):淘汰发生在应用未打开时,必须走系统通知让用户可见 */
    public static void alert(Context ctx, String text) {
        try {
            ensureChannel(ctx);
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int nid = (int) (System.currentTimeMillis() & 0x7FFFFFFF);
            Intent open = new Intent(ctx, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(ctx, nid + 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
                ? new Notification.Builder(ctx, CH_ID) : new Notification.Builder(ctx);
            b.setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("随心记")
                .setContentText(text)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(Notification.PRIORITY_HIGH);
            nm.notify(nid, b.build());
            SxjLog.d(ctx, "notify", "提示通知=" + text);
        } catch (Throwable t) {
            SxjLog.e(ctx, "notify", "提示通知发送失败", t);
        }
    }

    /** L7/⑤:通知/闹钟 id 取 ts 低 31 位(随时间单调自增,可由 ts 重算供 cancel 与状态更新复用)——ts%100000 会让恰隔 100s 的两笔互覆 */
    static int autoReqCode(long ts) {
        return (int) (ts & 0x7FFFFFFF);
    }

    static void scheduleAuto(Context ctx, long ts, String json) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            int nid = autoReqCode(ts);
            Intent i = new Intent(ctx, PayActionReceiver.class);
            i.setAction(ACT_SAVE); i.putExtra("ts", ts); i.putExtra("nid", nid); i.putExtra("auto", true); i.putExtra("json", json);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, autoReqCode(ts), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            long at = System.currentTimeMillis() + AUTO_MS;
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } catch (Throwable t1) {
                try {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } catch (Throwable t2) {
                    am.set(AlarmManager.RTC_WAKEUP, at, pi);
                }
            }
        } catch (Throwable ignored) { }
    }

    static void cancelAuto(Context ctx, long ts, int nid) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(ctx, PayActionReceiver.class);
            i.setAction(ACT_SAVE); i.putExtra("ts", ts); i.putExtra("nid", nid); i.putExtra("auto", true);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, autoReqCode(ts), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.cancel(pi);
        } catch (Throwable ignored) { }
    }
}
