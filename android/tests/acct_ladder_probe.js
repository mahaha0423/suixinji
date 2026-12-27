/* 3b-1 双端对值探针:acct_ladder_cases.tsv 同表过 web resolveAcctLadder,
   stdout 逐行 name=result 与 AcctLadderTest diff 必须为空(ACC-14)。跑法:
   cat tests/harness_stub.js tests/web_extracted.js tests/acct_ladder_probe.js > /tmp/acct_probe.js && node /tmp/acct_probe.js */
const fs = require("fs");
const lines = fs.readFileSync(process.argv[2] || "tests/acct_ladder_cases.tsv", "utf8").split("\n");
let fail = 0;
for (const raw of lines){
  const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
  if (!line || line.startsWith("#")) continue;
  const f = line.split("\t");
  const list = (f[6] || "") ? f[6].split(",").map(a => { const p = a.split("~"); return { id: p[0], name: p[1], dexp: p[2] === "1", dinc: p[3] === "1" }; }) : [];
  const habits = {};
  if (f[7]) for (const h of f[7].split(",")){ const p = h.split("~"); habits[p[0]] = { a: p[1], t: 1 }; }
  const got = resolveAcctLadder(f[1] || "", f[2] || "", f[3] || "", f[4] === "in", list, habits) || "";
  process.stdout.write(f[0] + "=" + (got || "null") + "\n");
  const exp = f[5] || "";
  if (got !== exp){ fail++; console.error("FAIL " + f[0] + " expect=[" + exp + "] got=[" + got + "]"); }
}
console.error(fail ? "== probe " + fail + " fail ==" : "== probe all match ==");
if (fail) process.exit(1);
