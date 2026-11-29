// Türkçe metin yardımcıları: ilaç adını sesli okunacak hale getirme, tarih ve süre ifadeleri.
// Ses motoru "PAROL 500 MG 20 TB" gibi bir adı harf harf ya da yanlış okur.
// Burada adı "Parol 500 miligram 20 tablet" biçimine çeviriyoruz.

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Listelerde ilaç adları çoğunlukla büyük harfle ve uluslararası yazımla geçer: "METFORMIN".
// Türkçe küçültme bunu "metformın" yapar. Metinde hiç "İ" yoksa I'yı i kabul ederiz;
// "İ" varsa yazım Türkçe kurallara göredir, o zaman I gerçekten ı'dır.
const lower = (s, trCase = /[İı]/.test(s)) => (trCase ? s : s.replace(/I/g, 'i')).toLocaleLowerCase('tr-TR');
const upper = (s) => s.toLocaleUpperCase('tr-TR');

/** Türkçe kurallarına göre her kelimenin ilk harfini büyütür (i/İ, ı/I doğru). */
export function titleCaseTr(s, trCase) {
  return lower(s, trCase).replace(/(^|[\s\-/(])([a-zçğıöşü])/g, (m, p, c) => p + upper(c));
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
];

/**
 * Ham ilaç adını sese uygun hale getirir.
 *   "PAROL 500 MG 20 TB"            -> "Parol 500 miligram 20 tablet"
 *   "IBUCOLD 100 MG/5 ML 150 ML SR" -> "Ibucold her 5 mililitrede 100 miligram, 150 mililitre şurup"
 */
export function speakableName(raw) {
  if (!raw) return '';
  let s = upper(String(raw))
    .replace(/[*#]+/g, ' ')
    .replace(/\((PSI|ITHAL|İTHAL|KAMU|ESKİ|YENİ)\)/g, ' ')
    .replace(/(\d),(\d)/g, '$1 virgül $2')
    .replace(/(\d)\.(\d)/g, '$1 virgül $2')
    .replace(/%\s?(\d+(?: virgül \d+)?)/g, 'yüzde $1 ')
    .replace(/(\d+(?: virgül \d+)?)\s?%/g, 'yüzde $1 ');

  // Oran: 100 MG/5 ML  -> her 5 mililitrede 100 miligram
  s = s.replace(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|IU|İÜ|MMOL)\s?\/\s?(\d+(?: virgül \d+)?)?\s?(ML|G|GR|L|DOZ|DOSE)\b/g,
    (m, n1, u1, n2, u2) => {
      const a = UNITS[u1]?.[0] ?? lower(u1);
      const b = UNITS[u2]?.[1] ?? lower(u2);
      return n2 ? `her ${n2} ${b} ${n1} ${a},` : `her ${b} ${n1} ${a},`;
    });

  // Tek birim: 500 MG -> 500 miligram
  s = s.replace(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|ML|L|IU|İÜ|MMOL)\b/g,
    (m, n, u) => `${n} ${UNITS[u]?.[0] ?? lower(u)}`);

  for (const [re, w] of WORDS) s = s.replace(re, w);

  s = s.replace(/\s*\+\s*/g, ' artı ').replace(/\s*\/\s*/g, ' ').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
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
  const trCase = /[İı]/.test(String(raw));
  let s = upper(String(raw)).replace(/[*#]+/g, ' ').replace(/\((PSI|ITHAL|İTHAL)\)/g, ' ');
  s = s.replace(/(\d)\s?(MCG|MG|ML|GR|IU|G)\b/g, (m, n, u) => `${n} ${u}`);
  for (const [re, w] of WORDS) s = s.replace(re, w);
  return s.split(/\s+/).filter(Boolean).map((tok) => {
    if (/^(MCG|MG|ML|GR|G|IU|L)$/.test(tok)) return lower(tok);
    if (/^(?:\d+|MCG|MG|ML|GR|G|IU|L|DOZ)(?:\/(?:\d+|MCG|MG|ML|GR|G|L|DOZ))+$/.test(tok)) return lower(tok);
    if (tok === upper(tok) && /[A-ZÇĞİÖŞÜ]/.test(tok)) return titleCaseTr(tok, trCase);
    return tok;
  }).join(' ').replace(/\s+,/g, ',');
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
