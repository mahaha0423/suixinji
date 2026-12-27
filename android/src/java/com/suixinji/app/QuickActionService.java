package com.suixinji.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.CountDownTimer;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 识别到支付后的「屏幕中央快速记账」前台服务。
 *
 * 同一笔识别同时给出两条通道,状态统一,先操作者生效(不会重复记账):
 *  - 悬浮窗(申请"显示在其他应用上层"权限):屏幕中间弹出,金额 + 识别信息 + 确认 / 忽略 + 10 秒倒计时;
 *  - 通知栏状态卡(只显示不操作):支出/收入 + 金额 + 待处理/已处理/已忽略;
 *  - 10 秒内未操作,默认自动记账。
 *
 * 记账落库统一走 PayStore.decide():应用在前台则即时入账,否则进待入账队列,下次打开自动补入。
 * 视觉与应用内同一套设计语言:主题色渐变主按钮 + 描边次级按钮 + 方向小胶囊 + 20dp 圆角卡片。
 */
public class QuickActionService extends Service {
    public static final String EXTRA_JSON = "json";

    private static final String CH_ID = "sxj_detect";
    private static final long AUTO_MS = 10000L;
    /* 动效批C O5:悬浮窗进出场档位对 web token——进场=--dur-chip 240ms;出场=fade+scale .98 退场 160ms(进出对称) */
    private static final long ENTER_MS = 240L;
    private static final long EXIT_MS = 160L;

    private final Handler main = new Handler(Looper.getMainLooper());
    private View overlayView;
    private long overlayTs;
    private CountDownTimer cdt;
    /* B 批:悬浮窗账户选择(AC-02..05)——镜像清单/当前选择/倒计时暂停 */
    private static final String ACCTS_SP = "sxj_accts";
    private static final long PAUSE_MAX_MS = 30000L; /* 拍板④:单次展开暂停上限 30s */
    private String selAcctId = "";       /* 当前选择账户 id;""=不指定 */
    private String selAcctName = "不指定";
    private boolean userPicked = false;  /* 点选覆盖本笔(注入 acctSel) */
    private View acctListView;
    private TextView acctChipView;
    private long remainMs = AUTO_MS;
    private Runnable pauseTimeout;
    /* 操作逻辑批②:悬浮窗类型选择(镜像预选/点选覆写)+收支切换 */
    private static final String CATS_SP = "sxj_cats";
    private String selCatId = "";
    private String selCatName = "其他";
    private boolean catUserPicked = false;
    private boolean dirPicked = false;
    private String selDir = "out";
    private View catListView;
    private TextView catChipView;
    private JSONObject overlayO;

    /** 识别入口:起前台服务弹出悬浮窗 + 通知;无法起前台服务时退回纯通知。 */
    public static void submit(Context ctx, String json) {
        try {
            Intent i = new Intent(ctx, QuickActionService.class);
            i.putExtra(EXTRA_JSON, json);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Throwable t) {
            SxjLog.e(ctx, "qa", "起前台服务失败,退回纯通知", t);
            try {
                DetectNotify.show(ctx, json);
            } catch (Throwable ignored) { }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String json = intent != null ? intent.getStringExtra(EXTRA_JSON) : null;
        try {
            if (json != null) onDetect(json);
        } catch (Throwable t) {
            SxjLog.e(this, "qa", "onStartCommand 出错", t);
        }
        stopIfIdle();
        return START_NOT_STICKY;
    }

    private void onDetect(String json) throws org.json.JSONException {
        JSONObject o = new JSONObject(json);
        long ts = o.optLong("ts", System.currentTimeMillis());
        int nid = DetectNotify.autoReqCode(ts);
        SxjLog.d(this, "qa", "识别到" + ("in".equals(o.optString("dir")) ? "入账" : "支出")
            + " ¥" + o.optString("amount", "?") + " 来源=" + o.optString("source", "?"));
        startForegroundCompat(nid, DetectNotify.build(this, o, nid, ts, null));
        showOverlay(o, ts);
        DetectNotify.scheduleAuto(this, ts, json);
        if (overlayView == null) stopForegroundDetach();  // 纯通知模式:通知保留为状态卡,服务即退
    }

    // ---------- 决策 ----------
    private void resolve(long ts, String action, boolean fromUser, String json) {
        DetectNotify.cancelAuto(this, ts, DetectNotify.autoReqCode(ts));
        if (ts == overlayTs) hideOverlay();
        stopForegroundDetach();
        boolean ok = PayStore.decide(getApplicationContext(), ts, action, json);
        // H5:状态卡按 decide 结果走终态,失败显示「未记入」而非「已处理」
        DetectNotify.showDone(this, json, DetectNotify.autoReqCode(ts),
            "ignore".equals(action) ? "已忽略" : (ok ? "已处理" : "未记入"));
        SxjLog.d(this, "qa", "决策=" + action + " 成功=" + ok + " ts=" + ts);
        if ("save".equals(action)) {
            toast(ok ? (fromUser ? "已记入识别账目" : "10 秒未操作,已自动记入")
                : "自动记账未成功,打开应用可在设置→日志查看原因");
        } else {
            toast("已忽略这笔识别");
        }
    }

    // ---------- 悬浮窗(与应用内同一套设计语言) ----------
    private void showOverlay(final JSONObject o, final long ts) {
        if (!Settings.canDrawOverlays(this)) {
            SxjLog.d(this, "qa", "无悬浮窗权限,仅走通知栏");
            return;
        }
        try {
            hideOverlayNow();
            String dir = o.optString("dir", "out");
            boolean in = "in".equals(dir);
            selDir = dir; dirPicked = false; catUserPicked = false; overlayO = o;
            String amount = o.optString("amount", "0");
            String acct = PayStore.acctOf(o);
            String merchant = o.optString("merchant", "");

            // 主题:网页同步的主题色 + 深浅模式
            int primary = 0xFF153C46;                                          // 默认 1 号青雀头戴,同 html[data-accent="t1"] --primary
            try {
                String hex = getSharedPreferences("sxj_ui", MODE_PRIVATE).getString("theme", "");
                if (!hex.isEmpty()) primary = Color.parseColor(hex);
            } catch (Throwable ignored) { }
            boolean dark = getSharedPreferences("sxj_theme", MODE_PRIVATE).getBoolean("dark", false);
            // —— 与首页「记一笔」hero 卡同色:渐变(--primary→--primary-dark) + 白字 + 半透明白胶囊 + 白底主按钮 ——
            int pDark  = primaryDarkOf(primary);                                // --primary-dark 调色板原值
            int cardA = dark ? Color.rgb(32, 42, 76) : primary;                 // hero 渐变起色
            int cardB = dark ? Color.rgb(21, 27, 48) : pDark;                   // hero 渐变止色
            int mainBg = dark ? Color.rgb(142, 162, 255) : Color.WHITE;         // 深色主按钮=夜间 --primary,浅色=白底
            int mainTx = dark ? Color.WHITE : pDark;                            // 白底按钮文字=--primary-dark
            int glass  = Color.argb(Math.round(255 * 0.18f), 255, 255, 255);    // hm-spend:rgba(255,255,255,.18)
            int txHi   = Color.WHITE;
            int txMid  = Color.argb(Math.round(255 * 0.78f), 255, 255, 255);    // hm-l:rgba(255,255,255,.78)
            int txLo   = txMid;

            LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL);
            int pad = dp(20);
            root.setPadding(pad, dp(18), pad, dp(16));
            // 与应用内弹窗同宽:min(330dp, 86% 屏宽),内容区扣掉左右内边距
            final int inner = Math.min(dp(330), (int) (getResources().getDisplayMetrics().widthPixels * 0.86f)) - 2 * pad;

            GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[] { cardA, cardB });
            bg.setCornerRadius(dp(20));
            root.setBackground(bg);

            /* 方向小胶囊:半透明白 + 白字(同 hero 的 hm-spend) */
            TextView tag = new TextView(this);
            tag.setText(in ? "入账" : "支付");
            tag.setTextSize(11);
            tag.setTextColor(txHi);
            tag.setPadding(dp(12), dp(4), dp(12), dp(4));
            GradientDrawable chip = new GradientDrawable();
            chip.setCornerRadius(dp(999));
            chip.setColor(glass);
            tag.setBackground(chip);
            root.addView(tag, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

            TextView amtView = new TextView(this);
            amtView.setText((in ? "+" : "-") + "¥" + amount);
            amtView.setTextSize(32);
            amtView.setTypeface(Typeface.DEFAULT_BOLD);
            amtView.setTextColor(txHi);
            amtView.setPadding(0, dp(10), 0, dp(4));
            root.addView(amtView, new LinearLayout.LayoutParams(inner, LinearLayout.LayoutParams.WRAP_CONTENT));

            /* B 批 AC-02/05:账户 chip(当前账户名+展开箭头)+展开清单(「不指定」+全账户,负债标注·负债)。
               tip 先声明供点击回调引用,仍按原视觉位(识别信息后)插入 */
            final TextView tip = new TextView(this);
            tip.setText("10 秒未操作将自动记账");
            tip.setTextSize(11);
            tip.setTextColor(txLo);
            tip.setPadding(0, dp(12), 0, dp(4));

            final JSONArray accts = loadAcctMirror();
            resolveDefaultAcct(accts, o);
            LinearLayout acctRow = new LinearLayout(this);
            acctRow.setOrientation(LinearLayout.HORIZONTAL);
            acctChipView = new TextView(this);
            acctChipView.setText(selAcctName + " ▾");
            acctChipView.setTextSize(13);
            acctChipView.setTextColor(txHi);
            acctChipView.setPadding(dp(12), dp(6), dp(12), dp(6));
            GradientDrawable acctChipBg = new GradientDrawable();
            acctChipBg.setCornerRadius(dp(999));
            acctChipBg.setColor(glass);
            acctChipView.setBackground(acctChipBg);
            acctRow.addView(acctChipView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            /* 操作逻辑批②:类型 chip(同账户 chip 语言;预选=分类记忆>关键词>同向「其他」,仅预选可手改) */
            resolveDefaultCat();
            catChipView = new TextView(this);
            catChipView.setText(selCatName + " ▾");
            catChipView.setTextSize(13);
            catChipView.setTextColor(txHi);
            catChipView.setPadding(dp(12), dp(6), dp(12), dp(6));
            GradientDrawable catChipBg = new GradientDrawable();
            catChipBg.setCornerRadius(dp(999));
            catChipBg.setColor(glass);
            catChipView.setBackground(catChipBg);
            LinearLayout.LayoutParams lpCatChip = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lpCatChip.setMargins(dp(8), 0, 0, 0);
            acctRow.addView(catChipView, lpCatChip);
            root.addView(acctRow, new LinearLayout.LayoutParams(inner, LinearLayout.LayoutParams.WRAP_CONTENT));

            /* 展开清单:ScrollView 最高 40% 屏高;选中行=主题底白字(同主按钮语言) */
            final LinearLayout listWrap = new LinearLayout(this);
            listWrap.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable listBg = new GradientDrawable();
            listBg.setCornerRadius(dp(16));
            listBg.setColor(glass);
            listWrap.setBackground(listBg);
            GradientDrawable rowSelBg = new GradientDrawable();
            rowSelBg.setCornerRadius(dp(12));
            rowSelBg.setColor(mainBg);
            final int maxListH = (int) (getResources().getDisplayMetrics().heightPixels * 0.4f);
            final int rowH = dp(40);
            java.util.List<String> acctIds = new java.util.ArrayList<String>();
            java.util.List<String> acctLabels = new java.util.ArrayList<String>();
            acctIds.add(""); acctLabels.add("不指定");
            for (int i = 0; i < accts.length(); i++) {
                try {
                    JSONObject a = accts.getJSONObject(i);
                    acctIds.add(a.optString("id"));
                    acctLabels.add(acctLabel(a.optString("name"), a.optString("kind")));
                } catch (Throwable ignored) { }
            }
            for (int i = 0; i < acctIds.size(); i++) {
                final String aid = acctIds.get(i);
                final String rowLabel = acctLabels.get(i);
                TextView row = new TextView(this);
                row.setText(rowLabel);
                row.setTextSize(14);
                row.setTextColor(aid.equals(selAcctId) && userPicked ? mainTx : txHi);
                row.setPadding(dp(14), dp(10), dp(14), dp(10));
                row.setSingleLine(true);
                row.setEllipsize(android.text.TextUtils.TruncateAt.END);
                if (aid.equals(selAcctId)) row.setBackground(rowSelBg);
                row.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        selAcctId = aid;
                        selAcctName = rowLabel;
                        userPicked = true;
                        if (acctChipView != null) acctChipView.setText(selAcctName + " ▾");
                        collapseAcctList(o, ts, tip);
                    }
                });
                listWrap.addView(row, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            }
            ScrollView acctScroll = new ScrollView(this);
            acctScroll.setVerticalScrollBarEnabled(false);
            acctScroll.addView(listWrap, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            root.addView(acctScroll, new LinearLayout.LayoutParams(inner, Math.min(acctIds.size() * rowH, maxListH)));
            acctScroll.setVisibility(View.GONE);
            acctListView = acctScroll;
            acctChipView.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (acctListView == null) return;
                    if (acctListView.getVisibility() == View.VISIBLE) { collapseAcctList(o, ts, tip); return; }
                    /* AC-03:展开=倒计时暂停;单次上限 30s,超时按当前高亮入账收起 */
                    acctListView.setVisibility(View.VISIBLE);
                    if (acctChipView != null) acctChipView.setText(selAcctName + " ▴");
                    pauseCountdown();
                    tip.setText("选择账户(倒计时已暂停)");
                    pauseTimeout = new Runnable() {
                        @Override public void run() {
                            if (acctListView != null) acctListView.setVisibility(View.GONE);
                            resolve(ts, "save", true, withSel(o));
                        }
                    };
                    main.postDelayed(pauseTimeout, PAUSE_MAX_MS);
                }
            });

            /* 操作逻辑批②:类型清单(镜像 types 按当前方向过滤;AC-03 同款展开暂停语义) */
            final LinearLayout catWrap = new LinearLayout(this);
            catWrap.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable catListBg = new GradientDrawable();
            catListBg.setCornerRadius(dp(16));
            catListBg.setColor(glass);
            catWrap.setBackground(catListBg);
            buildCatRows(catWrap, rowSelBg, mainTx, txHi, o, ts, tip);
            ScrollView catScroll = new ScrollView(this);
            catScroll.setVerticalScrollBarEnabled(false);
            catScroll.addView(catWrap, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            root.addView(catScroll, new LinearLayout.LayoutParams(inner, Math.min(dp(220), maxListH)));
            catScroll.setVisibility(View.GONE);
            catListView = catScroll;
            catChipView.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (catListView == null) return;
                    if (catListView.getVisibility() == View.VISIBLE) { collapseCatList(o, ts, tip); return; }
                    if (acctListView != null) acctListView.setVisibility(View.GONE);
                    if (acctChipView != null) acctChipView.setText(selAcctName + " ▾");
                    catListView.setVisibility(View.VISIBLE);
                    if (catChipView != null) catChipView.setText(selCatName + " ▴");
                    pauseCountdown();
                    tip.setText("选择类型(倒计时已暂停)");
                    pauseTimeout = new Runnable() {
                        @Override public void run() {
                            if (catListView != null) catListView.setVisibility(View.GONE);
                            resolve(ts, "save", true, withSel(o));
                        }
                    };
                    main.postDelayed(pauseTimeout, PAUSE_MAX_MS);
                }
            });

            /* 操作逻辑批②:收支切换(方向胶囊可点;setType 同源语义 out/in;切向后类型重预选) */
            tag.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    selDir = "in".equals(selDir) ? "out" : "in";
                    dirPicked = true;
                    tag.setText("in".equals(selDir) ? "入账" : "支付");
                    amtView.setText(("in".equals(selDir) ? "+" : "-") + "¥" + amount);
                    resolveDefaultCat();
                    if (catChipView != null) catChipView.setText(selCatName + " ▾");
                    buildCatRows(catWrap, rowSelBg, mainTx, txHi, o, ts, tip);
                }
            });

            /* 识别信息:通知/短信原文完整显示,不省略 */
            TextView meta = new TextView(this);
            meta.setText(fullInfo(o, acct, merchant));
            meta.setTextSize(12.5f);
            meta.setTextColor(txMid);
            meta.setMaxLines(20);
            meta.setLineSpacing(dp(2), 1.15f);
            root.addView(meta, new LinearLayout.LayoutParams(inner, LinearLayout.LayoutParams.WRAP_CONTENT));

            root.addView(tip, new LinearLayout.LayoutParams(inner, LinearLayout.LayoutParams.WRAP_CONTENT));

            /* 按钮:应用内同一套「描边次级 + 主题渐变主按钮」 */
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            Button no = new Button(this);
            no.setText("忽略");
            no.setTextSize(15);
            no.setAllCaps(false);
            no.setMinWidth(0); no.setMinHeight(0);
            no.setSingleLine(true);
            no.setPadding(dp(12), dp(13), dp(12), dp(13));
            no.setTextColor(txHi);
            GradientDrawable ghost = new GradientDrawable();
            ghost.setCornerRadius(dp(16));
            ghost.setColor(glass);
            no.setBackground(ghost);

            Button ok = new Button(this);
            ok.setText("确认记账");
            ok.setTextSize(15);
            ok.setAllCaps(false);
            ok.setMinWidth(0); ok.setMinHeight(0);
            ok.setSingleLine(true);
            ok.setPadding(dp(12), dp(13), dp(12), dp(13));
            ok.setTextColor(mainTx);
            GradientDrawable solid = new GradientDrawable();
            solid.setCornerRadius(dp(16));
            solid.setColor(mainBg);
            ok.setBackground(solid);

            no.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { resolve(ts, "ignore", true, o.toString()); }
            });
            ok.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { resolve(ts, "save", true, withSel(o)); }
            });
            row.addView(no, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            LinearLayout.LayoutParams lpOk = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            lpOk.setMargins(dp(10), 0, 0, 0);
            row.addView(ok, lpOk);
            root.addView(row, new LinearLayout.LayoutParams(inner, LinearLayout.LayoutParams.WRAP_CONTENT));

            WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            int type = (Build.VERSION.SDK_INT >= 26)
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                Color.TRANSPARENT);
            p.format = PixelFormat.TRANSLUCENT;
            p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            int spec = View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED);
            root.measure(spec, spec);
            p.y = Math.max(0, getResources().getDisplayMetrics().heightPixels / 2 - root.getMeasuredHeight());
            wm.addView(root, p);
            overlayView = root;
            overlayTs = ts;
            // 首帧布局后用真实高度重算纵向位置
            root.post(new Runnable() {
                @Override public void run() {
                    try {
                        WindowManager.LayoutParams lp = (WindowManager.LayoutParams) root.getLayoutParams();
                        lp.y = Math.max(0, getResources().getDisplayMetrics().heightPixels / 2 - root.getMeasuredHeight());
                        WindowManager wm2 = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
                        if (wm2 != null) wm2.updateViewLayout(root, lp);
                    } catch (Throwable ignored) { }
                }
            });

            // 入场动画:淡入 + 轻微上浮缩放
            root.setAlpha(0f);
            root.setScaleX(0.96f);
            root.setScaleY(0.96f);
            root.setTranslationY(dp(12));
            root.animate().alpha(1f).scaleX(1f).scaleY(1f).translationY(0f)
                .setDuration(ENTER_MS).start();

            startCountdown(AUTO_MS, o, ts, tip);
        } catch (Throwable t) {
            SxjLog.e(this, "qa", "悬浮窗显示失败", t);
        }
    }

    // ---------- B 批:账户镜像与三级取用(与 web 落库同规则;方案 §五) ----------
    /** 账户镜像(web Bridge.syncAccounts 同步:{id,name,kind,dexp,dinc}) */
    private JSONArray loadAcctMirror() {
        try {
            return new JSONArray(getSharedPreferences(ACCTS_SP, MODE_PRIVATE).getString("list", "[]"));
        } catch (Throwable t) {
            return new JSONArray();
        }
    }

    private static String acctLabel(String name, String kind) {
        return "debt".equals(kind) ? name + "·负债" : name;
    }

    /** 3b-1 C:账户习惯镜像(web pushAccounts 尾随推送 {merchant:{a,t}};SP sxj_accts 分键 habits) */
    private JSONObject loadHabitMirror() {
        try {
            return new JSONObject(getSharedPreferences(ACCTS_SP, MODE_PRIVATE).getString("habits", "{}"));
        } catch (Throwable t) {
            return new JSONObject();
        }
    }

    /** 展示默认(3b-1 四级取用,与 web resolveAcctLadder 同表):acctOf 宽松匹配 > 商家习惯 > 方向默认 > 不指定 */
    private void resolveDefaultAcct(JSONArray list, JSONObject o) {
        selAcctId = ""; selAcctName = "不指定"; userPicked = false;
        String of = "";
        try { of = PayStore.acctOf(o); } catch (Throwable ignored) { }
        String merchant = "";
        try {
            merchant = o.optString("merchant", "").trim();
            if (merchant.isEmpty()) merchant = TxnParser.merchantOf(o.optString("body", ""));
        } catch (Throwable ignored) { }
        boolean in = "in".equals(o.optString("dir", "out"));
        /* SP 镜像(JSONArray/JSONObject)→ AcctLadder 纯核入参 */
        java.util.List<AcctLadder.Acct> accts = new java.util.ArrayList<AcctLadder.Acct>();
        for (int i = 0; i < list.length(); i++) {
            try {
                JSONObject a = list.getJSONObject(i);
                accts.add(new AcctLadder.Acct(a.optString("id"), a.optString("name"), a.optBoolean("dexp"), a.optBoolean("dinc")));
            } catch (Throwable ignored) { }
        }
        java.util.Map<String, String> habits = new java.util.HashMap<String, String>();
        JSONObject hm = loadHabitMirror();
        java.util.Iterator<String> hk = hm.keys();
        while (hk.hasNext()) {
            String k = hk.next();
            try {
                Object v = hm.opt(k);
                if (v instanceof JSONObject) habits.put(k, ((JSONObject) v).optString("a", ""));
                else if (v instanceof String) habits.put(k, (String) v);
            } catch (Throwable ignored) { }
        }
        String id = AcctLadder.resolve("", of, merchant, in, accts, habits);
        if (!id.isEmpty()) {
            for (int i = 0; i < list.length(); i++) {
                try {
                    JSONObject a = list.getJSONObject(i);
                    if (id.equals(a.optString("id"))) {
                        selAcctId = id;
                        selAcctName = acctLabel(a.optString("name"), a.optString("kind"));
                        return;
                    }
                } catch (Throwable ignored) { }
            }
        }
    }

    /** 点选覆盖本笔:acctSel/catId/dir 按点选注入(「不指定」=none 显式短路 web 默认链);未点选不注入,走 web 自动链 */
    private String withSel(JSONObject o) {
        try {
            if (userPicked || catUserPicked || dirPicked) {
                JSONObject j = new JSONObject(o.toString());
                if (userPicked) j.put("acctSel", selAcctId.isEmpty() ? "none" : selAcctId);
                if (catUserPicked && !selCatId.isEmpty()) j.put("catId", selCatId);
                if (dirPicked) j.put("dir", selDir);
                return j.toString();
            }
        } catch (Throwable ignored) { }
        return o.toString();
    }

    private void startCountdown(long ms, final JSONObject o, final long ts, final TextView tip) {
        if (cdt != null) { cdt.cancel(); cdt = null; }
        remainMs = ms;
        cdt = new CountDownTimer(ms, 1000) {
            @Override public void onTick(long m) {
                remainMs = m;
                if (tip != null) tip.setText((m / 1000) + " 秒后自动记账");
            }
            @Override public void onFinish() {
                remainMs = 0;
                resolve(ts, "save", false, withSel(o));
            }
        }.start();
    }

    private void pauseCountdown() {
        if (cdt != null) { cdt.cancel(); cdt = null; }
    }

    /** 收起清单=恢复剩余秒数(AC-03) */
    private void collapseAcctList(JSONObject o, long ts, TextView tip) {
        if (acctListView != null) acctListView.setVisibility(View.GONE);
        if (pauseTimeout != null) { main.removeCallbacks(pauseTimeout); pauseTimeout = null; }
        if (acctChipView != null) acctChipView.setText(selAcctName + " ▾");
        startCountdown(remainMs > 500 ? remainMs : 500, o, ts, tip);
    }

    /** 操作逻辑批②:收起类型清单=恢复剩余秒数(同 AC-03 账户清单语义) */
    private void collapseCatList(JSONObject o, long ts, TextView tip) {
        if (catListView != null) catListView.setVisibility(View.GONE);
        if (pauseTimeout != null) { main.removeCallbacks(pauseTimeout); pauseTimeout = null; }
        if (catChipView != null) catChipView.setText(selCatName + " ▾");
        startCountdown(remainMs > 500 ? remainMs : 500, o, ts, tip);
    }

    /** 操作逻辑批②:类型镜像(web pushCats → SP sxj_cats blob:{types,kw,habits}) */
    private JSONObject loadCatsMirror() {
        try {
            String s = getSharedPreferences(CATS_SP, MODE_PRIVATE).getString("blob", "");
            return s.isEmpty() ? new JSONObject() : new JSONObject(s);
        } catch (Throwable t) {
            return new JSONObject();
        }
    }

    /** 操作逻辑批②:类型预选(仅显示,可手改):分类记忆(商家习惯)>关键词命中(body+merchant)>同向「其他」 */
    private void resolveDefaultCat() {
        selCatId = ""; selCatName = "其他";
        JSONObject m = loadCatsMirror();
        JSONArray types = m.optJSONArray("types");
        boolean wantIn = "in".equals(selDir);
        String merchant = "";
        String body = "";
        try {
            if (overlayO != null) {
                body = overlayO.optString("body", "");
                merchant = overlayO.optString("merchant", "").trim();
                if (merchant.isEmpty()) merchant = TxnParser.merchantOf(body);
            }
        } catch (Throwable ignored) { }
        String hay = (body + " " + merchant).toLowerCase();
        java.util.List<String> ids = new java.util.ArrayList<String>();
        java.util.List<String> names = new java.util.ArrayList<String>();
        String otherId = "";
        if (types != null) {
            for (int i = 0; i < types.length(); i++) {
                try {
                    JSONObject t = types.getJSONObject(i);
                    if (("income".equals(t.optString("dir"))) != wantIn) continue;
                    ids.add(t.optString("id"));
                    names.add(t.optString("name"));
                    if ("其他".equals(t.optString("name"))) otherId = t.optString("id");
                } catch (Throwable ignored) { }
            }
        }
        /* ①分类记忆(商家习惯镜像)命中且同向 */
        try {
            JSONObject hm = m.optJSONObject("habits");
            String h = hm == null ? "" : hm.optString(merchant, "");
            int hi = ids.indexOf(h);
            if (hi >= 0) { selCatId = ids.get(hi); selCatName = names.get(hi); return; }
        } catch (Throwable ignored) { }
        /* ②关键词命中(表=web CAT_HINTS/收入词表镜像;子串匹配,预选非强制) */
        JSONArray kw = m.optJSONArray("kw");
        if (kw != null) {
            for (int i = 0; i < kw.length(); i++) {
                try {
                    JSONObject k = kw.getJSONObject(i);
                    if (("income".equals(k.optString("dir"))) != wantIn) continue;
                    String id = k.optString("id");
                    int ki = ids.indexOf(id);
                    if (ki < 0) continue;
                    JSONArray keys = k.optJSONArray("keys");
                    for (int j = 0; keys != null && j < keys.length(); j++) {
                        String key = keys.optString(j).toLowerCase();
                        if (!key.isEmpty() && hay.contains(key)) {
                            selCatId = ids.get(ki); selCatName = names.get(ki);
                            return;
                        }
                    }
                } catch (Throwable ignored) { }
            }
        }
        /* ③同向兜底「其他」;镜像缺位时空选择,落账走 web 自动链 */
        if (!otherId.isEmpty()) { selCatId = otherId; selCatName = "其他"; }
        else if (!ids.isEmpty()) { selCatId = ids.get(0); selCatName = names.get(0); }
    }

    /** 操作逻辑批②:类型清单行(镜像 types 按 selDir 过滤;选中行=主题底白字,同账户清单语言) */
    private void buildCatRows(final LinearLayout listWrap, final GradientDrawable rowSelBg, final int mainTx, final int txHi,
                              final JSONObject o, final long ts, final TextView tip) {
        listWrap.removeAllViews();
        JSONArray types = loadCatsMirror().optJSONArray("types");
        boolean wantIn = "in".equals(selDir);
        if (types == null) return;
        for (int i = 0; i < types.length(); i++) {
            try {
                JSONObject t = types.getJSONObject(i);
                if (("income".equals(t.optString("dir"))) != wantIn) continue;
                final String cid = t.optString("id");
                final String cname = t.optString("name");
                TextView row = new TextView(this);
                row.setText(cname);
                row.setTextSize(14);
                row.setTextColor(cid.equals(selCatId) ? mainTx : txHi);
                row.setPadding(dp(14), dp(10), dp(14), dp(10));
                row.setSingleLine(true);
                row.setEllipsize(android.text.TextUtils.TruncateAt.END);
                if (cid.equals(selCatId)) row.setBackground(rowSelBg);
                row.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        selCatId = cid;
                        selCatName = cname;
                        catUserPicked = true;
                        if (catChipView != null) catChipView.setText(selCatName + " ▾");
                        collapseCatList(o, ts, tip);
                    }
                });
                listWrap.addView(row, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            } catch (Throwable ignored) { }
        }
    }

    private void hideOverlay() { hideOverlay(true); }

    private void hideOverlayNow() { hideOverlay(false); }

    /** O5:出场 fade+scale .98 退场(~160ms)后移除,与进场对称;teardown/替换路径走立即移除 */
    private void hideOverlay(boolean animate) {
        try {
            if (pauseTimeout != null) { main.removeCallbacks(pauseTimeout); pauseTimeout = null; }
            if (cdt != null) { cdt.cancel(); cdt = null; }
            final View v = overlayView;
            overlayView = null;
            if (v == null) return;
            final WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) return;
            if (animate) {
                v.animate().alpha(0f).scaleX(0.98f).scaleY(0.98f).setDuration(EXIT_MS)
                    .withEndAction(new Runnable() {
                        @Override public void run() {
                            try { wm.removeView(v); } catch (Throwable ignored) { }
                        }
                    }).start();
            } else {
                wm.removeView(v);
            }
        } catch (Throwable ignored) { }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CH_ID, "自动识别提醒",
            NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("识别到支出/收入时弹出:方向 + 金额 + 处理状态;10 秒未操作自动记账");
        nm.createNotificationChannel(ch);
    }

    private void startForegroundCompat(int nid, Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(nid, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE);
            } else {
                startForeground(nid, n);
            }
        } catch (Throwable t) {
            SxjLog.e(this, "qa", "startForeground 失败", t);
            try { startForeground(nid, n); } catch (Throwable ignored) { }
        }
    }

    /** Android 14+ shortService 超时回收:不处理会 ANR,这里主动收尾(API 35 的两参版本默认转发到这里) */
    @Override
    public void onTimeout(int startId) {
        SxjLog.d(this, "qa", "前台服务超时回收 startId=" + startId);
        hideOverlayNow();
        stopSelf();
    }

    private void stopIfIdle() {
        if (overlayView == null) stopSelf();
    }

    private void toast(String msg) {
        try {
            android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show();
        } catch (Throwable ignored) { }
    }

    /** 脱离前台但保留通知(终态状态卡继续可见) */
    private void stopForegroundDetach() {
        try {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(Service.STOP_FOREGROUND_DETACH);
            else stopForeground(false);
        } catch (Throwable ignored) { }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    /** 识别信息:通知/短信原文去重拼接,完整显示不省略(截断标题并入全文) */
    private static String fullInfo(JSONObject o, String acct, String merchant) {
        String raw = o.optString("body", "");
        java.util.List<String> parts = new java.util.ArrayList<String>();
        for (String p : raw.split("\n")) {
            p = p.trim();
            if (p.isEmpty()) continue;
            boolean dup = false;
            for (int i = 0; i < parts.size(); i++) {
                String q = parts.get(i);
                if (q.equals(p) || q.startsWith(p)) { dup = true; break; }
                if (p.startsWith(q)) { parts.set(i, p); dup = true; break; }
            }
            if (!dup) parts.add(p);
        }
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append(p);
        }
        if (sb.length() > 0) return sb.toString();
        if (!merchant.isEmpty()) return acct.isEmpty() ? merchant : acct + " · " + merchant;
        return acct;
    }

    /** App 调色板「--primary → --primary-dark」原值(与 index.html 12 单色主题表一致;--primary-dark=A 同系深档,浅色系深端=对比度派生) */
    private static int primaryDarkOf(int primary) {
        switch (primary) {
            case 0xFF153C46: return 0xFF0E2E36; // t1 青雀头戴
            case 0xFFEE781F: return 0xFFCA5E0D; // t2 金红(卡真值 #EE781F;深端=对比度派生)
            case 0xFF215A59: return 0xFF1B4A49; // t3 青绿
            case 0xFFED723F: return 0xFFCF4A13; // t4 凌霄(卡真值 #ED723F;深端=对比度派生)
            case 0xFFD80835: return 0xFFB1072B; // t5 石榴裙
            case 0xFFEDA01F: return 0xFF9C620A; // t6 桂黄(卡真值 #EDA01F;深端=对比度派生)
            case 0xFF014946: return 0xFF01322F; // t7 蒦绿
            case 0xFF8F3430: return 0xFF732926; // t8 綪红
            case 0xFF55767B: return 0xFF466165; // t9 太师青
            case 0xFFE9D1B5: return 0xFFBB7E36; // t10 血牙(卡真值 #E9D1B5;深端=对比度派生)
            case 0xFFF8C6B5: return 0xFFED5C2B; // t11 十样锦(卡真值 #F8C6B5;深端=对比度派生)
            case 0xFF564232: return 0xFF453528; // t12 煌色
            case 0xFF8EA2FF: return 0xFFA9B7FF; // 夜间固定色
            default: return mix(primary, Color.BLACK, 0.18f);                  // 未收录色:近似过渡
        }
    }

    /** 按 t 加权混合:t 为 c1 的权重(c1*t + c2*(1-t)) */
    private static int mix(int c1, int c2, float t) {
        float u = 1f - t;
        int a = Math.round(Color.alpha(c1) * t + Color.alpha(c2) * u);
        int r = Math.round(Color.red(c1) * t + Color.red(c2) * u);
        int g = Math.round(Color.green(c1) * t + Color.green(c2) * u);
        int b = Math.round(Color.blue(c1) * t + Color.blue(c2) * u);
        return Color.argb(a, r, g, b);
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onDestroy() {
        hideOverlayNow();
        super.onDestroy();
    }
}
