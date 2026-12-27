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
