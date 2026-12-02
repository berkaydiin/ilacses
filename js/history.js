// Son okutulan kutular (en fazla 30). Yalnızca bu telefonda tutulur.
const KEY = 'ilacses.gecmis.v1';
const MAX = 30;

// Uygulama açılışta şifreli kasayı verir (js/kasa.js); verilmezse düz localStorage
let store = null;
export function setHistoryStorage(s) { store = s; }
const st = () => store || globalThis.localStorage;
function read() { try { return JSON.parse(st().getItem(KEY)) || []; } catch { return []; } }
function write(list) { try { st().setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* yok */ } }

export function addScan({ raw, gtin, title, level, expiry }) {
  const list = read().filter((x) => !(x.raw === raw && Date.now() - x.ts < 60000));   // aynı kutu art arda yazılmaz
  list.unshift({ raw, gtin, title, level, expiry: expiry || null, ts: Date.now() });
  write(list);
}
export function listScans() { return read(); }
export function clearScans() { write([]); }
