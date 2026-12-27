package com.suixinji.app;

import android.app.PendingIntent;
import android.app.WallpaperManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** 小部件共用的数据读取与绘制:4×2 消费构成 / 2×2 今日速记 / 4×1 快捷条 / 4×4 月度总览 */
public final class WidgetKit {

    static final int COMPOSE = 0, MINI = 1, BAR = 2, LARGE = 3;

    private static final String SP = "sxj_widget";
    private static final int GRAY = 0xFF9AA3B2;

    /** 分类固定配色:同一分类每月颜色一致 */
    private static final Map<String, Integer> CAT_COLORS = new HashMap<String, Integer>();
    private static final int[] PALETTE = {
        0xFFE4574F, 0xFFF2994A, 0xFF4A8FE0, 0xFF8B6FE8,
        0xFF2FA8A0, 0xFFE4699B, 0xFF4CAF6D, 0xFFD9A13B };
    static {
        CAT_COLORS.put("餐饮", PALETTE[0]);
        CAT_COLORS.put("购物", PALETTE[1]);
        CAT_COLORS.put("交通", PALETTE[2]);
        CAT_COLORS.put("娱乐", PALETTE[3]);
        CAT_COLORS.put("日用", PALETTE[4]);
        CAT_COLORS.put("医疗", PALETTE[5]);
        CAT_COLORS.put("充电", PALETTE[6]);
        CAT_COLORS.put("加油", PALETTE[7]);
    }

    private static final int[] ROWS = { R.id.wRow0, R.id.wRow1, R.id.wRow2, R.id.wRow3 };
    private static final int[] DOTS = { R.id.wDot0, R.id.wDot1, R.id.wDot2, R.id.wDot3 };
    private static final int[] NAMES = { R.id.wName0, R.id.wName1, R.id.wName2, R.id.wName3 };
    private static final int[] AMTS = { R.id.wAmt0, R.id.wAmt1, R.id.wAmt2, R.id.wAmt3 };
    private static final int[] PCTS = { R.id.wPct0, R.id.wPct1, R.id.wPct2, R.id.wPct3 };

    private WidgetKit() {}

    /** 数据或主题变化后刷新全部小部件 */
    public static void updateAll(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            for (int kind = 0; kind <= LARGE; kind++) {
                update(ctx, mgr, mgr.getAppWidgetIds(new ComponentName(ctx, clsOf(kind))), kind);
            }
        } catch (Exception ignored) { }
    }

    static void update(Context ctx, AppWidgetManager mgr, int[] ids, int kind) {
        try {
            if (ids == null || ids.length == 0) return;
            RemoteViews rv = build(ctx, kind);
            if (rv == null) return;
            for (int id : ids) mgr.updateAppWidget(id, rv);
        } catch (Exception ignored) { }
    }

    private static Class<?> clsOf(int kind) {
        switch (kind) {
            case MINI: return SxjMiniWidgetProvider.class;
            case BAR: return SxjBarWidgetProvider.class;
            case LARGE: return SxjLargeWidgetProvider.class;
            default: return SxjWidgetProvider.class;
        }
    }

    /** 网页推来的数据 */
    private static final class Data {
        String today = "¥0.00", month = "¥0.00", budget = "预算未设置";
        final List<String> names = new ArrayList<String>();
        final List<Double> vals = new ArrayList<Double>();
        double total = 0;
        boolean dark = false;
    }

    /** 图例/圆环的一行 */
    private static final class Row {
        final String name; final double val; final int color;
        Row(String name, double val, int color) {
            this.name = name; this.val = val; this.color = color;
        }
    }

    private static Data readData(Context ctx) {
        Data d = new Data();
        SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
        d.today = sp.getString("today", "¥0.00");
        d.month = sp.getString("month", "¥0.00");
        d.budget = sp.getString("budget", "预算未设置");
        d.dark = "dark".equals(sp.getString("theme", "light"));
        try {
            JSONArray arr = new JSONArray(sp.getString("cats", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                double v = o.optDouble("a", 0);
                if (v > 0) {
                    d.names.add(o.optString("n", "其他"));
                    d.vals.add(v);
                    d.total += v;
                }
            }
        } catch (Exception ignored) { }
        return d;
    }

    private static RemoteViews build(Context ctx, int kind) {
        try {
            Data d = readData(ctx);
            switch (kind) {
                case MINI: return mini(ctx, d);
                case BAR: return bar(ctx, d);
                case LARGE: return large(ctx, d);
                default: return compose(ctx, d);
            }
        } catch (Exception e) {
            return null;
        }
    }

    /** 图例行:前三分类 + 其余分类;无消费则单行占位 */
    private static List<Row> rowModel(Data d) {
        List<Row> rows = new ArrayList<Row>();
        if (d.total <= 0) {
            rows.add(new Row("暂无消费记录", 0, GRAY));
            return rows;
        }
        int top = Math.min(3, d.names.size());
        for (int i = 0; i < top; i++) {
            rows.add(new Row(d.names.get(i), d.vals.get(i), colorFor(d.names.get(i), i)));
        }
        if (d.names.size() > 3) {
            double rest = 0;
            for (int i = 3; i < d.vals.size(); i++) rest += d.vals.get(i);
            rows.add(new Row("其余分类", rest, GRAY));
        }
        return rows;
    }

    // ---------- 4×2 消费构成 ----------

    private static RemoteViews compose(Context ctx, Data d) {
        RemoteViews rv = new RemoteViews(ctx.getPackageName(),
            d.dark ? R.layout.sxj_widget_dark : R.layout.sxj_widget);
        Bitmap bg = bgBitmap(ctx, COMPOSE, d.dark);
        if (bg != null) rv.setImageViewBitmap(R.id.wBg, bg);
        List<Row> rows = rowModel(d);
        fillLegend(rv, ctx, rows, d.total);
        rv.setImageViewBitmap(R.id.wDonut, donut(ctx, rows, d.total, d.month, d.dark, 88));
        rv.setImageViewBitmap(R.id.wBadge, badge(ctx, d.dark));
        rv.setTextViewText(R.id.wRange, rangeText());
        rv.setTextViewText(R.id.wUpdated, updatedText());
        rv.setOnClickPendingIntent(R.id.wRoot, act(ctx, 0, null));
        accentLinks(rv, ctx, d.dark);
        rv.setOnClickPendingIntent(R.id.wAdd, act(ctx, 2, "open_add"));
        rv.setOnClickPendingIntent(R.id.wSettings, act(ctx, 1, "open_settings"));
        return rv;
    }

    // ---------- 4×4 月度总览 ----------

    private static RemoteViews large(Context ctx, Data d) {
        RemoteViews rv = new RemoteViews(ctx.getPackageName(),
            d.dark ? R.layout.sxj_large_dark : R.layout.sxj_large);
        Bitmap bg = bgBitmap(ctx, LARGE, d.dark);
        if (bg != null) rv.setImageViewBitmap(R.id.wBg, bg);
        rv.setTextViewText(R.id.lTodayVal, d.today);
        rv.setTextViewText(R.id.lMonthVal, d.month);
        rv.setTextViewText(R.id.lBudVal, d.budget);
        List<Row> rows = rowModel(d);
        fillLegend(rv, ctx, rows, d.total);
        rv.setImageViewBitmap(R.id.wDonut, donut(ctx, rows, d.total, d.month, d.dark, 108));
        rv.setImageViewBitmap(R.id.wBadge, badge(ctx, d.dark));
        rv.setTextViewText(R.id.wRange, rangeText());
        rv.setTextViewText(R.id.wUpdated, updatedText());
        rv.setOnClickPendingIntent(R.id.lRoot, act(ctx, 0, null));
        accentLinks(rv, ctx, d.dark);
        rv.setOnClickPendingIntent(R.id.wAdd, act(ctx, 2, "open_add"));
        rv.setOnClickPendingIntent(R.id.wSettings, act(ctx, 1, "open_settings"));
        return rv;
    }

    // ---------- 2×2 今日速记 ----------

    private static RemoteViews mini(Context ctx, Data d) {
        RemoteViews rv = new RemoteViews(ctx.getPackageName(),
            d.dark ? R.layout.sxj_mini_dark : R.layout.sxj_mini);
        Bitmap bg = bgBitmap(ctx, MINI, d.dark);
        if (bg != null) rv.setImageViewBitmap(R.id.wBg, bg);
        rv.setImageViewBitmap(R.id.mBadge, badge(ctx, d.dark));
        rv.setImageViewBitmap(R.id.mAddBg, btnBitmap(ctx, d.dark));
        rv.setTextViewText(R.id.mDate,
            new SimpleDateFormat("MM/dd", Locale.getDefault()).format(new Date()));
        rv.setTextViewText(R.id.mToday, d.today);
        rv.setTextViewText(R.id.mMonth, "本月支出 " + d.month);
        rv.setOnClickPendingIntent(R.id.mRoot, act(ctx, 0, null));
        rv.setOnClickPendingIntent(R.id.mAdd, act(ctx, 2, "open_add"));
        return rv;
    }

    // ---------- 4×1 快捷条 ----------

    private static RemoteViews bar(Context ctx, Data d) {
        RemoteViews rv = new RemoteViews(ctx.getPackageName(),
            d.dark ? R.layout.sxj_bar_dark : R.layout.sxj_bar);
        Bitmap bg = bgBitmap(ctx, BAR, d.dark);
        if (bg != null) rv.setImageViewBitmap(R.id.wBg, bg);
        rv.setImageViewBitmap(R.id.bBadge, badge(ctx, d.dark));
        rv.setImageViewBitmap(R.id.bAddBg, btnBitmap(ctx, d.dark));
        rv.setTextViewText(R.id.bToday, "今日 " + d.today);
        rv.setTextViewText(R.id.bMonth, "本月 " + d.month);
        rv.setOnClickPendingIntent(R.id.bRoot, act(ctx, 0, null));
        rv.setOnClickPendingIntent(R.id.bAdd, act(ctx, 2, "open_add"));
        return rv;
    }

    // ---------- 共用 ----------

    /** 壁纸取色背景:读取壁纸均色与基色调和;无权限或失败返回 null(用默认底板) */
    private static Bitmap bgBitmap(Context ctx, int kind, boolean dark) {
        Integer tint = wallpaperTint(ctx, dark);
        if (tint == null) return null;
        float d = ctx.getResources().getDisplayMetrics().density;
        int w, h;
        switch (kind) {
            case MINI: w = 170; h = 150; break;
            case BAR: w = 340; h = 62; break;
            case LARGE: w = 340; h = 300; break;
            default: w = 340; h = 150;
        }
        int pw = Math.round(w * d), ph = Math.round(h * d);
        Bitmap b = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(tint);
        p.setStyle(Paint.Style.FILL);
        cv.drawRoundRect(new RectF(0, 0, pw, ph), 28 * d, 28 * d, p);
        return b;
    }

    /** 读取壁纸均色,与基色调和成小部件底色;浅色保亮度、夜间压亮度 */
    private static Integer wallpaperTint(Context ctx, boolean dark) {
        try {
            if (!hasWallpaperPerm(ctx)) return null;
            WallpaperManager wm = WallpaperManager.getInstance(ctx);
            // getBitmap() 在 API 34 SDK 桩里被移除但运行时仍在,反射调用兼容全版本
            Bitmap full = null;
            try {
                java.lang.reflect.Method m = WallpaperManager.class.getMethod("getBitmap");
                full = (Bitmap) m.invoke(wm);
            } catch (Throwable ignored) { }
            if (full == null) return null;
            Bitmap small = Bitmap.createScaledBitmap(full, 8, 8, true);
            if (small != full) full.recycle();
            long r = 0, g = 0, b = 0;
            for (int y = 0; y < 8; y++) {
                for (int x = 0; x < 8; x++) {
                    int c = small.getPixel(x, y);
                    r += (c >> 16) & 0xFF;
                    g += (c >> 8) & 0xFF;
                    b += c & 0xFF;
                }
            }
            small.recycle();
            double wr = r / 64.0, wg = g / 64.0, wb = b / 64.0;
            int ar, ag, ab;
            if (dark) {
                ar = (int) (wr * 0.25 + 0x1F * 0.75);
                ag = (int) (wg * 0.25 + 0x24 * 0.75);
                ab = (int) (wb * 0.25 + 0x33 * 0.75);
            } else {
                ar = (int) (wr * 0.25 + 0xF2 * 0.75);
                ag = (int) (wg * 0.25 + 0xF2 * 0.75);
                ab = (int) (wb * 0.25 + 0xF2 * 0.75);
            }
            return 0xFF000000 | (Math.max(0, Math.min(255, ar)) << 16)
                | (Math.max(0, Math.min(255, ag)) << 8) | Math.max(0, Math.min(255, ab));
        } catch (Throwable t) {
            return null;
        }
    }

    private static boolean hasWallpaperPerm(Context ctx) {
        String p = android.os.Build.VERSION.SDK_INT >= 33
            ? "android.permission.READ_MEDIA_IMAGES"
            : "android.permission.READ_EXTERNAL_STORAGE";
        return ctx.checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    private static void fillLegend(RemoteViews rv, Context ctx, List<Row> rows, double total) {
        for (int i = 0; i < 4; i++) {
            if (i < rows.size()) {
                Row r = rows.get(i);
                rv.setViewVisibility(ROWS[i], View.VISIBLE);
                rv.setImageViewBitmap(DOTS[i], dot(ctx, r.color));
                rv.setTextViewText(NAMES[i], r.name);
                rv.setTextViewText(AMTS[i], total > 0 ? money(r.val) : "");
                rv.setTextViewText(PCTS[i], total > 0 ? Math.round(r.val / total * 100) + "%" : "");
            } else {
                rv.setViewVisibility(ROWS[i], View.GONE);
            }
        }
    }

    private static PendingIntent act(Context ctx, int requestCode, String extra) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (extra != null) i.putExtra(extra, true);
        return PendingIntent.getActivity(ctx, requestCode, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int colorFor(String name, int rank) {
        Integer c = CAT_COLORS.get(name);
        return c != null ? c : PALETTE[rank % PALETTE.length];
    }

    private static String rangeText() {
        Calendar c = Calendar.getInstance();
        Date today = c.getTime();
        c.set(Calendar.DAY_OF_MONTH, 1);
        SimpleDateFormat md = new SimpleDateFormat("MM/dd", Locale.getDefault());
        return md.format(c.getTime()) + " – " + md.format(today);
    }

    private static String updatedText() {
        return "更新于 " + new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
    }

    /** ¥242 / ¥72.60:两位小数,整数去尾零 */
    private static String money(double v) {
        String s = String.format(Locale.US, "%.2f", v);
        if (s.endsWith(".00")) s = s.substring(0, s.length() - 3);
        return "¥" + s;
    }

    private static Bitmap dot(Context ctx, int color) {
        float d = ctx.getResources().getDisplayMetrics().density;
        int size = Math.max(2, Math.round(9 * d));
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        p.setStyle(Paint.Style.FILL);
        cv.drawCircle(size / 2f, size / 2f, size / 2f - 0.5f, p);
        return b;
    }

    /** 主题色(网页 setThemeColor 同步的 --primary);未同步时用默认 1 号青雀头戴。深色是独立夜间配色,不用主题色 */
    private static int accent(Context ctx) {
        try {
            String hex = ctx.getSharedPreferences("sxj_ui", Context.MODE_PRIVATE).getString("theme", "");
            if (hex != null && hex.matches("#[0-9a-fA-F]{3,8}")) return Color.parseColor(hex);
        } catch (Exception ignored) { }
        return 0xFF153C46;
    }

    private static int mix(int c1, int c2, float t) {
        int a = Math.round(Color.alpha(c1) + (Color.alpha(c2) - Color.alpha(c1)) * t);
        int r = Math.round(Color.red(c1) + (Color.red(c2) - Color.red(c1)) * t);
        int g = Math.round(Color.green(c1) + (Color.green(c2) - Color.green(c1)) * t);
        int b = Math.round(Color.blue(c1) + (Color.blue(c2) - Color.blue(c1)) * t);
        return Color.argb(a, r, g, b);
    }

    /** 「＋ 记一笔」按钮底:浅色用主题色渐变,深色保持夜间蓝,替代静态 widget_btn */
    private static Bitmap btnBitmap(Context ctx, boolean dark) {
        float d = ctx.getResources().getDisplayMetrics().density;
        int w = Math.round(120 * d), h = Math.round(34 * d);
        int c1 = dark ? 0xFF8EA2FF : mix(accent(ctx), 0xFFFFFFFF, 0.25f);
        int c2 = dark ? 0xFFA9B7FF : accent(ctx);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, 0, w, 0, c1, c2, Shader.TileMode.CLAMP));
        cv.drawRoundRect(new RectF(0, 0, w, h), 16 * d, 16 * d, p);
        return b;
    }

    /** 「记一笔/设置」链接色跟随主题色(浅色);深色保持夜间配色 */
    private static void accentLinks(RemoteViews rv, Context ctx, boolean dark) {
        if (dark) return;
        try {
            int ac = accent(ctx);
            rv.setInt(R.id.wAdd, "setTextColor", ac);
            rv.setInt(R.id.wSettings, "setTextColor", ac);
        } catch (Exception ignored) { }
    }

    /** 标题小徽标:圆角方块 + 甜甜圈图形(浅色跟随主题色) */
    private static Bitmap badge(Context ctx, boolean dark) {
        float d = ctx.getResources().getDisplayMetrics().density;
        int size = Math.round(22 * d);
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(dark ? 0xFF1C2440 : mix(accent(ctx), 0xFFFFFFFF, 0.86f));
        cv.drawRoundRect(new RectF(0, 0, size, size), 7 * d, 7 * d, p);
        RectF o = new RectF(5.5f * d, 5.5f * d, size - 5.5f * d, size - 5.5f * d);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(2.2f * d);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(dark ? 0xFF8FA0FF : accent(ctx));
        cv.drawArc(o, -90, 300, false, p);
        p.setColor(0xFFF2994A);
        cv.drawArc(o, 215, 35, false, p);
        return b;
    }

    /** 甜甜圈图:圆环分段 + 中心「本月总支出」金额 */
    private static Bitmap donut(Context ctx, List<Row> rows, double total,
            String centerAmt, boolean dark, int sizeDp) {
        float d = ctx.getResources().getDisplayMetrics().density;
        float sd = ctx.getResources().getDisplayMetrics().scaledDensity;
        int size = Math.round(sizeDp * d);
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);

        float stroke = sizeDp >= 100 ? 15f * d : 12f * d;
        RectF oval = new RectF(stroke / 2 + d, stroke / 2 + d,
            size - stroke / 2 - d, size - stroke / 2 - d);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(stroke);
        p.setStrokeCap(Paint.Cap.ROUND);

        if (total <= 0) {
            p.setColor(dark ? 0xFF232C48 : 0xFFE8ECF5);
            cv.drawArc(oval, 0, 360, false, p);
        } else {
            float start = -90f;
            int n = rows.size();
            for (int i = 0; i < n; i++) {
                float sweep = (float) (rows.get(i).val / total * 360);
                float gap = n > 1 ? 3f : 0f;
                p.setColor(rows.get(i).color);
                cv.drawArc(oval, start + gap / 2, Math.max(1f, sweep - gap), false, p);
                start += sweep;
            }
        }

        float labelSize = sizeDp >= 100 ? 11f : 10f;
        float amountSize = sizeDp >= 100 ? 17f : 14.5f;
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTextAlign(Paint.Align.CENTER);
        t.setColor(dark ? 0xFF7C87A3 : 0xFF868E9E);
        t.setTextSize(labelSize * sd);
        cv.drawText("本月总支出", size / 2f, size / 2f - 3 * d, t);
        t.setColor(dark ? 0xFFE9EDFA : 0xFF09132E);
        t.setTextSize(amountSize * sd);
        t.setFakeBoldText(true);
        cv.drawText(centerAmt, size / 2f, size / 2f + 13 * d, t);
        return b;
    }
}
