// Kutunun yazısını okuma (OCR) yedeği: Tesseract.js yalnızca ilk gerektiğinde yüklenir.
//
// Bütün dosyalar bu sitenin kendisinden gelir (vendor/tesseract/): kütüphane, işçi, wasm çekirdeği ve
// İngilizce karakter verisi. Görüntü telefondan çıkmaz, başka bir sunucuya istek gitmez. İlk kullanımda
// yaklaşık 6 MB indirilir; karakter verisi tarayıcının IndexedDB'sine, diğerleri service worker önbelleğine
// yazılır, sonra internetsiz de çalışır.

const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
let workerP = null;
let ready = false;

/** WebAssembly SIMD desteği (wasm-feature-detect ile aynı sınama) */
function hasSimd() {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch { return false; }
}

export const ocrSupported = () => typeof Worker === 'function' && typeof WebAssembly === 'object';
/** Dosyalar bu cihaza daha önce indirildi mi (tasarruf kipinde yeniden indirmemek için) */
export const ocrReady = () => ready || (() => { try { return localStorage.getItem('ilacses.ocr.hazir') === '1'; } catch { return false; } })();

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      const mod = await import(`${BASE}tesseract.esm.min.js`);
      const createWorker = mod.createWorker || mod.default?.createWorker;
      const w = await createWorker('eng', 1 /* yalnızca LSTM */, {
        workerPath: `${BASE}worker.min.js`,
        corePath: `${BASE}${hasSimd() ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js'}`,
        langPath: `${BASE}lang`,
        workerBlobURL: false,          // blob: işçi yok (sıkı CSP)
        gzip: true,
        logger: () => {},
      });
      // Seyrek metin: kutu yüzünde dağınık satırlar
      await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });
      ready = true;
      try { localStorage.setItem('ilacses.ocr.hazir', '1'); } catch { /* yok */ }
      return w;
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

/** Kod kutusu: zxing'in köşe noktalarından { x0, y0, x1, y1 } */
export function quadBox(q) {
  const pts = [q.topLeft, q.topRight, q.bottomRight, q.bottomLeft].filter(Boolean);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/**
 * Görüntüyü en fazla 2000 piksel genişlikte bir canvas'a çizer ve okunmuş kodların üstünü beyazla örter.
 * Barkod çubukları ve karekod desenleri Tesseract'ın sayfa çözümlemesini bozuyor: örtülmezse barkodun
 * yanındaki "SKT: 04/2028" satırı hiç okunamıyordu (test/fixtures/ocr/barkod-skt.png).
 */
async function prepare(image, codes) {
  const src = image instanceof Blob ? await createImageBitmap(image) : image;
  const iw = src.width, ih = src.height, s = Math.min(1, 2000 / iw);
  const c = document.createElement('canvas');
  c.width = Math.round(iw * s); c.height = Math.round(ih * s);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0, c.width, c.height);
  src.close?.();
  g.fillStyle = '#fff';
  for (const b of codes) {
    const w = (b.x1 - b.x0) * s, h = (b.y1 - b.y0) * s, m = 0.12, extra = 0.1 * w;   // altındaki rakamlar da örtülsün
    g.fillRect(b.x0 * s - w * m, b.y0 * s - h * m - extra, w * (1 + 2 * m), h * (1 + 2 * m) + 2 * extra);
  }
  return c;
}

/** Görüntüdeki yazı ve kelime güvenleri. image: canvas ya da Blob/File. codes: örtülecek kod kutuları */
export async function readText(image, codes = []) {
  const w = await getWorker();
  const { data } = await w.recognize(await prepare(image, codes));
  return { text: data.text || '', words: (data.words || []).map((x) => ({ text: x.text, confidence: x.confidence })) };
}
