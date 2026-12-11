// Uygulamanın kendi sesi için metni okunuşa hazırlar: sayılar, saatler, kısaltmalar yazıya döner.
// Telefonun ses motoru bunları kendisi yapıyordu; kendi sesimizde bu iş bize düşüyor.

const BIRLER = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const ONLAR = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const BUYUK = [[1e9, 'milyar'], [1e6, 'milyon'], [1e3, 'bin']];

/** 0 ile 999 999 999 999 arası tam sayıyı yazıya çevirir: 2028 -> "iki bin yirmi sekiz" */
export function sayiYazi(n) {
  n = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'sıfır';
  const out = [];
  for (const [deger, ad] of BUYUK) {
    if (n >= deger) {
      const k = Math.floor(n / deger); n %= deger;
      out.push(k === 1 && ad === 'bin' ? 'bin' : `${yuzler(k)} ${ad}`);   // "bir bin" denmez, "bir milyon" denir
    }
  }
  if (n) out.push(yuzler(n));
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function yuzler(n) {
  const y = Math.floor(n / 100), o = Math.floor((n % 100) / 10), b = n % 10;
  return [y ? (y === 1 ? 'yüz' : `${BIRLER[y]} yüz`) : '', ONLAR[o], BIRLER[b]].filter(Boolean).join(' ');
}

/** Rakam dizisini tek tek okur: "05" -> "sıfır beş" (parti numarası gibi) */
function rakamRakam(s) { return [...s].map((d) => sayiYazi(+d)).join(' '); }

const HARF = {
  a: 'a', b: 'be', c: 'ce', ç: 'çe', d: 'de', e: 'e', f: 'fe', g: 'ge', ğ: 'yumuşak ge', h: 'he', ı: 'ı', i: 'i',
  j: 'je', k: 'ka', l: 'le', m: 'me', n: 'ne', o: 'o', ö: 'ö', p: 'pe', q: 'kü', r: 're', s: 'se', ş: 'şe', t: 'te',
  u: 'u', ü: 'ü', v: 've', w: 've', x: 'iks', y: 'ye', z: 'ze',
};

// Türkçe kurallarla okununca bozulan sık kelimeler
const SOZLUK = new Map(Object.entries({
  whatsapp: 'vatsap', talkback: 'tolkbek', voiceover: 'voysover', android: 'android', iphone: 'ayfon',
  ilaçses: 'ilaçses', iv: 'i ve', im: 'i me', sc: 'se ce', iu: 'ünite', meq: 'mili ekivalan', anhidr: 'anhidır', pdf: 'pe de fe', qr: 'kü ar', ok: 'tamam', google: 'gugıl', excel: 'eksel', chrome: 'krom',
  safari: 'safari', edge: 'ec', online: 'onlayn', play: 'pley', store: 'stor', youtube: 'yutub', bluetooth: 'bluetut',
  freshfruit: 'freşfrut', fresh: 'freş', fruit: 'frut', plus: 'plas', forte: 'forte', cold: 'kold', flu: 'flu',
}));

const lower = (s) => s.toLocaleLowerCase('tr-TR');

const BIRIM = { mg: 'miligram', mcg: 'mikrogram', 'µg': 'mikrogram', 'μg': 'mikrogram', ml: 'mililitre', kg: 'kilogram', gr: 'gram',
  g: 'gram', iu: 'ünite', lt: 'litre', cm: 'santimetre', mm: 'milimetre' };

// İlaç adlarındaki kelimelerin okunuşu (tools/ses_sozluk.mjs üretir): Türkçe harfleri düşmüş yazımlar
// ("icin" -> "için") ve İngilizce/Latince adlar ("amoxicillin" -> "amoksisilin"). Yüklenmezse kurallar çalışır.
let SOZLUK_ILAC = new Map();
export function sozlukYukle(obj) { SOZLUK_ILAC = new Map(Object.entries(obj || {})); }

/**
 * Telefonun sesi için hafif okunuş: sayılara ve noktalamaya dokunmaz (telefon onları kendisi okur), yalnız
 * ilaç sözlüğündeki kelimeleri ve açıkça yabancı yazılmış kelimeleri Türkçe okunuşa çevirir.
 */
export function telefonOkunus(text) {
  return String(text).replace(/[\p{L}][\p{L}'’]*/gu, (w) => {
    const lw = lower(w.replace(/['’]/g, ''));
    if (SOZLUK_ILAC.has(lw)) return SOZLUK_ILAC.get(lw);
    if (yabanciMi(lw) && !SOZLUK.has(lw)) return yabanciOku(lw);
    return w;
  });
}

/** Kelime yabancı mı: Türkçede olmayan harf ve harf grupları */
export function yabanciMi(w) {
  if (/[çğıöşü]/.test(w)) return false;                // Türkçe harfli kelime yabancı sayılmaz
  return /[qwx]|ph|th|sh|ch|ck|gh|ee|oo|ou|tion|sion|^c[^aeıioöuüh]|[^aeıioöuüy]y[^aeıioöuüy]|[^aeıioöuüy]y$|^y[^aeıioöuü]/.test(w);
}

/**
 * Yabancı (İngilizce, Latince) kelimeyi Türkçe yazımla yeniden yazar; ilaç adları eczacıların okuduğu gibi:
 *   amoxicillin -> amoksisilin, calcium -> kalsiyum, nicotine -> nikotin, ceftriaxone -> seftriakson
 */
export function yabanciOku(w) {
  let s = lower(w);
  s = s.replace(/tions?$/, 'syon').replace(/sions?$/, 'syon').replace(/ose$/, 'oz').replace(/(?<=[^aeiou])es$/, 's');
  s = s.replace(/sch/g, 'ş').replace(/ph/g, 'f').replace(/th/g, 't').replace(/sh/g, 'ş').replace(/ch/g, 'k')
    .replace(/ck/g, 'k').replace(/gh/g, 'g').replace(/kh/g, 'h').replace(/qu/g, 'kv').replace(/q/g, 'k')
    .replace(/wh/g, 'v').replace(/w/g, 'v').replace(/x/g, 'ks');
  s = s.replace(/cc(?=[eiy])/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k');
  s = s.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ou/g, 'u')
    ;
  // y: ünsüzler arasında, sonda ya da başta ünsüzden önce i okunur
  s = s.replace(/(?<=[^aeıioöuü])y(?=[^aeıioöuü]|$)/g, 'i').replace(/^y(?=[^aeıioöuü])/, 'i');
  // Sondaki okunmayan e (İngilizce yazım): nicotine, lidocaine, balance, sulfate; "mililitre", "forte" gibi
  // iki ünsüzden sonraki e okunur
  if (s.length >= 5 && (/[aeiıoöuü][bdfgklmnprstvz]e$/.test(s) || /(nce|tte|lle|nse)$/.test(s))) s = s.slice(0, -1);
  // -ium -> -iyum: calcium -> kalsiyum
  s = s.replace(/ium$/, 'iyum');
  // İkiz ünsüzler teke iner (Türkçe okunuşta duyulmaz): amoxicillin -> amoksisilin
  s = s.replace(/([bcdfgklmnprstvz])\1/g, '$1');
  return s;
}

/**
 * Metni yalnız harf, boşluk ve noktalamadan oluşan okunuşa çevirir.
 *   "saat 20:04"      -> "saat yirmi sıfır dört"
 *   "23.041 ilaç"     -> "yirmi üç bin kırk bir ilaç"
 *   "2,5 ml"          -> "iki virgül beş ml"
 */
export function okunus(text) {
  let s = String(text || '').normalize('NFC');
  s = s.replace(/[“”"«»]/g, '').replace(/[‘’`´]/g, "'").replace(/[–—]/g, ', ').replace(/…/g, '.');
  // Noktalı kısaltmalar cümle sonu gibi okunmasın: "i.v." -> i ve, "I.U." -> ünite
  s = s.replace(/(?<![\p{L}])((?:\p{L}\.){2,})/gu, (m) => {
    const h = lower(m.replace(/\./g, ''));
    if (h === 'iu' || h === 'iü') return 'ünite ';
    return [...h].map((c) => HARF[c] || c).join(' ') + ' ';
  });
  // Romen rakamı: faktör VIII, tip II
  s = s.replace(/(faktör(?:ü)?|factor|tip|evre|set)\s+([IVX]{1,5}|[ivx]{2,5})(?![\p{L}])/giu, (m, a, r) => {
    const V = { i: 1, v: 5, x: 10 }; const t = r.toLowerCase(); let n = 0;
    for (let i = 0; i < t.length; i++) { const x = V[t[i]], y = V[t[i + 1]] || 0; n += x < y ? -x : x; }
    return n > 0 && n < 40 ? `${a} ${n}` : m;
  });
  // Bitişik yazılmış sayı ve harf: "30adet", "b12", "2x60" -> araya boşluk; sayılar arasındaki x "çarpı"
  s = s.replace(/(\p{L})(\d)/gu, '$1 $2').replace(/(\d)(\p{L})/gu, '$1 $2').replace(/(\d)\s*[x×]\s*(?=\d)/gi, '$1 çarpı ');
  // Birim kısaltmaları: "500 mg", "5mg/ml", "25 MCG" -> miligram, mililitre, mikrogram (kullanıcının yazdığı takma adlarda geçer)
  // Oran: "100 mg/5 ml" -> her 5 mililitrede 100 miligram
  s = s.replace(/(\d+(?:[.,]\d+)?)\s?(mcg|µg|μg|mg|g|iu)\s?\/\s?(\d+(?:[.,]\d+)?)?\s?(ml|g|kg|lt|l)(?![\p{L}])/giu, (m, n1, u1, n2, u2) => {
    const b = BIRIM[u2.toLowerCase()] || 'litre';
    return `her ${n2 ? n2 + ' ' : ''}${b}${/[ae]$/.test(b) ? 'de' : 'da'} ${n1} ${BIRIM[u1.toLowerCase()]}`;
  });
  s = s.replace(/(\d)\s?(mcg|µg|μg|mg|ml|kg|gr|g|iu|lt|cm|mm)(?![\p{L}])/giu, (m, d, u) => `${d} ${BIRIM[u.toLowerCase()]}`)
    .replace(/(?<![\p{L}])(mcg|µg|μg|mg|ml)(?![\p{L}])/gu, (m, u) => BIRIM[u]);          // yalnız küçük harf: "Mg" magnezyumdur
  s = s.replace(/%\s?(\d+(?:[.,]\d+)?)/g, 'yüzde $1').replace(/(\d+(?:[.,]\d+)?)\s?%/g, 'yüzde $1');
  // Saat: 20:00 -> yirmi, 20:04 -> yirmi sıfır dört, 8:30 -> sekiz otuz
  s = s.replace(/\b(\d{1,2}):(\d{2})\b(?![.,]?\d)/g, (m, h, dk) => {
    if (+h > 24 || +dk > 59) return m;
    if (+dk === 0) return sayiYazi(+h);
    return `${sayiYazi(+h)} ${+dk < 10 ? 'sıfır ' : ''}${sayiYazi(+dk)}`;
  });
  // Binlik ayırıcı: 23.041 -> 23041 (Türkçede nokta binlik, virgül ondalık)
  s = s.replace(/\b\d{1,3}(?:\.\d{3})+\b(?![.,]\d)/g, (m) => m.replace(/\./g, ''));
  // Ondalık: 2,5 ya da 2.5 -> iki virgül beş ; virgülden sonraki baştaki sıfırlar okunur (0,05 -> sıfır virgül sıfır beş)
  s = s.replace(/\b(\d+)[.,](\d+)\b/g, (m, a, b) => {
    const z = b.match(/^0+/)?.[0] || '';
    return `${sayiYazi(+a)} virgül ${z ? rakamRakam(z) + ' ' : ''}${b.length > z.length ? sayiYazi(+b) : ''}`.trim();
  });
  // Ek alan sayı: "1'de", "3'ü" -> sayı + ek (kesme kaldırılır)
  s = s.replace(/\b(\d+)'([a-zçğıöşü]+)/gi, (m, n, ek) => `${sayiYazi(+n)}${lower(ek)}`);
  // Uzun rakam dizileri (barkod, parti no) tek tek; diğerleri sayı olarak
  s = s.replace(/\b\d+\b/g, (m) => (m.length > 9 || (m.length > 1 && m[0] === '0') ? rakamRakam(m) : sayiYazi(+m)));
  // Kelimeler: sözlük, kısaltmalar
  s = s.replace(/[\p{L}][\p{L}'’]*/gu, (w) => {
    const lw = lower(w.replace(/['’]/g, ''));
    if (SOZLUK.has(lw)) return SOZLUK.get(lw);
    if (SOZLUK_ILAC.has(lw)) return SOZLUK_ILAC.get(lw);
    if (/^(IM|IV)$/.test(w)) return SOZLUK.get(w.toLowerCase());           // büyük I Türkçe küçültmede ı olur
    // Tamamı büyük, en çok 5 harf ve sesli harfi yok ya da bilinen kısaltma: harf harf ("TİTCK", "ATC", "SKT")
    if (w.length >= 2 && w.length <= 5 && w === w.toLocaleUpperCase('tr-TR') && /[A-ZÇĞİÖŞÜ]/.test(w)
      && (!/[AEIİOÖUÜ]/.test(w) || /^(ATC|SKT|GTIN|TİTCK)$/.test(w))) {
      return [...lower(w)].map((c) => HARF[c] || c).join(' ');
    }
    // Ünlüsüz kısa kelime (tek harf, "dbl", "cc"): harf adlarıyla
    if (w.length <= 4 && !/[aeıioöuüâîûAEIİOÖUÜ]/.test(w)) return [...lw].map((c) => HARF[c] || c).join(' ');
    if (yabanciMi(lw)) return yabanciOku(lw);
    return w.replace(/['’]/g, '');
  });
  // Kalan simgeler
  s = s.replace(/\s*\+\s*/g, ' artı ').replace(/\s*&\s*/g, ' ve ').replace(/\s*\/\s*/g, ' ')
    .replace(/[()[\]{}*#_<>|\\=~^]/g, ' ').replace(/\s*-\s*/g, ' ');
  return s.replace(/\s+([,.!?:;])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
