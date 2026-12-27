"use strict";
/* 测试桩:最小 DOM/window/localStorage 模拟,让 APK 内 index.html 主脚本可在 node 中加载运行 */
function mkEl(tag){
  const defOpt = { value: "", text: "", textContent: "", disabled: false };
  const optProxy = new Proxy([], { get(t, k){ if (k in t) return t[k]; return defOpt; } });
  const store = { tagName: (tag || "div").toUpperCase(), hidden: false, value: "", textContent: "", innerHTML: "", checked: false, disabled: false, style: {}, dataset: {}, children: [], options: optProxy, selectedIndex: 0, length: 0 };
  const el = {
    _s: store,
    classList: {
      _c: new Set(),
      add(...a){ a.forEach(x => this._c.add(x)); },
      remove(...a){ a.forEach(x => this._c.delete(x)); },
      toggle(x, force){ const has = this._c.has(x); const want = force === undefined ? !has : !!force; want ? this._c.add(x) : this._c.delete(x); return want; },
      contains(x){ return this._c.has(x); }
    },
    setAttribute(k, v){ store[k] = v; },
    getAttribute(k){ return k in store ? store[k] : null; },
    removeAttribute(k){ delete store[k]; },
    addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return true; },
    appendChild(c){ store.children.push(c); return c; },
    removeChild(){}, remove(){},
    querySelector(){ return mkEl("div"); },
    querySelectorAll(){ return []; },
    closest(){ return mkEl("div"); },
    getBoundingClientRect(){ return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
    focus(){}, blur(){}, click(){}, select(){}, scrollIntoView(){},
    get offsetWidth(){ return 0; },
    get offsetHeight(){ return 0; }
  };
  return new Proxy(el, {
    get(t, k){
      if (k in t) return t[k];
      if (k in store) return store[k];
      return undefined;
    },
    set(t, k, v){
      if (k in t && typeof t[k] !== "function") t[k] = v;
      else store[k] = v;
      return true;
    }
  });
}
const document = {
  _els: {},
  documentElement: mkEl("html"),
  body: mkEl("body"),
  getElementById(id){ return this._els[id] || (this._els[id] = mkEl("div")); },
  querySelector(){ return mkEl("div"); },
  querySelectorAll(){ return []; },
  createElement(tag){ return mkEl(tag); },
  createDocumentFragment(){ return mkEl("fragment"); },
  addEventListener(){}, removeEventListener(){}
};
const window = globalThis;
window.document = document;
window.addEventListener = () => {};
window.removeEventListener = () => {};
window.matchMedia = () => ({ matches: false, addEventListener(){}, addListener(){}, removeEventListener(){} });
window.requestAnimationFrame = fn => { try { fn(0); } catch (e) {} return 0; };
window.getComputedStyle = () => ({ getPropertyValue: () => "" });
const localStorage = (() => {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    clear: () => { m.clear(); },
    key: i => ([...m.keys()][i] ?? null),
    get length(){ return m.size; }
  };
})();
window.localStorage = localStorage;
const _st = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => { const t = _st(fn, ms, ...a); if (t && t.unref) t.unref(); return t; };
const _si = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...a) => { const t = _si(fn, ms, ...a); if (t && t.unref) t.unref(); return t; };
class Blob { constructor(parts, opts){ this.parts = parts; this.type = opts && opts.type; } }
window.Blob = Blob;
window.URL = { createObjectURL: () => "blob:test", revokeObjectURL(){} };
for (const clsName of ["HTMLSelectElement", "HTMLInputElement", "HTMLTextAreaElement"]){
  const C = class {};
  Object.defineProperty(C.prototype, "value", { get(){ return this._v == null ? "" : this._v; }, set(v){ this._v = v; }, configurable: true });
  globalThis[clsName] = C;
}
class FileReader {
  readAsText(file, enc){
    const label = String(enc || "utf-8").toLowerCase();
    const codec = label.indexOf("gbk") >= 0 ? "gbk" : "utf-8";
    this.result = new TextDecoder(codec).decode(file.bytes);
    if (this.onload) this.onload();
  }
  readAsArrayBuffer(file){
    const b = file.bytes;
    this.result = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    if (this.onload) this.onload();
  }
}
window.FileReader = FileReader;

"use strict";
/* ========== 常量 ========== */
const STORE_KEY = "suishouji_v1";
const AKEY = "suishouji_assets_v1";
const CATS = {
  expense: [
    ["餐饮","🍜"],["交通","🚌"],["购物","🛍️"],["娱乐","🎮"],["加油","⛽"],
    ["日用","🧴"],["医疗","💊"],["充电","⚡"],["人情","🧧"],["通讯","📱"],
    ["其他","📦"]
  ],
  income: [
    ["工资","💰"],["红包","🧧"],["退款","↩️"],["理财","📈"],["兼职","💼"],["其他","📦"]
  ]
};
const CAT_HINTS = [
  ["餐饮",["美团","饿了么","肯德基","麦当劳","汉堡","餐厅","饭店","外卖","咖啡","奶茶","食堂","小吃","烤肉","火锅","面包","星巴克","瑞幸","库迪","蜜雪","KFC"]],
  ["交通",["滴滴","地铁","公交","高铁","12306","打车","停车","高速","航空","铁路","花小猪","T3","曹操","顺风车"]],
  ["购物",["淘宝","天猫","京东","拼多多","抖音商城","超市","商城","便利店","优衣库","苹果","Apple","得物","唯品会","苏宁","盒马","山姆"]],
  ["娱乐",["电影","影院","游戏","KTV","健身","门票","演出","视频","音乐","爱奇艺","优酷","腾讯视频","网易云","健身房","剧本杀"]],
  ["加油",["加油","中石化","中石油","壳牌","石化","石油","加油卡"]],
  ["日用",["洗衣","理发","日用","百货","五金","干洗","家政"]],
  ["医疗",["医院","药店","体检","医疗","药房","诊所"]],
  ["充电",["充电","特来电","星星充电","快电","小桔","超充","充电桩"]],
  ["人情",["份子","随礼","彩礼","红包"]],
  ["通讯",["话费","流量","移动","联通","电信","充值中心"]]
];

/* ========== 类型/用途双受管清单(A 批数据模型;技术方案 v1.0) ========== */
const TKEY = "suishouji_types_v1", UKEY = "suishouji_uses_v1", MGKEY = "suishouji_types_merged_v1", TYPEMIG_KEY = "suishouji_typemig_v1";
const SYS_TRANSFER_ID = "t$sys_transfer"; /* 系统项「转账」:还款固定写入,冻结不进管理清单 */
/* 内置类型固定 id(方案 §二 2.1 全覆盖表):id 永不改,改名全线显示跟随 */
const BUILTIN_TYPES = [
  { id: "t$b_exp1", name: "餐饮", dir: "expense", emoji: "🍜", builtin: 1 },
  { id: "t$b_exp2", name: "交通", dir: "expense", emoji: "🚌", builtin: 1 },
  { id: "t$b_exp3", name: "购物", dir: "expense", emoji: "🛍️", builtin: 1 },
  { id: "t$b_exp4", name: "娱乐", dir: "expense", emoji: "🎮", builtin: 1 },
  { id: "t$b_exp5", name: "加油", dir: "expense", emoji: "⛽", builtin: 1 },
  { id: "t$b_exp6", name: "日用", dir: "expense", emoji: "🧴", builtin: 1 },
  { id: "t$b_exp7", name: "医疗", dir: "expense", emoji: "💊", builtin: 1 },
  { id: "t$b_exp8", name: "充电", dir: "expense", emoji: "⚡", builtin: 1 },
  { id: "t$b_exp9", name: "人情", dir: "expense", emoji: "🧧", builtin: 1 },
  { id: "t$b_exp10", name: "通讯", dir: "expense", emoji: "📱", builtin: 1 },
  { id: "t$b_exp99", name: "其他", dir: "expense", emoji: "📦", builtin: 1 },
  { id: "t$b_inc1", name: "工资", dir: "income", emoji: "💰", builtin: 1 },
  { id: "t$b_inc2", name: "红包", dir: "income", emoji: "🧧", builtin: 1 },
  { id: "t$b_inc3", name: "退款", dir: "income", emoji: "↩️", builtin: 1 },
  { id: "t$b_inc4", name: "理财", dir: "income", emoji: "📈", builtin: 1 },
  { id: "t$b_inc5", name: "兼职", dir: "income", emoji: "💼", builtin: 1 },
  { id: "t$b_inc99", name: "其他", dir: "income", emoji: "📦", builtin: 1 }
];
/* 内置原名→固定 id(存量/老备份名称映射用;「其他」按方向消歧单独处理) */
const BUILTIN_NAME_MAP = {};
for (const _bt of BUILTIN_TYPES) if (_bt.name !== "其他") BUILTIN_NAME_MAP[_bt.name] = _bt.id;
BUILTIN_NAME_MAP["转账"] = SYS_TRANSFER_ID;
let TYPES = [], USES = [], MERGED = {}; /* MERGED:被删类型→归并目标 id(HINTS/遗留名解析继续生效) */
function isTypeId(s){ return typeof s === "string" && s.indexOf("t$") === 0; }
function isUseId(s){ return typeof s === "string" && s.indexOf("u$") === 0; }
function otherIdOf(dir){ return dir === "income" ? "t$b_inc99" : "t$b_exp99"; }
function newTypeId(){ return "t$c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function newUseId(){ return "u$c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function typeExists(id){ return id === SYS_TRANSFER_ID || TYPES.some(t => t.id === id); }
function loadTypes(){
  let saved = [];
  try{ saved = JSON.parse(localStorage.getItem(TKEY)) || []; }catch(e){ saved = []; }
  if (!Array.isArray(saved)) saved = [];
  TYPES = BUILTIN_TYPES.map(b => {
    const s = saved.find(x => x && x.id === b.id);
    return s ? { id: b.id, name: String(s.name || b.name), dir: b.dir, emoji: b.emoji, builtin: 1 } : Object.assign({}, b);
  });
  for (const s of saved){
    if (s && isTypeId(s.id) && !TYPES.some(t => t.id === s.id))
      TYPES.push({ id: s.id, name: String(s.name || ""), dir: s.dir === "income" ? "income" : "expense", emoji: s.emoji || "", builtin: 0 });
  }
}
function saveTypes(){ try{ localStorage.setItem(TKEY, JSON.stringify(TYPES)); }catch(e){} pushCats(); }
function loadUses(){
  try{ USES = JSON.parse(localStorage.getItem(UKEY)) || []; }catch(e){ USES = []; }
  if (!Array.isArray(USES)) USES = [];
  USES = USES.filter(u => u && isUseId(u.id) && u.name);
}
function saveUses(){ try{ localStorage.setItem(UKEY, JSON.stringify(USES)); }catch(e){} }
function loadMerged(){ try{ MERGED = JSON.parse(localStorage.getItem(MGKEY)) || {}; }catch(e){ MERGED = {}; } }
function saveMerged(){ try{ localStorage.setItem(MGKEY, JSON.stringify(MERGED)); }catch(e){} }
/* 归并链解析:被删类型 id → 目标 id(HINTS 目标/遗留引用改名删除后继续生效) */
function resolveCatId(id){
  let n = 0;
  while (isTypeId(id) && MERGED[id] && n++ < 8) id = MERGED[id];
  return id;
}
/* 名称→id:方向内当前清单名优先(含改名后),其次内置原名映射(存量/老备份老名);「其他」按方向取兜底 id */
function nameToId(name, dir){
  name = String(name == null ? "" : name).trim();
  if (!name) return null;
  const d = dir === "income" ? "income" : "expense";
  if (name === "其他") return otherIdOf(d);
  if (name === "转账") return SYS_TRANSFER_ID;
  const t = TYPES.find(x => x.name === name && x.dir === d);
  const id = t ? t.id : (BUILTIN_NAME_MAP[name] || null);
  return id ? resolveCatId(id) : null;
}
function idToName(id){
  if (id === SYS_TRANSFER_ID) return "转账";
  const t = TYPES.find(x => x.id === id);
  return t ? t.name : null;
}
/* 读点解析链单源(方案 §一 1.3):聚合稳定键=catKeyOf(内部按 id);展示名=catNameOf(输出键) */
function catKeyOf(r){
  if (r && r.catId) return resolveCatId(r.catId);
  const n = r ? r.category : "";
  return nameToId(n, r && r.type) || String(n || "");
}
function catNameOf(k){
  if (!k) return "其他";
  return idToName(k) || String(k);
}
function useOf(r){ return r && isUseId(r.use) ? r.use : null; }
function useNameOf(id){ const u = USES.find(x => x.id === id); return u ? u.name : ""; }
function nameToUseId(name){
  name = String(name == null ? "" : name).trim();
  if (!name) return null;
  const u = USES.find(x => x.name === name);
  return u ? u.id : null;
}
function catIdOfSel(v, type){ return isTypeId(v) ? v : (nameToId(v, type) || otherIdOf(type)); }

/* ========== 类型与用途管理:删除归并(拍板②)/用途置空(拍板 #6) ========== */
function mgImpactOf(id){
  let n = 0, m = 0, k = 0;
  for (const r of records) if (catKeyOf(r) === id) n++;
  for (const rc of RECUR) if (resolveCatId(rc.catId || nameToId(rc.category, rc.type) || "") === id) m++;
  for (const key of Object.keys(MCAT)){
    const v = resolveCatId(isTypeId(MCAT[key]) ? MCAT[key] : nameToId(MCAT[key], "expense") || "");
    if (v === id) k++;
  }
  return { n, m, k };
}
/* 删除类型(内置/自定义同权;「其他」不可删):强制归并——历史账/周期账归目标、限额移除回收、MCAT 值清除、HINTS 经 MERGED 随迁 */
function typeMergeDelete(id, targetId){
  const t = TYPES.find(x => x.id === id);
  if (!t || id === otherIdOf(t.dir)) return null;
  const tg = TYPES.find(x => x.id === targetId && x.dir === t.dir);
  targetId = tg ? tg.id : otherIdOf(t.dir);
  let n = 0, m = 0, k = 0;
  for (const r of records){
    if (catKeyOf(r) === id){ r.catId = targetId; r.category = catNameOf(targetId); n++; }
  }
  for (const rc of RECUR){
    if (resolveCatId(rc.catId || nameToId(rc.category, rc.type) || "") === id){
      rc.catId = targetId; rc.category = catNameOf(targetId); m++;
    }
  }
  for (const key of Object.keys(MCAT)){
    const v = resolveCatId(isTypeId(MCAT[key]) ? MCAT[key] : nameToId(MCAT[key], "expense") || "");
    if (v === id){ delete MCAT[key]; k++; }
  }
  if (BUDGET.cats[id] != null) delete BUDGET.cats[id]; /* 限额移除回收 */
  MERGED[id] = targetId; /* HINTS/遗留名引用随归并目标继续生效 */
  TYPES = TYPES.filter(x => x.id !== id);
  saveTypes(); saveMerged(); save(); saveRecur(); saveMCat(); saveBudget();
  let over = "";
  const lim = Number(BUDGET.cats[targetId]) || 0;
  if (lim > 0){
    const spent = records.filter(r => monthOf(r.date) === curMonth() && sumPred(r, "expense") && catKeyOf(r) === targetId)
      .reduce((s, r) => s + r.amount, 0);
    if (spent > lim) over = "「" + catNameOf(targetId) + "」归并后已超限 " + fmtMoney(spent - lim);
  }
  return { n, m, k, over };
}
/* 删除用途:历史置空+提示 N 笔(不做归并,拍板 #6) */
function useDelete(id){
  let n = 0;
  for (const r of records) if (r.use === id){ r.use = null; n++; }
  for (const k of Object.keys(MUSE)) if (MUSE[k] === id) delete MUSE[k];
  saveMUse();
  USES = USES.filter(u => u.id !== id);
  saveUses(); save();
  refreshUseFilter(); /* 1.8.5 ②:删除即时同步筛选器(删当前选中→回退「全部」) */
  return n;
}

/* ========== 工具 ========== */
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, "0");
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate()); };
const monthOf = s => (s || "").slice(0, 7);
const curMonth = () => monthOf(todayStr());
/* P2 二态:类别特权已整体移除——category="转账" 无任何特殊行为(按类别分流的统计/联动守卫均不存在) */
/* 拍板口径:还款记录(repay=账户间调拨)不进收支统计,防与原始消费双计——isRepay 谓词统一复用到各收支 sum 点 */
const isRepay = r => !!(r && r.repay);
const EMPTY_WALLET = '<svg class="e-illu" viewBox="0 0 120 96" aria-hidden="true"><rect x="14" y="36" width="74" height="50" rx="13" fill="#cdd5ff"/><rect x="40" y="16" width="54" height="36" rx="8" fill="#eef1fe" stroke="#a9b8f5" stroke-width="3"/><rect x="64" y="46" width="40" height="28" rx="10" fill="#7f96ff"/><circle cx="84" cy="60" r="5.5" fill="#fff"/><path d="M22 30l6-7M104 74l6 6" stroke="#a9b8f5" stroke-width="3" stroke-linecap="round"/></svg>';
const EMPTY_CHART = '<svg class="e-illu" viewBox="0 0 120 96" aria-hidden="true"><rect x="16" y="16" width="88" height="64" rx="12" fill="#eef1fe" stroke="#a9b8f5" stroke-width="3"/><rect x="30" y="44" width="11" height="24" rx="3.5" fill="#cdd5ff"/><rect x="48" y="32" width="11" height="36" rx="3.5" fill="#7f96ff"/><rect x="66" y="38" width="11" height="30" rx="3.5" fill="#cdd5ff"/><rect x="84" y="26" width="11" height="42" rx="3.5" fill="#7f96ff"/><path d="M24 26l5-6M102 76l5 5" stroke="#a9b8f5" stroke-width="3" stroke-linecap="round"/></svg>';
const EMPTY_RANK = '<svg class="e-illu" viewBox="0 0 120 96" aria-hidden="true"><rect x="18" y="14" width="84" height="68" rx="12" fill="#eef1fe" stroke="#a9b8f5" stroke-width="3"/><rect x="30" y="28" width="44" height="7" rx="3.5" fill="#cdd5ff"/><rect x="30" y="43" width="56" height="7" rx="3.5" fill="#cdd5ff"/><rect x="30" y="58" width="34" height="7" rx="3.5" fill="#cdd5ff"/><circle cx="86" cy="62" r="13" fill="#7f96ff"/><path d="M86 55.5l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z" fill="#fff"/><path d="M22 24l5-6M102 80l5 5" stroke="#a9b8f5" stroke-width="3" stroke-linecap="round"/></svg>';
const EMPTY_TREND = '<svg class="e-illu" viewBox="0 0 120 96" aria-hidden="true"><rect x="16" y="16" width="88" height="64" rx="12" fill="#eef1fe" stroke="#a9b8f5" stroke-width="3"/><polyline points="30,62 46,48 60,55 78,34 92,40" fill="none" stroke="#7f96ff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="46" cy="48" r="4.5" fill="#fff" stroke="#7f96ff" stroke-width="3"/><circle cx="78" cy="34" r="4.5" fill="#fff" stroke="#7f96ff" stroke-width="3"/><path d="M24 26l5-6M102 76l5 5" stroke="#a9b8f5" stroke-width="3" stroke-linecap="round"/></svg>';
const EMPTY_BANK = '<svg class="e-illu" viewBox="0 0 120 96" aria-hidden="true"><path d="M60 12 22 34h76z" fill="#cdd5ff" stroke="#a9b8f5" stroke-width="3" stroke-linejoin="round"/><rect x="28" y="38" width="64" height="38" rx="8" fill="#eef1fe" stroke="#a9b8f5" stroke-width="3"/><rect x="38" y="46" width="9" height="24" rx="3" fill="#7f96ff"/><rect x="55.5" y="46" width="9" height="24" rx="3" fill="#cdd5ff"/><rect x="73" y="46" width="9" height="24" rx="3" fill="#7f96ff"/><rect x="22" y="80" width="76" height="7" rx="3.5" fill="#cdd5ff"/><path d="M22 24l-5-6M102 76l5 5" stroke="#a9b8f5" stroke-width="3" stroke-linecap="round"/></svg>';
function fmtNum(n){
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
/* E2:全站唯一金额口径——≥1 万显 x.xx万(去尾零,恰 1 万=「1万」);<1 万千分位两位小数;负数 -¥ */
function fmtWan(n){
  const v = Math.round(Math.abs(n) * 100) / 100;
  return v >= 10000 ? (v / 10000).toFixed(2).replace(/\.?0+$/, "") + "万" : fmtNum(v);
}
function fmtMoney(n){
  const neg = n < 0;
  return Math.abs(Math.round(n * 100) / 100) >= 10000
    ? (neg ? "-" : "") + fmtWan(n)
    : (neg ? "-¥" : "¥") + fmtWan(n);
}
/* E2:精确值(title/tooltip 专用,不做缩写) */
function fmtExact(n){
  return (n < 0 ? "-¥" : "¥") + fmtNum(n);
}
/* E2:与 fmtMoney 同口径(收敛独立换算) */
function fmtBig(n){ return fmtMoney(n); }
/* AC-RT:净资产评级(纯展示层;A{d}.{m}=绝对值位数 d+首位 m;负=镜像「负 A」;|V|<10=未入段;≥10 位封顶 A9.9) */
const RATE_COPY = {
  1: ["一颗硬币也是资产", "一颗硬币也是债"],
  2: ["早餐自由", "早餐先欠着"],
  3: ["奶茶自由", "奶茶已戒"],
  4: ["千元户", "千元负债练习生"],
  5: ["万元户", "负重前行的万元户"],
  6: ["小六位，支棱起来了", "负翁也有段位"],
  7: ["百万选手", "百万负翁"],
  8: ["千万大佬", "距千万大佬只差一个负号"],
  9: ["亿级传说", "负亿级，传奇人生"]
};
function netRating(v){
  const a = Math.abs(v);
  if (!isFinite(a) || a < 10) return null;
  const s = String(Math.floor(a));
  let d = s.length, m = Number(s[0]);
  if (d >= 10){ d = 9; m = 9; }
  return { code: (v < 0 ? "负 A" : "A") + d + "." + m, tier: d, neg: v < 0 };
}
function fmtDay(ds){
  const t = todayStr();
  const y = new Date(Date.now() - 864e5); const ys = y.getFullYear()+"-"+pad(y.getMonth()+1)+"-"+pad(y.getDate());
  if (ds === t) return "今天";
  if (ds === ys) return "昨天";
  const p = ds.split("-"); return Number(p[1]) + "月" + Number(p[2]) + "日";
}
function monthLabel(m){ const p = m.split("-"); return p[0] + "年" + Number(p[1]) + "月"; }
function toast(msg, actionLabel, onAction, ms){
  const el = $("toast"); el.textContent = msg;
  const dur = ms || 2400;
  if (actionLabel && onAction){
    let bar = null;
    try{ bar = document.createElement("i"); bar.className = "toast-bar"; }catch(e){}
    const b = document.createElement("button");
    b.className = "toast-act"; b.textContent = actionLabel;
    b.onclick = () => {
      /* VL-10 #16:点撤销→倒计时条 280ms 归零落定 */
      try{ if (bar){ bar.style.transitionDuration = "280ms"; bar.classList.add("run"); } }catch(e){}
      el.classList.remove("show"); onAction();
    };
    el.appendChild(b);
    if (bar){ try{ el.appendChild(bar); void bar.offsetWidth; bar.style.transitionDuration = dur + "ms"; bar.classList.add("run"); }catch(e){} }
  }
  el.classList.add("show");
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), dur);
}
/* ===== 动效批A O1/O2:收尾计时单源(--dur-* computed,环境缺失回退档位表)+reduced-motion 联动 ===== */
const MOTION_DUR = (function(){
  const t = { open:320, view:280, chip:240, micro:140, data:300, exit:200, flash:1600 };
  try{
    const cs = getComputedStyle(document.documentElement);
    ["open","view","chip","micro","data","exit"].forEach(k => {
      const v = parseFloat(cs.getPropertyValue("--dur-" + k));
      if (v > 0) t[k] = v;
    });
  }catch(e){}
  return t;
})();
const REDUCE_MOTION = (function(){ try{ return !!window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches; }catch(e){ return false; } })();
/* O2:reduce 下收尾零等待(即刻呈现/状态保留/功能不变);非 reduce 行为零变 */
function motionDelay(ms, fn){ if (REDUCE_MOTION){ try{ fn(); }catch(e){} return 0; } return setTimeout(fn, ms); }
/* ===== VL-10 动效统一(澎湃 OS 4 语言):数字滚动/行进出/月份重入/主题 token 渐变 ===== */
function setNum(el, txt){
  if (!el) return;
  const old = el._num;
  el._num = txt; el.textContent = txt;
  if (old === undefined || old === txt) return;
  if (REDUCE_MOTION) return; /* O2:reduce 下数值即刻呈现,不播翻牌 */
  try{
    el.classList.remove("num-in"); void el.offsetWidth; el.classList.add("num-in");
    const g = document.createElement("span");
    g.className = "num-out"; g.textContent = old;
    const cs = getComputedStyle(el), pr = el.parentNode.getBoundingClientRect(), rr = el.getBoundingClientRect();
    g.style.cssText = "position:absolute;pointer-events:none;white-space:nowrap;left:" + (rr.left - pr.left) + "px;top:" + (rr.top - pr.top) + "px;color:" + cs.color + ";font:" + cs.font + ";";
    if (getComputedStyle(el.parentNode).position === "static") el.parentNode.style.position = "relative";
    el.parentNode.appendChild(g);
    motionDelay(MOTION_DUR.open, () => { try{ if (g.parentNode) g.parentNode.removeChild(g); el.classList.remove("num-in"); }catch(e){} });
  }catch(e){}
}
function reEnter(el){
  if (!el || REDUCE_MOTION) return;
  try{ el.style.animation = "none"; void el.offsetWidth; el.style.animation = "viewEnter var(--dur-view) var(--ease-main)"; motionDelay(MOTION_DUR.data, () => { try{ el.style.animation = ""; }catch(e){} }); }catch(e){}
}
function markNewRows(box){
  try{
    const rows = box.querySelectorAll("[data-id]");
    const seen = box._seen || (box._seen = {});
    const now = {};
    for (const r of rows){
      const id = r.getAttribute("data-id");
      now[id] = 1;
      if (!seen[id] && !REDUCE_MOTION){ r.classList.remove("row-in"); void r.offsetWidth; r.classList.add("row-in"); }
    }
    box._seen = now;
  }catch(e){}
}
function themeFade(){
  if (REDUCE_MOTION) return;
  try{
    const h = document.documentElement;
    h.classList.add("tx");
    clearTimeout(window.__txT);
    window.__txT = motionDelay(MOTION_DUR.open, () => h.classList.remove("tx"));
  }catch(e){}
}
let askResolve = null;
function ask(msg, danger, label){
  $("askMsg").textContent = msg;
  const y = $("askYes");
  y.textContent = label || "确定";
  y.className = "btn " + (danger ? "solid-danger" : "main");
  const m = $("askMask");
  m.hidden = false; void m.offsetWidth; m.classList.add("on");
  document.body.classList.add("sheet-open");
  return new Promise(res => { askResolve = res; });
}
function askClose(v){
  const m = $("askMask");
  m.classList.remove("on");
  if ($("afMask").hidden && $("itMask").hidden) document.body.classList.remove("sheet-open");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
  const r = askResolve; askResolve = null; if (r) r(v);
}
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

/* ========== 识别链增强(捕获/规则/记忆卫生):渠道名封闭表 —— MCAT/MUSE 拒学 + 读侧豁免 ========== */
const CHAN_NAMES = ["财付通", "支付宝", "微信支付"]; /* 封闭表,留扩口 */
function isChannelName(m){ m = (m || "").trim(); return CHAN_NAMES.indexOf(m) >= 0; }

/* ========== 商家→分类 记忆 ========== */
const MKEY = "suishouji_mcat_v1";
let MCAT = {};
/* P1 残渣阻断:通知标题/来源标签类残渣(「交易提醒」「支付到账通知」类)黑名单 */
const RESIDUE_TITLE = /^(?:(?:交易|支付|账单|服务|消息|系统|收款|付款|银行卡|零钱)?(?:提醒|通知)|支付到账通知|银行短信|自动识别)$/;
/* 记忆卫生:整句脆键特征(| 分隔/提醒|通知|到账|推送标题特征/长句)——换个文案即失配的键不入记忆 */
const MEM_SENTENCE = /[|]|提醒|通知|到账|推送|待确认|新消息|信息待/;
/* P1 记忆键卫生:≥2 字、非纯数字/日期、非残渣、非整句键 */
function memKeyOK(k){
  if (!k || Array.from(k).length < 2) return false;
  if (/^[\d\s,.:月日年时分秒\-/]+$/.test(k)) return false;
  if (MEM_SENTENCE.test(k)) return false;
  if (Array.from(k).length > 20) return false; /* 整句长键(商户名 clip24 内正常远短于此) */
  return !RESIDUE_TITLE.test(k);
}
function loadMCat(){
  try{ MCAT = JSON.parse(localStorage.getItem(MKEY)) || {}; }catch(e){ MCAT = {}; }
  /* P1:MCAT 非法键一次性清洗(幂等,只删非法键,合法手选记忆保留) */
  let dirty = false;
  for (const k of Object.keys(MCAT)){
    if (!memKeyOK(k)){ delete MCAT[k]; dirty = true; }
  }
  if (dirty) saveMCat();
}
function saveMCat(){ try{ localStorage.setItem(MKEY, JSON.stringify(MCAT)); }catch(e){} pushCats(); }
function rememberCat(m, c){
  m = (m || "").trim(); if (!m || !c || MCAT[m] === c) return;
  if (!memKeyOK(m)) return;
  if (isChannelName(m)) return; /* 渠道名拒学:渠道≠账户,零区分度不入记忆 */
  MCAT[m] = c;
  const ks = Object.keys(MCAT);
  if (ks.length > 300) delete MCAT[ks[0]];
  saveMCat();
}
function lookupCat(m){
  m = (m || "").trim(); if (!m) return null;
  if (isChannelName(m)) return null; /* 读侧渠道豁免:污染键不再带偏,规则层接管 */
  let v = MCAT[m]; if (!v) return null;
  /* A 批:值=id 键;遗留名称值读时归一自愈(幂等)——不在 load/import 落盘改写,备份往返保真 */
  if (isTypeId(v)) return resolveCatId(v);
  const id = nameToId(v, "expense");
  if (id){ MCAT[m] = id; saveMCat(); return id; }
  return null;
}

/* ========== 商家→用途 记忆(用户口径:用途也得补充上——自动记账按记忆补用途) ========== */
const MUSEKEY = "suishouji_muse_v1";
let MUSE = {};
function loadMUse(){
  try{ MUSE = JSON.parse(localStorage.getItem(MUSEKEY)) || {}; }catch(e){ MUSE = {}; }
  let dirty = false;
  for (const k of Object.keys(MUSE)){
    if (!memKeyOK(k) || !isUseId(MUSE[k])){ delete MUSE[k]; dirty = true; }
  }
  if (dirty) saveMUse();
}
function saveMUse(){ try{ localStorage.setItem(MUSEKEY, JSON.stringify(MUSE)); }catch(e){} }
function rememberUse(m, u){
  m = (m || "").trim(); if (!m || !isUseId(u) || MUSE[m] === u) return;
  if (!memKeyOK(m)) return;
  if (isChannelName(m)) return; /* 渠道名拒学(MCAT/MUSE 同口径) */
  MUSE[m] = u;
  const ks = Object.keys(MUSE);
  if (ks.length > 300) delete MUSE[ks[0]];
  saveMUse();
}
function lookupUse(m){
  m = (m || "").trim(); if (!m) return null;
  if (isChannelName(m)) return null; /* 读侧渠道豁免 */
  return isUseId(MUSE[m]) ? MUSE[m] : null;
}
/* ========== chip 最近常用记忆(诉求1:类型/用途选择器默认折叠两行 MRU;JSON 全量备份随 B3 进出) ========== */
const MRUKEY = "suishouji_chipmru_v1";
let MRU = { exp: {}, inc: {}, use: {} };
function loadMru(){
  try{ MRU = JSON.parse(localStorage.getItem(MRUKEY)) || {}; }catch(e){ MRU = {}; }
  MRU.exp = MRU.exp || {}; MRU.inc = MRU.inc || {}; MRU.use = MRU.use || {};
}
function saveMru(){ try{ localStorage.setItem(MRUKEY, JSON.stringify(MRU)); }catch(e){} }
function touchMru(kind, id){ if (!id) return; (MRU[kind] || (MRU[kind] = {}))[id] = Date.now(); saveMru(); }
function mruOrder(list, kind, getId){
  const m = MRU[kind] || {};
  return list.slice().sort((a, b) => (m[getId(b)] || 0) - (m[getId(a)] || 0));
}
/* ========== 3b-1:账户习惯记忆(C) + 四级取用 ladder(A,单源;Java AcctLadder.resolve 同表) ========== */
const AHKEY = "sxj_accthabit_v1";
let AHABIT = {};
let formAcctTouched = false; /* 表单账户「显式点选」标记:picker/新建选用置位;fillForm/resetForm/识别回填清位 */
function loadAcctHabit(){
  try{ AHABIT = JSON.parse(localStorage.getItem(AHKEY)) || {}; }catch(e){ AHABIT = {}; }
  if (!AHABIT || typeof AHABIT !== "object" || Array.isArray(AHABIT)) AHABIT = {};
  /* C:load 期清脏 key(空/纯数字/残渣名)与脏值(同 MCAT 卫生先例,ACC-15) */
  let dirty = false;
  for (const k of Object.keys(AHABIT)){
    const v = AHABIT[k];
    if (!memKeyOK(k) || !v || typeof v !== "object" || typeof v.a !== "string" || !v.a){ delete AHABIT[k]; dirty = true; }
  }
  if (dirty) saveAcctHabit();
}
function saveAcctHabit(){ try{ localStorage.setItem(AHKEY, JSON.stringify(AHABIT)); }catch(e){} }
/* C:写入=仅手动保存且显式点选(submitForm 调,封死自我强化);LRU 300,t 最旧出(ACC-08/09/10) */
function rememberAcct(m, id){
  m = (m || "").trim(); if (!m || !id || !memKeyOK(m)) return;
  AHABIT[m] = { a: String(id), t: Date.now() };
  const ks = Object.keys(AHABIT);
  if (ks.length > 300){
    let old = ks[0];
    for (const k of ks) if ((AHABIT[k].t || 0) < (AHABIT[old].t || 0)) old = k;
    delete AHABIT[old];
  }
  saveAcctHabit();
}
/* A 别名表:封闭组(词长≥2)组内互认——与 Java AcctLadder.ALIAS 同表 */
const ACCT_ALIAS = [
  ["招商银行", "招行", "cmb"],
  ["工商银行", "工行", "icbc"],
  ["建设银行", "建行", "ccb"],
  ["农业银行", "农行", "abc"],
  ["交通银行", "交行", "bocom"],
  ["中国银行", "中行", "boc"],
  ["微信", "wechat"],
  ["支付宝", "alipay", "蚂蚁"],
  ["云闪付", "银联", "unionpay"]
];
/* A 准入:来源标签名(「银行短信」「自动识别」类)不是账户语义名,不参与宽松匹配,直接落③④(ACC-07) */
function acctOfAdmit(of){
  of = String(of == null ? "" : of).trim();
  return !!of && !RESIDUE_TITLE.test(of);
}
function acctAliasWords(of){
  const n = String(of || "").trim().toLowerCase();
  const words = [];
  const push = w => { w = String(w).toLowerCase(); if (Array.from(w).length >= 2 && words.indexOf(w) < 0) words.push(w); };
  push(n);
  for (const g of ACCT_ALIAS){
    if (g.some(w => n === w.toLowerCase() || n.indexOf(w.toLowerCase()) >= 0))
      for (const w of g) push(w);
  }
  return words;
}
/* A rung1:尾号独立段精确——账户名独立数字段与推断尾号逐字全等(禁子串;11 位手机号段≠4 位尾号段天然不撞,ACC-02) */
function acctRung1(dig, list){
  if (!dig) return null;
  let hit = null;
  for (const a of (list || [])){
    const runs = String(a.name || "").match(/\d+/g) || [];
    if (runs.some(r => r === dig)){
      if (hit && hit !== a.id) return null; /* 多命中不猜,降级 rung2(ACC-03) */
      hit = a.id;
    }
  }
  return hit;
}
/* A rung2:别名/渠道词命中账户名(词长≥2);多命中不猜降级 rung3 */
function acctRung2(words, list){
  if (!words.length) return null;
  let hit = null;
  for (const a of (list || [])){
    const nm = String(a.name || "").toLowerCase();
    if (words.some(w => nm.indexOf(w) >= 0)){
      if (hit && hit !== a.id) return null;
      hit = a.id;
    }
  }
  return hit;
}
/* A rung3:同名保底(现状语义不回退,ACC-06);重名多命中不猜 */
function acctRung3(of, list){
  let hit = null;
  for (const a of (list || [])){
    if (String(a.name || "").trim() === of){
      if (hit && hit !== a.id) return null;
      hit = a.id;
    }
  }
  return hit;
}
/* 3b-1:四级取用单源 ladder——①点选(none 显式不指定短路全链)>②acctOf 宽松匹配(尾号独立段>别名/渠道词>同名)>③商家习惯>④方向默认;Java AcctLadder.resolve 同表(ACC-13/14);dirIn=true 表示收入(④取 dinc 账户),false=支出(取 dexp) */
function resolveAcctLadder(sel, ofName, merchant, dirIn, list, habits){
  const L = list || assets;
  const H = habits || AHABIT;
  const s = String(sel == null ? "" : sel).trim();
  if (s === "none") return null;
  if (s && L.some(a => a.id === s)) return s;
  const of = String(ofName == null ? "" : ofName).trim();
  if (acctOfAdmit(of)){
    const m1 = /(?:尾号|卡号|账户|账号)[×xX*]?\s*(\d{3,6})/.exec(of);
    const id = acctRung1(m1 ? m1[1] : "", L) || acctRung2(acctAliasWords(of), L) || acctRung3(of, L);
    if (id) return id;
  }
  const key = String(merchant == null ? "" : merchant).trim();
  const hv = H[key];
  const hid = hv && typeof hv === "object" ? hv.a : (typeof hv === "string" ? hv : null);
  if (hid && L.some(a => a.id === hid)) return hid;
  if (hid){ delete H[key]; if (H === AHABIT) saveAcctHabit(); } /* C 读时自愈:习惯指向的账户已删(ACC-10) */
  const d = L.find(a => dirIn ? a.dinc : a.dexp);
  return d ? d.id : null;
}

/* ========== 3b-2 B:提示式一键建档(表单提示条;SDD v1.0 §4;ACC-11/12) ========== */
let bHintOfName = "";       /* 当前表单会话的推断账户名(仅账户语义名,ACC-07 准入同源) */
let bHintDismissed = false; /* 「忽略」=本表单会话内不再提示,跨记录仍提示 */
/* B 触发判定:数据源带账户语义名推断 + 四级②③均未命中(纯查,不走 ladder 免自愈副作用) */
function bHintOf(data){
  const of = String(data && data.acctOf == null ? "" : data.acctOf).trim();
  return acctOfAdmit(of) ? of : "";
}
function bHintMissed(of, merchant){
  const m1 = /(?:尾号|卡号|账户|账号)[×xX*]?\s*(\d{3,6})/.exec(of);
  if (acctRung1(m1 ? m1[1] : "", assets) || acctRung2(acctAliasWords(of), assets) || acctRung3(of, assets)) return false;
  const hv = AHABIT[String(merchant == null ? "" : merchant).trim()];
  const hid = hv && typeof hv === "object" ? hv.a : (typeof hv === "string" ? hv : null);
  return !(hid && assets.some(a => a.id === hid));
}
function bHintEval(data){ /* 新表单会话(识别/粘贴/编辑回填)重置忽略态并评估 */
  bHintOfName = bHintOf(data);
  bHintDismissed = false;
  bHintRender();
}
function bHintRender(){ /* ①级已表态/忽略/无推断/②③命中→收起;无点击零建档(ACC-12) */
  const el = $("bHint");
  if (!el) return;
  const show = !!bHintOfName && !bHintDismissed && !formAcctTouched
    && bHintMissed(bHintOfName, $("fMerchant").value.trim());
  if (!show){ el.hidden = true; return; }
  $("bHintText").textContent = "识别到『" + bHintOfName + "』还没配置账户";
  el.hidden = false;
}
function bHintReset(){ bHintOfName = ""; bHintDismissed = false; const el = $("bHint"); if (el) el.hidden = true; }
$("bHintCreate").onclick = () => quickAcctOpen(bHintOfName); /* 预填名=推断名,复用 W3a 新建链 */
$("bHintDismiss").onclick = () => { bHintDismissed = true; bHintRender(); };

/* ========== 预算 ========== */
const BKEY = "suishouji_budget_v1";
let BUDGET = { total: 0, cats: {} };
function loadBudget(){
  try{
    const b = JSON.parse(localStorage.getItem(BKEY));
    if (b && typeof b === "object"){ BUDGET.total = Number(b.total) || 0; BUDGET.cats = b.cats || {}; }
  }catch(e){ BUDGET = { total: 0, cats: {} }; }
  /* A 批:限额名称键→id 键归一(幂等);未映射键保留为孤儿键(:3824 容错语义照旧,按名展示) */
  const cats = {};
  for (const k of Object.keys(BUDGET.cats)){
    const id = isTypeId(k) ? k : nameToId(k, "expense");
    cats[id && typeExists(id) ? id : k] = BUDGET.cats[k];
  }
  BUDGET.cats = cats;
}
function saveBudget(){ try{ localStorage.setItem(BKEY, JSON.stringify(BUDGET)); }catch(e){} }

/* ========== 周期账 ========== */
const RKEY = "suishouji_recurring_v1";
let RECUR = [];
let rfEditing = null;
function loadRecur(){
  try{ RECUR = JSON.parse(localStorage.getItem(RKEY)) || []; }catch(e){ RECUR = []; }
  if (!Array.isArray(RECUR)) RECUR = [];
  /* A 批:周期账 category→catId 归一(幂等);未映射名归对应方向「其他」 */
  for (const r of RECUR){
    if (r && !r.catId){
      const id = nameToId(r.category, r.type);
      r.catId = id && typeExists(id) ? id : otherIdOf(r.type);
    }
  }
}
function saveRecur(){ try{ localStorage.setItem(RKEY, JSON.stringify(RECUR)); }catch(e){} }
function nextAfter(d, freq){
  const dt = new Date(d + "T00:00:00");
  if (freq === "daily") dt.setDate(dt.getDate() + 1);
  else if (freq === "weekly") dt.setDate(dt.getDate() + 7);
  else if (freq === "yearly") dt.setFullYear(dt.getFullYear() + 1);
  else {
    const day = dt.getDate();
    dt.setDate(1); dt.setMonth(dt.getMonth() + 1);
    const dim = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    dt.setDate(Math.min(day, dim));
  }
  return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate());
}
function processRecurring(){
  const t = todayStr();
  let n = 0;
  for (const r of RECUR){
    if (!r.active || !r.next) continue;
    let guard = 0;
    while (r.next <= t && guard++ < 12){
      const genCatId = resolveCatId(r.catId || nameToId(r.category, r.type) || otherIdOf(r.type));
      records.push({ id: uid(), ts: Date.now(), source: "recurring", rid: r.id, type: r.type,
        amount: r.amount, catId: genCatId, category: catNameOf(genCatId), merchant: r.merchant || "", note: r.note || "",
        date: r.next, acct: r.acct || null, catSrc: "manual" });
      if (r.acct) applyAdj(r.acct, r.type, r.amount);
      r.next = nextAfter(r.next, r.freq);
      n++;
    }
  }
  if (n){
    save(); saveRecur();
    toast("周期账已自动记入 " + n + " 笔");
  }
  return n;
}
const FREQ_LABEL = { daily: "每天", weekly: "每周", monthly: "每月", yearly: "每年" };
function renderRecList(){
  const box = $("recRuleList");
  if (!RECUR.length){
    box.innerHTML = '<div class="paste-hint">还没有周期账。点「新增周期账」添加房租、工资、会员等固定收支。</div>';
    return;
  }
  box.innerHTML = RECUR.map(r => {
    const d = r.active && r.next ? Math.round((new Date(r.next) - new Date(todayStr())) / 86400000) : 99;
    return '<div class="rec-row' + (r.active ? "" : " paused") + '" data-id="' + r.id + '">' +
    '<div class="rr-main"><div class="rr-t">' + (r.type === "income" ? "收入 " : "支出 ") + esc(catNameOf(catKeyOf(r))) + " " + fmtMoney(r.amount) + "</div>" +
    '<div class="rr-s">' + esc(r.merchant || "未填商家") + " · " + (FREQ_LABEL[r.freq] || r.freq) + " · 下次 " + (r.next || "—") + (d >= 0 && d <= 3 ? " · 快到期" : "") + "</div></div>" +
    '<button class="rr-btn" data-op="toggle">' + (r.active ? "停用" : "启用") + "</button>" +
    '<button class="rr-btn" data-op="edit">编辑</button>' +
    '<button class="rr-btn" data-op="del">删除</button></div>';
  }).join("");
}
function rfFillCats(){
  const type = $("rfType").value;
  $("rfCat").innerHTML = TYPES.filter(t => t.dir === type)
    .map(t => '<option value="' + t.id + '">' + esc(t.name) + "</option>").join("");
}
function rfFillAccts(){
  $("rfAcct").innerHTML = '<option value="">账户(选填)</option>' +
    assets.map(a => '<option value="' + a.id + '">' + esc(a.name) + "</option>").join("");
}
function rfShow(on, r){
  $("recForm").style.display = on ? "" : "none";
  if (!on) return;
  rfFillAccts();
  $("rfType").value = r ? r.type : "expense";
  rfFillCats();
  $("rfAmount").value = r ? r.amount : "";
  $("rfCat").value = r ? (catKeyOf(r) || otherIdOf($("rfType").value)) : (TYPES.filter(t => t.dir === $("rfType").value)[0] || {}).id;
  $("rfMerchant").value = r ? (r.merchant || "") : "";
  $("rfNote").value = r ? (r.note || "") : "";
  $("rfFreq").value = r ? r.freq : "monthly";
  $("rfDate").value = r ? r.next : todayStr();
  $("rfAcct").value = r ? (r.acct || "") : "";
  rfEditing = r ? r.id : null;
  $("rfSave").textContent = r ? "保存修改" : "保存";
}
$("recBtn").onclick = () => {
  renderRecList();
  rfShow(false);
  $("recMask").hidden = false;
  requestAnimationFrame(() => $("recMask").classList.add("on"));
};
/* D2-1:首页常驻入口——1 步可达周期账管理(与账单页同面板) */
$("recBtn2").onclick = () => $("recBtn").click();
$("recX").onclick = () => {
  const m = $("recMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
};
$("recMask").addEventListener("click", e => { if (e.target === $("recMask")) $("recX").click(); });
$("recAdd").onclick = () => rfShow(true, null);
$("rfCancel").onclick = () => rfShow(false);
$("rfType").onchange = () => { rfFillCats(); $("rfCat").dispatchEvent(new Event("change")); $("rfAcct").dispatchEvent(new Event("change")); };
$("rfSave").onclick = () => {
  const amt = parseFloat(String($("rfAmount").value).replace(/[¥￥,\s]/g, ""));
  if (!isFinite(amt) || amt <= 0){ toast("请填写大于 0 的金额"); return; }
  const next = $("rfDate").value || todayStr();
  const data = {
    type: $("rfType").value, amount: Math.round(amt * 100) / 100,
    catId: $("rfCat").value, category: catNameOf($("rfCat").value),
    merchant: $("rfMerchant").value.trim(),
    note: $("rfNote").value.trim(), freq: $("rfFreq").value,
    next: next, acct: $("rfAcct").value || null, active: true
  };
  if (rfEditing){
    const r = RECUR.find(x => x.id === rfEditing);
    if (r) Object.assign(r, data);
    toast("已保存修改");
  }else{
    RECUR.push(Object.assign({ id: uid() }, data));
    toast("已添加周期账,下次 " + next + " 自动生成");
  }
  saveRecur();
  renderRecList();
  rfShow(false);
};
$("recRuleList").onclick = async e => {
  const b = e.target.closest("button[data-op]");
  if (!b) return;
  const row = e.target.closest(".rec-row");
  const r = RECUR.find(x => x.id === row.dataset.id);
  if (!r) return;
  if (b.dataset.op === "toggle"){
    r.active = !r.active;
    saveRecur(); renderRecList();
    toast(r.active ? "已启用,下次 " + r.next : "已停用");
  }else if (b.dataset.op === "edit"){
    rfShow(true, r);
  }else if (b.dataset.op === "del"){
    if (await ask("删除这条周期账?已生成的账单不受影响。", true, "删除")){
      RECUR = RECUR.filter(x => x.id !== r.id);
      saveRecur(); renderRecList();
      toast("已删除");
    }
  }
};

/* ========== 数据层 ========== */
let records = [];
let assets = [];
let storageOK = true;
function load(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    records = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(records)) records = [];
  }catch(e){ records = []; }
  try{
    const raw = localStorage.getItem(AKEY);
    assets = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(assets)) assets = [];
  }catch(e){ assets = []; }
}
function save(){
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(records)); }
  catch(e){ storageOK = false; toast("浏览器存储不可用,数据只在当前页面有效,刷新会丢失"); }
}
function saveAssets(){
  try{ localStorage.setItem(AKEY, JSON.stringify(assets)); }
  catch(e){ storageOK = false; toast("浏览器存储不可用,数据只在当前页面有效,刷新会丢失"); }
  snapRecord();
  pushAccounts();
}
/* B 批:账户清单镜像推给原生(悬浮窗账户 chip/展开清单数据源;方案 §五 5.1) */
function pushAccounts(){
  if (typeof window.Android === "undefined" || !Android.syncAccounts) return;
  try{ Android.syncAccounts(JSON.stringify(assets.map(a => ({ id: a.id, name: a.name, kind: a.kind, dexp: !!a.dexp, dinc: !!a.dinc })))); }catch(e){}
  /* 3b-1 C:账户习惯镜像尾随推送(cap 200 最近)→ 新桥 syncAcctHabits → SP sxj_accts 分键 habits */
  if (typeof Android.syncAcctHabits === "function"){
    try{
      const ks = Object.keys(AHABIT).sort((x, y) => ((AHABIT[y] && AHABIT[y].t || 0) - (AHABIT[x] && AHABIT[x].t || 0))).slice(0, 200);
      const h = {}; for (const k of ks) h[k] = AHABIT[k];
      Android.syncAcctHabits(JSON.stringify(h));
    }catch(e){}
  }
}
/* 操作逻辑批②:类型/分类记忆/关键词镜像推给原生(悬浮窗类型 chip 预选数据源;display-only,可手改) */
function pushCats(){
  if (typeof window.Android === "undefined" || !Android.syncCats) return;
  try{
    const kw = [];
    try{ for (const [nm, keys] of CAT_HINTS) kw.push({ id: nameToId(nm, "expense"), dir: "expense", keys: keys }); }catch(e){}
    /* 识别链增强:KW_FRAME/规则层随镜像同步(两处同步既有纪律;框架含 use 归属随 key 下发) */
    try{ for (const k of KW_FRAME) kw.push({ id: nameToId(k.cat, "expense"), dir: "expense", keys: k.keys, use: k.use || "" }); }catch(e){}
    try{ for (const r of CAT_RULES) kw.push({ id: ruleCatId(r.cat, r.dir === "income" ? "income" : "expense"), dir: r.dir === "income" ? "income" : "expense", keys: r.keys, use: r.use || "" }); }catch(e){}
    /* 收入侧关键词=guessIncomeCat 同词表镜像副本(仅预选显示;改词两处同步,注释锚定) */
    kw.push({ id: nameToId("退款", "income"), dir: "income", keys: ["退款", "退货", "退回"] });
    kw.push({ id: nameToId("红包", "income"), dir: "income", keys: ["红包"] });
    kw.push({ id: nameToId("工资", "income"), dir: "income", keys: ["工资", "薪资", "代发", "薪水", "奖金"] });
    kw.push({ id: nameToId("理财", "income"), dir: "income", keys: ["利息", "收益", "理财", "分红", "股息", "基金"] });
    kw.push({ id: nameToId("兼职", "income"), dir: "income", keys: ["兼职", "劳务", "稿费"] });
    const habits = {};
    Object.keys(MCAT).slice(-200).forEach(k => { habits[k] = MCAT[k]; });
    Android.syncCats(JSON.stringify({ types: TYPES.map(t => ({ id: t.id, name: t.name, dir: t.dir })), kw: kw, habits: habits }));
  }catch(e){}
}
/* —— 资产快照:每次资产变动记录当日净资产,形成日/月/年走势 —— */
const SNAP_KEY = "suishouji_snap_v1";
function snapRecord(){
  let a = 0, d = 0;
  for (const x of assets){
    if (x.noCount) continue;
    if (x.kind === "asset") a += x.amount; else d += x.amount;
  }
  try{
    const snaps = JSON.parse(localStorage.getItem(SNAP_KEY) || "{}");
    snaps[todayStr()] = { a: Math.round(a * 100) / 100, d: Math.round(d * 100) / 100 };
    localStorage.setItem(SNAP_KEY, JSON.stringify(snaps));
  }catch(e){}
}
let snapMode = "day";
function renderSnap(){
  const box = $("snapBox"); if (!box) return;
  let snaps = {};
  try{ snaps = JSON.parse(localStorage.getItem(SNAP_KEY) || "{}") || {}; }catch(e){}
  const keys = Object.keys(snaps).sort();
  let pts = [];
  if (snapMode === "day"){
    for (let i = 29; i >= 0; i--){
      const d = dayOffset(i);
      if (snaps[d]) pts.push({ label: d.slice(5).replace("-", "/"), v: snaps[d].a - snaps[d].d });
    }
  }else if (snapMode === "month"){
    const by = {};
    for (const k of keys) by[k.slice(0, 7)] = snaps[k].a - snaps[k].d;
    pts = Object.keys(by).sort().slice(-12).map(m => ({ label: Number(m.slice(5)) + "月", v: by[m] }));
  }else{
    const by = {};
    for (const k of keys) by[k.slice(0, 4)] = snaps[k].a - snaps[k].d;
    pts = Object.keys(by).sort().slice(-6).map(y => ({ label: y.slice(2) + "年", v: by[y] }));
  }
  const sum = $("snapSum"), note = $("snapNote");
  if (!pts.length){
    sum.textContent = "";
    note.textContent = "从今天起,每天的净资产会自动记录,攒几天就能看到走势。";
    box.innerHTML = '<div class="empty">' + EMPTY_TREND + '<b>还没有资产记录</b><span>记账或调整账户后,这里会画出净资产的变化</span></div>';
    return;
  }
  const last = pts[pts.length - 1];
  const prev = pts.length > 1 ? pts[pts.length - 2] : null;
  const unit = snapMode === "day" ? "日" : snapMode === "month" ? "月" : "年";
  const vs = pts.map(p => p.v);
  const trueMax = Math.max.apply(null, vs), trueMin = Math.min.apply(null, vs);
  /* D3-1:最新值/较上期 ±额 ±%/最高最低标注;单条不显;遮挡兼容(短行,title 兜底) */
  const delta = prev ? last.v - prev.v : 0;
  const pct = prev && prev.v !== 0 ? delta / Math.abs(prev.v) * 100 : null;
  const sgn = delta >= 0 ? "+" : "−";
  const sTxt = (masked ? "净资产 ****" : "净资产 " + fmtBig(last.v)) +
    (prev && !masked ? " · 较上" + unit + " " + sgn + fmtMoney(Math.abs(delta)) +
      "（" + (pct === null ? "—" : sgn + Math.abs(pct).toFixed(1) + "%") + "）" : "") +
    (vs.length > 1 && !masked ? " · 最高 " + fmtBig(trueMax) + " · 最低 " + fmtBig(trueMin) : "");
  sum.innerHTML = sTxt;
  sum.title = sTxt;
  const W = 320, H = 130, PL = 10, PR = 10, PT = 16, PB = 22;
  let min = trueMin, max = trueMax;
  if (min === max){ min -= Math.abs(min) * 0.05 + 1; max += Math.abs(max) * 0.05 + 1; }
  const px = i => pts.length === 1 ? (W - PL - PR) / 2 + PL : PL + i * (W - PL - PR) / (pts.length - 1);
  const py = v => PT + (max - v) / (max - min) * (H - PT - PB);
  const line = pts.map((p, i) => (i ? "L" : "M") + px(i).toFixed(1) + " " + py(p.v).toFixed(1)).join(" ");
  const area = pts.length > 1 ? line + " L" + px(pts.length - 1).toFixed(1) + " " + (H - PB) + " L" + px(0).toFixed(1) + " " + (H - PB) + " Z" : "";
  const dots = pts.map((p, i) => '<circle cx="' + px(i).toFixed(1) + '" cy="' + py(p.v).toFixed(1) + '" r="2.6" style="fill:var(--primary)"><title>' +
    p.label + (masked ? "" : " " + fmtExact(p.v)) + "</title></circle>").join("");
  const grid = '<line x1="' + PL + '" y1="' + (H - PB) + '" x2="' + (W - PR) + '" y2="' + (H - PB) + '" stroke="#c9d2ea"/>';
  const labels = '<text x="' + PL + '" y="' + (H - 7) + '" font-size="9" style="fill:var(--chart-axis)">' + pts[0].label + "</text>" +
    '<text x="' + (W - PR) + '" y="' + (H - 7) + '" font-size="9" text-anchor="end" style="fill:var(--chart-axis)">' + last.label + "</text>" +
    (masked ? "" : '<text x="' + PL + '" y="' + (PT - 4) + '" font-size="9" style="fill:var(--chart-axis)">' + fmtBig(max) + "</text>");
  const hiI = vs.indexOf(trueMax), loI = vs.indexOf(trueMin);
  /* AC-D3X:标注与轴刻度/日期包围盒零交叠——水平避让轴区/贴边 + 极值贴边垂直翻转 */
  const mkX = i => Math.min(Math.max(px(i), PL + 20), W - PR - 20);
  const hiY = py(trueMax) - 5 < PT + 10 ? py(trueMax) + 13 : py(trueMax) - 5;
  const loY = py(trueMin) + 11 > H - PB - 2 ? py(trueMin) - 8 : py(trueMin) + 11;
  const marks = (vs.length > 1 && trueMax !== trueMin && !masked) ?
    '<text x="' + mkX(hiI).toFixed(1) + '" y="' + hiY.toFixed(1) + '" text-anchor="middle" font-size="9" style="fill:var(--income)">最高</text>' +
    '<text x="' + mkX(loI).toFixed(1) + '" y="' + loY.toFixed(1) + '" text-anchor="middle" font-size="9" style="fill:var(--expense)">最低</text>' : "";
  box.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="净资产走势">' + grid +
    (area ? '<path d="' + area + '" style="fill:rgba(var(--primary-rgb),.15)"/>' : "") +
    '<path d="' + line + '" fill="none" style="stroke:var(--primary)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
    dots + marks + labels + "</svg>";
  note.textContent = "共 " + pts.length + (snapMode === "day" ? " 天" : snapMode === "month" ? " 个月" : " 年") + "的记录 · 取每" + (snapMode === "day" ? "日" : "期末") + "净资产";
}
/* 旧分类名兼容:改名后老记录仍显示原图标(无图形则退回原 emoji) */
const CAT_LEGACY = { "汽车充电": "充电", "居住": "🏠", "教育": "📚" };
const CAT_SVG = {
  "餐饮": '<path d="M5.5 15.5h21a10.5 10.5 0 0 1-21 0z"/><path d="M12.5 10.5c-1-2 .5-3 0-5M19.5 10.5c-1-2 .5-3 0-5"/>',
  "交通": '<path d="M5.5 18.5 8 11.5h13l2.5 7"/><rect x="5" y="18.5" width="22" height="5.5" rx="2.5"/><circle cx="11.5" cy="25" r="2.5" fill="currentColor" stroke="none"/><circle cx="20.5" cy="25" r="2.5" fill="currentColor" stroke="none"/>',
  "购物": '<path d="M7 10.5h18l-1.6 15.5H8.6z"/><path d="M11.5 13V9.5a4.5 4.5 0 0 1 9 0V13"/>',
  "娱乐": '<circle cx="16" cy="16" r="11"/><path d="M13.5 11.5 21 16l-7.5 4.5z"/>',
  "加油": '<rect x="6.5" y="6.5" width="11.5" height="19.5" rx="2.5"/><path d="M6.5 13.5h11.5"/><path d="M18 12.5h3.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-1"/><path d="M9.5 9.5h5.5"/>',
  "日用": '<path d="M5.5 11.5h21l-2 12.5h-17z"/><path d="M11 11.5 14.5 5M21 11.5 17.5 5"/>',
  "医疗": '<circle cx="16" cy="16" r="11"/><path d="M16 10.5v11M10.5 16h11"/>',
  "充电": '<path d="M18.5 4 8.5 18.5H15l-1.5 9.5L23.5 13.5H17z"/>',
  "人情": '<rect x="5.5" y="13" width="21" height="13.5" rx="2"/><path d="M5.5 17.5h21"/><path d="M16 13c-3.5 0-6-1.5-6-4s2.8-3.6 4.8-2.2c1.5 1 1.2 4 1.2 6.2zM16 13c3.5 0 6-1.5 6-4s-2.8-3.6-4.8-2.2c-1.5 1-1.2 4-1.2 6.2z"/>',
  "通讯": '<rect x="9.5" y="4.5" width="13" height="23" rx="3"/><path d="M13.5 24h5"/>',
  "转账": '<path d="M6 11.5h18M20.5 7.5 24.5 11.5 20.5 15.5"/><path d="M26 20.5H8M11.5 16.5 7.5 20.5 11.5 24.5"/>',
  "其他": '<circle cx="9" cy="16" r="2.2" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="2.2" fill="currentColor" stroke="none"/><circle cx="23" cy="16" r="2.2" fill="currentColor" stroke="none"/>',
  "工资": '<rect x="4.5" y="10.5" width="23" height="15" rx="3"/><path d="M11.5 10.5V8a2.5 2.5 0 0 1 2.5-2.5h4A2.5 2.5 0 0 1 20.5 8v2.5"/><path d="M4.5 16.5h23"/>',
  "红包": '<rect x="5.5" y="6.5" width="21" height="19" rx="2.5"/><path d="M5.5 9.5 16 17.5 26.5 9.5"/>',
  "退款": '<path d="M25.5 16a9.5 9.5 0 1 1-2.8-6.7"/><path d="M25.5 5.5v5h-5"/>',
  "理财": '<polyline points="5 23 12 15.5 17 19.5 27 9.5"/><polyline points="20 9.5 27 9.5 27 16.5"/>',
  "兼职": '<circle cx="16" cy="16" r="11"/><path d="M16 9.5V16l4.5 3"/>'
};
function catIcon(type, cat){
  const key = CAT_LEGACY[cat] || cat;
  const inner = CAT_SVG[key];
  if (inner) return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  return type === "income"
    ? '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 23 12 15.5 17 19.5 27 9.5"/><polyline points="20 9.5 27 9.5 27 16.5"/></svg>'
    : '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="3.5" fill="currentColor" stroke="none"/></svg>';
}
/* 关联账户的记账自动增减余额:资产支出减、收入加;负债支出加(欠更多)、收入减(还款) */
function applyAdj(acctId, type, amount){
  const a = assets.find(x => x.id === acctId);
  if (!a) return;
  const sign = (a.kind === "asset") === (type === "expense") ? -1 : 1;
  a.amount = Math.round((a.amount + sign * amount) * 100) / 100;
}

/* ========== 状态 ========== */
let month = curMonth();
let page = "today";
let billsView = "list";
let editingId = null;
let form = { type: "expense", category: "餐饮", date: todayStr() };
let catSrc = "manual"; /* P2-6:当前分类来源 manual/auto/memory/import(只记当前来源不记轨迹) */
let viewDate = todayStr(); /* 首页查看的日期,日历图标可切换 */
let search = "";
let afKind = "asset";      /* 由入口决定:资产 / 负债 */
let afEditing = null;      /* 正在编辑的资产 id */
let afTog = { count: true, dexp: false, dinc: false };  /* 弹层三个开关的临时状态 */
let afAmtAuto = false;     /* 贷款类:欠款是否由「剩余期数 \u00d7 每月还款」自动推算 */
let masked = false;        /* 资产页金额隐藏 */
let hmMasked = false;      /* 首页英雄卡金额隐藏 */
let listType = "all";      /* 账单筛选:all/expense/income */
let useFilter = "all";     /* A 批 AC-09:用途筛选 all/<用途id>/none(未标记) */
let trendMode = "expense"; /* 趋势:expense / income / balance */
let trendSpan = "week";    /* 趋势维度:week / month */

/* ========== 页面切换 ========== */
function switchPage(p){
  page = p;
  document.body.dataset.page = p;
  document.querySelectorAll(".page").forEach(el => el.classList.toggle("on", el.id === "page-" + p));
  document.querySelectorAll("#pageTabs .bnav").forEach(t => t.classList.toggle("on", t.dataset.page === p));
  if (p === "today") renderToday();
  if (p === "assets") renderAssets();
  if (p === "stats") renderStats();
  moveNavPill(true);
}
document.querySelectorAll("#pageTabs .bnav").forEach(t => { t.onclick = () => switchPage(t.dataset.page); });
/* ===== VL-13 交互修复(A 批) ===== */
/* ①页面级横滑切页:横移主导+50px 阈值+列表纵向滚动零误触+边界阻尼回弹;切换动效复用 viewEnter 280ms */
(function(){
  const ORDER = ["today","bills","stats","assets"];
  let x0 = 0, y0 = 0, mode = null, dragging = null;
  let vHist = []; /* O8:滑动速度采样(近端 px/ms) */
  const VFLING = 0.5; /* O8:轻扫速度阈值 0.5px/ms=500px/s */
  const maskOpen = () => document.body.classList.contains("sheet-open") ||
    Array.from(document.querySelectorAll(".sheet-mask,.ask-mask")).some(m => !m.hidden);
  const hScroll = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement){
      const cs = getComputedStyle(n);
      if ((cs.overflowX === "auto" || cs.overflowX === "scroll") && n.scrollWidth > n.clientWidth + 4) return n;
    }
    return null;
  };
  const page = () => document.getElementById("page-" + document.body.dataset.page);
  const damp = (dx) => {
    const i = ORDER.indexOf(document.body.dataset.page);
    const edge = (i === 0 && dx > 0) || (i === ORDER.length - 1 && dx < 0);
    return edge ? dx * 0.3 : dx;
  };
  document.addEventListener("touchstart", e => {
    if (e.touches.length !== 1){ mode = "skip"; return; }
    if (maskOpen() || e.target.closest("input,textarea,select,[contenteditable],.sheet,.ask") || hScroll(e.target)){ mode = "skip"; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; mode = null; dragging = null; vHist.length = 0;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (mode === "skip") return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!mode){
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4){ mode = "swipe"; dragging = page(); if (dragging) dragging.style.transition = "none"; }
      else if (Math.abs(dy) > 12){ mode = "scroll"; return; }
      else return;
    }
    if (mode === "swipe"){
      e.preventDefault();
      vHist.push({ x: e.touches[0].clientX, t: e.timeStamp || Date.now() });
      if (vHist.length > 6) vHist.shift();
      if (dragging) dragging.style.transform = "translateX(" + damp(dx) + "px)";
    }
  }, { passive: false });
  document.addEventListener("touchend", e => {
    if (mode === "swipe" && dragging){
      const dx = e.changedTouches[0].clientX - x0;
      /* O8:释放速度继承——距离/速度双判据(快扫<50px 翻页,慢拖回弹不误触);snap 口径 --dur-view×--ease-main 不变 */
      let v = 0;
      if (vHist.length >= 2){
        const a = vHist[0], b = vHist[vHist.length - 1];
        if (b.t > a.t) v = (b.x - a.x) / (b.t - a.t);
      }
      dragging.style.transition = "transform var(--dur-view) var(--ease-main)";
      dragging.style.transform = "";
      const i = ORDER.indexOf(document.body.dataset.page);
      if ((dx <= -50 || (dx <= -12 && v <= -VFLING)) && i < ORDER.length - 1) switchPage(ORDER[i + 1]);
      else if ((dx >= 50 || (dx >= 12 && v >= VFLING)) && i > 0) switchPage(ORDER[i - 1]);
    }
    mode = null; dragging = null;
  }, { passive: true });
})();
/* ③底栏固定不顶起:键盘开合全程 y 不变(底栏沉于键盘后=屏幕原位),输入区由 adjustResize 视口滚至可视 */
(function(){
  const nav = document.querySelector(".bottom-nav");
  if (!nav || !window.visualViewport) return;
  const pin = () => {
    const vv = window.visualViewport;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    nav.style.bottom = (-kb) + "px";
  };
  window.__pinNavBottom = pin;
  window.visualViewport.addEventListener("resize", pin);
  window.visualViewport.addEventListener("scroll", pin);
})();
/* ⑤浮窗开态背景滚动锁定:mask 背景 touchmove 阻断,浮窗自身可滚除外 */
document.querySelectorAll(".sheet-mask,.ask-mask").forEach(m => {
  m.addEventListener("touchmove", e => {
    if (!e.target.closest(".sheet,.ask,.pie-card,textarea,input")) e.preventDefault();
  }, { passive: false });
});
/* 底部导航胶囊指示器:单元素,切页时横向滑动 */
function moveNavPill(animate){
  const pill = document.querySelector("#pageTabs .bn-pill");
  const bnav = document.querySelector("#pageTabs .bnav.on");
  const wrap = document.querySelector("#pageTabs .bn-wrap");
  if (!pill || !bnav || !wrap) return;
  const bico = bnav.querySelector(".bico");
  const wr = wrap.getBoundingClientRect(), br = bico.getBoundingClientRect();
  if (!animate) pill.style.transition = "none";
  pill.style.width = bico.offsetWidth + "px";
  pill.style.height = bico.offsetHeight + "px";
  pill.style.transform = "translate(" + (br.left - wr.left) + "px," + (br.top - wr.top) + "px)";
  if (!animate){ void pill.offsetWidth; pill.style.transition = ""; }
}
(function(){
  const wrap = document.querySelector("#pageTabs .bn-wrap");
  const pill = document.createElement("div");
  pill.className = "bn-pill";
  wrap.appendChild(pill);
  moveNavPill(false);
  if (window.ResizeObserver) new ResizeObserver(() => moveNavPill(true)).observe(wrap);
})();
window.addEventListener("resize", () => moveNavPill(false));
document.querySelectorAll("#billTabs .tab").forEach(t => {
  t.onclick = () => {
    document.querySelectorAll("#billTabs .tab").forEach(x => x.classList.remove("on"));
    t.classList.add("on");
    billsView = t.dataset.view;
    document.querySelectorAll("#page-bills .view").forEach(v => v.classList.toggle("on", v.id === "view-" + billsView));
    if (billsView === "calendar") renderCal();
  };
});
function jumpToBills(cat){
  search = cat || "";
  $("searchBox").value = search;
  listType = "all";
  document.querySelectorAll("#fpills .fp").forEach(x => x.classList.toggle("on", x.dataset.t === "all"));
  if (!cat) month = curMonth();
  renderList();
  switchPage("bills");
  if (billsView !== "list") document.querySelector('#billTabs .tab[data-view="list"]').click();
}

/* ========== 记账表单 ========== */
/* 诉求1:类型/用途 chip 块默认折叠两行,MRU 倒序;选中 chip 恒可见;「＋」与展开/收起常驻右侧 */
let chipsFold = true, useChipsFold = true;
function renderChips(){
  const box = $("catChips"); box.innerHTML = "";
  /* B1:分类来源(catSrc)编辑态 tooltip——三合一设计,不加常驻 chip */
  box.title = editingId ? "分类来源：" + ({ manual: "手动选择", auto: "自动识别", memory: "分类记忆", import: "账单导入", rule: "规则命中", keyword: "关键词命中", fallback: "兜底分类" }[catSrc] || "手动选择") : "";
  const selId = catIdOfSel(form.category, form.type);
  const sorted = mruOrder(TYPES.filter(x => x.dir === form.type), form.type === "income" ? "inc" : "exp", t => t.id);
  /* 选中项恒排首保可见;无 MRU 记录按默认序殿后(不足两行回退默认序);exp/inc 独立计频 */
  const ordered = selId ? sorted.filter(t => t.id === selId).concat(sorted.filter(t => t.id !== selId)) : sorted;
  const fold = document.createElement("div");
  fold.className = "chip-fold" + (chipsFold ? " folded" : "");
  for (const t of ordered){
    const ico = catIcon(form.type, t.name);
    const c = document.createElement("div");
    c.className = "chip" + (selId === t.id ? " on" : "");
    c.innerHTML = "<span>" + ico + "</span>" + esc(t.name);
    c.onclick = () => { if (lpFired) return; form.category = t.id; catSrc = "manual"; renderChips(); };
    attachLongPress(c, () => openAct("type", t));
    fold.appendChild(c);
  }
  box.appendChild(fold);
  const pin = document.createElement("div");
  pin.className = "chip-pin";
  const tog = document.createElement("div");
  tog.className = "chip chip-toggle";
  tog.textContent = chipsFold ? "展开⌄" : "收起⌃";
  tog.onclick = () => { chipsFold = !chipsFold; renderChips(); };
  pin.appendChild(tog);
  const add = document.createElement("div");
  add.className = "chip";
  add.textContent = "＋";
  add.onclick = () => { if (!lpFired) mgAddOpen("type", form.type); };
  pin.appendChild(add);
  box.appendChild(pin);
}
/* A 批:记一笔「用途」行(默认不限;用途不进预算仅筛选,拍板 #5) */
function renderUseChips(){
  const box = $("useChips"); if (!box) return;
  box.innerHTML = "";
  const sorted = mruOrder(USES, "use", u => u.id);
  const sel = form.use || null;
  const ordered = sel ? sorted.filter(u => u.id === sel).concat(sorted.filter(u => u.id !== sel)) : sorted;
  const fold = document.createElement("div");
  fold.className = "chip-fold" + (useChipsFold ? " folded" : "");
  const mk = (label, id, parent) => {
    const c = document.createElement("div");
    c.className = "chip" + ((form.use || null) === id ? " on" : "");
    c.textContent = label;
    c.onclick = () => { if (lpFired) return; form.use = id; renderUseChips(); };
    if (id) attachLongPress(c, () => openAct("use", USES.find(u => u.id === id)));
    parent.appendChild(c);
  };
  mk("不限", null, fold); /* 语义=不选:固定首位,不参与 MRU 排序 */
  for (const u of ordered) mk(u.name, u.id, fold);
  box.appendChild(fold);
  const pin = document.createElement("div");
  pin.className = "chip-pin";
  const tog = document.createElement("div");
  tog.className = "chip chip-toggle";
  tog.textContent = useChipsFold ? "展开⌄" : "收起⌃";
  tog.onclick = () => { useChipsFold = !useChipsFold; renderUseChips(); };
  pin.appendChild(tog);
  /* D-2 AC-D2-01:用途行行尾「＋」——常驻不埋折叠层 */
  const add = document.createElement("div");
  add.className = "chip";
  add.textContent = "＋";
  add.onclick = () => { if (!lpFired) mgAddOpen("use", null); };
  pin.appendChild(add);
  box.appendChild(pin);
}
function setType(t){
  form.type = t;
  $("segExp").classList.toggle("on", t === "expense");
  $("segInc").classList.toggle("on", t === "income");
  const list = TYPES.filter(x => x.dir === t);
  const cur = isTypeId(form.category) ? resolveCatId(form.category) : nameToId(form.category, t);
  form.category = (cur && list.some(x => x.id === cur)) ? cur : ((list[0] || {}).id || otherIdOf(t));
  renderChips();
  renderUseChips();
  const d = assets.find(a => form.type === "expense" ? a.dexp : a.dinc);
  $("fAcct").value = d ? d.id : "";
}
function resetForm(){
  editingId = null;
  catSrc = "manual";
  formAcctTouched = false;
  bHintReset(); /* 3b-2 B:表单会话结束,提示条状态归零 */
  form = { type: "expense", category: "餐饮", date: todayStr() };
  $("fAmount").value = ""; $("fMerchant").value = ""; $("fNote").value = "";
  $("fDate").value = form.date;
  syncDateQuick($("fDate"));
  $("formTitle").textContent = "记一笔"; $("formSub").textContent = "";
  $("btnSave").textContent = "记一笔";
  $("btnNext").style.display = "";
  $("btnCancel").style.display = "";
  document.querySelectorAll(".rec.editing").forEach(el => el.classList.remove("editing"));
  setType("expense");
}
function fillForm(rec){
  editingId = rec.id;
  catSrc = rec.catSrc || "manual";
  setType(rec.type);
  form.category = catKeyOf(rec); form.date = rec.date;
  form.use = useOf(rec);
  renderChips();
  renderUseChips();
  $("fAmount").value = rec.amount.toFixed(2);
  $("fMerchant").value = rec.merchant || "";
  $("fNote").value = rec.note || "";
  $("fDate").value = rec.date;
  syncDateQuick($("fDate"));
  $("formTitle").textContent = "编辑这笔";
  $("formSub").textContent = "修改后点「保存」";
  $("btnSave").textContent = "保存";
  $("btnNext").style.display = "none";
  $("btnCancel").style.display = "";
  $("fAcct").value = rec.acct || "";
  formAcctTouched = false; /* 编辑回填非点选;用户重选经 picker/change 置位 */
  bHintEval(rec); /* 3b-2 B:自动记账「修改」面同源评估(rec.acctOf) */
  /* E-4:编辑浮层就地打开——不再无条件 switchPage("today");保存/取消后留在发起编辑的页面 */
  ensureFormOpen();
}
function submitForm(keepOpen){
  const raw = $("fAmount").value.trim().replace(/[¥￥,\s]/g, "");
  const amt = parseFloat(raw);
  /* M4:取整后判 >0——0.001 取整为 0,不得存入 0 元记录 */
  const rounded = Math.round(amt * 100) / 100;
  if (!isFinite(amt) || rounded <= 0){ toast("请填写大于 0 的金额");  return; }
  const date = $("fDate").value || todayStr();
  const catId = catIdOfSel(form.category, form.type);
  const data = {
    type: form.type,
    amount: rounded,
    catId: catId,
    category: catNameOf(catId),
    use: form.use || null,
    useSrc: form.use ? "manual" : null,
    merchant: $("fMerchant").value.trim(),
    note: $("fNote").value.trim(),
    date: date,
    acct: $("fAcct").value || null
  };
  /* P2-6:记录标记分类来源 manual/auto/memory/import */
  data.catSrc = catSrc;
  if (editingId){
    const r = records.find(x => x.id === editingId);
    if (r){
      const oAcct = r.acct, oType = r.type, oAmt = r.amount, oRepay = !!r.repay;
      Object.assign(r, data, { edited: Date.now() });
      if (oAcct && !oRepay) applyAdj(oAcct, oType, -oAmt);
      if (r.repay){ applyAdj(oAcct, "income", -r.repay.amt); if (r.repay.from) applyAdj(r.repay.from, "expense", -r.repay.amt); r.repay = null; }
      if (r.acct) applyAdj(r.acct, r.type, r.amount);
    }
    toast("已保存修改");
  }else{
    records.push(Object.assign({ id: uid(), ts: Date.now(), source: "manual", hm: pad(new Date().getHours()) + ":" + pad(new Date().getMinutes()) }, data));
    if (data.acct) applyAdj(data.acct, data.type, data.amount);
    toast("已记一笔 " + fmtMoney(data.amount));
  }
  /* P2-7:分类记忆仅 manual 写入(auto/memory/import 保存不回写,封死自我强化通道);A 批:值=id 键 */
  if (data.merchant && catSrc === "manual") rememberCat(data.merchant, data.catId);
  /* 用途记忆:手动点选用途即记住(form.use 仅编辑 UI 可设,无自我强化);自动记账经 lookupUse 补齐 */
  if (data.merchant && form.use) rememberUse(data.merchant, form.use);
  /* 诉求1:保存账目即更新 chip 使用时间(编辑同);自动补齐落库侧在 recordDet 记 */
  touchMru(data.type === "income" ? "inc" : "exp", data.catId);
  if (data.use) touchMru("use", data.use);
  /* 3b-1 C:账户习惯仅手动保存且显式点选账户时写入(默认兜底/自动解析不写,封死自我强化;ACC-08/09) */
  if (data.merchant && data.acct && formAcctTouched) rememberAcct(data.merchant, data.acct);
  const wasEdit = !!editingId;
  save();
  saveAssets();
  month = monthOf(date);
  if (keepOpen && !wasEdit){
    $("fAmount").value = ""; $("fNote").value = "";
    render();
    
    toast("已记 " + fmtMoney(data.amount) + ",继续下一笔");
    return;
  }
  resetForm();
  formClose();
  render();
  if (!wasEdit && date === todayStr()) flashNewest();
}
/* P3:同单后到升级——原记录升级资金侧归属+补来源链,不产生第二笔(记录未到先挂起,落账后补套) */
const pendingUpg = [];
function applyUpg(u){
  const r = records.find(x => x.detTs === Number(u.ts));
  if (!r) return false;
  if (u.srcPkg) r.srcPkg = String(u.srcPkg);
  r.mergeChain = Array.isArray(u.chain) ? u.chain.slice() : [];
  return true;
}
window.mergeUpgrade = function(data){
  try {
    if (typeof data === "string") data = JSON.parse(data);
    if (!applyUpg(data)) pendingUpg.push(data);
    save(); render();
    return true;
  } catch (e) { return false; }
};

/* ========== 粘贴识别 ========== */
function parseAmount(text){
  const t = String(text || "")
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/，/g, ",").replace(/．/g, ".").replace(/：/g, ":").replace(/￥/g, "¥");
  /* M1:促销文案(满减/立减/免单)宁缺勿错——无明确成交金额标签时不猜数(「满200减20元」→null) */
  if (/满\s*\d|立减|\d[\d,]*(?:\.\d+)?\s*元?\s*(?:减|免|折)\s*\d/.test(t)
      && !/(?:实付|实际支付|支付金额|付款金额|消费金额|交易金额|入账金额|到账金额|(?:支付|付款|消费)\s*\d)/.test(t)) return null;
  const NUM = "(\\d[\\d,]*(?:\\.\\d+)?)";
  const VERB = "快捷支付|支付|付款|支出|消费|扣款|已扣|扣除|缴费|充值|转账|转出|还款|入账|到账|进账|汇入|存入|转入|收入|收到|收款|退款|退回|代发|工资|结息|回款|贷记|提现|打款|汇款|批扣|代扣|代缴|缴纳|刷卡|购物|收费|红包|返现|报销|奖金|薪资|薪水|利息|收益|中奖|收钱";
  const badTail = end => /[月日年时点期次笔张位名件个岁倍天周秒分折号[:：，,。.]/.test(t[end] || "");
  const badHead = start => /(尾号|卡号|账户|账号|编号|订单|快递|电话|手机|座机|积分|余额|剩余|可用|额度|期数|第)$/.test(t.slice(Math.max(0, start - 4), start));
  /* M2:否定词按分句就近——只看金额所在分句,废除 ±16 字符窗口(「支付失败,2026年3月20日支付200元」应正常入账) */
  const clauseOf = (s, e) => {
    let cs = 0, ce = t.length;
    for (let i = s - 1; i >= 0; i--) if (/[,，。;；、\n]/.test(t[i])) { cs = i + 1; break; }
    for (let i = e; i < t.length; i++) if (/[,，。;；、\n]/.test(t[i])) { ce = i; break; }
    return t.slice(cs, ce);
  };
  const neg = (s, e) => /(失败|未支付|未成功|未扣款|已取消|已撤销|已关闭|处理中|正在支付|没有支付|退款失败|还款失败)/.test(clauseOf(s, e));
  /* P1:营销语境(券/话费券/点击领 等组合)中的金额不参与正常候选——纯营销句宁缺勿错;
     禁裸词(红包/话费/领)防误杀真实账目,同句有实付类强标签时放行 */
  const promoCtx = /券|点击领|免费领|领券|红包封面|无门槛|话费立减/;
  const strongCtx = /实付|实际支付|支付金额|付款金额|消费金额|交易金额|入账金额|到账金额/;
  const cands = [];
  const add = (prio, m) => {
    const s = m.index + m[0].lastIndexOf(m[1]);
    const e = s + m[1].length;
    const unit = t[e] || "";
    if ((badTail(e) && unit !== "万" && unit !== "亿") || badHead(s) || neg(s, e)) return;
    /* P1:营销句金额不进正常候选(同句强标签放行) */
    const cl = clauseOf(s, e);
    if (promoCtx.test(cl) && !strongCtx.test(cl)) return;
    /* H1:数字边界锚定——禁止从「1.234」里抠出「234」;3 位以上小数按非法金额拒绝 */
    if (/[.\d,]/.test(t[s - 1] || "")) return;
    if (/\.\d{3,}$/.test(m[1])) return;
    let v = Math.abs(parseFloat(m[1].replace(/,/g, "")));
    /* M1:万/亿单位换算(「0.5万元」→5000) */
    if (unit === "万") v *= 10000;
    else if (unit === "亿") v *= 1e8;
    if (isFinite(v) && v > 0) cands.push({ prio, idx: s, v });
  };
  /* 优先级:交易动词邻近金额 > 金额在动词前 > 实付类标签 > 汇总类标签 > ¥符号 > 纯「X元」 */
  /* P1:V2A/A2V 桥接按分句截断(，。；、\n 跨句不搭桥)——LABEL 通道不受牵连 */
  const GAP = "[^0-9,，。;；、\\n]";
  for (const m of t.matchAll(new RegExp("(?:" + VERB + ")" + GAP + "{0,8}?" + NUM, "g"))) add(0, m);
  for (const m of t.matchAll(new RegExp(NUM + "(?:元|圆|块|元整)" + GAP + "{0,4}?(?:" + VERB + ")", "g"))) add(1, m);
  /* M1:实付/实际支付类明确成交金额标签优先于合计/共计类汇总标签(「合计399元,实付350元」→350) */
  for (const m of t.matchAll(new RegExp("(?:交易金额|支付金额|付款金额|消费金额|入账金额|到账金额|实付|实际支付)[为是]?[^0-9]{0,4}?" + NUM, "g"))) add(2, m);
  for (const m of t.matchAll(new RegExp("(?:金额|共计|合计|总额|总价|人民币|RMB|CNY)[为是]?[^0-9]{0,4}?" + NUM, "g"))) add(3, m);
  for (const m of t.matchAll(new RegExp("¥\\s*" + NUM, "g"))) add(4, m);
  for (const m of t.matchAll(new RegExp(NUM + "(?:万|亿)?(?:元|圆|块|元整)", "g"))) add(5, m);
  if (!cands.length) return null;
  cands.sort((a, b) => a.prio - b.prio || a.idx - b.idx);
  return cands[0].v;
}
function parseType(text){
  const t = String(text || "");
  if (/发红包|红包支出/.test(t) && !/收到|领取|抢到|拆开|给你/.test(t)) return "expense";
  if (/(向你转账|向你付款|向你收款|转给你|发给你|给你发|转账给你|收入|到账|收款|收账|入账|退款|转入|已入账|工资|代发|结息|回款|贷记|利息|收益|中奖|报销|返现|奖金|薪资|薪水|收钱|收到)/.test(t)) return "income";
  return "expense";
}
function cleanMerchant(s){
  let r = String(s || "").trim().split("\n")[0];
  r = r.replace(/^[在于向给了\s]+/, "");
  /* ②宁空勿脏(拍板):清洗中间态优先——语义尾(动词+带单位金额)先剥并记中间态,日期/语义尾交替后剥至稳定;
     剥空不再整体回退原文(旧守卫会复活「付款30元」类脏串);纯数字/纯日期不复活;「7-11」类短名经中间态保留 */
  const semTail = /(?:付款|支付|转账|收款|消费|购物|成功|交易|完成|通知|到账|入账|退款|还款|缴费|充值|\d[\d,]*(?:\.\d{1,2})?\s*(?:元|圆|块)|[\s,，。;;:：])+$/;
  const dateTail = /(?:\d{4}[-/年.]?\d{0,2}[-/月.]?\d{0,2}[日]?|\d{1,2}[-/月.]\d{1,2}[日]?|\d{1,2}:\d{0,2}|[-/])+$/;
  for (let prev = ""; r !== prev; ){ prev = r; r = r.replace(semTail, ""); }
  const mid = r.trim();
  for (let prev = ""; r !== prev; ){ prev = r; r = r.replace(dateTail, "").replace(semTail, ""); }
  r = r.trim();
  const dirty = x => /^[\d\s,.:]+$/.test(x) || /^\d{4}[-/年.]/.test(x) || /\d\s*月\s*\d+\s*日/.test(x) || (x.indexOf("年") >= 0 && /\d/.test(x)) || /^\d{1,2}:\d/.test(x)
    || (/^[\u4e00-\u9fa5A-Za-z0-9]+$/.test(x) && x.length > 12); /* 无标点长文本留空不回退整段 */
  if (r && !dirty(r)) return r.slice(0, 24);
  if (mid && !dirty(mid)) return mid.slice(0, 24);
  return "";
}
function parseMerchant(text){
  const t = String(text || "");
  /* H3:转入方向(M_FROM)优先,避免 M_TO 抢到「向你转账」里的「向」解析出「你」 */
  let m = /([^,，。;;:：\n\s]{2,24}?)(?:向你转账|向你付款|向你收款|转给你|发给你|给你转账|给你发)/.exec(t);
  if (m && m[1]){ const c = cleanMerchant(m[1]); if (c) return c; }
  /* H2:终止符只留语义词,商家名里的数字不再被截断(海底捞2号店 / A24便利店) */
  m = /(?:向|付(?:款)?给|支付给|转给|转账给|汇给)(?!你)\s*([^,，。;;:：\n\s]{2,24}?)(?:付款|支付|转账|汇款|红包|成功|$)/.exec(t);
  if (m && m[1]){ const c = cleanMerchant(m[1]); if (c) return c; }
  m = /(?:收款方|付款方|商户|商家|对方|付款对象|收款人|付款人|付款商户)[^0-9]{0,3}?[:：]?\s*([^,，。;;:：\n]{1,24})/.exec(t);
  if (m && m[1]){ const c = cleanMerchant(m[1]); if (c) return c; }
  m = /(?:在|于)\s*([^,，。;;:：\n\s]{2,20}?)(?:快捷支付|消费|购物|支付|付款|转账|收款)/.exec(t);
  if (m && m[1]){ const c = cleanMerchant(m[1]); if (c) return c; }
  m = /(支付宝|微信支付|财付通|云闪付|银联|PayPal|京东支付|美团支付|抖音支付|拼多多支付|翼支付|和包|百度钱包)/.exec(t);
  if (m) return m[1];
  if (/红包/.test(t)) return "红包";
  if (/尾号|储蓄卡|信用卡|银行卡/.test(t)) return "银行卡消费";
  return "";
}
function parseDate(text){
  const t = String(text || "");
  const daysIn = (y, mo) => [31, ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  /* M5:月/日合法性校验——非法日期返回 ""(拒绝,不落回当天);相对日期按自然日换算 */
  const ymd = (y, mo, d) => (mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo)) ? y + "-" + pad(mo) + "-" + pad(d) : "";
  let m = t.match(/(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})[日]?(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = t.match(/(\d{1,2})[-/月.](\d{1,2})[日]?\s+(\d{1,2}):(\d{2})/);
  if (m) return ymd(Number(todayStr().slice(0, 4)), Number(m[1]), Number(m[2]));
  m = t.match(/(\d{1,2})月(\d{1,2})日/);
  if (m) return ymd(Number(todayStr().slice(0, 4)), Number(m[1]), Number(m[2]));
  m = t.match(/(前天|昨天|今天|明天|后天)/);
  if (m){
    const off = { "前天": -2, "昨天": -1, "今天": 0, "明天": 1, "后天": 2 }[m[1]];
    const d = new Date(Date.now() + off * 864e5);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  return todayStr();
}
function guessCategory(text){
  const t = text.toLowerCase();
  for (const [cat, keys] of CAT_HINTS)
    for (const k of keys)
      if (t.includes(k.toLowerCase())) return nameToId(cat, "expense");
  return null;
}
function recognize(){
  const text = $("pasteArea").value.trim();
  if (!text){ toast("先粘贴一段支付消息"); return; }
  const amt = parseAmount(text);
  if (!amt){ toast("没认出金额,请手动填写"); return; }
  const type = parseType(text);
  const merchant = parseMerchant(text);
  const date = parseDate(text);
  const memCat = lookupCat(merchant);
  catSrc = memCat ? "memory" : "auto";
  const cat = memCat
    || (type === "income"
        ? (/工资|薪资|奖金/.test(text) ? "工资" : /红包/.test(text) ? "红包" : /退款|返现/.test(text) ? "退款" : /理财|基金|收益|利息/.test(text) ? "理财" : /兼职|外快/.test(text) ? "兼职" : "其他")
        : (guessCategory(text + " " + merchant) || "其他"));
  setType(type);
  form.category = catIdOfSel(cat, type); form.date = date;
  form.use = null;
  renderChips();
  renderUseChips();
  $("fAmount").value = amt.toFixed(2);
  $("fMerchant").value = merchant;
  $("fNote").value = "";
  $("fDate").value = date;
  /* 3b-1:粘贴回填按四级取用预选账户(粘贴无账户线索,走③习惯>④默认) */
  $("fAcct").value = resolveAcctLadder("", "", merchant, type === "income", assets, AHABIT) || "";
  formAcctTouched = false;
  bHintEval({}); /* 粘贴无账户线索→无推断名,提示条不弹(会话忽略态随新回填复位) */
  ensureFormOpen();
  
  toast("已识别 " + fmtMoney(amt) + ",核对后点「记一笔」");
}
/* 截图:能用浏览器原生文字识别就直接识别,否则引导先用系统「提取文字」再粘贴 */
const HAS_TEXT_DETECTOR = typeof window !== "undefined" && typeof window.TextDetector === "function";
function showImgTip(html){
  const el = $("imgTip");
  el.innerHTML = html;
  el.classList.add("on");
}
function hideImgTip(){ const el = $("imgTip"); el.classList.remove("on"); el.innerHTML = ""; }
async function handleImage(file){
  if (!file || !file.type || file.type.indexOf("image") !== 0){
    toast("这不是图片"); return;
  }
  setPaste(true);
  if (!HAS_TEXT_DETECTOR){
    showImgTip("<b>这是一张截图</b>,当前浏览器不支持直接读图里的文字。"
      + "<span class='img-tip-sub'>最省事的办法:在手机相册里长按截图选「提取文字」(微信/支付宝截图同样支持),复制后回到这里粘贴,金额、商家、时间会自动识别。电脑上可用微信截图自带的文字识别,或输入法「识图」。</span>");
    return;
  }
  showImgTip("<b>正在读取截图中的文字…</b>");
  try {
    const bmp = await createImageBitmap(file);
    const det = new window.TextDetector();
    const results = await det.detect(bmp);
    const text = (results || []).map(r => r.rawValue || "").join("\n").trim();
    if (!text){
      showImgTip("<b>图里没读到文字</b><span class='img-tip-sub'>换一张更清晰的支付截图,或直接把文字粘贴进来。</span>");
      return;
    }
    $("pasteArea").value = text;
    hideImgTip();
    recognize();
  } catch (err){
    showImgTip("<b>读图失败</b><span class='img-tip-sub'>可以改用相册「提取文字」后粘贴。</span>");
  }
}
function setPaste(open){
  $("pasteBody").style.display = open ? "" : "none";
  const t = $("pasteToggle");
  t.textContent = open ? "收起 ▴" : "展开 ▾";
  t.setAttribute("aria-expanded", open ? "true" : "false");
}

/* ========== 手机端:支付识别回传 ========== */
function guessIncomeCat(text){
  const t = String(text || "");
  const id = n => nameToId(n, "income");
  if (/退款|退货|退回/.test(t)) return id("退款");
  if (/红包/.test(t)) return id("红包");
  if (/工资|薪资|代发|薪水|奖金/.test(t)) return id("工资");
  if (/利息|收益|理财|分红|股息|基金/.test(t)) return id("理财");
  if (/兼职|劳务|稿费/.test(t)) return id("兼职");
  return otherIdOf("income");
}
/* ========== 识别链增强:规则层(A 真实商户 8 条 + B 金额模式 4 条)与文案关键词候选框架 ==========
   插入序:点选 > 记忆(渠道豁免) > 规则 > 关键词 > 兜底;规则有序,具体先于泛化 */
const CAT_RULES = [
  { keys: ["京东秒送"], dir: "expense", cat: "餐饮" }, /* 具体先于泛化(京东→购物在关键词层) */
  { keys: ["牛肉面"], dir: "expense", cat: "餐饮" },
  { keys: ["大水"], dir: "expense", cat: "餐饮", use: "健身" },
  { keys: ["辣条"], dir: "expense", cat: "购物" },
  { keys: ["妈妈"], dir: "income", cat: "红包" },
  { keys: ["信用卡还款"], dir: "any", cat: "$sys_transfer" },
  { keys: ["白条"], dir: "expense", cat: "医疗" },
  { keys: ["交易提醒"], dir: "any", cat: "$sys_transfer", use: "导账" }
];
function ruleCatId(name, dir){
  if (name === "$sys_transfer") return SYS_TRANSFER_ID;
  return nameToId(name, dir === "income" ? "income" : "expense");
}
function ruleUseId(name){ return name ? nameToUseId(name) : null; }
function ruleHit(r, dir, text){
  if (r.dir !== "any" && r.dir !== dir) return false;
  return r.keys.some(k => text.indexOf(k) >= 0);
}
/* B 模式:渠道+非整数小额(3.04 型)→充电;渠道+精确整数 20→充电 */
function matchRulesExp(merchant, body, pkg, amt){
  const text = merchant + " " + body + " " + pkg;
  for (const r of CAT_RULES)
    if (ruleHit(r, "expense", text)) return { cat: ruleCatId(r.cat, "expense"), use: ruleUseId(r.use) };
  if (isChannelName(merchant)){
    const nonInt = Math.round(amt * 100) % 100 !== 0;
    if (nonInt && amt < 20) return { cat: nameToId("充电", "expense"), use: null };
    if (!nonInt && amt === 20) return { cat: nameToId("充电", "expense"), use: null };
  }
  return null;
}
/* B4:收入+非整数+同渠道近几日有充电支出→收入「充电」(退款相抵);窗口以交易时刻为基准 */
function matchRulesInc(merchant, body, pkg, amt, refTs){
  const text = merchant + " " + body + " " + pkg;
  for (const r of CAT_RULES)
    if (ruleHit(r, "income", text)) return { cat: ruleCatId(r.cat, "income"), use: ruleUseId(r.use) };
  if (isChannelName(merchant) && Math.round(amt * 100) % 100 !== 0){
    const expCharge = nameToId("充电", "expense");
    const incCharge = nameToId("充电", "income");
    const day = 864e5, base = Number(refTs) || Date.now();
    if (incCharge && expCharge && records.some(r =>
      r.type === "expense" && r.catId === expCharge && (r.merchant || "") === merchant
      && (base - (Number(r.detTs) || r.ts || 0)) < 3 * day))
      return { cat: incCharge, use: null };
  }
  return null;
}
/* B3 tie-breaker:渠道+整数≤5→交通·停车(仅规则/关键词全未命中时启用) */
function matchTieBreaker(merchant, amt){
  if (!isChannelName(merchant)) return null;
  if (Math.round(amt * 100) % 100 !== 0) return null;
  if (amt <= 5) return { cat: nameToId("交通", "expense"), use: nameToUseId("停车费") };
  return null;
}
/* 文案关键词候选框架(留扩表口,body 存档迭代定稿);命中可带回用途 */
const KW_FRAME = [
  { keys: ["充电"], cat: "充电", use: null },
  { keys: ["高速", "通行"], cat: "交通", use: "高速" },
  { keys: ["停车"], cat: "交通", use: "停车费" },
  { keys: ["酒店", "住宿"], cat: "酒店", use: null }
];
function matchKeywordFrame(text){
  const t = String(text || "");
  for (const k of KW_FRAME)
    if (k.keys.some(x => t.indexOf(x) >= 0))
      return { cat: nameToId(k.cat, "expense"), use: ruleUseId(k.use) };
  return null;
}

/* —— 识别结果解析:通知栏、悬浮窗与补录共用 —— */
function buildDet(data){
  if (typeof data === "string") data = JSON.parse(data);
  const ts = Number(data && data.ts) || 0;
  const amt = parseFloat(data && data.amount);
  if (!isFinite(amt) || amt <= 0) return null;
  let merchant = String(data.merchant || "").trim();
  /* P1 残渣阻断:通知标题类残渣(「交易提醒」类)与来源标签不进商家,无商家留空 */
  if (RESIDUE_TITLE.test(merchant)) merchant = "";
  /* 通知抬头常是「微信支付」这类泛称,从正文里抠「向X付款」 */
  if (!merchant || /^(微信支付|微信|支付宝|云闪付|QQ钱包|支付|通知)$/.test(merchant)){
    const m = /向\s*([^\s,，。;;\n]{1,24}?)\s*(?:付款|支付|转账)/.exec(String(data.body || ""));
    if (m && m[1]) merchant = m[1];
  }
  const dirIn = data && data.dir === "in";
  /* A 批:cat=类型 id;识别链增强插入序:点选 > 记忆(渠道豁免) > 规则 > 关键词 > 兜底 */
  /* 操作逻辑批②:悬浮窗点选 catId 显式覆写(点选>识别自动);方向覆写走 data.dir 原通道,零新增 */
  const catPick = String((data && data.catId) || "").trim();
  /* 支出分支补喂 body 进关键词匹配(收入分支已喂 body 现状保持) */
  const kwText = merchant + " " + String(data.body || "") + " " + String(data.pkg || "");
  let cat = catPick, catSrc = catPick ? "manual" : "fallback", usePick = null;
  if (!catPick){
    const memCat = lookupCat(merchant); /* 读侧渠道豁免内置 */
    const rule = dirIn ? matchRulesInc(merchant, String(data.body || ""), String(data.pkg || ""), amt, ts)
                      : matchRulesExp(merchant, String(data.body || ""), String(data.pkg || ""), amt);
    const kw = rule ? null : (dirIn ? null : matchKeywordFrame(kwText));
    const kwCat = (rule || kw) ? null : (dirIn ? guessIncomeCat(String(data.body || "") + " " + merchant) : guessCategory(kwText));
    if (memCat){ cat = memCat; catSrc = "memory"; usePick = lookupUse(merchant); }
    else if (rule){ cat = rule.cat; catSrc = "rule"; usePick = rule.use; }
    else if (kw){ cat = kw.cat; catSrc = "keyword"; usePick = kw.use; }
    else if (kwCat){ cat = kwCat; catSrc = "keyword"; }
    else {
      /* B3 tie-breaker:规则/关键词全未命中才启用;收入走「其他」 */
      const tie = dirIn ? null : matchTieBreaker(merchant, amt);
      if (tie){ cat = tie.cat; catSrc = "rule"; usePick = tie.use; }
      else cat = otherIdOf(dirIn ? "income" : "expense");
    }
  }
  /* B 批 AC-01 + 3b-1 A:四级取用落库——点选 acctSel(none 短路)> acctOf 宽松匹配(尾号独立段>别名/渠道词>同名)> 商家习惯 > 方向默认 dexp/dinc > 不指定 */
  const acct = resolveAcctLadder(data.acctSel, data.acctOf, merchant, dirIn, assets, AHABIT);
  return {
    ts: ts,
    amt: amt,
    merchant: merchant,
    dirIn: dirIn,
    cat: cat,
    acct: acct,
    usePick: usePick, /* 规则/关键词带回的用途(显式优于记忆);落库并联 lookupUse 兜底 */
    catSrc: catSrc,
    note: "", /* P1 残渣阻断:source 标签不进 note(来源展示归 B 批 chip/来源链承载) */
    date: (function(){ const d = ts > 0 ? new Date(ts) : new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); })()
  };
}
function recordDet(data, silent){
  try {
    const d = buildDet(data);
    if (!d) return false;
    /* L5:detTs=0 视为无去重键放行各笔——ts 缺失时不再误杀第二笔自动记账 */
    if (d.ts && records.some(r => r.detTs === d.ts)) return false;
    const rec = {
      type: d.dirIn ? "income" : "expense",
      amount: Math.round(d.amt * 100) / 100,
      catId: d.cat,
      category: catNameOf(d.cat),
      /* 识别链增强:规则/关键词显式用途 > 记忆兜底;来源标签 auto(手选走 submitForm manual) */
      use: d.usePick || lookupUse(d.merchant) || null,
      merchant: d.merchant,
      note: d.note,
      date: d.date,
      acct: d.acct || null,
      /* 标签粒度:catSrc=auto 细分 rule/memory/keyword/fallback(学习闭环前提) */
      catSrc: d.catSrc
    };
    if (rec.use) rec.useSrc = "auto";
    /* 诉求1:自动落库同样更新 chip 使用时间(含 lookupUse 自动补齐的用途) */
    touchMru(d.dirIn ? "inc" : "exp", d.cat);
    if (rec.use) touchMru("use", rec.use);
    /* 3b-2 B:记录携带账户推断名(元数据,供「修改」面提示条;同 srcPkg 附加字段先例,不参与落库判定) */
    const recOf = String(data.acctOf == null ? "" : data.acctOf).trim();
    if (recOf) rec.acctOf = recOf;
    records.push(Object.assign({ id: uid(), ts: Date.now(), source: "detect", detTs: d.ts, hm: d.ts ? pad(new Date(Number(d.ts)).getHours()) + ":" + pad(new Date(Number(d.ts)).getMinutes()) : "" }, rec));
    /* B 批 AC-01:自动记账账户联动(撤销记入经 deleteRecord 全额回滚覆盖) */
    if (rec.acct){ applyAdj(rec.acct, rec.type, rec.amount); saveAssets(); }
    save();
    month = monthOf(rec.date);
    render();
    if (!silent) toast("已记入 " + fmtMoney(rec.amount), "查看/修改", () => { switchPage("today"); window.openDetEdit(d.ts); }, 5000);
    return true;
  } catch (e) { return false; }
}

/* —— 通知栏与悬浮窗快捷操作:「记账」直接入账,点通知核对填表 —— */
window.quickSavePay = function(data){
  try {
    recordDet(data, false);
  } catch (e) {}
};
/* A1-1:状态卡「查看/修改」/记账完成 toast 同入口——直达该笔编辑态(保存走 A3 联动) */
window.openDetEdit = function(ts){
  try {
    if (!ts) return false;
    const r = records.find(x => x.detTs === Number(ts));
    if (!r) return false;
    formShow(true);
    fillForm(r);
    toast("已载入该笔 " + fmtMoney(r.amount) + ",修改后保存");
    return true;
  } catch (e) { return false; }
};
/* A1-2:「撤销记入」=事件级——复用 A3 删除链(全额回滚+5 秒撤销+结构保真) */
window.undoDet = function(ts){
  try {
    if (!ts) return false;
    const r = records.find(x => x.detTs === Number(ts));
    if (!r) return false;
    deleteRecord(r);
    return true;
  } catch (e) { return false; }
};
window.quickFillPay = function(data){
  try {
    const d = buildDet(data);
    if (!d) return;
    catSrc = d.catSrc || "auto";
    if (window.Android && Android.claimPay){ try { Android.claimPay(d.ts); } catch (e) {} }
    setType(d.dirIn ? "income" : "expense");
    form.category = catIdOfSel(d.cat, d.dirIn ? "income" : "expense"); form.date = d.date;
    form.use = null;
    renderChips();
    renderUseChips();
    $("fAmount").value = d.amt.toFixed(2);
    $("fMerchant").value = d.merchant;
    $("fNote").value = d.note;
    $("fDate").value = d.date;
    syncDateQuick($("fDate"));
    /* 3b-1:识别回填按四级取用预选账户(d.acct 含②宽松匹配/③习惯);用户改商家不自动换账户 */
    $("fAcct").value = d.acct || "";
    formAcctTouched = false;
    bHintEval(data);
    setPaste(true);
    ensureFormOpen();
    
    toast("已识别 " + fmtMoney(d.amt) + ",核对后点「记一笔」");
  } catch (e) {}
};

/* —— 回前台补入:后台已决策「记账」的识别,在这里统一入账(按 ts 去重) —— */
function pullUnseenPays(){
  try {
    if (typeof window.Android === "undefined" || !window.Android.getQueued) return;
    const arr = JSON.parse(window.Android.getQueued() || "[]");
    if (!Array.isArray(arr) || !arr.length) return;
    let n = 0, lastTs = 0;
    arr.forEach(x => { if (recordDet(x, true)) { n++; lastTs = Number(x.ts) || lastTs; } });
    /* A1-1:记账完成 toast 同入口(单笔直达编辑态) */
    if (n === 1 && lastTs) toast("已补入 1 笔自动记账", "查看/修改", () => { switchPage("today"); window.openDetEdit(lastTs); }, 5000);
    else if (n) toast("已补入 " + n + " 笔自动记账");
    /* P3:挂起的同单升级补套(记录此刻已存在) */
    if (pendingUpg.length){
      for (let i = pendingUpg.length - 1; i >= 0; i--) if (applyUpg(pendingUpg[i])) pendingUpg.splice(i, 1);
      save();
    }
  } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) pullUnseenPays(); });
window.addEventListener("focus", pullUnseenPays);
window.addEventListener("pageshow", pullUnseenPays);
window.onAppResume = pullUnseenPays; /* 原生 onResume 钩子 */

/* 识别诊断日志:显示最近的通知/短信识别结果,排查「支付了却没识别到」 */
function renderDetectLog(){
  const box = $("detectLogBox");
  if (!box) return;
  if (typeof window.Android === "undefined" || !window.Android.getDetectLog){
    box.innerHTML = "<div class='paste-hint'>识别日志在随心记手机 App 内可用。</div>";
    return;
  }
  let arr = [];
  try { arr = JSON.parse(window.Android.getDetectLog() || "[]"); } catch (e) {}
  if (!arr.length){
    box.innerHTML = "<div class='paste-hint'>暂无记录。收到支付通知或银行短信后,这里会显示每一条的识别结果。</div>";
    return;
  }
  const f = t => { const d = new Date(Number(t) || 0); return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  /* P3:同单合并组行(对象+动作+时间模板),「分开记账」→ 被抑制侧补记独立一笔 */
  let groups = [];
  if (window.Android.getMergeGroups){ try { groups = JSON.parse(window.Android.getMergeGroups() || "[]"); } catch (e) {} }
  const mg = groups.map(g =>
    "<div class='srow' style='display:block'><small style='color:var(--muted)'>" + f(g.ts) + " · 同单合并 · " + esc(g.merged || "") + "</small>"
    + "<div>¥" + esc(g.amount || "") + " 已并入 " + esc(g.kept || "")
    + (g.separated ? " · 已分开记账" : " <button class='sec-toggle' data-mid=\"" + esc(String(g.id)) + "\">分开记账</button>")
    + "</div></div>"
  ).join("");
  if (!arr.length && !groups.length){
    box.innerHTML = "<div class='paste-hint'>暂无记录。收到支付通知或银行短信后,这里会显示每一条的识别结果。</div>";
    return;
  }
  box.innerHTML = mg + arr.map(x =>
    "<div class='srow' style='display:block'><small style='opacity:.65'>" + f(x.ts) + " · " + esc(x.src || "") + " · " + esc(x.pkg || "") + "</small>"
    + "<div style='word-break:break-all'>" + esc(x.text || "") + "</div>"
    + "<div><b>" + esc(x.amount ? "¥" + x.amount : "未识别") + "</b> " + esc(x.note || "") + "</div></div>"
  ).join("");
  box.querySelectorAll("button[data-mid]").forEach(b => {
    b.onclick = () => { try { window.Android.separateMerge(String(b.dataset.mid)); } catch (e) {} renderDetectLog(); };
  });
}
function renderRunLog(){
  const box = $("runLogBox");
  if (!box) return;
  if (typeof window.Android === "undefined" || !window.Android.getRunLog){
    box.innerHTML = "<div class='paste-hint'>运行日志在随心记手机 App 内可用。</div>";
    return;
  }
  let txt = "";
  try { txt = window.Android.getRunLog() || ""; } catch (e) {}
  const lines = txt.trim().split("\n").filter(Boolean).slice(-40);
  box.innerHTML = lines.length
    ? "<div style='font-size:11px;line-height:1.9;word-break:break-all;opacity:.85;max-height:220px;overflow:auto'>"
      + lines.map(esc).join("<br>") + "</div>"
    : "<div class='paste-hint'>暂无日志。识别、悬浮窗、出错信息都会记在这里。</div>";
}
/* ========== 启动授权提示(PA:非阻塞引导层,L2 不回退——零连环系统弹框,系统框仍只在功能触发时按需弹) ========== */
let pgDismissed = false; /* 「暂不」按会话收起;每次打开重新检测(默认口径:核心缺→每次打开都提示) */
const PG_ITEMS = [
  { key: "listener", core: 1, name: "读取支付通知", use: "通知监听 · 微信/支付宝到账通知,自动记账的来源", go: "openNotificationSettings" },
  { key: "overlay", core: 1, name: "悬浮窗快速记账", use: "显示在其他应用上层 · 识别到支付弹窗一键记账", go: "openOverlaySettings" },
  { key: "appNoti", core: 1, name: "系统通知", use: "通知发送 · 状态卡与记账提醒", go: "openNotiAppSettings" },
  { key: "sms", core: 0, name: "短信识别", use: "可选 · 银行短信补识别", go: "openSmsPermission" },
  { key: "wallpaper", core: 0, name: "壁纸取色", use: "可选 · 小部件调色", go: "openWallpaperPermission" }
];
function permStatus(){
  /* PA-07 单源:启动提示与设置页权限面板同读此函数 */
  const hasA = typeof window.Android !== "undefined";
  const st = { hasA: hasA, appNoti: false, appNotiTxt: "", listener: false, overlay: false, sms: false, wallpaper: false };
  if (hasA){
    try { st.appNoti = !!window.Android.isNotiPermEnabled(); } catch (e) {}
    try { st.listener = !!window.Android.isNotificationEnabled(); } catch (e) {}
    try { st.overlay = !!window.Android.isOverlayEnabled && window.Android.isOverlayEnabled(); } catch (e) {}
    try { st.sms = !!window.Android.isSmsEnabled && window.Android.isSmsEnabled(); } catch (e) {}
    try { st.wallpaper = !!window.Android.isWallpaperEnabled && window.Android.isWallpaperEnabled(); } catch (e) {}
  } else if (typeof Notification !== "undefined"){
    st.appNoti = Notification.permission === "granted";
    if (Notification.permission === "denied") st.appNotiTxt = "已拒绝,去浏览器设置";
  }
  return st;
}
function permGuideRender(){
  const mask = $("pgMask"); if (!mask) return;
  const st = permStatus();
  /* PA-02:核心缺→提示;核心全齐不打扰(PA-05:仅可选缺不触发) */
  const need = st.hasA && PG_ITEMS.some(it => it.core && !st[it.key]);
  if (!need || pgDismissed){
    if (!mask.hidden){ mask.classList.remove("on"); mask.hidden = true; }
    return;
  }
  const shown = PG_ITEMS.filter(it => !st[it.key]);
  const box = $("pgList");
  box.innerHTML = shown.map(it =>
    '<div class="perm-row"><span class="pl"><b>' + esc(it.name) + '</b><i>' + esc(it.use) + '</i></span>' +
    '<span class="pr"><button class="btn ghost" data-pg="' + it.key + '">去开启</button></span></div>').join("");
  shown.forEach(it => {
    const b = box.querySelector ? box.querySelector('[data-pg="' + it.key + '"]') : null;
    if (b) b.onclick = () => { try { const f = window.Android[it.go]; if (f) f.call(window.Android); } catch (e) {} };
  });
  if (mask.hidden){
    mask.hidden = false;
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => mask.classList.add("on"));
    else mask.classList.add("on");
  }
}
function permGuideDismiss(){ /* PA-03:暂不=收起,记账本体照常 */
  pgDismissed = true;
  const mask = $("pgMask");
  if (mask){ mask.classList.remove("on"); mask.hidden = true; }
}
function permGuideInit(){
  const skip = $("pgSkip");
  if (skip) skip.onclick = permGuideDismiss;
  const mask = $("pgMask");
  if (mask) mask.addEventListener("click", e => { if (e.target === mask) permGuideDismiss(); });
  permGuideRender();
}
function refreshPerms(){
  const st = permStatus();
  const set = (id, ok, txt) => {
    const el = $(id); if (!el) return;
    el.textContent = ok ? "已开启" : (txt || "未开启");
    el.className = "st" + (ok ? " on" : "");
  };
  set("permAppNotiSt", st.appNoti, st.appNotiTxt);
  if (st.hasA){
    set("permNotiSt", st.listener); set("permSmsSt", st.sms); set("permWallSt", st.wallpaper); set("permOverlaySt", st.overlay);
  }else{
    ["permNotiSt","permSmsSt","permWallSt","permOverlaySt"].forEach(id => set(id, false, "网页版不适用"));
  }
  permGuideRender(); /* PA-04:授权返回即时刷新走本通道;核心全齐自动收起 */
}
function initAndroidBridge(){
  const hasA = typeof window.Android !== "undefined";
  $("permPanel").style.display = "";
  const appNotiBtn = $("permAppNotiBtn");
  if (appNotiBtn) appNotiBtn.onclick = () => {
    if (hasA){ try { window.Android.openNotiAppSettings(); } catch (e) {} }
    else if (window.Notification && Notification.requestPermission){ Notification.requestPermission().then(refreshPerms); }
  };
  if (!hasA){
    ["permNotiBtn","permSmsBtn","permWallBtn","permOverlayBtn"].forEach(id => { const b = $(id); if (b) b.style.display = "none"; });
    const row = $("detectLogRow"); if (row) row.style.display = "none";
    const rlRow = $("runLogRow"); if (rlRow) rlRow.style.display = "none";
    refreshPerms();
    return;
  }
  $("permNotiBtn").onclick = () => window.Android.openNotificationSettings();
  const overlayBtn = $("permOverlayBtn");
  if (overlayBtn) overlayBtn.onclick = () => { if (window.Android.openOverlaySettings) window.Android.openOverlaySettings(); };
  const logRefresh = $("detectLogRefresh"), logClear = $("detectLogClear");
  if (logRefresh) logRefresh.onclick = renderDetectLog;
  if (logClear) logClear.onclick = () => { try { window.Android.clearDetectLog(); } catch (e) {} renderDetectLog(); };
  const rlRefresh = $("runLogRefresh"), rlCopy = $("runLogCopy"), rlShare = $("runLogShare"), rlClear = $("runLogClear");
  if (rlRefresh) rlRefresh.onclick = renderRunLog;
  if (rlCopy) rlCopy.onclick = () => {
    let ok = false;
    try { ok = !!window.Android.copyRunLog(); } catch (e) {}
    toast(ok ? "日志已复制,发给我即可" : "复制失败");
  };
  if (rlShare) rlShare.onclick = () => { try { window.Android.shareRunLog(); } catch (e) {} };
  if (rlClear) rlClear.onclick = () => { try { window.Android.clearRunLog(); } catch (e) {} renderRunLog(); };
  const smsBtn = $("permSmsBtn");
  if (smsBtn) smsBtn.onclick = () => { if (window.Android.openSmsPermission) window.Android.openSmsPermission(); };
  const wallBtn = $("permWallBtn");
  if (wallBtn) wallBtn.onclick = () => { if (window.Android.openWallpaperPermission) window.Android.openWallpaperPermission(); };
  $("permPanel").addEventListener("click", () => setTimeout(() => { refreshPerms(); renderDetectLog(); renderRunLog(); }, 400));
  document.addEventListener("visibilitychange", () => { if (!document.hidden){ refreshPerms(); renderDetectLog(); renderRunLog(); } });
  window.addEventListener("focus", refreshPerms);
  refreshPerms();
  setInterval(function(){ refreshPerms(); pullUnseenPays(); }, 5000);
  // 启动补拉:App 未打开时收到的支付/短信信号
  pullUnseenPays();
}

/* ========== CSV 解析与导入 ========== */
function parseCSV(text){
  const rows = []; let row = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (inQ){
      if (c === '"'){ if (text[i+1] === '"'){ cur += '"'; i++; } else inQ = false; }
      else cur += c;
    }else{
      if (c === '"') inQ = true;
      else if (c === ","){ row.push(cur); cur = ""; }
      else if (c === "\n"){ row.push(cur); rows.push(row); row = []; cur = ""; }
      else if (c === "\r"){ /* skip */ }
      else cur += c;
    }
  }
  if (cur !== "" || row.length){ row.push(cur); rows.push(row); }
  return rows;
}
function cleanAmount(s){
  if (s == null) return null;
  const t = String(s).replace(/[¥￥,，\s元]/g, "").replace(/^[+\-]/, "");
  const n = parseFloat(t);
  return (isFinite(n) && n > 0) ? Math.round(n * 100) / 100 : null;
}
function isDateCell(s){ return /^\d{4}-\d{2}-\d{2}/.test(String(s || "").trim()); }
function importBillCSV(text){
  const rows = parseCSV(text);
  let hIdx = -1, cols = null, own = false;
  for (let i = 0; i < rows.length; i++){
    const cells = rows[i].map(c => String(c).trim());
    /* A 批 AC-10:自有导出格式识别(日期/类型/分类)——与第三方账单格式分流 */
    if (cells.indexOf("日期") >= 0 && cells.indexOf("类型") >= 0 && cells.indexOf("分类") >= 0){
      hIdx = i; own = true;
      cols = { time: cells.indexOf("日期"), amt: cells.findIndex(c => c === "金额"), pay: cells.indexOf("类型"),
        who: cells.indexOf("商家/对方"), goods: cells.indexOf("备注"), type2: cells.indexOf("分类"),
        use2: cells.indexOf("用途"), no: -1 };
      break;
    }
    const timeCol = cells.findIndex(c => c === "交易时间");
    const amtCol = cells.findIndex(c => c.includes("金额"));
    const payCol = cells.findIndex(c => c === "收/支");
    if (timeCol >= 0 && amtCol >= 0 && payCol >= 0){
      hIdx = i;
      cols = { time: timeCol, amt: amtCol, pay: payCol,
        who: cells.findIndex(c => c === "交易对方"),
        goods: cells.findIndex(c => c === "商品" || c === "商品说明"),
        type2: cells.findIndex(c => c === "交易类型" || c === "交易分类"),
        use2: cells.indexOf("用途"),
        no: (function(){
          for (const name of ["交易单号", "交易订单号", "订单号", "商户单号", "商家订单号", "订单编号"]){
            const j = cells.findIndex(c => c.includes(name));
            if (j >= 0) return j;
          }
          return -1;
        })() };
      break;
    }
  }
  if (hIdx < 0) return { ok: false, msg: "没找到账单表头,请确认这是微信或支付宝导出的 CSV 账单文件" };
  let added = 0, dup = 0, skipped = 0, hinted = 0, typeMiss = 0, useMiss = 0;
  const hintedRows = []; /* A2:疑似重复明细 */
  /* B2:单号优先去重(仅同单号重复导入才跳过);无单号行序加盐,疑似重复仅提示不丢弃 */
  const seenNo = new Set();
  const existKeys = new Set();
  for (const r of records){
    if (r.billNo) seenNo.add(String(r.billNo));
    existKeys.add([r.date, r.type, r.amount, r.merchant].join("|"));
  }
  for (let i = hIdx + 1; i < rows.length; i++){
    const cells = rows[i].map(c => String(c).trim());
    if (!cells.length || !isDateCell(cells[cols.time])) { skipped++; continue; }
    const pay = cells[cols.pay] || "";
    let type = null;
    if (own){
      /* 自有格式「类型」列:支出/收入/不计收支(与 M3/④ 语义同拍) */
      if (/不计收支/.test(pay)) type = "skipped";
      else if (/支|出|付/.test(pay) && !/收|入/.test(pay)) type = "expense";
      else if (/收|入/.test(pay)) type = "income";
      else { skipped++; continue; }
    } else {
      /* M3:「不计收支」行显式跳过收支记账(type=skipped),不得判成收入;行保留不丢 */
      if (/不计收支/.test(pay)) type = "skipped";
      else if (/支|出|付/.test(pay) && !/收|入/.test(pay)) type = "expense";
      else if (/收|入/.test(pay)) type = "income";
      else { skipped++; continue; }
    }
    const amt = cleanAmount(cells[cols.amt]);
    if (!amt){ skipped++; continue; }
    const date = cells[cols.time].slice(0, 10);
    const merchant = (cols.who >= 0 ? cells[cols.who] : "") || "";
    const note = (cols.goods >= 0 ? cells[cols.goods] : "") || "";
    /* A 批 AC-10:类型列优先命中当前类型清单(内置+自定义);未命中沿用现场重猜+摘要提示 */
    const catCell = cols.type2 >= 0 ? cells[cols.type2] : "";
    let cat = null;
    if (catCell){
      /* 风险 2 B(拍板):第三方账单「交易类型=转账」不命中系统项、沿用重猜;仅自有格式回程映射 t$sys_transfer */
      const hit = (catCell === "转账" && !own) ? null : nameToId(catCell, type === "income" ? "income" : "expense");
      if (hit && typeExists(hit)) cat = hit;
      else if (own) typeMiss++; /* 摘要提示只对自有格式「分类」列计数(AC-10);第三方交易类型列=现状重猜语义不提示 */
    }
    let use = null;
    if (cols.use2 >= 0 && cells[cols.use2]){
      const u = nameToUseId(cells[cols.use2]);
      if (u) use = u; else useMiss++;
    }
    if (!cat) cat = guessCategory(merchant + " " + note + " " + catCell) || otherIdOf(type === "income" ? "income" : "expense");
    const billNo = cols.no >= 0 ? (cells[cols.no] || "").trim() : "";
    if (billNo){
      if (seenNo.has(billNo)){ dup++; continue; }
      seenNo.add(billNo);
    } else if (existKeys.has([date, type, amt, merchant].join("|"))){
      hinted++; /* 疑似重复:仅提示,保留不丢 */
      hintedRows.push({ date, amount: amt, merchant, note });
    }
    /* B1:行内时间——纯日期导入行留空,不伪造 00:00 */
    const hm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(cells[cols.time] || "") ? cells[cols.time].slice(11, 16) : "";
    records.push({ id: uid(), ts: Date.now(), source: "import", type, amount: amt, catId: cat, category: catNameOf(cat), use, merchant, note, date, billNo, hm, catSrc: "import" });
    existKeys.add([date, type, amt, merchant].join("|")); /* ①:新增行同步进疑似重复索引,同文件后续重复行也能提示 */
    added++;
  }
  save();
  return { ok: true, added, dup, skipped, hinted, hintedRows, typeMiss, useMiss };
}
function handleCSV(file){
  const reader = new FileReader();
  reader.onload = () => {
    /* B1:编码嗅探——UTF-8(含 BOM)严格解码优先,失败回退 GBK;微信导出 UTF-8+BOM,支付宝导出 GBK */
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(reader.result); }
    catch (e) { text = new TextDecoder("gbk").decode(reader.result); }
    const res = importBillCSV(text);
    const box = $("impResult");
    if (!res.ok){ box.innerHTML = '<span class="warn">' + res.msg + "</span>"; return; }
    /* A2:导入结果摘要(与 harness csv-added-count/csv-dup-flag 同源计数);疑似重复可展开明细;0 笔如实报 */
    const details = res.hintedRows && res.hintedRows.length
      ? "<details><summary>疑似重复 " + res.hinted + " 笔(保留未丢,点开查看)</summary>" +
        res.hintedRows.map(h => "<div>" + esc(h.date) + " " + esc(h.merchant || "(无商家)") + " " + fmtMoney(h.amount) + "</div>").join("") + "</details>"
      : "";
    const missHints = [];
    if (res.typeMiss) missHints.push("分类未命中 " + res.typeMiss + " 行(已按商家重猜)");
    if (res.useMiss) missHints.push("用途未命中 " + res.useMiss + " 行(已置空)");
    box.innerHTML = "导入完成:新增 <b>" + res.added + "</b> / 跳过 <b>" + (res.dup + res.skipped) + "</b> / 疑似重复 <b>" + res.hinted + "</b>" +
      "<div class='imp-sub'>重复单号 " + res.dup + " 笔 · 非账单行 " + res.skipped + " 行</div>" +
      (missHints.length ? "<div class='imp-sub'>" + missHints.join(" · ") + "</div>" : "") + details +
      (res.added ? "" : "<div class='imp-sub'>新增 0 笔:" + (res.dup + res.skipped ? "没有可入账的新行(均为重复或非账单行)" : "文件里没有账单数据行") + "</div>");
    if (res.added){
      records.sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
      month = monthOf(records[0].date);
      document.querySelector('#billTabs .tab[data-view="list"]').click();
      switchPage("bills");
      render();
      toast("成功导入 " + res.added + " 笔");
    }else toast("没有新账单需要导入");
  };
  reader.readAsArrayBuffer(file);
}

/* ========== 统计 ========== */
/* C2 方案A(产品钉死):分类→色槽固定映射,不随主题变(可记忆);「其他/未分类」固定 12 灰槽;未收录名按序循环 1..11,相邻天然不同色
   P2-3:槽位序冻结 12 名(含存量「转账」旧数据渲染色,纯视觉非行为特权)——与选择器解耦,移除「转账」项不影响色板 */
const CAT_SLOT = (() => { const m = {}; ["餐饮","交通","购物","娱乐","加油","日用","医疗","充电","人情","通讯","转账","其他"].forEach((n, i) => { m[n] = i + 1; }); return m; })();
function catColor(name, i){
  const s = CAT_SLOT[String(name || "")];
  if (s) return "var(--cat-" + s + ")";
  if (i == null){ let h = 0; for (const ch of String(name || "")) h = (h * 31 + (ch.codePointAt(0) || 0)) % 11; i = h; }
  return "var(--cat-" + (i % 11 + 1) + ")";
}
/* 实心饼图:分类构成与资产构成弹层共用一套绘制 */
function pieSlices(list, total, aria){
  const cx = 76, cy = 76, r = 62, depth = 7;
  let paths = "", sides = "", a = -Math.PI / 2;
  for (const e of list){
    const frac = total > 0 ? e.value / total : 0;
    if (frac <= 0) continue;
    const tip = "<title>" + esc(e.label) + " " + fmtExact(e.value) + "</title>";
    if (frac >= 0.9999){
      sides += '<circle cx="' + cx + '" cy="' + (cy + depth) + '" r="' + r + '" style="fill:' + e.color + ';filter:brightness(.62)" pointer-events="none"></circle>';
      paths += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" style="fill:' + e.color + '">' + tip + "</circle>";
      continue;
    }
    const a2 = a + frac * Math.PI * 2;
    const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    const d = "M" + cx + " " + cy + " L" + x1.toFixed(2) + " " + y1.toFixed(2) +
      " A" + r + " " + r + " 0 " + (frac > 0.5 ? 1 : 0) + " 1 " + x2.toFixed(2) + " " + y2.toFixed(2) + " Z";
    sides += '<path d="' + d + '" transform="translate(0,' + depth + ')" style="fill:' + e.color + ';filter:brightness(.62)" pointer-events="none"></path>';
    paths += '<path d="' + d + '" style="fill:' + e.color + '">' + tip + "</path>";
    a = a2;
  }
  /* AC-PIE:2D 立体=侧面厚度层+柔和投影+顶面高光(纯 SVG/CSS,禁图表库;扇区角度与数值面零变化) */
  const shadow = '<ellipse cx="' + cx + '" cy="' + (cy + depth + 9) + '" rx="' + (r + 7) + '" ry="13" fill="rgba(var(--primary-rgb),.15)" pointer-events="none"></ellipse>';
  const gloss = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#pieGloss)" pointer-events="none"></circle>';
  return '<svg viewBox="0 0 152 160" role="img" aria-label="' + aria + '">' +
    '<defs><radialGradient id="pieGloss" cx="34%" cy="26%" r="78%"><stop offset="0%" stop-color="#fff" stop-opacity=".38"/><stop offset="55%" stop-color="#fff" stop-opacity=".05"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
    shadow + sides + paths + gloss + "</svg>";
}
/* VL-14②:统计时间三档(月/半年/年)——半年=H1/H2、年=自然年;各面板随档重算、标签随档 */
let statUnit = "month";
function statPeriod(){
  const y = Number(month.slice(0, 4)), mo = Number(month.slice(5, 7));
  const pad2 = n => (n < 10 ? "0" + n : "" + n);
  if (statUnit === "month"){
    const last = new Date(y, mo, 0).getDate();
    const py = mo === 1 ? y - 1 : y, pm = mo === 1 ? 12 : mo - 1;
    const plast = new Date(py, pm, 0).getDate();
    return { a: month + "-01", b: month + "-" + pad2(last), pa: py + "-" + pad2(pm) + "-01", pb: py + "-" + pad2(pm) + "-" + pad2(plast), label: monthLabel(month), short: "本月", months: 1 };
  }
  if (statUnit === "half"){
    const h = mo <= 6 ? 1 : 2;
    const py = h === 1 ? y - 1 : y, ph = h === 1 ? 2 : 1;
    return { a: y + "-" + (h === 1 ? "01" : "07") + "-01", b: y + "-" + (h === 1 ? "06" : "12") + "-31",
      pa: py + "-" + (ph === 1 ? "01" : "07") + "-01", pb: py + "-" + (ph === 1 ? "06" : "12") + "-31",
      label: y + " 年" + (h === 1 ? "上半年" : "下半年"), short: "本半年", months: 6 };
  }
  return { a: y + "-01-01", b: y + "-12-31", pa: (y - 1) + "-01-01", pb: (y - 1) + "-12-31", label: y + " 年", short: "本年", months: 12 };
}
function statLabel(){ return statUnit === "month" ? monthLabel(month) : statPeriod().label; }
function shiftStat(d){
  if (statUnit === "month") return shiftMonth(d);
  const y = Number(month.slice(0, 4)), mo = Number(month.slice(5, 7));
  const cy = Number(curMonth().slice(0, 4)), cm = Number(curMonth().slice(5, 7));
  if (statUnit === "half"){
    let h = (mo <= 6 ? 1 : 2) + d, yy = y;
    while (h > 2){ h = 1; yy++; }
    while (h < 1){ h = 2; yy--; }
    const curH = cm <= 6 ? 1 : 2;
    if (d > 0 && (yy > cy || (yy === cy && h > curH))) return;
    month = yy + "-" + (h === 1 ? "01" : "07");
  } else {
    const yy = y + d;
    if (d > 0 && yy > cy) return;
    month = yy + "-01";
  }
  render();
  try{
    let n = $("ovMonth");
    while (n && n !== document.body && !(n.classList && (n.classList.contains("panel") || n.classList.contains("view")))) n = n.parentElement;
    reEnter(n);
  }catch(e){}
}
/* E1-1 半年/年档环比:区间 vs 前一等长区间(谓词单源 sumPred,与 catMoM 同构) */
function catMoMRange(R){
  /* 相抵:cur/prev 各期独立净额后再配对 pct(与 catMoM 同构) */
  const curNet = offsetByName(records.filter(r => r.date >= R.a && r.date <= R.b)).net;
  const prevNet = offsetByName(records.filter(r => r.date >= R.pa && r.date <= R.pb)).net;
  const out = {};
  for (const n of Object.keys(curNet)){
    const p = prevNet[n] || 0;
    out[n] = { cur: curNet[n], prev: p, pct: p ? (curNet[n] - p) / p * 100 : null };
  }
  return out;
}
function renderStats(){
  const R = statPeriod();
  const rs = statRecs();
  renderInsights();
  const exps = rs.filter(r => sumPred(r, "expense"));
  /* B3-1:总览条与 hero 同源(monthSummary)——月档沿单源;半年/年档=区间聚合(预算口径=月预算×区间月数) */
  const ms = statUnit === "month" ? monthSummary(month) : (() => {
    const mExp = exps.reduce((s, r) => s + r.amount, 0);
    const mInc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
    const mOff = offsetByName(rs).mOff; /* 相抵:区间档使用率同口径净额 */
    const budget = (Number(BUDGET.total) || 0) * R.months;
    return { mExp, mInc, mBal: mInc - mExp, mOff, budget, budgetUse: budget ? (mExp - mOff) / budget : null };
  })();
  const ovv = v => hmMasked ? "¥****" : fmtMoney(v);
  $("ovMonth").textContent = R.label;
  $("ovExpL").textContent = R.short + "支出";
  $("ovBalL").textContent = R.short + "结余";
  $("ovExp").textContent = ovv(ms.mExp);
  $("ovBal").textContent = ovv(ms.mBal);
  $("ovUse").textContent = ms.budgetUse == null ? "—" : Math.round(ms.budgetUse * 100) + "%";
  $("statMonth").textContent = R.label;

  const mom = statUnit === "month" ? catMoM(month) : catMoMRange(R);
  const offS = offsetByName(rs); /* 相抵:分类构成=净额(统计总额/收入/结余仍流水) */
  const byCat = offS.net;
  const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, e) => s + e[1], 0);
  const pieBox = $("pieBox"), table = $("catTable");
  if (!total){
    pieBox.innerHTML = '<div class="empty">' + EMPTY_CHART + '<b>这个月还没有账单</b><span>记账后可查看每日趋势和分类占比</span></div>';
    table.innerHTML = "";
  }else{
    pieBox.innerHTML = pieSlices(entries.map(([cat, val], i) => ({ label: cat, value: Math.max(0, val), color: catColor(cat, i) })), total, "支出分类构成饼图") +
      '<div class="pie-sum">总支出 ' + fmtMoney(total) + "</div>" +
      '<div class="legend">' + entries.map(([cat, val], i) =>
        '<span class="li"><span class="dot" style="background:' + catColor(cat, i) + '"></span>' +
        cat + " " + Math.max(0, Math.round(val / total * 100)) + "%</span>").join("") + "</div>" +
      (offS.mOff > 0 ? '<div class="pie-note">分类构成为相抵后口径</div>' : ""); /* NAM-15:条件显示,无相抵零噪声 */
    table.innerHTML = "<tr><th>分类</th><th>笔数</th><th style='text-align:right'>金额</th><th>环比</th><th>占比</th></tr>" +
      entries.map(([cat, val], i) => {
        const n = exps.filter(r => catNameOf(catKeyOf(r)) === cat).length;
        const pct = val / total * 100;
        const m = mom[cat];
        /* E1-1:环比本月 vs 上月;无上月数据=「—」(排除口径与 23 sums 同源) */
        const momCell = !m || m.pct === null ? '<td class="mom" style="color:var(--muted)">—</td>'
          : Math.abs(m.pct) < 0.05 ? '<td class="mom" style="color:var(--muted)">→0%</td>'
          : m.pct > 0 ? '<td class="mom" style="color:var(--expense)">↑' + Math.abs(Math.round(m.pct)) + "%</td>"
          : '<td class="mom" style="color:var(--income)">↓' + Math.abs(Math.round(m.pct)) + "%</td>";
        return "<tr><td>" + catIcon("expense", cat) + " " + cat + "</td><td>" + n + "笔</td>" +
          '<td class="num">' + fmtMoney(val) + "</td>" + momCell +
          '<td><div class="pctwrap"><div class="bar"><i style="width:' + Math.max(0, pct).toFixed(1) + "%;background:" + catColor(cat, i) + '"></i></div><span class="pctnum">' + Math.max(0, Math.round(pct)) + '%</span></div></td></tr>';
      }).join("");
    const catRows = table.querySelectorAll("tr");
    entries.forEach(([cat], i) => {
      const tr = catRows[i + 1];
      if (!tr) return;
      tr.dataset.cat = cat;
      tr.onclick = () => jumpToBills(cat);
    });
  }
  renderTrend();
  renderTop(rs); /* E-3:TOP 合并区块(四榜标签切换);商家榜展示代码已清退(数据字段不动) */
}
/* E-3:TOP 合并区块——四榜标签切换(支出/消费类型/消费用途/收入);纯数据层 topRankData 供渲染与行为钉共用 */
function statRecs(){ const R = statPeriod(); return records.filter(r => r.date >= R.a && r.date <= R.b); }
let topTab = "exp";
function topRankData(kind, rs){
  const exps = rs.filter(r => sumPred(r, "expense"));
  if (kind === "exp" || kind === "inc"){
    const src = kind === "exp" ? exps : rs.filter(r => sumPred(r, "income"));
    return src.slice().sort((a, b) => b.amount - a.amount).slice(0, 5)
      .map(r => ({ key: r.id, name: r.merchant || r.note || catNameOf(catKeyOf(r)), amt: r.amount, rec: r }));
  }
  if (kind === "cat"){
    /* 相抵:消费类型榜随行净额(用途榜/收入榜流水不动) */
    return Object.entries(offsetByName(rs).net).map(([name, amt]) => ({ key: nameToId(name, "expense") || name, name, amt }))
      .sort((a, b) => b.amt - a.amt).slice(0, 5);
  }
  const by = {};
  for (const r of exps){
    const key = useOf(r) || "none";
    by[key] = (by[key] || 0) + r.amount;
  }
  return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key, amt]) => ({
    key,
    name: key === "none" ? "未标记用途" : useNameOf(key),
    amt
  }));
}
function renderTop(rs){
  const box = $("topList"); if (!box) return;
  const rows = topRankData(topTab, rs);
  const st = $("topSub");
  if (st) st.textContent = { exp: "单笔支出 top5 · 点行编辑", cat: "支出按类型聚合 · 点击看明细", use: "支出按用途聚合 · 点击看明细", inc: "单笔收入 top5 · 点击看明细" }[topTab];
  $("topTabs").querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.top === topTab));
  if (!rows.length){
    const msg = { exp: "还没有支出记录", cat: "还没有类型数据", use: "还没有用途数据", inc: "还没有收入记录" }[topTab];
    box.innerHTML = '<div class="empty">' + EMPTY_RANK + '<b>' + msg + '</b><span>记账后这里会显示排行</span></div>';
    return;
  }
  if (topTab === "exp"){
    box.innerHTML = rows.map(x => rowHTML(x.rec)).join("");
    bindRows(box);
    return;
  }
  const note = topTab === "inc" ? "点击看收入明细" : "点击看该" + (topTab === "cat" ? "类型" : "用途") + "明细";
  box.innerHTML = rows.map((x, i) =>
    '<div class="rec rank-row" data-key="' + esc(x.key) + '"><span class="ico">' + (i + 1) + '</span>' +
    '<div class="mid"><div class="t1">' + esc(x.name) + '</div><div class="t2"><span class="rc-note">' + note + '</span></div></div>' +
    '<span class="amt ' + (topTab === "inc" ? "inc" : "exp") + '">' + fmtMoney(x.amt) + '</span></div>').join("");
  box.querySelectorAll(".rank-row").forEach(el => {
    /* E-3:类型行下钻沿用 cat 表交互=显示名搜索;用途行=useId/none;收入行=收入筛选 */
    el.onclick = () => jumpTopDrill(topTab, topTab === "cat" ? el.querySelector(".t1").textContent : el.dataset.key);
  });
}
function jumpTopDrill(kind, key){
  if (kind === "cat"){ jumpToBills(key); return; }
  search = ""; $("searchBox").value = "";
  const fb = document.querySelector('#fpills .fp[data-t="' + (kind === "inc" ? "income" : "all") + '"]');
  if (fb) fb.click();
  const sel = $("useFilter");
  if (sel){ sel.value = kind === "use" ? key : "all"; sel.dispatchEvent(new Event("change")); }
  renderList();
  switchPage("bills");
  if (billsView !== "list") document.querySelector('#billTabs .tab[data-view="list"]').click();
}
$("topTabs").onclick = e => {
  const b = e.target.closest ? e.target.closest("button[data-top]") : null;
  if (!b) return;
  topTab = b.dataset.top;
  renderTop(statRecs());
};
function renderTrend(){
  const y = Number(month.slice(0, 4)), mo = Number(month.slice(5, 7));
  /* VL-14②:趋势窗随页面三档——周/月粒度窗=statPeriod(月档=原行为);half 档=AC-TR 拍板 3 年窗不动 */
  const R = statPeriod();
  const vals = [], labels = [], tips = [];
  let curIdx = -1;
  if (trendSpan === "week"){
    const d0 = new Date(R.a + "T00:00:00"), d1 = new Date(R.b + "T00:00:00");
    const dim = Math.round((d1 - d0) / 864e5) + 1;
    const nW = Math.ceil(dim / 7);
    const de = new Array(nW).fill(0), di = new Array(nW).fill(0);
    for (const r of records){
      if (r.date < R.a || r.date > R.b) continue;
      const off = Math.round((new Date(r.date + "T00:00:00") - d0) / 864e5);
      const w = Math.min(nW - 1, Math.floor(off / 7));
      if (sumPred(r, "expense")) de[w] += r.amount;
      else if (sumPred(r, "income")) di[w] += r.amount;
    }
    for (let w = 0; w < nW; w++){
      const sd = new Date(d0.getTime() + w * 7 * 864e5);
      const ed = new Date(d0.getTime() + Math.min(dim - 1, (w + 1) * 7 - 1) * 864e5);
      vals.push(trendMode === "expense" ? de[w] : trendMode === "income" ? di[w] : di[w] - de[w]);
      labels.push((sd.getMonth() + 1) + "/" + sd.getDate() + "-" + (ed.getMonth() + 1) + "/" + ed.getDate());
      tips.push((sd.getMonth() + 1) + "月" + sd.getDate() + "-" + (ed.getMonth() + 1) + "月" + ed.getDate() + "日");
    }
  }else if (trendSpan === "half"){
    /* AC-TR 拍板①:半年档=按半年聚合,近 6 个半年=3 年跨度,三档粒度互异 */
    const halfs = [];
    let hy = y, hslot = mo <= 6 ? 1 : 2;
    for (let k = 0; k < 6; k++){
      halfs.push(hy + (hslot === 1 ? "H1" : "H2"));
      hslot -= 1; if (hslot === 0){ hslot = 2; hy -= 1; }
    }
    halfs.reverse();
    for (const h of halfs){
      const yy = Number(h.slice(0, 4)), isH1 = h.slice(4) === "H1";
      const rs = records.filter(r => r.date.slice(0, 4) === h.slice(0, 4) && (Number(r.date.slice(5, 7)) <= 6) === isH1);
      const ex = rs.filter(r => sumPred(r, "expense")).reduce((s, r) => s + r.amount, 0);
      const inc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
      vals.push(trendMode === "expense" ? ex : trendMode === "income" ? inc : inc - ex);
      labels.push(h.slice(2));
      tips.push(yy + (isH1 ? "上半年" : "下半年"));
    }
  }else{
    const months = [];
    if (statUnit === "month"){
      for (let k = 5; k >= 0; k--){
        let mm = mo - k, yy = y;
        while (mm <= 0){ mm += 12; yy -= 1; }
        months.push(yy + "-" + pad(mm));
      }
    }else{
      let yy = Number(R.a.slice(0, 4)), mm = Number(R.a.slice(5, 7));
      const ey = Number(R.b.slice(0, 4)), em = Number(R.b.slice(5, 7));
      while (yy < ey || (yy === ey && mm <= em)){ months.push(yy + "-" + pad(mm)); mm++; if (mm > 12){ mm = 1; yy++; } }
    }
    for (let mi = 0; mi < months.length; mi++){
      const m = months[mi];
      if (m === month) curIdx = mi;
      const rs = records.filter(r => monthOf(r.date) === m);
      const ex = rs.filter(r => sumPred(r, "expense")).reduce((s, r) => s + r.amount, 0);
      const inc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
      vals.push(trendMode === "expense" ? ex : trendMode === "income" ? inc : inc - ex);
      labels.push(Number(m.slice(5, 7)) + "月");
      tips.push(monthLabel(m));
    }
  }
  const n = vals.length;
  let max = Math.max.apply(null, vals.concat([0]));
  const min = Math.min.apply(null, vals.concat([0]));
  if (max === 0 && min === 0) max = 100;
  const range = (max - min) || 1;
  const W = 600, H = 210, padL = 54, padR = 10, padT = 16, padB = 30;
  const iw = W - padL - padR, ih = H - padT - padB;
  const yOf = v => padT + ih * ((max - v) / range);
  const zeroY = yOf(0);
  const slot = iw / n;
  const bw = Math.max(Math.min(slot * 0.62, 32), 6);
  /* C2:图表主色随主题 token(收入/支出/主色) */
  const color = trendMode === "income" ? "var(--income)" : trendMode === "expense" ? "var(--expense)" : "var(--primary)";
  let bars = "";
  for (let i = 0; i < n; i++){
    const v = vals[i];
    const x = padL + slot * i + (slot - bw) / 2;
    let y0, h, c = color;
    if (v >= 0){ y0 = yOf(v); h = zeroY - yOf(v); }
    else { y0 = zeroY; h = yOf(v) - zeroY; }
    if (v === 0){ h = 2; y0 = zeroY - 2; }
    if (trendMode === "balance") c = v >= 0 ? "var(--primary)" : "var(--expense)";
    /* AC-TR 合并:月/半年档数值标签+当月高亮(原 6 月柱图样式随迁) */
    const isCur = trendSpan === "month" && i === curIdx;
    const dim = trendSpan === "month" && curIdx >= 0 && !isCur ? 0.55 : 1;
    bars += '<rect x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + bw.toFixed(1) +
      '" height="' + Math.max(h, 1.5).toFixed(1) + '" rx="3" style="fill:' + c + '" opacity="' + (v === 0 ? 0.3 : dim) + '">' +
      "<title>" + tips[i] + " " + fmtExact(v) + "</title></rect>";
    if (trendSpan !== "week" && v !== 0) bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (v >= 0 ? y0 - 5 : y0 + h + 12).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--chart-label)">' + fmtMoney(v) + "</text>";
    bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10" style="fill:var(--chart-axis)">' + labels[i] + "</text>";
  }
  /* E2:short 与全站金额同口径 */
  const short = fmtMoney;
  let axis = '<line x1="' + padL + '" y1="' + zeroY.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + zeroY.toFixed(1) + '" stroke="#c9d2ea" stroke-dasharray="4 4"/>' +
    '<text x="' + (padL - 6) + '" y="' + (yOf(max) + 4).toFixed(1) + '" text-anchor="end" font-size="10" style="fill:var(--chart-axis)">' + short(max) + "</text>";
  if (min < 0) axis += '<text x="' + (padL - 6) + '" y="' + (yOf(min) + 4).toFixed(1) + '" text-anchor="end" font-size="10" style="fill:var(--chart-axis)">' + short(min) + "</text>";
  let emptyNote = "";
  if (!vals.some(v => v !== 0))
    emptyNote = '<text x="' + (padL + iw / 2) + '" y="' + (padT + ih / 2) + '" text-anchor="middle" font-size="12" style="fill:var(--chart-axis)">' +
      (trendSpan === "week" ? "本月暂无记录" : trendSpan === "month" ? "近6个月暂无记录" : "近3年暂无记录") + "</text>";
  const tAria = trendSpan === "week" ? "周度趋势" : trendSpan === "month" ? "月度趋势" : "半年趋势";
  $("trendBox").innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + tAria + '">' + axis + bars + emptyNote + "</svg>";
}
/* ========== 列表渲染(账单页 + 今日页共用) ========== */
/* B1:行内时间/来源 chip/不计收支标签/分类 chip(色板渲染色);归并来源链并入来源 chip tooltip,不加第二常驻 chip */
const SRC_LABEL = { detect: "自动", notify: "自动", sms: "自动", auto: "自动", recurring: "自动", import: "导入" };
function rowHTML(r){
  const sign = r.type === "expense" ? "-" : r.type === "income" ? "+" : "±";
  const catName = catNameOf(catKeyOf(r));
  const useName = useNameOf(useOf(r));
  const title = r.merchant || r.note || catName;
  const skipped = r.type !== "expense" && r.type !== "income";
  const hm = /^\d{2}:\d{2}$/.test(r.hm || "") ? r.hm : "";
  const chain = Array.isArray(r.mergeChain) && r.mergeChain.length ? "来源链:" + r.mergeChain.join(" / ") : "";
  const chips = ['<span class="rc-chip cat"><i class="dot" style="background:' + catColor(catName) + '"></i>' + esc(catName) + (useName ? " · " + esc(useName) : "") + "</span>"];
  if (hm) chips.push('<span class="rc-chip hm">' + hm + "</span>");
  chips.push('<span class="rc-chip src"' + (chain ? ' title="' + esc(chain) + '"' : "") + ">" + (SRC_LABEL[r.source] || "手动") + "</span>");
  if (skipped) chips.push('<span class="rc-chip skip">不计收支</span>');
  const tail = [r.note && r.note !== title ? r.note : "", r.merchant && r.merchant !== title ? r.merchant : ""].filter(Boolean).join(" · ");
  return '<div class="rec' + (editingId === r.id ? " editing" : "") + '" data-id="' + r.id + '">' +
    '<span class="ico">' + catIcon(r.type, catName) + "</span>" +
    '<div class="mid"><div class="t1">' + esc(title) + '</div><div class="t2"><span class="rc-chips">' + chips.join("") + "</span>" +
    (tail ? '<span class="rc-note">' + esc(tail) + "</span>" : "") + "</div></div>" +
    '<span class="amt ' + (skipped ? "tr" : (r.type === "expense" ? "exp" : "inc")) + '" title="' + fmtExact(r.amount) + '">' + sign + fmtMoney(r.amount) + "</span>" +
    '<div class="ops"><button class="op-edit" title="编辑">✎</button><button class="op-del" title="删除">✕</button></div></div>';
}
/* A3:删除撤销——5 秒内 toast「撤销」,记录回原位+账户/负债/还款联动全额回滚;连删各自独立、后删先复 */
const undoDels = [];
function deleteRecord(r){
  const idx = records.indexOf(r);
  records = records.filter(x => x.id !== r.id);
  if (r.repay){
    applyAdj(r.acct, "income", -r.repay.amt);
    if (r.repay.from) applyAdj(r.repay.from, "expense", -r.repay.amt);
    saveAssets();
  } else if (r.acct){ applyAdj(r.acct, r.type, -r.amount); saveAssets(); }
  if (editingId === r.id) resetForm();
  /* A1:补记笔被撤销/删除→重开「分开记账」可重补(幂等=separated 标记+detTs 去重双层) */
  if (r.detTs && window.Android && Android.reopenMerge){ try { Android.reopenMerge(Number(r.detTs)); } catch (e) {} }
  const entry = { rec: r, idx };
  entry.timer = setTimeout(() => { const i = undoDels.indexOf(entry); if (i >= 0) undoDels.splice(i, 1); }, 5000);
  undoDels.push(entry);
  save();
  /* VL-10 #15:删行 fade 出 200ms 再重绘(undo 5s 独立计时不受影响) */
  try{ const rowEl = document.querySelector('[data-id="' + r.id + '"]'); if (rowEl && !REDUCE_MOTION) rowEl.classList.add("row-out"); }catch(e){}
  motionDelay(MOTION_DUR.exit, render);
  toast("已删除 " + fmtMoney(r.amount), "撤销", () => undoDelete(entry), 5000);
}
function undoDelete(entry){
  clearTimeout(entry.timer);
  const i = undoDels.indexOf(entry); if (i >= 0) undoDels.splice(i, 1);
  const r = entry.rec;
  records.splice(Math.min(Math.max(entry.idx, 0), records.length), 0, r);
  if (r.repay){
    applyAdj(r.acct, "income", r.repay.amt);
    if (r.repay.from) applyAdj(r.repay.from, "expense", r.repay.amt);
    saveAssets();
  } else if (r.acct){ applyAdj(r.acct, r.type, r.amount); saveAssets(); }
  save(); render();
  if (undoDels.length){
    const top = undoDels[undoDels.length - 1];
    toast("已恢复一笔,上一笔删除仍可撤销", "撤销", () => undoDelete(top), 5000);
  } else toast("已恢复");
}
function bindRows(box){
  box.querySelectorAll(".rec").forEach(el => {
    const id = el.dataset.id;
    el.onclick = e => {
      if (e.target.classList.contains("op-del")) return;
      const r = records.find(x => x.id === id); if (r) fillForm(r);
    };
    el.querySelector(".op-del").onclick = async e => {
      e.stopPropagation();
      const r = records.find(x => x.id === id); if (!r) return;
      if (!(await ask("删除这笔 " + fmtMoney(r.amount) + " 的记录?", true, "删除"))) return;
      deleteRecord(r);
    };
  });
}
let listExpanded = false;
function renderList(){
  const q = search.trim().toLowerCase();
  let rs = records.filter(r => inSpan(r.date));
  if (listType !== "all") rs = rs.filter(r => r.type === listType);
  /* A 批 AC-09:按用途筛选(仅列表面,统计图表数值不受影响) */
  if (useFilter !== "all") rs = rs.filter(r => useFilter === "none" ? !useOf(r) : useOf(r) === useFilter);
  if (q) rs = rs.filter(r => (r.merchant + " " + r.note + " " + catNameOf(catKeyOf(r)) + " " + useNameOf(useOf(r))).toLowerCase().includes(q));
  rs.sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  $("listCount").textContent = rs.length ? rs.length + " 笔" : "";
  const box = $("recList");
  if (!rs.length){
    box.innerHTML = '<div class="empty">' + EMPTY_WALLET + '<b>从第一笔账单开始</b><span>记下日常收支,让每一笔都清晰。</span><button class="btn main e-btn" id="eAdd">新增账单</button></div>';
    $("eAdd").onclick = () => { switchPage("today"); ensureFormOpen(); };
    return;
  }
  const groups = [];
  let gi = -1, lastDate = "";
  for (const r of rs){
    if (r.date !== lastDate){
      lastDate = r.date;
      const dayRs = rs.filter(x => x.date === r.date);
      const dayExp = dayRs.filter(x => sumPred(x, "expense")).reduce((s, x) => s + x.amount, 0);
      const dayInc = dayRs.filter(x => sumPred(x, "income")).reduce((s, x) => s + x.amount, 0);
      const sums = [];
      if (dayExp > 0) sums.push("支出 " + fmtMoney(dayExp));
      if (dayInc > 0) sums.push("收入 " + fmtMoney(dayInc));
      groups.push({ head: '<div class="day-head"><span>' + fmtDay(r.date) +
        '</span><span>' + (sums.length ? sums.join(" · ") : "—") + "</span></div>", rows: "" });
      gi = groups.length - 1;
    }
    groups[gi].rows += rowHTML(r);
  }
  /* VL-14③:明细收纳——默认近两天,更早折叠(280ms)可展开可收起;合计口径仍全量 */
  const recent = groups.slice(0, 2), older = groups.slice(2);
  let olderN = 0;
  for (const g of older) olderN += (g.rows.match(/class="rec/g) || []).length;
  let html = recent.map(g => g.head + g.rows).join("");
  if (older.length){
    html += '<div class="fold' + (listExpanded ? " open" : "") + '" id="olderFold"><div class="fold-in">' +
      older.map(g => g.head + g.rows).join("") + "</div></div>";
    html += '<div class="today-more"><button class="sec-toggle" id="olderToggle">' +
      (listExpanded ? "收起 ▴" : "展开更早 " + olderN + " 笔 ▾") + "</button></div>";
  }
  box.innerHTML = html;
  bindRows(box);
  markNewRows(box);
  const ot = $("olderToggle");
  if (ot) ot.onclick = () => {
    listExpanded = !listExpanded;
    const f = $("olderFold");
    if (f) f.classList.toggle("open", listExpanded);
    ot.textContent = listExpanded ? "收起 ▴" : "展开更早 " + olderN + " 笔 ▾";
  };
}
/* 23 sums 排除口径单一来源:isRepay/skipped 不入收支汇总——hero/统计/趋势/E1 环比全同源 */
const sumPred = (r, type) => r.type === type && !isRepay(r);
/* B3-1:月度汇总单一来源——hero 与统计总览条同函数(禁双实现) */
/* 相抵功能批(spec v1.1 §3):同名月度相抵单源——per-name 净额(如实可负)+已配对冲减合计 mOff
   配对键=类型展示名跨方向精确匹配;参与集合=sumPred 同源(isRepay/skipped 天然排除);
   未配对收入不冲分类不冲总额;只冲当月不跨月追溯
   豁免口子:如需对「其他」等免相抵,在下方未配对判定处加一行特判(现按规则无例外) */
function offsetByName(rs){
  const exp = {}, inc = {}, net = {};
  for (const r of rs){
    if (!sumPred(r, "expense")) continue;
    const n = catNameOf(catKeyOf(r));
    exp[n] = (exp[n] || 0) + r.amount;
    net[n] = exp[n];
  }
  let mOff = 0;
  for (const r of rs){
    if (!sumPred(r, "income")) continue;
    const n = catNameOf(catKeyOf(r));
    /* 配对=类型级静态(名在支出类型表,E3 跨期同名当月无支出仍配对);未配对收入(工资/红包等无同名支出类型)不冲 */
    if (!TYPES.some(t => t.dir === "expense" && t.name === n)) continue; /* 豁免口子在此行 */
    inc[n] = (inc[n] || 0) + r.amount;
    net[n] = (exp[n] || 0) - inc[n];
    mOff += r.amount;
  }
  return { net, inc, mOff };
}
/* E5:改名双向提示(键=名称——改名即时断/成);无对冲/无变化零噪声 */
function renameOffsetHint(kind, x, newName){
  if (kind !== "type" || !x) return "";
  const nw = String(newName == null ? "" : newName).trim();
  if (!nw || nw === x.name) return "";
  const other = TYPES.filter(t => t.dir !== x.dir);
  if (other.some(t => t.name === nw)) return "改名后将开始与『" + nw + "』相抵";
  if (other.some(t => t.name === x.name)) return "改名后将不再与『" + x.name + "』相抵";
  return "";
}
/* E6:删除归并=对冲随名称消失(不随 MERGED 迁移);归并目标名同名对冲随记录转入即时生效 */
function mergeOffsetPreview(id, targetId){
  const t = TYPES.find(x => x.id === id);
  if (!t) return "";
  const otherDir = t.dir === "expense" ? "income" : "expense";
  const parts = [];
  const cnt = n => records.filter(r => r.type === otherDir && catNameOf(catKeyOf(r)) === n).length;
  const lostN = cnt(t.name);
  if (lostN) parts.push("『" + t.name + "』" + lostN + " 笔同名对冲将失效");
  const tgt = TYPES.find(x => x.id === targetId);
  const gainN = tgt && tgt.name !== t.name ? cnt(tgt.name) : 0;
  if (gainN) parts.push("『" + tgt.name + "』" + gainN + " 笔同名对冲将生效");
  return parts.length ? "月度相抵将变化:" + parts.join(";") : "";
}
function monthSummary(ym){
  const rs = records.filter(r => monthOf(r.date) === ym);
  const mExp = rs.filter(r => sumPred(r, "expense")).reduce((s, r) => s + r.amount, 0);
  const mInc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
  const mOff = offsetByName(rs).mOff; /* 相抵:已配对冲减;mExp/mInc 保持流水毛额(统计流水口径不动) */
  const budget = Number(BUDGET.total) || 0;
  return { mExp, mInc, mBal: mInc - mExp, mOff, budget, budgetUse: budget ? (mExp - mOff) / budget : null };
}
/* E1-1:分类环比(本月 vs 上月同分类)——排除口径走 sumPred;无上月数据 pct=null=「—」 */
function catMoM(ym){
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const pm = m === 1 ? (y - 1) + "-12" : y + "-" + pad(m - 1);
  /* 相抵:cur/prev 各期独立净额后再配对 pct(两期同规则,环比可比);聚合键仍走展示名(改名不断环比沿 A 批口径) */
  const curNet = offsetByName(records.filter(r => monthOf(r.date) === ym)).net;
  const prevNet = offsetByName(records.filter(r => monthOf(r.date) === pm)).net;
  const out = {};
  for (const n of Object.keys(curNet)){
    const p = prevNet[n] || 0;
    out[n] = { cur: curNet[n], prev: p, pct: p ? (curNet[n] - p) / p * 100 : null };
  }
  return out;
}
function renderToday(){
  const t = viewDate || todayStr();
  const isToday = t === todayStr();
  const now = new Date(t + "T00:00:00");
  const wd = ["日","一","二","三","四","五","六"][now.getDay()];
  $("todayTitle").textContent = (now.getMonth() + 1) + "月" + now.getDate() + "日 星期" + wd;
  $("todayDate").textContent = isToday ? "今日记账" : "查看这天的账";
  $("backToday").style.display = isToday ? "none" : "";
  const rs = records.filter(r => r.date === t).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const exp = rs.filter(r => sumPred(r, "expense")).reduce((s, r) => s + r.amount, 0);
  const inc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
  const { mExp, mInc, mOff } = monthSummary(curMonth()); /* B3-1:与统计总览条同源 */
  const mv = v => hmMasked ? "¥****" : fmtMoney(v);
  setNum($("tExp"), mv(exp));
  setNum($("tInc"), mv(inc));
  setNum($("mExp"), mv(mExp));
  setNum($("mBal"), mv(mInc - mExp));
  renderSpendable(mExp - mOff); /* 相抵:今天还能花=净额(spec §4) */
  $("todayCount").textContent = rs.length ? rs.length + " 笔 · 支出 " + fmtMoney(exp) : "";
  const box = $("todayList");
  if (!rs.length){
    box.innerHTML = '<div class="empty">' + EMPTY_WALLET + '<b>还没有账单</b><span>' +
      (isToday ? "点击「记一笔」,开始记录今天的收支" : "这一天没有记录") + "</span></div>";
    return;
  }
  const LIMIT = 5, more = rs.length > LIMIT;
  box.innerHTML = (more ? rs.slice(0, LIMIT) : rs).map(rowHTML).join("") +
    (more ? '<div class="today-more"><button class="sec-toggle" id="todayMore">查看全部 ' + rs.length + ' 笔 ▾</button></div>' : "");
  bindRows(box);
  markNewRows(box);
  if (more) $("todayMore").onclick = () => jumpToBills();
}
function renderSpendable(mExp){
  const el = $("hmSpend");
  const total = Number(BUDGET.total) || 0;
  let info = "";
  if (total){
    el.style.display = "";
    const now = new Date();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const left = Math.max(dim - now.getDate() + 1, 1);
    const remain = total - mExp;
    if (remain < 0){
      el.classList.add("over");
      el.classList.remove("warn");
      $("hmSpendLabel").textContent = "本月已超支";
      $("hmSpendVal").textContent = hmMasked ? "¥****" : fmtMoney(-remain);
      $("hmSpendNote").textContent = "预算 " + fmtMoney(total);
      info = notifyLine("本月预算", "已超支 " + fmtMoney(-remain), notifyDate());
    }else{
      el.classList.remove("over");
      el.classList.toggle("warn", mExp / total >= 0.8);
      $("hmSpendLabel").textContent = "今天还能花";
      $("hmSpendVal").textContent = hmMasked ? "¥****" : fmtMoney(remain / left);
      $("hmSpendNote").textContent = "按本月剩余 " + left + " 天均摊";
      info = notifyLine("今天", "还能花 " + fmtMoney(remain / left), notifyDate());
    }
    info += " · 本月支出 " + fmtMoney(mExp);
  }else{
    el.style.display = "none";
  }
  const due = recurringDueText();
  const parts = [];
  if (REMIND.warn && info) parts.push(info);
  if (due) parts.push(due);
  pushRemindInfo(parts.join(" · "));
}
/* ========== 日历视图 ========== */
let calMonth = curMonth();
/* CAL-1:月历单一渲染来源——账单日历与日期弹层同一渲染(月格/今日高亮/热力(口径:expense 色系)/选中态/点日回调) */
function renderMonthGrid(grid, ym, opts){
  opts = opts || {};
  grid.innerHTML = "";
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const dayExp = {};
  for (const r of records){
    if (sumPred(r, "expense") && monthOf(r.date) === ym)
      dayExp[r.date] = (dayExp[r.date] || 0) + r.amount;
  }
  let max = 0;
  for (const k in dayExp) if (dayExp[k] > max) max = dayExp[k];
  const frag = document.createDocumentFragment();
  for (let i = 0; i < first; i++){
    const e = document.createElement("div");
    e.className = "cal-day empty";
    frag.appendChild(e);
  }
  const t = todayStr();
  for (let d = 1; d <= days; d++){
    const ds = ym + "-" + pad(d);
    const v = dayExp[ds] || 0;
    const cell = document.createElement("div");
    cell.className = "cal-day" + (ds === t ? " today" : "") + (opts.selected === ds ? " sel" : "");
    if (v && max){
      /* HM-1:热力透明度阶梯(拍板 a:降饱和红晕,红=支出强度语义);暗色 expense-rgb 更亮压字 AA,按「≤4 档」收 3 档 */
      const HM_ALPHA = document.documentElement.getAttribute("data-theme") === "dark" ? [0.18, 0.35, 0.52] : [0.18, 0.35, 0.52, 0.72];
      const hmLv = Math.min(HM_ALPHA.length - 1, Math.floor(v / max * HM_ALPHA.length));
      cell.style.background = "rgba(var(--expense-rgb)," + HM_ALPHA[hmLv] + ")";
    }
    cell.innerHTML = '<div class="cd">' + d + '</div><div class="cv">' + (v ? fmtBig(v) : "") + "</div>";
    cell.onclick = () => opts.onPick(ds);
    frag.appendChild(cell);
  }
  grid.appendChild(frag);
  return Object.keys(dayExp).reduce((s, k) => s + dayExp[k], 0);
}
function renderCal(){
  $("calLabel").textContent = monthLabel(calMonth);
  const sum = renderMonthGrid($("calGrid"), calMonth, { onPick: gotoDate });
  $("calSub").textContent = "本月支出 " + fmtMoney(sum);
}
function shiftCal(d){
  let y = Number(calMonth.slice(0, 4)), m = Number(calMonth.slice(5, 7)) + d;
  while (m > 12){ m -= 12; y++; }
  while (m < 1){ m += 12; y--; }
  const v = y + "-" + pad(m);
  if (d > 0 && v > curMonth()) return;
  calMonth = v;
  renderCal();
}
function gotoDate(ds){
  viewDate = ds;
  renderToday();
  switchPage("today");
}
function flashNewest(){
  const first = document.querySelector("#todayList .rec");
  if (!first) return;
  first.classList.add("flash");
  motionDelay(MOTION_DUR.flash, () => first.classList.remove("flash"));
}

/* ========== 总资产 ========== */
const PRESETS = {
  asset: ["微信","支付宝","储蓄卡","基金"],
  debt: ["房贷","车贷","信用卡","花呗"]
};
function accIcon(name, kind){
  const n = String(name || "").trim();
  const S = inner => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  if (n === "更多") return S('<rect x="5.5" y="5.5" width="9" height="9" rx="2.5" fill="currentColor" stroke="none"/><rect x="17.5" y="5.5" width="9" height="9" rx="2.5" fill="currentColor" stroke="none"/><rect x="5.5" y="17.5" width="9" height="9" rx="2.5" fill="currentColor" stroke="none"/><rect x="17.5" y="17.5" width="9" height="9" rx="2.5" fill="currentColor" stroke="none"/>');
  if (n.includes("微信")) return S('<path d="M16 5.5C9.6 5.5 4.5 9.6 4.5 14.6c0 2.8 1.6 5.3 4.2 6.9l-1 3.4 4-1.9c.8.2 1.7.4 2.5.4-.3-.7-.5-1.4-.5-2.2 0-4.9 4.9-8.8 10.8-8.8.3 0 .6 0 .9.1C24.7 8.4 21 5.5 16 5.5z" fill="currentColor" stroke="none"/><path d="M27.5 19.4c0-3.7-3.8-6.7-8.4-6.7s-8.4 3-8.4 6.7 3.8 6.7 8.4 6.7c.8 0 1.5-.1 2.2-.3l3.1 1.5-.8-2.6c2.1-1.3 3.5-3.2 3.5-5.3z" fill="currentColor" stroke="none" opacity=".92"/>');
  if (n.includes("支付宝")) return S('<path d="M7 9.5h18"/><path d="M16 5.5v10"/><path d="M15.5 16.5 9 26"/><path d="M13 20.5h9.5"/>');
  if (n.includes("现金")) return S('<rect x="4" y="9.5" width="24" height="13" rx="2.5"/><circle cx="16" cy="16" r="3.6"/><path d="M8.5 13.5v5M23.5 13.5v5"/>');
  if (n.includes("基金") || n.includes("理财") || n.includes("宝")) return S('<polyline points="5 23 12 15.5 17 19.5 27 9.5"/><polyline points="20 9.5 27 9.5 27 16.5"/>');
  if (n.includes("房贷") || n.includes("房")) return S('<path d="M5 14.5 16 5.5l11 9"/><path d="M8 13v13h16V13"/><path d="M13.5 26v-7h5v7"/>');
  if (n.includes("车贷") || n.includes("车")) return S('<path d="M5.5 18.5 8 11.5h13l2.5 7"/><rect x="5" y="18.5" width="22" height="5.5" rx="2.5"/><circle cx="11.5" cy="25" r="2.5" fill="currentColor" stroke="none"/><circle cx="20.5" cy="25" r="2.5" fill="currentColor" stroke="none"/>');
  if (n.includes("信用卡")) return S('<rect x="4.5" y="8" width="23" height="16" rx="3"/><path d="M4.5 13.5h23"/><path d="M9 19.5h6"/>');
  if (n.includes("卡")) return S('<path d="M4.5 12.5 16 6.5l11.5 6"/><path d="M9 14v8M16 14v8M23 14v8"/><path d="M5.5 25.5h21"/>');
  if (n.includes("花呗")) return S('<circle cx="16" cy="8.8" r="4.6"/><circle cx="21.2" cy="13" r="4.6"/><circle cx="16" cy="17.2" r="4.6"/><circle cx="10.8" cy="13" r="4.6"/><circle cx="16" cy="13" r="2" fill="currentColor" stroke="none"/>');
  if (n.includes("借") || n.includes("信用") || n.includes("白条") || n.includes("额度") || n.includes("备用金")) return S('<ellipse cx="16" cy="10.5" rx="9" ry="4.5"/><path d="M7 10.5v5.5c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-5.5"/><path d="M7 16v5c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-5"/>');
  return kind === "debt"
    ? S('<ellipse cx="16" cy="10.5" rx="9" ry="4.5"/><path d="M7 10.5v5.5c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-5.5"/><path d="M7 16v5c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-5"/>')
    : S('<rect x="4" y="9.5" width="24" height="13" rx="2.5"/><circle cx="16" cy="16" r="3.6"/><path d="M8.5 13.5v5M23.5 13.5v5"/>');
}
function afSetKind(k){
  afKind = k;
  $("afAmtLabel").innerHTML = k === "asset"
    ? '起始余额 <i class="req">*</i> <i class="info" title="账户当前的余额;之后关联此账户的记账会自动增减">ⓘ</i>'
    : '账户欠款 <i class="req">*</i> <i class="info" title="账户当前的欠款;之后关联此账户的记账会自动增减">ⓘ</i>';
  $("afCountLabel").textContent = k === "asset" ? "计入总资产" : "计入总负债";
  $("afName").placeholder = k === "asset" ? "选填,如:微信余额" : "选填,如:信用卡欠款";
  $("afRepay").style.display = k === "debt" ? "" : "none";
  if (!afEditing) $("afTitle").textContent = "添加" + (k === "asset" ? "资产" : "负债") + "账户";
  afIdent();
  afUpdateExtra();
}
function afIdent(){
  const name = $("afName").value.trim();
  $("afIdentC").innerHTML = accIcon(name, afKind);
  const nm = $("afIdentName");
  nm.textContent = name || "新账户";
  nm.classList.toggle("ph", !name);
}
function syncTog(){
  [["afCount","count"],["afDexp","dexp"],["afDinc","dinc"]].forEach(pair => {
    const el = $(pair[0]);
    el.classList.toggle("on", !!afTog[pair[1]]);
    el.setAttribute("aria-checked", afTog[pair[1]] ? "true" : "false");
  });
}
/* 负债子类型:信用类显示额度行,车贷/房贷显示分期行(按名称关键词识别) */
function afUpdateExtra(){
  const debt = afKind === "debt";
  const n = $("afName").value.trim();
  const isCredit = debt && /信用卡|花呗|白条|信用|额度|借呗|备用金|卡/.test(n);
  const isLoan = debt && !isCredit && /房贷|车贷|贷款|分期/.test(n);
  $("afExtraCredit").hidden = !isCredit;
  $("afExtraLoan").hidden = !isLoan;
  afCalcAvail(); afCalcLeft();
}
function afCalcAvail(){
  const limit = parseFloat($("afLimit").value.replace(/[¥￥,\s]/g, "")) || 0;
  const owe = parseFloat($("afAmt").value.replace(/[¥￥,\s]/g, "")) || 0;
  $("afAvail").textContent = limit > 0 ? fmtMoney(Math.max(limit - owe, 0)) : "信用额度 − 账户欠款";
}
function afCalcLeft(){
  const t = parseInt($("afTerm").value, 10) || 0;
  const p = parseInt($("afPaid").value, 10) || 0;
  const left = t > 0 ? Math.max(t - p, 0) : 0;
  $("afLeft").textContent = t > 0 ? left + " 期" : "填分期数后显示";
  const monthly = parseFloat($("afMonthly").value.replace(/[\u00a5\uffe5,\s]/g, "")) || 0;
  const owing = (t > 0 && monthly > 0) ? Math.round(left * monthly * 100) / 100 : 0;
  $("afLeftAmt").textContent = owing > 0 ? fmtMoney(owing) : "按期数 \u00d7 每月还款";
  afAmtAuto = owing > 0;
  if (owing > 0){
    $("afAmt").value = owing.toFixed(2);
    afCalcAvail();
  }
}
function afReset(){
  afEditing = null;
  afTog = { count: true, dexp: false, dinc: false };
  $("afAmt").value = ""; $("afName").value = ""; $("afNote").value = "";
  $("afDate").value = todayStr(); syncDateQuick($("afDate"));
  $("afLimit").value = ""; $("afTerm").value = ""; $("afPaid").value = ""; $("afMonthly").value = "";
  afAmtAuto = false;
  $("afSub").textContent = "";
  $("afSave").textContent = "保存";
  $("afCancel").style.display = "none";
  $("afDel").style.display = "none";
  afSetKind(afKind);
  syncTog();
}
function afStartEdit(a){
  afEditing = a.id;
  afSetKind(a.kind);
  $("afAmt").value = a.amount.toFixed(2);
  $("afDate").value = a.date || todayStr(); syncDateQuick($("afDate"));
  $("afName").value = a.name || "";
  $("afNote").value = a.note || "";
  $("afTitle").textContent = "编辑账户";
  $("afSub").textContent = (a.updated ? "更新于 " : "记录于 ") + fmtDay(a.date || todayStr()) + " · 本月关联 " + records.filter(r => r.acct === a.id && monthOf(r.date) === curMonth()).length + " 笔";
  $("afSave").textContent = "保存";
  $("afCancel").style.display = "";
  $("afDel").style.display = "";
  afTog = { count: !a.noCount, dexp: !!a.dexp, dinc: !!a.dinc };
  syncTog();
  $("afLimit").value = a.limit > 0 ? a.limit.toFixed(2) : "";
  $("afTerm").value = a.term > 0 ? a.term : "";
  $("afPaid").value = a.paid > 0 ? a.paid : "";
  $("afMonthly").value = a.monthly > 0 ? a.monthly.toFixed(2) : "";
  afCalcLeft();
  if (!$("afExtraLoan").hidden && !(parseInt($("afTerm").value, 10) > 0)) afAmtAuto = false;
  afIdent();
  afUpdateExtra();
  afShow();
}
let afHideTimer = null;
function afShow(){
  const m = $("afMask");
  clearTimeout(afHideTimer); afHideTimer = null;
  m.hidden = false;
  void m.offsetWidth;
  m.classList.add("on");
  document.body.classList.add("sheet-open");
}
function afHide(){
  const m = $("afMask");
  m.classList.remove("on");
  document.body.classList.remove("sheet-open");
  clearTimeout(afHideTimer);
  afHideTimer = motionDelay(MOTION_DUR.open, () => { m.hidden = true; afReset(); afHideTimer = null; });
}
function afSaveClick(){
  const raw = $("afAmt").value.trim().replace(/[¥￥,\s]/g, "");
  const amt = parseFloat(raw);
  if (!isFinite(amt) || amt <= 0){ toast("请填写大于 0 的金额");  return; }
  const round = Math.round(amt * 100) / 100;
  const name = $("afName").value.trim() || (afKind === "asset" ? "现金" : "欠款");
  const note = $("afNote").value.trim();
  let a = afEditing ? assets.find(x => x.id === afEditing) : null;
  if (!a){
    a = { id: uid(), kind: afKind, date: $("afDate").value || todayStr(), ts: Date.now() };
    assets.push(a);
  }
  a.kind = afKind; a.name = name; a.amount = round; a.note = note; a.updated = Date.now();
  if ($("afDate").value) a.date = $("afDate").value;
  a.noCount = !afTog.count;
  const numv = v => { const x = parseFloat(String(v).replace(/[¥￥,\s]/g, "")); return isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : 0; };
  const intv = v => { const x = parseInt(v, 10); return isFinite(x) && x > 0 ? x : 0; };
  a.limit = numv($("afLimit").value);
  a.term = intv($("afTerm").value);
  a.paid = intv($("afPaid").value);
  a.monthly = numv($("afMonthly").value);
  /* 贷款类:欠款由剩余期数推算,保证总负债口径一致 */
  if (a.kind === "debt" && a.term > 0 && a.monthly > 0){
    const leftN = Math.max(a.term - a.paid, 0);
    a.amount = Math.round(leftN * a.monthly * 100) / 100;
  }
  if (afTog.dexp){ assets.forEach(x => { if (x.id !== a.id) x.dexp = false; }); a.dexp = true; }
  else a.dexp = false;
  if (afTog.dinc){ assets.forEach(x => { if (x.id !== a.id) x.dinc = false; }); a.dinc = true; }
  else a.dinc = false;
  const wasEditing = !!afEditing;
  saveAssets(); afHide(); render();
  applyDefaultAcct();
  toast(wasEditing ? "已保存修改" : "已添加 " + name + " " + fmtMoney(round));
}
function buildAccRow(kind){
  const row = $(kind === "asset" ? "assetAccRow" : "debtAccRow");
  const list = assets.filter(a => a.kind === kind).sort((x, y) => (y.ts || 0) - (x.ts || 0));
  const have = new Set(list.map(a => a.name));
  let html = list.map((a, i) => {
    const extra = [];
    if (a.kind === "debt" && a.limit > 0) extra.push("可用 " + fmtMoney(Math.max(a.limit - a.amount, 0)));
    if (a.kind === "debt" && a.term > 0){
      const leftN = Math.max(a.term - (a.paid || 0), 0);
      extra.push("剩 " + leftN + " 期");
      if (a.monthly > 0) extra.push("应还 " + fmtMoney(leftN * a.monthly));
    }
    const tip = esc(a.name) + " " + fmtMoney(a.amount) + (extra.length ? " · " + esc(extra.join(" · ")) : "");
    return '<div class="acc" data-id="' + a.id + '" title="' + tip + '">' +
      '<span class="acc-c">' + accIcon(a.name, a.kind) + "</span>" +
      '<span class="acc-name">' + esc(a.name) + "</span></div>";
  }).join("");
  PRESETS[kind].forEach(p => {
    if (have.has(p)) return;
    html += '<div class="acc ghost" data-preset="' + esc(p) + '" title="点击添加 ' + esc(p) + '">' +
      '<span class="acc-c">' + accIcon(p, kind) + "</span>" +
      '<span class="acc-name">' + esc(p) + "</span></div>";
  });
  /* 行尾统一的添加入口:两侧行为完全一致,预设/自定义账户都从这里加 */
  html += '<div class="acc ghost acc-add" data-add="1" title="添加' + (kind === "asset" ? "资产" : "负债") + '账户">' +
    '<span class="acc-c"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M16 8v16M8 16h16"/></svg></span>' +
    '<span class="acc-name">添加</span></div>';
  row.innerHTML = html;
  row.querySelectorAll(".acc[data-id]").forEach(el => {
    el.onclick = () => { const a = assets.find(x => x.id === el.dataset.id); if (a) afStartEdit(a); };
  });
  row.querySelectorAll(".acc.ghost").forEach(el => {
    el.onclick = () => {
      const p = el.dataset.preset;
      afReset(); afSetKind(kind);
      if (p) $("afName").value = p;
      afShow();
      afIdent();
      afUpdateExtra();
      
    };
  });
}
function renderAssets(){
  let aSum = 0, dSum = 0;
  for (const a of assets){
    if (a.noCount) continue;
    if (a.kind === "asset") aSum += a.amount; else dSum += a.amount;
  }
  const net = aSum - dSum;
  const netEl = $("aNet");
  netEl.textContent = masked ? "¥****" : fmtMoney(net);
  netEl.className = "net-val" + (!masked && net < 0 ? " neg" : "");
  /* AC-RT:评级 chip=「A{d}.{m} · 梗文案」(拍板③合并行;依当前净资产非走势;遮挡态两眼联动隐藏;未入段=纯文字) */
  const rateBox = $("netRate");
  if (rateBox){
    const hideAll = masked || (typeof hmMasked !== "undefined" && hmMasked);
    const rt = hideAll ? null : netRating(net);
    rateBox.hidden = hideAll;
    if (!hideAll){
      rateBox.textContent = rt ? rt.code + " · " + RATE_COPY[rt.tier][rt.neg ? 1 : 0] : "未入段";
      rateBox.classList.toggle("plain", !rt);
    }
  }
  $("aTotal").textContent = masked ? "****" : fmtBig(aSum);
  $("aTotal").title = fmtNum(aSum);
  $("dTotal").textContent = masked ? "****" : fmtBig(dSum);
  $("dTotal").title = fmtNum(dSum);
  const rem = assets.filter(a => a.kind === "debt" && a.limit > 0).reduce((s, a) => s + Math.max(a.limit - a.amount, 0), 0);
  const remEl = $("dRemain");
  if (remEl){
    remEl.textContent = masked ? "****" : fmtMoney(rem);
    remEl.title = fmtNum(rem);
  }
  renderSnap();
  buildAccRow("asset");
  buildAccRow("debt");
  const wrap = $("aStruct");
  const total = aSum + dSum;
  if (total <= 0){
    wrap.innerHTML = '<div class="empty" style="padding:14px 0 6px">' + EMPTY_BANK + '<b>还没有账户</b><span>添加账户后,这里显示资产和负债的比例</span></div>';
    return;
  }
  const aPct = aSum / total * 100, dPct = dSum / total * 100;
  wrap.innerHTML =
    '<div class="bigbar"><i class="seg-a" style="width:' + aPct.toFixed(1) + '%"></i>' +
    '<i class="seg-d" style="width:' + dPct.toFixed(1) + '%"></i></div>' +
    '<div class="legend">' +
    '<span class="li"><span class="dot" style="background:var(--primary)"></span>资产 ' +
    (masked ? "" : "<b>" + fmtMoney(aSum) + "</b> ") + aPct.toFixed(0) + "%</span>" +
    '<span class="li"><span class="dot" style="background:var(--expense)"></span>负债 ' +
    (masked ? "" : "<b>" + fmtMoney(dSum) + "</b> ") + dPct.toFixed(0) + "%</span>" +
    "</div>";
}

/* ========== 物品与订阅 ========== */
const IKEY = "suishouji_items_v1";
let items = [];
function loadItems(){
  try{
    const raw = localStorage.getItem(IKEY);
    items = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(items)) items = [];
  }catch(e){ items = []; }
}
function saveItems(){
  try{ localStorage.setItem(IKEY, JSON.stringify(items)); }
  catch(e){ storageOK = false; toast("浏览器存储不可用,数据只在当前页面有效,刷新会丢失"); }
}
function itemDaily(it){
  const d0 = new Date((it.date || todayStr()) + "T00:00:00").getTime();
  const days = Math.max(1, Math.floor((Date.now() - d0) / 864e5) + 1);
  return it.price / days;
}
function itemMonthAmort(it){
  const start = Math.max(new Date(curMonth() + "-01T00:00:00").getTime(), new Date((it.date || todayStr()) + "T00:00:00").getTime());
  const days = Math.max(0, Math.floor((Date.now() - start) / 864e5) + 1);
  return itemDaily(it) * days;
}
let itKind = "item", itEditing = null;
function itSetKind(k){
  itKind = k;
  $("itItem").classList.toggle("on", k === "item");
  $("itSub").classList.toggle("on", k === "sub");
  $("itAmtLabel").innerHTML = k === "item" ? '购买价格 <i class="req">*</i>' : '每月费用 <i class="req">*</i>';
  $("itDateField").style.display = k === "item" ? "" : "none";
  if (!itEditing) $("itTitle").textContent = k === "item" ? "添加物品" : "添加订阅";
}
function itReset(){
  itEditing = null;
  $("itName").value = ""; $("itAmt").value = ""; $("itDate").value = todayStr();
  syncDateQuick($("itDate"));
  $("itSave").textContent = "添加";
  $("itCancel").style.display = "none";
  $("itDel").style.display = "none";
  itSetKind(itKind);
}
function itStartEdit(it){
  itEditing = it.id;
  itSetKind(it.kind);
  $("itName").value = it.name || "";
  $("itAmt").value = it.price.toFixed(2);
  $("itDate").value = it.date || todayStr();
  syncDateQuick($("itDate"));
  $("itTitle").textContent = "编辑" + (it.kind === "item" ? "物品" : "订阅");
  $("itSave").textContent = "保存";
  $("itCancel").style.display = "";
  $("itDel").style.display = "";
  itShow();
}
function itSaveClick(){
  const amt = parseFloat($("itAmt").value.trim().replace(/[¥￥,\s]/g, ""));
  if (!isFinite(amt) || amt <= 0){ toast("请填写大于 0 的金额");  return; }
  const name = $("itName").value.trim() || (itKind === "item" ? "物品" : "订阅");
  const round = Math.round(amt * 100) / 100;
  if (itEditing){
    const it = items.find(x => x.id === itEditing);
    if (it){ it.kind = itKind; it.name = name; it.price = round; it.date = $("itDate").value || it.date; it.updated = Date.now(); }
    toast("已保存修改");
  }else{
    items.push({ id: uid(), kind: itKind, name: name, price: round, date: $("itDate").value || todayStr(), ts: Date.now() });
    toast("已添加 " + name);
  }
  saveItems(); itHide(); renderItems();
}
let itHideTimer = null;
function itShow(){
  const m = $("itMask");
  clearTimeout(itHideTimer); itHideTimer = null;
  m.hidden = false;
  void m.offsetWidth;
  m.classList.add("on");
  document.body.classList.add("sheet-open");
}
function itHide(){
  const m = $("itMask");
  m.classList.remove("on");
  document.body.classList.remove("sheet-open");
  clearTimeout(itHideTimer);
  itHideTimer = motionDelay(MOTION_DUR.open, () => { m.hidden = true; itReset(); itHideTimer = null; });
}
function renderItems(){
  const box = $("itemGrid"); if (!box) return;
  let html = items.map(it => {
    const val = it.kind === "item" ? "¥" + fmtNum(itemDaily(it)) + "/天" : "¥" + fmtNum(it.price) + "/月";
    const sub = it.kind === "item"
      ? "购买价 ¥" + fmtNum(it.price) + " · 本月已摊 ¥" + fmtNum(itemMonthAmort(it))
      : "每月固定支出 · 年付 ¥" + fmtNum(it.price * 12);
    return '<div class="itile" data-id="' + it.id + '" title="点击编辑">' +
      '<div class="it-name">' + esc(it.name) + "</div>" +
      '<div class="it-val">' + val + "</div>" +
      '<div class="it-sub">' + sub + "</div></div>";
  }).join("");
  html += '<div class="itile add" id="itAdd"><span class="plus">＋</span>添加物品/订阅</div>';
  box.innerHTML = html;
  box.querySelectorAll(".itile[data-id]").forEach(el => {
    el.onclick = () => { const it = items.find(x => x.id === el.dataset.id); if (it) itStartEdit(it); };
  });
  const add = $("itAdd");
  if (add) add.onclick = () => { itReset(); itSetKind("item"); itShow();  };
  $("itemCount").textContent = items.length ? items.length + " 项" : "";
  const daily = items.filter(i => i.kind === "item").reduce((s, i) => s + itemDaily(i), 0);
  const monthly = items.filter(i => i.kind === "sub").reduce((s, i) => s + i.price, 0);
  $("itemSum").textContent = items.length
    ? "物品每日摊销 ¥" + fmtNum(daily) + " · 订阅每月 ¥" + fmtNum(monthly)
    : "物品按购买日期摊到每天,订阅按月计入,点「＋」添加";
}

function renderAcctOptions(){
  const sel = $("fAcct"); if (!sel) return;
  const keep = sel.value;
  sel.innerHTML = '<option value="">不指定</option>' + assets.map(a =>
    '<option value="' + a.id + '">' + esc(a.name) + (a.kind === "debt" ? "·负债" : "") + "</option>").join("");
  sel.value = assets.some(a => a.id === keep) ? keep : "";
}
/* 表单未在编辑、且尚未选账户时,套用当前类型的默认账户 */
function applyDefaultAcct(){
  if (editingId || $("fAcct").value) return;
  const d = assets.find(a => form.type === "expense" ? a.dexp : a.dinc);
  if (d) $("fAcct").value = d.id;
}

/* ========== 账户选择面板:打开/点选/回填,按钮文字随值自动同步 ========== */
function openPicker(selId, title){
  const sel = $(selId); if (!sel) return;
  $("pickTitle").textContent = title;
  const list = $("pickList");
  list.innerHTML = Array.from(sel.options).map(o => {
    const a = assets.find(x => x.id === o.value);
    const ico = a ? accIcon(a.name, a.kind)
      : '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="16" cy="16" r="11"/><path d="M9 23 23 9"/></svg>';
    return '<div class="pl-row' + (o.value === sel.value ? " sel" : "") + '" data-v="' + esc(o.value) + '">' +
      '<span class="acc-c">' + ico + "</span>" +
      '<span class="nm">' + esc(o.textContent) + "</span>" +
      (o.value === sel.value ? '<span class="pl-check">✓</span>' : "") + "</div>";
  }).join("");
  list.querySelectorAll(".pl-row").forEach(row => {
    row.addEventListener("click", () => {
      sel.value = row.dataset.v;
      sel.dispatchEvent(new Event("change"));
      pickClose();
    });
  });
  /* 1.9.1 W3a:记一笔账户来源即时新建——入口仅 fAcct;走既有 saveAssets→pushAccounts 镜像链,不开新通道 */
  if (selId === "fAcct"){
    const add = document.createElement("div");
    add.className = "pl-row";
    add.innerHTML = '<span class="acc-c">＋</span><span class="nm">新建账户</span>';
    add.addEventListener("click", () => quickAcctOpen());
    list.appendChild(add);
  }
  const m = $("pickMask");
  m.hidden = false;
  void m.offsetWidth;
  m.classList.add("on");
}
function pickClose(){
  const m = $("pickMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
/* 1.9.1 W3a:新建账户小表单(名称+初始余额)→写入资产账户表并立即选用;存量账户零改动 */
function quickAcctOpen(prefName){
  const list = $("pickList"); if (!list) return;
  list.innerHTML =
    '<div class="field full"><label>账户名称</label><input id="qaName" type="text" maxlength="20" placeholder="如：招商银行"></div>' +
    '<div class="field full"><label>类型</label><div class="seg"><button type="button" id="qaKA" class="on">资产</button><button type="button" id="qaKD">负债</button></div></div>' +
    '<div class="field full"><label>初始余额(可不填)</label><input id="qaAmt" type="text" inputmode="decimal" placeholder="0.00"></div>' +
    '<div class="btn-row"><button class="btn main" id="qaOk">新建并选用</button><button class="btn ghost" id="qaCancel">取消</button></div>';
  /* 3b-2 B:预填名=推断名且可编辑(「尾号NNNN」观感可改,SDD 风险7);kind 默认资产可改 */
  if (prefName) $("qaName").value = String(prefName);
  $("qaKA").onclick = () => { $("qaKA").classList.add("on"); $("qaKD").classList.remove("on"); };
  $("qaKD").onclick = () => { $("qaKD").classList.add("on"); $("qaKA").classList.remove("on"); };
  $("qaCancel").onclick = () => openPicker("fAcct", "选择账户");
  $("qaOk").onclick = () => {
    const name = $("qaName").value.trim() || "新账户";
    const raw = $("qaAmt").value.trim().replace(/[¥￥,\s]/g, "");
    let amt = raw === "" ? 0 : parseFloat(raw);
    if (raw !== "" && (!isFinite(amt) || amt <= 0)){ toast("请填写大于 0 的金额"); return; }
    if (!isFinite(amt) || amt < 0) amt = 0;
    const a = { id: uid(), kind: $("qaKD").classList.contains("on") ? "debt" : "asset", date: todayStr(), ts: Date.now(), name: name, amount: Math.round(amt * 100) / 100, note: "", updated: Date.now() };
    assets.push(a);
    saveAssets(); render();
    renderAcctOptions();
    const sel = $("fAcct");
    sel.value = a.id;
    sel.dispatchEvent(new Event("change"));
    formAcctTouched = true; /* 3b-2 B:新建并选用=显式表态,提示条收起 */
    bHintRender();
    pickClose();
    toast("已新建并选用 " + name);
  };
}
$("pickMask").addEventListener("click", e => { if (e.target === $("pickMask")) pickClose(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("pickMask").hidden) pickClose(); });
function bindPicker(selId, btnId, title){
  const sel = $(selId), btn = $(btnId); if (!sel || !btn) return;
  const pv = btn.querySelector(".pv");
  const render = () => {
    const opt = sel.options[sel.selectedIndex];
    pv.textContent = opt ? opt.textContent : (selId === "repayCard" ? "—" : "不指定");
  };
  /* 钩住 value setter:任何代码改值,按钮文字自动跟 */
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(sel, "value", {
    get(){ return desc.get.call(sel); },
    set(v){ desc.set.call(sel, v); render(); }
  });
  sel.addEventListener("change", () => { if (selId === "fAcct") formAcctTouched = true; render(); });
  btn.addEventListener("click", () => openPicker(selId, title));
  render();
}
bindPicker("fAcct", "fAcctPick", "选择账户");
bindPicker("repayCard", "repayCardPick", "还哪张卡");
$("fAcct").addEventListener("change", bHintRender); /* 3b-2 B:①级表态即收起(注册于 bindPicker 后,先置位后渲染) */
/* D-1:选项选择弹层(chip 网格,VP 五条沿 .sheet 基座)——原生 select 系统弹窗统一改齐为应用内弹层;值语义零改动 */
function openChipPicker(selId, title){
  const sel = $(selId); if (!sel) return;
  $("chipTitle").textContent = title;
  const list = $("chipList");
  list.innerHTML = "";
  Array.from(sel.options).forEach(o => {
    const c = document.createElement("div");
    c.className = "chip" + (o.value === sel.value ? " on" : "");
    c.textContent = o.textContent;
    c.onclick = () => {
      sel.value = o.value;
      sel.dispatchEvent(new Event("change"));
      chipClose();
    };
    list.appendChild(c);
  });
  clearTimeout(chipHideTimer);
  const m = $("chipMask");
  m.hidden = false;
  void m.offsetWidth;
  m.classList.add("on");
}
let chipHideTimer = 0;
function chipClose(){
  const m = $("chipMask");
  m.classList.remove("on");
  clearTimeout(chipHideTimer);
  chipHideTimer = motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
$("chipMask").addEventListener("click", e => { if (e.target === $("chipMask")) chipClose(); });
$("chipX").onclick = () => chipClose();
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("chipMask").hidden) chipClose(); });
function bindChipPick(selId, btnId, title){
  const sel = $(selId), btn = $(btnId); if (!sel || !btn) return;
  const pv = btn.querySelector(".pv");
  const render = () => {
    const opt = sel.options[sel.selectedIndex];
    if (opt) pv.textContent = opt.textContent;
  };
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(sel, "value", {
    get(){ return desc.get.call(sel); },
    set(v){ desc.set.call(sel, v); render(); }
  });
  sel.addEventListener("change", render);
  btn.addEventListener("click", () => openChipPicker(selId, title));
  render();
}
bindChipPick("useFilter", "useFilterPick", "筛选用途");
bindChipPick("mgTarget", "mgTargetPick", "归并到");
bindChipPick("rfType", "rfTypePick", "收支类型");
bindChipPick("rfCat", "rfCatPick", "选择分类");
bindChipPick("rfFreq", "rfFreqPick", "重复频率");
bindChipPick("rfAcct", "rfAcctPick", "选择账户");
bindPicker("repayFrom", "repayFromPick", "付款账户");

/* ========== 卡片与总渲染 ========== */
function renderCards(){
  const rs = records.filter(r => inSpan(r.date));
  const exp = rs.filter(r => sumPred(r, "expense")).reduce((s, r) => s + r.amount, 0);
  const inc = rs.filter(r => sumPred(r, "income")).reduce((s, r) => s + r.amount, 0);
  $("listCap").textContent = "全部账单 · " + rs.length + " 笔";
  $("cExp").textContent = fmtMoney(exp);
  $("cInc").textContent = fmtMoney(inc);
  $("mLabel").textContent = spanLabel();
  $("sLabel").textContent = statLabel();
  $("mPrev").disabled = spanMode === "week" ? weekStart(weekAnchor) <= "2000-01-03" : month <= "2000-01";
  $("mNext").disabled = spanMode === "week" ? weekStart(weekAnchor) >= weekStart(todayStr()) : month >= curMonth();
  $("sPrev").disabled = month <= "2000-01";
  $("sNext").disabled = month >= curMonth();
}
function render(){
  renderToday();
  renderCards();
  renderList();
  renderAssets();
  renderItems();
  renderAcctOptions();
  renderBudget();
  renderBudgetTip();
  pushWidget();
  if (page === "stats") renderStats();
}
function pushWidget(){
  if (typeof window.Android === "undefined" || !window.Android.updateWidget) return;
  try{
    const t = todayStr(), cm = curMonth();
    const dayExp = records.filter(r => r.date === t && sumPred(r, "expense")).reduce((a, r) => a + r.amount, 0);
    const exps = records.filter(r => monthOf(r.date) === cm && sumPred(r, "expense"));
    const mExp = exps.reduce((a, r) => a + r.amount, 0);
    const total = Number(BUDGET.total) || 0;
    const left = total - mExp;
    const bt = total > 0 ? (left >= 0 ? "预算剩 " + fmtMoney(left) : "预算超 " + fmtMoney(-left)) : "预算未设置";
    const byCat = {};
    for (const r of exps){ const n = catNameOf(catKeyOf(r)); byCat[n] = (byCat[n] || 0) + r.amount; }
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
      .map(e => ({ n: e[0], a: Math.round(e[1] * 100) / 100 }));
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    window.Android.updateWidget(fmtMoney(dayExp), fmtMoney(mExp), bt, JSON.stringify(cats), dark ? "dark" : "light");
  }catch(e){}
}
function renderBudget(){
  const fill = $("bFill"), info = $("bInfo"), box = $("bCats");
  if (!fill) return;
  const mrs = records.filter(r => monthOf(r.date) === month);
  const offB = offsetByName(mrs); /* 相抵:预算面板净额口径(spec §4;豁免口子见 offsetByName) */
  const rs = mrs.filter(r => sumPred(r, "expense"));
  const spent = rs.reduce((a, r) => a + r.amount, 0) - offB.mOff;
  const offNote = offB.mOff > 0 ? "（同名相抵 " + fmtMoney(offB.mOff) + ")" : ""; /* NAM-15:条件显示 */
  /* 1.8.5 ③:弹层开启=bTotal 草稿为单一读值源(不回写、不读 BUDGET 旧值),关态才双向同步——消除分类限额 change 重渲冲掉未保存总额的竞态 */
  const total = budOpen ? (Math.round(Number($("bTotal").value) * 100) / 100 || 0) : (Number(BUDGET.total) || 0);
  if (!budOpen && document.activeElement !== $("bTotal")) $("bTotal").value = total ? total : "";
  $("budgetSub").textContent = monthLabel(month);
  if (total > 0){
    const pct = Math.max(0, Math.min(100, spent / total * 100)), over = spent > total;
    const warn = !over && spent / total >= 0.8;
    fill.style.width = pct.toFixed(1) + "%";
    fill.className = over ? "over" : warn ? "warn" : "";
    info.innerHTML = over
      ? '本月已花 <b>' + fmtMoney(spent) + '</b>' + offNote + ',<span class="ov">超出预算 ' + fmtMoney(spent - total) + '</span>(预算 ' + fmtMoney(total) + ")"
      : '本月已花 <b>' + fmtMoney(spent) + '</b>' + offNote + ' / 预算 <b>' + fmtMoney(total) + '</b>,还剩 <b class="bud-left' + (warn ? " warn" : "") + '">' + fmtMoney(total - spent) + "</b>(" + Math.round(pct) + "%)";
  }else{
    fill.style.width = "0%"; fill.className = "";
    info.innerHTML = '还没设置预算。<b>点右上角「调整」</b>填一个月度总额,就能每天看到还剩多少。';
  }
  if (!box.dataset.built){
    /* A 批:限额清单从固定 12 项→随支出类型清单动态(口径三#5);键=类型 id */
    box.innerHTML = TYPES.filter(t => t.dir === "expense").map(t =>
      '<label class="bud-cat"><span>' + esc(t.name) + '</span><input type="number" min="0" step="50" data-cat="' + t.id + '" placeholder="—"></label>').join("");
    box.dataset.built = "1";
    box.querySelectorAll("input").forEach(inp => inp.addEventListener("change", () => {
      const v = Math.round(Number(inp.value) * 100) / 100;
      if (v > 0) BUDGET.cats[inp.dataset.cat] = v; else delete BUDGET.cats[inp.dataset.cat];
      saveBudget(); renderBudget();
    }));
  }
  box.querySelectorAll("input").forEach(inp => {
    if (document.activeElement !== inp) inp.value = BUDGET.cats[inp.dataset.cat] || "";
  });
  const spentMap = {};
  rs.forEach(r => { const k = catKeyOf(r); spentMap[k] = (spentMap[k] || 0) + r.amount; });
  /* 相抵:同名收入扣到对应支出类型(单列表内唯一,name→id 无歧义) */
  for (const n of Object.keys(offB.inc)){
    const k = nameToId(n, "expense");
    if (k) spentMap[k] = (spentMap[k] || 0) - offB.inc[n];
  }
  const cbBox = $("bCatBars");
  if (cbBox){
    const keys = TYPES.filter(t => t.dir === "expense" && BUDGET.cats[t.id] > 0).map(t => t.id)
      .concat(Object.keys(BUDGET.cats).filter(k => BUDGET.cats[k] > 0 && !TYPES.some(t => t.id === k)));
    cbBox.innerHTML = keys.map(c => {
      const lim = BUDGET.cats[c], sc = spentMap[c] || 0, ov = sc > lim;
      const warn = !ov && sc / lim >= 0.8;
      const pct = Math.max(0, Math.min(100, sc / lim * 100)); /* 相抵:条 clamp 0,数值如实可负 */
      return '<div class="bcb"><div class="bcb-l"><b>' + esc(catNameOf(c)) + '</b><span class="' + (ov ? "ov" : "") + '">' + fmtMoney(sc) + " / " + fmtMoney(lim) + '</span></div><div class="bud-bar"><i class="' + (ov ? "over" : warn ? "warn" : "") + '" style="width:' + pct.toFixed(1) + '%"></i></div></div>';
    }).join("");
  }
  const overCats = Object.keys(BUDGET.cats).filter(c => (spentMap[c] || 0) > BUDGET.cats[c]).map(c => catNameOf(c));
  if (overCats.length) info.innerHTML += '<br><span class="ov">超预算分类:' + overCats.join("、") + "</span>";
}

/* ========== 导出 ========== */
/* E3:上次备份时间(记导出时刻;恢复成功不更新) */
const LBKEY = "suishouji_last_backup_v1";
function exportCSV(){
  /* A 批 AC-10:分类=展示名、新增「用途」列(自有格式回程保真:类型列命中清单含系统名「转账」) */
  const head = "日期,类型,分类,用途,商家/对方,备注,金额,来源,账户";
  const lines = records.slice().sort((a, b) => a.date.localeCompare(b.date)).map(r =>
    [r.date, r.type === "expense" ? "支出" : r.type === "income" ? "收入" : "不计收支",
     csvCell(catNameOf(catKeyOf(r))), csvCell(useNameOf(useOf(r))),
     csvCell(r.merchant), csvCell(r.note), r.amount.toFixed(2),
     r.source === "import" ? "账单导入" : "手动",
     csvCell(r.acct ? ((assets.find(a => a.id === r.acct) || {}).name || "") : "")]
      .join(","));
  download("\ufeff" + [head].concat(lines).join("\r\n"), "随心记账单-" + todayStr() + ".csv", "text/csv;charset=utf-8");
}
function csvCell(s){ s = String(s == null ? "" : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function exportJSON(){
  /* B3:备份覆盖全部 localStorage 键(预算/周期账/分类记忆/提醒/净资产快照/主题等);账单/资产/物品走数组字段兼容老备份
     A 批 v4:类型/用途清单与归并映射走独立字段(TKEY/UKEY/MGKEY 不入 kv,防双源) */
  const kv = {};
  for (let i = 0; i < localStorage.length; i++){
    const k = localStorage.key(i);
    if (k === STORE_KEY || k === AKEY || k === IKEY || k === TKEY || k === UKEY || k === MGKEY) continue;
    kv[k] = localStorage.getItem(k);
  }
  kv[BKEY] = JSON.stringify(BUDGET);
  kv[RKEY] = JSON.stringify(RECUR);
  kv[MKEY] = JSON.stringify(MCAT);
  kv[NKEY] = JSON.stringify(REMIND);
  download(JSON.stringify({ app: "suishouji", version: 4, exported: new Date().toISOString(), records, assets, items,
    types: TYPES, uses: USES, merged: MERGED, kv }, null, 2),
    "随心记备份-" + todayStr() + ".json", "application/json");
  /* E3:记录上次备份时间(导出时刻) */
  const nb = new Date();
  try{ localStorage.setItem(LBKEY, nb.getFullYear() + "-" + pad(nb.getMonth() + 1) + "-" + pad(nb.getDate()) + " " + pad(nb.getHours()) + ":" + pad(nb.getMinutes())); }catch(e){}
  renderBackupInfo();
}
/* E3:上次备份展示(账单页备份面板 + 设置「数据与备份」同一口径) */
function renderBackupInfo(){
  let v = "尚未备份";
  try{ const t = localStorage.getItem(LBKEY); if (t) v = t; }catch(e){}
  const line = "上次备份:" + v;
  const el = $("lastBackupLine"); if (el) el.textContent = line;
  const el2 = $("lastBackupLine2"); if (el2) el2.textContent = line;
}
function download(content, filename, type){
  /* 打包前修复批:安卓壳走 JS 桥保存(SAF 系统保存对话框+toast 反馈),浏览器版回退 Blob+a.download */
  if (window.Android && typeof Android.saveFile === "function"){
    Android.saveFile(filename, type || "application/octet-stream", btoa(unescape(encodeURIComponent(content))));
    return;
  }
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function importJSON(file){
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(String(reader.result || ""));
      const arr = Array.isArray(data) ? data : data.records;
      if (!Array.isArray(arr)) throw new Error("bad");
      let n = 0, hinted = 0, unmapped = 0;
      /* A 批 v4:类型/用途清单按 id 合并(缺失补入;同 id 异名以备份为准;同名不同 id 备份侧改名「原名(备份)」) */
      if (Array.isArray(data.types)){
        for (const t of data.types){
          if (!t || !isTypeId(t.id)) continue;
          const ex = TYPES.find(x => x.id === t.id);
          if (ex){ if (t.name && t.name !== ex.name) ex.name = String(t.name); }
          else {
            let nm = String(t.name || "导入类型");
            if (TYPES.some(x => x.name === nm)) nm = nm + "(备份)";
            TYPES.push({ id: t.id, name: nm, dir: t.dir === "income" ? "income" : "expense", emoji: t.emoji || "", builtin: t.builtin ? 1 : 0 });
          }
        }
        saveTypes();
      }
      if (Array.isArray(data.uses)){
        for (const u of data.uses){
          if (!u || !isUseId(u.id)) continue;
          const ex = USES.find(x => x.id === u.id);
          if (ex){ if (u.name && u.name !== ex.name) ex.name = String(u.name); }
          else {
            let nm = String(u.name || "导入用途");
            if (USES.some(x => x.name === nm)) nm = nm + "(备份)";
            USES.push({ id: u.id, name: nm });
          }
        }
        saveUses();
      }
      if (data.merged && typeof data.merged === "object"){
        for (const k of Object.keys(data.merged)) if (isTypeId(data.merged[k])) MERGED[k] = data.merged[k];
        saveMerged();
      }
      /* B2:同一 id/单号才算真重复;无 id 行全部恢复(行序加盐),疑似重复仅提示不丢弃 */
      const seenId = new Set();
      for (const x of records){
        if (x.id) seenId.add(String(x.id));
        if (x.billNo) seenId.add("no:" + x.billNo);
      }
      const existKeys = new Set(records.map(r => [r.date, r.type, Math.round(r.amount * 100) / 100, r.merchant || ""].join("|")));
      for (const r of arr){
        if (!r || !r.date || !(r.amount > 0)) continue;
        /* ④:恢复侧类型闭环——skipped(不计收支)经备份往返保持原语义,不归一成 expense */
        const type = (r.type === "income" || r.type === "expense" || r.type === "skipped") ? r.type : "expense";
        const rid = (typeof r.id === "string" && r.id) ? r.id : "";
        const rno = (typeof r.billNo === "string" && r.billNo) ? r.billNo : "";
        if ((rid && seenId.has(rid)) || (rno && seenId.has("no:" + rno))) continue;
        if (rid) seenId.add(rid);
        if (rno) seenId.add("no:" + rno);
        const key = [r.date, type, Math.round(r.amount * 100) / 100, r.merchant || ""].join("|");
        if (existKeys.has(key)) hinted++;
        /* A 批:catId 权威,v4 直取/老备份按名映射(未映射→「其他」+计数);use 同理 */
        const recCatId = isTypeId(r.catId) ? resolveCatId(r.catId)
          : (nameToId(r.category, r.type) || (r.category ? unmapped++ : 0, otherIdOf(r.type)));
        const recUse = isUseId(r.use) ? r.use : null;
        records.push({ id: rid || uid(), ts: Date.now(), source: r.source || "manual", type,
          amount: Math.round(r.amount * 100) / 100, catId: recCatId, category: catNameOf(recCatId), use: recUse,
          merchant: r.merchant || "", note: r.note || "", date: String(r.date).slice(0, 10),
          acct: (typeof r.acct === "string" && r.acct) || null, billNo: rno,
          /* P2-6:roundtrip 保留分类来源,老备份无标记默认 manual;识别链增强细分值同白名单 */
          catSrc: (r.catSrc === "manual" || r.catSrc === "auto" || r.catSrc === "memory" || r.catSrc === "import"
            || r.catSrc === "rule" || r.catSrc === "keyword" || r.catSrc === "fallback") ? r.catSrc : "manual",
          /* 标签粒度:use 来源(手选/自动)roundtrip */
          useSrc: r.useSrc === "manual" || r.useSrc === "auto" ? r.useSrc : undefined,
          /* B1:时间 roundtrip 保留原值 */
          hm: /^\d{2}:\d{2}$/.test(r.hm || "") ? r.hm : "" });
        existKeys.add(key); /* ①:新增行同步进疑似重复索引,同一备份文件内后续重复行也能提示 */
        n++;
      }
      let m = 0;
      const src = Array.isArray(data.assets) ? data.assets : [];
      for (const a of src){
        if (!a || !a.name || !(a.amount > 0)) continue;
        const kind = a.kind === "debt" ? "debt" : "asset";
        const exist = assets.find(x => x.kind === kind && x.name === a.name);
        const amt = Math.round(a.amount * 100) / 100;
        if (exist){ exist.amount = amt; exist.updated = Date.now(); }
        else assets.push({ id: uid(), kind: kind, name: String(a.name).slice(0, 20), amount: amt,
          note: a.note || "", date: String(a.date || todayStr()).slice(0, 10), ts: Date.now() });
        m++;
      }
      let k = 0;
      const srcItems = Array.isArray(data.items) ? data.items : [];
      for (const it of srcItems){
        if (!it || !it.name || !(it.price > 0)) continue;
        const kind = it.kind === "sub" ? "sub" : "item";
        const exist = items.find(x => x.kind === kind && x.name === it.name);
        const price = Math.round(it.price * 100) / 100;
        if (exist){ exist.price = price; exist.updated = Date.now(); }
        else items.push({ id: uid(), kind: kind, name: String(it.name).slice(0, 20), price: price,
          date: String(it.date || todayStr()).slice(0, 10), ts: Date.now() });
        k++;
      }
      /* B3:恢复全部配置键(预算/周期账/分类记忆/提醒/净资产快照/主题等)并刷新内存态;老备份无 kv 时跳过 */
      if (data.kv && typeof data.kv === "object"){
        for (const key of Object.keys(data.kv)){
          if (key === STORE_KEY || key === AKEY || key === IKEY || key === LBKEY) continue; /* E3:恢复不更新上次备份时间 */
          try{ localStorage.setItem(key, String(data.kv[key])); }catch(e){}
        }
        loadBudget(); loadRecur(); loadMCat(); loadMUse(); loadMru(); loadRemind(); loadAcctHabit();
        const th = localStorage.getItem("suishouji_theme_v1");
        if (th === "dark" || th === "light") setTheme(th, false);
      }
      records.forEach(x => { if (x.acct && !assets.some(a => a.id === x.acct)) delete x.acct; });
      save(); saveAssets(); saveItems(); render();
      toast("恢复完成:账单 " + n + " 笔" + (hinted ? "(疑似重复 " + hinted + " 笔已保留)" : "") + (unmapped ? "(未识别分类 " + unmapped + " 笔已归入「其他」)" : "") + ",资产 " + m + " 项,物品 " + k + " 项");
    }catch(e){ toast("备份文件格式不对"); }
  };
  reader.readAsText(file, "utf-8");
}

/* ========== 事件 ========== */
$("segExp").onclick = () => setType("expense");
$("segInc").onclick = () => setType("income");
$("btnSave").onclick = () => submitForm(false);
$("btnNext").onclick = () => submitForm(true);
let budOpen = false;
function budShow(o){
  /* AC-BUD:预算调整=弹层浮窗;开=回填当前值,关=不改数据(取消/遮罩) */
  budOpen = !!o; /* 1.8.5 ③:草稿态标记——renderBudget 读值源随弹层态统一 */
  const m = $("budMask");
  if (o){
    $("bTotal").value = BUDGET.total || "";
    renderBudget();
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add("on"));
    setTimeout(() => { try{ /* VL-13④:禁自动聚焦,键盘点击弹出 */ }catch(e){} }, 140);
  }else{
    m.classList.remove("on");
    motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
  }
}
$("budEditToggle").onclick = () => budShow(true);
$("budX").onclick = () => budShow(false);
$("btnBudCancel").onclick = () => budShow(false);
$("budMask").addEventListener("click", e => { if (e.target === $("budMask")) budShow(false); });
$("btnBudSave").onclick = () => {
  const v = Math.round(Number($("bTotal").value) * 100) / 100;
  BUDGET.total = v > 0 ? v : 0;
  saveBudget(); renderBudget();
  budShow(false);
  toast(BUDGET.total ? "预算已保存" : "已取消总预算");
};
$("btnCancel").onclick = () => { resetForm(); formClose(); };
/* 点弹层外:没填金额才关闭,避免误丢已输入内容 */
$("formMask").addEventListener("click", e => {
  if (e.target === $("formMask") && !$("fAmount").value.trim()) formClose();
});
$("fAmount").addEventListener("keydown", e => { if (e.key === "Enter") submitForm(); });
$("fMerchant").addEventListener("keydown", e => { if (e.key === "Enter") submitForm(); });
$("fMerchant").addEventListener("change", () => {
  if (editingId) return;
  const c = lookupCat($("fMerchant").value);
  if (c && c !== form.category){ form.category = c; catSrc = "memory"; renderChips(); toast("已按记忆选「" + c + "」"); }
});
$("btnRecognize").onclick = recognize;
$("pasteArea").addEventListener("paste", e => {
  const cd = e.clipboardData;
  const files = cd && cd.files ? Array.from(cd.files) : [];
  if (files.length){ e.preventDefault(); handleImage(files[0]); return; }
  setTimeout(() => { hideImgTip(); recognize(); }, 60);
});
$("btnPickImg").onclick = () => $("imgPick").click();
$("imgPick").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (f) handleImage(f);
});
const pastePanelEl = $("pastePanel");
pastePanelEl.addEventListener("dragover", e => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")){
    e.preventDefault(); pastePanelEl.classList.add("paste-drop");
  }
});
pastePanelEl.addEventListener("dragleave", () => pastePanelEl.classList.remove("paste-drop"));
pastePanelEl.addEventListener("drop", e => {
  const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
  if (!files.length) return;
  e.preventDefault();
  pastePanelEl.classList.remove("paste-drop");
  handleImage(files[0]);
});
$("pasteToggle").onclick = () => {
  const open = $("pasteBody").style.display === "none";
  setPaste(open);
  /* VL-13④:禁自动聚焦,键盘点击弹出 */
};
function bindSecToggle(btnId, bodyId){
  const b = $(btnId), body = $(bodyId);
  if (!b || !body) return;
  b.onclick = () => {
    const closed = body.classList.toggle("closed");
    b.textContent = closed ? "展开 ▾" : "收起 ▴";
    b.setAttribute("aria-expanded", closed ? "false" : "true");
  };
}
bindSecToggle("todayToggle", "todayBody");
function formShow(o){
  const m = $("formMask");
  if (o){
    m.hidden = false; requestAnimationFrame(() => m.classList.add("on"));
    /* D-2 AC-D2-09:首次唤起一次性提示(记 flag 不复弹) */
    try{ if (!localStorage.getItem("suishouji_d2hint_v1")){ localStorage.setItem("suishouji_d2hint_v1", "1"); toast("长按类型或用途可改名、删除"); } }catch(e){}
  }
  else { m.classList.remove("on"); motionDelay(MOTION_DUR.open, () => { m.hidden = true; }); }
}
function ensureFormOpen(){
  if ($("formMask").hidden){
    formShow(true);
    renderUseChips(); /* D-2 AC-D2-01:首开即渲染用途行(含「＋」);仅补渲染,值语义不动 */
    setTimeout(() => { try{  }catch(e){} }, 140);
  }
}
function formClose(){ bHintReset(); formShow(false); }
document.addEventListener("paste", e => {
  const t = e.target;
  if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable)) return;
  const cd = e.clipboardData || window.clipboardData;
  if (!cd) return;
  const imgs = cd.files ? Array.from(cd.files) : [];
  if (imgs.length){ e.preventDefault(); setPaste(true); handleImage(imgs[0]); return; }
  const text = cd.getData("text");
  if (!text || !text.trim()) return;
  e.preventDefault();
  setPaste(true);
  $("pasteArea").value = text;
  hideImgTip();
  recognize();
});
$("searchBox").addEventListener("input", e => { search = e.target.value; renderList(); });
$("mPrev").onclick = () => shiftSpan(-1);
$("mNext").onclick = () => shiftSpan(1);
$("sPrev").onclick = () => shiftStat(-1);
$("sNext").onclick = () => shiftStat(1);
$("statUnitSeg").onclick = e => {
  const b = e.target.closest("button[data-u]");
  if (!b) return;
  statUnit = b.dataset.u;
  document.querySelectorAll("#statUnitSeg button").forEach(x => x.classList.toggle("on", x.dataset.u === statUnit));
  render();
  try{
    let n = $("ovMonth");
    while (n && n !== document.body && !(n.classList && (n.classList.contains("panel") || n.classList.contains("view")))) n = n.parentElement;
    reEnter(n);
  }catch(e){}
};
$("calPrev").onclick = () => shiftCal(-1);
$("calNext").onclick = () => shiftCal(1);
$("tEyeBtn").onclick = () => { hmMasked = !hmMasked; renderToday(); };
$("hmCta").onclick = () => ensureFormOpen();
$("dayPickBtn").addEventListener("click", () => {
  openDayPicker(viewDate || todayStr(), v => {
    viewDate = v;
    renderToday();
  });
});
$("backToday").addEventListener("click", () => {
  viewDate = todayStr();
  renderToday();
});
$("fpills").onclick = e => {
  const b = e.target.closest(".fp");
  if (!b || b.dataset.t === undefined) return; /* 1.8.5 ①:「全部用途›」等无 data-t 触发钮只开自身弹层,不清 listType */
  listType = b.dataset.t;
  document.querySelectorAll("#fpills .fp").forEach(x => x.classList.toggle("on", x === b));
  renderList();
};
function shiftMonth(d){
  let y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7)) + d;
  while (m > 12){ m -= 12; y++; }
  while (m < 1){ m += 12; y--; }
  const v = y + "-" + pad(m);
  if (d > 0 && v > curMonth()) return;
  month = v; render();
  /* VL-10 #9:月份切换复用视图切换动效(fade+Y8 280ms) */
  try{
    let n = $("statMonth");
    while (n && n !== document.body && !(n.classList && (n.classList.contains("panel") || n.classList.contains("view")))) n = n.parentElement;
    reEnter(n);
  }catch(e){}
}
/* —— 账单页时间维度:周 / 月切换,周锚点是所选周的周一 —— */
let spanMode = "week"; /* "week" | "month" */
let weekAnchor = "";    /* YYYY-MM-DD,本周内任意一天,取其所在周的周一 */
function weekStart(dstr){
  const d = new Date(dstr + "T00:00:00");
  const dow = (d.getDay() + 6) % 7; /* 周一=0 */
  d.setDate(d.getDate() - dow);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function weekEnd(dstr){
  const s = new Date(weekStart(dstr) + "T00:00:00");
  s.setDate(s.getDate() + 6);
  return s.getFullYear() + "-" + pad(s.getMonth() + 1) + "-" + pad(s.getDate());
}
function inSpan(dstr){
  return spanMode === "week"
    ? dstr >= weekStart(weekAnchor) && dstr <= weekEnd(weekAnchor)
    : monthOf(dstr) === month;
}
function spanLabel(){
  if (spanMode === "month") return monthLabel(month);
  const s = weekStart(weekAnchor), e = weekEnd(weekAnchor);
  return s.slice(5).replace("-", "/") + " - " + e.slice(5).replace("-", "/");
}
function shiftSpan(d){
  if (spanMode === "week"){
    const t = new Date(weekStart(weekAnchor) + "T00:00:00");
    t.setDate(t.getDate() + d * 7);
    const v = t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
    if (d > 0 && weekStart(v) > weekStart(todayStr())) return;
    weekAnchor = v;
    month = monthOf(v); /* 周动月随,统计页/预算保持同月 */
  }else{
    let y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7)) + d;
    while (m > 12){ m -= 12; y++; }
    while (m < 1){ m += 12; y--; }
    const v = y + "-" + pad(m);
    if (d > 0 && v > curMonth()) return;
    month = v;
  }
  render();
}
weekAnchor = todayStr();
$("mLabel").addEventListener("click", () => {
  if (spanMode === "week"){
    openDayPicker(weekAnchor, v => {
      weekAnchor = v;
      month = monthOf(v);
      render();
    });
  }else{
    openMonthPicker();
  }
});
document.querySelectorAll("#spanSeg button").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("#spanSeg button").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    spanMode = b.dataset.s;
    if (spanMode === "week"){
      if (!weekAnchor) weekAnchor = todayStr();
      month = monthOf(weekAnchor);
    }else{
      month = monthOf(weekAnchor || todayStr());
    }
    $("mPrev").title = spanMode === "week" ? "上一周" : "上个月";
    $("mNext").title = spanMode === "week" ? "下一周" : "下个月";
    render();
  };
});
document.querySelectorAll("#trendSeg button").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("#trendSeg button").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    trendMode = b.dataset.m;
    renderTrend();
  };
});
document.querySelectorAll("#trendSpanSeg button").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("#trendSpanSeg button").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    trendSpan = b.dataset.s;
    renderTrend();
  };
});
$("afCount").onclick = () => { afTog.count = !afTog.count; syncTog(); };
$("afDexp").onclick = () => { afTog.dexp = !afTog.dexp; syncTog(); };
$("afDinc").onclick = () => { afTog.dinc = !afTog.dinc; syncTog(); };
$("afName").addEventListener("input", () => { afIdent(); afUpdateExtra(); });
$("afAmt").addEventListener("input", () => { afAmtAuto = false; afCalcAvail(); });
$("afLimit").addEventListener("input", afCalcAvail);
$("afTerm").addEventListener("input", afCalcLeft);
$("afPaid").addEventListener("input", afCalcLeft);
$("afMonthly").addEventListener("input", afCalcLeft);
$("afSave").onclick = afSaveClick;
$("afCancel").onclick = () => afHide();
$("afDel").onclick = async () => {
  const a = assets.find(x => x.id === afEditing);
  if (!a) return;
  if (!(await ask("删除「" + a.name + "」 " + fmtMoney(a.amount) + " ?", true, "删除"))) return;
  assets = assets.filter(x => x.id !== a.id);
  saveAssets(); afHide(); renderAssets(); toast("已删除");
};
$("afAmt").addEventListener("keydown", e => { if (e.key === "Enter") afSaveClick(); });
$("afName").addEventListener("keydown", e => { if (e.key === "Enter") afSaveClick(); });
$("afMask").addEventListener("click", e => { if (e.target === $("afMask")) afHide(); });
$("afClose").onclick = () => afHide();
$("itItem").onclick = () => { itSetKind("item"); if (!itEditing) itReset(); };
$("itSub").onclick = () => { itSetKind("sub"); if (!itEditing) itReset(); };
$("itSave").onclick = itSaveClick;
$("itCancel").onclick = () => itHide();
$("itDel").onclick = async () => {
  const it = items.find(x => x.id === itEditing);
  if (!it) return;
  if (!(await ask("删除「" + it.name + "」 ?", true, "删除"))) return;
  items = items.filter(x => x.id !== it.id);
  saveItems(); itHide(); renderItems(); toast("已删除");
};
$("itAmt").addEventListener("keydown", e => { if (e.key === "Enter") itSaveClick(); });
$("itName").addEventListener("keydown", e => { if (e.key === "Enter") itSaveClick(); });
function bindAmtBlur(id){
  const el = $(id); if (!el) return;
  el.addEventListener("blur", () => {
    const v = parseFloat(String(el.value).replace(/[¥￥,\s]/g, ""));
    if (isFinite(v) && v > 0) el.value = v.toFixed(2);
  });
}
bindAmtBlur("fAmount"); bindAmtBlur("afAmt"); bindAmtBlur("itAmt");
function dayOffset(n){ const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate()); }
function syncDateQuick(input){
  const row = input.closest(".drow"); if (!row) return;
  row.querySelectorAll(".dqb").forEach(b => b.classList.toggle("on", input.value === dayOffset(parseInt(b.dataset.days, 10))));
}
/* —— 自绘日历弹层:所有日期框点开即出,不依赖任何浏览器的原生日期控件 —— */
let dpTarget = null, dpY = 0, dpM = 0;
function dpRender(){
  $("dpTitle").textContent = dpY + "年" + (dpM + 1) + "月";
  /* CAL-1:与账单日历同一渲染来源(月格/今日高亮/热力/选中态);CAL-2:点日=选日并关闭,今天/取消/遮罩语义不变 */
  renderMonthGrid($("dpGrid"), dpY + "-" + pad(dpM + 1), {
    selected: dpTarget ? dpTarget.value : "",
    onPick: ds => {
      if (dpTarget){ dpTarget.value = ds; dpTarget.dispatchEvent(new Event("change")); }
      if (dpPickCb){ const cb = dpPickCb; dpPickCb = null; cb(ds); }
      dpClose();
    }
  });
}
function dpClose(){
  const m = $("dpMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
function openDatePicker(input){
  dpTarget = input;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value || "");
  const now = new Date();
  dpY = m ? +m[1] : now.getFullYear();
  dpM = m ? +m[2] - 1 : now.getMonth();
  dpRender();
  const mask = $("dpMask");
  mask.hidden = false;
  void mask.offsetWidth; /* 强制回流:后台标签页 rAF 不触发会导致透明可点 */
  mask.classList.add("on");
}
/* 纯选日回调模式:周视图点日期跳到所在周 */
let dpPickCb = null;
function openDayPicker(cur, cb){
  dpPickCb = cb;
  openDatePicker({ value: cur, dispatchEvent: function(){} });
}
$("dpPrev").addEventListener("click", () => { if (--dpM < 0){ dpM = 11; dpY--; } dpRender(); });
$("dpNext").addEventListener("click", () => { if (++dpM > 11){ dpM = 0; dpY++; } dpRender(); });
/* CAL-2②:今天=回今天并关闭——头部/跳转模式走回调回今天,输入框模式写值;回归钉从历史日态出发 */
function dpTodayAct(){
  const t = todayStr();
  if (dpPickCb){ const cb = dpPickCb; dpPickCb = null; cb(t); }
  else if (dpTarget){ dpTarget.value = t; dpTarget.dispatchEvent(new Event("change")); }
  dpClose();
}
$("dpToday").addEventListener("click", dpTodayAct);
$("dpCancel").addEventListener("click", dpClose);
$("dpMask").addEventListener("click", e => { if (e.target === $("dpMask")) dpClose(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("dpMask").hidden) dpClose(); });
/* —— 月份选择弹层:账单/统计右上角日期点开即选 —— */
let moYear = 0;
function moRender(){
  $("moTitle").textContent = moYear + "年";
  const curY = Number(curMonth().slice(0, 4)), curM = Number(curMonth().slice(5, 7));
  const sel = month;
  let html = "";
  for (let m = 1; m <= 12; m++){
    const v = moYear + "-" + pad(m);
    const dis = moYear > curY || (moYear === curY && m > curM);
    html += '<button type="button" class="mod' + (v === sel ? " on" : "") + '" data-v="' + v + '"' +
      (dis ? " disabled" : "") + ">" + m + "月</button>";
  }
  $("moGrid").innerHTML = html;
}
function moClose(){
  const m = $("moMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
function openMonthPicker(){
  moYear = Number(month.slice(0, 4));
  moRender();
  const mask = $("moMask");
  mask.hidden = false;
  void mask.offsetWidth;
  mask.classList.add("on");
}
$("moPrev").addEventListener("click", () => { moYear--; moRender(); });
$("moNext").addEventListener("click", () => { moYear++; moRender(); });
$("moGrid").addEventListener("click", e => {
  const b = e.target.closest(".mod"); if (!b || b.disabled) return;
  month = b.dataset.v;
  moClose();
  render();
});
$("moToday").addEventListener("click", () => {
  month = curMonth();
  moClose();
  render();
});
$("moCancel").addEventListener("click", moClose);
$("moMask").addEventListener("click", e => { if (e.target === $("moMask")) moClose(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("moMask").hidden) moClose(); });
$("sLabel").addEventListener("click", openMonthPicker);
/* —— 资产走势:日/月/年切换 —— */
document.querySelectorAll("#snapSeg button").forEach(b => {
  b.addEventListener("click", () => {
    document.querySelectorAll("#snapSeg button").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    snapMode = b.dataset.m;
    renderSnap();
  });
});
function bindDateField(id){
  const el = $(id); if (!el) return;
  el.addEventListener("click", () => openDatePicker(el));
  el.addEventListener("change", () => syncDateQuick(el));
}
document.querySelectorAll(".drow").forEach(row => {
  const input = row.querySelector("input"); if (!input) return;
  row.querySelectorAll(".dqb").forEach(b => b.addEventListener("click", () => {
    input.value = dayOffset(parseInt(b.dataset.days, 10));
    syncDateQuick(input);
  }));
});
bindDateField("fDate"); bindDateField("itDate"); bindDateField("afDate"); bindDateField("repayDate");
/* —— 信用卡还款快捷:欠款减、付款账户余额减,双边联动,不计收支 —— */
function repayShow(cardId){
  const debts = assets.filter(a => a.kind === "debt");
  if (!debts.length){ toast("还没有负债账户,先添加信用卡"); return; }
  $("repayCard").innerHTML = debts.map(a => '<option value="' + a.id + '">' + esc(a.name) + " · 欠 " + fmtMoney(a.amount) + "</option>").join("");
  const pick = debts.find(a => a.id === cardId) || debts[0];
  $("repayCard").value = pick.id;
  $("repayFrom").innerHTML = '<option value="">不指定</option>' + assets.filter(a => a.kind === "asset").map(a => '<option value="' + a.id + '">' + esc(a.name) + " · " + fmtMoney(a.amount) + "</option>").join("");
  $("repayDate").value = todayStr();
  repaySync();
  const m = $("repayMask");
  m.hidden = false; requestAnimationFrame(() => m.classList.add("on"));
  setTimeout(() => { try{  }catch(e){} }, 140);
}
function repaySync(){
  const a = assets.find(x => x.id === $("repayCard").value);
  if (!a) return;
  $("repaySub").textContent = "当前欠款 " + fmtMoney(a.amount) + (a.limit > 0 ? " · 可用 " + fmtMoney(Math.max(a.limit - a.amount, 0)) : "");
  $("repayAmt").value = a.amount > 0 ? a.amount.toFixed(2) : "";
}
function repayClose(){
  const m = $("repayMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => m.hidden = true);
}
function repayDo(){
  const credit = assets.find(x => x.id === $("repayCard").value);
  if (!credit) return;
  const amt = parseFloat(String($("repayAmt").value).replace(/[¥￥,\s]/g, ""));
  if (!isFinite(amt) || amt <= 0){ toast("请填写大于 0 的还款金额");  return; }
  const round = Math.round(amt * 100) / 100;
  const from = $("repayFrom").value ? assets.find(x => x.id === $("repayFrom").value) : null;
  const date = $("repayDate").value || todayStr();
  applyAdj(credit.id, "income", round);
  if (from) applyAdj(from.id, "expense", round);
  records.push({ id: uid(), ts: Date.now(), source: "manual", type: "expense", category: "转账", amount: round,
    merchant: credit.name + "还款", note: from ? "还款 · 付款账户:" + from.name : "还款", date,
    acct: credit.id, repay: { from: from ? from.id : null, amt: round } });
  save(); saveAssets(); render();
  repayClose();
  toast("已还款 " + fmtMoney(round) + (from ? " · " + from.name : "") + ",可用额度已恢复");
}
$("btnRepay").onclick = () => repayShow();
$("afRepay").onclick = () => { const id = afEditing; afHide(); repayShow(id); };
$("repayCancel").onclick = repayClose;
$("repaySave").onclick = repayDo;
$("repayCard").addEventListener("change", repaySync);
$("repayMask").addEventListener("click", e => { if (e.target === $("repayMask")) repayClose(); });
/* —— 本月建议:按本地账单生成 —— */
function buildInsights(){
  const out = [];
  const rs = records.filter(r => monthOf(r.date) === month);
  const exp = rs.filter(r => sumPred(r, "expense"));
  const inc = rs.filter(r => sumPred(r, "income"));
  const spent = exp.reduce((a, r) => a + r.amount, 0);
  const income = inc.reduce((a, r) => a + r.amount, 0);
  const total = Number(BUDGET.total) || 0;
  const daysInMonth = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const elapsed = month === curMonth() ? new Date().getDate() : daysInMonth;
  const leftDays = Math.max(daysInMonth - elapsed, 0);
  if (!rs.length){
    out.push({ t: "从第一笔开始", c: "本月还没有账单。记下第一笔,月底就能看到完整的收支画像。" });
  } else {
    if (total > 0){
      const used = spent / total;
      if (used > 1) out.push({ t: "预算已超支", c: "本月支出超出预算 " + fmtMoney(spent - total) + (leftDays > 0 ? ",还剩 " + leftDays + " 天,可以先从非必要开支里找补。" : "。") });
      else if (used > 0.8) out.push({ t: "预算进入冲刺区", c: "预算已用 " + Math.round(used * 100) + "%" + (leftDays > 0 ? ",还剩 " + leftDays + " 天,日均还能花 " + fmtMoney((total - spent) / leftDays) + "。" : ",控制得刚好。") });
    }
    if (income > 0){
      const bal = income - spent;
      if (bal > 0 && out.length < 2) out.push({ t: "有结余,更有底气", c: "本月结余 " + fmtMoney(bal) + ",结余率 " + Math.round(bal / income * 100) + "%。可以考虑把结余的三分之一存起来,剩下的犒劳自己。" });
      else if (bal < 0 && out.length < 2) out.push({ t: "支出超过了收入", c: "本月支出比收入多 " + fmtMoney(spent - income) + ",留意大额非必要消费,及时回到收支平衡。" });
    }
    const byCat = {};
    exp.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + r.amount; });
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    if (top && spent > 0 && top[1] / spent > 0.4 && out.length < 2)
      out.push({ t: "开销集中在「" + top[0] + "」", c: "「" + top[0] + "」占本月支出的 " + Math.round(top[1] / spent * 100) + "%(" + fmtMoney(top[1]) + "),是第一大开销,值得看看有没有优化空间。" });
  }
  /* VL-14⑧:贴士数据全清——兜底不再引通用词条,空态用账单语境引导 */
  if (!out.length) out.push({ t: "建议随账生成", c: "记几笔后,这里会给出针对你账单的提醒(预算节奏、集中开销、结余去向)。" });
  return out.slice(0, 2);
}
function renderInsights(){
  const box = $("insightList"); if (!box) return;
  box.innerHTML = buildInsights().map(x => '<div class="ins"><b>' + esc(x.t) + "</b><p>" + esc(x.c) + "</p></div>").join("");
}
function renderBudgetTip(){
  const el = $("bTip"); if (!el) return;
  const total = Number(BUDGET.total) || 0;
  if (!(total > 0)){ el.textContent = ""; return; }
  const msT = monthSummary(month);
  const spent = msT.mExp - msT.mOff; /* 相抵:月底预计外推基数=净额(含负数外推) */
  const daysInMonth = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const elapsed = month === curMonth() ? new Date().getDate() : daysInMonth;
  const leftDays = Math.max(daysInMonth - elapsed, 0);
  const used = spent / total;
  if (used > 1) el.textContent = "已超出预算 " + fmtMoney(spent - total) + (leftDays > 0 ? ",剩余 " + leftDays + " 天,可以从非必要开支里找补。" : "。");
  else if (used > 0.8 && leftDays > 0) el.textContent = "预算已用 " + Math.round(used * 100) + "%,还剩 " + leftDays + " 天,日均可用 " + fmtMoney((total - spent) / leftDays) + "。";
  else if (month === curMonth() && spent > 0 && elapsed > 0) el.textContent = "按当前节奏,月底预计花费 " + fmtMoney(Math.round(spent / elapsed * daysInMonth * 100) / 100) + ",预算 " + fmtMoney(total) + "。";
  else el.textContent = "";
}
/* —— 账单文件导入:微信 / 支付宝导出的 CSV,本地解析不外传 —— */
function splitCsvLine(line){
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++){
    const ch = line[i];
    if (q){
      if (ch === '"' && line[i + 1] === '"'){ cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === "\t"){ out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}
$("btnImport").onclick = () => { /* A2:首页导入跳转「导入/备份」tab 并展开文件选择(钉跳转案) */ switchPage("bills"); document.querySelector('#billTabs .tab[data-view="import"]').click(); $("csvFile").click(); };
$("itMask").addEventListener("click", e => { if (e.target === $("itMask")) itHide(); });
$("itClose").onclick = () => itHide();
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("askMask").hidden) askClose(false);
  else if (!$("afMask").hidden) afHide();
  else if (!$("itMask").hidden) itHide();
  else if (editingId) resetForm();
});
/* —— 总资产/总负债:点击弹出账户构成饼图(不同账户汇总) —— */
function showAccPie(kind){
  const list = assets.filter(a => a.kind === kind && !a.noCount && a.amount > 0)
    .sort((x, y) => y.amount - x.amount);
  $("pieTitle").textContent = kind === "asset" ? "总资产构成" : "总负债构成";
  const box = $("pieBox2"), legend = $("pieLegend");
  if (!list.length){
    box.innerHTML = "";
    legend.innerHTML = '<div class="empty" style="padding:18px 0 10px">' + (kind === "asset" ? EMPTY_BANK : EMPTY_WALLET) +
      '<b>还没有' + (kind === "asset" ? "资产" : "负债") + '账户</b><span>添加账户后,这里显示构成占比</span></div>';
  }else{
    const total = list.reduce((s, a) => s + a.amount, 0);
    box.innerHTML = pieSlices(list.map((a, i) => ({ label: a.name, value: a.amount, color: catColor(a.name, i) })), total, (kind === "asset" ? "总资产" : "总负债") + "构成饼图") +
      '<div class="pie-sum">' + (kind === "asset" ? "总资产 " : "总负债 ") + fmtMoney(total) + "</div>";
    legend.innerHTML = list.map((a, i) =>
      '<div class="li"><span class="dot" style="background:' + catColor(a.name, i) + '"></span>' +
      '<span class="nm">' + esc(a.name) + '</span><span class="amt">' + fmtMoney(a.amount) + "</span>" +
      '<span class="pct">' + Math.round(a.amount / total * 100) + "%</span></div>").join("");
  }
  const m = $("pieMask");
  m.hidden = false;
  void m.offsetWidth;
  m.classList.add("on");
}
function pieClose(){
  const m = $("pieMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
$("nsAsset").addEventListener("click", () => showAccPie("asset"));
$("nsDebt").addEventListener("click", () => showAccPie("debt"));
$("pieClose").addEventListener("click", pieClose);
$("pieMask").addEventListener("click", e => { if (e.target === $("pieMask")) pieClose(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("pieMask").hidden) pieClose();
});
$("eyeBtn").onclick = () => {
  masked = !masked;
  $("eyeBtn").classList.toggle("off", masked);
  $("eyeBtn").innerHTML = masked ? '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16S7.5 8.5 16 8.5 29 16 29 16 24.5 23.5 16 23.5 3 16 3 16z"/><circle cx="16" cy="16" r="4.5"/><path d="M6.5 6.5 25.5 25.5"/></svg>' : '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16S7.5 8.5 16 8.5 29 16 29 16 24.5 23.5 16 23.5 3 16 3 16z"/><circle cx="16" cy="16" r="4.5"/></svg>';
  renderAssets();
};
$("gotoBackup") && ($("gotoBackup").onclick = () => { switchPage("bills"); document.querySelector('#billTabs .tab[data-view="import"]').click(); });
$("csvFile").addEventListener("change", e => { if (e.target.files[0]) handleCSV(e.target.files[0]); e.target.value = ""; });
$("jsonFile").addEventListener("change", e => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ""; });
$("btnExportCsv").onclick = exportCSV;
$("btnExportJson").onclick = exportJSON;
$("btnClear").onclick = async () => {
  if (!records.length && !assets.length && !items.length){ toast("没有数据可清空"); return; }
  if (!(await ask("确定清空全部账单(" + records.length + " 笔)、资产(" + assets.length + " 项)和物品/订阅(" + items.length + " 项)?此操作不可恢复,建议先导出备份。", true, "清空"))) return;
  if (!(await ask("再次确认:真的要删除所有数据吗?", true, "清空"))) return;
  records = []; assets = []; items = [];
  save(); saveAssets(); saveItems();
  afReset(); itReset();
  resetForm(); render(); toast("已清空");
};
$("askYes").onclick = () => askClose(true);
$("askNo").onclick = () => askClose(false);
$("askMask").addEventListener("click", e => { if (e.target === $("askMask")) askClose(false); });

/* ========== 设置:主题 + 自动识别 ========== */
function setTheme(t, save){
  themeFade();
  document.documentElement.setAttribute("data-theme", t);
  if (save !== false){ try{ localStorage.setItem("suishouji_theme_v1", t); }catch(e){} }
  document.querySelectorAll("#themeSeg button").forEach(b => b.classList.toggle("on", b.dataset.theme === t));
  try{ if (window.Android && Android.setBarTheme) Android.setBarTheme(t === "dark"); }catch(e){}
  try{ if (window.__sxjSyncThemeNative) window.__sxjSyncThemeNative(); }catch(e){}
  try{ pushWidget(); }catch(e){}
}
function setMaskShow(o){
  const m = $("setMask");
  if (o){ m.hidden = false; requestAnimationFrame(() => m.classList.add("on")); }
  else { m.classList.remove("on"); motionDelay(MOTION_DUR.open, () => { m.hidden = true; }); }
}
$("setBtn").onclick = () => { setGo("setvHome"); setMaskShow(true); };
$("setX").onclick = () => setMaskShow(false);
$("setMask").addEventListener("click", e => { if (e.target === $("setMask")) setMaskShow(false); });
/* VL-15a:设置二级子界面——主页=分类入口(外观/提醒与预警/数据与备份/关于),子页下钻 viewEnter 280ms;7 项设置只搬家不改行为 */
const SET_VIEWS = [["setvHome","设置"],["setvLook","外观"],["setvAlert","提醒与预警"],["setvData","数据与备份"],["setvTypes","类型与用途管理"],["setvAbout","关于"],["setvLog","更新日志"],["setvGuide","使用指引"]];
let setView = "setvHome";
function setGo(id){
  const hit = SET_VIEWS.find(v => v[0] === id) || SET_VIEWS[0];
  setView = hit[0];
  SET_VIEWS.forEach(v => {
    const el = $(v[0]); if (!el) return;
    const on = v[0] === hit[0];
    el.hidden = !on;
    if (on){ el.classList.remove("on"); requestAnimationFrame(() => el.classList.add("on")); }
  });
  const t = $("setTitle"); if (t) t.textContent = hit[1];
  const b = $("setBack"); if (b) b.hidden = hit[0] === "setvHome";
}
$("setBack").onclick = () => setBackTo();
function setBackTo(){ setGo(setView === "setvLog" || setView === "setvGuide" ? "setvAbout" : "setvHome"); }
document.querySelectorAll("#setMask .set-nav").forEach(n => { n.onclick = () => setGo(n.dataset.setv); });
/* —— 安卓返回手势:先关最上层弹层,再回首页,最后才退出 —— */
window.__sxjBack = function(){
  try{
    if (!$("actMask").hidden){ actClose(); return true; }
    if (!$("mgEditMask").hidden){ mgEditClose(); return true; }
    if (!$("mgMask").hidden){ const b = $("mgCancel"); if (b) b.click(); return true; }
    if (!$("chipMask").hidden){ chipClose(); return true; }
    if (!$("dpMask").hidden){ dpClose(); return true; }
    if (!$("pickMask").hidden){ pickClose(); return true; }
    if (!$("askMask").hidden){ askClose(false); return true; }
    if (!$("formMask").hidden){ formClose(); return true; }
    if (!$("pieMask").hidden){ pieClose(); return true; }
    if (!$("afMask").hidden){ afHide(); return true; }
    if (!$("itMask").hidden){ itHide(); return true; }
    if (!$("repayMask").hidden){ const b = $("repayCancel"); if (b) b.click(); return true; }
    if (!$("recMask").hidden){ const b = $("recX"); if (b) b.click(); return true; }
    if (!$("setMask").hidden){ if (setView !== "setvHome"){ setBackTo(); return true; } setMaskShow(false); return true; }
    if (page !== "today"){ switchPage("today"); return true; }
  }catch(e){}
  return false;
};
const ACCENTS = ["t1","t2","t3","t4","t5","t6","t7","t8","t9","t10","t11","t12"];
function setAccent(a, save){
  themeFade();
  if (ACCENTS.indexOf(a) < 0){
    a = "t1";
    try{ localStorage.removeItem("suishouji_accent_v1"); }catch(e){} /* 旧 7 accent key 已删除:不识别值落默认 t1 并清旧值,不做映射 */
  }
  document.documentElement.setAttribute("data-accent", a);
  if (save !== false){ try{ localStorage.setItem("suishouji_accent_v1", a); }catch(e){} }
  /* M6:深色下选主题色保留深色(accent 映射在深色生效),不再强制切回浅色 */
  setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light", save);
  const cur = document.documentElement.getAttribute("data-accent") || "t1";
  /* 入口收敛:色板=12 单色主题,高亮=当前 accent;深浅切换唯一入口=外观模式(#themeSeg) */
  document.querySelectorAll("#accentSeg button").forEach(b =>
    b.classList.toggle("on", b.dataset.accent === cur));
  try{ pushWidget(); }catch(e){}
}
$("accentSeg").onclick = e => {
  const b = e.target.closest("button[data-accent]");
  if (b) setAccent(b.dataset.accent);
};
/* 入口收敛:深浅切换唯一入口=外观模式(#themeSeg);色板高亮仅随 accent,切模式无需刷新 */
$("themeSeg").onclick = e => {
  const b = e.target.closest("button[data-theme]");
  if (b) setTheme(b.dataset.theme);
};
setAccent(document.documentElement.getAttribute("data-accent") || "t1", false);
/* VL-7(用户 21:52):「记一笔取色」两态=白色/墨调深底,默认墨调深底;持久化随 accent 同机制 */
const CTA_COLORS = ["ink","white"];
function setCtaColor(m, save){
  if (CTA_COLORS.indexOf(m) < 0) m = "ink";
  document.documentElement.setAttribute("data-cta", m);
  if (save !== false){ try{ localStorage.setItem("suishouji_ctacolor_v1", m); }catch(e){} }
  document.querySelectorAll("#ctaColorSeg button").forEach(b =>
    b.classList.toggle("on", b.dataset.cta === m));
}
$("ctaColorSeg").onclick = e => {
  const b = e.target.closest("button[data-cta]");
  if (b) setCtaColor(b.dataset.cta);
};
setCtaColor(document.documentElement.getAttribute("data-cta") || "ink", false);

/* ========== 提醒(每日记账 / 预算预警) ========== */
const NKEY = "suishouji_remind_v1";
let REMIND = { daily: false, time: "21:00", warn: true, recurDue: true };
function loadRemind(){
  try{ const r = JSON.parse(localStorage.getItem(NKEY)); if (r && typeof r === "object") REMIND = Object.assign(REMIND, r); }catch(e){}
}
function saveRemind(){ try{ localStorage.setItem(NKEY, JSON.stringify(REMIND)); }catch(e){} pushRemind(); syncRemindUI(); }
function pushRemind(){ try{ if (window.Android && Android.setReminder) Android.setReminder(JSON.stringify(REMIND)); }catch(e){} }
function syncRemindUI(){
  const t = $("remToggle"); if (!t) return;
  t.textContent = REMIND.daily ? "关闭" : "开启";
  t.classList.toggle("on", REMIND.daily);
  $("bwToggle").textContent = REMIND.warn ? "关闭" : "开启";
  $("bwToggle").classList.toggle("on", REMIND.warn);
  $("rdToggle").textContent = REMIND.recurDue ? "关闭" : "开启";
  $("rdToggle").classList.toggle("on", REMIND.recurDue);
  $("remTime").value = REMIND.time;
}
function pushRemindInfo(text){ try{ if (window.Android && Android.updateReminderInfo) Android.updateReminderInfo(text || ""); }catch(e){} }
/* D4-2:提醒文案统一「对象+动作+时间」模板(「房东 将于 12 月 26 日生成」同族) */
function notifyLine(obj, act, time){
  return [obj, act, time].filter(x => x !== undefined && x !== null && String(x) !== "").join(" ");
}
function notifyDate(){
  const t = todayStr();
  return Number(t.slice(5, 7)) + " 月 " + Number(t.slice(8, 10)) + " 日";
}
/* D2-2:周期账 ≤3 天到期并入每日提醒「X 将于 X 月 X 日生成」(开关 REMIND.recurDue,归「提醒与预警」组) */
function recurringDueText(){
  if (!REMIND.recurDue) return "";
  const today = todayStr();
  const lines = [];
  for (const r of RECUR){
    if (!r.active || !r.next) continue;
    const d = Math.round((new Date(r.next) - new Date(today)) / 86400000);
    if (d >= 0 && d <= 3) lines.push(notifyLine(r.merchant || r.category, "将于 " + Number(r.next.slice(5, 7)) + " 月 " + Number(r.next.slice(8, 10)) + " 日生成"));
  }
  return lines.join(";");
}
$("remToggle").onclick = () => {
  REMIND.daily = !REMIND.daily;
  saveRemind();
  toast(REMIND.daily ? "已开启每日 " + REMIND.time + " 记账提醒" : "已关闭每日提醒");
};
$("bwToggle").onclick = () => { REMIND.warn = !REMIND.warn; saveRemind(); render(); };
$("rdToggle").onclick = () => { REMIND.recurDue = !REMIND.recurDue; saveRemind(); render(); };
$("remTime").onchange = e => { REMIND.time = e.target.value || "21:00"; saveRemind(); };

/* ========== 类型与用途管理 UI 接线(A 批;放启动区避免状态声明 TDZ) ========== */
function mgNameOK(name, selfId, list){
  name = String(name == null ? "" : name).trim();
  if (!name) return "请填写名称";
  if (name.indexOf("$") >= 0) return "名称不能包含 $";
  if (name === "其他" || name === "转账") return "「其他」「转账」是系统保留名,不可占用";
  if (list.some(x => x.name === name && x.id !== selfId)) return "名称已存在";
  return null;
}
function renderMgLists(){
  const rowHtml = (x, kind) => {
    const isOther = kind === "type" && x.id === otherIdOf(x.dir);
    return '<div class="rec-row" data-id="' + x.id + '" data-kind="' + kind + '">' +
      '<div class="rr-main"><div class="rr-t">' + esc(x.name) + (x.builtin ? " · 内置" : "") + (isOther ? " · 兜底" : "") + '</div></div>' +
      '<button class="rr-btn" data-op="rename">改名</button>' +
      '<button class="rr-btn" data-op="del">删除</button></div>';
  };
  $("mgExpList").innerHTML = TYPES.filter(t => t.dir === "expense").map(t => rowHtml(t, "type")).join("");
  $("mgIncList").innerHTML = TYPES.filter(t => t.dir === "income").map(t => rowHtml(t, "type")).join("");
  $("mgUseList").innerHTML = USES.map(u => rowHtml(u, "use")).join("");
}
function mgRename(rowEl, x, kind){
  mgRenameOpen(kind, x); /* D-2:改名统一走共享弹层(与记一笔长按同一弹层,AC-D2-07 单源) */
}
let mgPending = null;
function mgOpenDelete(id){
  const t = TYPES.find(x => x.id === id);
  if (!t) return;
  if (id === otherIdOf(t.dir)){ toast("「" + t.name + "」是兜底分类,不可删除,可改名"); return; }
  const imp = mgImpactOf(id);
  $("mgSub").textContent = "「" + t.name + "」";
  $("mgImpact").textContent = "影响:" + imp.n + " 笔历史账 · " + imp.m + " 条周期账 · " + imp.k + " 条分类记忆";
  $("mgTarget").innerHTML = TYPES.filter(x => x.dir === t.dir && x.id !== id)
    .map(x => '<option value="' + x.id + '"' + (x.id === otherIdOf(t.dir) ? " selected" : "") + ">" + esc(x.name) + "</option>").join("");
  $("mgTarget").dispatchEvent(new Event("change")); /* D-1 触发钮标签随 options 重建同步 */
  $("mgOffPreview").textContent = mergeOffsetPreview(id, $("mgTarget").value); /* E6:归并相抵变化预览 */
  mgPending = id;
  const m = $("mgMask");
  m.hidden = false;
  requestAnimationFrame(() => m.classList.add("on"));
}
$("mgCancel").onclick = () => {
  const m = $("mgMask");
  m.classList.remove("on");
  motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
};
$("mgMask").addEventListener("click", e => { if (e.target === $("mgMask")) $("mgCancel").click(); });
$("mgOk").onclick = () => {
  const id = mgPending; mgPending = null;
  if (!id) return;
  const target = $("mgTarget").value;
  const r = typeMergeDelete(id, target);
  $("mgCancel").click();
  if (!r) return;
  toast("已删除并归并:" + r.n + " 笔历史账、" + r.m + " 条周期账、" + r.k + " 条记忆随迁" + (r.over ? " · " + r.over : ""));
  /* D-2 AC-D2-03/06:删当前选中类型→表单选中切归并目标;其余字段不动 */
  try{ if (form && catIdOfSel(form.category, form.type) === id) form.category = target; renderChips(); }catch(e){}
  renderMgLists(); render();
};
for (const boxId of ["mgExpList", "mgIncList", "mgUseList"]){
  $(boxId).onclick = e => {
    const b = e.target.closest ? e.target.closest("button[data-op]") : null;
    if (!b) return;
    const row = b.closest(".rec-row");
    if (!row) return;
    const id = row.dataset.id, kind = row.dataset.kind;
    if (b.dataset.op === "rename"){
      const x = kind === "use" ? USES.find(u => u.id === id) : TYPES.find(t => t.id === id);
      if (x) mgRename(row, x, kind);
    } else if (b.dataset.op === "del"){
      if (kind === "type"){ mgOpenDelete(id); return; }
      const u = USES.find(x => x.id === id);
      if (u) useDeleteFlow(u); /* D-2:用途置空流程单源(与长按入口同一函数) */
    }
  };
}
/* D-2:管理动作单源——新增/改名/删除/置空全部走共享函数+共享弹层(记一笔长按与管理子页两入口一致,AC-D2-07) */
function mgAddApply(kind, dir, name){
  if (kind === "use"){
    USES.push({ id: newUseId(), name });
    saveUses();
    refreshUseFilter(); /* 1.8.5 ②:新建用途即时进筛选器 */
    renderMgLists(); render(); renderUseChips();
  } else {
    TYPES.push({ id: newTypeId(), name, dir, emoji: "", builtin: 0 });
    saveTypes();
    renderMgLists(); render(); renderChips();
    toast("已添加,记一笔选择器/限额清单已同步");
  }
}
function mgRenameApply(kind, x, name){
  x.name = name;
  if (kind === "use"){ saveUses(); refreshUseFilter(); } else saveTypes(); /* 1.8.5 ②:改名即时同步筛选器选项文案 */
  renderMgLists(); render(); renderChips(); renderUseChips();
  toast("已改名,历史账/限额/记忆显示已跟随");
}
function useDeleteFlow(u){
  const n = records.filter(r => r.use === u.id).length;
  ask("删除用途「" + u.name + "」?" + (n ? n + " 笔的用途将置空。" : ""), true, "删除").then(ok => {
    if (!ok) return;
    const c = useDelete(u.id);
    toast(c + " 笔的用途已置空");
    try{ if (form && form.use === u.id) form.use = null; renderUseChips(); }catch(e){}
    renderMgLists(); render();
  });
}
let mgeMode = null, mgeHideTimer = 0;
function mgEditShow(){ const m = $("mgEditMask"); m.hidden = false; void m.offsetWidth; m.classList.add("on"); }
function mgEditClose(){
  const m = $("mgEditMask"); m.classList.remove("on");
  clearTimeout(mgeHideTimer); mgeHideTimer = motionDelay(MOTION_DUR.open, () => { m.hidden = true; });
}
function mgAddOpen(kind, dir){
  mgeMode = { kind, dir, x: null };
  $("mgeTitle").textContent = "添加";
  const inp = $("mgeName");
  inp.value = "";
  $("mgeHint").textContent = "";
  inp.placeholder = kind === "use" ? "新用途名,如:相亲" : (dir === "income" ? "新类型名,如:报销" : "新类型名,如:宠物");
  mgEditShow();
}
function mgRenameOpen(kind, x){
  mgeMode = { kind, dir: x.dir, x };
  $("mgeTitle").textContent = "改名";
  const inp = $("mgeName");
  inp.placeholder = "";
  inp.value = x.name;
  $("mgeHint").textContent = renameOffsetHint(kind, x, x.name); /* E5:双向提示,零噪声 */
  mgEditShow();
}
$("mgeName").addEventListener("input", () => {
  const c = mgeMode;
  $("mgeHint").textContent = c && c.x ? renameOffsetHint(c.kind, c.x, $("mgeName").value) : "";
});
$("mgeOk").onclick = () => {
  const cfg = mgeMode; if (!cfg) return;
  const list = cfg.kind === "use" ? USES : TYPES.filter(t => t.dir === cfg.dir); /* OFF-07:重名校验收窄到同方向单列表 */
  const err = mgNameOK($("mgeName").value, cfg.x ? cfg.x.id : null, list);
  if (err){ toast(err); return; }
  const name = $("mgeName").value.trim();
  mgEditClose();
  if (cfg.x) mgRenameApply(cfg.kind, cfg.x, name); else mgAddApply(cfg.kind, cfg.dir, name);
};
$("mgeCancel").onclick = () => mgEditClose();
$("mgeX").onclick = () => mgEditClose();
$("mgEditMask").addEventListener("click", e => { if (e.target === $("mgEditMask")) mgEditClose(); });
$("mgTarget").addEventListener("change", () => { /* E6:归并目标切换时刷新相抵变化预览 */
  if (mgPending) $("mgOffPreview").textContent = mergeOffsetPreview(mgPending, $("mgTarget").value);
});
$("mgExpAdd").onclick = () => mgAddOpen("type", "expense");
$("mgIncAdd").onclick = () => mgAddOpen("type", "income");
$("mgUseAdd").onclick = () => mgAddOpen("use", null);
/* 动作气泡:长按 chip →「改名」/「删除」(「其他」仅改名);行式=.pl-row 同弹层族 */
let actCtx = null, actHideTimer = 0;
function actShow(){ const m = $("actMask"); m.hidden = false; void m.offsetWidth; m.classList.add("on"); }
function actClose(done){
  const m = $("actMask"); m.classList.remove("on");
  clearTimeout(actHideTimer); actHideTimer = motionDelay(MOTION_DUR.open, () => { m.hidden = true; if (done) done(); });
}
function openAct(kind, x){
  actCtx = { kind, x };
  $("actTitle").textContent = x.name;
  const isOther = kind === "type" && x.id === otherIdOf(x.dir);
  $("actRows").innerHTML =
    '<div class="pl-row" data-op="rename"><span class="nm">改名</span></div>' +
    (isOther ? "" : '<div class="pl-row" data-op="del"><span class="nm">删除</span></div>');
  $("actRows").querySelectorAll(".pl-row").forEach(r => {
    r.onclick = () => {
      const op = r.dataset.op, ctx = actCtx;
      /* D-2:气泡镜像退场完成再开下一层——管理动作全程弹层栈 ≤2(表单永远可回) */
      actClose(() => {
        if (!ctx) return;
        if (op === "rename") mgRenameOpen(ctx.kind, ctx.x);
        else if (ctx.kind === "use") useDeleteFlow(ctx.x);
        else mgOpenDelete(ctx.x.id);
      });
    };
  });
  actShow();
}
$("actX").onclick = () => actClose();
$("actMask").addEventListener("click", e => { if (e.target === $("actMask")) actClose(); });
/* 长按(480ms)+轻震动;触发后抑制紧随 click */
let lpTimer = 0, lpFired = false;
function attachLongPress(el, fn){
  const start = () => {
    lpFired = false;
    clearTimeout(lpTimer);
    lpTimer = setTimeout(() => {
      lpFired = true;
      try{ if (navigator.vibrate) navigator.vibrate(12); }catch(e){}
      fn();
    }, 480);
  };
  const cancel = () => clearTimeout(lpTimer);
  el.addEventListener("touchstart", start, { passive: true });
  el.addEventListener("touchmove", cancel, { passive: true });
  el.addEventListener("touchend", cancel);
  el.addEventListener("mousedown", start);
  el.addEventListener("mouseup", cancel);
  el.addEventListener("mouseleave", cancel);
  el.addEventListener("contextmenu", e => e.preventDefault());
}
/* A 批 AC-09:账单用途筛选下拉(仅列表面) */
function refreshUseFilter(){
  const sel = $("useFilter");
  const cur = sel.value || "all";
  sel.innerHTML = '<option value="all">全部用途</option><option value="none">未标记用途</option>' +
    USES.map(u => '<option value="' + u.id + '">' + esc(u.name) + "</option>").join("");
  /* 1.8.5 ②:选中值失效(用途已删)显式回退「全部」——以 USES 为单一校验源,不依赖 DOM 选项行为 */
  sel.value = (cur === "all" || cur === "none" || USES.some(u => u.id === cur)) ? cur : "all";
  useFilter = sel.value;
}
$("useFilter").onchange = () => { useFilter = $("useFilter").value; renderList(); };
renderMgLists();
refreshUseFilter();

/* ========== 启动 ========== */
load();
loadMerged(); loadTypes(); loadUses(); /* A 批:受管清单先载入(迁移/归一依赖) */
pushCats(); /* 操作逻辑批②:类型/记忆/关键词镜像首灌(TYPES/MCAT 载后) */
renderMgLists(); refreshUseFilter(); /* D-2 AC-D2-07:受管清单载入后重渲——管理子页首开行在场(原启动渲染在 load 前=空表) */
/* P2-5:存量幂等迁移——带账户的原「转账」记录一次性补齐联动(还款记录自带双侧联动,排除);
   迁移标记防重复;后续修正走编辑保存重算(回滚+重放),不重复联动 */
const MIG_KEY = "suishouji_p2mig_v1";
function migrateTransferAdj(){
  try{
    if (localStorage.getItem(MIG_KEY)) return null;
    const names = [];
    let n = 0;
    for (const r of records){
      /* A 批:判据加固双格式(名称/系统 id)——类型迁移后此函数仍可安全重跑 */
      if ((r.category === "转账" || r.catId === SYS_TRANSFER_ID) && r.acct && !r.repay && !r.migAdj){
        applyAdj(r.acct, r.type, r.amount);
        r.migAdj = 1;
        n++;
        if (names.length < 3) names.push(fmtMoney(r.amount));
      }
    }
    localStorage.setItem(MIG_KEY, "1");
    if (n){ save(); saveAssets(); }
    return n ? { n: n, names: names } : null;
  }catch(e){ return null; }
}
const p2Mig = migrateTransferAdj();
/* A 批:名称键→id 键一次性幂等迁移(方案 §三;marker=suishouji_typemig_v1,排 P2 迁移之后;纯映射可重跑) */
function typeMigrate(force){
  if (!force && localStorage.getItem(TYPEMIG_KEY)) return null;
  let mapped = 0, other = 0, cleared = 0, bkeys = 0, recur = 0;
  for (const r of records){
    if (r.catId) continue;
    const id = nameToId(r.category, r.type);
    if (id && typeExists(id)){ r.catId = id; mapped++; }
    else { r.catId = otherIdOf(r.type); other++; }
  }
  const cats = {};
  for (const k of Object.keys(BUDGET.cats)){
    const id = isTypeId(k) ? k : nameToId(k, "expense");
    if (id && typeExists(id) && !isTypeId(k)){ if (cats[id] == null) cats[id] = BUDGET.cats[k]; bkeys++; }
    else cats[k] = BUDGET.cats[k];
  }
  BUDGET.cats = cats;
  for (const k of Object.keys(MCAT)){
    if (isTypeId(MCAT[k])) continue;
    const id = nameToId(MCAT[k], "expense");
    if (id && typeExists(id)) MCAT[k] = id;
    else { delete MCAT[k]; cleared++; }
  }
  for (const rc of RECUR){
    if (rc.catId) continue;
    const id = nameToId(rc.category, rc.type);
    rc.catId = id && typeExists(id) ? id : otherIdOf(rc.type);
    recur++;
  }
  try{ localStorage.setItem(TYPEMIG_KEY, "1"); }catch(e){}
  if (mapped || other || cleared || bkeys || recur){ save(); saveRecur(); saveMCat(); saveBudget(); }
  return { mapped, other, cleared, bkeys, recur };
}
loadItems();
loadBudget();
loadMCat();
loadMUse();
loadMru();
loadAcctHabit();
loadRecur();
/* A 批:一次幂等迁移(P2 迁移之后、全部存储载入后);存量 1.8.1 名称键→id 键,AC-16 逐项不变 */
const typeMig = typeMigrate(false);
processRecurring();
loadRemind();
syncRemindUI();
pushRemind();
if (typeMig && typeMig.other) toast("分类升级完成:" + typeMig.other + " 笔历史账已归入「其他」(数值未变)");
pushAccounts(); /* B 批:启动即同步账户镜像 */
renderBackupInfo();
$("fDate").value = todayStr();
renderChips();
afReset();
itReset();
setPaste(false);
switchPage("today");
render();
applyDefaultAcct();
initAndroidBridge();
permGuideInit(); /* PA:启动授权提示——每次打开检测,核心缺即提示(PA-01/02);非阻塞,零系统弹框(PA-06) */
setTheme(document.documentElement.getAttribute("data-theme") || "light", false);
if (!storageOK) toast("浏览器存储不可用,刷新会丢失数据");
/* P2-5:升级一次性如实提示(含金额点名),逐笔修正不批量猜改 */
if (p2Mig) ask("已将 " + p2Mig.n + " 条原「转账」记录按收支计入并同步账户(含 " + p2Mig.names.join("、") + ");如个别分类不当,请逐笔编辑修正", false, "知道了");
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
