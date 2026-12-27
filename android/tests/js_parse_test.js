// 前端解析回归:从随心记.html 里原样抽出解析函数执行,保证与 APK 内网页同源
const fs = require("fs");
const src = fs.readFileSync(process.argv[2], "utf8");

function extractFn(name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("not found: " + name);
  let i = src.indexOf("{", start), depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (depth === 0) return src.slice(start, j + 1); }
  }
  throw new Error("unclosed: " + name);
}

// parseDate 依赖 todayStr/pad:给最小桩
function pad(n){ return String(n).padStart(2, "0"); }
function todayStr(){ const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

for (const fn of ["parseAmount", "parseType", "cleanMerchant", "parseMerchant", "parseDate"]) eval(extractFn(fn));

let pass = 0, fail = 0;
function eq(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log("PASS " + label); }
  else { fail++; console.log("FAIL " + label + " want=" + JSON.stringify(want) + " got=" + JSON.stringify(got)); }
}

eq("招行财付通快捷支付:金额", parseAmount("您账户9426于12月23日18:09在财付通快捷支付1.00元"), 1);
eq("招行财付通快捷支付:商户", parseMerchant("您账户9426于12月23日18:09在财付通快捷支付1.00元"), "财付通");
eq("招行财付通快捷支付:方向", parseType("您账户9426于12月23日18:09在财付通快捷支付1.00元"), "expense");
eq("招行财付通快捷支付:日期", parseDate("您账户9426于12月23日18:09在财付通快捷支付1.00元"), "2026-12-23");
eq("招行入账人民币", parseAmount("您账户9426于12月23日18:09入账人民币519.44元"), 519.44);
eq("招行入账:方向", parseType("您账户9426于12月23日18:09入账人民币519.44元"), "income");
eq("建行批扣避开余额", parseAmount("您尾号1234的储蓄卡活期账户6月18日08时53分,歌华批扣人民币18元,活期余额6900.12元"), 18);
eq("微信付款", parseAmount("你向美团外卖付款15.00元"), 15);
eq("块单位金额(与Java对齐)", parseAmount("你向美团外卖付款200块"), 200);
eq("微信付款:商户", parseMerchant("你向美团外卖付款15.00元"), "美团外卖");
eq("微信收款方向", parseType("微信支付收款32元"), "income");
eq("支付宝到账", parseAmount("支付宝到账28.50元"), 28.5);
eq("收钱码到账方向", parseType("收钱码到账28.50元"), "income");
eq("代发工资千分位", parseAmount("代发工资人民币5,000.00元"), 5000);
eq("工资入账方向", parseType("工资入账8000元"), "income");
eq("结息", parseAmount("您账户9426于12月20日结息1.23元"), 1.23);
eq("转账存入避开余额", parseAmount("您尾号6688的储蓄账户12月23日10:00转账存入收入人民币5,000.00元,活期余额8,000.00元"), 5000);
eq("支付失败不解析", parseAmount("您于12月23日支付失败15.00元"), null);
eq("验证码不解析", parseAmount("验证码123456,请勿泄露给他人"), null);
eq("工行支出避开卡号", parseAmount("您尾号8888的储蓄卡12月23日10:00支出(人民币)50.00元,余额3,456.78元"), 50);

console.log("== " + pass + " pass, " + fail + " fail ==");
process.exit(fail > 0 ? 1 : 0);
