package com.suixinji.app;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 交易文本解析:金额 / 收支方向 / 商户。通知监听、短信两路共用。
 *
 * 规则依据真实银行与支付通知格式整理:
 *  - 招行:「您账户9426于12月23日18:09在财付通快捷支付1.00元」「…入账人民币519.44元」
 *  - 建行:「您尾号××××的储蓄卡活期账户6月18日08时53分,歌华批扣人民币18元,活期余额6900.12元」
 *  - 农行:「xxx的农行账户(尾号xxxx)于x月x日x时完成转出交易」
 *  - 微信:「你向美团外卖付款15.00元」「微信支付收款32元」
 *  - 支付宝:「支付宝-成功付款15.00元」「收钱码到账28.50元」
 *  - 银行代发:「工资入账8000元」「代发工资人民币5,000.00元」
 *
 * 金额选取优先级:交易动词邻近金额 > 明确金额标签 > ¥符号 > 纯「X元」;
 * 卡号/日期/时间/余额/积分等数字一律排除;失败/取消类交易不解析;
 * 方向按距金额最近的语义词判定,含糊时交用户确认。
 */
public final class TxnParser {

    /** 解析结果;amount 非空即视为一笔交易 */
    public static final class Result {
        public String amount;   // 规范化数字串,如 "1234.56" / "18"
        public String dir;      // "in" / "out"
        public String merchant; // 商户或支付渠道;未知为 ""
    }

    private TxnParser() {}

    /** P3:单号/流水号提取(参与同单归并强判据) */
    private static final Pattern P_ORDER = Pattern.compile(
        "(?:交易单号|订单号|商户单号|商家订单号|订单编号|流水号|单号)\\s*[:：]?\\s*([A-Za-z0-9\\-]{4,32})");
    public static String orderOf(String text) {
        if (text == null) return "";
        Matcher m = P_ORDER.matcher(norm(text));
        return m.find() ? m.group(1) : "";
    }

    // ---------- 规范化:全角数字/标点/￥ → 半角 ----------
    private static String norm(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= '０' && c <= '９') c = (char) ('0' + (c - '０'));
            else if (c == '，') c = ',';
            else if (c == '．') c = '.';
            else if (c == '：') c = ':';
            else if (c == '；') c = ';';
            else if (c == '￥') c = '¥';
            b.append(c);
        }
        return b.toString();
    }

    // ---------- 金额 ----------
    private static final String NUM = "(\\d[\\d,]*(?:\\.\\d+)?)";
    // 交易动词:进出账全覆盖(含快捷支付/财付通代扣等渠道表述)
    private static final String VERB =
        "快捷支付|支付|付款|支出|消费|扣款|已扣|扣除|缴费|充值|转账|转出|还款|入账|到账|进账|汇入|存入|转入|"
        + "收入|收到|收款|退款|退回|代发|工资|结息|回款|贷记|提现|打款|汇款|批扣|代扣|代缴|缴纳|刷卡|购物|"
        + "收费|红包|返现|报销|奖金|薪资|薪水|利息|收益|中奖|收钱|付款";
    private static final Pattern P_VERB = Pattern.compile(VERB);
    // 动词后接金额(可跨少量汉字/符号:「入账人民币519.44元」「支付了1,234.56元」)
    // P1:V2A/A2V 桥接按分句截断(，。；、\n 跨句不搭桥)——LABEL 通道不受牵连
    private static final String GAP = "[^0-9,，。;；、\\n]";
    private static final Pattern P_V2A = Pattern.compile(
        "(?:" + VERB + ")" + GAP + "{0,8}?" + NUM + "(?:元|圆|块|元整)?");
    // 金额在动词前(「15.00元的消费」「50.00元已支付」)
    private static final Pattern P_A2V = Pattern.compile(
        NUM + "(?:元|圆|块|元整)" + GAP + "{0,4}?(?:" + VERB + ")");
    // 明确金额标签:实付类(实际成交金额)与汇总类分开,实付优先(「合计399元,实付350元」→350)
    private static final Pattern P_LABEL_PAY = Pattern.compile(
        "(?:交易金额|支付金额|付款金额|消费金额|入账金额|到账金额|实付|实际支付)"
        + "[为是]?[^0-9]{0,4}?" + NUM + "(?:元|圆|块|元整)?");
    private static final Pattern P_LABEL_SUM = Pattern.compile(
        "(?:金额|共计|合计|总额|总价|人民币|RMB|CNY)"
        + "[为是]?[^0-9]{0,4}?" + NUM + "(?:元|圆|块|元整)?");
    // ¥符号金额
    private static final Pattern P_YEN = Pattern.compile("¥\\s*" + NUM);
    // 纯「X元」兜底(带万/亿单位:「0.5万元」)
    private static final Pattern P_BARE = Pattern.compile(NUM + "(?:万|亿)?(?:元|圆|块|元整)");
    // M1:促销文案(满减/立减/免单)宁缺勿错——无明确成交金额标签时不猜数
    private static final Pattern P_PROMO = Pattern.compile(
        "满\\s*\\d|立减|\\d[\\d,]*(?:\\.\\d+)?\\s*元?\\s*(?:减|免|折)\\s*\\d");
    private static final Pattern P_STRONG = Pattern.compile(
        "实付|实际支付|支付金额|付款金额|消费金额|交易金额|入账金额|到账金额|(?:支付|付款|消费)\\s*\\d");
    // 金额尾部陷阱:日期/时间/数量词(「12月」「18:09」「3期」「15分钟」「10条」「552人」)
    private static final Pattern BAD_TAIL = Pattern.compile(
        "^(月|日|年|时|点|期|次|笔|张|位|名|件|个|岁|倍|天|周|秒|分|折|号|条|人|万|亿|群|楼|层|份|单|款|场|台|辆|套|箱|[:：，,。.])");
    // 金额前缀陷阱:卡号/账户/余额/积分等
    private static final Pattern BAD_HEAD = Pattern.compile(
        "(尾号|卡号|账户|账号|编号|订单|快递|电话|手机|座机|积分|余额|剩余|可用|额度|期数|第)$");
    // 失败/取消类交易不记账
    private static final Pattern NEGATED = Pattern.compile(
        "失败|未支付|未成功|未扣款|已取消|已撤销|已关闭|处理中|正在支付|没有支付|退款失败|还款失败");

    private static final class Cand {
        final int prio, idx, q;
        final String amt;
        Cand(int p, int i, int q, String a) { prio = p; idx = i; this.q = q; amt = a; }
    }

    private static String tidyNum(String raw) {
        return raw.replace(",", "");
    }

    private static boolean badTail(String t, int end) {
        return end < t.length() && BAD_TAIL.matcher(t.substring(end, end + 1)).find();
    }

    private static boolean badHead(String t, int start) {
        int from = Math.max(0, start - 4);
        return BAD_HEAD.matcher(t.substring(from, start)).find();
    }

    // M2:否定词按分句就近——只看金额所在分句,废除 ±16 字符窗口(与 web 端 neg() 同口径)
    private static boolean negatedAt(String t, int start, int end) {
        int cs = 0, ce = t.length();
        for (int i = start - 1; i >= 0; i--) if (isSep(t.charAt(i))) { cs = i + 1; break; }
        for (int i = end; i < t.length(); i++) if (isSep(t.charAt(i))) { ce = i; break; }
        return NEGATED.matcher(t.substring(cs, ce)).find();
    }

    private static boolean isSep(char c) {
        return c == ',' || c == '，' || c == '。' || c == ';' || c == '；' || c == '、' || c == '\n';
    }

    // P1:营销语境(券/话费券/点击领 等组合)中的金额不进正常候选——纯营销句宁缺勿错(与 web 同口径);
    //禁裸词(红包/话费/领)防误杀真实账目,同句有实付类强标签时放行
    private static final Pattern P_PROMO_CTX = Pattern.compile("券|点击领|免费领|领券|红包封面|无门槛|话费立减");
    private static boolean promoAt(String t, int start, int end) {
        int cs = 0, ce = t.length();
        for (int i = start - 1; i >= 0; i--) if (isSep(t.charAt(i))) { cs = i + 1; break; }
        for (int i = end; i < t.length(); i++) if (isSep(t.charAt(i))) { ce = i; break; }
        String clause = t.substring(cs, ce);
        return P_PROMO_CTX.matcher(clause).find() && !P_STRONG.matcher(clause).find();
    }

    /** 「动词→金额」候选(P_V2A 自带动词,整体扫描) */
    private static void collectV2A(String t, List<Cand> out) {
        collectGlobal(t, P_V2A, 0, out);
    }

    private static void collectGlobal(String t, Pattern p, int prio, List<Cand> out) {
        Matcher m = p.matcher(t);
        while (m.find()) {
            int numStart = m.start(1), numEnd = m.end(1);
            // M1:万/亿是单位不是尾部陷阱(「0.5万元」→5000),单独换算
            char unit = numEnd < t.length() ? t.charAt(numEnd) : 0;
            boolean wan = unit == '万', yi = unit == '亿';
            if ((badTail(t, numEnd) && !wan && !yi) || badHead(t, numStart) || negatedAt(t, numStart, numEnd)) continue;
            if (promoAt(t, numStart, numEnd)) continue;
            String raw = m.group(1);
            // H1:数字边界锚定——禁止从「1.234」里抠出「234」;3 位以上小数按非法金额拒绝
            if (raw.matches(".*\\.\\d{3,}")) continue;
            if (numStart > 0) {
                char prev = t.charAt(numStart - 1);
                if (prev == '.' || prev == ',' || Character.isDigit(prev)) continue;
            }
            String amt = tidyNum(raw);
            if (wan || yi) {
                amt = new java.math.BigDecimal(amt)
                    .multiply(java.math.BigDecimal.valueOf(wan ? 10000L : 100000000L))
                    .stripTrailingZeros().toPlainString();
            }
            out.add(new Cand(prio, numStart, qualityAt(t, (wan || yi) ? numEnd + 1 : numEnd), amt));
        }
    }

    /** 候选质量:带单位「元/圆/块」的完整金额 > 普通数字 > 行尾/文末/省略号处疑似被截断的数字 */
    private static int qualityAt(String t, int numEnd) {
        if (numEnd >= t.length()) return 0;
        char c = t.charAt(numEnd);
        if (c == '元' || c == '圆' || c == '块') return 2;
        if (c == '…' || c == '‥' || c == '\n' || c == '\r') return 0;
        return 1;
    }

    private static Cand pickAmount(String t) {
        // M1:促销文案宁缺勿错——「满200减20元」不猜20,无明确成交金额标签直接放弃
        if (P_PROMO.matcher(t).find() && !P_STRONG.matcher(t).find()) return null;
        List<Cand> cs = new ArrayList<Cand>();
        collectV2A(t, cs);
        collectGlobal(t, P_A2V, 1, cs);
        collectGlobal(t, P_LABEL_PAY, 2, cs);
        collectGlobal(t, P_LABEL_SUM, 3, cs);
        collectGlobal(t, P_YEN, 4, cs);
        collectGlobal(t, P_BARE, 5, cs);
        Cand best = null;
        for (Cand c : cs) {
            if (best == null
                || c.prio < best.prio
                || (c.prio == best.prio && c.q > best.q)
                || (c.prio == best.prio && c.q == best.q && c.idx < best.idx)) best = c;
        }
        return best;
    }

    // ---------- 收支方向 ----------
    private static final String IN_W =
        "向你转账|向你付款|向你收款|转给你|发给你|给你发|转账给你|入账|到账|收入|进账|汇入|存入|转入|收到|收款|"
        + "退款|退回|工资|代发|结息|回款|贷记|红包|返现|报销|奖金|薪资|薪水|利息|收益|中奖|收钱|退到|返还";
    private static final String OUT_W =
        "转账给(?!你)|快捷支付|支付|支出|消费|付款|扣款|已扣|扣除|缴费|充值|转出|还款|提现|打款|汇款|批扣|代扣|"
        + "代缴|缴纳|刷卡|购物|发红包|发出";
    private static final Pattern P_IN = Pattern.compile(IN_W);
    private static final Pattern P_OUT = Pattern.compile(OUT_W);

    private static final class Hit {
        final int pos, len;
        final boolean in;
        Hit(int p, int l, boolean i) { pos = p; len = l; in = i; }
    }

    /** 距金额最近的语义词定方向;重叠时长词优先(「向你付款」含「付款」);都不含糊时默认支出 */
    static String dirOf(String t, int amtIdx) {
        List<Hit> hits = new ArrayList<Hit>();
        Matcher mi = P_IN.matcher(t);
        while (mi.find()) hits.add(new Hit(mi.start(), mi.group().length(), true));
        Matcher mo = P_OUT.matcher(t);
        while (mo.find()) hits.add(new Hit(mo.start(), mo.group().length(), false));
        // 去掉被更长短语覆盖的短语
        List<Hit> kept = new ArrayList<Hit>();
        for (Hit h : hits) {
            boolean covered = false;
            for (Hit o : hits) {
                if (o == h) continue;
                boolean overlap = h.pos < o.pos + o.len && o.pos < h.pos + h.len;
                if (overlap && (o.len > h.len || (o.len == h.len && o.pos < h.pos))) { covered = true; break; }
            }
            if (!covered) kept.add(h);
        }
        Hit best = null;
        int bestD = Integer.MAX_VALUE;
        for (Hit h : kept) {
            int d = Math.abs(h.pos - amtIdx);
            if (d < bestD || (d == bestD && best != null && !best.in && h.in && false)) { bestD = d; best = h; }
        }
        return (best != null && best.in) ? "in" : "out";
    }

    // ---------- 商户 ----------
    // H2:终止符只留语义词,商户名里的数字不再截断(海底捞2号店/A24便利店);H3:排除「向你…」,转入方向走 M_FROM
    private static final Pattern M_TO = Pattern.compile(
        "(?:向|付(?:款)?给|支付给|转给|转账给|汇给)(?!你)\\s*([^,，。;;:：\\n\\s]{2,24}?)(?:付款|支付|转账|汇款|红包|成功|$)");
    private static final Pattern M_FROM = Pattern.compile(
        "([^,，。;;:：\\n\\s]{2,24}?)(?:向你转账|向你付款|向你收款|转给你|发给你|给你转账|给你发)");
    private static final Pattern M_LABELED = Pattern.compile(
        "(?:收款方|付款方|商户|商家|对方|付款对象|收款人|付款人|付款商户)[^0-9]{0,3}?[:：]?\\s*([^,，。;;:：\\n]{1,24})");
    private static final Pattern M_AT = Pattern.compile(
        "(?:在|于)\\s*([^,，。;;:：\\n\\s]{2,20}?)(?:快捷支付|消费|购物|支付|付款|转账|收款)");
    /* 识别链增强(捕获层):支付宝「X收款」类正文商户——须在渠道兜底前提取;M_AT 已覆盖「在X消费」类 */
    private static final Pattern M_PAYEE = Pattern.compile(
        "(?:^|[,，。;;:：\\s])([\\u4e00-\\u9fa5A-Za-z0-9()（）·]{2,20}?)(?:收款)");
    private static final Pattern M_CHANNEL = Pattern.compile(
        "支付宝|微信支付|财付通|云闪付|银联|PayPal|京东支付|美团支付|抖音支付|拼多多支付|翼支付|和包|百度钱包");
    private static final Pattern M_CLEAN_HEAD = Pattern.compile("^[在于向给了\\s]+");
    // H4:日期/时间尾,容忍截断形态(2024- / 2024-01- / 2024-01 / 18:),与语义尾交替剥离至稳定
    private static final Pattern M_CLEAN_DATE = Pattern.compile(
        "(?:\\d{4}[-/年.]?\\d{0,2}[-/月.]?\\d{0,2}[日]?|\\d{1,2}[-/月.]\\d{1,2}[日]?|\\d{1,2}:\\d{0,2}|[-/])+$");
    private static final Pattern M_CLEAN_TAIL = Pattern.compile(
        "(?:付款|支付|转账|收款|消费|购物|成功|交易|完成|通知|到账|入账|退款|还款|缴费|充值|\\d[\\d,]*(?:\\.\\d{1,2})?\\s*(?:元|圆|块)|[\\s,，。;;:：])+$");

    private static String cleanMerchant(String s) {
        if (s == null) return "";
        String r = s.trim();
        int cut = r.indexOf('\n');
        if (cut >= 0) r = r.substring(0, cut);
        r = M_CLEAN_HEAD.matcher(r).replaceFirst("");
        // ②宁空勿脏(拍板,与 web cleanMerchant 同源语义):清洗中间态优先——语义尾(动词+带单位金额)先剥记中间态,
        // 日期/语义尾交替后剥至稳定;剥空不整体回退原文;纯数字/纯日期不复活;「7-11」类短名经中间态保留
        String prev = "";
        while (!r.equals(prev)) { prev = r; r = M_CLEAN_TAIL.matcher(r).replaceFirst(""); }
        String mid = r.trim();
        prev = "";
        while (!r.equals(prev)) {
            prev = r;
            r = M_CLEAN_DATE.matcher(r).replaceFirst("");
            r = M_CLEAN_TAIL.matcher(r).replaceFirst("");
        }
        r = r.trim();
        if (!r.isEmpty() && !dirtyMerchant(r)) return clip24(r);
        if (!mid.isEmpty() && !dirtyMerchant(mid)) return clip24(mid);
        return "";
    }

    /** ②宁空勿脏:纯数字/纯日期残渣与无标点长文本不算商户 */
    private static boolean dirtyMerchant(String x) {
        if (x.matches("[\\d\\s,.:]+")) return true;
        if (x.matches("\\d{4}[-/年.].*")) return true;
        if (x.matches(".*\\d\\s*月\\s*\\d+\\s*日.*")) return true;
        if (x.indexOf('年') >= 0 && x.matches(".*\\d.*")) return true;
        if (x.matches("\\d{1,2}:\\d.*")) return true;
        return x.length() > 12 && x.matches("[\\u4e00-\\u9fa5A-Za-z0-9]+");
    }

    private static String clip24(String x) { return x.length() > 24 ? x.substring(0, 24) : x; }

    static String merchantOf(String t) {
        // H3:转入方向(M_FROM)优先,「王五向你转账」取「王五」而非「你」
        Matcher m = M_FROM.matcher(t);
        if (m.find()) { String r = cleanMerchant(m.group(1)); if (!r.isEmpty()) return r; }
        m = M_TO.matcher(t);
        if (m.find()) { String r = cleanMerchant(m.group(1)); if (!r.isEmpty()) return r; }
        m = M_LABELED.matcher(t);
        if (m.find()) { String r = cleanMerchant(m.group(1)); if (!r.isEmpty()) return r; }
        m = M_AT.matcher(t);
        if (m.find()) { String r = cleanMerchant(m.group(1)); if (!r.isEmpty()) return r; }
        // 识别链增强(捕获层):渠道兜底前先提正文商户——「X收款」类(微信「在X消费」由 M_AT 承接)
        m = M_PAYEE.matcher(t);
        if (m.find()) {
            String r = cleanMerchant(m.group(1));
            // 宁空勿脏:「你有一笔新的收款」类泛称短语不复活
            if (!r.isEmpty() && r.indexOf('你') < 0 && r.indexOf('的') < 0 && r.indexOf('待') < 0 && r.indexOf('新') < 0) return r;
        }
        m = M_CHANNEL.matcher(t);
        if (m.find()) return m.group();
        return "";
    }

    // ---------- 对外入口 ----------

    /** 聊天/社交通知特征:非金融来源里出现即不当成交易(「新消息」「直播间」等,含引用应用自身卡片文本) */
    private static final Pattern CHAT = Pattern.compile(
        "新消息|发来一条|撤回|邀请你|加入了|直播间|正在直播|关注了你|点赞|评论|回复|群聊|视频通话|语音通话|拍了拍|私信"
        + "|自动记账|确认记账|记一笔|随心记|悬浮窗|灵动岛");

    /** 解析一笔交易;非交易文本(验证码/广告/失败单等)返回 null */
    public static Result parse(String text) {
        return parse(text, false);
    }

    /**
     * 解析一笔交易;strict=true 用于白名单外的通知来源(聊天/娱乐/工具类 App):
     * 聊天特征直接拒绝,金额必须带货币单位或「¥」(裸数字多是点赞数/人数/条数),
     * 且必须有交易动词;银行/支付渠道等可信来源仍走宽松模式,保证未收录银行可识别。
     */
    public static Result parse(String text, boolean strict) {
        if (text == null || text.isEmpty()) return null;
        String t = norm(text);
        if (strict && CHAT.matcher(t).find()) return null;
        Cand c = pickAmount(t);
        if (c == null) return null;
        // 纯「¥/X元」金额必须伴随交易语义,否则是广告/券面额等,不当成交易
        if (!P_VERB.matcher(t).find() && !SEM_HINT.matcher(t).find()) return null;
        if (strict) {
            if (!P_VERB.matcher(t).find()) return null;
            // 只收带「元/圆/块」或「¥」的金额;q<2 且非 ¥ 优先级的裸数字一律拒绝
            if (c.q < 2 && c.prio != 4) return null;
        }
        Result r = new Result();
        r.amount = c.amt;
        r.dir = dirOf(t, c.idx);
        r.merchant = merchantOf(t);
        return r;
    }

    private static final Pattern SEM_HINT = Pattern.compile(
        "金额|共计|合计|总额|总价|实付|实际支付|人民币|RMB|CNY");

    /** P1 残渣阻断:通知标题/来源标签类残渣(「交易提醒」类)不进商家 */
    private static final Pattern RESIDUE_TITLE = Pattern.compile(
        "(?:(交易|支付|账单|服务|消息|系统|收款|付款|银行卡|零钱)?(提醒|通知)|支付到账通知|银行短信|自动识别)");
    public static boolean isTitleResidue(String s) {
        return s != null && RESIDUE_TITLE.matcher(s.trim()).matches();
    }

    /** 该文本像一笔资金变动(有交易语义词+金额标记),但可能解析失败——用于兜底放行与诊断日志 */
    public static boolean hasTxnSignal(String text) {
        if (text == null || text.isEmpty()) return false;
        String t = norm(text);
        return P_VERB.matcher(t).find()
            // L8:单位词与 web P_BARE 全量对齐(元|圆|块|元整,万|亿 作单位前缀)——「支付200块」「入账2亿」通知不再整条丢弃
            && Pattern.compile("元|圆|块|万|亿|¥|人民币|RMB|CNY").matcher(t).find();
    }
}
