// İlaç karekodu (GS1 DataMatrix) çözücü.
// Türkiye'deki ilaç kutularındaki karekod GS1 uygulama tanımlayıcılarıyla (AI) yazılır:
//   (01) GTIN, 14 hane   (17) son kullanma tarihi, YYAAGG   (10) parti no   (21) sıra/seri no
// Okuyucular bu veriyi farklı biçimlerde döndürebilir:
//   - "(01)08699...(17)270331(10)AB12(21)XYZ"     parantezli, insan okunur biçim
//   - "]d20108699...21XYZ\x1d17270331..."         ham biçim, değişken alanlar GS (\x1d) ile biter
//   - ayırıcısı tamamen kaybolmuş ham dizgi       (bazı telefon okuyucuları)
// Bu modül hepsini aynı sonuca çevirir ve GTIN kontrol hanesini doğrular.

export const GS = '\x1d';

// Sabit uzunluklu AI'lar (değerin hane sayısı)
const FIXED = {
  '00': 18, '01': 14, '02': 14, '03': 14,
  '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6,
  '20': 2,
};
// Değişken uzunluklu AI'lar (en fazla hane sayısı)
const VARIABLE = {
  '10': 20, '21': 20, '22': 20, '30': 8, '37': 8,
  '240': 30, '241': 30, '250': 30, '251': 30, '253': 30, '254': 20,
  '710': 20, '711': 20, '712': 20, '713': 20, '714': 20, '715': 20,
  '90': 30, '91': 90, '92': 90, '93': 90, '94': 90, '95': 90, '96': 90, '97': 90, '98': 90, '99': 90,
};

export const AI_NAMES = {
  '01': 'GTIN', '17': 'Son kullanma tarihi', '10': 'Parti numarası', '21': 'Sıra numarası',
  '11': 'Üretim tarihi', '713': 'Ulusal ilaç kodu',
};

function matchAI(s, pos) {
  for (const len of [2, 3, 4]) {
    const ai = s.substr(pos, len);
    if (ai.length < len || !/^\d+$/.test(ai)) return null;
    if (ai in FIXED) return { ai, fixed: FIXED[ai] };
    if (ai in VARIABLE) return { ai, max: VARIABLE[ai] };
  }
  return null;
}

/** GTIN kontrol hanesini (mod 10) doğrular. 8, 12, 13 veya 14 haneli olabilir. */
export function isValidGtin(gtin) {
  if (!/^\d{8}$|^\d{12,14}$/.test(gtin)) return false;
  const digits = gtin.split('').map(Number);
  const check = digits.pop();
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

/** Kontrol hanesini hesaplar (13 haneli gövdeden 14 haneli GTIN üretmek için vb.). */
export function gtinCheckDigit(body) {
  const digits = body.split('').map(Number);
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10;
}

/** Her GTIN'i 14 haneye tamamlar: EAN-13 barkod 8699... -> 08699... */
export function toGtin14(code) {
  const d = String(code || '').replace(/\D/g, '');
  if (!d || d.length > 14) return null;
  return d.padStart(14, '0');
}

/**
 * GS1 tarihini (YYAAGG) çözer. Gün 00 ise ayın son günü demektir.
 * Yüzyıl için GS1'in kayan pencere kuralı uygulanır.
 */
export function parseGs1Date(yymmdd, now = new Date()) {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const yy = +yymmdd.slice(0, 2), mm = +yymmdd.slice(2, 4), dd = +yymmdd.slice(4, 6);
  if (mm < 1 || mm > 12) return null;
  const curYear = now.getFullYear();
  const curCentury = Math.floor(curYear / 100) * 100;
  const diff = yy - (curYear % 100);
  let year = curCentury + yy;
  if (diff >= 51) year -= 100;
  else if (diff <= -50) year += 100;
  const lastDay = new Date(year, mm, 0).getDate();
  if (dd > lastDay) return null;
  const endOfMonth = dd === 0;
  const day = endOfMonth ? lastDay : dd;
  return {
    year, month: mm, day, endOfMonth,
    // Ürün o günün sonuna kadar kullanılabilir
    date: new Date(year, mm - 1, day, 23, 59, 59),
    iso: `${year}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

function normalizeRaw(raw) {
  let s = String(raw ?? '');
  // Simgelem tanımlayıcısı: ]d2 (GS1 DataMatrix), ]C1 (GS1-128), ]Q3 (GS1 QR), ]e0 (DataBar)
  s = s.replace(/^\][A-Za-z]\d/, '');
  // Okuyucuların GS karakterini yazma biçimleri
  s = s.replace(/<GS>|\{GS\}|\[GS\]|␝|~1|\^\]/gi, GS);
  // Bazı okuyucular başa FNC1 karşılığı GS koyar
  s = s.replace(/^\x1d+/, '');
  return s.trim();
}

function parseHri(s) {
  const out = {};
  const re = /\((\d{2,4})\)([^(]*)/g;
  let m, any = false;
  while ((m = re.exec(s))) { out[m[1]] = m[2].replace(/\x1d/g, '').trim(); any = true; }
  return any ? out : null;
}

function parseElementString(s) {
  const out = {};
  let pos = 0;
  let rest = '';
  while (pos < s.length) {
    if (s[pos] === GS) { pos++; continue; }
    const m = matchAI(s, pos);
    if (!m) { rest = s.slice(pos); break; }
    pos += m.ai.length;
    let value;
    if (m.fixed) {
      value = s.substr(pos, m.fixed);
      pos += m.fixed;
    } else {
      const end = s.indexOf(GS, pos);
      const stop = end === -1 ? s.length : end;
      value = s.slice(pos, stop);
      pos = stop;
    }
    out[m.ai] = value;
  }
  return { ais: out, rest };
}

/**
 * Ayırıcısı kaybolmuş dizgilerde değişken alan sonraki AI'ları yutmuş olabilir.
 * Örn. 21 alanının değeri "ABC123172703311045X" ise içindeki "17270331" geçerli bir tarih
 * ve ardından "10" geliyorsa alanı orada böleriz. Bu bir tahmindir; sonuç düşük güvenli işaretlenir.
 */
function repairSwallowed(ais, now) {
  let repaired = false;
  for (const host of ['21', '10']) {
    const v = ais[host];
    if (!v || v.length < 9) continue;
    for (let i = 1; i < v.length - 7; i++) {
      if (v.substr(i, 2) !== '17') continue;
      const date = v.substr(i + 2, 6);
      if (!parseGs1Date(date, now)) continue;
      const after = v.slice(i + 8);
      // Tarihten sonra ya hiçbir şey ya da başka bir değişken AI gelmeli
      if (after === '' || /^(10|21)./.test(after)) {
        ais[host] = v.slice(0, i);
        if (!ais['17']) ais['17'] = date;
        if (after) {
          const tailAi = after.slice(0, 2);
          if (!ais[tailAi]) ais[tailAi] = after.slice(2);
        }
        repaired = true;
        break;
      }
    }
  }
  return repaired;
}

/**
 * Ana fonksiyon. Her türlü okuyucu çıktısını alır.
 * Dönen nesne: { ok, gtin, gtinValid, expiry, batch, serial, ais, confidence, kind, raw }
 */
export function parseGs1(raw, { now = new Date() } = {}) {
  const result = {
    ok: false, raw: String(raw ?? ''), kind: null,
    gtin: null, gtinValid: false, expiry: null, batch: null, serial: null,
    ais: {}, confidence: 'high', error: null,
  };
  const s = normalizeRaw(raw);
  if (!s) { result.error = 'boş'; return result; }

  // Düz barkod (EAN-13 / GTIN-14): yalnızca ürün numarası taşır
  if (/^\d{8}$|^\d{12,14}$/.test(s)) {
    const g = toGtin14(s);
    result.kind = 'barcode';
    result.gtin = g;
    result.gtinValid = isValidGtin(g);
    result.ais = { '01': g };
    result.ok = result.gtinValid;
    if (!result.ok) result.error = 'kontrol hanesi tutmuyor';
    return result;
  }

  let ais = null;
  if (s.includes('(')) ais = parseHri(s);
  if (!ais) {
    const parsed = parseElementString(s);
    ais = parsed.ais;
    if (parsed.rest) result.confidence = 'low';
    if (!s.includes(GS) && repairSwallowed(ais, now)) result.confidence = 'low';
  }
  result.ais = ais;
  result.kind = 'gs1';

  if (ais['01']) {
    result.gtin = ais['01'];
    result.gtinValid = isValidGtin(ais['01']);
  }
  if (ais['17']) result.expiry = parseGs1Date(ais['17'], now);
  if (ais['10']) result.batch = ais['10'];
  if (ais['21']) result.serial = ais['21'];

  if (!result.gtin) result.error = 'GTIN yok';
  else if (!result.gtinValid) result.error = 'kontrol hanesi tutmuyor';
  else if (ais['17'] && !result.expiry) result.error = 'tarih okunamadı';
  result.ok = !!(result.gtin && result.gtinValid);
  return result;
}

/** Test ve demo için: alanlardan ham GS1 dizgisi üretir (değişken alanlar GS ile biter). */
export function buildGs1({ gtin, serial, expiry, batch }) {
  let s = '01' + gtin;
  if (serial) s += '21' + serial + GS;
  if (expiry) s += '17' + expiry;
  if (batch) s += '10' + batch;
  return s.replace(/\x1d$/, '');
}
