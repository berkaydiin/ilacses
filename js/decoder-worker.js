// Kod çözme ayrı bir iş parçacığında (Web Worker) çalışır; arayüz ve sesli yönlendirme takılmaz.
// zxing-wasm kütüphanesi yerelden yüklenir, internet gerekmez.
importScripts('../vendor/zxing-reader.js');

const WASM_URL = new URL('../vendor/zxing_reader.wasm', self.location).href;
ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? WASM_URL : prefix + path) },
  fireImmediately: true,
});

const OPTIONS = {
  formats: ['DataMatrix', 'EAN13', 'Code128'],
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  maxNumberOfSymbols: 2,
  textMode: 'HRI', // GS1 verisi "(01)...(17)..." biçiminde gelir
};

self.onmessage = async (e) => {
  const { id, image, bytes } = e.data;
  const t0 = performance.now();
  try {
    const input = image || new Uint8Array(bytes);
    const res = await ZXingWASM.readBarcodes(input, OPTIONS);
    const results = res.filter((r) => r.isValid).map((r) => ({
      text: r.text, format: r.format, symbology: r.symbologyIdentifier,
      position: r.position, contentType: r.contentType,
    }));
    self.postMessage({ id, results, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, results: [], error: String(err && err.message || err), ms: performance.now() - t0 });
  }
};
self.postMessage({ ready: true });
