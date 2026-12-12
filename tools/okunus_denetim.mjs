// Okunuş denetimi: TİTCK listesindeki bütün ilaç adları ve etken maddeler, uygulamanın kendi cümleleri.
// Her metin uygulamadaki yoldan geçer: speakableName / speakableIngredient -> okunus -> fonem.
// Bulunan hata türleri (her biri sayılır, örnek verilir):
//   tekrar      kısaltma açılırken kelimenin bir parçası çoğalmış ("solüsyonüsyonu")
//   noktasiz    büyük I harfi i'ye çevrilmiş ama Türkçede ı'lı biçimi var ("kapali" -> kapalı)
//   uyum        Türkçe ekle biten kelimede ünlü uyumu bozuk ("uzatilmiş" -> uzatılmış)
//   ingilizce   etken madde alanında çevrilmemiş İngilizce grup adı
//   kisaltma    noktalı kısaltma cümle sonu gibi okunuyor ("i.v.")
//   kalan       okunuşta rakam ya da simge kalmış
//   fonem       modelin tanımadığı ses birimi
//   turkce_yab  Türkçe harfli kelimeye yabancı okunuş kuralı uygulanmış
//   harf_dustu  Türkçe harf (ç ğ ı ö ş ü) okunuşta kaybolmuş
// Kullanım: node tools/okunus_denetim.mjs [--ornek N]   Çıktı: docs/olcumler/okunus-denetim.json
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { speakableName, speakableIngredient } from '../js/tr.js';
import { okunus, sozlukYukle, yabanciMi } from '../js/ses/okunus.js';
import { cumleFonem } from '../js/ses/fonem.js';

const ROOT = new URL('../', import.meta.url);
const ORNEK = process.argv.includes('--ornek') ? +process.argv[process.argv.indexOf('--ornek') + 1] : 5;
sozlukYukle(JSON.parse(readFileSync(new URL('data/ses-sozluk.json', ROOT))));
const MAP = JSON.parse(readFileSync(new URL('vendor/ses/tr-dfki2.json', ROOT))).phoneme_id_map;
const SIK = new Map();
for (const l of readFileSync(new URL('tools/veri/tr_50k.txt', ROOT), 'utf8').split('\n')) { const [w, n] = l.split(' '); if (w) SIK.set(w, +n); }
const lower = (s) => s.toLocaleLowerCase('tr-TR');

const db = JSON.parse(readFileSync(new URL('data/ilaclar.json', ROOT)));
const fi = Object.fromEntries(db.fields.map((f, i) => [f, i]));
const metinler = [];
for (const r of db.rows) {
  metinler.push(['ilaç adı', r[fi.name], speakableName(r[fi.name])]);
  if (r[fi.ingredient]) metinler.push(['etken madde', r[fi.ingredient], speakableIngredient(r[fi.ingredient])]);
}
for (const f of readdirSync(new URL('js', ROOT))) {
  if (!f.endsWith('.js')) continue;
  const src = readFileSync(new URL(`js/${f}`, ROOT), 'utf8');
  for (const m of src.matchAll(/(['`])((?:(?!\1)[^\\\n$]){8,200})\1/g)) {
    const t = m[2];
    if (/[çğıöşüÇĞİÖŞÜ]/.test(t) && /\s/.test(t) && !/[<>{}=;]|\/\//.test(t)) metinler.push(['uygulama', t, t]);
  }
}

const hata = {}; const ornek = {};
const ekle = (tur, s) => { hata[tur] = (hata[tur] || 0) + 1; (ornek[tur] ||= []).length < ORNEK && ornek[tur].push(s); };
const goruldu = new Set();
for (const [kaynak, ham, soz] of metinler) {
  const anahtar = kaynak + soz; if (goruldu.has(anahtar)) continue; goruldu.add(anahtar);
  const o = okunus(soz);
  const f = cumleFonem(o);
  // tekrar: çıktıda yan yana tekrarlanan 4+ harflik parça, hamda yoksa
  const tk = lower(soz).match(/(\p{L}{4,})\1/u);
  const hamK = [lower(ham), ham.toLowerCase(), lower(ham.replace(/I/g, 'i'))];
  if (tk && !hamK.some((h) => h.includes(tk[0]))) ekle('tekrar', `${ham} -> ${soz}`);
  for (const w of lower(soz).match(/\p{L}+/gu) || []) {
    // noktasız: i'li kelimenin ı'lı bir biçimi Türkçede çok daha sık
    if (w.includes('i') && !SIK.has(w)) {
      const pos = [...w].map((c, i) => (c === 'i' ? i : -1)).filter((i) => i >= 0);
      if (pos.length <= 8) {
        let best = null, bn = 0;
        for (let m = 1; m < 1 << pos.length; m++) {
          const a = [...w]; pos.forEach((p, k) => { if (m & (1 << k)) a[p] = 'ı'; });
          const v = a.join(''); if ((SIK.get(v) || 0) > bn) { best = v; bn = SIK.get(v); }
        }
        if (best && bn >= 30) ekle('noktasiz', `${w} (doğrusu ${best}) | ${ham}`);
      }
    }
    if (/[çğıöşü]/.test(w) && yabanciMi(w)) ekle('turkce_yab', `${w} | ${ham}`);
    // uyum: Türkçe ekle biten kelimede kalın ünlüden sonra i kalmış ("uzatilmiş", "laktatli")
    if ((/m[iı]ş$/.test(w) || (w.length >= 7 && /[aıou][^aeıioöuü]+l[i]$/.test(w))) && /[aıou][^aeıoöuü]*i[^aeıoöuü]*$/.test(w) && w !== 'byannli') ekle('uyum', `${w} | ${ham}`);   // yalnız sondaki ek zinciri
  }
  // ingilizce: etken madde alanında çevrilmemiş İngilizce grup adı kalmış
  if (/(?<![\p{L}])(with|and|of|for|other|combinations?|preparations|agents|products|drugs)(?![\p{L}])/iu.test(soz)) ekle('ingilizce', `${ham} -> ${soz}`);
  if (/\p{L}\.\p{L}\./u.test(o)) ekle('kisaltma', `${soz} -> ${o}`);
  if (/[\d%&+=/\\*#@<>_]/.test(o)) ekle('kalan', `${soz} -> ${o}`);
  const bilinmeyen = [...new Set(f.filter((p) => !(p in MAP)))];
  if (bilinmeyen.length) ekle('fonem', `${bilinmeyen.join(' ')} | ${o}`);
  // harf düştü: sözlükteki Türkçe harf okunuşta yoksa (yabancı kurala ya da sözlüğe takılmış)
  const romensiz = (t) => lower(t.replace(/(?<![\p{L}])[IVX]{1,5}(?![\p{L}])/gu, ''));   // XIII gibi Romen rakamları sayılmaz
  const trSoz = (romensiz(soz).match(/[çğıöşü]/g) || []).length, trOk = (lower(o).match(/[çğıöşü]/g) || []).length;
  if (trOk < trSoz) ekle('harf_dustu', `${soz} -> ${o}`);
}
const sonuc = { metin: goruldu.size, hata, ornek };
writeFileSync(new URL('docs/olcumler/okunus-denetim.json', ROOT), JSON.stringify(sonuc, null, 1));
console.log(`metin: ${goruldu.size}`); console.log(hata);
for (const [t, l] of Object.entries(ornek)) { console.log(`\n# ${t}`); for (const s of l) console.log('  ', s); }
