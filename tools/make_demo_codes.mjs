// Demo ve test için GS1 DataMatrix karekodları üretir.
// Kullanım (proje klasöründen):  npm install && node tools/make_demo_codes.mjs
// Not: uygulamadaki demo.html kodları tarayıcıda, bugünün tarihine göre üretir. Bu betik test görselleri içindir.
// GTIN'ler 02 önekli: GS1'de bu önek dahili kullanım içindir, gerçek bir ürünle çakışmaz.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gtinCheckDigit } from '../js/gs1.js';

const require = createRequire(import.meta.url);
const bwipjs = require(process.env.BWIP_PATH || 'bwip-js');

const gt = (n) => { const body = '02000000' + String(n).padStart(5, '0'); return body + gtinCheckDigit(body); };

// Tarihler bugünden göreli: biri geçmiş, biri yaklaşan, ikisi uzak
const now = new Date();
const ymd = (d) => String(d.getFullYear() % 100).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const plusDays = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };

export const DEMO = [
  { gtin: gt(1), name: 'PARASETAMOL 500 MG 20 TB', serial: 'DEMO1A7K2Q', expiry: ymd(plusDays(420)), batch: 'D2401', note: 'Ağrı kesici' },
  { gtin: gt(2), name: 'AMLODIPIN 5 MG 30 TB', serial: 'DEMO2B9M4X', expiry: ymd(plusDays(16)), batch: 'D2402', note: 'Tansiyon' },
  { gtin: gt(3), name: 'METFORMIN 1000 MG 60 FTB', serial: 'DEMO3C3P8Z', expiry: ymd(plusDays(-40)), batch: 'D2403', note: 'Şeker' },
  { gtin: gt(4), name: 'IBUPROFEN 100 MG/5 ML 150 ML SURUP', serial: 'DEMO4D5R1W', expiry: ymd(plusDays(700)), batch: 'D2404', note: 'Ateş düşürücü' },
];

const outDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../test/fixtures');
fs.mkdirSync(outDir, { recursive: true });

for (const d of DEMO) {
  // Türkiye'deki ilaç kutularındaki sıra: 01 GTIN, 21 seri, 17 SKT, 10 parti
  const text = `(01)${d.gtin}(21)${d.serial}(17)${d.expiry}(10)${d.batch}`;
  const png = await bwipjs.toBuffer({ bcid: 'gs1datamatrix', text, scale: 8, paddingwidth: 2, paddingheight: 2, backgroundcolor: 'FFFFFF' });
  fs.writeFileSync(path.join(outDir, `demo-${d.gtin}.png`), png);
  d.code = text;
}

fs.writeFileSync(path.resolve(outDir, '../../data/demo.json'), JSON.stringify({
  note: 'Demo verisi. Bu ürünler gerçek değildir, GTIN önekleri dahili kullanım içindir.',
  generatedAt: now.toISOString(),
  products: DEMO.map(({ gtin, name, note, code }) => ({ gtin, name, note, code })),
}, null, 2));
console.log('Üretildi:', DEMO.map((d) => d.code).join('\n'));
