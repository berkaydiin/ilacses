// Türkçe metin yardımcıları: ilaç adını sesli okunacak hale getirme, tarih ve süre ifadeleri.
// Ses motoru "PAROL 500 MG 20 TB" gibi bir adı harf harf ya da yanlış okur.
// Burada adı "Parol 500 miligram 20 tablet" biçimine çeviriyoruz.

import { TR_YAZIM } from './tr-yazim.js';

// JavaScript'in \b'si Türkçe harfleri (Ü, Ş, İ...) kelime harfi saymaz: "SOL" kısaltması "SOLÜSYONU"nun içinde
// eşleşip "solüsyonüsyonu" çıkıyordu. U() düzenli ifadedeki \b'leri Unicode harf sınırına çevirir.
const SINIR = '(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))';
const U = (re) => new RegExp(re.source.replace(/\\b/g, SINIR), re.flags.includes('u') ? re.flags : re.flags + 'u');

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Listelerde ilaç adları büyük harfle ve karışık yazılır: "ECOPIRIN 100 MG ENTERİK KAPLI TABLET".
// Aynı satırda marka uluslararası yazımla (I = i), Türkçe kelimeler "İ" ile geçebilir.
// Bu yüzden karar kelime kelime verilir: kelimede "İ" ya da "ı" varsa Türkçe kural,
// yoksa I harfi i sayılır. Büyük harfle yazılınca ı'sı kaybolan yaygın kelimeler ayrıca düzeltilir.
// TR_YAZIM: TİTCK listesinde Türkçe harfi kaybolmuş kelimeler ("HAZIRLAMAK" -> hazırlamak, "ICIN" -> için).
// tools/ses_sozluk.mjs Türkçe sıklık listesine bakarak üretir; haftalık liste güncellemesiyle yenilenir.
const TR_DOTLESS = { KAPLI: 'kaplı', SALIMLI: 'salımlı', DAĞILAN: 'dağılan', AĞIZDA: 'ağızda', 'AĞIZ': 'ağız', SIVI: 'sıvı', 'ŞIRINGA': 'şırınga', KARIŞIM: 'karışım', 'ŞIŞE': 'şişe', DIŞ: 'dış', KULLANIMA: 'kullanıma', AÇILIŞ: 'açılış' };
// Karışık yazılmış adlarda ("vücuda takılan") büyütme ı'yı I yapıp bilgiyi siliyor; ı geçici bir işaretle korunur
const NOKTASIZ_I = '\uE000';
const lowerWord = (w) => {
  if (TR_DOTLESS[w]) return TR_DOTLESS[w];
  if (TR_YAZIM[w]) return TR_YAZIM[w];
  if (w.includes(NOKTASIZ_I)) return w.replaceAll(NOKTASIZ_I, 'ı').toLocaleLowerCase('tr-TR');
  return (/[İı]/.test(w) ? w : w.replace(/I/g, 'i')).toLocaleLowerCase('tr-TR');
};
const lower = (s) => String(s).split(/(\s+|[,/()+-])/).map(lowerWord).join('');
const upper = (s) => s.toLocaleUpperCase('tr-TR');

/** Türkçe kurallarına göre her kelimenin ilk harfini büyütür (i/İ, ı/I doğru). */
export function titleCaseTr(s) {
  return lower(s).replace(/(^|[\s\-/(])([a-zçğıöşü])/g, (m, p, c) => p + upper(c));
}

// Birimin yalın hali ve "-de/-da" bulunma hali (5 mg/ml -> "her mililitrede 5 miligram")
const UNITS = {
  MG: ['miligram', 'miligramda'], MCG: ['mikrogram', 'mikrogramda'], 'µG': ['mikrogram', 'mikrogramda'],
  UG: ['mikrogram', 'mikrogramda'], G: ['gram', 'gramda'], GR: ['gram', 'gramda'],
  ML: ['mililitre', 'mililitrede'], L: ['litre', 'litrede'], IU: ['ünite', 'ünitede'],
  'İÜ': ['ünite', 'ünitede'], 'Ü': ['ünite', 'ünitede'], U: ['ünite', 'ünitede'],
  DOZ: ['doz', 'dozda'], DOSE: ['doz', 'dozda'], MMOL: ['milimol', 'milimolde'],
};

// Kutularda ve listelerde geçen kısaltmalar
const WORDS = [
  [/\bF\.?\s?TB\b|\bFTB\b|\bFILM\s?TB\b/g, 'film tablet'],
  [/\bFİLM\s?TB\b/g, 'film tablet'],
  [/\bEFF\.?\s?TB\b|\bEFERVESAN\s?TB\b/g, 'efervesan tablet'],
  [/\bTB\b|\bTAB\b|\bTBL\b|\bTABS\b/g, 'tablet'],
  [/\bKAPS?\b|\bKPS\b|\bCAPS?\b/g, 'kapsül'],
  [/\bSR\b(?=\s|$)/g, 'yavaş salımlı'],
  [/\bŞR\b|\bSURUP\b|\bŞRP\b/g, 'şurup'],
  [/\bSUSP\b|\bSÜSP\b/g, 'süspansiyon'],
  [/\bSOL\b|\bSOLUSYON\b/g, 'solüsyon'],
  [/\bAMP\b/g, 'ampul'],
  [/\bFLK\b|\bFLAKON\b/g, 'flakon'],
  [/\bDML\b|\bDAMLA\b/g, 'damla'],
  [/\bPOM\b/g, 'pomad'],
  [/\bSPR\b/g, 'sprey'],
  [/\bSUPP?\b|\bSUPOZ\b/g, 'fitil'],
  [/\bINH\b/g, 'inhaler'],
  [/\bENJ\b/g, 'enjeksiyonluk'],
  [/\bGRAN\b/g, 'granül'],
  [/\bOFT\b/g, 'göz'],
  [/\bTUP\b/g, 'tüp'],
  [/\bSASE\b|\bSAŞE\b/g, 'saşe'],
  [/\bADET\b/g, 'adet'],
  [/\bX\b(?=\s*\d)/g, ''],
].map(([re, w]) => [U(re), w]);

/**
 * Ham ilaç adını sese uygun hale getirir.
 *   "PAROL 500 MG 20 TB"            -> "Parol 500 miligram 20 tablet"
 *   "IBUCOLD 100 MG/5 ML 150 ML SR" -> "Ibucold her 5 mililitrede 100 miligram, 150 mililitre şurup"
 */
// Etken madde adındaki kimya kısaltmaları ses motorunda harf harf okunur ("h c l"); açarak söyle
const ING_ABBR = [
  [/\bhc[li]\b/gi, 'hidroklorür'], [/\bhbr\b/gi, 'hidrobromür'], [/\bvit\.?(?=\s|$)/gi, 'vitamin'],
  [/\bmg\b/gi, 'miligram'], [/\bmcg\b|\bµg\b/gi, 'mikrogram'], [/\biu\b/gi, 'ünite'],
  [/\band\/or\b/gi, 've veya'], [/\bwith\b/gi, 'ile'], [/\band\b/gi, 've'],
].map(([re, w]) => [U(re), w]);
export function speakableIngredient(raw) {
  let s = String(raw || '').trim();
  for (const [re, w] of ING_ABBR) s = s.replace(re, w);
  s = s.replace(/[a-zçğıöşü]{4,}/g, (w) => TR_YAZIM[w] || w);          // "zeytinyaği" -> zeytinyağı
  return s.replace(/\s*\+\s*/g, ' ve ').replace(/\s+/g, ' ');
}

function romen(r) {
  const V = { I: 1, V: 5, X: 10 }; let n = 0;
  for (let i = 0; i < r.length; i++) { const a = V[r[i]], b = V[r[i + 1]] || 0; n += a < b ? -a : a; }
  return n > 0 && n < 40 ? String(n) : null;
}

export function speakableName(raw) {
  if (!raw) return '';
  let s = upper(String(raw).replaceAll('ı', NOKTASIZ_I))
    .replace(/[*#]+/g, ' ')
    .replace(/\((PSI|ITHAL|İTHAL|KAMU|ESKİ|YENİ)\)/g, ' ')
    // Binlik ayırıcı: "50,000 IU", "1.200.000 IU" (tam kısmı 0 değil, ardından tam üç rakam)
    .replace(/(?<![\d,.])([1-9]\d{0,2})(?:[.,]\d{3})+(?![\d])/g, (m) => m.replace(/[.,]/g, ''))
    // Faktör VIII, tip II gibi Romen rakamları
    .replace(U(/\b(FAKTÖRÜ?|FACTOR|TİP|TIP|EVRE)\s+([IVX]{1,5})\b/g), (m, a, r) => `${a} ${romen(r) ?? r}`)
    .replace(/\b[Iİ]\.\s?[UÜ]\.?(?=[\s,/]|$)/g, 'IU')
    .replace(/(\d),(\d)/g, '$1 virgül $2')
    .replace(/(\d)\.(\d)/g, '$1 virgül $2')
    .replace(/%\s?(\d+(?: virgül \d+)?)/g, 'yüzde $1 ')
    .replace(/(\d+(?: virgül \d+)?)\s?%/g, 'yüzde $1 ');

  // Oran: 100 MG/5 ML  -> her 5 mililitrede 100 miligram
  s = s.replace(U(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|IU|İÜ|U|Ü|MMOL)\s?\/\s?(\d+(?: virgül \d+)?)?\s?(ML|G|GR|L|DOZ|DOSE)\b/g),
    (m, n1, u1, n2, u2) => {
      const a = UNITS[u1]?.[0] ?? lower(u1);
      const b = UNITS[u2]?.[1] ?? lower(u2);
      return n2 ? `her ${n2} ${b} ${n1} ${a},` : `her ${b} ${n1} ${a},`;
    });

  // Tek birim: 500 MG -> 500 miligram
  s = s.replace(U(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|ML|L|IU|İÜ|MMOL)\b/g),
    (m, n, u) => `${n} ${UNITS[u]?.[0] ?? lower(u)}`);

  for (const [re, w] of WORDS) s = s.replace(re, w);

  s = s.replace(/\s*\+\s*/g, ' artı ').replace(/\s*\/\s*/g, ' ').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/,(\s*,)+/g, ',').trim();
  s = s.replace(/,\s*$/, '');
  // İlk kelime (genelde marka) büyük harfle, gerisi küçük
  const t = lower(s);
  return t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
}

/**
 * Ekranda göstermek için düzgün yazım. Kısaltmalar açılır, birimler küçük harf kalır.
 *   "PAROL 500 MG 20 TB"  -> "Parol 500 mg 20 tablet"
 *   "METFORMIN 1000 MG 60 FTB" -> "Metformin 1000 mg 60 film tablet"
 */
export function displayName(raw) {
  if (!raw) return '';
  // Küçük harf içeriyorsa zaten düzenlenmiş (ör. kullanıcının dolaba yazdığı ad): olduğu gibi bırak
  if (/[a-zçğıöşü]/.test(String(raw))) return String(raw).replace(/\s{2,}/g, ' ').trim();
  let s = upper(String(raw)).replace(/[*#]+/g, ' ').replace(/\((PSI|ITHAL|İTHAL)\)/g, ' ');
  s = s.replace(U(/(\d)\s?(MCG|MG|ML|GR|IU|G)\b/g), (m, n, u) => `${n} ${u}`);
  for (const [re, w] of WORDS) s = s.replace(re, w);
  // Marka (ilk kelime) büyük harfle, gerisi küçük: "Ecopirin 100 mg enterik kaplı tablet, 90 adet"
  const t = lower(s).replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
  return t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
}

/** "Mart 2027" ya da "15 Mart 2027" */
export function expiryText(exp) {
  if (!exp) return '';
  return exp.endOfMonth ? `${AYLAR[exp.month - 1]} ${exp.year}` : `${exp.day} ${AYLAR[exp.month - 1]} ${exp.year}`;
}

const DAY = 86400000;

/** İki tarih arasındaki farkı konuşma diline çevirir: "4 ay", "12 gün", "1 yıl 2 ay" */
export function spanText(ms) {
  const days = Math.floor(Math.abs(ms) / DAY);
  if (days < 1) {
    const hours = Math.floor(Math.abs(ms) / 3600000);
    if (hours >= 1) return `${hours} saat`;
    const mins = Math.max(1, Math.round(Math.abs(ms) / 60000));
    return `${mins} dakika`;
  }
  if (days < 45) return `${days} gün`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${months} ay`;
  const y = Math.floor(months / 12), m = months % 12;
  return m ? `${y} yıl ${m} ay` : `${y} yıl`;
}

/** "2 saat 10 dakika" gibi kısa süre ifadesi (doz aralıkları için) */
export function durationText(ms) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60), m = totalMin % 60;
  if (h === 0) return `${Math.max(1, m)} dakika`;
  if (m === 0 || h >= 6) return `${h} saat`;
  return `${h} saat ${m} dakika`;
}

/** "08:05" -> "saat 8:05" ; ses motorları bu biçimi doğal okur */
export function clockText(date) {
  const h = date.getHours(), m = date.getMinutes();
  return `saat ${h}:${String(m).padStart(2, '0')}`;
}

export const DOZ_ADLARI = { sabah: 'sabah', ogle: 'öğle', aksam: 'akşam', gece: 'gece' };

/** Saat dilimine göre doz adı: 08:00 -> "sabah", 20:00 -> "akşam" */
export function slotName(hhmm) {
  const h = +String(hhmm).split(':')[0];
  if (h >= 5 && h < 11) return 'sabah';
  if (h >= 11 && h < 16) return 'öğle';
  if (h >= 16 && h < 22) return 'akşam';
  return 'gece';
}
