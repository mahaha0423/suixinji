package com.suixinji.app;

import com.suixinji.app.TxnParser;

/** ②捕获层收窄「宁空勿脏」样例对(web cleanMerchant 同源语义,经 merchantOf 真实链) */
public class T3bMerchantTest {
    static int pass = 0, fail = 0;
    static void ok(String n, String got, String exp) {
        if (exp.equals(got)) { pass++; System.out.println("PASS " + n + " -> [" + got + "]"); }
        else { fail++; System.out.println("FAIL " + n + " got=[" + got + "] exp=[" + exp + "]"); }
    }

    public static void main(String[] a) {
        ok("T3B_PREFIX_711", TxnParser.merchantOf("商户：7-11 付款30元"), "7-11");
        ok("T3B_VERB_AMOUNT", TxnParser.merchantOf("商户：星巴克 付款30元"), "星巴克");
        ok("T3B_PURE_DIGIT", TxnParser.merchantOf("商户：12345"), "");
        ok("T3B_PURE_DATE", TxnParser.merchantOf("商户：2024-01-02"), "");
        ok("T3B_LONG_NOPUNCT", TxnParser.merchantOf("在一二三四五六七八九十甲乙丙丁戊己庚辛店消费"), "");
        ok("T3B_KEEP_DIGIT_NAME", TxnParser.merchantOf("在海底捞2号店消费"), "海底捞2号店");
        ok("T3B_KEEP_A24", TxnParser.merchantOf("在A24便利店消费"), "A24便利店");
        ok("T3B_H3_FROM", TxnParser.merchantOf("王五向你转账300元"), "王五");
        ok("T3B_TAIL_RESIDUE", TxnParser.merchantOf("商户：星巴克咖啡(万象城店)2024-01-02"), "星巴克咖啡(万象城店)");
        System.out.println("== " + pass + " pass, " + fail + " fail ==");
        if (fail > 0) System.exit(1);
    }
}
