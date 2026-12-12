// İlaç adlarında ve etken maddelerde geçen kelimelerin okunuş sözlüğünü üretir: data/ses-sozluk.json
// Kaynak: data/ilaclar.json (TİTCK). Türkçe sözcük sıklığı: tools/veri/tr_50k.txt (FrequencyWords, CC BY-SA 4.0).
//  1. Türkçe harfleri düşmüş yazım ("icin", "cozelti"): Türkçe harfli biçimi sözlükte çok daha sıksa ona çevrilir.
//  2. Türkçede olmayan kelime ("amoxicillin", "Coraspin"): İngilizce/Latince okunuşla yeniden yazılır.
//  3. Türkçe kelime (sözlükte var ya da Türkçe ekle bitiyor): dokunulmaz.
// Kullanım: node tools/ses_sozluk.mjs [--goster N]
import { readFileSync, writeFileSync } from 'node:fs';
import { yabanciOku, yabanciMi } from '../js/ses/okunus.js';

const ROOT = new URL('../', import.meta.url);
const lower = (s) => s.toLocaleLowerCase('tr-TR');
const SIK = new Map();
for (const line of readFileSync(new URL('tools/veri/tr_50k.txt', ROOT), 'utf8').split('\n')) {
  const [w, n] = line.trim().split(' '); if (w) SIK.set(w, +n);
}
const sik = (w) => SIK.get(w) || 0;
const TR_HARF = /[çğıöşü]/;
// Türkçe ek ya da kök belirtisi: gelecek zaman, -ıcı, -lık, -lı, -sız, -mış, -an/-en sıfat-fiil, -ma/-me...
const TR_EK = /(acak|ecek|ıcı|ici|ucu|ücü|ıcısı|icisi|lık|lik|luk|lük|lı|li|lu|lü|sız|siz|suz|süz|mış|miş|muş|müş|mis|mus|ilmis|ılmis|lan|len|leri|ları|sı|si|su|sü|ları|dır|dir|ında|inde|daki|deki|ması|mesi|lama|leme|ları)$/;

// Türkçe harfi düşmüş yazımın en olası Türkçe biçimi (yoksa null)
function turkcele(w) {
  const pos = []; for (let i = 0; i < w.length; i++) if ('cgiosu'.includes(w[i])) pos.push(i);
  if (pos.length > 12) return null;
  const KAR = { c: 'ç', g: 'ğ', i: 'ı', o: 'ö', s: 'ş', u: 'ü' };
  let best = null, bn = sik(w);
  for (let m = 1; m < 1 << pos.length; m++) {
    const a = [...w]; pos.forEach((p, k) => { if (m & (1 << k)) a[p] = KAR[a[p]]; });
    const v = a.join(''), n = sik(v);
    // Yalnız i -> ı değişen biçim (alanin -> alanın) ancak Türkçe bir ekle bitiyorsa kabul (damlasi -> damlası)
    const yalnizI = [...v].every((ch, i) => ch === w[i] || (w[i] === 'i' && ch === 'ı'));
    if (n > bn * 2 && n > 30 && (!yalnizI || TR_EK.test(v))) { best = v; bn = n; }
  }
  return best;
}

const db = JSON.parse(readFileSync(new URL('data/ilaclar.json', ROOT)));
const fi = Object.fromEntries(db.fields.map((f, i) => [f, i]));

// Büyük harfli adlarda Türkçe harfler kayboluyor: "HAZIRLAMAK" (ı), "ICIN" (İÇİN), "COZELTI" (ÇÖZELTİ).
// Uygulama I'yı i, C'yi c sayıyor. Türkçe sıklık listesinde Türkçe harfli biçimi açıkça daha sık olan kelimeler
// için doğru küçük harf yazımı (js/tr-yazim.js); ekran, telefonun sesi ve kendi ses birlikte düzelir.
const yazim = {};
const buyukler = new Set();
for (const r of db.rows) for (const w of String(r[fi.name]).match(/[A-ZÇĞİÖŞÜ]+/g) || []) if (/[ICGOSU]/.test(w) && w.length >= 3) buyukler.add(w);
const KAR = { c: 'ç', g: 'ğ', i: 'ı', o: 'ö', s: 'ş', u: 'ü' };
const KISA_TR = new Set(['TUP', 'SAC', 'ARTI', 'ICI', 'COK', 'AŞI', 'DIŞ', 'SIVI', 'İCİN', 'ICIN', 'GOZ', 'YAGI', 'TANI']);
for (const W of buyukler) {
  const w = (/[İı]/.test(W) ? W : W.replace(/I/g, 'i')).toLocaleLowerCase('tr-TR');   // uygulamanın bugünkü okuyuşu
  const pos = [...W].map((c, i) => ('ICGOSU'.includes(c) ? i : -1)).filter((i) => i >= 0);
  if (pos.length > 10) continue;
  let best = w, bn = sik(w);
  for (let m = 1; m < 1 << pos.length; m++) {
    const a = [...w]; pos.forEach((p, k) => { if (m & (1 << k)) a[p] = W[p] === 'I' ? (a[p] === 'i' ? 'ı' : 'i') : KAR[a[p]]; });
    const v = a.join(''), n = sik(v);
    if (n > bn * 2 && n >= 20) { best = v; bn = n; }
  }
  // Kısa kelimeler İngilizce olabilir (CARE, ONE): 5 harften kısaysa yalnız bilinen Türkçe kelimeler
  if (best !== w && (W.length >= 5 || KISA_TR.has(W))) yazim[W] = best;
}
// Etken maddeler küçük harfle ama yer yer Türkçe harfsiz yazılmış ("zeytinyaği", "karişimi")
const kucukler = new Set();
for (const r of db.rows) for (const w of String(r[fi.ingredient] || '').match(/[a-zçğıöşü]+/g) || []) if (/[cgiosu]/.test(w) && w.length >= 4) kucukler.add(w);
for (const w of kucukler) {
  const pos = [...w].map((c, i) => ('cgiosu'.includes(c) ? i : -1)).filter((i) => i >= 0);
  if (pos.length > 10) continue;
  let best = w, bn = sik(w);
  for (let m = 1; m < 1 << pos.length; m++) {
    const a = [...w]; pos.forEach((p, k) => { if (m & (1 << k)) a[p] = KAR[a[p]]; });
    const v = a.join(''), n = sik(v);
    if (n > bn * 2 && n >= 20) { best = v; bn = n; }
  }
  if (best !== w) yazim[w] = best;
}
// Ünlü uyumu: sıklık listesinde olmayan Türkçe ekli kelimelerde kalın ünlüden sonra gelen I, ı'dır
// ("UZATILMIŞ" -> uzatılmış, "LAKTATLI" -> laktatlı, "saflaştirilmiş" -> saflaştırılmış). İlaç adları (aspirin,
// metformin) uyuma uymaz; kural yalnız Türkçe eklerle biten kelimelere ve bilinen köklere uygulanır.
// Yalnız sondaki ek zincirine bakılır: i olmayan son ünlü kalınsa ondan sonraki i'ler ı olur. Kök içindeki i'ye
// dokunulmaz ("aktifleştirilmiş" aynı kalır; "zayıf" gibi kökler aşağıdaki listede).
const uyumlu = (w) => { let son = -1; for (let i = 0; i < w.length; i++) if ('aıoueöü'.includes(w[i])) son = i; return son >= 0 && 'aıou'.includes(w[son]) ? w.slice(0, son) + w.slice(son).replace(/i/g, 'ı') : w; };
const KOK = [[/^da[gğ]il(?=abil)/, 'dağıl'], [/^kizamik/, 'kızamık'], [/ya[gğ]i$/, 'yağı'], [/^salim$/, 'salım'], [/^basiş$/, 'basış'], [/^zayif/, 'zayıf']];
const UYUM_DISI = new Set(['byannli']);                                   // marka adı
function uyumDuzelt(w) {
  if (UYUM_DISI.has(w)) return w;
  if (/m[iı]ş$/.test(w)) { let v = w; for (const [re, y] of KOK) v = v.replace(re, y); return uyumlu(v); }   // -mış, -ılmış, -tırılmış
  if (w.length >= 7 && /[aıou][^aeıioöuü]+l[iı]$/.test(w)) return uyumlu(w);          // -lı
  let v = w; for (const [re, y] of KOK) v = v.replace(re, y);
  return /^kızamık/.test(v) ? v.replace(/çik$/, 'çık') : v;
}
let uyumSay = 0;
for (const W of buyukler) {
  if (yazim[W] || /[İı]/.test(W)) continue;
  const w = W.replace(/I/g, 'i').toLocaleLowerCase('tr-TR'), v = uyumDuzelt(w);
  if (v !== w) { yazim[W] = v; uyumSay++; }
}
for (const w of kucukler) {
  const v = uyumDuzelt(yazim[w] || w);
  if (v !== (yazim[w] || w)) { yazim[w] = v; uyumSay++; }
}
// Sıklık listesinin yanılttığı kelimeler: ilaç dilinde başka anlama gelir ("gotu kola" bitkisi, "alanin" amino asidi)
for (const w of ['alanin', 'alin', 'gotu', 'susu', 'itis', 'KACIN']) delete yazim[w];   // Kacin bir marka (amikasin)
// Sıklık listesinde bulunmayan, ama ilaç adlarında çok geçen Türkçe kelimeler (elle; büyük harfle yazılış -> doğrusu)
Object.assign(yazim, {
  COZELTI: 'çözelti', COZELTISI: 'çözeltisi', SUSPANSIYON: 'süspansiyon', INFUZYON: 'infüzyon', INFUZYONLUK: 'infüzyonluk',
  KLORUR: 'klorür', SOLUSYON: 'solüsyon', SOLUSYONU: 'solüsyonu', GRANUL: 'granül', SASE: 'saşe', AGIZDA: 'ağızda',
  HAZIRLAMADA: 'hazırlamada', SISE: 'şişe', DAGILAN: 'dağılan', UZATILMIS: 'uzatılmış', OVUL: 'ovül', EMULSIYON: 'emülsiyon',
  ENJEKTOR: 'enjektör', KULLANIMLIK: 'kullanımlık', DAMLASI: 'damlası', SURUP: 'şurup', KAPSUL: 'kapsül', ICEREN: 'içeren',
  ICIN: 'için', CIGNEME: 'çiğneme', COCUK: 'çocuk', COCUKLAR: 'çocuklar', BUYUK: 'büyük', KUCUK: 'küçük', TUP: 'tüp',
  CIGNENEBILIR: 'çiğnenebilir', COZUNEBILIR: 'çözünebilir', COZUNUR: 'çözünür', DILALTI: 'dilaltı', SALINIMLI: 'salınımlı',
  KARTUS: 'kartuş', SUBKUTAN: 'subkütan', INTRAVENOZ: 'intravenöz', CILASI: 'cilası', CENTIKLI: 'çentikli', PERFUZYON: 'perfüzyon',
  SALI: 'salı', BILESENLI: 'bileşenli', JENERATOR: 'jeneratör', JENERATORU: 'jeneratörü', KAPSUL: 'kapsül', IZOTONLK: 'izotonik', INFIZYONLUK: 'infüzyonluk', KAPLITABLET: 'kaplı tablet', SUSPANSIYONU: 'süspansiyonu', INFUZYONU: 'infüzyonu',
});
writeFileSync(new URL('js/tr-yazim.js', ROOT), `// tools/ses_sozluk.mjs üretir: TİTCK'nin büyük harfli adlarında Türkçe harfi kaybolmuş kelimelerin doğru yazımı\n`
  + `export const TR_YAZIM = ${JSON.stringify(Object.fromEntries(Object.entries(yazim).sort(([a], [b]) => a.localeCompare(b, 'tr'))))};\n`);
console.log(`büyük harfli kelime: ${buyukler.size}, Türkçe harfle düzeltilen: ${Object.keys(yazim).length} (ünlü uyumuyla: ${uyumSay})`);

// tr.js yeni yazım tablosunu kullansın diye ancak şimdi yüklenir
const { speakableName, speakableIngredient } = await import('../js/tr.js');

const sayi = new Map();
for (const r of db.rows) {
  for (const t of [speakableName(r[fi.name]), speakableIngredient(r[fi.ingredient] || '')]) {
    for (const w of lower(t).match(/[a-zçğıöşüâîûqwx]+/g) || []) sayi.set(w, (sayi.get(w) || 0) + 1);
  }
}
const sozluk = {}; const tur = { turkce_harf: 0, yabanci: 0, turkce: 0 };
const kayit = [];
// Türkçe harfleri düşmüş, sıklık listesinde Türkçe biçimi bulunamayan sık ilaç kelimeleri (elle)
const ELLE = { cozelti: 'çözelti', cozeltisi: 'çözeltisi', cozeltili: 'çözeltili', cozunur: 'çözünür', cozunen: 'çözünen',
  uzatilmis: 'uzatılmış', uzatilmış: 'uzatılmış', dagilan: 'dağılan', agizda: 'ağızda', salimli: 'salımlı', inhalasyonluk: 'inhalasyonluk',
  icin: 'için', sulandirilmis: 'sulandırılmış', kati: 'katı', gozde: 'gözde', bogaz: 'boğaz', cocuk: 'çocuk', cocuklar: 'çocuklar',
  icecek: 'içecek', icermeyen: 'içermeyen', sekersiz: 'şekersiz', surup: 'şurup', supozituar: 'supozituvar',
  iceren: 'içeren', siringa: 'şırınga', kapsul: 'kapsül' };
// İngilizce sonla biten ama Türkçe olan kelimeler
const TURKCE = new Set(['rafine', 'forte', 'mililitre', 'litre', 'liyofilize', 'tablete', 'ampule', 'ince', 'tane', 'aerosol', 'epoetin',
  'cilde', 'gidericiler', 'kesiciler', 'konjuge']);
const YABANCI_SON = /(ine|one|ide|ate|ole|ose|yne|ene|nce|tte|ase)$/;
for (const [w, n] of sayi) {
  if (w.length <= 3 || !/[aeıioöuü]/.test(w)) continue;      // kısaltmalar (sc, pvc, mbq) harf harf okunur
  if (ELLE[w]) { sozluk[w] = ELLE[w]; tur.turkce_harf++; kayit.push([n, w, ELLE[w], 'elle']); continue; }
  const isaret = yabanciMi(w) || w.includes('c') || (w.length >= 6 && YABANCI_SON.test(w));
  // Altyazılardan derlenen listede İngilizce kelimeler de geçer ("cold" 447 kez); yabancı görünen kelimede eşik yüksek
  if (TR_HARF.test(w) || sik(w) >= (isaret ? 1000 : 300) || TURKCE.has(w)) { tur.turkce++; continue; }
  const t = turkcele(w);
  if (t) { sozluk[w] = t; tur.turkce_harf++; kayit.push([n, w, t, 'türkçe']); continue; }
  // Yabancı say: Türkçede olmayan harf grubu, c (Türkçe yazımlı ilaç adları k/s kullanır) ya da İngilizce son.
  if (!isaret || TR_EK.test(w)) { tur.turkce++; continue; }
  const y = yabanciOku(w);
  if (y !== w) { sozluk[w] = y; tur.yabanci++; kayit.push([n, w, y, 'yabancı']); }
}
// Elle yazılanlar listede geçmese de sözlükte kalır: kullanıcı takma adı Türkçe harfsiz yazabilir ("icin", "surup")
for (const [k, v] of Object.entries(ELLE)) if (!sozluk[k]) sozluk[k] = v;
const sirali = Object.fromEntries(Object.entries(sozluk).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('data/ses-sozluk.json', ROOT), JSON.stringify(sirali));
console.log(`kelime: ${sayi.size}, sözlüğe giren: ${Object.keys(sozluk).length}`, tur);
const N = process.argv.includes('--goster') ? +process.argv[process.argv.indexOf('--goster') + 1] : 0;
for (const [n, w, t, k] of kayit.sort((a, b) => b[0] - a[0]).slice(0, N)) console.log(String(n).padStart(5), k.padEnd(8), w.padEnd(22), t);
