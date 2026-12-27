import com.suixinji.app.DedupGate;

/** L6 同文去重上限(拍板 key 区分)三态探针 */
public class DedupGateTest {
    static int pass = 0, fail = 0;
    static void ok(String n, boolean c, String x) {
        if (c) { pass++; System.out.println("PASS " + n); }
        else { fail++; System.out.println("FAIL " + n + " " + x); }
    }

    public static void main(String[] a) {
        ok("L6_DIFF_KEY_SAME_TEXT_RECORD", DedupGate.decide("k1", "s", 100, "k2", "s", 90, 4000) == DedupGate.RECORD, "不同 key 同文=真实两笔全记");
        ok("L6_SAME_KEY_SUPPRESS", DedupGate.decide("k1", "s", 100, "k1", "s", 90, 4000) == DedupGate.SUPPRESS_KEY, "同 key 同文=重推抑制");
        ok("L6_SAME_KEY_DIFF_TEXT_RECORD", DedupGate.decide("k1", "s2", 100, "k1", "s", 90, 4000) == DedupGate.RECORD, "同 key 异文=新内容全记");
        ok("L6_FALLBACK_WINDOW_SUPPRESS", DedupGate.decide(null, "s", 100, "k1", "s", 90, 4000) == DedupGate.SUPPRESS_FALLBACK, "无 key 窗内同文=退守抑制(留痕可分开记账)");
        ok("L6_FALLBACK_EMPTY_KEY", DedupGate.decide("", "s", 100, "k1", "s", 90, 4000) == DedupGate.SUPPRESS_FALLBACK, "空 key 同 fallback");
        ok("L6_FALLBACK_OUT_WINDOW_RECORD", DedupGate.decide(null, "s", 9000, "k1", "s", 100, 4000) == DedupGate.RECORD, "无 key 超窗同文=全记");
        ok("L6_FALLBACK_DIFF_TEXT_RECORD", DedupGate.decide(null, "s2", 100, "k1", "s", 90, 4000) == DedupGate.RECORD, "无 key 异文=全记");
        System.out.println("== " + pass + " pass, " + fail + " fail ==");
        if (fail > 0) System.exit(1);
    }
}
