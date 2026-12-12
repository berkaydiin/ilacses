// İlaç dolabı: kullanıcının kendi ilaçları, kutuları, doz saatleri ve "aldım" kayıtları.
// Tarama sonucunu değerlendirip ne söyleneceğine burada karar verilir.
// Bu dosya tarayıcıya bağımlı değildir; Node'da test edilebilir.

import { drugGroup } from './atc-gruplari.js';
import { expiryText, spanText, durationText, clockText, slotName, speakableName, speakableIngredient, ingredientTr, displayName, AYLAR } from './tr.js';

const KEY = 'ilacses.dolap.v1';
const HOUR = 3600000, DAY = 24 * HOUR;
export const NEAR_EXPIRY_DAYS = 30;

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

function safeStorage() {
  try {
    const t = '__t';
    globalThis.localStorage.setItem(t, t);
    globalThis.localStorage.removeItem(t);
    return globalThis.localStorage;
  } catch { return memoryStorage(); }
}

/** Kutunun dolaptaki anahtarı: seri numarası (her kutuda tekil) ya da parti + tarih */
export function boxKey(parsed) {
  return parsed.serial || `parti-${parsed.batch || ''}-${parsed.expiry?.iso || ''}`;
}

const boxEnd = (b) => new Date(b.expiry.year, b.expiry.month - 1, b.expiry.day, 23, 59, 59);

/**
 * İlaç adından kutudaki adet: "PAROL 500 MG 20 TB" -> 20, "Parasetamol 500 mg 20 tablet" -> 20.
 * Sıvı ve krem gibi sayılamayan ürünlerde null döner (stok tahmini yapılmaz).
 */
const COUNTABLE = 'F\\.?\\s?TB|FTB|FİLM\\s*(?:KAPLI\\s*)?(?:TB|TABLET)|EFF\\.?\\s?TB|EFERVESAN\\s*TABLET|TABLET|TBL|TAB|TB|KAPSÜL|KAPSUL|KAPS|KAP|KPS|DRAJE|SAŞE|SASE|FİTİL|FITIL|SUPP?|PASTİL|PASTIL|AMPUL|AMP';
const RE_TAIL = new RegExp(`[,(]\\s*(\\d{1,3})\\s*(?:ADET|${COUNTABLE})\\b`);
const RE_FORM = new RegExp(`(?:${COUNTABLE})\\b`);
const RE_INLINE = new RegExp(`(\\d{1,3})\\s*(?:ADET\\s*)?(?:${COUNTABLE})\\b`);

export function packCount(name) {
  const s = String(name || '').toLocaleUpperCase('tr-TR');
  if (!RE_FORM.test(s)) return null;                 // şurup, krem, solüsyon: sayılamaz
  const m = s.match(RE_TAIL) || s.match(RE_INLINE);
  if (!m) return null;
  const n = +m[1];
  return n >= 1 && n <= 500 ? n : null;
}

// ---- Etken madde karşılaştırma ----
// Listelerde aynı madde farklı yazılabiliyor: "dekzametazon" / "dexamethasone", "parasetamol" / "paracetamol".
// Her iki tarafı aynı kaba yazıma çevirip tuz adlarını (hidroklorür, besilat...) atıyoruz.
const SALT_WORDS = (('hcl hidroklorur hidroklorid hydrochloride hidrobromur hydrobromide sodyum sodium disodyum potasyum potassium dipotasyum ' +
  'kalsiyum calcium magnezyum magnesium mesilat mesylate besilat besylate maleat maleate tartarat tartrate fumarat fumarate hemifumarat ' +
  'suksinat succinate sitrat citrate asetat acetate fosfat phosphate sulfat sulphate sulfate bromur bromide klorur chloride nitrat nitrate ' +
  'monohidrat monohydrate dihidrat dihydrate trihidrat trihydrate hemihidrat seskihidrat anhidr anhidrus anhydrous tuzu olarak baz base esdeger ' +
  'trometamol lizin arjinin').split(' '));

function canon(w) {
  let s = w.toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/[âà]/g, 'a').replace(/î/g, 'i')
    .replace(/[^a-z]/g, '');
  s = s.replace(/ph/g, 'f').replace(/th/g, 't').replace(/x/g, 'ks').replace(/qu/g, 'kv')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/y/g, 'i').replace(/w/g, 'v');
  if (s.length > 4) s = s.replace(/e$/, '');
  return s.replace(/(.)\1+/g, '$1');
}

// Tuz adları da aynı kaba yazıma çevrilerek karşılaştırılır ("hcl" -> "hkl")
const SALTS = new Set(SALT_WORDS.map(canon));

/** "Linagliptin, Metformin hidroklorür" -> Set{"linagliptin", "metformin"} */
export function ingredientKeys(text) {
  const keys = new Set();
  for (const part of String(text || '').split(/,|\+|\/|;|\s+ve\s+|\s+and\s+/i)) {
    const words = part.split(/\s+/).map(canon).filter((w) => w.length >= 3 && !SALTS.has(w));
    if (words.length) keys.add(words.join(' '));
  }
  return keys;
}

export function sharedIngredients(a, b) {
  const kb = ingredientKeys(b);
  return [...ingredientKeys(a)].filter((k) => kb.has(k));
}

const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const atMinutes = (base, min) => { const d = new Date(base); d.setHours(0, 0, 0, 0); d.setMinutes(min); return d; };

export class Cabinet {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.state = this.#load();
  }

  #load() {
    try {
      const s = JSON.parse(this.storage.getItem(KEY));
      if (s && s.meds) return { meds: s.meds, log: s.log || [] };
    } catch { /* bozuk veri: sıfırdan başla */ }
    return { meds: {}, log: [] };
  }

  save() {
    // Son 90 günün kayıtlarını tut
    const cutoff = Date.now() - 90 * DAY;
    this.state.log = this.state.log.filter((e) => e.ts >= cutoff);
    try { this.storage.setItem(KEY, JSON.stringify(this.state)); } catch { /* depolama dolu ya da kapalı */ }
  }

  get meds() { return Object.values(this.state.meds).sort((a, b) => (a.nickname || a.name).localeCompare(b.nickname || b.name, 'tr')); }
  get isEmpty() { return Object.keys(this.state.meds).length === 0; }
  get(gtin) { return this.state.meds[gtin] || null; }

  upsertMed({ gtin, name, nickname = '', times = [], note = '', ingredient, owner, paoDays, atc }) {
    const now = Date.now();
    const prev = this.state.meds[gtin];
    this.state.meds[gtin] = {
      gtin, name: name || prev?.name || '', nickname: nickname.trim(), note: note.trim(),
      ingredient: ingredient ?? prev?.ingredient ?? '',
      atc: atc ?? prev?.atc ?? '',
      owner: (owner ?? prev?.owner ?? '').trim(),
      paoDays: Math.max(0, Math.min(3650, parseInt(paoDays ?? prev?.paoDays ?? 0, 10) || 0)),
      times: [...new Set(times)].filter((t) => /^\d{1,2}:\d{2}$/.test(t)).sort((a, b) => toMin(a) - toMin(b)),
      boxes: prev?.boxes || {}, createdAt: prev?.createdAt || now, updatedAt: now,
    };
    this.save();
    return this.state.meds[gtin];
  }

  /** Eski kayıtlara listeden etken madde eklemek için */
  setIngredient(gtin, ingredient) {
    const med = this.state.meds[gtin];
    if (med && ingredient && med.ingredient !== ingredient) { med.ingredient = ingredient; this.save(); return true; }
    return false;
  }

  /** Eski kayıtlara listeden ATC kodu eklemek için */
  setAtc(gtin, atc) {
    const med = this.state.meds[gtin];
    if (med && atc && med.atc !== atc) { med.atc = atc; this.save(); return true; }
    return false;
  }

  removeMed(gtin) {
    delete this.state.meds[gtin];
    this.state.log = this.state.log.filter((e) => e.gtin !== gtin);
    this.save();
  }

  /** Okunan kutuyu dolaptaki ilaca bağlar (seri numarası varsa kutu tekil izlenir). */
  addBox(gtin, parsed) {
    const med = this.state.meds[gtin];
    if (!med) return;
    const key = boxKey(parsed);
    if (!med.boxes[key]) {
      med.boxes[key] = {
        serial: parsed.serial || null, batch: parsed.batch || null,
        expiry: parsed.expiry ? { iso: parsed.expiry.iso, year: parsed.expiry.year, month: parsed.expiry.month, day: parsed.expiry.day, endOfMonth: parsed.expiry.endOfMonth } : null,
        addedAt: Date.now(),
      };
      this.save();
    }
  }

  /** "Bu kutu bitti": kutu dolapta kalır ama FEFO, stok ve tarih uyarılarına girmez */
  setBoxDone(gtin, key, done = true) {
    const box = this.state.meds[gtin]?.boxes[key];
    if (!box) return false;
    box.done = done; box.doneAt = done ? Date.now() : null;
    this.save();
    return true;
  }

  activeBoxes(gtin) {
    const med = this.state.meds[gtin];
    return med ? Object.entries(med.boxes).filter(([, b]) => !b.done).map(([key, b]) => ({ key, ...b })) : [];
  }

  /**
   * Stok tahmini: aktif kutu sayısı x kutudaki adet - ilk aktif kutu eklendiğinden beri kaydedilen dozlar.
   * Günde kaç doz alındığı doz saatlerinden gelir. Hepsi tahmin; kullanıcıya da "yaklaşık" diye söylenir.
   */
  stockStatus(gtin, now = new Date()) {
    const med = this.get(gtin);
    if (!med) return null;
    const perBox = packCount(med.name);
    const boxes = this.activeBoxes(gtin);
    if (!perBox || !boxes.length) return null;
    const since = Math.min(...boxes.map((b) => b.addedAt));
    const used = this.dosesOf(gtin).filter((e) => e.ts >= since).length;
    const remaining = Math.max(0, perBox * boxes.length - used);
    const perDay = med.times.length || null;
    return { perBox, boxes: boxes.length, used, remaining, perDay, daysLeft: perDay ? Math.floor(remaining / perDay) : null };
  }

  removeBox(gtin, key) {
    const med = this.state.meds[gtin];
    if (med?.boxes[key]) { delete med.boxes[key]; this.save(); }
  }

  recordDose(gtin, serial = null, ts = Date.now()) {
    this.state.log.push({ gtin, serial, ts });
    this.save();
  }

  undoLastDose(gtin) {
    for (let i = this.state.log.length - 1; i >= 0; i--) {
      if (this.state.log[i].gtin === gtin) { this.state.log.splice(i, 1); this.save(); return true; }
    }
    return false;
  }

  dosesOf(gtin) { return this.state.log.filter((e) => e.gtin === gtin).sort((a, b) => a.ts - b.ts); }

  lastDose(gtin) {
    const d = this.dosesOf(gtin);
    return d.length ? d[d.length - 1] : null;
  }

  /**
   * Doz durumunu hesaplar. Her doz saatinin bir penceresi vardır: saatten 2 saat önce açılır,
   * sonraki doza kadar (en çok 6 saat) sürer. Pencerede kayıt varsa o doz alınmış sayılır.
   */
  doseStatus(gtin, now = new Date()) {
    const med = this.get(gtin);
    if (!med) return null;
    const last = this.lastDose(gtin);
    const t = now.getTime();
    const res = { hasSchedule: med.times.length > 0, last, slot: null, due: false, taken: null, next: null, doubleDose: false, sinceLast: last ? t - last.ts : null };

    // Aynı ilacı çok kısa süre içinde tekrar alma uyarısı
    const mins = med.times.map(toMin);
    let minGap = 12 * HOUR;
    if (mins.length > 1) {
      const gaps = mins.map((m, i) => ((mins[(i + 1) % mins.length] - m + 1440) % 1440 || 1440) * 60000);
      minGap = Math.max(2 * HOUR, Math.min(...gaps) * 0.5);
    }
    if (!res.hasSchedule) minGap = 4 * HOUR;
    if (last && t - last.ts < minGap) res.doubleDose = true;

    if (!res.hasSchedule) return res;

    // Dünün ve yarının dozlarını da hesaba kat (gece yarısı geçişleri için)
    const slots = [];
    for (const dayOffset of [-1, 0, 1]) {
      for (const m of mins) {
        const at = atMinutes(new Date(t + dayOffset * DAY), m);
        slots.push({ at, hhmm: med.times[mins.indexOf(m)] });
      }
    }
    slots.sort((a, b) => a.at - b.at);
    const log = this.dosesOf(gtin);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const prev = slots[i - 1], next = slots[i + 1];
      const open = s.at.getTime() - Math.min(2 * HOUR, prev ? (s.at - prev.at) / 2 : 2 * HOUR);
      // Pencere, bir sonraki dozun penceresi açılınca kapanır (en çok 6 saat)
      const nextOpen = next ? next.at.getTime() - Math.min(2 * HOUR, (next.at - s.at) / 2) : Infinity;
      const close = Math.min(s.at.getTime() + 6 * HOUR, nextOpen);
      s.open = open; s.close = close;
      if (t >= open && t < close) {
        res.slot = s;
        const taken = log.find((e) => e.ts >= open && e.ts < close);
        res.taken = taken || null;
        res.due = !taken;
      }
    }
    res.next = slots.find((s) => s.open > t) || null;
    return res;
  }

  /** "Bu kutuyu bugün açtım" */
  setBoxOpened(gtin, key, ts = Date.now()) {
    const box = this.state.meds[gtin]?.boxes[key];
    if (!box) return false;
    box.openedAt = ts; this.save();
    return true;
  }

  /** Açıldıktan sonraki kullanım süresi: { deadline, left, expired } ya da null */
  paoStatus(med, box, now = new Date()) {
    if (!med?.paoDays || !box?.openedAt) return null;
    const d = new Date(box.openedAt); d.setHours(23, 59, 59, 0); d.setDate(d.getDate() + med.paoDays);
    return { deadline: d, left: d - now, expired: d < now, openedAt: new Date(box.openedAt) };
  }

  /**
   * Verilen aralıktaki doz pencereleri. Her doz saatinin penceresi saatten en çok 2 saat önce açılır,
   * bir sonraki dozun penceresi açılınca (en çok 6 saat sonra) kapanır. doseStatus ile aynı kural.
   */
  slotsBetween(gtin, start, end) {
    const med = this.get(gtin);
    if (!med?.times.length) return [];
    const mins = med.times.map(toMin);
    const all = [];
    const d0 = new Date(start); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 1);
    const dEnd = new Date(end); dEnd.setHours(0, 0, 0, 0); dEnd.setDate(dEnd.getDate() + 1);
    for (const d = new Date(d0); d <= dEnd; d.setDate(d.getDate() + 1)) {
      mins.forEach((m, i) => all.push({ at: atMinutes(d, m), hhmm: med.times[i] }));
    }
    all.sort((a, b) => a.at - b.at);
    const log = this.dosesOf(gtin);
    for (let i = 0; i < all.length; i++) {
      const sl = all[i], prev = all[i - 1], next = all[i + 1];
      sl.open = sl.at.getTime() - Math.min(2 * HOUR, prev ? (sl.at - prev.at) / 2 : 2 * HOUR);
      const nextOpen = next ? next.at.getTime() - Math.min(2 * HOUR, (next.at - sl.at) / 2) : Infinity;
      sl.close = Math.min(sl.at.getTime() + 6 * HOUR, nextOpen);
      sl.taken = log.find((e) => e.ts >= sl.open && e.ts < sl.close) || null;
    }
    return all.filter((sl) => sl.at >= start && sl.at < end);
  }

  /** Bugünün dozları: her biri 'alindi' | 'zamani' | 'gelecek' | 'kacirildi' */
  todayPlan(now = new Date()) {
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const t = now.getTime();
    const out = [];
    for (const med of this.meds) {
      for (const sl of this.slotsBetween(med.gtin, start, end)) {
        const status = sl.taken ? 'alindi' : t < sl.open ? 'gelecek' : t < sl.close ? 'zamani' : 'kacirildi';
        out.push({ med, ...sl, status });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }

  /**
   * Son N günün doz uyumu. Yalnızca penceresi kapanmış dozlar (ya da şu an penceresi açık ama alınmış olanlar)
   * ve ilaç dolaba eklendikten sonraki dozlar sayılır.
   */
  adherence(now = new Date(), days = 7) {
    const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
    const t = now.getTime();
    const perMed = [];
    let planned = 0, taken = 0;
    for (const med of this.meds) {
      if (!med.times.length) continue;
      const sl = this.slotsBetween(med.gtin, start, now).filter((x) => x.at.getTime() >= med.createdAt - 2 * HOUR && (x.close <= t || x.taken));
      if (!sl.length) continue;
      const tk = sl.filter((x) => x.taken).length;
      planned += sl.length; taken += tk;
      perMed.push({ med, planned: sl.length, taken: tk, missed: sl.filter((x) => !x.taken) });
    }
    return { days, planned, taken, rate: planned ? taken / planned : null, perMed };
  }

  /** Süresi geçmiş ya da yaklaşan kutular */
  expiringBoxes(now = new Date(), days = NEAR_EXPIRY_DAYS) {
    const out = [];
    for (const med of Object.values(this.state.meds)) {
      for (const [key, box] of Object.entries(med.boxes)) {
        if (box.done) continue;
        const pao = this.paoStatus(med, box, now);
        if (pao && (!box.expiry || pao.deadline < boxEnd(box))) {
          if (pao.left < 3 * DAY) out.push({ med, key, box, left: pao.left, expired: pao.expired, reason: 'acilis', deadline: pao.deadline });
          continue;
        }
        if (!box.expiry) continue;
        const end = boxEnd(box);
        const left = end - now;
        if (left < days * DAY) out.push({ med, key, box, left, expired: left < 0, reason: 'skt' });
      }
    }
    return out.sort((a, b) => a.left - b.left);
  }

  /** Yakında bitecek ilaçlar (tahmini 7 gün ya da daha az) */
  runningLow(now = new Date(), days = 7) {
    return this.meds.map((m) => ({ med: m, st: this.stockStatus(m.gtin, now) }))
      .filter((x) => x.st && x.st.daysLeft !== null && x.st.daysLeft <= days);
  }

  /** Şu an zamanı gelmiş ve alınmamış dozlar */
  dueNow(now = new Date()) {
    return this.meds.filter((m) => m.times.length).map((m) => ({ med: m, st: this.doseStatus(m.gtin, now) }))
      .filter((x) => x.st?.due);
  }

  exportJson() { return JSON.stringify({ app: 'ilacses', version: 1, exportedAt: new Date().toISOString(), ...this.state }, null, 2); }

  importJson(text) {
    const s = JSON.parse(text);
    if (!s || typeof s.meds !== 'object') throw new Error('Bu dosya bir İlaçSes yedeği değil.');
    this.state = { meds: s.meds, log: Array.isArray(s.log) ? s.log : [] };
    this.save();
  }

  clear() { this.state = { meds: {}, log: [] }; this.save(); }
}

const medLabel = (med, product) => med?.nickname || '';

/**
 * Tarama sonucunu değerlendirir ve ne söyleneceğini üretir.
 * parsed: gs1.parseGs1 çıktısı, product: veritabanı kaydı ({name}) ya da null.
 * Dönüş: { level, title, subtitle, facts[], speech, flags, med, name }
 *   level: 'danger' (tarihi geçmiş / çift doz), 'warning' (yakın tarih / dolapta yok / tanınmadı), 'ok'
 */
/** ATC kodunun 4. düzeyi (kimyasal/farmakolojik/terapötik alt grup): C07AB12 -> C07AB. Geçersiz kodda null. */
export function atcLevel4(atc) {
  const a = String(atc || '').trim().toUpperCase();
  return /^[A-Z][0-9]{2}[A-Z]{2}(?:[0-9]{2})?$/.test(a) ? a.slice(0, 5) : null;
}

export function evaluateScan(parsed, product, cabinet, now = new Date(), { atcWarning = false } = {}) {
  const med = cabinet.get(parsed.gtin);
  const rawName = med?.name || product?.name || '';
  const flags = { expired: false, nearExpiry: false, notInCabinet: false, unknownName: !rawName, doubleDose: false, doseDue: false, useOtherFirst: false, runningLow: false, sameIngredient: false, similarEffect: false, paoExpired: false, paoNear: false, canOpen: false, lowConfidence: parsed.confidence === 'low' };
  const speech = [];
  const facts = [];
  let level = 'ok';
  const bump = (l) => { const order = { ok: 0, warning: 1, danger: 2 }; if (order[l] > order[level]) level = l; };

  // 1) Tarih
  let expirySentence = '';
  if (parsed.expiry) {
    const left = parsed.expiry.date - now;
    const when = expiryText(parsed.expiry);
    if (left < 0) {
      flags.expired = true; bump('danger');
      expirySentence = `Dikkat. Bu kutunun son kullanma tarihi geçmiş. Tarih ${when}, ${spanText(left)} önce doldu. Bu ilacı kullanma. Çöpe ya da lavaboya atma; eczacına sor, bazı eczaneler ve belediyeler atık ilaç topluyor.`;
      facts.push({ label: 'Son kullanma', value: `${when} (geçmiş)`, tone: 'danger' });
    } else if (left < NEAR_EXPIRY_DAYS * DAY) {
      flags.nearExpiry = true; bump('warning');
      expirySentence = `Son kullanma tarihi yaklaşıyor: ${when}. ${spanText(left)} kaldı.`;
      facts.push({ label: 'Son kullanma', value: `${when} (${spanText(left)} kaldı)`, tone: 'warning' });
    } else {
      expirySentence = `Son kullanma tarihi ${when}. ${spanText(left)} var.`;
      facts.push({ label: 'Son kullanma', value: `${when} (${spanText(left)} var)`, tone: 'ok' });
    }
  } else if (parsed.kind === 'barcode') {
    expirySentence = 'Bu çizgili barkod son kullanma tarihini içermiyor. Kutunun kare kodunu okutursan tarihi de söylerim.';
    facts.push({ label: 'Son kullanma', value: 'Bu barkodda yok', tone: 'warning' });
  }

  // 2) Ad
  const spoken = rawName ? speakableName(rawName) : '';
  const nick = medLabel(med, product);
  let nameSentence;
  if (nick && spoken) nameSentence = `${nick}. ${spoken}.`;
  else if (spoken) nameSentence = `${spoken}.`;
  else {
    nameSentence = 'Bu ilacın adı listede yok.';
    bump('warning');
  }

  // 3) Dolap
  let cabinetSentence = '';
  if (!cabinet.isEmpty && !med) {
    flags.notInCabinet = true; bump('warning');
    cabinetSentence = 'Bu ilaç dolabında kayıtlı değil. Senin ilaçlarından biri olmayabilir.';
  }

  // 3b) Etken madde: dolapta aynı etken maddeli başka bir ilaç var mı? (aynı ilacı iki kez alma riski)
  const ingredient = product?.ingredient || med?.ingredient || '';
  let ingredientSentence = '';
  if (ingredient) {
    facts.push({ label: 'Etken madde', value: ingredientTr(ingredient), tone: 'ok' });
    // Farklı kişilerin ilaçları (ikisinde de sahip yazılı ve farklıysa) çakışma sayılmaz
    const sameOwner = (m) => !med?.owner || !m.owner || m.owner.toLocaleLowerCase('tr-TR') === med.owner.toLocaleLowerCase('tr-TR');
    const clashes = cabinet.meds.filter((m) => m.gtin !== parsed.gtin && m.ingredient && sameOwner(m) && sharedIngredients(ingredient, m.ingredient).length);
    if (clashes.length) {
      flags.sameIngredient = true; bump('warning');
      const names = clashes.map((m) => m.nickname || speakableName(m.name)).join(' ve ');
      ingredientSentence = `Dikkat. Bu ilaç, dolabındaki ${names} ile aynı etken maddeyi içeriyor: ${speakableIngredient(ingredient)}. İkisini birlikte kullanmadan önce eczacına ya da doktoruna sor.`;
      facts.push({ label: 'Aynı etken madde', value: clashes.map((m) => m.nickname || displayName(m.name)).join(', '), tone: 'warning' });
    } else {
      ingredientSentence = `Etken madde: ${speakableIngredient(ingredient)}.`;
    }
  }

  // 3c) Benzer etkili ilaç (ayarlarda açılırsa; varsayılan kapalı): TİTCK listesindeki ATC kodunun 4. düzeyi
  // aynı, etken maddesi farklı ilaçlar. Kendi kuralımız yok: yalnızca listedeki kodlar karşılaştırılır.
  let atcSentence = '';
  const atc4 = atcWarning ? atcLevel4(product?.atc || med?.atc) : null;
  if (atc4) {
    const sameOwner = (m) => !med?.owner || !m.owner || m.owner.toLocaleLowerCase('tr-TR') === med.owner.toLocaleLowerCase('tr-TR');
    const similar = cabinet.meds.filter((m) => m.gtin !== parsed.gtin && sameOwner(m) && atcLevel4(m.atc) === atc4
      && !(ingredient && m.ingredient && sharedIngredients(ingredient, m.ingredient).length));   // aynı etken madde zaten söylendi
    if (similar.length) {
      flags.similarEffect = true; bump('warning');
      const names = similar.map((m) => m.nickname || speakableName(m.name)).join(' ve ');
      atcSentence = `Dikkat. Bu ilaç, dolabındaki ${names} ile ilaç sınıflandırmasında aynı alt grupta. Benzer etkili olabilirler. İkisini birlikte kullanmadan önce eczacına ya da doktoruna sor.`;
      facts.push({ label: 'Benzer etkili ilaç', value: `${similar.map((m) => m.nickname || displayName(m.name)).join(', ')} (ATC ${atc4})`, tone: 'warning' });
    }
  }

  // 4) Doz, kutu sırası, stok
  let doseSentence = '', fefoSentence = '', stockSentence = '', paoSentence = '';
  if (med) {
    const st = cabinet.doseStatus(med.gtin, now);
    if (st?.doubleDose && st.last) {
      flags.doubleDose = true; bump('danger');
      doseSentence = `Dikkat. Bu ilacı ${durationText(now - st.last.ts)} önce aldın.`;
      facts.push({ label: 'Son alış', value: `${durationText(now - st.last.ts)} önce`, tone: 'danger' });
    } else if (st?.slot) {
      const slot = slotName(st.slot.hhmm);
      if (st.taken) {
        doseSentence = `Bugünkü ${slot} dozunu ${clockText(new Date(st.taken.ts))} aldın.`;
        facts.push({ label: 'Doz', value: `${slot} dozu alındı (${clockText(new Date(st.taken.ts)).replace('saat ', '')})`, tone: 'ok' });
      } else {
        flags.doseDue = true;
        doseSentence = `${slot.charAt(0).toLocaleUpperCase('tr-TR') + slot.slice(1)} dozu zamanı, saat ${st.slot.hhmm}. Henüz almadın. Alınca "Aldım" düğmesine bas.`;
        facts.push({ label: 'Doz', value: `${slot} dozu, ${st.slot.hhmm}: alınmadı`, tone: 'warning' });
      }
    } else if (st?.hasSchedule && st.next) {
      const slot = slotName(st.next.hhmm);
      const lastToday = st.last && new Date(st.last.ts).toDateString() === now.toDateString();
      doseSentence = (lastToday ? `Bugün en son ${clockText(new Date(st.last.ts))} aldın. ` : '') + `Sıradaki doz ${slot}, saat ${st.next.hhmm}.`;
      facts.push({ label: 'Sıradaki doz', value: `${slot}, ${st.next.hhmm}`, tone: 'ok' });
    } else if (st?.last && now - st.last.ts < DAY) {
      doseSentence = `En son ${durationText(now - st.last.ts)} önce aldın.`;
    }
    if (med.note) facts.push({ label: 'Not', value: med.note, tone: 'ok' });
    if (med.owner) facts.unshift({ label: 'Kimin', value: med.owner, tone: 'ok' });

    // Açıldıktan sonraki kullanım süresi (göz damlası, şurup...)
    if (med.paoDays) {
      const box = med.boxes[boxKey(parsed)];
      const pao = cabinet.paoStatus(med, box, now);
      const when = (d) => `${d.getDate()} ${AYLAR[d.getMonth()]}`;
      if (pao?.expired) {
        flags.paoExpired = true; bump('danger');
        paoSentence = `Dikkat. Bu kutu ${when(pao.openedAt)} tarihinde açılmış. Açıldıktan sonra ${med.paoDays} gün kullanılabilir, süresi ${spanText(pao.left)} önce doldu. Bu kutuyu kullanma.`;
        facts.push({ label: 'Açıldıktan sonra', value: `Süresi doldu (${when(pao.deadline)})`, tone: 'danger' });
      } else if (pao) {
        const near = pao.left < 3 * DAY;
        if (near) { flags.paoNear = true; bump('warning'); }
        paoSentence = near ? `Bu kutu açıldıktan sonraki kullanım süresinin bitmesine ${spanText(pao.left)} kaldı.` : '';
        facts.push({ label: 'Açıldıktan sonra', value: `${when(pao.deadline)} tarihine kadar`, tone: near ? 'warning' : 'ok' });
      } else if (box && !box.openedAt) {
        flags.canOpen = true;
        facts.push({ label: 'Açıldıktan sonra', value: `${med.paoDays} gün kullanılır (kutu açılmadı)`, tone: 'ok' });
      } else if (!box) {
        flags.canOpen = true;
      }
    }

    // FEFO: aynı ilacın birden çok kutusu varsa tarihi en yakın olan önce kullanılır
    if (parsed.expiry && !flags.expired) {
      const key = boxKey(parsed);
      const others = cabinet.activeBoxes(med.gtin).filter((b) => b.key !== key && b.expiry && boxEnd(b) >= now);
      if (others.length) {
        const soonest = others.sort((a, b) => boxEnd(a) - boxEnd(b))[0];
        const diffDays = (parsed.expiry.date - boxEnd(soonest)) / DAY;
        if (diffDays > 7) {
          flags.useOtherFirst = true; bump('warning');
          fefoSentence = `Dolabında bu ilacın tarihi daha yakın bir kutusu var: ${expiryText(soonest.expiry)}. Önce o kutuyu kullan.`;
          facts.push({ label: 'Hangi kutu önce', value: `Diğer kutu (${expiryText(soonest.expiry)})`, tone: 'warning' });
        } else if (diffDays < -7) {
          fefoSentence = `Bu ilaçtan ${others.length + 1} kutun var. Tarihi en yakın olan bu, önce bunu kullan.`;
          facts.push({ label: 'Hangi kutu önce', value: 'Bu kutu', tone: 'ok' });
        }
      }
    }

    // Stok: yakında bitecekse reçete hatırlatması
    const stock = cabinet.stockStatus(med.gtin, now);
    if (stock) {
      facts.push({ label: 'Tahmini kalan', value: `${stock.remaining} adet${stock.daysLeft !== null ? `, yaklaşık ${stock.daysLeft} gün` : ''}`, tone: stock.daysLeft !== null && stock.daysLeft <= 7 ? 'warning' : 'ok' });
      if (stock.daysLeft !== null && stock.daysLeft <= 7) {
        flags.runningLow = true;
        stockSentence = stock.daysLeft === 0
          ? 'Kayıtlara göre bu ilaç bitmek üzere. Yeni reçete almayı unutma.'
          : `Kayıtlara göre bu ilaç yaklaşık ${stock.daysLeft} gün sonra bitecek. Yeni reçete almayı unutma.`;
      }
    }
  }

  if (parsed.batch) facts.push({ label: 'Parti no', value: parsed.batch, tone: 'muted' });

  // Konuşma sırası: hayati uyarılar önce
  if (flags.expired) speech.push(expirySentence);
  if (flags.paoExpired) speech.push(paoSentence);
  if (flags.doubleDose) speech.push(doseSentence);
  speech.push(nameSentence);
  // Ne ilacı olduğu: etken maddeden çoğu kişi bunu çıkaramaz (TİTCK listesindeki ATC koduna göre ilaç grubu)
  const group = drugGroup(product?.atc || med?.atc);
  if (group) {
    speech.push(`İlaç grubu: ${group}.`);
    facts.unshift({ label: 'Ne ilacı', value: group.charAt(0).toLocaleUpperCase('tr-TR') + group.slice(1) });
  }
  if (med?.owner) speech.push(`Bu ilaç ${med.owner} için.`);
  if (ingredientSentence) speech.push(ingredientSentence);
  if (atcSentence) speech.push(atcSentence);
  if (cabinetSentence) speech.push(cabinetSentence);
  if (!flags.expired && expirySentence) speech.push(expirySentence);
  if (!flags.doubleDose && doseSentence) speech.push(doseSentence);
  if (paoSentence && !flags.paoExpired) speech.push(paoSentence);
  if (fefoSentence) speech.push(fefoSentence);
  if (stockSentence) speech.push(stockSentence);
  if (med?.note) speech.push(`Not: ${med.note}.`);
  if (flags.unknownName && cabinet.isEmpty) speech.push('Bir yakının ilacı bir kez dolaba eklerse, sonraki okutuşlarda adını söylerim.');

  return {
    level, flags, med, facts,
    title: nick || (rawName ? displayName(rawName) : 'Adı bilinmeyen ilaç'),
    subtitle: nick && rawName ? displayName(rawName) : '',
    name: rawName,
    speech: speech.filter(Boolean).join(' '),
  };
}

const medSpoken = (m) => m.nickname || speakableName(m.name);
const STATUS_TEXT = {
  alindi: (x) => `alındı, ${clockText(new Date(x.taken.ts))}`,
  zamani: () => 'zamanı geldi, henüz alınmadı',
  gelecek: () => 'henüz zamanı gelmedi',
  kacirildi: () => 'alınmadı',
};

/** "Bugünkü ilaçlarım" için konuşma metni */
export function planSpeech(plan) {
  if (!plan.length) return 'Bugün için doz saati girilmiş ilacın yok. Dolabım ekranından ilaçlarına doz saati ekleyebilirsin.';
  const left = plan.filter((x) => x.status === 'zamani' || x.status === 'gelecek').length;
  const parts = [`Bugün ${plan.length} doz var${left ? `, ${left} tanesi kaldı` : ', hepsi tamam'}.`];
  for (const x of plan) {
    parts.push(`${slotName(x.hhmm).replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))} ${x.hhmm}, ${medSpoken(x.med)}${x.med.owner ? ` (${x.med.owner})` : ''}: ${STATUS_TEXT[x.status](x)}.`);
  }
  return parts.join(' ');
}

/** 7 günlük doz raporu: konuşma ve paylaşım için düz metin */
export function adherenceText(rep, { forShare = false } = {}) {
  if (!rep.planned) return 'Henüz raporlanacak doz yok. Doz saati girilmiş ilaçlar için "Aldım" kayıtları biriktikçe rapor oluşur.';
  const pct = Math.round(100 * rep.rate);
  const lines = [`Son ${rep.days} günde ${rep.planned} dozdan ${rep.taken} tanesi alındı, yüzde ${pct}.`];
  for (const r of rep.perMed) {
    const name = forShare ? (r.med.nickname ? `${r.med.nickname} (${displayName(r.med.name)})` : displayName(r.med.name)) : medSpoken(r.med);
    let line = `${name}${r.med.owner ? `, ${r.med.owner}` : ''}: ${r.planned} dozdan ${r.taken}.`;
    if (r.missed.length) {
      const shown = r.missed.slice(-4).map((x) => `${x.at.getDate()} ${AYLAR[x.at.getMonth()]} ${slotName(x.hhmm)}`);
      line += ` Alınmayan: ${shown.join(', ')}${r.missed.length > 4 ? ` ve ${r.missed.length - 4} doz daha` : ''}.`;
    }
    lines.push(line);
  }
  if (forShare) lines.unshift('İlaçSes doz raporu');
  if (forShare) lines.push('Not: Rapor, "Aldım" düğmesine basılarak kaydedilen dozlara dayanır.');
  return lines.join(forShare ? '\n' : ' ');
}
