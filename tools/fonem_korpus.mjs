// Fonem ölçümü için Türkçe derlem: uygulamanın söylediği cümleler + ilaç adları ve etken maddeler.
// Çıktı: JSON satırlar {kaynak, metin, okunus, fonem}  (stdout)
import { readFileSync, readdirSync } from 'node:fs';
import { speakableName, speakableIngredient } from '../js/tr.js';
import { okunus } from '../js/ses/okunus.js';
import { cumleFonem } from '../js/ses/fonem.js';

const N = +(process.argv[2] || 2000);
const db = JSON.parse(readFileSync(new URL('../data/ilaclar.json', import.meta.url)));
const fi = Object.fromEntries(db.fields.map((f, i) => [f, i]));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const rows = [...db.rows].sort(() => rnd() - 0.5).slice(0, N);
const items = [];
for (const r of rows) items.push(['ilaç adı', speakableName(r[fi.name])]);
const ings = [...new Set(db.rows.map((r) => r[fi.ingredient]).filter(Boolean))].sort(() => rnd() - 0.5).slice(0, Math.round(N / 2));
for (const g of ings) items.push(['etken madde', speakableIngredient(g)]);
// Uygulama cümleleri: js içindeki Türkçe metin dizgileri (en az iki kelime)
const seen = new Set();
for (const f of readdirSync(new URL('../js', import.meta.url))) {
  if (!f.endsWith('.js')) continue;
  const src = readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
  for (const m of src.matchAll(/(['`])((?:(?!\1)[^\\\n$]){8,200})\1/g)) {
    const t = m[2];
    if (!/[çğıöşüÇĞİÖŞÜ]/.test(t) || !/\s/.test(t) || /[<>{}=;]|\/\//.test(t) || seen.has(t)) continue;
    seen.add(t); items.push(['uygulama', t]);
  }
}
for (const [k, t] of items) {
  const o = okunus(t);
  if (o) console.log(JSON.stringify({ kaynak: k, metin: t, okunus: o, fonem: cumleFonem(o).join('') }));
}
