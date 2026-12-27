package com.suixinji.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 运行日志:环形缓冲持久化在本机(最近 300 条)。
 * 识别链路 / 悬浮窗 / 通知栏 / 出错点都往这里记,
 * 出问题时在 设置→运行日志 一键复制或分享给开发排查。只存本机,不上传。
 */
public final class SxjLog {
    private static final String SP = "sxj_log";
    private static final String KEY = "lines";
    private static final int MAX = 300;
    private static final SimpleDateFormat F = new SimpleDateFormat("MM-dd HH:mm:ss", Locale.getDefault());

    private SxjLog() {}

    public static synchronized void d(Context ctx, String tag, String msg) {
        add(ctx, tag, msg, null);
    }

    public static synchronized void e(Context ctx, String tag, String msg, Throwable t) {
        add(ctx, tag, msg, t);
    }

    private static void add(Context ctx, String tag, String msg, Throwable t) {
        try {
            String line = F.format(new Date()) + " [" + tag + "] " + msg
                + (t == null ? "" : " ← " + t);
            Log.i("Suixinji", line);
            SharedPreferences sp = ctx.getApplicationContext()
                .getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            arr.put(line);
            while (arr.length() > MAX) arr.remove(0);
            sp.edit().putString(KEY, arr.toString()).apply();
        } catch (Throwable ignored) { }
    }

    /** 全部日志文本(新→旧翻转为旧→新输出),供复制/分享 */
    public static synchronized String text(Context ctx) {
        try {
            JSONArray arr = new JSONArray(ctx.getApplicationContext()
                .getSharedPreferences(SP, Context.MODE_PRIVATE).getString(KEY, "[]"));
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < arr.length(); i++) b.append(arr.getString(i)).append('\n');
            return b.toString();
        } catch (Throwable ignored) { return ""; }
    }

    public static synchronized void clear(Context ctx) {
        try {
            ctx.getApplicationContext().getSharedPreferences(SP, Context.MODE_PRIVATE)
                .edit().remove(KEY).apply();
        } catch (Throwable ignored) { }
    }
}
