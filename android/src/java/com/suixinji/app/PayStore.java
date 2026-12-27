package com.suixinji.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** 识别结果缓存 + 推送给界面 */
public class PayStore {
    private static final String SP = "pay_cache";
    private static final String KEY = "detected_pays";
    private static final long MIN_GAP_MS = 4000;
    private static long lastAt = 0;
    private static String lastSig = "";
    private static String lastKey = "";

    public static void record(Context ctx, String amount, String merchant, String pkg, String source, String dir, String body, String nkey) {
        long now = System.currentTimeMillis();
        // L6(拍板 key 区分):签名含正文摘要;key 可靠=同 key 同文重推抑制/不同 key 同文全记;
        // key 不可靠退守 4s 窗同文抑制,被抑制侧留痕可分开记账(接 A1 链)并报回
        String sig = amount + "|" + pkg + "|" + (body == null ? "" : body.hashCode());
        synchronized (PayStore.class) {
            int d = DedupGate.decide(nkey, sig, now, lastKey, lastSig, lastAt, MIN_GAP_MS);
            if (d != DedupGate.RECORD) {
                if (d == DedupGate.SUPPRESS_FALLBACK) {
                    logFallbackMerge(ctx, amount, merchant, pkg, source, dir, body, now);
                    SxjLog.d(ctx, "store", "同文 4s 窗抑制(无 key) ts=" + now + " 已留痕可分开记账");
                } else {
                    SxjLog.d(ctx, "store", "同 key 重推抑制 ts=" + now);
                }
                return;
            }
            lastAt = now;
            lastSig = sig;
            lastKey = (nkey == null ? "" : nkey);
        }
        try {
            JSONObject o = new JSONObject();
            o.put("amount", amount);
            o.put("merchant", merchant == null ? "" : merchant);
            o.put("pkg", pkg == null ? "" : pkg);
            o.put("source", source);
            o.put("dir", dir == null ? "out" : dir);
            o.put("body", body == null ? "" : (body.length() > 300 ? body.substring(0, 300) : body));
            o.put("ts", now);
            /* B 批:识别推断账户名随 payload 落一次(三级取用①级来源;此前仅悬浮窗展示) */
            o.put("acctOf", acctOf(o));

            // P3:同单归并判定——胜出侧入账,余侧抑制留痕(异常不阻断入账)
            MergeCore.Det det = new MergeCore.Det(now, amount, "in".equals(dir), merchant, pkg, TxnParser.orderOf(body));
            if (!mergeGate(ctx, det, o)) return;

            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            List<String> list = new ArrayList<String>();
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
            list.add(o.toString());
            while (list.size() > 50) list.remove(0);
            sp.edit().putString(KEY, new JSONArray(list).toString()).apply();
            SxjLog.d(ctx, "store", "识别入缓存 " + ("in".equals(dir) ? "入账" : "支出") + " ¥" + amount + " src=" + source);

            MainActivity inst = MainActivity.getInstance();
            if (inst != null && MainActivity.foreground) {
                // 应用内:直接入账(网页内轻提示「已记入」),不弹任何窗
                inst.pushQuickSave(o.toString());
                markEventRecorded(ctx, now);
            } else {
                // 不在应用内:悬浮窗 + 通知栏双通道,10 秒未操作自动记账
                QuickActionService.submit(ctx, o.toString());
            }
        } catch (Exception e) {
            SxjLog.e(ctx, "store", "识别入缓存失败", e);
        }
    }

    /** 通知栏「忽略」后标记该笔已处理,应用内不再弹 */
    public static void markHandled(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString("handled", "[]"));
            arr.put(ts);
            while (arr.length() > 50) arr.remove(0);
            sp.edit().putString("handled", arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    // ---------- 快速记账决策:✓ 记账 / ✕ 忽略 / 10 秒自动记账,三入口共用,幂等防重复 ----------
    /** 记录一笔识别的最终去向,同一 ts 只生效一次;返回本次是否真正做出决策 */
    public static synchronized boolean decide(Context ctx, long ts, String action, String json) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray done = new JSONArray(sp.getString("decided", "[]"));
            for (int i = 0; i < done.length(); i++) if (done.getLong(i) == ts) return true; // 已决策过,结果已生效
            // P3:被归并抑制的识别不入账——状态卡「疑似同单已合并」,识别日志可「分开记账」
            if (isSuppressed(ctx, ts)) {
                logDetect(ctx, "auto", "同单归并", "ts=" + ts, null, "疑似同单已合并:并入保留侧,可识别日志「分开记账」");
                if (json != null && !json.isEmpty()) {
                    try { DetectNotify.showDone(ctx, json, DetectNotify.autoReqCode(ts), "疑似同单已合并"); } catch (Throwable ignored) { }
                }
                return true;
            }
            done.put(ts);
            while (done.length() > 60) done.remove(0);
            sp.edit().putString("decided", done.toString()).apply();

            if ("ignore".equals(action)) {
                markHandled(ctx, ts);
                return true;
            }
            // save:以调用方携带的 json 为准(识别缓存仅兜底),写入补录队列并唤醒网页入账;网页按 detTs 去重
            String j = (json != null && !json.isEmpty()) ? json : findJson(ctx, ts);
            if (j == null) {
                logDetect(ctx, "auto", "自动记账", "ts=" + ts, null, "自动记账失败:未取到识别内容");
                return false;
            }
            queueSaveJson(ctx, ts, j);
            markEventRecorded(ctx, ts);
            MainActivity inst = MainActivity.getInstance();
            if (inst != null) {
                inst.pushQuickSave(j);
                inst.pullNow();
            }
            logDetect(ctx, "auto", "自动记账", j, null, "10 秒自动记账:已入补录队列");
            SxjLog.d(ctx, "store", "自动记账入队 ts=" + ts);
            return true;
        } catch (Exception e) {
            SxjLog.e(ctx, "store", "自动记账失败 ts=" + ts, e);
            return false;
        }
    }

    /** 网页「点开核对填表」时认领该笔并取消 10 秒自动记账,交由用户手动保存 */
    public static synchronized void claim(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray done = new JSONArray(sp.getString("decided", "[]"));
            for (int i = 0; i < done.length(); i++) if (done.getLong(i) == ts) return;
            done.put(ts);
            while (done.length() > 60) done.remove(0);
            sp.edit().putString("decided", done.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** 按 ts 取回识别缓存里的原始 JSON */
    public static String findJson(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (o.optLong("ts", 0) == ts) return o.toString();
            }
        } catch (Exception ignored) { }
        return null;
    }

    /** 识别到的账户/渠道:优先卡号尾号,其次支付渠道/银行,最后来源 */
    public static String acctOf(JSONObject o) {
        String body = o.optString("body", "");
        String acct = o.optString("acct", "");
        if (acct.isEmpty()) {
            java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("(?:尾号|卡号|账户|账号)[×xX*]?\\s*(\\d{3,6})").matcher(body);
            if (m.find()) acct = "尾号" + m.group(1);
        }
        if (acct.isEmpty()) {
            String pkg = o.optString("pkg", "");
            String p = pkg.toLowerCase();
            if (p.contains("tencent.mm")) acct = "微信";
            else if (p.contains("alipay")) acct = "支付宝";
            else if (p.contains("unionpay")) acct = "云闪付";
            else if (p.contains("cmb")) acct = "招商银行";
            else if (p.contains("icbc")) acct = "工商银行";
            else if (p.contains("chinamworld")) acct = "建设银行";
            else if (p.contains("bankabc")) acct = "农业银行";
            else if (p.contains("bankcomm")) acct = "交通银行";
            else if (pkg.equals("sms")) acct = "银行短信";
        }
        if (acct.isEmpty()) acct = o.optString("source", "自动识别");
        return acct;
    }

    /** 供网页拉取:过滤掉已处理(已忽略)的记录 */
    public static String getPending(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray handled = new JSONArray(sp.getString("handled", "[]"));
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            JSONArray out = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long ts = o.optLong("ts", 0);
                boolean hit = false;
                for (int j = 0; j < handled.length(); j++) {
                    if (handled.getLong(j) == ts) { hit = true; break; }
                }
                if (!hit) out.put(o);
            }
            return out.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    /** 待入账队列:直接存识别原文,网页拉取即入账(不依赖识别缓存,进程被杀/重启也不丢) */
    private static void queueSaveJson(Context ctx, long ts, String json) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString("queued_json", "[]"));
            arr.put(new JSONObject(json));
            // H5:队列满淘汰最旧必须留痕并提示,不能静默丢账
            int evicted = 0;
            while (arr.length() > 50) { arr.remove(0); evicted++; }
            if (evicted > 0) {
                SxjLog.d(ctx, "store", "补录队列已满(50 条),最早 " + evicted + " 条自动记账被淘汰");
                logDetect(ctx, "auto", "补录队列", "队列已满", null, "最早 " + evicted + " 条被淘汰,请尽快打开随心记补录");
                DetectNotify.alert(ctx, "补录队列已满,最早 " + evicted + " 条自动记账被淘汰,请尽快打开随心记补录");
            }
            sp.edit().putString("queued_json", arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    // ---------- P3 跨应用同单归并:状态持久化与执行(核心判定在 MergeCore,纯逻辑 JVM 可测) ----------
    private static final String MS_KEY = "merge_state";        // 事件流
    private static final String MSUP_KEY = "merge_suppressed"; // 被抑制 ts(decide 拦回)
    private static final String MLOG_KEY = "merge_log";        // 合并组日志(分开记账用)

    private static List<MergeCore.Event> loadEvents(SharedPreferences sp) {
        List<MergeCore.Event> out = new ArrayList<MergeCore.Event>();
        try {
            JSONArray arr = new JSONArray(sp.getString(MS_KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject e = arr.getJSONObject(i);
                MergeCore.Event ev = new MergeCore.Event();
                ev.firstTs = e.optLong("firstTs", 0);
                ev.amount = e.optString("amount", "");
                ev.in = e.optBoolean("in", false);
                ev.winnerPkg = e.optString("winnerPkg", "");
                ev.recorded = e.optBoolean("recorded", false);
                JSONObject ms = e.optJSONObject("members");
                if (ms != null) {
                    Iterator<String> it = ms.keys();
                    while (it.hasNext()) {
                        String p = it.next();
                        JSONObject m = ms.getJSONObject(p);
                        ev.members.put(p, new MergeCore.Det(m.optLong("ts", 0), ev.amount, ev.in,
                            m.optString("merchant", ""), p, m.optString("orderNo", "")));
                    }
                }
                out.add(ev);
            }
        } catch (Exception ignored) { }
        return out;
    }

    private static void saveEvents(SharedPreferences sp, List<MergeCore.Event> events) {
        try {
            long now = System.currentTimeMillis();
            JSONArray arr = new JSONArray();
            for (MergeCore.Event e : events) {
                if (now - e.firstTs > 120000L) continue; // 状态窗 2 倍归并窗,防无限增长
                JSONObject o = new JSONObject();
                o.put("firstTs", e.firstTs); o.put("amount", e.amount); o.put("in", e.in);
                o.put("winnerPkg", e.winnerPkg); o.put("recorded", e.recorded);
                JSONObject ms = new JSONObject();
                Iterator<String> mk = e.members.keySet().iterator();
                while (mk.hasNext()) {
                    String p = mk.next();
                    MergeCore.Det m = e.members.get(p);
                    JSONObject mj = new JSONObject();
                    mj.put("ts", m.ts); mj.put("merchant", m.merchant); mj.put("orderNo", m.orderNo);
                    ms.put(p, mj);
                }
                o.put("members", ms);
                arr.put(o);
            }
            sp.edit().putString(MS_KEY, arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** 归并判定:返回 true=本条继续入账;false=已按抑制/升级处理 */
    private static boolean mergeGate(Context ctx, MergeCore.Det d, JSONObject o) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            List<MergeCore.Event> events = loadEvents(sp);
            MergeCore.Outcome out = MergeCore.feed(events, d);
            saveEvents(sp, events);

            if ("record".equals(out.action)) {
                if (!out.replacedPkg.isEmpty()) {
                    // 顶替旧胜出侧(仍待决):旧侧 decide 拦回,状态卡改「疑似同单已合并」
                    MergeCore.Det old = out.event.members.get(out.replacedPkg);
                    if (old != null && old.ts != d.ts) {
                        markSuppressed(ctx, old.ts);
                        logMerge(ctx, old, out, findJson(ctx, old.ts));
                    }
                }
                return true;
            }
            markSuppressed(ctx, d.ts);
            logMerge(ctx, d, out, o.toString());
            if ("upgrade".equals(out.action)) {
                MergeCore.Det old = out.event.members.get(out.replacedPkg);
                pushUpgrade(ctx, old == null ? 0 : old.ts, d, out);
                SxjLog.d(ctx, "merge", "同单升级归属 ¥" + d.amount + " → " + d.pkg + "(不新增第二笔)");
            } else {
                SxjLog.d(ctx, "merge", "疑似同单已合并 ¥" + d.amount + " pkg=" + d.pkg + " →保留 " + out.winnerPkg);
            }
            try { DetectNotify.showDone(ctx, o.toString(), DetectNotify.autoReqCode(d.ts), "疑似同单已合并"); } catch (Throwable ignored) { }
            return false;
        } catch (Exception e) {
            SxjLog.e(ctx, "merge", "归并判定异常,放行入账", e);
            return true;
        }
    }

    private static void markSuppressed(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MSUP_KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) if (arr.getLong(i) == ts) return;
            arr.put(ts);
            while (arr.length() > 60) arr.remove(0);
            sp.edit().putString(MSUP_KEY, arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    private static void unmarkSuppressed(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MSUP_KEY, "[]"));
            JSONArray keep = new JSONArray();
            for (int i = 0; i < arr.length(); i++) if (arr.getLong(i) != ts) keep.put(arr.getLong(i));
            sp.edit().putString(MSUP_KEY, keep.toString()).apply();
        } catch (Exception ignored) { }
    }

    private static boolean isSuppressed(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MSUP_KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) if (arr.getLong(i) == ts) return true;
        } catch (Exception ignored) { }
        return false;
    }

    /** 胜出侧真正入账后标记事件已记录(供后到升级/顶替判定) */
    static void markEventRecorded(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            List<MergeCore.Event> events = loadEvents(sp);
            boolean hit = false;
            for (MergeCore.Event e : events) {
                for (MergeCore.Det m : e.members.values()) {
                    if (m.ts == ts) { e.recorded = true; hit = true; }
                }
            }
            if (hit) saveEvents(sp, events);
        } catch (Exception ignored) { }
    }

    /** 合并组留痕 id(通知「分开记账」动作与日志同源) */
    public static String mergeIdOf(long ts, String pkg) {
        return "m" + ts + "_" + Math.abs((pkg == null ? "" : pkg).hashCode());
    }

    /** L6 fallback:同文被抑制侧留痕,识别日志「分开记账」可补记(接 A1 链)并报回 */
    private static void logFallbackMerge(Context ctx, String amount, String merchant, String pkg, String source, String dir, String body, long ts) {
        try {
            JSONObject o = new JSONObject();
            o.put("amount", amount);
            o.put("merchant", merchant == null ? "" : merchant);
            o.put("pkg", pkg == null ? "" : pkg);
            o.put("source", source);
            o.put("dir", dir == null ? "out" : dir);
            o.put("body", body == null ? "" : (body.length() > 300 ? body.substring(0, 300) : body));
            o.put("ts", ts);
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MLOG_KEY, "[]"));
            JSONObject g = new JSONObject();
            g.put("id", mergeIdOf(ts, pkg == null ? "" : pkg));
            g.put("ts", ts);
            g.put("amount", amount);
            g.put("dir", dir == null ? "out" : dir);
            g.put("kept", "同文去重");
            g.put("merged", pkg == null ? "" : pkg);
            g.put("mergedTs", ts);
            g.put("json", o.toString());
            g.put("separated", false);
            arr.put(g);
            while (arr.length() > 30) arr.remove(0);
            sp.edit().putString(MLOG_KEY, arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** 合并组留痕(每个被/顶替侧一条,分开记账用) */
    private static void logMerge(Context ctx, MergeCore.Det d, MergeCore.Outcome out, String json) {
        try {
            if (json == null || json.isEmpty()) return;
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MLOG_KEY, "[]"));
            JSONObject g = new JSONObject();
            g.put("id", mergeIdOf(d.ts, d.pkg));
            g.put("ts", d.ts);
            g.put("amount", d.amount);
            g.put("dir", d.in ? "in" : "out");
            g.put("kept", out.winnerPkg);
            g.put("merged", d.pkg);
            g.put("mergedTs", d.ts);
            g.put("json", json);
            g.put("separated", false);
            arr.put(g);
            while (arr.length() > 30) arr.remove(0);
            sp.edit().putString(MLOG_KEY, arr.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** 后到升级:原记录升级资金侧归属+补来源链(不产生第二笔) */
    private static void pushUpgrade(Context ctx, long oldTs, MergeCore.Det d, MergeCore.Outcome out) {
        try {
            MainActivity inst = MainActivity.getInstance();
            if (inst == null || oldTs == 0) return;
            JSONObject u = new JSONObject();
            u.put("ts", oldTs);
            u.put("srcPkg", d.pkg);
            JSONArray chain = new JSONArray();
            for (String p : out.event.members.keySet()) chain.put(p);
            u.put("chain", chain);
            inst.pushMergeUpgrade(u.toString());
        } catch (Exception ignored) { }
    }

    /** A1:补记笔被撤销/删除后重开「分开记账」——分离标记回置可重补(重复补记由 web detTs 去重兜底) */
    public static void reopenMerge(Context ctx, long ts) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MLOG_KEY, "[]"));
            boolean hit = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject g = arr.getJSONObject(i);
                if (g.optLong("mergedTs", 0) == ts && g.optBoolean("separated")) {
                    g.put("separated", false);
                    hit = true;
                }
            }
            if (hit) {
                sp.edit().putString(MLOG_KEY, arr.toString()).apply();
                SxjLog.d(ctx, "merge", "补记笔已撤销/删除,分开记账可重补 ts=" + ts);
            }
        } catch (Exception ignored) { }
    }

    /** 合并组日志(网页识别日志「分开记账」用) */
    public static String getMergeGroups(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            return sp.getString(MLOG_KEY, "[]");
        } catch (Exception e) { return "[]"; }
    }

    /** 分开记账:被抑制侧补记独立一笔,状态卡单卡更新「已处理」 */
    public static boolean separateMerge(Context ctx, String id) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(MLOG_KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject g = arr.getJSONObject(i);
                if (!id.equals(g.optString("id")) || g.optBoolean("separated")) continue;
                String json = g.optString("json", "");
                long ts = g.optLong("mergedTs", 0);
                if (json.isEmpty() || ts == 0) return false;
                g.put("separated", true);
                sp.edit().putString(MLOG_KEY, arr.toString()).apply();
                unmarkSuppressed(ctx, ts);
                queueSaveJson(ctx, ts, json);
                MainActivity inst = MainActivity.getInstance();
                if (inst != null) { inst.pushQuickSave(json); inst.pullNow(); }
                try { DetectNotify.showDone(ctx, json, DetectNotify.autoReqCode(ts), "已处理"); } catch (Throwable ignored) { }
                logDetect(ctx, "auto", "同单归并", json, null, "已「分开记账」补记独立一笔");
                SxjLog.d(ctx, "merge", "分开记账 ts=" + ts);
                return true;
            }
        } catch (Exception ignored) { }
        return false;
    }

    private static boolean containsTs(JSONArray arr, long ts) {
        for (int i = 0; i < arr.length(); i++) {
            try { if (arr.getLong(i) == ts) return true; } catch (Exception ignored) { }
        }
        return false;
    }

    /** 供网页拉取:过滤掉已处理(已忽略)的记录;兼容旧版 ts 引用队列 */
    public static String getQueued(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray handled = new JSONArray(sp.getString("handled", "[]"));
            JSONArray out = new JSONArray();
            JSONArray qj = new JSONArray(sp.getString("queued_json", "[]"));
            for (int i = 0; i < qj.length(); i++) {
                JSONObject o = qj.getJSONObject(i);
                if (!containsTs(handled, o.optLong("ts", 0))) out.put(o);
            }
            JSONArray queued = new JSONArray(sp.getString("queued", "[]"));
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long ts = o.optLong("ts", 0);
                boolean dup = false;
                for (int j = 0; j < out.length(); j++) {
                    if (out.getJSONObject(j).optLong("ts", 0) == ts) { dup = true; break; }
                }
                if (!dup && containsTs(queued, ts) && !containsTs(handled, ts)) out.put(o);
            }
            return out.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    // ---------- 诊断日志:最近的识别尝试(含未解析的疑似交易),定位「没识别到」的原因 ----------
    private static final String LOG_KEY = "detect_log";
    private static long logAt = 0;
    private static String logSig = "";

    public static void logDetect(Context ctx, String pkg, String src, String text, String amount, String note) {
        long now = System.currentTimeMillis();
        String sig = pkg + "|" + amount + "|" + note;
        synchronized (PayStore.class) {
            // 同一页面/通知的重复事件4秒内只记一条,避免刷屏
            if (now - logAt < 4000 && sig.equals(logSig)) return;
            logAt = now;
            logSig = sig;
        }
        try {
            JSONObject o = new JSONObject();
            o.put("ts", now);
            o.put("pkg", pkg == null ? "" : pkg);
            o.put("src", src == null ? "" : src);
            String t = text == null ? "" : text.replace('\n', ' ');
            o.put("text", t.length() > 120 ? t.substring(0, 120) : t);
            /* 正文回采①:body 存档挂识别日志(300 字符轮转截断,仅本地,随后续关键词框架迭代) */
            o.put("body", t.length() > 300 ? t.substring(0, 300) : t);
            o.put("amount", amount == null ? "" : amount);
            o.put("note", note == null ? "" : note);
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            List<String> list = new ArrayList<String>();
            JSONArray arr = new JSONArray(sp.getString(LOG_KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
            list.add(o.toString());
            while (list.size() > 30) list.remove(0);
            sp.edit().putString(LOG_KEY, new JSONArray(list).toString()).apply();
        } catch (Exception ignored) { }
    }

    /** 诊断日志(新的在前) */
    public static String getDetectLog(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(LOG_KEY, "[]"));
            JSONArray out = new JSONArray();
            for (int i = arr.length() - 1; i >= 0; i--) out.put(arr.getJSONObject(i));
            return out.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    public static void clearDetectLog(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE);
            sp.edit().putString(LOG_KEY, "[]").apply();
        } catch (Exception ignored) { }
    }
}
