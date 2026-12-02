// Sentetik sahnelerde: (1) bulucu karekodu doğru yerde buluyor mu, (2) zxing tam çözünürlükte okuyor mu
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { analyzeFrame, guidanceFor } from '../js/guidance.js';
import { parseGs1 } from '../js/gs1.js';
const { readBarcodes, prepareZXingModule } = await import(process.env.ZXING || 'zxing-wasm/reader');
const wasm = fs.readFileSync('vendor/zxing_reader.wasm');
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) }, fireImmediately: true });

const dir = 'test/fixtures/scenes';
const truth = JSON.parse(fs.readFileSync(`${dir}/truth.json`));
let okFind = 0, okRead = 0, n = 0, falseAlarm = 0;
const rows = [];
for (const t of truth) {
  const grab = (W) => execFileSync('python3', ['-c', `
from PIL import Image; import sys
im=Image.open(sys.argv[1]).convert('L'); W=${W}; H=round(im.height*W/im.width)
sys.stdout.buffer.write(im.resize((W,H), Image.BILINEAR).tobytes())`, `${dir}/${t.file}`]);
  const out = grab(320), half = grab(160);
  const w = 320, h = out.length / 320;
  const t0 = performance.now();
  const a = analyzeFrame(new Uint8Array(out), w, h, { gray: new Uint8Array(half), w: 160, h: half.length / 160 });
  const ms = (performance.now() - t0).toFixed(1);
  const g = guidanceFor(a.candidate, a);
  const res = await readBarcodes(new Uint8Array(fs.readFileSync(`${dir}/${t.file}`)), { formats: ['DataMatrix'], tryHarder: true, textMode: 'HRI' });
  const txt = res[0]?.text || '';
  const p = txt ? parseGs1(txt) : null;
  let findOk;
  if (t.code) {
    n++;
    const c = a.candidate;
    findOk = !!c && Math.abs(c.cx - t.cx) < 0.08 && Math.abs(c.cy - t.cy) < 0.1;
    if (findOk) okFind++;
    if (p?.ok) okRead++;
  } else { findOk = !a.candidate; if (!findOk) falseAlarm++; }
  rows.push({ file: t.file, kod: !!t.code, bulucu: findOk, okundu: !!p?.ok, ms: +ms });
  const c = a.candidate;
  console.log(`${t.file.padEnd(17)} bulucu:${findOk ? 'DOĞRU' : 'YANLIŞ'} ${c ? `(${c.cx.toFixed(2)},${c.cy.toFixed(2)}) boy ${c.size.toFixed(2)} L ${c.finder.toFixed(2)} koyu ${c.dark.toFixed(2)} güven ${c.confidence.toFixed(2)} keskin ${c.sharpness.toFixed(3)}` : '(yok)'.padEnd(40)} gerçek ${t.code ? `(${t.cx.toFixed(2)},${t.cy.toFixed(2)}) boy ${t.size.toFixed(2)}` : '-'} | yön:${g.key.padEnd(7)} | zxing:${p?.ok ? 'OKUDU' : txt ? 'HATALI' : 'yok'} | ${ms}ms`);
}
console.log(`\nBulucu: ${okFind}/${n}  Çözücü: ${okRead}/${n}`);
fs.writeFileSync('test/sahne-sonuc.json', JSON.stringify({ tarih: new Date().toISOString().slice(0, 10), bulucu: okFind, cozucu: okRead, kodlu: n, kodsuz: truth.length - n, yanlis_alarm: falseAlarm, sahneler: rows }, null, 1));
