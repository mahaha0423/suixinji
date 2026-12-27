package com.suixinji.app;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * P3 跨应用同单归并核心(纯逻辑,JVM 可测;PayStore 负责状态持久化与执行)。
 *
 * 语义(产品处置方案定稿):
 *  - 分组:60s 窗内同额同向成组;
 *  - 强判据:单号不同→不同单(相同→归并)、商家/对方名不同→不归并、同角色不同 pkg→不同单,跨角色可归并;
 *  - 多笔配对:组内按 pkg 分桶,N=各桶条数最大值=真实交易数,无单号按到达序第 k 条归第 k 事件(宁多记勿误杀);
 *  - 择优:银行>支付>商户,胜出侧入账,余侧抑制;后到升级不产生第二笔;
 *  - 兜底:无银行→支付侧;仅商户侧→商户侧记。
 */
public final class MergeCore {
    public static final long WINDOW_MS = 60000L;

    /** 一次识别(通知/短信) */
    public static final class Det {
        public long ts;
        public String amount = "";
        public boolean in;
        public String merchant = "";
        public String pkg = "";
        public String orderNo = "";
        public Det() {}
        public Det(long ts, String amount, boolean in, String merchant, String pkg, String orderNo) {
            this.ts = ts;
            this.amount = amount == null ? "" : amount;
            this.in = in;
            this.merchant = merchant == null ? "" : merchant;
            this.pkg = pkg == null ? "" : pkg;
            this.orderNo = orderNo == null ? "" : orderNo;
        }
    }

    /** 一笔真实交易事件:成员按 pkg 至多一条(多笔按桶位配对) */
    public static final class Event {
        public long firstTs;
        public String amount = "";
        public boolean in;
        public Map<String, Det> members = new LinkedHashMap<String, Det>();
        public String winnerPkg = "";
        public boolean recorded = false;
    }

    /** 处置:record=本条入账;suppress=并入既有事件;upgrade=后到高优先侧接管归属(不产生第二笔) */
    public static final class Outcome {
        public String action = "record";
        public Event event;
        public String winnerPkg = "";
        public String replacedPkg = ""; // 被顶替/被升级的原胜出侧
    }

    private static final String[] BANK_HINTS = {
        "cmb.pb", "icbc", "ccb", "abc", "boc", "spdb", "cib", "citic", "cmbc", "psbc", "ceb", "pingan", "cmbchina", "bank"
    };
    private static final String[] PAY_PKGS = {
        "com.tencent.mm", "com.eg.android.AlipayGphone", "com.unionpay", "com.tencent.mobileqq"
    };

    /** pkg 角色:bank(资金出口) > pay(支付通道) > merchant(商户订单) */
    public static String roleOf(String pkg) {
        String p = pkg == null ? "" : pkg.toLowerCase();
        for (String b : BANK_HINTS) if (p.contains(b)) return "bank";
        for (String q : PAY_PKGS) if (p.equals(q.toLowerCase())) return "pay";
        return "merchant";
    }

    public static int roleRank(String pkg) {
        String r = roleOf(pkg);
        return "bank".equals(r) ? 3 : "pay".equals(r) ? 2 : 1;
    }

    // 泛称渠道名不参与商家对比(空/泛称视为可归并)
    private static final String[] GENERIC = {
        "微信支付", "微信", "支付宝", "云闪付", "财付通", "快捷支付", "银行", "信用卡", "储蓄卡",
        "支付", "转账", "付款", "京东支付", "美团支付", "抖音支付", "拼多多支付"
    };

    static boolean nameCompat(String a, String b) {
        String x = a == null ? "" : a.trim(), y = b == null ? "" : b.trim();
        if (x.isEmpty() || y.isEmpty()) return true;
        for (String g : GENERIC) if (x.equals(g) || y.equals(g)) return true;
        return x.equals(y);
    }

    /**
     * 强判据:是否同一笔真实交易。
     * 口径(拍板):单号最硬(不同→不同单);商家名只在同角色分桶内比较(如两条银行/同 App 通知);
     * 跨角色不比商家名(胜出侧商家为准)——否则京东案三侧异名会被拆成三笔。
     */
    public static boolean sameOrder(Det a, Det b) {
        if (!a.amount.equals(b.amount) || a.in != b.in) return false;
        if (Math.abs(a.ts - b.ts) > WINDOW_MS) return false;
        if (!a.orderNo.isEmpty() && !b.orderNo.isEmpty()) return a.orderNo.equals(b.orderNo); // 单号最硬
        String ra = roleOf(a.pkg), rb = roleOf(b.pkg);
        if (ra.equals(rb)) {
            // 同角色:不同 pkg 默认不同单;同 pkg 比商家名(P3-3/4 误杀防护)
            if (!a.pkg.equals(b.pkg)) return false;
            return nameCompat(a.merchant, b.merchant);
        }
        return true; // 跨角色:不比商家名,可归并
    }

    /** 事件可并入:D 与事件全部成员强判据同单 */
    public static boolean compatible(Event e, Det d) {
        for (Det m : e.members.values()) if (!sameOrder(m, d)) return false;
        return true;
    }

    /**
     * 归并主入口:喂一条识别进事件流,返回处置(事件流由调用方持有/持久化)。
     * 多笔配对:同 pkg 桶第 k 条归第 k 事件;有单号按单号配对。
     */
    public static Outcome feed(List<Event> events, Det d) {
        Outcome out = new Outcome();
        Event target = null;
        // 1) 单号配对
        if (!d.orderNo.isEmpty()) {
            for (Event e : events) {
                if (!compatible(e, d)) continue;
                for (Det m : e.members.values()) {
                    if (d.orderNo.equals(m.orderNo)) { target = e; break; }
                }
                if (target != null) break;
            }
        }
        // 2) 无单号命中:pkg 桶到达序第 k 条归第 k 事件
        if (target == null) {
            int k = 1;
            for (Event e : events) if (e.members.containsKey(d.pkg)) k++;
            while (events.size() < k) {
                Event e = new Event();
                e.firstTs = d.ts;
                e.amount = d.amount;
                e.in = d.in;
                events.add(e);
            }
            target = events.get(k - 1);
            if (!target.members.isEmpty() && !compatible(target, d)) {
                // 目标事件强判据不同单(如两人各转同额)→另开事件,宁多记勿误杀
                target = new Event();
                target.firstTs = d.ts;
                target.amount = d.amount;
                target.in = d.in;
                events.add(target);
            }
        }
        out.event = target;
        target.members.put(d.pkg, d);

        if (target.winnerPkg.isEmpty()) {
            target.winnerPkg = d.pkg;
            out.action = "record";
            out.winnerPkg = d.pkg;
            return out;
        }
        int dr = roleRank(d.pkg), wr = roleRank(target.winnerPkg);
        if (dr > wr) {
            out.replacedPkg = target.winnerPkg;
            out.winnerPkg = d.pkg;
            out.action = target.recorded ? "upgrade" : "record"; // 已入账→升级归属;待决→顶替
            target.winnerPkg = d.pkg;
            return out;
        }
        out.action = "suppress"; // 余侧抑制(含同优先后到/重复投递)
        out.winnerPkg = target.winnerPkg;
        return out;
    }
}
