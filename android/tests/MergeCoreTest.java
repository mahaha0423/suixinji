import com.suixinji.app.MergeCore;
import com.suixinji.app.MergeCore.Det;
import com.suixinji.app.MergeCore.Event;
import com.suixinji.app.MergeCore.Outcome;

import java.util.ArrayList;
import java.util.List;

/** P3 同单归并探针(AC P3-1..10,含误杀四连/京东主路径/兜底链/后到升级) */
public class MergeCoreTest {
    static int pass = 0, fail = 0;

    static void ok(String name, boolean cond, String extra) {
        if (cond) { pass++; System.out.println("PASS " + name); }
        else { fail++; System.out.println("FAIL " + name + " " + (extra == null ? "" : extra)); }
    }

    static int recordCount(List<Event> evs) {
        int n = 0;
        for (Event e : evs) if (!e.winnerPkg.isEmpty()) n++;
        return n;
    }

    public static void main(String[] a) {
        // P3-1 主路径(用户京东案):三 App 同额 60s 内 → 1 笔记招商银行侧,来源链含三侧
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", false, "财付通", "cmb.pb", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1100, "18.90", false, "微信支付", "com.tencent.mm", ""));
            Outcome o3 = MergeCore.feed(evs, new Det(1200, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            ok("P3_1_JD_1_RECORD", "record".equals(o1.action) && evs.size() == 1 && recordCount(evs) == 1, o1.action + "/" + evs.size());
            ok("P3_1_JD_WINNER_BANK", "cmb.pb".equals(evs.get(0).winnerPkg), evs.get(0).winnerPkg);
            ok("P3_1_JD_SUPPRESS_X2", "suppress".equals(o2.action) && "suppress".equals(o3.action), o2.action + "/" + o3.action);
            ok("P3_1_CHAIN_3", evs.get(0).members.size() == 3, "" + evs.get(0).members.size());
        }
        // P3-2 兜底链:无银行→支付侧胜;仅商户侧→商户侧记
        {
            List<Event> evs = new ArrayList<Event>();
            MergeCore.feed(evs, new Det(1000, "18.90", false, "微信支付", "com.tencent.mm", ""));
            Outcome o = MergeCore.feed(evs, new Det(1100, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            ok("P3_2_NO_BANK_PAY_WINS", evs.size() == 1 && "com.tencent.mm".equals(evs.get(0).winnerPkg) && "suppress".equals(o.action), "");
            List<Event> evs2 = new ArrayList<Event>();
            Outcome o2 = MergeCore.feed(evs2, new Det(1000, "45.50", false, "肯德基", "com.kfc", ""));
            ok("P3_2_ONLY_MERCHANT", "record".equals(o2.action) && evs2.size() == 1 && "com.kfc".equals(evs2.get(0).winnerPkg), "");
        }
        // P3-3 误杀防护:同 App 同额两笔 → 2 笔不吞(配对 N=2)
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1010, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            ok("P3_3_SAME_APP_TWO", "record".equals(o1.action) && "record".equals(o2.action) && evs.size() == 2 && recordCount(evs) == 2, o1.action + "/" + o2.action + "/" + evs.size());
        }
        // P3-4 误杀防护:两人各转 18.9(对方名不同)→ 2 笔
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", true, "张三", "com.tencent.mm", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1005, "18.90", true, "李四", "com.tencent.mm", ""));
            ok("P3_4_TWO_PEOPLE", "record".equals(o1.action) && "record".equals(o2.action) && recordCount(evs) == 2, o1.action + "/" + o2.action + "/" + evs.size());
        }
        // P3-5 误杀防护:单号不同 → 2 笔
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", "T1001"));
            Outcome o2 = MergeCore.feed(evs, new Det(1005, "18.90", false, "京东商城", "com.jd.jrapp", "T1002"));
            ok("P3_5_DIFF_ORDERNO", "record".equals(o1.action) && "record".equals(o2.action) && recordCount(evs) == 2, o1.action + "/" + o2.action + "/" + evs.size());
            // 相同单号→归并为一笔,资金侧(银行)接管归属(不产生第二笔)
            List<Event> evs2 = new ArrayList<Event>();
            MergeCore.feed(evs2, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", "T2001"));
            Outcome ob = MergeCore.feed(evs2, new Det(1030, "18.90", false, "财付通", "cmb.pb", "T2001"));
            ok("P3_5_SAME_ORDERNO_MERGE", ("suppress".equals(ob.action) || "record".equals(ob.action)) && "cmb.pb".equals(evs2.get(0).winnerPkg) && recordCount(evs2) == 1, ob.action + "/" + evs2.size() + "/" + evs2.get(0).winnerPkg);
        }
        // P3-6 误杀防护:微信+支付宝同额(同角色不同单)→ 2 笔
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", false, "微信支付", "com.tencent.mm", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1005, "18.90", false, "支付宝", "com.eg.android.AlipayGphone", ""));
            ok("P3_6_SAME_ROLE_DIFF", "record".equals(o1.action) && "record".equals(o2.action) && recordCount(evs) == 2, o1.action + "/" + o2.action + "/" + evs.size());
        }
        // P3-7:超 60s 不归并
        {
            List<Event> evs = new ArrayList<Event>();
            MergeCore.feed(evs, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            Outcome o = MergeCore.feed(evs, new Det(1000 + MergeCore.WINDOW_MS + 1000, "18.90", false, "微信支付", "com.tencent.mm", ""));
            ok("P3_7_WINDOW", "record".equals(o.action) && recordCount(evs) == 2, o.action + "/" + evs.size());
        }
        // P3-8:抑制侧可分离(合并组留痕→分开记账补记)
        {
            List<Event> evs = new ArrayList<Event>();
            MergeCore.feed(evs, new Det(1000, "18.90", false, "财付通", "cmb.pb", ""));
            MergeCore.feed(evs, new Det(1100, "18.90", false, "微信支付", "com.tencent.mm", ""));
            MergeCore.feed(evs, new Det(1200, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            int suppressed = 0;
            for (Det m : evs.get(0).members.values()) if (!m.pkg.equals(evs.get(0).winnerPkg)) suppressed++;
            ok("P3_8_SUPPRESSED_RECOVERABLE", suppressed == 2 && evs.get(0).members.size() == 3, "" + suppressed);
        }
        // P3-9:同额一收一支不归并
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", true, "张三", "com.tencent.mm", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1005, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            ok("P3_9_IN_OUT_SEPARATE", "record".equals(o1.action) && "record".equals(o2.action) && recordCount(evs) == 2, o1.action + "/" + o2.action + "/" + evs.size());
        }
        // P3-10:后到资金侧升级不产生第二笔、状态卡单卡不多张(事件不增)
        {
            // 已入账后银行后到 → upgrade(归属升级,不新增)
            List<Event> evs = new ArrayList<Event>();
            MergeCore.feed(evs, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            evs.get(0).recorded = true;
            Outcome o = MergeCore.feed(evs, new Det(1030, "18.90", false, "财付通", "cmb.pb", ""));
            ok("P3_10_UPGRADE_NO_SECOND", "upgrade".equals(o.action) && evs.size() == 1 && "cmb.pb".equals(evs.get(0).winnerPkg) && "com.jd.jrapp".equals(o.replacedPkg), o.action + "/" + evs.size());
            // 待决时银行后到 → 顶替(旧侧拦回,仍只 1 笔)
            List<Event> evs2 = new ArrayList<Event>();
            MergeCore.feed(evs2, new Det(1000, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            Outcome o2 = MergeCore.feed(evs2, new Det(1030, "18.90", false, "财付通", "cmb.pb", ""));
            ok("P3_10_SWAP_NO_SECOND", "record".equals(o2.action) && evs2.size() == 1 && "cmb.pb".equals(evs2.get(0).winnerPkg) && "com.jd.jrapp".equals(o2.replacedPkg), o2.action + "/" + evs2.size());
        }

        // P3-1 口径加固:跨角色不比商家名(三侧非泛称异名仍归并 1 笔)
        {
            List<Event> evs = new ArrayList<Event>();
            Outcome o1 = MergeCore.feed(evs, new Det(1000, "18.90", false, "一网通支付", "cmb.pb", ""));
            Outcome o2 = MergeCore.feed(evs, new Det(1010, "18.90", false, "京东商城", "com.jd.jrapp", ""));
            Outcome o3 = MergeCore.feed(evs, new Det(1020, "18.90", false, "微信支付凭证", "com.tencent.mm", ""));
            ok("P3_1_CROSS_ROLE_NO_NAME_CMP", "record".equals(o1.action) && "suppress".equals(o2.action) && "suppress".equals(o3.action) && evs.size() == 1 && recordCount(evs) == 1, o1.action + "/" + o2.action + "/" + o3.action);
            ok("P3_1_WINNER_BANK_BY_ROLE", "cmb.pb".equals(evs.get(0).winnerPkg), evs.get(0).winnerPkg);
        }

        System.out.println("== " + pass + " pass, " + fail + " fail ==");
        if (fail > 0) System.exit(1);
    }
}
