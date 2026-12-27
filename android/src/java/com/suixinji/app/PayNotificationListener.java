package com.suixinji.app;

import android.app.Notification;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.HashSet;
import java.util.Set;

/**
 * 通知监听:微信/支付宝/云闪付/QQ钱包及各银行 App 的支付通知自动识别。
 * 白名单应用直接解析;其他应用按内容兜底(含交易语义词+金额才收),
 * 避免漏掉未收录的银行/支付应用;识别失败但像交易的记入诊断日志。
 * 解析与入库放到后台线程,避免通知回调在主线程耗时导致卡顿/无响应。
 */
public class PayNotificationListener extends NotificationListenerService {
    public static volatile boolean isBound = false;

    private static final String SELF = "com.suixinji.app";

    private HandlerThread worker;
    private Handler handler;

    private static final Set<String> PAY_PKGS = new HashSet<String>();
    static {
        // 支付渠道
        PAY_PKGS.add("com.tencent.mm");              // 微信
        PAY_PKGS.add("com.eg.android.AlipayGplus");  // 支付宝
        PAY_PKGS.add("com.unionpay");                // 云闪付
        PAY_PKGS.add("com.tencent.mobileqq");        // QQ钱包
        // 常见银行 App(其他银行由内容兜底覆盖)
        PAY_PKGS.add("com.cmb.pb");                  // 招商银行
        PAY_PKGS.add("com.icbc");                    // 中国工商银行
        PAY_PKGS.add("com.chinamworld.main");        // 中国建设银行
        PAY_PKGS.add("com.android.bankabc");         // 中国农业银行
        PAY_PKGS.add("com.bankcomm.BankComm");       // 交通银行
    }

    @Override
    public void onListenerConnected() {
        isBound = true;
        worker = new HandlerThread("sxj-detect");
        worker.start();
        handler = new Handler(worker.getLooper());
        SxjLog.d(getApplicationContext(), "detect", "通知监听已连接");
        super.onListenerConnected();
    }

    @Override
    public void onListenerDisconnected() {
        isBound = false;
        if (worker != null) { worker.quitSafely(); worker = null; handler = null; }
        SxjLog.d(getApplicationContext(), "detect", "通知监听断开");
        super.onListenerDisconnected();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        final StatusBarNotification f = sbn;
        if (handler != null) {
            handler.post(new Runnable() {
                @Override public void run() { handle(f); }
            });
        } else {
            handle(sbn);
        }
    }

    private void handle(StatusBarNotification sbn) {
        try {
            if (sbn == null) return;
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(SELF)) return;
            Notification n = sbn.getNotification();
            if (n == null) return;
            Bundle extras = n.extras;
            if (extras == null) return;

            String title = str(extras.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(extras.getCharSequence(Notification.EXTRA_TEXT));
            String big = str(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
            String sub = str(extras.getCharSequence(Notification.EXTRA_SUB_TEXT));
            String all = nullSafe(title) + "\n" + nullSafe(text) + "\n" + nullSafe(big) + "\n" + nullSafe(sub);

            boolean trusted = PAY_PKGS.contains(pkg);
            TxnParser.Result r = TxnParser.parse(all, !trusted);
            if (r == null) {
                // 像交易却没解析出金额:记日志帮用户定位解析缺口;普通聊天/广告不记,避免刷屏
                if (TxnParser.hasTxnSignal(all)) {
                    PayStore.logDetect(getApplicationContext(), pkg, "notify", all, null, "疑似交易但未解析");
                    SxjLog.d(getApplicationContext(), "detect", "疑似交易但未解析 pkg=" + pkg);
                }
                return;
            }
            String merchant = r.merchant;
            // P1 残渣阻断:「交易提醒」类通知标题不进 merchant(无商家留空)
            if (merchant.isEmpty() && title != null && !title.trim().isEmpty()
                && !TxnParser.isTitleResidue(title)) merchant = title.trim();
            PayStore.record(getApplicationContext(), r.amount, merchant, pkg, "notify", r.dir, all, sbn.getKey());
            PayStore.logDetect(getApplicationContext(), pkg, "notify", all, r.amount,
                ("in".equals(r.dir) ? "入账 " : "支出 ") + r.amount + " · 已入识别缓存");
            SxjLog.d(getApplicationContext(), "detect", "识别 pkg=" + pkg + " "
                + ("in".equals(r.dir) ? "入账" : "支出") + " ¥" + r.amount);
        } catch (Throwable t) {
            SxjLog.e(getApplicationContext(), "detect", "通知解析出错", t);
        }
    }

    private static String str(CharSequence cs) { return cs == null ? null : cs.toString(); }
    private static String nullSafe(String s) { return s == null ? "" : s; }
}
