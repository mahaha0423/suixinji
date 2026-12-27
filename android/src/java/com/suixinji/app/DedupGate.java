package com.suixinji.app;

/**
 * L6 同文去重上限(拍板 key 区分):纯判定,JVM 可测;持久化/留痕在 PayStore。
 * 语义:不同 key 同文=真实两笔全记(宁多记勿误杀);同 key 同文=重推抑制;
 * key 不可靠(null/空)退守 4s 窗同文抑制——被抑制侧由 PayStore 留痕可分开记账并报回。
 */
public final class DedupGate {
    public static final int RECORD = 0;
    public static final int SUPPRESS_KEY = 1;       // 同 key 同文=重推
    public static final int SUPPRESS_FALLBACK = 2;  // 无 key:窗内同文(留痕可分开记账)

    public static int decide(String nkey, String sig, long now, String lastKey, String lastSig, long lastAt, long windowMs) {
        if (nkey != null && !nkey.isEmpty()) {
            if (nkey.equals(lastKey) && sig.equals(lastSig)) return SUPPRESS_KEY;
            return RECORD;
        }
        if (sig.equals(lastSig) && now - lastAt < windowMs) return SUPPRESS_FALLBACK;
        return RECORD;
    }

    private DedupGate() {}
}
