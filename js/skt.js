// Kutunun üstündeki yazıdan son kullanma tarihini (SKT / EXP) çıkarır ve karekoddaki tarihle karşılaştırır.
//
// Kural: karekoddaki tarih (GS1 AI 17) her zaman ana kaynaktır. Yazıdan okunan tarih yalnızca
//   - karekodda tarih yoksa (çizgili barkod, fotoğraf) bilgi olarak söylenir,
//   - karekodla çelişiyorsa uyarı olarak söylenir.
// Okuma güveni düşükse hiçbir şey söylenmez: yanlış bir tarihi söylemek, hiç söylememekten kötüdür.

import { expiryText, spanText } from './tr.js';

export const OCR_MIN_CONF = 70;   // tarihi oluşturan kelimelerin her birinde Tesseract güveni (0-100) en az bu

const MONTHS = {
  OCA: 1, OCAK: 1, JAN: 1, SUB: 2, SUBAT: 2, FEB: 2, MAR: 3, MART: 3, NIS: 4, NISAN: 4, APR: 4, MAY: 5, MAYIS: 5,
  HAZ: 6, HAZIRAN: 6, JUN: 6, TEM: 7, TEMMUZ: 7, JUL: 7, AGU: 8, AGUSTOS: 8, AUG: 8, EYL: 9, EYLUL: 9, SEP: 9,
  EKI: 10, EKIM: 10, OCT: 10, KAS: 11, KASIM: 11, NOV: 11, ARA: 12, ARALIK: 12, DEC: 12,
};

/** Türkçe harfleri sadeleştirip büyük harfe çevirir; uzunluk değişmez (konumlar korunsun diye) */
export function normalize(text) {
  const map = { 'ç': 'C', 'Ç': 'C', 'ğ': 'G', 'Ğ': 'G', 'ı': 'I', 'İ': 'I', 'i': 'I', 'ö': 'O', 'Ö': 'O', 'ş': 'S', 'Ş': 'S', 'ü': 'U', 'Ü': 'U' };
  return [...text].map((c) => map[c] ?? c.toUpperCase()).join('');
}

// Etiketler: son kullanma (aranan) ve üretim (atlanacak). Normalize edilmiş metinde aranır.
const EXP_LABEL = /(?:\bS\s?\.?\s?K\s?\.?\s?T\b\.?|\bSON\s*KUL(?:LANMA|L?\.)?\s*(?:TAR(?:IHI|\.)?)?|\bEXP(?:IRY|\.)?(?:\s*DATE)?|\bUSE\s*BY|\bEXPIRES?)/g;
const MFG_LABEL = /(?:\bU?RT\.?\s*TAR|\bURETIM|\bIMAL|\bMFG|\bMFD|\bMANUFACTUR|\bPROD(?:UCTION|\.)?)/g;

// Tarih içinde OCR'nin sık karıştırdığı harfleri rakama çevir (yalnızca tarih adayı içinde)
const fixDigits = (s) => s.replace(/[OQD]/g, '0').replace(/[IL|!]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8');
const D = '[0-9OQDIL|!ZSB]';      // rakam ya da rakama benzeyen harf
const SEP = '\\s?[./-]\\s?';
const DATE_RE = new RegExp([
  `(?<dmy>${D}{1,2}${SEP}${D}{1,2}${SEP}(?:${D}{4}|${D}{2}))(?![0-9])`,
  `(?<ymd>(?:19|20)${D}{2}${SEP}${D}{1,2}(?:${SEP}${D}{1,2})?)(?![0-9])`,
  `(?<my>${D}{1,2}${SEP}(?:${D}{4}|${D}{2}))(?![0-9./-])`,
  `(?<mon>(?:${Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|')})\\.?\\s?[-/]?\\s?(?:20)?[0-9]{2})(?![0-9])`,
].join('|'), 'g');

function mkDate(year, month, day) {
  if (year < 100) year += 2000;
  if (!(year >= 2000 && year <= 2099 && month >= 1 && month <= 12)) return null;
  const last = new Date(year, month, 0).getDate();
  const endOfMonth = day == null;
  const d = endOfMonth ? last : day;
  if (d < 1 || d > last) return null;
  return {
    year, month, day: d, endOfMonth, precision: endOfMonth ? 'month' : 'day',
    date: new Date(year, month - 1, d, 23, 59, 59),
    iso: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

function toDate(g) {
  if (g.dmy) {
    const [a, b, c] = fixDigits(g.dmy).split(/\s?[./-]\s?/).map(Number);
    return mkDate(c, b, a);
  }
  if (g.ymd) {
    const [y, m, d] = fixDigits(g.ymd).split(/\s?[./-]\s?/).map(Number);
    return mkDate(y, m, d);
  }
  if (g.my) {
    const [m, y] = fixDigits(g.my).split(/\s?[./-]\s?/).map(Number);
    return mkDate(y, m, null);
  }
  if (g.mon) {
    const m = g.mon.match(/^([A-Z]+)\.?\s?[-/]?\s?((?:20)?[0-9]{2})$/);
    return m ? mkDate(+m[2], MONTHS[m[1]], null) : null;
  }
  return null;
}

/** Metindeki bütün tarih adaylarını etiketleriyle döner */
export function findDates(text) {
  const t = normalize(text);
  const labels = [];
  for (const m of t.matchAll(EXP_LABEL)) labels.push({ kind: 'exp', start: m.index, end: m.index + m[0].length });
  for (const m of t.matchAll(MFG_LABEL)) labels.push({ kind: 'mfg', start: m.index, end: m.index + m[0].length });
  const out = [];
  for (const m of t.matchAll(DATE_RE)) {
    const date = toDate(m.groups);
    if (!date) continue;
    // Tarihin hemen önündeki (en fazla 20 karakter, araya başka tarih girmeden) en yakın etiket
    const before = labels.filter((l) => l.end <= m.index && m.index - l.end <= 20);
    const near = before.sort((a, b) => b.end - a.end)[0];
    const between = near ? t.slice(near.end, m.index) : '';
    const label = near && !/[0-9]{2}\s?[./-]/.test(between) ? near.kind : null;
    out.push({ date, label, start: m.index, end: m.index + m[0].length, raw: text.slice(m.index, m.index + m[0].length) });
  }
  return out;
}

/**
 * Yazıdan son kullanma tarihi. words: Tesseract kelimeleri [{ text, confidence }] (yoksa güven ölçülemez = düşük).
 * Döner: { date, label, confidence: 'high'|'low', reason } ya da null
 */
export function parseExpiryText(text, words = null) {
  const all = findDates(text);
  const exp = all.filter((c) => c.label === 'exp');
  let pick = null, reason = '';
  if (exp.length) {
    const distinct = new Set(exp.map((c) => c.date.iso));
    if (distinct.size > 1) return { date: exp[0].date, label: 'exp', confidence: 'low', reason: 'birden fazla farklı SKT' };
    pick = exp[0];
  } else {
    const free = all.filter((c) => c.label !== 'mfg');
    if (free.length !== 1) return free.length ? { date: free[0].date, label: null, confidence: 'low', reason: 'etiketsiz birden fazla tarih' } : null;
    pick = free[0]; reason = 'etiket yok';
  }
  let confidence = pick.label === 'exp' ? 'high' : 'low';
  if (confidence === 'high') {
    if (!words?.length) { confidence = 'low'; reason = 'kelime güveni yok'; }
    else {
      // Tarihi oluşturan kelimelerin en düşük güveni
      const digits = normalize(pick.raw).replace(/[^0-9A-Z]/g, '');
      const used = words.filter((w) => { const n = normalize(w.text).replace(/[^0-9A-Z]/g, ''); return n.length >= 2 && (digits.includes(n) || n.includes(digits)); });
      const min = used.length ? Math.min(...used.map((w) => w.confidence)) : 0;
      if (min < OCR_MIN_CONF) { confidence = 'low'; reason = `kelime güveni ${Math.round(min)}`; }
    }
  }
  return { date: pick.date, label: pick.label, confidence, reason, raw: pick.raw };
}

/** Karekoddaki tarih ile yazıdaki tarih aynı mı? Yazıda gün yoksa ay ve yıl karşılaştırılır. */
export function sameExpiry(ai17, ocr) {
  if (ai17.year !== ocr.year || ai17.month !== ocr.month) return false;
  if (ocr.precision === 'month' || ai17.endOfMonth) return true;
  return ai17.day === ocr.day;
}

/**
 * Ne söylenecek? ai17: karekoddaki tarih (yoksa null). ocr: parseExpiryText sonucu.
 * Döner: { action: 'sessiz'|'bildir'|'uyari', text?, fact? }
 */
export function decideOcr(ai17, ocr, now = new Date()) {
  if (!ocr || ocr.confidence !== 'high') return { action: 'sessiz', reason: ocr?.reason || 'tarih bulunamadı' };
  const when = expiryText(ocr.date);
  if (ai17) {
    if (sameExpiry(ai17, ocr.date)) return { action: 'sessiz', reason: 'karekodla aynı', fact: { label: 'Yazıdaki tarih', value: `${when} (karekodla aynı)` } };
    return {
      action: 'uyari',
      text: `Dikkat. Kutunun üstündeki yazıda son kullanma tarihi ${when} görünüyor, kare kod ise ${expiryText(ai17)} diyor. Kare kodun tarihini esas alıyorum. Emin olmak için eczacına sor.`,
      fact: { label: 'Yazıdaki tarih', value: `${when} (karekodla uyuşmuyor)`, tone: 'warning' },
    };
  }
  const left = ocr.date.date - now;
  const tail = left < 0
    ? `Bu tarihe göre süresi ${spanText(left)} önce dolmuş. Kullanmadan önce kare kodu okut ya da eczacına sor.`
    : 'Bunu yazıdan okudum; emin olmak için kare kodu da okut.';
  return {
    action: 'bildir',
    text: `Kutunun üstündeki yazıda son kullanma tarihi ${when} görünüyor. ${tail}`,
    fact: { label: 'Yazıdaki tarih', value: `${when} (yazıdan okundu)`, tone: left < 0 ? 'danger' : undefined },
  };
}
