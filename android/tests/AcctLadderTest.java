import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.suixinji.app.AcctLadder;

/**
 * 3b-1:四级取用双端对值用例(ACC-14)——tests/acct_ladder_cases.tsv 同表过 web resolveAcctLadder 与 AcctLadder.resolve,
 * stdout 逐行 name=result 双端 diff 必须为空;期望不符打 FAIL 到 stderr 并退出码 1。
 * TSV 字段:name \t sel \t of \t merchant \t dir \t expect \t accounts \t habits
 * accounts=id~name~dexp~dinc 逗号连接;habits=merchant~acctid 逗号连接(可空);# 开头为注释行。
 */
public class AcctLadderTest {
    public static void main(String[] args) throws Exception {
        String path = args.length > 0 ? args[0] : "tests/acct_ladder_cases.tsv";
        String[] lines = new String(Files.readAllBytes(Paths.get(path)), StandardCharsets.UTF_8).split("\n");
        int pass = 0, fail = 0;
        for (String raw : lines) {
            String line = raw.endsWith("\r") ? raw.substring(0, raw.length() - 1) : raw;
            if (line.isEmpty() || line.startsWith("#")) continue;
            String[] f = line.split("\t", -1);
            List<AcctLadder.Acct> accts = new ArrayList<AcctLadder.Acct>();
            if (f.length > 6 && !f[6].isEmpty()) {
                for (String a : f[6].split(",")) {
                    String[] p = a.split("~", -1);
                    accts.add(new AcctLadder.Acct(p[0], p[1], "1".equals(p[2]), "1".equals(p[3])));
                }
            }
            Map<String, String> habits = new HashMap<String, String>();
            if (f.length > 7 && !f[7].isEmpty()) {
                for (String h : f[7].split(",")) {
                    String[] p = h.split("~", -1);
                    habits.put(p[0], p[1]);
                }
            }
            String got = AcctLadder.resolve(f[1], f[2], f[3], "in".equals(f[4]), accts, habits);
            if (got == null) got = "";
            System.out.println(f[0] + "=" + (got.isEmpty() ? "null" : got));
            if (got.equals(f[5])) pass++;
            else { fail++; System.err.println("FAIL " + f[0] + " expect=[" + f[5] + "] got=[" + got + "]"); }
        }
        System.err.println("== " + pass + " pass, " + fail + " fail ==");
        if (fail > 0) System.exit(1);
    }
}
