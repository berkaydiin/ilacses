// İlaç adı veritabanı (GTIN -> ad). Telefonda IndexedDB'de durur, internet gerekmez.
// Kaynak: TİTCK'nin yayımladığı ilaç listeleri (Excel) ya da barkod ve ilaç adı sütunu olan
// herhangi bir Excel/CSV dosyası. İçe aktarma, sütunları başlıklarından kendisi bulur.

import { toGtin14, isValidGtin } from './gs1.js';

const DB_NAME = 'ilacses';
const STORE = 'urunler';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('IndexedDB yok'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'gtin' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
};

export async function lookup(gtin) {
  try { return (await tx('readonly', (s) => s.get(gtin))) || null; } catch { return null; }
}

export async function count() {
  try { return await tx('readonly', (s) => s.count()); } catch { return 0; }
}

export async function clearProducts() { index = null; await tx('readwrite', (s) => s.clear()); }

export async function putMany(items) {
  index = null;
  const chunk = 2000;
  for (let i = 0; i < items.length; i += chunk) {
    await tx('readwrite', (s) => { for (const it of items.slice(i, i + chunk)) s.put(it); });
  }
  return items.length;
}

const norm = (s) => String(s ?? '').toLocaleUpperCase('tr-TR')
  .replace(/İ/g, 'I').replace(/Ç/g, 'C').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O')
  .replace(/\s+/g, ' ').trim();

/**
 * Satırlar (dizi dizisi) içinden başlık satırını ve barkod/ad sütunlarını bulur.
 * Başlık bulunamazsa, içeriğe bakar: 13 haneli sayıların çoğunlukta olduğu sütun barkod,
 * en uzun metinlerin olduğu sütun ad kabul edilir.
 */
export function rowsToProducts(rows, source = 'içe aktarma') {
  const isCode = (v) => /^\d{8,14}$/.test(String(v ?? '').replace(/\s/g, '').replace(/\.0$/, ''));
  let headerRow = -1, codeCol = -1, nameCol = -1, ingCol = -1;
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const row = rows[r] || [];
    const cells = row.map(norm);
    const c = cells.findIndex((x) => /BARKOD|GTIN|BARCODE/.test(x));
    const n = cells.findIndex((x, i) => i !== c && /(ILAC|URUN|PREPARAT|ITEM|PRODUCT).*(ADI?\b|ISIM|NAME)|^ADI?$|^ILAC$|^URUN$|^ISIM$/.test(x));
    if (c >= 0 && n >= 0) { headerRow = r; codeCol = c; nameCol = n; ingCol = cells.findIndex((x) => /ETKIN MADDE|ETKEN MADDE|ACTIVE/.test(x)); break; }
  }
  if (headerRow < 0) {
    const sample = rows.slice(0, 200);
    const cols = Math.max(...sample.map((r) => (r || []).length), 0);
    let bestCode = -1, bestCodeN = 0, bestName = -1, bestLen = 0;
    for (let c = 0; c < cols; c++) {
      let nCode = 0, len = 0, nText = 0;
      for (const r of sample) {
        const v = r?.[c];
        if (isCode(v)) nCode++;
        else if (typeof v === 'string' && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(v)) { len += v.length; nText++; }
      }
      if (nCode > bestCodeN) { bestCodeN = nCode; bestCode = c; }
      const avg = nText ? len / nText : 0;
      if (nText > sample.length * 0.3 && avg > bestLen) { bestLen = avg; bestName = c; }
    }
    codeCol = bestCode; nameCol = bestName;
  }
  if (codeCol < 0 || nameCol < 0) throw new Error('Dosyada barkod ve ilaç adı sütunları bulunamadı.');

  const out = new Map();
  let skipped = 0;
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const code = String(row[codeCol] ?? '').replace(/\s/g, '').replace(/\.0$/, '');
    const name = String(row[nameCol] ?? '').trim();
    if (!isCode(code) || !name) { skipped++; continue; }
    const gtin = toGtin14(code);
    if (!isValidGtin(gtin)) { skipped++; continue; }
    const ingredient = ingCol >= 0 ? String(row[ingCol] ?? '').trim() : '';
    if (!out.has(gtin)) out.set(gtin, { gtin, name, ingredient, source });
  }
  return { products: [...out.values()], skipped, columns: { codeCol, nameCol, ingCol, headerRow } };
}

let xlsxLoading = null;
function loadXlsx() {
  if (globalThis.XLSX) return Promise.resolve(globalThis.XLSX);
  if (!xlsxLoading) {
    xlsxLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/xlsx.full.min.js', import.meta.url).href;
      s.onload = () => resolve(globalThis.XLSX);
      s.onerror = () => { xlsxLoading = null; reject(new Error('Excel okuyucu yüklenemedi')); };
      document.head.appendChild(s);
    });
  }
  return xlsxLoading;
}

/** Excel (.xlsx/.xls) ya da CSV dosyasını okuyup veritabanına ekler */
export async function importFile(file, onProgress) {
  onProgress?.('Dosya okunuyor');
  let rows;
  if (/\.json$/i.test(file.name)) {
    const j = JSON.parse(await file.text());
    const list = Array.isArray(j) ? j : j.products;
    rows = [['BARKOD', 'İLAÇ ADI'], ...list.map((p) => [p.gtin || p.barkod, p.name || p.ad])];
  } else {
    const XLSX = await loadXlsx();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false, cellText: true });
    rows = [];
    for (const name of wb.SheetNames) {
      const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      if (sheetRows.length > rows.length) rows = sheetRows;   // en büyük sayfayı kullan
    }
  }
  onProgress?.('Sütunlar bulunuyor');
  const res = rowsToProducts(rows, file.name);
  onProgress?.(`${res.products.length} ilaç kaydediliyor`);
  await putMany(res.products);
  return res;
}

export async function loadDemo() {
  const r = await fetch(new URL('../data/demo.json', import.meta.url));
  const j = await r.json();
  await putMany(j.products.map((p) => ({ gtin: p.gtin, name: p.name, source: 'demo' })));
  return j.products;
}

/**
 * Uygulamayla birlikte gelen liste (data/ilaclar.json) ilk açılışta, sonra da liste sürümü
 * değiştiğinde IndexedDB'ye yazılır. Dosya tools/build_db.py ile TİTCK listesinden üretilir.
 * onProgress(yazılan, toplam) ile ilerleme bildirilir.
 */
const BUNDLE_KEY = 'ilacses.paketListe';
// Liste biçimi değişince (ör. ATC kodu sütunu eklendi) aynı tarihli liste de yeniden yüklensin
const BUNDLE_FORMAT = 'b2';
export async function ensureBundled(onProgress) {
  try {
    let have = null;
    try { have = localStorage.getItem(BUNDLE_KEY); } catch { /* yok */ }
    if (have === 'kapali') return 0;           // kullanıcı listeyi kendisi sildi
    if (have) {
      try {
        const v = await (await fetch(new URL('../data/ilaclar-surum.json', import.meta.url))).json();
        if (`${v.version}/${BUNDLE_FORMAT}` === have && (await count()) > 0) return 0;
      } catch { if ((await count()) > 0) return 0; }   // internet yok: eldeki liste yeterli
    }
    const r = await fetch(new URL('../data/ilaclar.json', import.meta.url));
    if (!r.ok) return 0;
    const j = await r.json();
    const version = `${j.version || j.built || ''}/${BUNDLE_FORMAT}`;
    if (have === version && (await count()) > 0) return 0;
    const src = j.source || 'paket';
    const list = j.rows
      ? j.rows.map(([gtin, name, ingredient, atc]) => ({ gtin, name, ingredient: ingredient || '', atc: atc || '', source: src }))
      : (Array.isArray(j) ? j : j.products || []).map((p) => ({ gtin: p.gtin, name: p.name, ingredient: p.ingredient || '', source: src }));
    if (!list.length) return 0;
    const chunk = 4000;
    for (let i = 0; i < list.length; i += chunk) {
      await putMany(list.slice(i, i + chunk));
      onProgress?.(Math.min(list.length, i + chunk), list.length);
    }
    try { localStorage.setItem(BUNDLE_KEY, version); } catch { /* yok */ }
    return list.length;
  } catch { return 0; }
}

export function bundledVersion() { try { const v = localStorage.getItem(BUNDLE_KEY); return v === 'kapali' ? null : v?.split('/')[0] || v; } catch { return null; } }
/** Kullanıcı listeyi sildiyse uygulama açılışta geri yüklemesin */
export function setBundleEnabled(on) { try { if (on) localStorage.removeItem(BUNDLE_KEY); else localStorage.setItem(BUNDLE_KEY, 'kapali'); } catch { /* yok */ } }
export function bundleDisabled() { try { return localStorage.getItem(BUNDLE_KEY) === 'kapali'; } catch { return false; } }

// ---- Adla arama: kutusu elde olmayan ilacı (ör. reçeteden) dolaba eklemek için ----
const fold = (t) => String(t || '').toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u')
  .replace(/[^a-z0-9%]+/g, ' ').trim();
let index = null, benzerDizin = null;
export async function loadIndex() {
  if (index) return index;
  const all = await tx('readonly', (s) => s.getAll());
  return dizinKur(all || []);
}
/** Arama dizinini verilen listeden kurar (testler ve ölçümler listeyi doğrudan verir) */
export function dizinKur(list) {
  index = list.map((p) => ({ p, words: fold(p.name).split(' '), ing: fold(p.ingredient) }));
  benzerDizin = null;
  return index;
}
export function invalidateIndex() { index = null; benzerDizin = null; }

/**
 * "parol 500" -> adı "parol" ile başlayan ve içinde "500" geçen ilaçlar.
 * Her sorgu kelimesi adın bir kelimesinin başıyla (ya da etken maddeyle) eşleşmeli.
 */
export async function search(query, limit = 30) {
  const q = fold(query).split(' ').filter(Boolean);
  if (!q.length) return [];
  const idx = await loadIndex();
  const out = [];
  for (const e of idx) {
    let score = 0, ok = true;
    for (const t of q) {
      const wi = e.words.findIndex((w) => w.startsWith(t));
      if (wi === 0) score += 3; else if (wi > 0) score += 1;
      else if (t.length >= 4 && e.ing.includes(t)) score += 1;
      else { ok = false; break; }
    }
    if (ok) out.push({ ...e.p, score });
  }
  out.sort((a, b) => b.score - a.score || a.name.length - b.name.length || a.name.localeCompare(b.name, 'tr'));
  return out.slice(0, limit);
}

// ---- Sesçe benzer adla arama ----
// Sesle yazmada telefon, sözlüğünde olmayan ilaç adlarını bildiği bir kelimeye çevirir ("Parol" -> "parole",
// "Arveles" -> "ar veles"); elle yazarken de ad çoğu kez duyulduğu gibi yazılır ("kalpol"). Tam eşleşme çıkmazsa
// sorgu, listedeki adların ses anahtarlarıyla karşılaştırılır.

/** Yazımı sese yaklaştırır: boşluk ve rakam atılır, yabancı yazımlar Türkçe okunuşa çevrilir, ikiz harf teke iner */
export function sesAnahtari(t) {
  return fold(t).replace(/[^a-z]/g, '')
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/qu/g, 'k').replace(/q/g, 'k')
    .replace(/w/g, 'v').replace(/x/g, 'ks').replace(/sch|sh/g, 's').replace(/y(?=[^aeiou]|$)/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

// Birbirine karışan sesler: yer değiştirmesi yarım hata sayılır
const YAKIN = new Set(['ck', 'cg', 'kg', 'cs', 'cz', 'sz', 'cj', 'bp', 'dt', 'fv', 'mn', 'ei', 'ou', 'ae', 'iy', 'uv']
  .flatMap((c) => [c, c[1] + c[0]]));
const UNLU = new Set('aeiou');
const ekSil = (c) => (c === 'h' ? 0.5 : UNLU.has(c) ? 0.75 : 1);       // h ve ünlüler kolay düşer ya da eklenir

/** Ağırlıklı düzenleme uzaklığı; sinir aşılınca erken bırakır (Infinity döner) */
export function sesUzakligi(a, b, sinir = Infinity) {
  if (Math.abs(a.length - b.length) > sinir + 1) return Infinity;
  let once = [0];
  for (let j = 1; j <= b.length; j++) once[j] = once[j - 1] + ekSil(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const sat = [once[0] + ekSil(a[i - 1])];
    let enAz = sat[0];
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      const deg = x === y ? 0 : YAKIN.has(x + y) ? 0.5 : 1;
      sat[j] = Math.min(once[j - 1] + deg, once[j] + ekSil(x), sat[j - 1] + ekSil(y));
      if (sat[j] < enAz) enAz = sat[j];
    }
    if (enAz > sinir) return Infinity;
    once = sat;
  }
  return once[b.length];
}

// Sorgudaki bu kelimeler ad değildir ("parol beş yüz miligram tablet")
const AD_DEGIL = new Set(['mg', 'miligram', 'ml', 'mililitre', 'gr', 'gram', 'mcg', 'mikrogram', 'tablet', 'tb', 'kapsul', 'surup', 'damla',
  'krem', 'merhem', 'film', 'ilac', 'ilaci', 'ilacim', 'adet', 'lik', 'luk', 'bir', 'iki', 'uc', 'dort', 'bes', 'alti', 'yedi', 'sekiz',
  'dokuz', 'on', 'yirmi', 'otuz', 'kirk', 'elli', 'altmis', 'yetmis', 'seksen', 'doksan', 'yuz', 'bin', 'bucuk']);

function benzerDizinKur(idx) {
  const ad = new Map(), etken = new Map();
  const ekle = (m, k, e) => { if (k.length < 3) return; let d = m.get(k); if (!d) m.set(k, d = []); d.push(e); };
  for (const e of idx) {
    const w = e.words;
    ekle(ad, sesAnahtari(w[0]), e);
    // Kısa ilk parça çoğu kez adın yarısıdır: "A-FERIN" -> "aferin", "CO-DIOVAN" -> "codiovan"
    if (w[0].length <= 3 && w[1] && /^[a-z]+$/.test(w[1])) ekle(ad, sesAnahtari(w[0] + w[1]), e);
    for (const t of e.ing.split(' ')) if (t.length >= 5 && !/\d/.test(t)) ekle(etken, sesAnahtari(t), e);
  }
  return { ad, etken };
}

/**
 * Tam eşleşme bulunamayan sorgu için sesçe en yakın ilaç adları.
 * Döner: { rows: [...ilaçlar], adlar: ['PAROL', ...], puan: 0..1 (küçük olan daha yakın) } ya da null.
 */
export async function searchSimilar(query, limit = 30) {
  const idx = await loadIndex();
  benzerDizin ||= benzerDizinKur(idx);
  // "olmecomp40", "f200": tanıyıcı adla sayıyı bitişik yazabilir
  const kelimeler = fold(query).replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').split(' ').filter(Boolean);
  const sayilar = kelimeler.filter((t) => /^\d/.test(t));
  const harfli = kelimeler.filter((t) => /^[a-z]+$/.test(t) && !AD_DEGIL.has(t));
  if (!harfli.length) return null;
  // Tanıyıcı adı böler ("ar veles") ya da yanına kelime ekler: ilk kelime, ilk iki, ilk üç ve hepsi denenir
  const bicimler = [...new Set([harfli[0], harfli.slice(0, 2).join(''), harfli.slice(0, 3).join(''), harfli.join('')].map(sesAnahtari))].filter((b) => b.length >= 3);
  if (!bicimler.length) return null;
  const adaylar = [];
  const tara = (harita, ceza) => {
    for (const [k, liste] of harita) {
      let enIyi = Infinity;
      for (const b of bicimler) {
        const uz = Math.max(b.length, k.length), sinir = Math.min(2.5, 0.3 * uz);
        const d = sesUzakligi(b, k, sinir);
        if (d <= sinir && d / uz < enIyi) enIyi = d / uz;
      }
      if (enIyi < Infinity) adaylar.push({ k, liste, puan: enIyi + ceza });
    }
  };
  tara(benzerDizin.ad, 0); tara(benzerDizin.etken, 0.05);
  if (!adaylar.length) return null;
  adaylar.sort((a, b) => a.puan - b.puan || a.k.length - b.k.length);
  const secilen = adaylar.filter((a) => a.puan <= adaylar[0].puan + 0.1).slice(0, 6);
  const gorulen = new Set(), rows = [], adlar = [];
  for (const a of secilen) {
    // Gösterilecek ad: o gruptaki kutularda en sık geçen ilk kelime ("PAROL-K" değil "PAROL"; "A-FERIN" bütün kalır)
    const say = new Map();
    for (const e of a.liste) { const w = e.p.name.trim().split(/[\s,]+/)[0]; say.set(w, (say.get(w) || 0) + 1); }
    const ilk = [...say].sort((x, y) => y[1] - x[1] || x[0].length - y[0].length)[0][0];
    if (!adlar.includes(ilk)) adlar.push(ilk);
    for (const e of a.liste) {
      if (gorulen.has(e.p.gtin)) continue;
      gorulen.add(e.p.gtin);
      const sayiUyar = sayilar.length ? sayilar.every((n) => e.words.some((w) => w.startsWith(n))) : false;
      rows.push({ ...e.p, puan: a.puan, sayiUyar });
    }
  }
  rows.sort((x, y) => x.puan - y.puan || (y.sayiUyar - x.sayiUyar) || x.name.length - y.name.length || x.name.localeCompare(y.name, 'tr'));
  return { rows: rows.slice(0, limit), adlar, puan: adaylar[0].puan };
}

