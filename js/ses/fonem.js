// Türkçe yazıdan ses modelinin beklediği ses birimlerine (fonem) çeviri.
// Türkçe yazı okunuşa çok yakın olduğu için kurallarla yapılabiliyor: hece, vurgu ve birkaç ses
// değişimi (ince l / kalın ɫ, ünlüler arası ɾ, ğ'nin uzatması). Model eğitilirken kullanılan sembol
// takımıyla aynı sembolleri üretir; tools/fonem_olc.py bu çıktıyı başvuru çıktısıyla karşılaştırır.

const UNLU = 'aeıioöuüâîû';
const KALIN = new Set(['a', 'ı', 'o', 'u']);          // art ünlüler: l kalın (ɫ) okunur
const INCE = new Set(['e', 'i', 'ö', 'ü', 'â', 'î', 'û']);
const isV = (c) => !!c && UNLU.includes(c);

// Vurgusuz küçük kelimeler (bağlaç, soru eki, sayı olarak "bir")
const VURGUSUZ = new Set(['ve', 'ile', 'de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'bir', 'bu', 'şu', 'misin', 'mısın', 'musun', 'müsün']);
// Vurgusu ilk hecede olan sık kelimeler (Türkçede yer adları, bazı zarflar ve ay adları böyledir)
const ILK_HECE = new Set(['değil', 'henüz', 'nisan', 'ekim', 'şimdi', 'sonra', 'yarın', 'bugün', 'ancak', 'belki', 'yalnız', 'hemen', 'nasıl',
  'ankara', 'türkiye', 'avrupa', 'lütfen', 'evet', 'hayır', 'sekiz', 'otuz', 'dokuz', 'seksen', 'doksan', 'neden', 'ama',
  'nerede', 'niçin', 'çünkü', 'mesela', 'tabii', 'aşağı', 'yukarı', 'önce', 'artık', 'hiç', 'öyle', 'böyle', 'şöyle']);

/** Kelimeyi hecelere böler. Ünlüler arası tek ünsüz sonraki heceye, iki ünsüz ayrılır, üçünde ilk ikisi kalır. */
function heceler(w) {
  const v = []; for (let i = 0; i < w.length; i++) if (isV(w[i])) v.push(i);
  if (!v.length) return [w];
  const out = []; let start = 0;
  for (let k = 0; k < v.length - 1; k++) {
    const between = v[k + 1] - v[k] - 1;           // iki ünlü arasındaki ünsüz sayısı
    const cut = between <= 1 ? v[k] + 1 : v[k] + 1 + (between - 1);
    out.push(w.slice(start, cut)); start = cut;
  }
  out.push(w.slice(start));
  return out;
}

/** Bir kelimenin fonemleri (dizi). vurgu: true ise birincil vurgu işareti eklenir. */
export function kelimeFonem(word, vurgu = true) {
  const w = word.toLocaleLowerCase('tr-TR').normalize('NFC').replace(/[^a-zçğıöşüâîûqwx]/g, '').replace(/x/g, 'ks');
  if (!w) return [];
  const sy = heceler(w);
  // Vurgulu hece: varsayılan son hece
  let vh = sy.length - 1;
  if (!vurgu || VURGUSUZ.has(w)) vh = -1;
  else if (ILK_HECE.has(w)) vh = 0;
  else {
    // Olumsuzluk ve ad-fiil eki -ma/-me vurgu almaz, vurgu önündeki hecede kalır: kullanma, almadın, gelmedi
    // (-maz/-mez vurgulu olduğu için listede yok; "zamanı", "düğmesine" gibi adlar yanlış yakalanmasın diye
    //  ardından yalnız d, y, z ile başlayan ek gelirse sayılır)
    const mi = sy.findIndex((h, i) => i >= 1 && /^(ma|me)$/.test(h) && (i === sy.length - 1 || /^[dyz]/.test(sy[i + 1])));
    // Şimdiki zaman -yor: vurgu yor'dan önceki ünlüde (konuşuyor, açılıyor, görünmüyor)
    const yi = sy.findIndex((h, i) => i >= 1 && /^yor/.test(h));
    // Çoğul + vasıta eki (-lar-la, -ler-le): vurgu çoğul ekinde (ilaçlarla, adımlarla)
    const n = sy.length;
    if (yi > 0) vh = yi - 1;
    else if (mi > 0) vh = mi - 1;
    else if (n >= 3 && /^(la|le)$/.test(sy[n - 1]) && /^(lar|ler)$/.test(sy[n - 2])) vh = n - 2;
    else if (sy.length >= 2 && /(yum|um)$/.test(sy[sy.length - 1]) && /[iy]um$/.test(w)) vh = sy.length - 2;   // sodyum, potasyum, ipratropium
    else if (w.startsWith('mililitre') && w.length > 9) vh = 2;                         // mililitrede: mili-LİT-re-de
  }

  const out = [];
  let pos = 0;
  { let st = 0; sy.forEach((h, i) => { if (i === vh) VURGU_HECE = { w, start: st, end: st + h.length }; st += h.length; }); if (vh < 0) VURGU_HECE = { w: '', start: -1, end: -1 }; }
  sy.forEach((h, si) => {
    // Ünsüzle biten hece kapalı; ama art ünlü ya da ö/ü'den sonraki ğ heceyi kapatmaz, ünlüyü uzatır
    const last = h[h.length - 1];
    // İkiz patlamalı ünsüzün ilki de heceyi kapatmaz (dik-kat -> di + kːat): ünsüz uzar, ünlü açık kalır
    const ikiz = !isV(last) && 'bcçdgkpt'.includes(last) && (sy[si + 1] || '')[0] === last && isV(h[h.length - 2] || '');
    const closed = !isV(last) && !ikiz && !(last === 'ğ' && !/[ei]/.test(h[h.length - 2] || ''));
    const final = si === sy.length - 1;
    const coda = closed ? h.slice(h.search(/[aeıioöuüâîû][^aeıioöuüâîû]*$/) + 1) : '';
    for (let j = 0; j < h.length; j++, pos++) {
      const c = h[j];
      const prev = w[pos - 1] || '', next = w[pos + 1] || '';
      if (isV(c)) {
        if (si === vh) out.push('ˈ');
        let v = unluSes(c, closed, final, coda);
        // Kalın l'den sonraki kapalı o (bloker, klorür) konuşma tanıyıcıyla dinlemede ü/u gibi duyuldu; açık ɔ
        // daha doğru anlaşılıyor (tools/telaffuz_tarama.py, A/B: 75 denemede 38 -> 52, 84 denemede 47 -> 55)
        if (v === 'o' && out.filter((x) => x !== 'ˈ').at(-1) === 'ɫ') v = 'ɔ';
        out.push(v);
        continue;
      }
      if (c === prev && 'bcçdgkpt'.includes(c)) { out.push('ː'); continue; }   // ikiz patlamalı: dikkat -> dikːat
      out.push(...unsuzSes(c, w, pos, prev, next, out));
    }
  });
  return ğBirlestir(out);
}

// "çubuğu", "ağaç": ğ'nin iki yanında aynı ünlü varsa tek uzun ünlü okunur (ʊː), vurgu korunur
const AYNI = { a: 'a', ɯ: 'ɯ', o: 'o', ɔ: 'o', u: 'u', ʊ: 'u', e: 'e', ɛ: 'e', æ: 'e', i: 'i', ɪ: 'i', œ: 'œ', y: 'y', ø: 'y' };
function ğBirlestir(f) {
  for (let i = 1; i < f.length - 1; i++) {
    if (f[i] !== 'ː') continue;
    const v1 = f[i - 1]; let j = i + 1; const vurgulu = f[j] === 'ˈ'; if (vurgulu) j++;
    if (AYNI[v1] && AYNI[v1] === AYNI[f[j]]) {
      const yeni = [...f.slice(0, i - 1), ...(vurgulu ? ['ˈ'] : []), f[j], 'ː', ...f.slice(j + 1)];
      return ğBirlestir(yeni);
    }
  }
  return f;
}

function unluSes(c, closed, final, coda) {
  switch (c) {
    case 'a': case 'â': return 'a';
    case 'ı': return 'ɯ';
    case 'e': return closed && /^[lmn]/.test(coda) ? 'æ' : (closed || final) ? 'ɛ' : 'e';
    case 'i': case 'î': return (closed || final) ? 'ɪ' : 'i';
    case 'u': case 'û': return (closed || final) ? 'ʊ' : 'u';
    case 'o': return (closed || final) ? 'ɔ' : 'o';
    case 'ö': return 'œ';
    case 'ü': return (closed || final) ? 'ø' : 'y';
    default: return c;
  }
}

// Bir ünsüzün çevresindeki ünlü: önce sonraki (hece başıysa), yoksa önceki
function komsuUnlu(w, pos) {
  if (isV(w[pos + 1] || '')) return w[pos + 1];
  for (let i = pos - 1; i >= 0; i--) if (isV(w[i])) return w[i];
  for (let i = pos + 1; i < w.length; i++) if (isV(w[i])) return w[i];
  return '';
}

let VURGU_HECE = { w: '', start: -1, end: -1 };
const gVurgulu = (w, pos) => VURGU_HECE.w === w && pos >= VURGU_HECE.start && pos < VURGU_HECE.end;

function unsuzSes(c, w, pos, prev, next, out) {
  switch (c) {
    case 'c': return ['d', 'ʒ'];
    case 'ç': return ['t', 'ʃ'];
    case 'ş': return ['ʃ'];
    case 'j': return ['ʒ'];
    case 'y': return ['j'];
    case 'ğ': {
      const pv = [...w.slice(0, pos)].reverse().find(isV) || '';
      if (/[ei]/.test(pv)) return ['j'];                           // değil, iğne: y gibi
      if (pv === 'ı') return ['ɯ'];                                // ışığa
      return out[out.length - 1] === 'ː' ? [] : ['ː'];            // ağrı, yoğurt, öğün, dağ: önceki ünlü uzar
    }
    case 'l': {
      // Sonraki ünlü art ise kalın, e/ö/ü ise ince; i'den önce önceki ünlüye bakılır (kilo ɫ, bulin ɫ, kalem l)
      const nv = isV(next) ? next : '';
      const pv = [...w.slice(0, pos)].reverse().find(isV) || '';
      if (nv && KALIN.has(nv)) return ['ɫ'];
      if (nv && /[eöüâ]/.test(nv)) return ['l'];
      if (nv) return [KALIN.has(pv) ? 'ɫ' : 'l'];
      return [KALIN.has(pv || komsuUnlu(w, pos)) ? 'ɫ' : 'l'];
    }
    case 'r': {
      const pv = prev === 'ğ' ? w[pos - 2] : prev;
      return [isV(pv || '') && isV(next) ? 'ɾ' : 'r'];
    }
    case 'g': {
      // İnce ünlüden önce ɟ (gece, gibi, göz); ünsüzden sonra ve vurgulu hecede ɡ (bilgi, gölge);
      // ince ünlüden sonra hece sonunda da ɟ (miligram)
      if (/[öüâ]/.test(next)) return ['ɟ'];
      if (/[eiî]/.test(next)) return [isV(prev) || !prev || !gVurgulu(w, pos) ? 'ɟ' : 'ɡ'];
      return [/[ei]/.test(prev) && next && !isV(next) ? 'ɟ' : 'ɡ'];
    }
    case 'k': return [/â/.test(next) ? 'c' : 'k'];
    case 'q': return ['k'];
    case 'w': return ['v'];
    case 'x': return ['k', 's'];
    default: return [c];
  }
}

/**
 * Cümleyi fonem dizisine çevirir: kelimeler arası boşluk, noktalama korunur.
 * Metin önce okunus() ile yazıya çevrilmiş olmalı (sayı, saat, kısaltma).
 */
export function cumleFonem(text) {
  const out = [];
  const tokens = String(text).match(/[a-zA-ZçğıöşüâîûÇĞİÖŞÜÂÎÛ]+|[,.!?:;]/g) || [];
  tokens.forEach((t, i) => {
    if (/^[,.!?:;]$/.test(t)) { out.push(t); return; }
    if (out.length && out[out.length - 1] !== ' ') out.push(' ');
    out.push(...kelimeFonem(t));
  });
  while (out[0] === ' ') out.shift();
  return out;
}

/** Metni cümlelere böler (model her cümleyi ayrı üretir) */
export function cumleler(text) {
  return String(text).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
}

/** Fonemleri model kimliklerine çevirir: ^ _ f1 _ f2 _ ... $ (Piper biçimi) */
export function kimlikler(fonemler, map) {
  const ids = [...map['^'], ...map['_']];
  for (const f of fonemler) {
    const id = map[f]; if (!id) continue;
    ids.push(...id, ...map['_']);
  }
  ids.push(...map['$']);
  return ids;
}
