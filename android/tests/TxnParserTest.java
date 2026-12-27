import com.suixinji.app.TxnParser;
import com.suixinji.app.TxnParser.Result;

/** 解析规则回归测试:真实招行/建行/工行/微信/支付宝/代发/结息等语料 */
public class TxnParserTest {
    static int pass = 0, fail = 0;

    static void eq(String label, Object got, Object want) {
        boolean ok = (want == null) ? got == null : want.equals(got);
        if (ok) { pass++; System.out.println("PASS " + label); }
        else { fail++; System.out.println("FAIL " + label + " want=" + want + " got=" + got); }
    }

    static void caseTxn(String label, String text, String amt, String dir, String merchant) {
        Result r = TxnParser.parse(text);
        if (r == null) { fail++; System.out.println("FAIL " + label + " parse=null"); return; }
        eq(label + ":amount", r.amount, amt);
        eq(label + ":dir", r.dir, dir);
        if (merchant != null) eq(label + ":merchant", r.merchant, merchant);
    }

    public static void main(String[] a) {
        // —— 用户实测漏捕的招行通知(核心用例) ——
        caseTxn("招行财付通快捷支付",
            "招商银行\n您账户9426于12月23日18:09在财付通快捷支付1.00元", "1.00", "out", "财付通");
        caseTxn("招行入账人民币",
            "您账户9426于12月23日18:09入账人民币519.44元", "519.44", "in", null);
        // —— 建行真实格式:批扣金额+余额,必须取18不是6900.12 ——
        caseTxn("建行批扣",
            "您尾号1234的储蓄卡活期账户6月18日08时53分,歌华批扣人民币18元,活期余额6900.12元", "18", "out", null);
        // —— 工行格式:支出(人民币)50.00元,余额干扰 ——
        caseTxn("工行支出",
            "您尾号8888的储蓄卡12月23日10:00支出(人民币)50.00元,余额3,456.78元", "50.00", "out", null);
        // —— 微信 ——
        caseTxn("微信付款", "你向美团外卖付款15.00元", "15.00", "out", "美团外卖");
        caseTxn("微信收款", "微信支付收款32元", "32", "in", null);
        // —— 支付宝 ——
        caseTxn("支付宝付款", "支付宝-成功付款15.00元", "15.00", "out", null);
        caseTxn("支付宝到账", "支付宝到账28.50元", "28.50", "in", null);
        caseTxn("收钱码到账", "收钱码到账28.50元", "28.50", "in", null);
        // —— 代发工资/结息/转账存入 ——
        caseTxn("代发工资", "代发工资人民币5,000.00元", "5000.00", "in", null);
        caseTxn("结息", "您账户9426于12月20日结息1.23元", "1.23", "in", null);
        caseTxn("转账存入",
            "您尾号6688的储蓄账户12月23日10:00转账存入收入人民币5,000.00元,活期余额8,000.00元", "5000.00", "in", null);
        // —— 逗号金额 ——
        caseTxn("快捷支付千分位", "在财付通快捷支付1,234.56元", "1234.56", "out", null);
        // —— 日期/卡号/余额陷阱 ——
        caseTxn("招行余额干扰",
            "您账户9426于12月23日18:09支付1.00元,余额3,456.78元", "1.00", "out", null);
        caseTxn("信用卡还款", "您尾号8888信用卡还款人民币2,000.00元", "2000.00", "out", null);
        // —— 失败单/非交易不解析 ——
        eq("支付失败", TxnParser.parse("您于12月23日支付失败15.00元"), null);
        eq("还款失败", TxnParser.parse("您尾号8888信用卡还款失败500.00元"), null);
        eq("账单提醒无金额", TxnParser.parse("【招商银行】您的账单已出,请及时还款"), null);
        eq("验证码", TxnParser.parse("验证码123456,请勿泄露给他人"), null);
        eq("广告", TxnParser.parse("双十二大促,全场5折起,最高优惠100元"), null);
        // —— 红包 ——
        caseTxn("收到红包", "你收到一个红包1.88元", "1.88", "in", null);
        // —— H1-H4 镜像用例(与 web 端 harness v2.1 对齐,防双端规则漂移) ——
        eq("H1 三位小数拒绝", TxnParser.parse("支付1.234元"), null);
        eq("H1 前导小数点拒绝", TxnParser.parse("支付.5元"), null);
        caseTxn("H1 两位小数正常", "支付0.5元", "0.5", "out", null);
        caseTxn("H2 商家含数字", "向海底捞2号店付款200元", "200", "out", "海底捞2号店");
        caseTxn("H2 商家字母数字", "向A24便利店付款200元", "200", "out", "A24便利店");
        caseTxn("H3 转入方向商家", "王五向你转账300元", "300", "in", "王五");
        caseTxn("H3 单字对方不取", "张向你转账300元", "300", "in", "");
        caseTxn("H4 全语境尾巴", "商家:星巴克咖啡(万象城店)2024-01-02 支付32元成功", "32", "out", "星巴克咖啡(万象城店)");
        caseTxn("H4 全语境简式", "商家:瑞幸咖啡 2024-01-02 付款15元", "15", "out", "瑞幸咖啡");
        caseTxn("H4 紧邻日期", "商家:星巴克2024-01-02 支付32元", "32", "out", "星巴克");
        caseTxn("H4 24字截断日期残留", "商家:星巴克咖啡(万象城店)拿铁专供店2024-01-02 支付32元", "32", "out", "星巴克咖啡(万象城店)拿铁专供店");
        // —— P1 修复批 A:跨分句搭桥修复 + 营销句拒绝 + 误杀防护(双端一致性) ——
        caseTxn("P1 T1 跨句不搭桥", "你有一笔199.82元的支出，点击领1元话费券。", "199.82", "out", null);
        caseTxn("P1 去促销尾", "你有一笔199.82元的支出。", "199.82", "out", null);
        eq("P1 纯营销拒绝", TxnParser.parse("点击领1元话费券。"), null);
        caseTxn("P1 倒序", "点击领1元话费券。你有一笔199.82元的支出。", "199.82", "out", null);
        caseTxn("P1 误杀防护-收红包", "收到红包200元", "200", "in", null);
        caseTxn("P1 误杀防护-发红包", "发红包200元", "200", "out", null);
        caseTxn("P1 误杀防护-白领午餐", "白领午餐消费30元", "30", "out", null);
        caseTxn("P1 误杀防护-领工资", "领取工资入账5000元", "5000", "in", null);
        eq("P1 残渣标题拒绝", TxnParser.isTitleResidue("交易提醒"), true);
        eq("P1 正常商家放行", TxnParser.isTitleResidue("星巴克"), false);
        // —— 信号探测 ——
        eq("信号:聊天无", TxnParser.hasTxnSignal("晚上一起吃饭吗"), false);
        eq("信号:块单位", TxnParser.hasTxnSignal("您于12月23日支付200块"), true);
        eq("信号:万单位", TxnParser.hasTxnSignal("您于12月23日支付2万"), true);
        eq("信号:亿单位", TxnParser.hasTxnSignal("您于12月23日入账2亿"), true);
        caseTxn("L8 块单位一致性", "你向美团外卖付款200块", "200", "out", "美团外卖");
        eq("信号:快捷支付", TxnParser.hasTxnSignal("您账户9426于12月23日18:09在财付通快捷支付1.00元"), true);

        System.out.println("== " + pass + " pass, " + fail + " fail ==");
        if (fail > 0) System.exit(1);
    }
}
