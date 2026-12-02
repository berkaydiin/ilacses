// Görüntü kalitesi eşiklerini sentetik görüntülerle kalibre eder.
//
// Her görüntü için: (1) uygulamanın gördüğü 320 piksellik gri karede kalite ölçüleri, (2) zxing'in tam çözünürlükte
// karekodu okuyup okuyamadığı. Her bozulma türü için "okunamıyor" durumunu en iyi ayıran eşik seçilir
// (dengeli doğruluk en yüksek). Sonuç js/quality-config.js ve docs/kalite-kalibrasyon.md dosyalarına yazılır.
//
// Kullanım: python3 tools/make_quality_set.py && node tools/kalibre_kalite.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { analyzeFrame } from '../js/guidance.js';
import { measureQuality, qualityRoi, glareRoi } from '../js/quality.js';
import { parseGs1 } from '../js/gs1.js';
const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
const wasm = fs.readFileSync('vendor/zxing_reader.wasm');
prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) }, fireImmediately: true });

const DIR = process.argv[2] || '/tmp/ilacses-kalite';
const labels = JSON.parse(fs.readFileSync(`${DIR}/etiketler.json`));
// Uygulamanın çözücüsüyle aynı ayarlar (js/decoder-worker.js)
const ZX = { formats: ['DataMatrix'], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, textMode: 'HRI' };

/** Görüntüleri tek Python çağrısıyla 320 ve 160 genişlikte griye çevirir */
function grays(files) {
  const out = execFileSync('python3', ['-c', `
import sys
from PIL import Image
for f in sys.argv[1:]:
    im = Image.open(f).convert('L')
    for W in (320, 160):
        H = round(im.height * W / im.width)
        b = im.resize((W, H), Image.BILINEAR).tobytes()
        sys.stdout.buffer.write(len(b).to_bytes(4, 'little') + W.to_bytes(4, 'little') + b)
`, ...files], { maxBuffer: 1 << 28 });
  const res = []; let o = 0;
  while (o < out.length) {
    const pair = [];
    for (let k = 0; k < 2; k++) {
      const n = out.readUInt32LE(o), w = out.readUInt32LE(o + 4);
      pair.push({ gray: new Uint8Array(out.subarray(o + 8, o + 8 + n)), w, h: n / w }); o += 8 + n;
    }
    res.push(pair);
  }
  return res;
}

export function metricsFor([full, half]) {
  const a = analyzeFrame(full.gray, full.w, full.h, half);
  return measureQuality(full.gray, full.w, full.h, qualityRoi(a.candidate, full.w, full.h), glareRoi(a.candidate, full.w, full.h));
}

/** "kötü" = okunamıyor. dir: 'lt' ise ölçü < t kötü, 'gt' ise ölçü > t kötü. Dengeli doğruluğu en yüksek eşik. */
function bestThreshold(rows, metric, dir) {
  const vals = [...new Set(rows.map((r) => r.m[metric]))].sort((a, b) => a - b);
  const cands = vals.map((v, i) => (i ? (v + vals[i - 1]) / 2 : v - 1e-6)).concat(vals.at(-1) + 1e-6);
  const bad = rows.filter((r) => !r.ok), good = rows.filter((r) => r.ok);
  let best = null;
  for (const t of cands) {
    const isBad = (r) => (dir === 'lt' ? r.m[metric] < t : r.m[metric] > t);
    const tpr = bad.length ? bad.filter(isBad).length / bad.length : 1;
    const tnr = good.length ? good.filter((r) => !isBad(r)).length / good.length : 1;
    const ba = (tpr + tnr) / 2;
    if (!best || ba > best.ba + 1e-9) best = { t, ba, tpr, tnr };
  }
  return best;
}

const g = grays(labels.map((l) => `${DIR}/${l.file}`));
const rows = [];
for (let i = 0; i < labels.length; i++) {
  const l = labels[i];
  const res = await readBarcodes(new Uint8Array(fs.readFileSync(`${DIR}/${l.file}`)), ZX);
  const ok = res.some((r) => r.isValid && parseGs1(r.text).ok);
  rows.push({ ...l, ok, m: metricsFor(g[i]) });
}

const of = (k) => rows.filter((r) => r.kind === k);
const blur = bestThreshold(of('bulanik'), 'lapNorm', 'lt');
const blurRaw = bestThreshold(of('bulanik'), 'lapVar', 'lt');   // karşılaştırma için: ham Laplasyen varyansı
const dark = bestThreshold(of('karanlik'), 'brightness', 'lt');
const glare = bestThreshold(of('parlama'), 'glare', 'gt');
const r3 = (x) => Math.round(x * 1000) / 1000;
const r1 = (x) => Math.round(x * 10) / 10;

// Ürün kararları (docs/kararlar.md): karanlık uyarısı okumanın bozulduğu noktadan önce gelsin, çünkü gerçek
// kamerada karanlık titreme ve gürültü de getirir ve fener açılabilir. Bu yüzden alt sınır 0.18 (önceki eşik).
const DARK_FLOOR = 0.18;
const cfg = {
  enterFrames: 5,          // ~0,5 sn (kare başına ~100 ms)
  exitFrames: 8,           // ~0,8 sn
  minGapMs: 4000,          // iki kalite uyarısı arasında en az
  repeatMs: 10000,         // aynı uyarı tekrarlanmadan önce
  startDelayMs: 1500,      // kamera açılınca ilk kalite uyarısından önce ("Kamera açık" duyulsun)
  blur: { enter: r3(blur.t), exit: r3(blur.t * 1.3), minStd: 12 },
  dark: { enter: r3(Math.max(DARK_FLOOR, dark.t)), exit: r3(Math.max(DARK_FLOOR, dark.t) + 0.05) },
  glare: { enter: r3(glare.t), exit: r3(glare.t * 0.6) },
};

// Yanlış alarm denetimi: bozulmasız görüntüler ve gerçekçi sahneler (test/fixtures/scenes) "kötü" sayılmamalı
const isBad = (m) => ({
  karanlik: m.brightness < cfg.dark.enter,
  parlama: m.glare > cfg.glare.enter,
  bulanik: m.std >= cfg.blur.minStd && m.brightness >= cfg.dark.enter && m.lapNorm < cfg.blur.enter,
});
const clean = rows.filter((r) => r.level === 0 || (r.kind === 'karanlik' && r.level === 1));
const sceneTruth = JSON.parse(fs.readFileSync('test/fixtures/scenes/truth.json'));
const sceneG = grays(sceneTruth.map((t) => `test/fixtures/scenes/${t.file}`));
const scenes = sceneTruth.map((t, i) => ({ file: t.file, blur: t.blur || 0, dark: t.dark ?? 1, m: metricsFor(sceneG[i]) }));

const header = `// tools/kalibre_kalite.mjs tarafından üretildi (${new Date().toISOString().slice(0, 10)}). Elle değiştirme; aracı yeniden çalıştır.
// Ayrıntı ve ölçümler: docs/kalite-kalibrasyon.md\n`;
fs.writeFileSync('js/quality-config.js', `${header}export const QUALITY = ${JSON.stringify(cfg, null, 2)};\n`);

const table = (k, metric, fmt) => {
  const lines = [`| Görüntü | Bozulma | ${metric} | zxing okudu mu |`, '|---|---|---|---|'];
  for (const r of of(k)) lines.push(`| ${r.file} | ${r.level} | ${fmt(r.m[metric])} | ${r.ok ? 'evet' : 'hayır'} |`);
  return lines.join('\n');
};
const pct = (x) => `%${Math.round(x * 100)}`;
const md = `# Görüntü kalitesi kalibrasyonu

Bu dosya \`node tools/kalibre_kalite.mjs\` ile üretildi. Sayıların hepsi sentetik görüntülerde ölçüldü; gerçek
telefon kamerasında doğrulanmadı.

Yöntem: \`tools/make_quality_set.py\` dört farklı kutu sahnesi üretir (kod ortada, kenar uzunluğu görüntü
yüksekliğinin %20-34'ü). Her sahneye üç bozulma kademeli uygulanır. Her görüntüde iki şey ölçülür:
uygulamanın yönlendirme için kullandığı 320 piksellik gri karede kalite ölçüleri ve zxing-wasm'ın
(uygulamadaki ayarlarla) 1280x720 görüntüde karekodu okuyup okuyamadığı. Her bozulma için "okunamıyor"
durumunu en iyi ayıran eşik, dengeli doğruluğa göre seçildi.

## Seçilen eşikler

| Ölçü | Ayırma eşiği (ölçülen) | Dengeli doğruluk | Okunamayanı yakalama | Okunanı geçirme | Uygulamadaki giriş / çıkış |
|---|---|---|---|---|---|
| Laplasyen varyansı / gri varyans (bulanıklık) | ${r3(blur.t)} | ${pct(blur.ba)} | ${pct(blur.tpr)} | ${pct(blur.tnr)} | ${cfg.blur.enter} / ${cfg.blur.exit} |
| Ortalama parlaklık (karanlık) | ${r3(dark.t)} | ${pct(dark.ba)} | ${pct(dark.tpr)} | ${pct(dark.tnr)} | ${cfg.dark.enter} / ${cfg.dark.exit} |
| Doymuş piksel oranı (parlama) | ${r3(glare.t)} | ${pct(glare.ba)} | ${pct(glare.tpr)} | ${pct(glare.tnr)} | ${cfg.glare.enter} / ${cfg.glare.exit} |

Karşılaştırma: ham Laplasyen varyansı tek başına kullanılsaydı en iyi eşik ${r1(blurRaw.t)}, dengeli doğruluk
${pct(blurRaw.ba)} olurdu; ama karekodsuz, keskin yazılı yüzeyi (scene-nocode) bulanık sayıyordu. Bu yüzden oran seçildi.

Karanlık için giriş eşiği ${cfg.dark.enter}: ölçülen ayırma eşiği ${r3(dark.t)}, alt sınır ${DARK_FLOOR}
(gerekçe docs/kararlar.md'de). Bulanıklık, bölgede yapı yoksa (gri değer standart sapması < ${cfg.blur.minStd})
ve karanlık uyarısı etkinken ölçülmez.

## Yanlış alarm denetimi

Bozulmasız ${clean.length} görüntüde kötü sayılan: ${clean.filter((r) => Object.values(isBad(r.m)).some(Boolean)).length}.

Gerçekçi sahneler (test/fixtures/scenes, JPEG, gürültülü):

| Sahne | Sahnedeki bulanıklık / ışık | Laplasyen oranı | Parlaklık | Doymuş oran | Kalite kararı |
|---|---|---|---|---|---|
${scenes.map((s) => { const b = isBad(s.m); const k = Object.keys(b).filter((x) => b[x]); return `| ${s.file} | ${s.blur} / ${s.dark} | ${r3(s.m.lapNorm)} | ${r3(s.m.brightness)} | ${r3(s.m.glare)} | ${k.length ? k.join(', ') : 'iyi'} |`; }).join('\n')}

## Ölçümler

### Bulanıklık (Gauss sigma, 1280x720 piksel)
${table('bulanik', 'lapNorm', r3)}

### Karanlık (parlaklık çarpanı)
${table('karanlik', 'brightness', r3)}

### Parlama (kodun kapanan alan oranı)
${table('parlama', 'glare', r3)}
`;
fs.mkdirSync('docs/olcumler', { recursive: true });
fs.writeFileSync('docs/kalite-kalibrasyon.md', md);
fs.writeFileSync('docs/olcumler/kalite.json', JSON.stringify({
  goruntu: rows.length, bulanik: { ...blur, olcu: 'lapNorm' }, bulanik_ham: { ...blurRaw, olcu: 'lapVar' }, karanlik: dark, parlama: glare,
  temiz_goruntu: clean.length, temiz_yanlis_alarm: clean.filter((r) => Object.values(isBad(r.m)).some(Boolean)).length,
  sahne: scenes.length, sahne_kotu: scenes.filter((x) => Object.values(isBad(x.m)).some(Boolean)).map((x) => x.file), esikler: cfg,
}, null, 1));
console.log(JSON.stringify(cfg, null, 1));
console.log('bulanık', blur, '\nkaranlık', dark, '\nparlama', glare);
for (const s of scenes) console.log(s.file, s.blur, s.dark, JSON.stringify(isBad(s.m)), r3(s.m.lapNorm), r3(s.m.brightness), r3(s.m.glare), r1(s.m.std));
