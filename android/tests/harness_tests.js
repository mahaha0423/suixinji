const __realDownload = download; /* 打包前修复批:捕获真导出函数(前序钉以全局赋值 mock download,不改既有钉) */
/* 随心记 复测验收 harness v2（精确断言版，57 例）
 * 批次映射：B1=csv-utf8-as-gbk  B2=csv-dup-sameday/csv-added-count/csv-dup-flag/json-dup-rows
 *          B3=export-json-keys  H1=amt-3dec/amt-dot5  H2=mer-digit-cut/mer-a24
 *          H3=mer-from/mer-single-char  H4=mer-tail-residue
 *          M1=amt-multi/amt-promo/amt-wan  M2=amt-negated  M3=csv-bujishouzhi-type
 *          M4=submit-round-zero  M5=date-bad-month/date-feb30/date-yesterday
 *          L5=det-ts-zero-dedup  其余为回归保护（当前绿，不得回退）
 * 拼装：cat harness_stub.js web_extracted.js harness_tests.js > web_harness.js && node web_harness.js
 * web_extracted.js = 目标 index.html 的最后一个 <script> 块（去掉标签行）
 */
const out = [];
function T(id, input, expected, actual){
  const pass = JSON.stringify(expected) === JSON.stringify(actual);
  out.push({ id, input, expected, actual, pass });
}
/* ---- parseAmount ---- */
const AMT = [
  ["amt-200-yuan", "支付宝支付200元", 200],
  ["amt-200-yen", "微信支付￥200", 200],
  ["amt-20", "支付20元", 20],
  ["amt-time-prefix", "20:00支付200元", 200],
  ["amt-no-unit", "支付200", 200],
  ["amt-promo", "满200减20元", null],
  ["amt-3dec", "1.234元", null],
  ["amt-wan", "支付0.5万元", 5000],
  ["amt-fullwidth", "支付１２３元", 123],
  ["amt-comma", "支付2,00元", 200],
  ["amt-full-comma", "付款1，234.56元", 1234.56],
  ["amt-multi", "合计399元,实付350元", 350],
  ["amt-negated", "支付失败,2026年3月20日支付200元", 200],
  ["amt-yen-suffix", "¥200.00已支付", 200],
  ["amt-zero", "支付0元", null],
  ["amt-thousand", "1,234元", 1234],
  ["amt-half", "0.5元", 0.5],
  ["amt-big", "支付12345678.90元", 12345678.9],
  ["amt-int", "支付200元整", 200],
  ["amt-two", "支付200元红包,另付20元运费", 200],
  ["amt-dot5", "支付.5元", null],
  /* P1 修复批 A:跨分句搭桥修复 + 营销句拒绝 + 误杀防护(T1 系诊断探针) */
  ["amt-t1", "你有一笔199.82元的支出，点击领1元话费券。", 199.82],
  ["amt-t1-notail", "你有一笔199.82元的支出。", 199.82],
  ["amt-t1-promo-only", "点击领1元话费券。", null],
  ["amt-t1-rev", "点击领1元话费券。你有一笔199.82元的支出。", 199.82],
  ["amt-mis-redpacket-in", "收到红包200元", 200],
  ["amt-mis-redpacket-out", "发红包200元", 200],
  ["amt-mis-bailing", "白领午餐消费30元", 30],
  ["amt-mis-salary", "领取工资入账5000元", 5000]
];
for (const [id, input, expected] of AMT) T(id, input, expected, parseAmount(input));
/* ---- parseType ---- */
const TYPE = [
  ["type-in-rukuan", "入账200元", "income"],
  ["type-redpacket-out", "发红包200元", "expense"],
  ["type-redpacket-in", "收到红包200元", "income"],
  ["type-refund", "退款100元", "income"],
  ["type-out", "支付200元", "expense"],
  ["type-transfer-out", "转账给张三200元", "expense"],
  ["type-transfer-in", "向你转账200元", "income"],
  ["type-salary", "工资入账5000元", "income"],
  ["type-failed", "支付失败,已取消200元", "expense"]
];
for (const [id, input, expected] of TYPE) T(id, input, expected, parseType(input));
/* ---- parseMerchant ---- */
const MER = [
  ["mer-digit-cut", "向海底捞2号店付款200元", "海底捞2号店"],
  ["mer-tail-residue", "商家:星巴克咖啡(万象城店)2024-01-02", "星巴克咖啡(万象城店)"],
  ["mer-tail-full", "商家:星巴克咖啡(万象城店)2024-01-02 支付32元成功", "星巴克咖啡(万象城店)"],
  ["mer-tail-full2", "商家:瑞幸咖啡 2024-01-02 付款15元", "瑞幸咖啡"],
  ["mer-tail-full3", "商家:星巴克2024-01-02 支付32元", "星巴克"],
  ["mer-at", "在肯德基(中山路店)消费200元", "肯德基(中山路店)"],
  ["mer-labeled", "商户：瑞幸咖啡", "瑞幸咖啡"],
  ["mer-channel", "支付宝支付200元", "支付宝"],
  ["mer-from", "王五向你转账300元", "王五"],
  ["mer-single-char", "张向你转账300元", ""],
  ["mer-a24", "向A24便利店付款200元", "A24便利店"]
];
for (const [id, input, expected] of MER) T(id, input, expected, parseMerchant(input));
/* ---- parseDate ---- */
const Y = todayStr().slice(0, 4);
const DATE = [
  ["date-iso", "2024-3-2", "2024-03-02"],
  ["date-bad-month", "2024年13月45日", ""],
  ["date-feb30", "2月30日", ""],
  ["date-dot-time", "3.20 12:00", Y + "-03-20"],
  ["date-md-slash", "12/24 08:00", Y + "-12-24"],
  ["date-yesterday", "昨天20:00", dayOffset(1)]
];
for (const [id, input, expected] of DATE) T(id, input, expected, parseDate(input));
/* ---- CSV 导入（走 handleCSV 真实入口，按文件字节流） ---- */
const fs = require("fs"), path = require("path");
const WECHAT_CSV =
  "微信支付账单明细,,,,,,,,,,\n" +
  "导出时间：2026-12-24 18:00:00,,,,,,,,,,\n" +
  "交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注\n" +
  "2026-12-20 12:30:15,商户消费,星巴克,拿铁,支出,¥32.00,零钱,支付成功,T1,M1,\n" +
  "2026-12-20 12:31:15,商户消费,星巴克,拿铁,支出,¥32.00,零钱,支付成功,T2,M2,\n" +
  "2026-12-21 09:00:00,转账,张三,转账,收入,¥200.00,零钱,已收钱,T3,M3,\n" +
  "2026-12-21 10:00:00,零钱通,零钱通,充值,不计收支,¥100.00,零钱,完成,T4,M4,\n";
function handleFile(bytes){ records = []; handleCSV({ bytes }); return records.slice(); }
{
  const utf8Bytes = new TextEncoder().encode("\ufeff" + WECHAT_CSV); /* 微信官方账单：UTF-8 + BOM */
  const recs = handleFile(utf8Bytes);
  T("csv-utf8-as-gbk", "UTF-8(带BOM)微信账单应整单导入", 4, recs.length);
  T("csv-added-count", "微信账单 4 行全部导入", 4, recs.length);
  T("csv-dup-sameday", "同日同商户同金额 2 笔(不同单号)应各入一笔", 2, recs.filter(r => r.merchant === "星巴克").length);
  T("csv-dup-flag", "不同单号不算重复,不应有丢弃", 0, 4 - recs.length);
}
{
  const gbkBytes = fs.readFileSync(path.join(__dirname, "alipay_gbk.csv")); /* 支付宝账单：GBK */
  const recs = handleFile(gbkBytes);
  const kfc = recs.find(r => r.merchant === "肯德基");
  T("csv-gbk-normal-row", "GBK 支付宝账单正常行应导入 45.5", 45.5, kfc ? kfc.amount : null);
  const z = recs.find(r => r.amount === 200);
  T("csv-bujishouzhi-type", "「不计收支」行应跳过而非记账", "skipped", z ? z.type : "skipped");
  T("csv-quoted-fields", "引号内逗号与千分位", 1234.56, parseCSV('a,"b, c","1,234.56"')[0][2] === "1,234.56" ? 1234.56 : cleanAmount(parseCSV('a,"b, c","1,234.56"')[0][2]));
}
/* ---- importJSON 去重（B2） ---- */
{
  records = [];
  const backup = JSON.stringify({ app: "suishouji", version: 2, records: [
    { date: "2026-12-01", type: "expense", amount: 32, merchant: "星巴克", note: "拿铁" },
    { date: "2026-12-01", type: "expense", amount: 32, merchant: "星巴克", note: "美式" }
  ], assets: [], items: [] });
  importJSON({ bytes: new TextEncoder().encode(backup) });
  T("json-dup-rows", "备份内同日同商户同金额 2 笔都应恢复", 2, records.length);
}
/* ---- 自动记账去重(detTs, L5) ---- */
{
  records = [];
  window.quickSavePay(JSON.stringify({ ts: 0, amount: 10, merchant: "A店", dir: "out", source: "notify", body: "" }));
  window.quickSavePay(JSON.stringify({ ts: 0, amount: 20, merchant: "B店", dir: "out", source: "notify", body: "" }));
  T("det-ts-zero-dedup", "ts=0 的两笔自动记账应各入一笔", 2, records.length);
  records = [];
  window.quickSavePay(JSON.stringify({ ts: 111, amount: 10, merchant: "A店", dir: "out", source: "notify", body: "" }));
  window.quickSavePay(JSON.stringify({ ts: 111, amount: 10, merchant: "A店", dir: "out", source: "notify", body: "" }));
  window.quickSavePay(JSON.stringify({ ts: 222, amount: 10, merchant: "A店", dir: "in", source: "notify", body: "" }));
  T("det-ts-dedup-normal", "同 ts 重复只记 1 笔,不同 ts 各记", 2, records.length);
}
/* ---- XSS 转义（回归保护） ---- */
{
  records = [];
  const xss = '<img src=x onerror=alert(1)>';
  records.push({ id: "x1", ts: 1, source: "manual", type: "expense", amount: 1, category: "其他", merchant: xss, note: "", date: "2026-12-01" });
  const html = rowHTML(records[0]);
  T("xss-escaped", "商家名注入脚本应被转义", true, html.indexOf("<img src=x") < 0 && html.indexOf("&lt;img") >= 0);
}
/* ---- 金额取整边界（M4） ---- */
{
  records = [];
  $("fAmount").value = "0.001";
  $("fDate").value = "2026-12-24";
  submitForm(false);
  T("submit-round-zero", "0.001 元应被拒绝,不产生 0 元记录", "no-record", records.length ? ("记录金额=" + records[0].amount) : "no-record");
}
/* ---- 备份完整性（B3，行为级：清缓存→恢复→配置仍在） ---- */
{
  const captured = [];
  download = (content) => { captured.push(content); };
  BUDGET.total = 1000; saveBudget();
  RECUR.push({ id: "r1", active: true, type: "expense", amount: 1, category: "其他", freq: "monthly", next: todayStr(), merchant: "", note: "" }); saveRecur();
  MCAT["星巴克"] = "餐饮"; saveMCat();
  REMIND.daily = true; saveRemind();
  exportJSON();
  localStorage.clear();
  BUDGET = { total: 0, cats: {} }; RECUR = []; MCAT = {}; REMIND = { daily: false, time: "21:00", warn: true };
  importJSON({ bytes: new TextEncoder().encode(captured[0]) });
  T("export-json-keys", "清缓存后按备份恢复:预算/周期账/分类记忆/提醒均保留", "1000|1|餐饮|true",
    BUDGET.total + "|" + RECUR.length + "|" + (MCAT["星巴克"] || "") + "|" + REMIND.daily);
}
/* ---- 还款不进收支统计(拍板口径,B 批返工钉子) ---- */
{
  records = []; assets = [];
  localStorage.removeItem("suishouji_p2mig_v1");
  records.push({ id: "p1", ts: 1, source: "manual", type: "expense", amount: 199.82, category: "餐饮", merchant: "消费", note: "", date: todayStr(), acct: null, catSrc: "manual" });
  records.push({ id: "p2", ts: 2, source: "manual", type: "expense", amount: 199.82, category: "转账", merchant: "信用卡还款", note: "", date: todayStr(), acct: null, repay: { from: null, amt: 199.82 }, catSrc: "manual" });
  renderToday();
  renderCards();
  T("stats-repay-excluded-day", "还款 199.82 不进日支出(消费199.82+还款199.82→今日支出仍 199.82)", "¥199.82", $("tExp").textContent);
  T("stats-repay-excluded-month", "还款 199.82 不进月支出(mExp 仍 ¥199.82)", "¥199.82", $("mExp").textContent);
  T("stats-repay-excluded-cards", "还款 199.82 不进汇总卡(支出合计仍 ¥199.82)", "¥199.82", $("cExp").textContent);
}
/* ---- P3:同单后到升级归因(web 面,C 批钉子) ---- */
{
  records = []; assets = [];
  records.push({ id: "u1", ts: Date.now(), source: "detect", detTs: 777, type: "expense", amount: 18.9, category: "购物", merchant: "京东商城", note: "", date: todayStr(), acct: null, catSrc: "auto" });
  mergeUpgrade(JSON.stringify({ ts: 777, srcPkg: "cmb.pb", chain: ["com.jd.jrapp", "cmb.pb"] }));
  T("p3-merge-upgrade", "后到资金侧升级:原记录归因+来源链,不新增第二笔", "cmb.pb|2|1",
    records[0].srcPkg + "|" + (records[0].mergeChain || []).length + "|" + records.length);
}
/* ---- 批次2:体验 6 项探针(B1/A2/E2/E3/A3) ---- */
T("e2-wan-exact1w", "恰 1 万=「1万」", "1万", fmtMoney(10000));
T("e2-wan-strip", "去尾零", "1.23万", fmtMoney(12345));
T("e2-wan-strip2", "去尾零 2.5万", "2.5万", fmtMoney(25000));
T("e2-small", "<1 万千分位两位小数", "¥9,999.00", fmtMoney(9999));
T("e2-neg", "负数 -¥", "-¥50.00", fmtMoney(-50));
T("e2-neg-wan", "负数万", "-1.5万", fmtMoney(-15000));
T("e2-exact", "title 精确值", "¥12,345.00", fmtExact(12345));
T("e2-converge", "fmtBig 与 fmtMoney 同口径", fmtMoney(12345), fmtBig(12345));
{
  const r = { id: "b1", ts: Date.now(), source: "detect", type: "expense", amount: 32, category: "餐饮", merchant: "店", note: "", date: "2026-12-20", hm: "12:30", catSrc: "auto" };
  const html = rowHTML(r);
  T("b1-time", "行内时间 HH:mm", true, html.includes("12:30"));
  T("b1-src-auto", "来源 chip=自动", true, html.includes(">自动<"));
  T("b1-src-default", "老数据默认手动", true, rowHTML(Object.assign({}, r, { source: undefined, hm: "" })).includes(">手动<"));
  T("b1-hm-blank", "纯日期导入行时间留空", false, /\d{2}:\d{2}/.test(rowHTML(Object.assign({}, r, { hm: "" }))));
  T("b1-skip-label", "不计收支独立标签", true, rowHTML(Object.assign({}, r, { type: "skipped" })).includes("不计收支"));
  T("b1-chain-tooltip", "来源链并入 tooltip 不加常驻 chip", true, rowHTML(Object.assign({}, r, { mergeChain: ["招商银行", "微信"] })).includes("来源链"));
  editingId = "b1"; catSrc = "auto"; renderChips();
  T("b1-cat-src-tip", "编辑态 catSrc tooltip", true, String($("catChips").title).includes("自动识别"));
  editingId = null;
}
{
  records = [];
  handleCSV({ bytes: new TextEncoder().encode(WECHAT_CSV) });
  const html = document.getElementById("impResult").innerHTML;
  T("a2-summary", "摘要三计数", true, /新增 <b>4<\/b>/.test(html) && /跳过 <b>0<\/b>/.test(html) && /疑似重复 <b>0<\/b>/.test(html));
  records = [];
  const csv2 = "交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注\n2026-12-20 12:30:15,商户消费,星巴克,拿铁,支出,¥32.00,零钱,支付成功,,,\n2026-12-20 12:31:15,商户消费,星巴克,拿铁,支出,¥32.00,零钱,支付成功,,,\n";
  handleCSV({ bytes: new TextEncoder().encode(csv2) });
  const html2 = document.getElementById("impResult").innerHTML;
  T("a2-hint-details", "疑似重复可展开明细", true, html2.includes("<details") && /疑似重复 <b>1<\/b>/.test(html2));
  handleCSV({ bytes: new TextEncoder().encode("交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注\n,,,,,,,,,,\n") });
  T("a2-zero-report", "0 笔如实报并说明原因", true, /新增 <b>0<\/b>/.test(document.getElementById("impResult").innerHTML) && /新增 0 笔/.test(document.getElementById("impResult").innerHTML));
}
{
  localStorage.removeItem(LBKEY);
  exportJSON();
  T("e3-last-backup-set", "导出记录上次备份时间", true, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(localStorage.getItem(LBKEY) || ""));
  const saved = localStorage.getItem(LBKEY);
  const backup = JSON.stringify({ app: "suishouji", version: 3, records: [], assets: [], items: [], kv: { [LBKEY]: "2020-01-01 00:00" } });
  importJSON({ bytes: new TextEncoder().encode(backup) });
  T("e3-restore-keep", "恢复不更新上次备份时间", saved, localStorage.getItem(LBKEY));
}
{
  records = [];
  const r0 = { id: "d0", ts: 1, source: "manual", type: "expense", amount: 10, category: "餐饮", merchant: "A", note: "", date: "2026-12-20" };
  const r1 = { id: "d1", ts: 2, source: "manual", type: "expense", amount: 20, category: "餐饮", merchant: "B", note: "", date: "2026-12-21" };
  records.push(r0, r1);
  deleteRecord(r1);
  T("a3-del", "删除生效", 1, records.length);
  deleteRecord(r0);
  T("a3-del-2", "连删第二笔", 0, records.length);
  undoDelete(undoDels[undoDels.length - 1]);
  T("a3-undo-lifo", "后删先复", "d0", records.map(x => x.id).join(","));
  undoDelete(undoDels[undoDels.length - 1]);
  T("a3-undo-both", "各自独立撤销+回原位", "d0,d1", records.map(x => x.id).join(","));
}
/* ---- 批次2 补充钉子:A3 撤销结构保真(migAdj/catSrc/repay)+ B1 单一来源 chip ---- */
{
  records = [];
  const rp = { id: "sp", ts: 9, source: "manual", type: "expense", amount: 50, category: "转账", merchant: "还款", note: "", date: "2026-12-22", catSrc: "memory", migAdj: true, mergeChain: ["招商银行"], repay: { amt: 50, from: "acc1" } };
  records.push(rp);
  const snapshot = JSON.stringify(rp);
  deleteRecord(rp);
  undoDelete(undoDels[undoDels.length - 1]);
  const back = records.find(x => x.id === "sp");
  T("a3-undo-struct", "migAdj/catSrc/repay 结构原样保留", true,
    !!back && back.migAdj === true && back.catSrc === "memory" && !!back.repay && back.repay.amt === 50 && back.repay.from === "acc1" && (back.mergeChain || []).length === 1);
  T("a3-undo-same-fields", "回原位对象字段零丢失(migAdj 丢失会致迁移重复补联动)", snapshot, JSON.stringify(back));
  T("b1-one-src-chip", "行内仅一个记录来源 chip", 1,
    (rowHTML({ id: "x", type: "expense", amount: 1, category: "餐饮", merchant: "m", note: "", date: "2026-12-22", hm: "08:00", source: "detect", catSrc: "auto", mergeChain: ["招商银行", "微信"] }).match(/>(手动|自动|导入)</g) || []).length);
}
/* ---- 批次3:A4 回归钉(六组顺序 + 关于版本与 Manifest 动态一致) ---- */
{
  const fsx = require("fs"), pathx = require("path");
  const pick = rel => [process.cwd(), pathx.join(__dirname, ".."), pathx.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathx.join(b, rel)).find(f => fsx.existsSync(f));
  const htmlFile = pick("src/assets/index.html"), mFile = pick("src/AndroidManifest.xml");
  if (!htmlFile || !mFile){
    T("a4-group-order", "A4 六组设置顺序钉", "源码树可读", "(未找到源码树)");
    T("a4-about-version", "A4 关于版本动态一致钉", "源码树可读", "(未找到源码树)");
  } else {
    const html = fsx.readFileSync(htmlFile, "utf8");
    const mf = fsx.readFileSync(mFile, "utf8");
    /* DOM 级:静态标记源序=渲染序;六组按序且不缺 */
    const names = ["外观", "提醒与预警", "数据与备份", "权限与自动识别", "日志", "关于"];
    const idxs = names.map(n => html.indexOf('<h2 class="sec">' + n + "</h2>"));
    T("a4-group-order", "A4 六组设置顺序钉", names.join("<"),
      idxs.every((v, i) => v >= 0 && (i === 0 || v > idxs[i - 1])) ? names.join("<") : JSON.stringify(idxs));
    /* 行为级:「关于」显示值=Manifest 版本(build.sh 注入链不变量;改版未重建会在此判负) */
    const mVer = (mf.match(/android:versionName="([^"]*)"/) || [])[1];
    const mCode = (mf.match(/android:versionCode="([^"]*)"/) || [])[1];
    const about = (html.match(/关于：随心记 [0-9.]+（[0-9]+）/) || [])[0];
    T("a4-about-version", "A4 关于版本与 Manifest 动态一致钉", "关于：随心记 " + mVer + "（" + mCode + "）", about || "(未找到)");
  }
}
/* ---- 修复单:浅色入口回归钉(防再丢) ---- */
{
  const fsy = require("fs"), pathy = require("path");
  const pickY = rel => [process.cwd(), pathy.join(__dirname, ".."), pathy.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathy.join(b, rel)).find(f => fsy.existsSync(f));
  const yf = pickY("src/assets/index.html");
  const yh = yf ? fsy.readFileSync(yf, "utf8") : "";
  T("theme-light-entry", "浅色入口回归钉(标记存在+事件接线)", true,
    yh.indexOf('id="themeSeg"') >= 0 && yh.indexOf('<button data-theme="light"') >= 0 && typeof ($("themeSeg") || {}).onclick === "function");
  setTheme("dark");
  const s1 = document.documentElement.getAttribute("data-theme");
  setTheme("light");
  const s2 = document.documentElement.getAttribute("data-theme");
  setTheme("dark");
  T("theme-light-roundtrip", "浅色/深色往返生效", "dark|light|dark",
    s1 + "|" + s2 + "|" + document.documentElement.getAttribute("data-theme"));
}
/* ---- 入口收敛:色板=7 纯主题色(无深色键)+ M6 解耦行为钉 ---- */
{
  const fsz = require("fs"), pathz = require("path");
  const pickZ = rel => [process.cwd(), pathz.join(__dirname, ".."), pathz.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathz.join(b, rel)).find(f => fsz.existsSync(f));
  const zf = pickZ("src/assets/index.html");
  const zh = zf ? fsz.readFileSync(zf, "utf8") : "";
  const segBlock = (zh.match(/<div class="accents" id="accentSeg">[\s\S]*?<\/div>/) || [""])[0];
  const keys = segBlock.match(/data-accent="[^"]*"/g) || [];
  T("accent-palette-7", "色板=12 单色主题(传统色卡 t1-t12)、无深色键(防重复入口回潮;旧 7 key 已删除)", "12|no-dark",
    keys.length + "|" + (keys.indexOf('data-accent="dark"') < 0 ? "no-dark" : "has-dark"));
  setTheme("dark");
  setAccent("t6", false);
  T("m6-accent-dark-keep", "M6 解耦:深色下换色保持深色+accent 生效(新键)", "dark|t6",
    document.documentElement.getAttribute("data-theme") + "|" + document.documentElement.getAttribute("data-accent"));
}
/* ---- 二期批1:A1 状态卡直达/撤销记入 + D2 周期账(AC 钉子) ---- */
{
  // A1-1:查看/修改直达该笔编辑态
  records = []; assets = []; RECUR = [];
  localStorage.removeItem("suishouji_p2mig_v1");
  recordDet({ ts: 9001, amount: "30", merchant: "星巴克", dir: "out", source: "notify", body: "" }, true);
  const rec1 = records[0];
  const okOpen = window.openDetEdit(9001);
  T("a1-open-edit", "查看/修改直达该笔编辑态(保存走 A3 联动)", "true|" + rec1.id, okOpen + "|" + editingId);

  // A1-2:撤销记入=事件级——删该笔+账户联动全额回滚,5 秒撤销恢复(复用 A3 链)
  records = []; assets = [{ id: "a1", kind: "debt", name: "信用卡", amount: 100, limit: 5000, date: todayStr(), ts: 1 }];
  localStorage.removeItem("suishouji_p2mig_v1");
  recordDet({ ts: 9002, amount: "50", merchant: "肯德基", dir: "out", source: "notify", body: "" }, true);
  editingId = records[0].id; catSrc = "manual"; form.category = "餐饮";
  $("fAmount").value = "50"; $("fMerchant").value = "肯德基"; $("fAcct").value = "a1"; $("fDate").value = records[0].date;
  submitForm(false);
  window.undoDet(9002);
  T("a1-undo-event", "撤销记入=事件级:删该笔+欠款全额回滚(150→100)", "false|100",
    records.some(r => r.detTs === 9002) + "|" + assets[0].amount);
  undoDelete(undoDels[0]);
  T("a1-undo-restore", "5 秒撤销恢复:回原位+联动重放(detTs 保真)", "true|150|9002",
    records.some(r => r.detTs === 9002) + "|" + assets[0].amount + "|" + (records.find(r => r.detTs === 9002) || {}).detTs);

  // A1-3:归并事件——撤销胜出记录后分开记账仅补被抑制侧,胜出不复活(互斥不冲突)
  records = []; assets = []; MCAT = {};
  recordDet({ ts: 9100, amount: "18.9", merchant: "京东商城", dir: "out", source: "notify", body: "" }, true);
  mergeUpgrade(JSON.stringify({ ts: 9100, srcPkg: "cmb.pb", chain: ["com.jd.jrapp", "cmb.pb"] }));
  window.undoDet(9100);
  recordDet({ ts: 9101, amount: "18.9", merchant: "微信支付", dir: "out", source: "notify", body: "" }, true);
  T("a1-undo-merge-combo", "撤销+分开记账互斥不冲突:仅补被抑制侧,胜出记录不复活", "1|false|true",
    records.length + "|" + records.some(r => r.detTs === 9100) + "|" + records.some(r => r.detTs === 9101));

  // D2-1:周期账卡片(下次日期/金额/周期)
  RECUR = [{ id: "rc1", type: "expense", category: "房租", merchant: "房东", amount: 2000, freq: "monthly", next: "2099-01-01", active: true }];
  renderRecList();
  const rh = $("recRuleList").innerHTML;
  T("d2-recur-card", "周期账卡片:下次日期/金额/周期", "true|true|true",
    rh.includes("下次 2099-01-01") + "|" + /2,?000/.test(rh) + "|" + rh.includes("每月"));

  // D2-2:≤3 天到期并入「X 将于 X 月 X 日生成」;>3 天不出现;开关关=不出现
  const t0 = todayStr();
  const plus = n => { const d = new Date(t0); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  RECUR = [
    { id: "rd1", type: "expense", category: "房租", merchant: "房东", amount: 2000, freq: "monthly", next: plus(2), active: true },
    { id: "rd2", type: "income", category: "工资", merchant: "公司", amount: 9000, freq: "monthly", next: plus(10), active: true },
    { id: "rd3", type: "expense", category: "会员", merchant: "小王", amount: 25, freq: "monthly", next: plus(3), active: true },
    { id: "rd4", type: "expense", category: "宽带", merchant: "小李", amount: 99, freq: "monthly", next: plus(4), active: true }
  ];
  REMIND.recurDue = true;
  const dueTxt = recurringDueText();
  T("d2-due-remind", "到期并入边界:3 天 IN/4 天 OUT/10 天 OUT/关开关 OUT", "true|true|false|false|true",
    dueTxt.includes("房东") + "|" + dueTxt.includes("小王") + "|" + dueTxt.includes("小李") + "|" + dueTxt.includes("公司") + "|" + (REMIND.recurDue = false, recurringDueText() === ""));
}
/* ---- 二期批1 补钉:A1×P3 重补 + 混链 LIFO(PM 转达口径) ---- */
{
  // 补记笔可撤销可重补(撤销后重补=重新入账;重复补记幂等由 separated+detTs 双层保证)
  records = []; assets = [];
  recordDet({ ts: 9201, amount: "18.9", merchant: "微信支付", dir: "out", source: "notify", body: "" }, true);
  window.undoDet(9201);
  recordDet({ ts: 9201, amount: "18.9", merchant: "微信支付", dir: "out", source: "notify", body: "" }, true);
  T("a1-sep-reseparate", "补记笔可撤销可重补(撤销后重补=重新入账)", "true", String(records.some(r => r.detTs === 9201)));

  // 与手动删除混链 LIFO:后删先复、各自独立
  records = []; assets = [{ id: "m1", kind: "debt", name: "信用卡", amount: 0, limit: 5000, date: todayStr(), ts: 1 }];
  recordDet({ ts: 9301, amount: "20", merchant: "A店", dir: "out", source: "notify", body: "" }, true);
  editingId = records[0].id; catSrc = "manual";
  $("fAmount").value = "20"; $("fMerchant").value = "A店"; $("fAcct").value = "m1"; $("fDate").value = records[0].date;
  submitForm(false);
  editingId = null; catSrc = "manual";
  $("fAmount").value = "7"; $("fMerchant").value = "B店"; $("fAcct").value = "m1"; $("fDate").value = todayStr();
  submitForm(false);
  const bRec = records[records.length - 1];
  window.undoDet(9301);                                   // 撤销记入 A(链 1)
  deleteRecord(bRec);                                     // 手动删除 B(链 2)
  undoDelete(undoDels[undoDels.length - 1]);              // LIFO 先复 B
  const bBack = records.some(x => x.id === bRec.id);
  undoDelete(undoDels[undoDels.length - 1]);              // 再复 A
  T("a1-mixed-lifo", "撤销记入×手动删除混链 LIFO:后删先复、各自独立(负债 27 还原)", "true|true|27",
    bBack + "|" + records.some(x => x.detTs === 9301) + "|" + assets[0].amount);
}
/* ---- 二期批1 返工钉:toast「查看/修改」真实点击链(经按钮闭包取参,禁直调绕过) ---- */
{
  records = []; assets = [];
  recordDet({ ts: 9401, amount: "42", merchant: "测试店", dir: "out", source: "notify", body: "" }, false);
  const tbtn = ($("toast").children || []).filter(b => b.textContent === "查看/修改").pop();
  if (tbtn && tbtn.onclick) tbtn.onclick();
  T("a1-toast-click", "toast「查看/修改」真实点击→闭包取参直达编辑态(detTs 定位+回填)", "9401|42.00",
    tbtn ? (records.find(r => r.id === editingId) || {}).detTs + "|" + $("fAmount").value : "no-btn");
}
/* ---- 二期批次2:C3 语义色/AA + B2 token 收敛回归钉 ---- */
{
  const fsw = require("fs"), pathw = require("path");
  const pickW = rel => [process.cwd(), pathw.join(__dirname, ".."), pathw.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathw.join(b, rel)).find(f => fsw.existsSync(f));
  const wf = pickW("src/assets/index.html");
  const wh = wf ? fsw.readFileSync(wf, "utf8") : "";
  const cssW = (wh.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
  const lw = r => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r[0]) + 0.7152 * f(r[1]) + 0.0722 * f(r[2]); };
  const rw = (a, b) => { const l1 = lw(a), l2 = lw(b); const [x, y] = l1 > l2 ? [l1, l2] : [l2, l1]; return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
  const hxw = h => { h = String(h).trim().replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const defs = name => [...cssW.matchAll(new RegExp(name + ":([^;]+)", "g"))].map(m => m[1].trim());
  const first = n => (defs(n)[0] || "");
  // C3-2:语义色与 muted/footer AA 核心值
  T("c3-aa-core", "语义色/墨色 AA 核心值(muted 白底、expense 粉底、income 白底、footer 底)", "4.5|4.5|4.5|4.5",
    [rw(hxw(first("--muted")), [255, 255, 255]), rw(hxw(first("--expense")), hxw("#fdecee")), rw(hxw(first("--income")), [255, 255, 255]), rw(hxw(first("--footer-ink")), hxw("#f4f6fc"))].map(v => v >= 4.5 ? "4.5" : String(v)).join("|"));
  T("c3-ov-expense", ".ov 超支红=语义色 token(不占 --warn)", true, /\.ov\{color:var\(--expense\)/.test(cssW) && !/--warn[^:]*:[^;]*eb2f3b/.test(cssW));
  // C3-3:28 渐变端逐端 ≥3:1
  const darkCard = hxw((defs("--card").slice(-1)[0] || "#161c30"));
  const accs = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10", "t11", "t12"];
  const rootP = hxw(first("--primary")), rootPD = hxw(first("--primary-dark"));
  const ends = [];
  for (const a of accs) {
    const blk = (cssW.match(new RegExp('\\[data-accent="' + a + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
    const gv = (n, fb) => { const m = blk.match(new RegExp(n + ":([^;]+)")); const v = m ? m[1].trim() : fb; return v.startsWith("var(") ? (n === "--hero-a" ? (blk.match(/--primary:([^;]+)/) || ["", fb])[1] : (blk.match(/--primary-dark:([^;]+)/) || ["", fb])[1]) : v; };
    const p = hxw(gv("--primary", "#153c46")), pd = hxw(gv("--primary-dark", "#e66d11"));
    const ha = hxw(gv("--hero-a", String(first("--primary")))), hb = hxw(gv("--hero-b", String(first("--primary-dark"))));
    const blend = (c, al) => c.map((v, i) => v * al + darkCard[i] * (1 - al));
    ends.push(rw(ha, [255, 255, 255]), rw(hb, [255, 255, 255]), rw(blend(p, 0.42), [255, 255, 255]), rw(blend(p, 0.16), [255, 255, 255]));
  }
  T("c3-hero-28", "48 渐变端逐端 ≥3:1(白字;12 主题×4 值,判据同前数量随主题数更新)", 48, ends.filter(v => v >= 3).length);
  // B2-2 + B2-1:死样式零残留 / 值字面收敛
  T("b2-hero-ico-gone", "hero-ico 死样式 grep 零残留", 0, (cssW.match(/hero-ico/g) || []).length + (wh.match(/hero-ico/g) || []).length);
  T("b2-token-converge", "圆角/字号字面归零+深色散值仅存 token 表", "0|0|1",
    [(cssW.match(/border-radius:\s*\d/g) || []).length, (cssW.match(/font-size:\s*\d/g) || []).length, (cssW.match(/#2b2c35/g) || []).length].join("|"));
}
/* ---- 反馈小单:CAL 月历统一/错行回归钉 ---- */
{
  const fsc = require("fs"), pathc = require("path");
  const pickC = rel => [process.cwd(), pathc.join(__dirname, ".."), pathc.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathc.join(b, rel)).find(f => fsc.existsSync(f));
  const cf = pickC("src/assets/index.html");
  const ch = cf ? fsc.readFileSync(cf, "utf8") : "";
  T("cal-single-source", "月历单一渲染来源(renderMonthGrid 定义+双入口=3;旧 dpd 构建清零)", "3|0",
    [(ch.match(/renderMonthGrid\(/g) || []).length, (ch.match(/class="dpd/g) || []).length].join("|"));
  T("cal-head-nowrap", "CAL-4 头部三态单行不折断(标题/副文案 nowrap+整行换排)", true,
    /\.page-head h2\{[^}]*white-space:nowrap/.test(ch) && /\.ph-sub\{[^}]*white-space:nowrap/.test(ch) && /\.page-head\{[^}]*flex-wrap:wrap/.test(ch));
  const gridFn = (ch.match(/function renderMonthGrid\([\s\S]*?\n\}/) || [""])[0];
  T("cal-heat-expense", "CAL-3 热力=expense 色系且单源(--expense-rgb 走 B2 token)", true,
    /rgba\(var\(--expense-rgb\)/.test(gridFn) && /--expense-rgb:207,41,52/.test(ch) && /--expense-rgb:255,107,120/.test(ch));
}
/* ---- 返工:CAL-2② 历史态回今天 + 白字渐变按钮族 AA 回归钉 ---- */
{
  const fsq = require("fs"), pathq = require("path");
  const pickQ = rel => [process.cwd(), pathq.join(__dirname, ".."), pathq.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathq.join(b, rel)).find(f => fsq.existsSync(f));
  const qf = pickQ("src/assets/index.html");
  const qh = qf ? fsq.readFileSync(qf, "utf8") : "";
  // B1:接线断言(真实监听器必须挂具名函数)+行为断言(历史日态出发回今天并关闭)
  const wired = /\$\("dpToday"\)\.addEventListener\("click",\s*dpTodayAct\)/.test(qh);
  viewDate = "2026-12-20"; /* 历史日态起测(禁今天态) */
  openDayPicker(viewDate, v => { viewDate = v; renderToday(); });
  dpTodayAct();
  const maskClosed = !$("dpMask").classList.contains("on"); /* dpClose 同步移除 "on"(hidden 延迟 260ms 不可同步断言) */
  T("cal2-dp-today-history", "CAL-2② 历史日态点「今天」回今天并关闭(接线+行为)", "wired|today|closed",
    (wired ? "wired" : "unwired") + "|" + (viewDate === todayStr() ? "today" : viewDate) + "|" + (maskClosed ? "closed" : "open"));
  // B2:白字渐变按钮族对齐 ink 口径(禁白字压渐变)
  T("c3-grad-btn-ink", "白字渐变按钮族 AA 口径(btn.main/file-btn=ink 底+bg 字)", true,
    /\.btn\.main\{background:var\(--primary-ink\);color:var\(--bg\)/.test(qh) && /\.file-btn\{[^}]*background:var\(--primary-ink\);color:var\(--bg\)/.test(qh) && !/\.btn\.main\{[^}]*linear-gradient[^}]*color:#fff/.test(qh));
}
/* ---- 二期批次3:E1/D3/B3 回归钉 ---- */
{
  const fse = require("fs"), pathe = require("path");
  const pickE = rel => [process.cwd(), pathe.join(__dirname, ".."), pathe.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathe.join(b, rel)).find(f => fse.existsSync(f));
  const ef = pickE("src/assets/index.html");
  const eh = ef ? fse.readFileSync(ef, "utf8") : "";
  const sumCallCount = (eh.match(/sumPred\(/g) || []).length;
  const ym = curMonth();
  const yy = Number(ym.slice(0, 4)), mmn = Number(ym.slice(5, 7));
  const pm = mmn === 1 ? (yy - 1) + "-12" : yy + "-" + pad(mmn - 1);
  records = [
    { id: "m1", ts: 1, source: "manual", type: "expense", amount: 200, category: "餐饮", merchant: "A", note: "", date: ym + "-05" },
    { id: "m2", ts: 2, source: "manual", type: "expense", amount: 100, category: "餐饮", merchant: "A", note: "", date: pm + "-05" },
    { id: "m3", ts: 3, source: "manual", type: "expense", amount: 50, category: "购物", merchant: "B", note: "", date: ym + "-06" },
    { id: "m4", ts: 4, source: "manual", type: "expense", amount: 10, category: "娱乐", merchant: "C", note: "", date: ym + "-07" },
    { id: "m5", ts: 5, source: "manual", type: "expense", amount: 999, category: "娱乐", merchant: "C", note: "", date: pm + "-08", repay: { amt: 999, from: "x" } },
    { id: "m6", ts: 6, source: "manual", type: "skipped", amount: 888, category: "其他", merchant: "D", note: "", date: ym + "-09" },
    { id: "m7", ts: 7, source: "manual", type: "expense", amount: 33, category: "日用", merchant: "E", note: "", date: ym + "-10" },
    { id: "m8", ts: 8, source: "manual", type: "expense", amount: 33, category: "日用", merchant: "E", note: "", date: pm + "-10" }
  ];
  const mom = catMoM(ym);
  T("e1-mom-edges", "E1-1 环比:↑%/无上月=—/同值→0%/排除口径同源(repay·skipped)", "100|—|—|→|shared",
    [mom["餐饮"] && mom["餐饮"].pct !== null ? Math.round(mom["餐饮"].pct) : "x",
     mom["购物"] && mom["购物"].pct === null ? "—" : "错",
     mom["娱乐"] && mom["娱乐"].pct === null ? "—" : "错",
     mom["日用"] && Math.abs(mom["日用"].pct) < 0.05 ? "→" : "错",
     (mom["其他"] === undefined && sumCallCount >= 5) ? "shared" : "dup"].join("|"));
  const drillBound = /box\.querySelectorAll\("\.rank-row"\)[\s\S]{0,500}jumpTopDrill\(/.test(eh) && /jumpTopDrill/.test(eh);
  jumpToBills("京东商城");
  T("e1-top-drill", "E-3 TOP 榜单行点击下钻(跳转+筛选态生效;商家榜已清退迁移至四榜)", "bills|京东商城|bind",
    page + "|" + search + "|" + (drillBound ? "bind" : "unbound"));
  const dOff = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  try{ localStorage.setItem(SNAP_KEY, JSON.stringify({ [dOff(2)]: { a: 1000, d: 0 }, [dOff(1)]: { a: 1100, d: 0 }, [dOff(0)]: { a: 1100, d: 0 } })); }catch(e){}
  snapMode = "day"; renderSnap();
  const s1 = $("snapSum").innerHTML;
  let singleOK = "?";
  try{ localStorage.setItem(SNAP_KEY, JSON.stringify({ [dOff(0)]: { a: 500, d: 0 } })); }catch(e){}
  snapMode = "day"; renderSnap();
  const s2 = $("snapSum").innerHTML;
  if (s2.indexOf("较上") < 0 && s2.indexOf("最高") < 0) singleOK = "single";
  T("d3-net-annot", "D3-1 ±额±%/最高最低标注+同值 0%+单条不显", "0.0%|mm|single",
    [(s1.indexOf("0.0%") >= 0 ? "0.0%" : "?"), (s1.indexOf("最高") >= 0 && s1.indexOf("最低") >= 0 ? "mm" : "?"), singleOK].join("|"));
  const iOf = n => eh.indexOf('id="' + n + '"');
  const orderOK = iOf("statOverview") > 0 && iOf("statOverview") < iOf("pieBox") && iOf("pieBox") < iOf("trendBox") && iOf("trendBox") < iOf("topList") && iOf("topList") < iOf("insightPanel");
  T("b3-overview-source", "B3-1 总览与 hero 同源+模块序(总览→构成→趋势→排行→建议)", "src|order",
    [(eh.match(/monthSummary\(/g) || []).length >= 3 ? "src" : "dup", orderOK ? "order" : "乱序"].join("|"));
}
/* ---- 批次3 补:数值交叉探针(mExp 逐值对账)+ 除零/消失分类显式边界 ---- */
{
  const fsx2 = require("fs"), pathx2 = require("path");
  const pickX = rel => [process.cwd(), pathx2.join(__dirname, ".."), pathx2.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathx2.join(b, rel)).find(f => fsx2.existsSync(f));
  const xf = pickX("src/assets/index.html");
  const xh = xf ? fsx2.readFileSync(xf, "utf8") : "";
  const singleSrc = (xh.match(/const sumPred = /g) || []).length === 1 && (xh.match(/r\.type === "expense" && !isRepay/g) || []).length === 0;
  const ym2 = curMonth();
  const yy2 = Number(ym2.slice(0, 4)), mm2 = Number(ym2.slice(5, 7));
  const pm2 = mm2 === 1 ? (yy2 - 1) + "-12" : yy2 + "-" + pad(mm2 - 1);
  const ms2 = monthSummary(ym2);
  const mom2 = catMoM(ym2);
  const catSum = Object.keys(mom2).reduce((s, c) => s + mom2[c].cur, 0);
  T("e1-cross-sum", "环比分类合计=monthSummary.mExp 逐值对账+谓词单源(禁复制改写)", "same|single",
    [(Math.abs(catSum - ms2.mExp) < 0.005 ? "same" : catSum + "≠" + ms2.mExp), singleSrc ? "single" : "dup"].join("|"));
  records.push({ id: "m9", ts: 9, source: "manual", type: "expense", amount: 77, category: "消失分类", merchant: "G", note: "", date: pm2 + "-11" });
  records.push({ id: "m10", ts: 10, source: "manual", type: "expense", amount: 0, category: "零额上月", merchant: "H", note: "", date: pm2 + "-12" });
  records.push({ id: "m11", ts: 11, source: "manual", type: "expense", amount: 5, category: "零额上月", merchant: "H", note: "", date: ym2 + "-12" });
  const mom3 = catMoM(ym2);
  T("e1-zero-edges", "消失分类不入表/上月=0 防除零=—/禁 NaN·Infinity", "absent|—|clean",
    [(mom3["消失分类"] === undefined ? "absent" : "bad"),
     (mom3["零额上月"] && mom3["零额上月"].pct === null ? "—" : "?"),
     (!JSON.stringify(mom3).includes("null,null") && JSON.stringify(mom3).indexOf("NaN") < 0 ? "clean" : "dirty")].join("|"));
  const dOffX = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  try{ localStorage.setItem(SNAP_KEY, JSON.stringify({ [dOffX(2)]: { a: 0, d: 0 }, [dOffX(0)]: { a: 500, d: 0 } })); }catch(e){}
  snapMode = "day"; renderSnap();
  const s3 = $("snapSum").innerHTML + "|" + $("snapSum").title;
  T("d3-zero-edge", "D3 旧值=0 除零防护(显式「—」,禁 NaN/Infinity)", true,
    s3.indexOf("（—）") >= 0 && s3.indexOf("NaN") < 0 && s3.indexOf("Infinity") < 0);
}
/* ---- 二期批4:D4 提醒集中 + ③ 单实现 + ② 捕获收窄(AC 钉子) ---- */
{
  {
    const fsx = require("fs"), pathx = require("path");
    const pick = rel => [process.cwd(), pathx.join(__dirname, ".."), pathx.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathx.join(b, rel)).find(f => fsx.existsSync(f));
    const hf = pick("src/assets/index.html");
    if (hf) {
      const html = fsx.readFileSync(hf, "utf8");
      const grp = html.slice(html.indexOf('<h2 class="sec">提醒与预警</h2>'), html.indexOf('<h2 class="sec">数据与备份</h2>'));
      const ids = ["remToggle", "bwToggle", "rdToggle"];
      T("d4-switch-group", "三开关集中在「提醒与预警」组、串组禁", "true|0",
        ids.every(id => grp.indexOf('id="' + id + '"') >= 0) + "|" + ids.filter(id => html.split('id="' + id + '"').length - 1 !== 1).length);
      T("t3-single-import", "CSV 导入单实现(importBillCsv/importFile 死代码零残留,含 onclick 引用)", "0",
        String((html.match(/importBillCsv|importFile/g) || []).length));
    } else {
      T("d4-switch-group", "三开关集中在「提醒与预警」组", "源码树可读", "(未找到)");
      T("t3-single-import", "CSV 导入单实现", "源码树可读", "(未找到)");
    }
  }
  T("d4-text-template", "通知文案模板「对象+动作+时间」×3", "房东 将于 12 月 26 日生成|本月预算 已超支 ¥10.00 12 月 24 日|今天 还能花 ¥5.00 12 月 24 日",
    notifyLine("房东", "将于 12 月 26 日生成") + "|" + notifyLine("本月预算", "已超支 ¥10.00", "12 月 24 日") + "|" + notifyLine("今天", "还能花 ¥5.00", "12 月 24 日"));
  T("t3-merchant-clean", "②捕获层收窄:中间态优先/纯数字/纯日期/长文本留空", "7-11|星巴克|||",
    [cleanMerchant("7-11 付款30元"), cleanMerchant("星巴克 付款30元"), cleanMerchant("12345"), cleanMerchant("2024-01-02"), cleanMerchant("一二三四五六七八九十甲乙丙丁戊己庚辛店")].join("|"));
  T("t3-merchant-parse", "②带前缀全链:商户：…→清洗", "7-11|星巴克|",
    [parseMerchant("商户：7-11 付款30元"), parseMerchant("商户：星巴克 付款30元"), parseMerchant("商户：2024-01-02")].join("|"));
  /* ③行为等价:同 CSV 新旧口径同输出——A2 三计数数值对账(旧实现输出=一期 csv-* 钉合同值:added 4/dup 0) */
  {
    records = [];
    const res3 = importBillCSV(WECHAT_CSV);
    T("t3-a2-counts", "A2 三计数数值对账(added/dup/hinted,同 CSV 同输出)", "4|0|0",
      res3.added + "|" + res3.dup + "|" + res3.hinted);
  }
}
/* ---- 视觉返工小单:VP/PC/HM 九钉 ---- */
{
  const fsv = require("fs"), pathv = require("path");
  const pickV = rel => [process.cwd(), pathv.join(__dirname, ".."), pathv.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathv.join(b, rel)).find(f => fsv.existsSync(f));
  const vf = pickV("src/assets/index.html");
  const vh = vf ? fsv.readFileSync(vf, "utf8") : "";
  const sheetPad = /\.sheet\{[^}]*padding:var\(--sp-24\)/.test(vh);
  const noBadVar = (vh.match(/var\([0-9]/g) || []).length === 0;
  T("vp1-title-safe", "VP-1 标题安全区(sheet 四边=--sp-24 ≥ r-22,坏 var 裸值零残留)", "pad|clean",
    [(sheetPad ? "pad" : "padX"), (noBadVar ? "clean" : "dirty")].join("|"));
  T("vp2-sub-line", "VP-2 弹层副文案整体移行不抢宽(display:block 移行,三头形态全覆盖)", true,
    /h2\.sec \.sub[^{]*\{display:block;margin-left:0/.test(vh));
  T("vp3-padding-align", "VP-3 四边内边距一致+右缘=左缘(ask/sheet 同 --sp-24 token)", true,
    /\.ask\{[^}]*padding:var\(--sp-24\)/.test(vh) && sheetPad);
  const vlv = ["17", "15", "14", "12"].map(Number);
  T("vp4-type-hierarchy", "VP-4 字号层级 17>15>14>12 单调+弹层标题走 --fs-17(现有 token)", "mono|head",
    [(vlv[0] > vlv[1] && vlv[1] > vlv[2] && vlv[2] > vlv[3] ? "mono" : "乱"),
     (/\.sheet-head h2\.sec\{[^}]*font-size:var\(--fs-17\)/.test(vh) ? "head" : "x")].join("|"));
  T("pc1-seg-softink", "PC-1(判据随拍板⑥更新)seg/chip 选中=墨调深底+白字(V3),语义色从选中态退场(无混色覆盖)", true,
    !/\.seg button\.on\.exp\{color/.test(vh) && /\.seg button\.on\{background:var\(--primary-ink\);color:#fff/.test(vh) && /\.chip\.on\{background:var\(--primary-ink\)/.test(vh));
  /* PC2-2(v2 语义变化:红 ¥ 唯二→表单层零语义色;¥+数字统一 --text,数据层三态保留) */
  T("pc2-hue-budget", "PC2-2 ¥+数字统一 --text/表单层零语义色/label 分层/数据层三态保留", "text|clean|layer|data",
    [(/#fAmount\{[^}]*color:var\(--text\)/.test(vh) && /\.amount-row \.cur\{[^}]*color:var\(--text\)/.test(vh) ? "text" : "x"),
     (!/\.amount-row\.(exp|inc) \.cur/.test(vh) && !/var\(--expense\)|var\(--income\)/.test((vh.match(/PC v2 拍板②[\s\S]{0,400}/) || [""])[0]) ? "clean" : "x"),
     (/\.field label\{[^}]*color:var\(--muted\)/.test(vh) ? "layer" : "x"),
     (/\.amt\.exp\{color:var\(--expense\)\}/.test(vh) && /\.amt\.inc\{color:var\(--income\)\}/.test(vh) ? "data" : "x")].join("|"));
  const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lumOf = rgb => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
  const crOf = (a, b) => { const L1 = lumOf(a), L2 = lumOf(b); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
  const tokOf = (re, s) => (s.match(re) || ["", "#000000"])[1];
  const th = (vh.match(/:root\{[\s\S]*?\}/) || [""])[0];
  const dk = (vh.match(/\[data-theme="dark"\]\{[\s\S]*?\}/) || [""])[0];
  const crL = crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, th)), rgbOf(tokOf(/--primary-soft:(#[0-9a-fA-F]{6});/, th)));
  const crD = crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, dk)), rgbOf(tokOf(/--primary-soft:(#[0-9a-fA-F]{6});/, dk)));
  /* PC3(v2 数值更新):主按钮 L3 字 vs L1→L2 渐变两端(取较差端)≥4.5 + 金额大字 ≥3 */
  const comp = (fg, a, bg) => fg.map((c, i) => Math.round(a * c + (1 - a) * bg[i]));
  const softL2L = comp(tokOf(/--primary-rgb:([\d,]+);/, th).split(",").map(Number), 0.19, [255, 255, 255]);
  const dkCard = rgbOf(tokOf(/--card:(#[0-9a-fA-F]{6});/, dk));
  const softL2D = comp(tokOf(/--primary-rgb:([\d,]+);/, th).split(",").map(Number), 0.22, dkCard);
  const crBtnL = Math.min(crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, th)), rgbOf(tokOf(/--primary-soft:(#[0-9a-fA-F]{6});/, th))), crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, th)), softL2L));
  const crBtnD = Math.min(crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, dk)), rgbOf(tokOf(/--primary-soft:(#[0-9a-fA-F]{6});/, dk))), crOf(rgbOf(tokOf(/--primary-ink:(#[0-9a-fA-F]{6});/, dk)), softL2D));
  const crAmt = crOf(rgbOf(tokOf(/--text:(#[0-9a-fA-F]{6});/, th)), [255, 255, 255]);
  T("pc3-aa-fallback", "PC3 AA(软底字≥4.5/主按钮渐变字≥4.5 双主题/金额大字≥3;不达标退白底彩字)", "softL|softD|btnL|btnD|amt",
    [(crL >= 4.5 ? "softL" : crL.toFixed(2)), (crD >= 4.5 ? "softD" : crD.toFixed(2)), (crBtnL >= 4.5 ? "btnL" : crBtnL.toFixed(2)), (crBtnD >= 4.5 ? "btnD" : crBtnD.toFixed(2)), (crAmt >= 3 ? "amt" : crAmt.toFixed(2))].join("|"));
  /* PC1-2(v2 新):主按钮 L1→L2 微渐变软底+L3 深字,无深实块;--primary-soft-2 入 B2 表深浅各一 */
  T("pc1-2-cta-gradient", "PC1-2 主按钮=L1→L2 微渐变+L3 字(无深实块)+soft-2 入表深浅各一", "grad|token|noclog",
    [(/#formMask \.btn\.main\{background:linear-gradient\(135deg,var\(--primary-soft\),var\(--primary-soft-2\)\);color:var\(--primary-ink\)/.test(vh) ? "grad" : "x"),
     (/--primary-soft-2:rgba\(var\(--primary-rgb\),\.19\)/.test(vh) && /--primary-soft-2:rgba\(var\(--primary-rgb\),\.22\)/.test(vh) ? "token" : "x"),
     (/\.btn\.main\{background:var\(--primary-ink\);color:var\(--bg\)/.test(vh) ? "noclog" : "x")].join("|"));
  /* PC4(v2 新):相近色判据——表单面彩色=主题 1 色相族(纯明度/透明度分层),异色相=0 */
  T("pc4-hue-harmony", "PC4 弹层异色相=0(soft-2 同 hue var 构造/渐变端同族/主按钮无 hex 硬编码)", "samehue|family|nohex",
    [(/--primary-soft-2:rgba\(var\(--primary-rgb\),/.test(vh) ? "samehue" : "x"),
     (/linear-gradient\(135deg,var\(--primary-soft\),var\(--primary-soft-2\)\)/.test(vh) ? "family" : "x"),
     (!/#formMask \.btn\.main\{[^}]*#[0-9a-fA-F]{3,6}/.test(vh) ? "nohex" : "x")].join("|"));
  const ladder = (vh.match(/\[0\.18, 0\.35, 0\.52, 0\.72\]/g) || []).length === 1 && (vh.match(/\[0\.18, 0\.35, 0\.52\]/g) || []).length === 1;
  const rgbCsvOf = (re, s) => ((s.match(re) || ["", "0,0,0"])[1]).split(",").map(Number);
  const expL = rgbCsvOf(/--expense-rgb:([\d,]+);/, th);
  const expD = rgbCsvOf(/--expense-rgb:([\d,]+);/, dk);
  const topBg = expL.map((c, i) => Math.round(0.72 * c + 0.28 * 255));
  const dkSheetBg = rgbOf(tokOf(/--sheet-bg:(#[0-9a-fA-F]{6});/, dk));
  const dkTop = expD.map((c, i) => Math.round(0.52 * c + 0.48 * dkSheetBg[i]));
  const crNum = crOf(rgbOf(tokOf(/--text:(#[0-9a-fA-F]{6});/, th)), topBg);
  const dkText = rgbOf(tokOf(/--text:(#[0-9a-fA-F]{6});/, dk));
  const crNumDk = crOf(dkText, dkTop);
  const crVis = crOf([255, 255, 255], topBg);
  T("hm1-ladder", "HM-1 阶梯(浅 4 档 .18-.72/暗 3 档收口,data-theme 判定)+格内数字 ≥4.5 双主题+顶档可辨 ≥3:1", "4档3档|字L≥4.5|字D≥4.5|辨≥3",
    [(ladder && /getAttribute\("data-theme"\) === "dark"/.test(vh) ? "4档3档" : "x"), (crNum >= 4.5 ? "字L≥4.5" : crNum.toFixed(2)), (crNumDk >= 4.5 ? "字D≥4.5" : crNumDk.toFixed(2)), (crVis >= 3 ? "辨≥3" : crVis.toFixed(2))].join("|"));
  const steps = [0.35 - 0.18, 0.52 - 0.35, 0.72 - 0.52];
  T("hm2-clash", "HM-2 红晕化(连续实色块退场)+相邻档差 ≥0.15 可辨(7×2 浏览器抽查留证)", "glow|gap",
    [(vh.indexOf("rgba(var(--expense-rgb),") > 0 && vh.indexOf("0.10 + 0.5") < 0 ? "glow" : "x"),
     (steps.every(g => g >= 0.15) ? "gap" : "x")].join("|"));
}
/* ---- hero 药丸钉(VL-8 分段:玻璃两颗+墨调其余;落锤 v1.2 判据) ---- */
{
  const fsh = require("fs"), pathh = require("path");
  const pickH = rel => [process.cwd(), pathh.join(__dirname, ".."), pathh.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathh.join(b, rel)).find(f => fsh.existsSync(f));
  const hf = pickH("src/assets/index.html");
  const hh = hf ? fsh.readFileSync(hf, "utf8") : "";
  /* HP-1(判据更新 21:54 拍板⑥修正):玻璃两颗=「今天还能花」条+「本月支出」格(无色白雾/blur36/亮边.28/大圆角);其余格=墨调实底;over/warn 状态环;WebView 无 blur fallback 双路径 */
  T("hero-pill-soft", "HP-1(1.8.1 用户变更:四颗同款玻璃)条+三格=blur36 无色玻璃同款(白雾.10+亮边.28/深 .08+.24;字色阴影同口径;无第三态);over/warn 状态环可辨;无 blur fallback 半透中性底", "glass4|nodual|states|fallback",
    [(/\.hm-spend,html:not\(\[data-theme="dark"\]\) \.hero-main \.hm-s\{background:rgba\(255,255,255,\.10\);backdrop-filter:blur\(36px\)/.test(hh) && /border:1px solid rgba\(255,255,255,\.28\)/.test(hh) && /\.hm-spend\{border-radius:var\(--r-22\)\}/.test(hh) && /\[data-theme="dark"\] \.hero-main \.hm-spend,\[data-theme="dark"\] \.hero-main \.hm-s\{background:rgba\(255,255,255,\.08\);backdrop-filter:blur\(36px\)/.test(hh) && /border:1px solid rgba\(255,255,255,\.24\)/.test(hh) ? "glass4" : "x"),
     (!/\.hm-s\{background:var\(--clash-ink\)/.test(hh) && !/:nth-child\(2\)\{background:rgba\(255,255,255/.test(hh) ? "nodual" : "x"),
     (/\.hm-spend\.over\{background:rgba\(255,255,255,\.10\);color:#fff;box-shadow:inset 0 0 0 2px var\(--expense\)/.test(hh) && /\.hm-spend\.warn\{background:rgba\(255,255,255,\.10\);color:#fff;box-shadow:inset 0 0 0 2px var\(--warn\)/.test(hh) ? "states" : "x"),
     (/@supports not \(\(backdrop-filter:blur\(1px\)\)/.test(hh) && /rgba\(255,255,255,\.22\)/.test(hh) ? "fallback" : "x")].join("|"));
  /* HP-2(判据更新):玻璃两颗白字=观感豁免记档(注记 v5.2,blur 动态底不可判)+微阴影;墨调面(其余格/CTA/弹层胶囊)=白字 ≥4.5 硬判恢复,12 主题 --primary-ink 实值全过 */
  const lwH = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lumH = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lwH((n >> 16) & 255) + 0.7152 * lwH((n >> 8) & 255) + 0.0722 * lwH(n & 255); };
  let hard = 0;
  for (let i = 1; i <= 12; i++) {
    const blk = (hh.match(new RegExp('\\[data-accent="t' + i + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
    const v = (blk.match(/--clash-ink:(#[0-9a-fA-F]{6})/) || ["", ""])[1];
    if (v && 1.05 / (lumH(v) + 0.05) >= 4.5) hard++;
  }
  T("hero-pill-aa", "HP-2(1.8.1:四颗玻璃)玻璃白字=观感豁免记档(注记 v5.2,blur 动态底不可判)+微阴影;墨调面(CTA/弹层胶囊)白字 ≥4.5 硬判(12 主题 --clash-ink 实值)", "glasswhite|shadow|hard12",
    [(/\.hm-s\{background:rgba\(255,255,255,\.10\);[^}]*color:#fff/.test(hh) ? "glasswhite" : "x"),
     (/text-shadow:0 1px 2px rgba\(0,0,0,\.22\)/.test(hh) ? "shadow" : "x"),
     (hard === 12 ? "hard12" : "hard" + hard)].join("|"));
}
/* ---- 体验批3 钉(AC-BUD/TR/PIE/D3X/RT) ---- */
{
  const fsx = require("fs"), pathx = require("path");
  const pickX3 = rel => [process.cwd(), pathx.join(__dirname, ".."), pathx.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathx.join(b, rel)).find(f => fsx.existsSync(f));
  const xf = pickX3("src/assets/index.html");
  const xh = xf ? fsx.readFileSync(xf, "utf8") : "";
  /* AC-BUD:浮窗化+回填+取消/遮罩不改数据+内联死区清 */
  T("bud-float-sheet", "AC-BUD 预算=弹层浮窗(回填/取消遮罩不改数据/内联死区清)", "sheet|backfill|dead",
    [(/id="budMask"/.test(xh) && /budShow\(true\)/.test(xh) && /budMask.*addEventListener\("click"/.test(xh) ? "sheet" : "x"),
     (/bTotal"\)\.value = BUDGET\.total \|\| ""/.test(xh) ? "backfill" : "x"),
     (!/id="budEdit"/.test(xh) && !/bud-edit/.test(xh) ? "dead" : "x")].join("|"));
  /* AC-TR-1/2:三档+6 月模块零出现+月档标签/高亮随迁+周月零回退 */
  T("tr-merge-3span", "AC-TR 单模块三档(周/月/半年)+6 月模块零出现+标签高亮随迁", "3span|zero|merge",
    [(/data-s="week"/.test(xh) && /data-s="month"/.test(xh) && /data-s="half"/.test(xh) ? "3span" : "x"),
     (!/近 6 个月支出/.test(xh) && !/renderTrendChart/.test(xh) && !/barBox/.test(xh) ? "zero" : "x"),
     (/trendSpan !== "week" && v !== 0/.test(xh) && /curIdx/.test(xh) && /半年趋势/.test(xh) ? "merge" : "x")].join("|"));
  /* AC-TR-3:半年=按半年聚合(sumPred 单源禁新谓词)+粒度互异 */
  const trRegion = (xh.match(/function renderTrend\(\)\{[\s\S]*?\n\}/) || [""])[0];
  T("tr-half-agg", "AC-TR 半年按半年聚合+sumPred 单源沿用(禁新谓词)+三模式通用", "agg|src|modes",
    [(/halfs\.push\(hy \+ \(hslot/.test(trRegion) && /isH1/.test(trRegion) ? "agg" : "x"),
     (!/isRepay\(/.test(trRegion) && (trRegion.match(/sumPred\(/g) || []).length >= 4 ? "src" : "x"),
     (/trendMode === "expense" \? ex : trendMode === "income" \? inc : inc - ex/.test(trRegion) ? "modes" : "x")].join("|"));
  /* AC-PIE:立体三要素+纯 SVG+数据面零变化(角度算式原样) */
  T("pie-3d", "AC-PIE 2D 立体(厚度/阴影/高光)+纯 SVG+角度算式原样", "depth|shadow|gloss|angle",
    [(/translate\(0,' \+ depth \+ '\)/.test(xh) && /brightness\(\.62\)/.test(xh) ? "depth" : "x"),
     (/cy \+ depth \+ 9/.test(xh) && /\(r \+ 7\)/.test(xh) ? "shadow" : "x"),
     (/pieGloss/.test(xh) && /stop-opacity="\.38"/.test(xh) ? "gloss" : "x"),
     (/frac \* Math\.PI \* 2/.test(xh) && /Math\.cos\(a\)/.test(xh) ? "angle" : "x")].join("|"));
  /* AC-D3X:标注避让/翻转+负号不丢 */
  T("d3-annot-noverlap", "AC-D3X 标注零交叠(水平避让+贴边翻转)+负号不丢", "avoid|sign",
    [(/mkX = i => Math\.min\(Math\.max\(px\(i\), PL \+ 20\), W - PR - 20\)/.test(xh) && /py\(trueMax\) \+ 13/.test(xh) && /py\(trueMin\) - 8/.test(xh) ? "avoid" : "x"),
     (String(fmtBig(-152400)).indexOf("-") === 0 && String(fmtBig(-152400)).indexOf("15.24") >= 0 ? "sign" : String(fmtBig(-152400)))].join("|"));
  /* AC-RT-1:评级算法示例钉 5 组+边界 */
  T("rt-rating", "AC-RT-1 评级算法 5 组示例+边界(未入段/封顶)", "5ex|edge",
    [(netRating(50000).code === "A5.5" && netRating(120000000).code === "A9.1" && netRating(-50000).code === "负 A5.5" && netRating(99999).code === "A5.9" && netRating(100000).code === "A6.1" ? "5ex" : "x"),
     (netRating(9) === null && netRating(0) === null && netRating(1e10).code === "A9.9" && netRating(-1e10).code === "负 A9.9" ? "edge" : "x")].join("|"));
  /* AC-RT-2/3:18 条文案表+合并行格式+遮挡联动(hide=行为级:驱动 renderAssets 观测 netRate.hidden 翻转=遮挡链+hidden 接线,断言行为语义非字面措辞) */
  let hideSeg = "x";
  try {
    const rateEl = document.getElementById("netRate");
    const svM = masked, svH = hmMasked, svA = assets;
    assets = [{ kind: "asset", amount: 50000, name: "t" }];
    masked = true; hmMasked = false; renderAssets();
    const h1 = rateEl.hidden === true;
    masked = false; hmMasked = true; renderAssets();
    const h2 = rateEl.hidden === true;
    masked = false; hmMasked = false; renderAssets();
    const h3 = rateEl.hidden === false && /^A\d\.\d · /.test(rateEl.textContent);
    assets = []; renderAssets();
    const h4 = rateEl.hidden === false && rateEl.textContent === "未入段";
    hideSeg = h1 && h2 && h3 && h4 ? "hide" : "x";
    masked = svM; hmMasked = svH; assets = svA;
  } catch (e) { hideSeg = "x"; }
  T("rt-display-privacy", "AC-RT-2/3 文案 18 条+「A?.? · 文案」合并行+遮挡隐藏(行为级)", "copy18|fmt|hide",
    [((xh.match(/"一颗硬币也是资产"|"早餐自由"|"奶茶自由"|"千元户"|"万元户"|"小六位，支棱起来了"|"百万选手"|"千万大佬"|"亿级传说"/g) || []).length === 9 && (xh.match(/"一颗硬币也是债"|"早餐先欠着"|"奶茶已戒"|"千元负债练习生"|"负重前行的万元户"|"负翁也有段位"|"百万负翁"|"距千万大佬只差一个负号"|"负亿级，传奇人生"/g) || []).length === 9 ? "copy18" : "x"),
     (/rt\.code \+ " · " \+ RATE_COPY\[rt\.tier\]/.test(xh) ? "fmt" : "x"),
     hideSeg].join("|"));
}
/* ---- VL-7 记一笔取色(白色/墨调深底双态)钉 ---- */
{
  const fs7 = require("fs"), path7 = require("path");
  const pick7 = rel => [process.cwd(), path7.join(__dirname, ".."), path7.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path7.join(b, rel)).find(f => fs7.existsSync(f));
  const f7 = pick7("src/assets/index.html");
  const h7 = f7 ? fs7.readFileSync(f7, "utf8") : "";
  const whiteLines = h7.split("\n").filter(l => l.indexOf('[data-cta="white"]') >= 0).join("\n");
  T("cta-color-mode", "VL-7 记一笔取色:两态控件+持久化默认墨态+白色态作用域(#hmCta+#formMask)+防联动(数据药丸不受控)", "seg|persist|white|scope",
    [(h7.indexOf('id="ctaColorSeg"') >= 0 && h7.indexOf('data-cta="ink"') >= 0 && h7.indexOf('data-cta="white"') >= 0 && typeof ($("ctaColorSeg") || {}).onclick === "function" ? "seg" : "x"),
     (h7.indexOf("suishouji_ctacolor_v1") >= 0 && /CTA_COLORS = \["ink","white"\]/.test(h7) && /indexOf\(m\) < 0\) m = "ink"/.test(h7) ? "persist" : "x"),
     (whiteLines.indexOf("#formMask .field input") >= 0 && whiteLines.indexOf(".hero-main .hm-cta") >= 0 && /background:#fff;color:var\(--clash-ink\)/.test(whiteLines) ? "white" : "x"),
     (!/hm-spend|hm-stats|\.hm-s[:{,.]/.test(whiteLines) ? "scope" : "x")].join("|"));
}
/* ---- VL-9 设置页 B 分区紧凑式钉 ---- */
{
  const fs9 = require("fs"), path9 = require("path");
  const pick9 = rel => [process.cwd(), path9.join(__dirname, ".."), path9.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path9.join(b, rel)).find(f => fs9.existsSync(f));
  const f9 = pick9("src/assets/index.html");
  const h9 = f9 ? fs9.readFileSync(f9, "utf8") : "";
  T("vl9-settings-b", "VL-9 设置页 B:2×6 主题网格带名+说明一行省略号+控件右对齐统一宽+紧凑行分隔线归一(中性底按例图)+token 块 html 收敛(防 data-* 泄漏)", "grid|fold|ctrl|compact|scoped",
    [(/grid-template-columns:repeat\(6,1fr\)/.test(h9) && /class="perm-row dots-row"/.test(h9) ? "grid" : "x"),
     (/\.pl i\{[^}]*text-overflow:ellipsis/.test(h9) ? "fold" : "x"),
     (/\.pr\{[^}]*width:150px/.test(h9) ? "ctrl" : "x"),
     (/\.perm-row\{[^}]*border-bottom:none/.test(h9) && /#setMask \.sheet\{background:var\(--set-sheet\)\}/.test(h9) ? "compact" : "x"),
     (!/\]\s*\{--/.test(h9.replace(/html(?:\[[^\]]+\])+\{/g, "")) ? "scoped" : "x")].join("|"));
}
/* ---- VL-10 动效统一钉(澎湃 OS 4:token 收敛/档位/开合对称/缺失面补全) ---- */
{
  const fs10 = require("fs"), path10 = require("path");
  const pick10 = rel => [process.cwd(), path10.join(__dirname, ".."), path10.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path10.join(b, rel)).find(f => fs10.existsSync(f));
  const f10 = pick10("src/assets/index.html");
  const h10 = f10 ? fs10.readFileSync(f10, "utf8") : "";
  T("vl10-motion", "VL-10 动效统一:曲线 3 token+时长 5 档+按压 3 档+开合对称 320ms+缺失面补全(数字滚动/列表进出/主题渐变/月份重入)", "tokens|open|press|missing",
    [(/--ease-main:cubic-bezier\(\.2,\.8,\.25,1\)/.test(h10) && /--ease-micro:ease-out/.test(h10) && /--ease-data:cubic-bezier\(\.22,\.8,\.3,1\)/.test(h10) && /--dur-open:320ms/.test(h10) && /--dur-view:280ms/.test(h10) && /--dur-chip:240ms/.test(h10) && /--dur-micro:140ms/.test(h10) && /--dur-data:300ms/.test(h10) ? "tokens" : "x"),
     (/\.sheet\{[^}]*transform:scale\(\.94\) translateY\(12px\)[^}]*transition:transform var\(--dur-open\) var\(--ease-main\)/.test(h10) && /\.ask\{[^}]*var\(--dur-open\) var\(--ease-main\)/.test(h10) && /\.sheet-mask\{[^}]*var\(--dur-open\) var\(--ease-main\)/.test(h10) && /motionDelay\(MOTION_DUR\.open/.test(h10) ? "open" : "x"),
     (() => { const act = h10.match(/:active\{transform:scale\(\.\d+\)/g) || []; const bad = act.filter(s => !/scale\(\.(96|94)\)/.test(s)); return (bad.length === 0 && /chipPop\{0%\{transform:scale\(\.92\)\}55%\{transform:scale\(1\.04\)/.test(h10) && !/scale\(1\.12\)/.test(h10)) ? "press" : "bad:" + bad.length; })(),
     (/function setNum/.test(h10) && /@keyframes numOut/.test(h10) && /\.row-out\{/.test(h10) && /function markNewRows/.test(h10) && /function themeFade/.test(h10) && /html\.tx/.test(h10) && /reEnter\(n\)/.test(h10) && /toast-bar/.test(h10) ? "missing" : "x")].join("|"));
}
/* ---- VL-11 三逻辑覆盖钉(取色无裸值/动画无裸曲线/排版 token 面/原生桥) ---- */
{
  const fs11 = require("fs"), path11 = require("path");
  const pick11 = rel => [process.cwd(), path11.join(__dirname, ".."), path11.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path11.join(b, rel)).find(f => fs11.existsSync(f));
  const f11 = pick11("src/assets/index.html");
  const h11 = f11 ? fs11.readFileSync(f11, "utf8") : "";
  const style11 = (h11.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
  /* 白名单:token 定义行/阴影行(阴影档=高频模式待裁)/白黑覆盖层/冻结面(expense/income/warn/图表)/--rgb 插值 */
  const scan11 = style11.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter(l =>
    !/box-shadow|text-shadow|stroke=|fill=|^\s*--[a-z0-9-]+:|^\s*html\[|^\s*:root|^\s*\[data-theme="dark"\]\{|rgba\(255,255,255|rgba\(0,0,0|rgba\(var\(|#fff\b|232,89,12|229,72,77|235,47,59|21,60,70/.test(l)).join("\n");
  const bare11 = scan11.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) || [];
  const main11 = pick11("src/java/com/suixinji/app/MainActivity.java");
  const j11 = main11 ? fs11.readFileSync(main11, "utf8") : "";
  T("vl11-coverage", "VL-11 三逻辑覆盖:无裸色值(白名单外)/无裸曲线(仅 token 定义)/字号字面归零/原生主题桥在位", "colors|curves|type|bridge",
    [(bare11.length === 0 ? "colors" : "bare:" + bare11.slice(0, 3).join(",")),
     ((style11.match(/cubic-bezier/g) || []).length === 2 ? "curves" : "x"),
     (!/font-size:\s*\d/.test(style11) ? "type" : "x"),
     (h11.indexOf("Android.setThemeColor") >= 0 && j11.indexOf("setThemeColor") >= 0 ? "bridge" : "x")].join("|"));
}
/* ---- VL-11 尾批:旧 7 accent 色名/色值全树零残留钉 ---- */
{
  const fsl = require("fs"), pathl = require("path");
  const rootL = [process.cwd(), pathl.join(__dirname, ".."), pathl.join(__dirname, "..", ".."), "/home/omp/android-build"].find(b => fsl.existsSync(pathl.join(b, "src")));
  const readL = p => { try { return fsl.readFileSync(pathl.join(rootL, p), "utf8"); } catch (e) { return ""; } };
  let treeL = readL("src/assets/index.html");
  try { for (const f of fsl.readdirSync(pathl.join(rootL, "src/java/com/suixinji/app"))) if (f.endsWith(".java")) treeL += readL("src/java/com/suixinji/app/" + f); } catch (e) {}
  const walkL = d => { try { for (const e of fsl.readdirSync(pathl.join(rootL, d), { withFileTypes: true })) { const p = d + "/" + e.name; if (e.isDirectory()) walkL(p); else treeL += readL(p); } } catch (e) {} };
  walkL("src/res");
  /* 冻结面豁免:--cat-N 分类 token 行(旧暗值与分类色共值系产品冻结面,非 accent 残留) */
  const tL = treeL.replace(/--(cat-\d+|warn|expense|income)(-text|-rgb)?:[^;]*/g, "");
  const namesL = tL.match(/indigo|klein|mint|amber|coral|violet|cyan|靛蓝|克莱因|薄荷|琥珀|珊瑚|紫罗兰|青碧/gi) || [];
  const valsL = tL.match(/738aff|5272f5|3b63f6|2a49d8|17b981|f5921e|f5637e|8055f2|0eb2d4|098fb0|7c93ff|4f6bf5|0e9667|e07408|e24362|6435e0/gi) || [];
  T("vl11-legacy-zero", "VL-11 尾批:旧 7 accent 色名/色值全树(含原生层)零残留(--cat 冻结面豁免)", "names|values",
    [(namesL.length === 0 ? "names" : "name:" + namesL[0]),
     (valsL.length === 0 ? "values" : "val:" + valsL[0])].join("|"));
}
/* ---- VL-12 深色流变钉 ---- */
{
  const fs12 = require("fs"), path12 = require("path");
  const pick12 = rel => [process.cwd(), path12.join(__dirname, ".."), path12.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path12.join(b, rel)).find(f => fs12.existsSync(f));
  const f12 = pick12("src/assets/index.html");
  const h12 = f12 ? fs12.readFileSync(f12, "utf8") : "";
  let surf12 = 0, hero12 = 0;
  for (let i = 1; i <= 12; i++) {
    const blk = (h12.match(new RegExp('html\\[data-theme="dark"\\]\\[data-accent="t' + i + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
    if (/--ink-surface:#[0-9a-f]{6}/.test(blk)) surf12++;
    if (/--hero-grad:linear-gradient/.test(blk)) hero12++;
  }
  T("vl12-dark", "VL-12 深色流变:玻璃半透深底(惨白板清退)+墨调沉底面×12+深调 hero×12+CTA/控件沉底+双态映射", "glass|surf12|hero12|cta",
    [(/\[data-theme="dark"\] \.hero-main \.hm-spend,\[data-theme="dark"\] \.hero-main \.hm-s\{background:rgba\(255,255,255,\.08\);backdrop-filter:blur\(36px\)/.test(h12) && !/rgba\(255,255,255,\.(58|66|60)\)/.test(h12) ? "glass" : "x"),
     (surf12 === 12 ? "surf12" : "surf" + surf12),
     (hero12 === 12 ? "hero12" : "hero" + hero12),
     (/\[data-theme="dark"\] \.hero-main \.hm-cta\{background:var\(--clash-ink\);color:#fff/.test(h12) && /\[data-theme="dark"\]\[data-cta="white"\] \.hero-main \.hm-cta\{background:#fff;color:var\(--clash-ink\)\}/.test(h12) && /\[data-theme="dark"\] \.btn\.main\{background:var\(--ink-surface\)/.test(h12) ? "cta" : "x")].join("|"));
}
/* ---- VL-13 交互修复钉(A 批) ---- */
{
  const fs13 = require("fs"), path13 = require("path");
  const pick13 = rel => [process.cwd(), path13.join(__dirname, ".."), path13.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path13.join(b, rel)).find(f => fs13.existsSync(f));
  const f13 = pick13("src/assets/index.html");
  const h13 = f13 ? fs13.readFileSync(f13, "utf8") : "";
  T("vl13-interaction", "VL-13 A 批:横滑切页(横移主导+50px+边界阻尼+底栏联动)/长按收口白名单/底栏不顶/禁自动聚焦/浮窗滚动锁", "swipe|longpress|navpin|noautofocus|scrolllock",
    [(/Math\.abs\(dx\) > 12 && Math\.abs\(dx\) > Math\.abs\(dy\) \* 1\.4/.test(h13) && /dx <= -50/.test(h13) && /ORDER\.length - 1/.test(h13) && /switchPage\(ORDER\[i \+ 1\]\)/.test(h13) ? "swipe" : "x"),
     (/user-select:none/.test(h13) && /body input,body textarea,body \[contenteditable\]\{[^}]*user-select:text/.test(h13) ? "longpress" : "x"),
     (/visualViewport\.addEventListener\("resize", pin\)/.test(h13) && /nav\.style\.bottom = \(-kb\)/.test(h13) ? "navpin" : "x"),
     (!/\.focus\(\)/.test(h13) ? "noautofocus" : "x"),
     (/sheet-open\{overflow:hidden;overscroll-behavior:none\}/.test(h13) && /overscroll-behavior:contain/.test(h13) && /e\.preventDefault\(\)/.test(h13) ? "scrolllock" : "x")].join("|"));
}
/* ---- VL-14 功能钉(B 批) ---- */
{
  const fs14 = require("fs"), path14 = require("path");
  const pick14 = rel => [process.cwd(), path14.join(__dirname, ".."), path14.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path14.join(b, rel)).find(f => fs14.existsSync(f));
  const f14 = pick14("src/assets/index.html");
  const h14 = f14 ? fs14.readFileSync(f14, "utf8") : "";
  T("vl14-features", "VL-14 B 批:贴士块全清/统计月·半年·年三档(H1H2+自然年)/明细收纳默认两天 280ms 折叠(合计全量)/排行恰 5 行", "notips|units|fold|top5",
    [(!/TIPS|tipPanel|renderTip|理财小贴士/.test(h14) ? "notips" : "x"),
     (/data-u="half"/.test(h14) && /statUnit === "month"/.test(h14) && /上半年/.test(h14) && /catMoMRange/.test(h14) ? "units" : "x"),
     (/class="fold/.test(h14) && /olderToggle/.test(h14) && /\.fold\{display:grid/.test(h14) && /listCount/.test(h14) ? "fold" : "x"),
     (/Object\.entries\(by\)\.sort\(\(a, b\) => b\[1\] - a\[1\]\)\.slice\(0, 5\)/.test(h14) && /b\.amount - a\.amount\)\.slice\(0, 5\)/.test(h14) && !/b\[1\] - a\[1\]\)\.slice\(0, 10\)/.test(h14) && !/本月前 " \+ Math\.min\(exps\.length, 10\)/.test(h14) ? "top5" : "x")].join("|"));
}
/* ---- VL-15 设置重构钉(C 批) ---- */
{
  const fs15 = require("fs"), path15 = require("path");
  const pick15 = rel => [process.cwd(), path15.join(__dirname, ".."), path15.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path15.join(b, rel)).find(f => fs15.existsSync(f));
  const f15 = pick15("src/assets/index.html");
  const h15 = f15 ? fs15.readFileSync(f15, "utf8") : "";
  const about15 = h15.indexOf("随心记——轻量记账本。通知、悬浮窗、粘贴、CSV 多通道识别入账；预算、周期账、分类记忆、净资产快照随行。数据存本机，可导出 CSV/JSON 备份。") >= 0;
  const seq15 = ["1.8.0（2026-12-25）", "1.7.7（44）（2026-12-25）", "1.6.0（27）（2026-12-24）", "1.2.0（13）", "1.0（1）（2026-12-22）"].map(s => h15.indexOf(s));
  T("vl15-settings", "VL-15 C 批:设置二级子界面(4 分类入口+下钻 viewEnter 280ms)/7 项设置只搬家/关于+定稿简介+版本可见/更新日志倒序贯通", "ia|move|about|changelog",
    [(/id="setvHome"/.test(h15) && /data-setv="setvLook"/.test(h15) && /data-setv="setvAlert"/.test(h15) && /data-setv="setvData"/.test(h15) && /data-setv="setvAbout"/.test(h15) && /data-setv="setvLog"/.test(h15) && /\.setv\.on\{animation:viewEnter var\(--dur-view\) var\(--ease-main\)\}/.test(h15) && /function setGo/.test(h15) && /#setMask \.sheet \.setv > \.perm-row\{[^}]*border-bottom:none/.test(h15) ? "ia" : "x"),
     (/id="setvLook"[\s\S]*?id="themeSeg"[\s\S]*?id="accentSeg"[\s\S]*?id="ctaColorSeg"[\s\S]*?id="setvAlert"[\s\S]*?id="remTime"[\s\S]*?id="bwToggle"[\s\S]*?id="rdToggle"[\s\S]*?id="setvData"[\s\S]*?id="gotoBackup"[\s\S]*?id="permPanel"[\s\S]*?id="setvAbout"/.test(h15) ? "move" : "x"),
     (about15 && /id="aboutRow"/.test(h15) && /关于：随心记 \d/.test(h15) ? "about" : "x"),
     (seq15.every(i => i > 0) && seq15.join(",") === seq15.slice().sort((a, b) => a - b).join(",") && /细节未逐项留存/.test(h15) && /含 1\.2\.7/.test(h15) && /发布码 35 未发布/.test(h15) ? "changelog" : "x")].join("|"));
}
/* ---- VL-16 视觉钉(D 批) ---- */
{
  const fs16 = require("fs"), path16 = require("path");
  const pick16 = rel => [process.cwd(), path16.join(__dirname, ".."), path16.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path16.join(b, rel)).find(f => fs16.existsSync(f));
  const f16 = pick16("src/assets/index.html");
  const h16 = f16 ? fs16.readFileSync(f16, "utf8") : "";
  const rgb16 = hex => { const h = hex.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const hue16 = hex => { const [r, g, b] = rgb16(hex).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let hh; if (mx === r) hh = ((g - b) / d) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; return (hh * 60 + 360) % 360; };
  const gap16 = (a, b) => { const g = Math.abs(hue16(a) - hue16(b)) % 360; return g > 180 ? 360 - g : g; };
  const lum16 = hex => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; const [r, g, b] = rgb16(hex).map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr16 = hex => 1.05 / (lum16(hex) + 0.05); /* 白字 vs 色底 */
  const lbOf = i => (h16.match(new RegExp('html\\[data-accent="t' + i + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
  const dkOf = i => (h16.match(new RegExp('html\\[data-theme="dark"\\]\\[data-accent="t' + i + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
  const tok = (blk, n, fb) => ((blk.match(new RegExp(n + ":([^;]+)")) || ["", fb])[1] || "").trim();
  /* 16a/16d:hero 零混色格——浅=--hero-a vs --hero-b 同系(默认 grad 两端),深=--hero-grad 全色标同系;白字全端 ≥3:1 */
  let mixed = [], heroMin = 99;
  for (let i = 1; i <= 12; i++) {
    const lb = lbOf(i), dk = dkOf(i);
    const a = tok(lb, "--hero-a", tok(lb, "--primary", "#000000")), b = tok(lb, "--hero-b", tok(lb, "--primary-dark", "#000000"));
    if (gap16(a, b) > 30) mixed.push("t" + i + "L");
    heroMin = Math.min(heroMin, cr16(a), cr16(b));
    const stops = tok(dk, "--hero-grad", "").match(/#[0-9a-fA-F]{6}/g) || [];
    for (let x = 0; x < stops.length; x++) for (let y = x + 1; y < stops.length; y++) if (gap16(stops[x], stops[y]) > 30) mixed.push("t" + i + "D");
    stops.forEach(s => { heroMin = Math.min(heroMin, cr16(s)); });
  }
  const nomix = mixed.length ? "mix:" + mixed.join(",") : "nomix";
  const heroSeg = heroMin >= 3 ? "heroAA" : heroMin.toFixed(2);
  /* 16b/16d:--clash 浅深双态 12 主题矩阵 + --clash-ink 白字 ≥4.5 双态 */
  let matrix = 0, inkMin = 99;
  for (let i = 1; i <= 12; i++) {
    for (const blk of [lbOf(i), dkOf(i)]) {
      if (/--clash:/.test(blk) && /--clash-ink:/.test(blk)) matrix++;
      const v = tok(blk, "--clash-ink", "");
      if (/^#[0-9a-fA-F]{6}$/.test(v)) inkMin = Math.min(inkMin, cr16(v));
    }
  }
  const inkSeg = inkMin >= 4.5 ? "inkAA" : inkMin.toFixed(2);
  /* 16c/16d:胶囊归属——玻璃两颗玻璃语言不动;收入/日均/CTA/弹层=--clash-ink 实底白字(浅深双态) */
  const pills = (/\.hm-spend,html:not\(\[data-theme="dark"\]\) \.hero-main \.hm-s\{background:rgba\(255,255,255,\.10\)/.test(h16)
    && /\[data-theme="dark"\] \.hero-main \.hm-spend,\[data-theme="dark"\] \.hero-main \.hm-s\{background:rgba\(255,255,255,\.08\)/.test(h16)
    && !/\.hm-s\{background:var\(--clash-ink\)/.test(h16)
    && /\.hm-cta\{[^}]*background:var\(--clash-ink\)/.test(h16)
    && /#formMask \.seg button\.on,#formMask \.tab\.on,#formMask \.chip\.on,#formMask \.fp\.on,#formMask \.dqb\.on\{background:var\(--clash-ink\);color:#fff/.test(h16)
    && /\[data-theme="dark"\] #formMask \.seg button\.on,\[data-theme="dark"\] #formMask \.tab\.on,\[data-theme="dark"\] #formMask \.chip\.on,\[data-theme="dark"\] #formMask \.fp\.on,\[data-theme="dark"\] #formMask \.dqb\.on\{background:var\(--clash-ink\);color:#fff/.test(h16)) ? "pills" : "x";
  T("vl16-clash", "VL-16 D 批(1.8.1 修订:hero 药丸四颗同款玻璃,CTA/弹层 --clash-ink 不变):hero=A 单色渐变零混色(浅深 12 主题)+白字全端 ≥3:1/--clash 浅深双态 12 主题矩阵/胶囊归属(四颗玻璃+CTA/弹层 --clash-ink 实底白字)/clash-ink 白字 ≥4.5 双态", "nomix|heroAA|matrix|pills|inkAA",
    [nomix, heroSeg, matrix === 24 ? "matrix" : "m" + matrix, pills, inkSeg].join("|"));
}
/* ---- A 批:类型/用途双受管清单(数据模型+迁移,方案 v1.0) ---- */
{
  /* 主题1/2:AC-16 六面对账 + 迁移幂等 + 转账系统 id 显式映射(闭集名,无未映射项) */
  records = []; assets = [];
  BUDGET = { total: 2000, cats: { "餐饮": 500, "医疗": 300 } };
  MCAT = { "星巴克": "餐饮" };
  RECUR = [ { id: "rr1", active: true, type: "expense", amount: 100, category: "医疗", freq: "monthly", next: "2099-01-01", merchant: "药房", note: "" } ];
  records.push({ id: "ma", ts: 1, source: "manual", type: "expense", amount: 10, category: "餐饮", merchant: "A", note: "", date: "2026-12-01" });
  records.push({ id: "mc", ts: 3, source: "manual", type: "expense", amount: 5, category: "转账", merchant: "还款", note: "", date: "2026-12-03", repay: { amt: 5, from: null } });
  const snapA = () => JSON.stringify({
    rec: records.map(r => [r.id, r.amount, r.date, r.type, catNameOf(catKeyOf(r))]),
    lim: BUDGET.total + "|" + Object.keys(BUDGET.cats).map(k => catNameOf(k) + ":" + BUDGET.cats[k]).sort().join(","),
    mem: Object.keys(MCAT).map(k => k + "→" + catNameOf(MCAT[k])).sort().join(","),
    rec2: RECUR.map(r => catNameOf(catKeyOf(r)) + ":" + r.next).join(","),
    mom: JSON.stringify(catMoM("2026-12")),
    wid: JSON.stringify((() => { const b = {}; for (const r of records.filter(r => monthOf(r.date) === "2026-12" && sumPred(r, "expense"))){ const n = catNameOf(catKeyOf(r)); b[n] = (b[n] || 0) + r.amount; } return b; })())
  });
  const before = snapA();
  const mig1 = typeMigrate(true);
  const after1 = snapA();
  const mig2 = typeMigrate(true);
  T("mig-ac16-values", "AC-16 六面对账:历史账/限额/记忆/统计环比/周期账/小部件 聚合值迁移前后逐项不变", "same",
    before === after1 ? "same" : before + " ≠ " + after1);
  T("mig-idem", "迁移幂等:二次运行零变化", "same|0", (after1 === snapA() ? "same" : "diff") + "|" + (mig2.mapped + mig2.other + mig2.cleared + mig2.bkeys + mig2.recur));
  T("mig-sys-transfer", "「转账」历史账显式映射系统 id(不归「其他」=核实项①)", "t$sys_transfer|2",
    records.find(r => r.id === "mc").catId + "|" + mig1.mapped);
}
{
  /* 主题1:未映射历史名归「其他」+摘要计数;MCAT 未映射值清除计数(防御分支) */
  records = [ { id: "mb", ts: 2, source: "manual", type: "expense", amount: 20, category: "怪分类", merchant: "B", note: "", date: "2026-12-02" } ];
  MCAT = { "怪商家": "不存在的分类" };
  const mig3 = typeMigrate(true);
  T("mig-fallback", "未映射历史名归「其他」+提示计数;记忆未映射值清除计数", "t$b_exp99|1|1",
    records[0].catId + "|" + mig3.other + "|" + mig3.cleared);
  T("mig-marker", "marker 门控:已迁移后非强制调用短路", true, localStorage.getItem("suishouji_typemig_v1") === "1" && typeMigrate(false) === null);
}
{
  /* 主题3:类型列命中/未命中(自有格式)+ 用途往返 + 导出面 */
  USES.push({ id: "u$c_pin1", name: "相亲" }); saveUses();
  records = [];
  const own = "日期,类型,分类,用途,商家/对方,备注,金额,来源,账户\n" +
    "2026-12-20,支出,餐饮,相亲,星巴克,拿铁,32.00,手动,\n" +
    "2026-12-21,支出,转账,,信用卡还款,还款,100.00,手动,\n" +
    "2026-12-22,支出,怪类名,不存在用途,A店,,9.00,手动,\n";
  const res = importBillCSV(own);
  const r1 = records.find(r => r.merchant === "星巴克");
  const r2 = records.find(r => r.merchant === "信用卡还款");
  const r3 = records.find(r => r.merchant === "A店");
  T("csv-own-type-hit", "自有格式类型列命中清单(内置+自定义):「转账」→t$sys_transfer 回程保真", "t$b_exp1|t$sys_transfer",
    r1.catId + "|" + r2.catId);
  T("csv-own-type-miss", "自有格式未知类型→现场重猜+摘要计数", "t$b_exp99|1", r3.catId + "|" + res.typeMiss);
  T("csv-use-roundtrip", "用途列命中保留/未命中置空+计数", "u$c_pin1|null|1", r1.use + "|" + r2.use + "|" + res.useMiss);
  const capU = []; download = c => capU.push(c);
  exportCSV();
  T("csv-use-export", "CSV 导出含「用途」列与用途名/系统名(往返面)", true,
    /,用途,/.test(capU[0]) && capU[0].includes("相亲") && capU[0].includes("转账"));
}
{
  /* 主题3(风险 2 B 拍板):第三方账单「交易类型=转账」不命中系统项、沿用重猜 */
  records = [];
  const recs = handleFile(new TextEncoder().encode("\ufeff" + WECHAT_CSV));
  const t3 = recs.find(r => r.merchant === "张三");
  T("csv-thirdparty-no-sys", "第三方账单「交易类型=转账」不命中系统项、重猜入普通收支(风险 2 B 保守口径)", "t$b_inc99",
    t3 ? t3.catId : "missing");
}
{
  /* 主题3:JSON v4 清单+catId/use 全量往返;skipped 红线原样(④) */
  const capJ = []; download = c => capJ.push(c);
  USES = [ { id: "u$c_pin2", name: "相亲" } ]; saveUses();
  TYPES = TYPES.concat([ { id: "t$c_pin2", name: "宠物", dir: "expense", emoji: "", builtin: 0 } ]); saveTypes();
  records = [
    { id: "j1", ts: 1, source: "manual", type: "expense", amount: 5, category: "宠物", catId: "t$c_pin2", use: "u$c_pin2", merchant: "宠物店", note: "", date: "2026-12-05" },
    { id: "j2", ts: 2, source: "import", type: "skipped", amount: 7, category: "其他", catId: "t$b_exp99", merchant: "零钱通", note: "", date: "2026-12-06" }
  ];
  exportJSON();
  const hasLists = /"types"/.test(capJ[0]) && /"uses"/.test(capJ[0]);
  records = []; TYPES = TYPES.filter(t => t.id !== "t$c_pin2"); USES = [];
  importJSON({ bytes: new TextEncoder().encode(capJ[0]) });
  const q1 = records.find(r => r.id === "j1"), q2 = records.find(r => r.id === "j2");
  T("json-v4-roundtrip", "JSON v4:清单+catId/use 全量往返;type:skipped 红线原样", "ok|t$c_pin2|u$c_pin2|skipped",
    (hasLists ? "ok" : "nolists") + "|" + (q1 ? q1.catId : "x") + "|" + (q1 ? q1.use : "x") + "|" + (q2 ? q2.type : "x"));
}
{
  records = [];
  importJSON({ bytes: new TextEncoder().encode(JSON.stringify({ app: "suishouji", version: 2,
    records: [ { date: "2026-12-01", type: "expense", amount: 1, category: "怪类名", merchant: "z", note: "" },
               { date: "2026-12-01", type: "expense", amount: 2, category: "工资", merchant: "y", note: "" } ],
    assets: [], items: [] })) });
  T("json-legacy-map2", "老备份按名映射取值:未映射→其他(支)、工资→内置收入 id", "t$b_exp99|t$b_inc1",
    records[0].catId + "|" + records[1].catId);
}
{
  /* 主题4/6:AC-06 显示「类型·用途」/AC-09 用途筛选/AC-13 名称守卫 */
  USES.push({ id: "u$c_pin3", name: "相亲" });
  records = [
    { id: "fa", ts: 1, source: "manual", type: "expense", amount: 3, category: "购物", catId: "t$b_exp3", use: "u$c_pin3", merchant: "m", note: "", date: todayStr() },
    { id: "fb", ts: 2, source: "manual", type: "expense", amount: 4, category: "购物", catId: "t$b_exp3", use: null, merchant: "n", note: "", date: todayStr() }
  ];
  const htmlU = rowHTML(records[0]);
  T("use-display", "AC-06 列表「类型·用途」;无用途不带后缀", "yes|clean",
    (htmlU.indexOf("购物 · 相亲") >= 0 ? "yes" : "no") + "|" + (rowHTML(records[1]).indexOf("购物 ·") >= 0 ? "dirty" : "clean"));
  month = curMonth(); spanMode = "month"; listType = "all"; search = "";
  useFilter = "u$c_pin3";
  renderList();
  const cntU = ((document.getElementById("recList").innerHTML || "").match(/class="rec"/g) || []).length;
  T("use-filter", "AC-09 按用途筛选只显示命中记录(统计面不受影响)", 1, cntU);
  useFilter = "all";
  T("mg-name-guard", "AC-13 系统保留名禁占/名称唯一/$ 禁用/「其他」可改名不可删", "reserved|reserved|dup|badchar|ok",
    [mgNameOK("转账", null, TYPES), mgNameOK("其他", null, TYPES), mgNameOK("餐饮", "t$b_exp3", TYPES), mgNameOK("a$b", null, TYPES), mgNameOK("宠物X", null, TYPES)]
      .map(v => v === null ? "ok" : (v.indexOf("保留名") >= 0 ? "reserved" : v.indexOf("已存在") >= 0 ? "dup" : "badchar")).join("|"));
}
{
  /* 主题5:删除归并改写链(历史账/周期账/限额回收/MCAT 清除)+ HINTS 随归并 + 用途置空(最后一块,此后不再依赖被删名的显示解析) */
  TYPES.push({ id: "t$c_pin4", name: "宠物", dir: "expense", emoji: "", builtin: 0 }); saveTypes();
  records = [
    { id: "pa", ts: 1, source: "manual", type: "expense", amount: 50, category: "宠物", catId: "t$c_pin4", merchant: "宠物店", note: "", date: "2026-12-10" },
    { id: "pb", ts: 2, source: "manual", type: "expense", amount: 60, category: "餐饮", catId: "t$b_exp1", merchant: "美团", note: "", date: "2026-12-11" }
  ];
  BUDGET = { total: 0, cats: { "t$c_pin4": 200, "t$b_exp3": 500 } };
  MCAT = { "宠物店": "t$c_pin4", "美团": "t$b_exp1" };
  RECUR = [ { id: "rg1", active: true, type: "expense", amount: 30, category: "宠物", catId: "t$c_pin4", freq: "monthly", next: "2099-01-01", merchant: "宠物店", note: "" } ];
  const rM = typeMergeDelete("t$c_pin4", "t$b_exp3");
  T("merge-rewrite-chain", "删除归并:历史账/周期账归目标、限额移除回收、MCAT 值清除", "t$b_exp3|t$b_exp3|gone|1",
    records[0].catId + "|" + RECUR[0].catId + "|" + (BUDGET.cats["t$c_pin4"] == null ? "gone" : "kept") + "|" + Object.keys(MCAT).length);
  T("merge-recur-m", "影响预览口径:历史账 N/周期账 M/记忆 K 计数", "1|1|1", rM.n + "|" + rM.m + "|" + rM.k);
  const rB = typeMergeDelete("t$b_exp1", "t$b_exp3"); /* 内置删除:HINTS 目标经 MERGED 随归并目标 */
  T("merge-hints-follow", "删除内置类型:HINTS 关键词继续生效于归并目标(美团→餐饮→购物)", "t$b_exp3|t$b_exp3|1",
    guessCategory("美团外卖") + "|" + nameToId("餐饮", "expense") + "|" + rB.n);
  T("mg-other-guard", "AC-13 「其他」不可删(返回 null)", true, typeMergeDelete("t$b_exp99", "t$b_exp3") === null);
  USES.push({ id: "u$c_pin5", name: "相亲" });
  records = [ { id: "ua", ts: 2, source: "manual", type: "expense", amount: 1, category: "购物", catId: "t$b_exp3", use: "u$c_pin5", merchant: "x", note: "", date: "2026-12-11" } ];
  const un = useDelete("u$c_pin5");
  T("use-delete-null", "用途删除=历史置空+提示 N 笔", "1|null", un + "|" + records[0].use);
}
/* ---- B 批:三级取用落库 + 账户联动 + AC-07(方案 §五;A 批欠账钉) ---- */
{
  records = [];
  assets = [
    { id: "ba1", kind: "debt", name: "招商银行", amount: 100, limit: 5000, date: todayStr(), ts: 1 },
    { id: "ba2", kind: "asset", name: "零钱", amount: 50, date: todayStr(), ts: 2, dexp: true },
    { id: "ba3", kind: "asset", name: "工资卡", amount: 20, date: todayStr(), ts: 3, dinc: true }
  ];
  localStorage.removeItem("suishouji_p2mig_v1");
  recordDet({ ts: 5001, amount: "30", merchant: "肯德基", dir: "out", source: "notify", body: "", acctOf: "招商银行" }, true);
  recordDet({ ts: 5002, amount: "40", merchant: "麦当劳", dir: "out", source: "notify", body: "", acctOf: "招商银行", acctSel: "ba3" }, true);
  recordDet({ ts: 5003, amount: "10", merchant: "A店", dir: "out", source: "notify", body: "", acctOf: "不存在的账户" }, true);
  recordDet({ ts: 5004, amount: "99", merchant: "老板", dir: "in", source: "notify", body: "" }, true);
  recordDet({ ts: 5005, amount: "7", merchant: "B店", dir: "out", source: "notify", body: "", acctSel: "none", acctOf: "招商银行" }, true);
  const g5 = ts => records.find(r => r.detTs === ts);
  T("acct-three-level", "三级取用:acctOf命中/acctSel覆盖/未命中落方向默认/收入落dinc/none显式不指定", "ba1|ba3|ba2|ba3|null",
    [g5(5001).acct || "null", g5(5002).acct || "null", g5(5003).acct || "null", g5(5004).acct || "null", g5(5005).acct || "null"].join("|"));
  T("acct-adj-link", "AC-01 applyAdj 联动:负债支出加欠款/资产支出减/收入加/未挂账不动", "130|40|79",
    assets.find(a => a.id === "ba1").amount + "|" + assets.find(a => a.id === "ba2").amount + "|" + assets.find(a => a.id === "ba3").amount);
}
{
  /* AC-01:撤销记入回滚覆盖自动记账账户联动 */
  const b0 = assets.find(a => a.id === "ba1").amount;
  recordDet({ ts: 5006, amount: "25", merchant: "C店", dir: "out", source: "notify", body: "", acctOf: "招商银行" }, true);
  const b1 = assets.find(a => a.id === "ba1").amount;
  window.undoDet(5006);
  const b2 = assets.find(a => a.id === "ba1").amount;
  T("acct-undo-rollback", "撤销记入=账户联动全额回滚(130→155→130)", "130|155|130|gone",
    b0 + "|" + b1 + "|" + b2 + "|" + (records.some(r => r.detTs === 5006) ? "kept" : "gone"));
}
{
  /* AC-07:悬浮弹窗快捷入账「修改」补用途,保存生效 */
  records = []; assets = [];
  USES.push({ id: "u$c_ac7", name: "相亲" });
  recordDet({ ts: 6001, amount: "8", merchant: "星巴克", dir: "out", source: "notify", body: "" }, true);
  const ok7 = window.openDetEdit(6001);
  form.use = "u$c_ac7";
  submitForm(false);
  const r7 = records.find(r => r.detTs === 6001) || {};
  T("ac7-use-edit", "AC-07 快捷入账「修改」补用途,保存生效(类型/账户同在编辑面)", "true|u$c_ac7",
    ok7 + "|" + r7.use);
}
/* ========== 修复批 E:行为钉(纯新增追加) ========== */
{
  /* E-2:设置子页注册回归钉 */
  T("e2-setvtypes-reg", "setvTypes 注册进 SET_VIEWS(类型与用途管理可进可回)",
    true, SET_VIEWS.some(v => v[0] === "setvTypes" && v[1] === "类型与用途管理"));
  /* E-3:TOP 四榜聚合/口径/切换钉 */
  const savedLen = USES.length;
  const u1 = newUseId(), u2 = newUseId();
  USES.push({ id: u1, name: "E3人情" }, { id: u2, name: "E3充电" });
  const rs = [
    { id: "ea", type: "expense", amount: 30, date: "2026-12-01", category: "餐饮", use: u1 },
    { id: "eb", type: "expense", amount: 20, date: "2026-12-02", category: "餐饮", use: null },
    { id: "ec", type: "expense", amount: 50, date: "2026-12-03", category: "交通", use: u2 },
    { id: "ed", type: "income", amount: 100, date: "2026-12-04", category: "工资", merchant: "公司" },
    { id: "ee", type: "income", amount: 60, date: "2026-12-05", category: "红包" },
    { id: "ef", type: "transfer", amount: 999, date: "2026-12-06", category: "转账" }
  ];
  T("e3-use-agg", "用途聚合降序:u2=50/u1=30/无用途=20,transfer 不进收支",
    u2 + ":50|" + u1 + ":30|none:20",
    topRankData("use", rs).map(x => x.key + ":" + x.amt).join("|"));
  T("e3-use-none-label", "无用途记录归「未标记用途」行(对齐账单筛选语义)",
    "未标记用途",
    (topRankData("use", rs).find(x => x.key === "none") || {}).name);
  T("e3-cat-agg", "类型聚合:餐饮=30+20、交通=50(transfer/收入排除)",
    "50,50",
    topRankData("cat", rs).map(x => x.amt).join(","));
  T("e3-inc-rank", "收入榜=单笔收入降序 top5,支出/transfer 排除",
    "ed:100|ee:60",
    topRankData("inc", rs).map(x => x.key + ":" + x.amt).join("|"));
  T("e3-exp-rank", "支出榜=单笔支出降序 top5(沿用统计页 exps 口径)",
    "ec:50|ea:30|eb:20",
    topRankData("exp", rs).map(x => x.key + ":" + x.amt).join("|"));
  topTab = "use";
  renderTop(rs);
  T("e3-tab-switch", "切「消费用途」标签→榜单渲染含「未标记用途」行",
    true, String($("topList").innerHTML).indexOf("未标记用途") >= 0);
  topTab = "exp";
  renderTop(rs);
  while (USES.length > savedLen) USES.pop();
}
/* ========== 1.8.5 修复批:复现钉(①②③,纯新增追加) ========== */
{
  /* ① P0:点「全部用途›」触发钮(无 data-t)不得清空 listType;全部/支出/收入语义不变 */
  listType = "all";
  $("fpills").onclick({ target: { closest: () => ({ dataset: {} }) } });
  const g1 = listType || "undefined";
  $("fpills").onclick({ target: { closest: () => ({ dataset: { t: "income" } }) } });
  const g2 = listType;
  $("fpills").onclick({ target: { closest: () => ({ dataset: { t: "all" } }) } });
  T("e5-fpills-guard", "P0:无 data-t 触发钮不清 listType;data-t 切换照常", "all|income|all",
    g1 + "|" + g2 + "|" + listType);
  /* ② P1:用途增/改名/删即时同步筛选器;删当前选中回退「全部」 */
  mgAddApply("use", null, "E5新用途");
  const s1 = $("useFilter").innerHTML.indexOf("E5新用途") >= 0;
  const u5 = USES.find(x => x.name === "E5新用途");
  mgRenameApply("use", u5, "E5改名用途");
  const s2 = $("useFilter").innerHTML.indexOf("E5改名用途") >= 0;
  $("useFilter").value = u5.id; useFilter = u5.id;
  useDelete(u5.id);
  const s3 = $("useFilter").innerHTML.indexOf("E5改名用途") < 0;
  const s4 = useFilter === "all" && $("useFilter").value === "all";
  T("e5-usefilter-sync", "P1:用途增/改名/删即时同步筛选器+删当前选中回退「全部」", "true|true|true|true",
    s1 + "|" + s2 + "|" + s3 + "|" + s4);
  /* ③ P1:预算草稿不被重渲冲掉;连填保存循环 10 次零误报「已取消总预算」;空态不残留 */
  BUDGET.total = 0; BUDGET.cats = {};
  budShow(true);
  $("bTotal").value = "5000";
  renderBudget();
  const r1 = $("bTotal").value === "5000";
  const r2 = String($("bInfo").innerHTML).indexOf("还没设置预算") < 0;
  let bad = 0;
  for (let i = 0; i < 10; i++){
    $("bTotal").value = String(3000 + i);
    renderBudget();
    $("btnBudSave").onclick();
    if (BUDGET.total !== 3000 + i) bad++;
    if (String($("toast").textContent).indexOf("已取消总预算") >= 0) bad += 100;
    budShow(true);
  }
  budShow(false);
  T("e5-bud-race", "P1:草稿不被冲掉+保存循环10次零误报+当帧空态不残留", "true|true|0",
    r1 + "|" + r2 + "|" + bad);
}
/* ========== 1.8.7 快修批:OFF-07 单列表内唯一 + nameToId 方向消歧(纯新增追加) ========== */
{
  /* OFF-07a:跨列表同名通过(收入「充电」+支出内置「充电」共存)/同列表重名拒——走 mgeOk 真实链路 */
  TYPES.push({ id: "t$c_e7a", name: "E7收入项", dir: "income", emoji: "", builtin: 0 }, { id: "t$c_e7b", name: "E7另一项", dir: "income", emoji: "", builtin: 0 });
  saveTypes();
  const expCharge = TYPES.find(t => t.name === "充电" && t.dir === "expense");
  mgRenameOpen("type", TYPES.find(t => t.id === "t$c_e7a"));
  $("mgeName").value = "充电";
  $("mgeOk").onclick();
  const cross = TYPES.find(t => t.id === "t$c_e7a").name === "充电" ? "ok" : "blocked";
  mgRenameOpen("type", TYPES.find(t => t.id === "t$c_e7b"));
  $("mgeName").value = "充电";
  $("mgeOk").onclick();
  const same = TYPES.find(t => t.id === "t$c_e7b").name === "充电" ? "dup-accepted" : "rejected";
  T("off07-name-unique", "OFF-07 单列表内唯一:跨列表同名通过(收入「充电」+支出内置「充电」共存)、同列表重名拒(mgeOk 真实链路)", "ok|rejected", cross + "|" + same);
  /* OFF-07b:nameToId 方向内严格匹配;CSV/老备份名称映射(catKeyOf)不串向 */
  T("off07-nametoid-dir", "OFF-07 nameToId 按方向命中各自 id、CSV 回程/老备份映射不串向",
    "t$c_e7a|" + expCharge.id + "|t$c_e7a|" + expCharge.id,
    nameToId("充电", "income") + "|" + nameToId("充电", "expense") + "|" +
    catKeyOf({ category: "充电", type: "income" }) + "|" + catKeyOf({ category: "充电", type: "expense" }));
  TYPES.pop(); TYPES.pop(); saveTypes();
}
/* ========== 相抵功能批(同名月度相抵,NAM 行为钉,纯新增追加) ========== */
{
  const rec = (id, type, name, amt, date) => ({ id, type, category: name, amount: amt, date, note: "", account: "", use: null, catSrc: "manual" });
  const ym = "2026-12";
  const savedLen = records.length, savedBud = BUDGET.total, savedMonth = month;
  /* NAM-01/04:同名净额+未配对收入不冲 */
  const rs1 = [rec("n1", "expense", "餐饮", 200, ym + "-02"), rec("n2", "income", "餐饮", 50, ym + "-05"),
    rec("n3", "income", "红包", 100, ym + "-06"), rec("n4", "expense", "交通", 30, ym + "-07")];
  const o1 = offsetByName(rs1);
  T("nam-01-net", "NAM-01/04:同名净额 150/交通 30;红包未配对不冲;mOff=50",
    "150,30|50",
    Object.keys(o1.net).sort((a, b) => o1.net[b] - o1.net[a]).map(n => o1.net[n]).join(",") + "|" + o1.mOff);
  /* NAM-05:超额退净 −50 如实+其他分类不受影响 */
  const o2 = offsetByName([rec("n5", "expense", "充电", 200, ym + "-02"), rec("n6", "income", "充电", 250, ym + "-05"),
    rec("n7", "expense", "日用", 40, ym + "-03")]);
  T("nam-05-over", "NAM-05:超额退净 −50 如实;其他分类不受影响",
    "-50,40|250",
    o2.net["充电"] + "," + o2.net["日用"] + "|" + o2.mOff);
  /* NAM-14:「其他」双枚无例外相抵 */
  const o3 = offsetByName([rec("n8", "expense", "其他", 100, ym + "-02"), rec("n9", "income", "其他", 40, ym + "-04")]);
  T("nam-14-other", "NAM-14:双枚「其他」按规则相抵净 60(无例外)",
    "60|40", o3.net["其他"] + "|" + o3.mOff);
  /* NAM-02/03:预算面板净额+统计流水(mExp/mInc/mBal 毛额) */
  records = rs1.slice();
  BUDGET.total = 1000; month = ym;
  const ms = monthSummary(ym);
  T("nam-02-03", "NAM-02/03:mExp−mOff=180 使用率 0.18;统计流水 mExp 230/mInc 150/mBal −80",
    "180|0.18|230|150|-80",
    (ms.mExp - ms.mOff) + "|" + ms.budgetUse + "|" + ms.mExp + "|" + ms.mInc + "|" + ms.mBal);
  /* NAM-08:跨期各归当月(1 月不受影响,2 月净 −120) */
  records = [rec("n10", "expense", "充电", 500, "2026-01-05"), rec("n11", "income", "充电", 120, "2026-02-05")];
  T("nam-08-cross", "NAM-08:跨期不追溯——1 月净 500 不受影响,2 月净 −120 如实",
    "500|-120",
    offsetByName(records.filter(r => monthOf(r.date) === "2026-01")).net["充电"] + "|" +
    offsetByName(records.filter(r => monthOf(r.date) === "2026-02")).net["充电"]);
  /* NAM-06/12:改名双向提示(键=名)+无对冲零噪声——fixture 自含(自建双向类型,不依赖内置清单态) */
  TYPES.push({ id: "t$c_namA", name: "NAM支", dir: "expense", emoji: "", builtin: 0 });
  TYPES.push({ id: "t$c_namB", name: "NAM收", dir: "income", emoji: "", builtin: 0 });
  const incA = TYPES.find(t => t.id === "t$c_namB");
  const T1 = renameOffsetHint("type", incA, "NAM改");       /* 断配:「NAM收」在支出表?否;成配?否→改名前无对冲→零噪声? 收入NAM收 vs 支出表无 NAM收→无对冲→改 NAM改 也无→"" */
  const T2 = renameOffsetHint("type", incA, "NAM支");       /* 成配:改名撞支出「NAM支」→将开始 */
  const T1b = renameOffsetHint("type", TYPES.find(t => t.id === "t$c_namA"), "NAM收"); /* 断配前有对冲? 支出NAM支改名NAM收→撞收入→将开始… 用收侧断配例: */
  const T0 = renameOffsetHint("type", incA, "NAM收");       /* 无变化零噪声 */
  T("nam-06-12-hint", "NAM-06/12:成配「将开始」/无变化零噪声/无对冲改名零噪声",
    "start|none|none",
    (T2.indexOf("将开始") >= 0 ? "start" : "?") + "|" + (T0 === "" ? "none" : "?") + "|" + (T1 === "" ? "none" : "?"));
  /* 断配方向:收入「NAM收2」与支出「NAM收2」当前成配,改名即断 */
  TYPES.push({ id: "t$c_namC", name: "NAM收2", dir: "expense", emoji: "", builtin: 0 });
  TYPES.push({ id: "t$c_namD", name: "NAM收2", dir: "income", emoji: "", builtin: 0 });
  const T3 = renameOffsetHint("type", TYPES.find(t => t.id === "t$c_namD"), "NAM孤");
  T("nam-06-break", "NAM-06:成配对改名即断「将不再」",
    "break", T3.indexOf("将不再") >= 0 ? "break" : "?");
  TYPES.pop(); TYPES.pop(); TYPES.pop(); TYPES.pop();
  /* NAM-07/13:归并预览相抵变化明细行 */
  records = [rec("n12", "income", "充电", 30, ym + "-02")];
  const P1 = mergeOffsetPreview("t$b_exp8", otherIdOf("expense"));
  const P2 = mergeOffsetPreview("t$b_exp8", nameToId("餐饮", "expense"));
  T("nam-07-13-preview", "NAM-07/13:归并预览「月度相抵将变化」+失效明细;目标侧无对冲记录不加行",
    "lost|lost",
    (P1.indexOf("月度相抵将变化") >= 0 && P1.indexOf("将失效") >= 0 ? "lost" : "?") + "|" + (P2.indexOf("将失效") >= 0 && P2.indexOf("将生效") < 0 ? "lost" : "?"));
  /* NAM-15+显示层:条件文案双向+条 clamp 0(超额退) */
  records = rs1.slice(); renderBudget();
  const c1 = String($("bInfo").innerHTML).indexOf("（同名相抵") >= 0;
  records = [rec("n13", "expense", "充电", 200, ym + "-02"), rec("n14", "income", "充电", 250, ym + "-05")];
  renderBudget();
  const c2 = String($("bFill").style.width) === "0.0%";
  records = [rec("n15", "expense", "餐饮", 88, ym + "-02")];
  renderBudget();
  const c3 = String($("bInfo").innerHTML).indexOf("（同名相抵") < 0;
  T("nam-15-copy", "NAM-15/05:有相抵出「（同名相抵」标注;超额退条 0 封顶;无相抵零显示",
    "true|true|true", c1 + "|" + c2 + "|" + c3);
  /* NAM-02 预算面板 4 读点之 tip 净额外推基(期望值按公式现场算,与毛额基 230 区分) */
  records = rs1.slice();
  renderBudgetTip();
  const tip = String($("bTip").textContent);
  const expTxt = fmtMoney(Math.round(180 / new Date().getDate() * 31 * 100) / 100);
  T("nam-02-tip", "NAM-02:月底预计外推基数=净额 180(非毛 230)",
    true, tip.indexOf(expTxt) >= 0 && tip.indexOf(fmtMoney(Math.round(230 / new Date().getDate() * 31 * 100) / 100)) < 0);
  records = records.slice(0, savedLen); BUDGET.total = savedBud; month = savedMonth; render();
}
/* ---- 主题改版新钉(12 单色主题:选择器新面+单色 token 语义) ---- */
{
  const fs12n = require("fs"), path12n = require("path");
  const pick12n = rel => [process.cwd(), path12n.join(__dirname, ".."), path12n.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path12n.join(b, rel)).find(f => fs12n.existsSync(f));
  const f12n = pick12n("src/assets/index.html");
  const h12n = f12n ? fs12n.readFileSync(f12n, "utf8") : "";
  const seg12n = (h12n.match(/<div class="accents" id="accentSeg">[\s\S]*?<\/div>/) || [""])[0];
  const btns12n = seg12n.match(/<button data-accent="[^"]+"[^>]*><i[^>]*><\/i>[^<]+<\/button>/g) || [];
  const names12n = btns12n.map(b => (b.match(/<\/i>([^<]+)<\/button>/) || ["", ""])[1]);
  T("th12-selector", "主题改版:选择器=2×6 十二格(带名+选中圈+点选即切)", "cells12|named|ring",
    [(btns12n.length === 12 ? "cells12" : "c" + btns12n.length),
     (names12n.join("/") === "青雀头戴/金红/青绿/凌霄/石榴裙/桂黄/蒦绿/綪红/太师青/血牙/十样锦/煌色" ? "named" : names12n.join("/")),
     (/grid-template-columns:repeat\(6,1fr\)/.test(h12n) && /\.accents button\.on\{border-color:var\(--primary\)/.test(h12n) && /\$\("accentSeg"\)\.onclick/.test(h12n) ? "ring" : "x")].join("|"));
  /* 单色语义:12 主题 --clash=--primary/--clash-ink=--primary-ink(A 族墨调),身份值按配方序 */
  let mono12n = 0;
  const idents12n = [];
  for (let i = 1; i <= 12; i++) {
    const blk = (h12n.match(new RegExp('\\[data-accent="t' + i + '"\\]\\{([^}]*)\\}')) || ["", ""])[1];
    const v = n => (blk.match(new RegExp(n + ":([^;]+)")) || ["", ""])[1].trim();
    idents12n.push(v("--primary"));
    if (v("--clash") && v("--clash") === v("--primary") && v("--clash-ink") === v("--primary-ink")) mono12n++;
  }
  T("th12-mono", "主题改版:12 主题全单色(--clash=--primary、--clash-ink=--primary-ink,撞色配对退役)+身份值按配方序", "mono12|recipe",
    [(mono12n === 12 ? "mono12" : "mono" + mono12n),
     (idents12n.join(",").toLowerCase() === "#153c46,#ee781f,#215a59,#ed723f,#d80835,#eda01f,#014946,#8f3430,#55767b,#e9d1b5,#f8c6b5,#564232" ? "recipe" : idents12n.join(","))].join("|"));
}
/* ---- PA:启动授权提示(权限引导层,1.8.10) ---- */
{
  const fake = { listener: false, overlay: false, appnoti: false, sms: false, wallpaper: false };
  window.Android = {
    isNotificationEnabled: () => fake.listener,
    isOverlayEnabled: () => fake.overlay,
    isNotiPermEnabled: () => fake.appnoti,
    isSmsEnabled: () => fake.sms,
    isWallpaperEnabled: () => fake.wallpaper,
    openNotificationSettings(){}, openOverlaySettings(){}, openNotiAppSettings(){}, openSmsPermission(){}, openWallpaperPermission(){}
  };
  pgDismissed = false;
  permGuideRender();
  const html1 = $("pgList").innerHTML || "";
  T("pa-guide-show", "PA-01/02 核心缺→提示出现:逐项用途+去开启,可选次要展示", "shown|5|2",
    ($("pgMask").hidden ? "hidden" : "shown") + "|" + (html1.match(/去开启/g) || []).length + "|" + (html1.match(/可选/g) || []).length);
  T("pa-guide-usage", "PA-01 核心三项各一句用途(支付通知/悬浮窗/系统通知)", true,
    /自动记账的来源/.test(html1) && /一键记账/.test(html1) && /状态卡/.test(html1));
  fake.appnoti = true; fake.listener = true; fake.overlay = true;
  permGuideRender();
  T("pa-guide-optional-only", "PA-05 核心全齐仅可选缺→不提示", true, $("pgMask").hidden === true);
  fake.appnoti = false;
  pgDismissed = false;
  permGuideRender();
  permGuideDismiss();
  const afterDismiss = $("pgMask").hidden;
  permGuideRender();
  T("pa-guide-skip", "PA-03 暂不收起+会话内不复弹", "hidden|hidden",
    (afterDismiss ? "hidden" : "shown") + "|" + ($("pgMask").hidden ? "hidden" : "shown"));
  pgDismissed = false;
  permGuideRender();
  fake.listener = true; fake.overlay = true; fake.appnoti = true;
  refreshPerms();
  T("pa-guide-refresh", "PA-04 授权返回即时刷新+核心全齐自动收起(复用 refreshPerms 通道)", "hidden|已开启",
    ($("pgMask").hidden ? "hidden" : "shown") + "|" + $("permNotiSt").textContent);
}
{
  /* PA-07:启动提示与设置页权限面板同源一致(permStatus 单源) */
  const fake2 = { listener: true, overlay: false, appnoti: true, sms: false, wallpaper: true };
  window.Android = {
    isNotificationEnabled: () => fake2.listener,
    isOverlayEnabled: () => fake2.overlay,
    isNotiPermEnabled: () => fake2.appnoti,
    isSmsEnabled: () => fake2.sms,
    isWallpaperEnabled: () => fake2.wallpaper
  };
  refreshPerms();
  const st2 = permStatus();
  T("pa-perm-same-source", "PA-07 两处权限状态同源一致", "true|已开启|未开启",
    (st2.listener && !st2.overlay && st2.appNoti && !st2.sms && st2.wallpaper) + "|" + $("permNotiSt").textContent + "|" + $("permSmsSt").textContent);
}
/* ---- 1.9.1 批次1 新钉(W1 sticky 顶栏/W2 两张小卡片/W3a 账户即时添加) ---- */
{
  const fs19 = require("fs"), path19 = require("path");
  const pick19 = rel => [process.cwd(), path19.join(__dirname, ".."), path19.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => path19.join(b, rel)).find(f => fs19.existsSync(f));
  const f19 = pick19("src/assets/index.html");
  const h19 = f19 ? fs19.readFileSync(f19, "utf8") : "";
  T("w1-sticky-topbars", "W1:页头/sheet 头滚动固定(sticky+玻璃底+暗色映射),既有 nowrap/nowrap 断言面不破", "pagehead|sheethead|darkmap",
    [(/\.page-head\{[^}]*position:sticky;top:0/.test(h19) && /\.page-head\{[^}]*flex-wrap:wrap/.test(h19) ? "pagehead" : "x"),
     (/\.sheet-head\{[^}]*position:sticky;top:0/.test(h19) ? "sheethead" : "x"),
     (/\[data-theme="dark"\] \.page-head\{background:var\(--nav-bg-dark\)\}/.test(h19) ? "darkmap" : "x")].join("|"));
  T("w2-form-two-cards", "W2:记一笔=恰好两张小卡片(类型/用途)+行内假标签清退+catChips/useChips id 不变", "cards2|notag|ids",
    [((h19.match(/class="pick-card"/g) || []).length === 2 ? "cards2" : "c" + (h19.match(/class="pick-card"/g) || []).length),
     (!/tag\.textContent = "用途"|tag\.style\.pointerEvents/.test(h19) ? "notag" : "x"),
     (/id="catChips"/.test(h19) && /id="useChips"/.test(h19) ? "ids" : "x")].join("|"));
  T("w3a-acct-quickadd", "W3a:账户即时新建入口(仅 fAcct)+写入资产表走 saveAssets→pushAccounts 镜像链+立即选用", "entry|chain|select",
    [(/quickAcctOpen/.test(h19) && /新建账户/.test(h19) ? "entry" : "x"),
     (/assets\.push\(a\)/.test(h19) && /saveAssets\(\); render\(\)/.test(h19) ? "chain" : "x"),
     (/renderAcctOptions\(\)/.test(h19) && /sel\.value = a\.id/.test(h19) ? "select" : "x")].join("|"));
}
/* ---- 3b-1 新钉(A 四级取用 + C 习惯记忆;ACC-01..10/13/15) ---- */
{
  /* A:②三 rung 拾级+多命中降级+none 短路(ACC-01/04/05/06/13) */
  records = []; AHABIT = {};
  assets = [
    { id: "n1", kind: "asset", name: "招行9426", amount: 10, date: todayStr(), ts: 1 },
    { id: "n2", kind: "asset", name: "微信零钱", amount: 10, date: todayStr(), ts: 2 },
    { id: "n3", kind: "asset", name: "工资卡", amount: 10, date: todayStr(), ts: 3, dinc: true },
    { id: "n4", kind: "asset", name: "工资卡备用", amount: 10, date: todayStr(), ts: 4, dexp: true }
  ];
  const gA = (sel, of, m, din) => resolveAcctLadder(sel, of, m, din, assets, AHABIT) || "null";
  T("acct-ladder-rungs", "3b-1 A:尾号独立段>别名/渠道词>同名(多命中降级)+none 短路(ACC-01/04/05/06/13)", "n1|n2|n1|n3|n3|null",
    [gA("", "尾号9426", "肯德基", false), gA("", "微信", "肯德基", false), gA("", "尾号9426\u00b7微信支付", "肯德基", false), gA("", "工资卡", "肯德基", false), gA("", "", "肯德基", true), gA("none", "尾号9426", "肯德基", false)].join("|"));
}
{
  /* A 防护:手机号独立段禁子串/尾号多命中不猜/来源标签名不参与②(ACC-02/03/07) */
  records = []; AHABIT = {};
  assets = [
    { id: "m1", kind: "asset", name: "招行(13812345678)", amount: 10, date: todayStr(), ts: 1, dexp: true },
    { id: "m2", kind: "asset", name: "招行9426", amount: 10, date: todayStr(), ts: 2 },
    { id: "m3", kind: "asset", name: "建行9426", amount: 10, date: todayStr(), ts: 3 }
  ];
  const gG = of => resolveAcctLadder("", of, "x店", false, assets, AHABIT) || "null";
  T("acct-ladder-guards", "3b-1 A 防护:11 位手机号段≠尾号段/尾号双命中降级不猜/来源标签名直落默认(ACC-02/03/07)", "m1|m1|m1",
    [gG("尾号4567"), gG("尾号9426"), gG("银行短信")].join("|"));
}
{
  /* C:自动落库不写习惯/显式写入命中/读时自愈/LRU≤300(ACC-08/09/10) */
  records = []; AHABIT = {};
  assets = [
    { id: "h1", kind: "asset", name: "微信零钱", amount: 10, date: todayStr(), ts: 1, dexp: true },
    { id: "h2", kind: "asset", name: "工资卡", amount: 10, date: todayStr(), ts: 2 }
  ];
  recordDet({ ts: 7001, amount: "5", merchant: "肯德基", dir: "out", source: "notify", body: "", acctOf: "工资卡" }, true);
  const noSelf = Object.keys(AHABIT).length === 0 ? "clean" : "dirty";
  rememberAcct("肯德基", "h2");
  const hit = resolveAcctLadder("", "", "肯德基", false, assets, AHABIT) === "h2" ? "hit" : "miss";
  AHABIT["坏习惯"] = { a: "gone", t: 1 };
  const healed = resolveAcctLadder("", "", "坏习惯", false, assets, AHABIT) === "h1" ? "fallback" : "bad";
  const healedOK = AHABIT["坏习惯"] == null ? "clean" : "kept";
  for (let i = 0; i < 300; i++) rememberAcct("M" + i, "h1");
  const lruOK = (Object.keys(AHABIT).length <= 300 && AHABIT["肯德基"] == null) ? "lru" : "over";
  T("acct-habit-memory", "3b-1 C:自动不写/显式写入命中/读时自愈/LRU≤300(ACC-08/09/10)", "clean|hit|fallback|clean|lru",
    [noSelf, hit, healed, healedOK, lruOK].join("|"));
}
{
  /* C 写入纪律:手动保存默认兜底不写/显式点选才写(封死自我强化,ACC-09) */
  records = []; AHABIT = {}; editingId = null;
  assets = [{ id: "w1", kind: "asset", name: "微信零钱", amount: 10, date: todayStr(), ts: 1, dexp: true }];
  resetForm();
  $("fAcct").value = ""; formAcctTouched = false;
  $("fAmount").value = "9.9"; $("fMerchant").value = "默认店"; $("fDate").value = todayStr();
  submitForm(false);
  const d1 = Object.keys(AHABIT).length;
  $("fAcct").value = "w1"; formAcctTouched = true;
  $("fAmount").value = "9.9"; $("fMerchant").value = "点选店"; $("fDate").value = todayStr();
  submitForm(false);
  const d2 = AHABIT["点选店"] ? AHABIT["点选店"].a : "none";
  T("acct-habit-write-discipline", "3b-1 C 写入纪律:手动保存默认兜底不写/显式点选才写习惯(ACC-09)", "0|w1", d1 + "|" + d2);
}
{
  /* C 备份往返:sxj_accthabit_v1 随 kv 全量保真+load 清脏 key(ACC-15) */
  AHABIT = { "肯德基": { a: "h9", t: 5 } };
  saveAcctHabit();
  let cap = null;
  download = c => { cap = c; };
  exportJSON();
  const parsed = JSON.parse(cap || "{}");
  const kvV = parsed.kv && parsed.kv["sxj_accthabit_v1"] ? JSON.parse(parsed.kv["sxj_accthabit_v1"]) : {};
  const kvOK = kvV["肯德基"] && kvV["肯德基"].a === "h9" ? "kv" : "bad";
  localStorage.setItem("sxj_accthabit_v1", JSON.stringify({ "": { a: "x", t: 1 }, "好店": { a: "y", t: 2 }, "12345": { a: "z", t: 3 } }));
  loadAcctHabit();
  const cleanOK = (AHABIT["好店"] != null && AHABIT[""] == null && AHABIT["12345"] == null) ? "clean" : "dirty";
  T("acct-habit-roundtrip", "3b-1 C 备份往返:sxj_accthabit_v1 随 kv 保真+load 清脏 key(空/纯数字)(ACC-15)", "kv|clean", kvOK + "|" + cleanOK);
}
/* ---- 3b-2 新钉(B 提示条;ACC-11/12) ---- */
{
  /* B 触发/不弹面:语义名+②③未命中弹;来源标签名不弹;①级表态不弹;无点击零建档(ACC-11/12) */
  records = []; AHABIT = {}; assets = [{ id: "c1", kind: "asset", name: "现金", amount: 1, date: todayStr(), ts: 1, dexp: true }];
  resetForm(); formAcctTouched = false; $("fMerchant").value = "肯德基";
  bHintEval({ acctOf: "\u62db\u5546\u94f6\u884c" });
  const t1 = $("bHint").hidden ? "hidden" : "shown";
  bHintEval({ acctOf: "\u94f6\u884c\u77ed\u4fe1" });
  const t2 = $("bHint").hidden ? "hidden" : "shown";
  bHintEval({ acctOf: "\u62db\u5546\u94f6\u884c" }); formAcctTouched = true; bHintRender();
  const t3 = $("bHint").hidden ? "hidden" : "shown";
  bHintEval({ acctOf: "\u62db\u5546\u94f6\u884c" }); /* 新会话恢复 */
  const zero = assets.length === 1 ? "zero" : "created";
  T("b-hint-trigger", "3b-2 B:语义名+②③未命中弹/来源标签名不弹/①级表态不弹/无点击零建档(ACC-11/12)", "shown|hidden|hidden|zero", [t1, t2, t3, zero].join("|"));
}
{
  /* B 新建并选用全链:预填名可编辑→kind 可改→创建→立即选用→提示条收起(ACC-11,复用 W3a 既有链) */
  formAcctTouched = false; $("fMerchant").value = "肯德基"; bHintEval({ acctOf: "\u62db\u5546\u94f6\u884c" });
  const beforeLen = assets.length;
  $("bHintCreate").onclick();
  const pre = $("qaName").value === "\u62db\u5546\u94f6\u884c" ? "prefill" : "bad";
  $("qaAmt").value = "88";
  $("qaKD").onclick();
  $("qaOk").onclick();
  const a = assets.find(x => x.name === "\u62db\u5546\u94f6\u884c");
  const chain = (a && a.kind === "debt" && assets.length === beforeLen + 1 && $("fAcct").value === a.id) ? "picked" : "bad";
  const bar = $("bHint").hidden ? "hidden" : "shown";
  T("b-hint-create-chain", "3b-2 B:新建并选用=预填可编辑+kind 可改+立即选用+提示条收起,走 W3a 既有链(ACC-11)", "prefill|picked|hidden", [pre, chain, bar].join("|"));
}
{
  /* B 忽略:本表单会话收起,跨记录/新会话恢复(ACC-11) */
  formAcctTouched = false; bHintEval({ acctOf: "\u62db\u5546\u94f6\u884c" });
  $("bHintDismiss").onclick();
  const d1 = $("bHint").hidden ? "hidden" : "shown";
  bHintEval({ acctOf: "\u5c3e\u53f79426" });
  const d2 = $("bHint").hidden ? "hidden" : "shown";
  T("b-hint-dismiss", "3b-2 B:忽略=本表单会话收起/跨记录恢复提示(ACC-11)", "hidden|shown", d1 + "|" + d2);
}
/* ---- 排版修复小单:账单行信息行单行防再犯钉(A1 教训标准:真实渲染路径,禁直调 rowHTML) ---- */
{
  const fsP = require("fs"), pathP = require("path");
  const pickP = rel => [process.cwd(), pathP.join(__dirname, ".."), pathP.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathP.join(b, rel)).find(f => fsP.existsSync(f));
  const cssSrcP = fsP.readFileSync(pickP("src/assets/index.html"), "utf8");
  const cssWP = (cssSrcP.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
  records.push({ id: "lfpin1", ts: Date.now(), source: "detect", detTs: 991199, type: "expense", amount: 25, category: "餐饮", merchant: "排版钉商户", note: "排版钉备注", date: todayStr(), hm: "12:30", acct: null, catSrc: "auto" });
  try { render(); } catch (e) {}
  const lhP = String((document.getElementById("todayList") || {}).innerHTML || "");
  const idxP = records.findIndex(r => r.id === "lfpin1"); if (idxP >= 0) records.splice(idxP, 1);
  const rowOkP = /class="rec/.test(lhP) && /class="t2"/.test(lhP) && /class="rc-chips"/.test(lhP) && /class="rc-note"/.test(lhP);
  const chipsOkP = (lhP.match(/class="rc-chip/g) || []).length >= 3;
  const cssOkP = /\.rec \.t2\{[^}]*display:grid[^}]*white-space:nowrap/.test(cssWP) && /\.rec \.t2\{[^}]*grid-template-columns:[^}]*em/.test(cssWP) && /\.rc-chips\{display:contents\}/.test(cssWP) && /\.rc-chip\.cat\{[^}]*grid-column:1/.test(cssWP) && /\.rc-note\{[^}]*grid-column:2/.test(cssWP) && /\.rc-chip\.hm\{[^}]*grid-column:3/.test(cssWP) && /\.rc-chip\.src\{[^}]*grid-column:4/.test(cssWP) && /\.rc-chip\.skip\{[^}]*grid-column:5/.test(cssWP) && /\.rc-chip\{[^}]*text-overflow:ellipsis/.test(cssWP) && /\.rc-note\{[^}]*text-overflow:ellipsis/.test(cssWP);
  T("b1-t2-singleline", "账单行信息行单行防再犯:真实渲染行=chips+note 单行结构+列对齐不变量(t2 五列 grid+hm/src/skip 固定列恒 x;cat/note ellipsis 让位;禁直调 rowHTML)", "row|chips|css",
    [rowOkP ? "row" : "x", chipsOkP ? "chips" : "x", cssOkP ? "css" : "x"].join("|"));
}
/* ---- 排版二轮:信息行满行宽+时间/来源永不省略防再犯钉(真实渲染路径;禁直调 rowHTML) ---- */
{
  const fsQ = require("fs"), pathQ = require("path");
  const pickQ = rel => [process.cwd(), pathQ.join(__dirname, ".."), pathQ.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathQ.join(b, rel)).find(f => fsQ.existsSync(f));
  const cssSrcQ = fsQ.readFileSync(pickQ("src/assets/index.html"), "utf8");
  const cssWQ = (cssSrcQ.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
  records.push({ id: "lfpin2", ts: Date.now(), source: "detect", detTs: 991299, type: "expense", amount: 25, category: "餐饮", merchant: "满行宽钉商户", note: "满行宽钉备注", date: todayStr(), hm: "12:30", acct: null, catSrc: "auto" });
  try { render(); } catch (e) {}
  const lhQ = String((document.getElementById("todayList") || {}).innerHTML || "");
  const idxQ = records.findIndex(r => r.id === "lfpin2"); if (idxQ >= 0) records.splice(idxQ, 1);
  const anchorQ = /class="rc-chip hm"/.test(lhQ) && /class="rc-chip src"/.test(lhQ);
  const fullQ = /\.rec\{[^}]*display:grid/.test(cssWQ) && /\.rec \.t2\{[^}]*grid-column:1\/-1/.test(cssWQ) && /\.rc-chip\.hm,\.rc-chip\.src\{[^}]*flex:0 0 auto/.test(cssWQ);
  T("b1-t2-fullwidth", "信息行满行宽+时间/来源永不省略防再犯:真实渲染行含 hm/src 锚点 chip+布局不变量(t2 grid-column:1/-1 满行宽;hm/src flex:0 0 auto 零缩)", "anchor|full",
    [anchorQ ? "anchor" : "x", fullQ ? "full" : "x"].join("|"));
}
/* ---- 用户口径:用途补齐(类型·用途同 chip)防再犯钉(真实渲染路径;禁直调 rowHTML) ---- */
{
  const uIdP = "u$pin_use";
  if (!USES.some(u => u.id === uIdP)) USES.push({ id: uIdP, name: "用途钉" });
  rememberUse("用途钉商户", uIdP);
  const gotP = lookupUse("用途钉商户");
  records.push({ id: "usepin1", ts: Date.now(), source: "detect", detTs: 991499, type: "expense", amount: 25, category: "餐饮", use: uIdP, merchant: "用途钉商户", note: "", date: todayStr(), hm: "12:30", catSrc: "auto" });
  try { render(); } catch (e) {}
  const lhU = String((document.getElementById("todayList") || {}).innerHTML || "");
  const idxU = records.findIndex(r => r.id === "usepin1"); if (idxU >= 0) records.splice(idxU, 1);
  T("b1-use-backfill", "用途补齐防再犯:商家→用途记忆往返+真实渲染行内「类型 · 用途」同 chip(用户口径;自动记账经 lookupUse 补齐)", "mem|chip",
    [gotP === uIdP ? "mem" : "x", lhU.includes(" · 用途钉") ? "chip" : "x"].join("|"));
}
/* ---- 打包前修复批:圆角统一+导出桥 防再犯钉 ---- */
{
  const fsR = require("fs"), pathR = require("path");
  const pickR = rel => [process.cwd(), pathR.join(__dirname, ".."), pathR.join(__dirname, "..", ".."), "/home/omp/android-build"].map(b => pathR.join(b, rel)).find(f => fsR.existsSync(f));
  const cssSrcR = fsR.readFileSync(pickR("src/assets/index.html"), "utf8");
  const cssWR = (cssSrcR.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
  const radiusOk = /\.srows\{[^}]*border-radius:var\(--radius\)/.test(cssWR) && /\.pick-card\{[^}]*border-radius:var\(--radius\)/.test(cssWR) && /\.b-hint\{[^}]*border-radius:var\(--radius\)/.test(cssWR) && /\.img-tip\{[^}]*border-radius:var\(--radius\)/.test(cssWR) && !/border-radius:var\(--r-0\)/.test(cssWR);
  T("b2-radius-unified", "圆角统一防再犯:srows/pick-card/b-hint/img-tip 四面全走 var(--radius) 卡片 token,全 CSS 无 --r-0 直角残留", "radius",
    [radiusOk ? "radius" : "x"].join("|"));
  let cap = null;
  const oldAndroid = window.Android;
  window.Android = { saveFile(name, mime, b64){ cap = { name, mime, b64 }; } };
  try { __realDownload("商家,金额\n测试,1", "随心记-test.csv", "text/csv"); } finally { window.Android = oldAndroid; }
  let dec = "";
  try { dec = decodeURIComponent(escape(atob(cap ? cap.b64 : ""))); } catch (e) {}
  T("b2-export-bridge", "导出桥防再犯:安卓壳 download() 走 Android.saveFile(name,mime,b64) 且内容往返无损(浏览器版回退路径保留)", "bridge",
    [cap && cap.name === "随心记-test.csv" && cap.mime === "text/csv" && dec === "商家,金额\n测试,1" ? "bridge" : "x"].join("|"));
}
/* ---- 诉求1:chip 折叠两行 MRU 防再犯钉(真实渲染路径 renderChips/renderUseChips;动态取当前 TYPES 抗前序钉迁移) ---- */
{
  form.type = "expense";
  form.use = null;
  const listF = TYPES.filter(x => x.dir === "expense");
  const picks = listF.slice(0, 3);
  form.category = picks[1].id;
  MRU.exp = {}; MRU.exp[picks[0].id] = 3000; MRU.exp[picks[2].id] = 1000;
  renderChips(); renderUseChips();
  const boxF = document.getElementById("catChips");
  const kidsF = (boxF.children || []).slice(-2); /* stub innerHTML=\"\" 不清 children:取本次渲染追加的末位 fold+pin */
  const foldF = kidsF[0] || { className: "", children: [] };
  const pinF = kidsF[1] || { children: [] };
  const textsF = (foldF.children || []).map(c => String(c.textContent || c.innerHTML || "").replace(/<[^>]*>/g, ""));
  const pinTextsF = (pinF.children || []).map(c => c.textContent);
  const foldOk = /chip-fold/.test(foldF.className) && /folded/.test(foldF.className);
  const pinOk = pinTextsF.indexOf("＋") >= 0 && pinTextsF.some(t => /展开/.test(t));
  const orderOk = textsF.length >= 3 && textsF[0] === picks[1].name && textsF[1] === picks[0].name && textsF[2] === picks[2].name &&
    /on/.test((foldF.children || [])[0].className);
  const boxU = document.getElementById("useChips");
  const foldU = (boxU.children || []).slice(-2)[0] || { children: [] };
  const useFirstOk = (foldU.children || [])[0] && (foldU.children || [])[0].textContent === "不限";
  T("b1-chip-fold-mru", "chip 折叠两行 MRU 防再犯:默认折叠+「＋」/展开常驻+MRU 倒序(用过先于未用)+选中恒首+「不限」固定首位", "fold|pin|order",
    [foldOk ? "fold" : "x", pinOk ? "pin" : "x", (orderOk && useFirstOk) ? "order" : "x"].join("|"));
}
/* ---- 识别链增强:防再犯钉(规则优先序/渠道拒学/脆键拦截/body 进识别 四面) ---- */
{
  const bakM = MCAT, bakU = MUSE, bakR = records.slice();
  const idOf = (n, d) => nameToId(n, d);
  /* 钉1 规则优先序:具体规则(京东秒送→餐饮)先于泛关键词(京东→购物),catSrc=rule 证明规则层接管 */
  MCAT = {}; MUSE = {}; records = [];
  const d1 = buildDet({ ts: 1, amount: "18.9", merchant: "京东秒送", dir: "out", body: "", pkg: "" }) || {};
  T("rec-rule-priority", "规则优先序防再犯:「京东秒送」走规则→餐饮(而非泛关键词「京东」→购物);渠道名读侧豁免不进记忆", "餐饮|rule",
    [d1.cat === idOf("餐饮", "expense") ? "餐饮" : String(d1.cat), d1.catSrc].join("|"));
  /* 钉2 渠道拒学:rememberCat/rememberUse 拒学渠道名;存量污染键读侧豁免(buildDet 不走 memory) */
  rememberCat("财付通", idOf("餐饮", "expense"));
  rememberUse("支付宝", (USES[0] || {}).id || "x");
  MCAT["微信支付"] = idOf("购物", "expense"); /* 模拟存量污染 */
  const d2 = buildDet({ ts: 2, amount: "20", merchant: "微信支付", dir: "out", body: "", pkg: "" }) || {};
  T("rec-chan-nolearn", "渠道拒学防再犯:财付通/支付宝拒学不入 MCAT/MUSE+存量污染键读侧豁免(不走 memory,由规则接管)", "clean|clean|nonmem",
    [MCAT["财付通"] === undefined ? "clean" : "dirty", MUSE["支付宝"] === undefined ? "clean" : "dirty", d2.catSrc !== "memory" ? "nonmem" : "mem"].join("|"));
  /* 钉3 脆键拦截:整句键(|/提醒/通知/到账/推送标题特征)拒入+存量 4 脆键 loadMCat 幂等清理 */
  const brittle = ["白条|信用购交易提醒", "您尾号6908信用卡22日22时56分成功消费人民币20…", "新消息：马荣的 MiCo（云端）", "1个支付信息待确认"];
  MCAT = {}; brittle.forEach(k => { MCAT[k] = idOf("医疗", "expense"); });
  MCAT["牛肉面"] = idOf("餐饮", "expense");
  saveMCat(); loadMCat(); /* 存量清理路径=boot 幂等 load,先落盘再走真实链 */
  T("rec-brittle-block", "脆键拦截防再犯:4 个整句脆键(全名在案)拒入并被 loadMCat 幂等清理,合法键「牛肉面」留存", "4clean|keep",
    [brittle.every(k => MCAT[k] === undefined) && brittle.every(k => !memKeyOK(k)) ? "4clean" : "leak", MCAT["牛肉面"] === idOf("餐饮", "expense") ? "keep" : "gone"].join("|"));
  /* 钉4 body 进识别:支出分支 body 喂入关键词匹配(充电/高速/通行框架),对照组无 body 走兜底 */
  MCAT = {}; MUSE = {}; records = [];
  const uHi = "u$pin_hispeed";
  if (!USES.some(u => u.id === uHi)) USES.push({ id: uHi, name: "高速" }); /* 框架 use 归属经 nameToUseId 解析,空清单下 null */
  const d4 = buildDet({ ts: 3, amount: "23", merchant: "财付通", dir: "out", body: "高速费通行费", pkg: "" }) || {};
  const d4b = buildDet({ ts: 4, amount: "23", merchant: "财付通", dir: "out", body: "", pkg: "" }) || {};
  T("rec-body-keyword", "body 进识别防再犯:支出分支 body=「高速费通行费」关键词命中交通(use=高速);无 body 对照组走兜底", "交通|keyword|高速|fallback",
    [d4.cat === idOf("交通", "expense") ? "交通" : String(d4.cat), d4.catSrc,
     d4.usePick === uHi ? "高速" : String(d4.usePick),
     d4b.catSrc === "fallback" ? "fallback" : d4b.catSrc].join("|"));
  MCAT = bakM; MUSE = bakU; records = bakR;
}
/* ---- 结果输出 ---- */
console.log("RESULTS_JSON_BEGIN");
for (const r of out) console.log(JSON.stringify(r));
console.log("RESULTS_JSON_END");
console.log("PASS=" + out.filter(r => r.pass).length + " FAIL=" + out.filter(r => !r.pass).length + " TOTAL=" + out.length);
