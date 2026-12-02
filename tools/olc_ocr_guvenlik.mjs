// OCR yedeği ve parolalı yedek için ölçümler (bu bilgisayarda, Node). Sonuç: docs/olcumler/ocr-guvenlik.json
// OCR: test/fixtures/ocr görüntüleri, uygulamadaki gibi kodlar örtülerek; her görüntü 3 kez, ilk yükleme ayrı.
// PBKDF2: 600.000 tekrarla anahtar türetme süresi, 5 deneme.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createWorker } from 'tesseract.js';
import { parseExpiryText, decideOcr } from '../js/skt.js';
import { parseGs1Date } from '../js/gs1.js';
import { encryptBackup, PBKDF2_ITERATIONS } from '../js/yedek.js';
const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
const wasm = fs.readFileSync('vendor/zxing_reader.wasm');
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) }, fireImmediately: true });

const out = { tarih: new Date().toISOString().slice(0, 10), makine: `${os.cpus()[0].model}, Node ${process.version}`, ocr: {}, pbkdf2: {} };
const t0 = performance.now();
const w = await createWorker('eng', 1, { langPath: path.resolve('vendor/tesseract/lang'), cachePath: path.join(os.tmpdir(), 'ilacses-tess-olc'), gzip: true, logger: () => {} });
await w.setParameters({ tessedit_pageseg_mode: '11' });
out.ocr.yukleme_ms = Math.round(performance.now() - t0);
const ai = parseGs1Date('280430');
for (const f of ['barkod-skt', 'karekod-uyusmaz', 'karekod-bulanik-yazi']) {
  const src = `test/fixtures/ocr/${f}.png`;
  const codes = (await readBarcodes(new Uint8Array(fs.readFileSync(src)), { formats: ['DataMatrix', 'EAN13'], tryHarder: true, textMode: 'HRI' })).map((r) => r.position);
  const masked = path.join(os.tmpdir(), `olc-${f}.png`);
  execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw
im = Image.open(sys.argv[1]).convert('RGB'); d = ImageDraw.Draw(im)
for q in json.loads(sys.argv[3]):
    xs = [p['x'] for p in q.values()]; ys = [p['y'] for p in q.values()]
    w, h = max(xs) - min(xs), max(ys) - min(ys); m = 0.12; e = 0.1 * w
    d.rectangle([min(xs) - w * m, min(ys) - h * m - e, max(xs) + w * m, max(ys) + h * m + e], fill=(255, 255, 255))
im.save(sys.argv[2])`, src, masked, JSON.stringify(codes)]);
  const times = []; let res;
  for (let i = 0; i < 3; i++) {
    const a = performance.now(); const { data } = await w.recognize(masked); times.push(Math.round(performance.now() - a));
    res = parseExpiryText(data.text, (data.words || []).map((x) => ({ text: x.text, confidence: x.confidence })));
  }
  out.ocr[f] = { sureler_ms: times, tarih: res?.date.iso || null, guven: res?.confidence || null, karar: decideOcr(f === 'barkod-skt' ? null : ai, res, new Date(2026, 11, 2)).action };
}
await w.terminate();
const pw = [];
for (let i = 0; i < 5; i++) { const a = performance.now(); await encryptBackup('{"meds":{}}', 'olcum-parolasi'); pw.push(Math.round(performance.now() - a)); }
out.pbkdf2 = { tekrar: PBKDF2_ITERATIONS, sureler_ms: pw };
fs.mkdirSync('docs/olcumler', { recursive: true });
fs.writeFileSync('docs/olcumler/ocr-guvenlik.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
