package com.suixinji.app;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 3b-1:四级取用 ladder 单源(与 web resolveAcctLadder 同表;SDD v1.0 §2)。纯 JDK 实现(host 可测),
 * android 侧经 QuickActionService 将 SP 镜像 JSONArray/JSONObject 适配为本类入参。
 * ①acctSel 点选(none 显式不指定短路全链) > ②acctOf 宽松匹配三 rung(尾号独立段精确 > 别名/渠道词 > 同名;rung 内多命中不猜降级)
 *   > ③商家习惯 > ④方向默认 dexp/dinc > 不指定。返回账户 id;不指定返回 ""。
 * 来源标签名(「银行短信」「自动识别」类)不是账户语义名,不参与②,直接落③④(ACC-07)。
 */
public final class AcctLadder {
    private AcctLadder() {}

    /** 账户镜像条目(web pushAccounts {id,name,kind,dexp,dinc} 同形;kind 本类不消费) */
    public static final class Acct {
        public final String id, name;
        public final boolean dexp, dinc;
        public Acct(String id, String name, boolean dexp, boolean dinc) {
            this.id = id == null ? "" : id;
            this.name = name == null ? "" : name;
            this.dexp = dexp;
            this.dinc = dinc;
        }
    }

    /** 别名表:封闭组(词长≥2)组内互认——与 web ACCT_ALIAS 同表 */
    static final String[][] ALIAS = {
        { "招商银行", "招行", "cmb" },
        { "工商银行", "工行", "icbc" },
        { "建设银行", "建行", "ccb" },
        { "农业银行", "农行", "abc" },
        { "交通银行", "交行", "bocom" },
        { "中国银行", "中行", "boc" },
        { "微信", "wechat" },
        { "支付宝", "alipay", "蚂蚁" },
        { "云闪付", "银联", "unionpay" }
    };

    /** 与 web RESIDUE_TITLE 同源:来源标签名黑名单 */
    private static final Pattern RESIDUE = Pattern.compile(
        "^(?:(?:交易|支付|账单|服务|消息|系统|收款|付款|银行卡|零钱)?(?:提醒|通知)|支付到账通知|银行短信|自动识别)$");
    /** 推断侧前缀门槛(与 PayStore.acctOf 同源,保留) */
    private static final Pattern TAIL = Pattern.compile("(?:尾号|卡号|账户|账号)[×xX*]?\\s*(\\d{3,6})");
    private static final Pattern DIGITS = Pattern.compile("\\d+");

    /** A 准入:来源标签名不参与宽松匹配(ACC-07) */
    public static boolean acctOfAdmit(String of) {
        if (of == null) return false;
        String s = of.trim();
        return !s.isEmpty() && !RESIDUE.matcher(s).matches();
    }

    private static String tailDigits(String of) {
        Matcher m = TAIL.matcher(of);
        return m.find() ? m.group(1) : "";
    }

    private static boolean wordLen2(String w) {
        return w != null && w.codePointCount(0, w.length()) >= 2;
    }

    /** rung1:账户名独立数字段与推断尾号逐字全等(禁子串;11 位手机号段≠4 位尾号段天然不撞,ACC-02);多命中不猜返回 null 降级 rung2(ACC-03) */
    private static String rung1(String dig, List<Acct> list) {
        if (dig == null || dig.isEmpty() || list == null) return null;
        String hit = null;
        for (Acct a : list) {
            Matcher m = DIGITS.matcher(a.name);
            while (m.find()) {
                if (m.group().equals(dig)) {
                    if (hit != null && !hit.equals(a.id)) return null;
                    hit = a.id;
                }
            }
        }
        return hit;
    }

    /** rung2:别名/渠道词命中账户名(词长≥2);多命中不猜返回 null 降级 rung3 */
    private static String rung2(String of, List<Acct> list) {
        if (list == null) return null;
        String n = of.toLowerCase();
        LinkedHashSet<String> words = new LinkedHashSet<String>();
        if (wordLen2(n)) words.add(n);
        for (String[] g : ALIAS) {
            for (String w : g) {
                if (n.equals(w.toLowerCase()) || n.indexOf(w.toLowerCase()) >= 0) {
                    for (String w2 : g) if (wordLen2(w2.toLowerCase())) words.add(w2.toLowerCase());
                    break;
                }
            }
        }
        if (words.isEmpty()) return null;
        String hit = null;
        for (Acct a : list) {
            String nm = a.name.toLowerCase();
            for (String w : words) {
                if (nm.indexOf(w) >= 0) {
                    if (hit != null && !hit.equals(a.id)) return null;
                    hit = a.id;
                    break;
                }
            }
        }
        return hit;
    }

    /** rung3:同名保底(现状语义不回退,ACC-06);重名多命中不猜 */
    private static String rung3(String of, List<Acct> list) {
        if (list == null) return null;
        String hit = null;
        for (Acct a : list) {
            if (a.name.trim().equals(of)) {
                if (hit != null && !hit.equals(a.id)) return null;
                hit = a.id;
            }
        }
        return hit;
    }

    private static boolean exists(List<Acct> list, String id) {
        if (list == null || id == null || id.isEmpty()) return false;
        for (Acct a : list) if (id.equals(a.id)) return true;
        return false;
    }

    /**
     * 四级取用主入口(ACC-13/14)。habits=商家→账户 id(web AHABIT 的 a 字段值;读时自愈,失效条目从 map 移除,ACC-10)。
     * 返回账户 id;不指定返回 ""。
     */
    public static String resolve(String acctSel, String ofName, String merchant, boolean dirIn, List<Acct> list, Map<String, String> habits) {
        String sel = acctSel == null ? "" : acctSel.trim();
        if ("none".equals(sel)) return "";
        if (!sel.isEmpty() && exists(list, sel)) return sel;
        String of = ofName == null ? "" : ofName.trim();
        if (acctOfAdmit(of)) {
            String id = rung1(tailDigits(of), list);
            if (id == null) id = rung2(of, list);
            if (id == null) id = rung3(of, list);
            if (id != null) return id;
        }
        String key = merchant == null ? "" : merchant.trim();
        if (!key.isEmpty() && habits != null) {
            String hid = habits.get(key);
            if (hid != null && !hid.isEmpty()) {
                if (exists(list, hid)) return hid;
                habits.remove(key); /* C 读时自愈:习惯指向的账户已删(ACC-10) */
            }
        }
        if (list != null) {
            for (Acct a : list) if (dirIn ? a.dinc : a.dexp) return a.id;
        }
        return "";
    }

    /** 便利工厂:测试与适配层共用 */
    public static List<Acct> accts(String[] ids, String[] names, boolean[] dexps, boolean[] dincs) {
        List<Acct> l = new ArrayList<Acct>();
        for (int i = 0; i < ids.length; i++) l.add(new Acct(ids[i], names[i], dexps[i], dincs[i]));
        return l;
    }
}
