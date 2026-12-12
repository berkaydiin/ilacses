// Uygulamanın kendi sesi: metinden konuşma üreten iş parçacığı (Web Worker).
// Model ve çalışma zamanı bir kez indirilir, telefonda ayrı bir önbellekte kalır; metin hiçbir yere gönderilmez.
import { sozlukYukle } from './okunus.js';
import { cumleFonem, kimlikler, ayarla, ESKI_SES } from './fonem.js';
import { parcala, uzatma } from './parcala.js';

export const SES_ONBELLEK = 'ilacses-ses-1';
const KOK = new URL('../../', import.meta.url);
const DOSYALAR = {
  ort: 'vendor/ort/ort.wasm.bundle.min.mjs',
  wasm: 'vendor/ort/ort-wasm-simd-threaded.wasm.gz',
  model: 'vendor/ses/tr-dfki2-int8.onnx.gz',
  ayar: 'vendor/ses/tr-dfki2.json',
};

// 1.10.x'teki ilk ses modeli. Telefonda duruyorsa ve yenisi henüz inmediyse o kullanılır: uygulama güncellendi
// diye kendi sesi susmasın. Yenisi arkada iner, sonraki açılışta devreye girer ve bu dosyalar silinir.
const ONCEKI = { model: 'vendor/ses/tr-dfki-int8.onnx.gz', ayar: 'vendor/ses/tr-dfki.json', yavas: 1.1 };

let ort = null, oturum = null, ayar = null;
// Konuşma hızı çarpanı. Bu ses aynı ayarda öncekinden daha yavaş konuşuyor; 0,9 ile önceki sesin hızına denk gelir
// (aynı 20 cümle: 259,6 sn ve 258,1 sn). Ölçümler bu hızda yapıldı (docs/kararlar.md 11. bölüm).
let YAVAS = 0.9;
const iptal = new Set();
let sira = Promise.resolve();

const yolla = (m, t) => postMessage(m, t || []);

// Önbellekte varsa oradan, yoksa ağdan alıp önbelleğe koyar; ilerlemeyi bildirir
async function al(ad, ilerleme) {
  const url = new URL(DOSYALAR[ad], KOK).href;
  const c = await caches.open(SES_ONBELLEK);
  let res = await c.match(url);
  if (!res) {
    const net = await fetch(url, { cache: 'no-cache' });
    if (!net.ok) throw new Error(`${ad}: ${net.status}`);
    const toplam = +net.headers.get('content-length') || 0;
    const parcalar = []; let alinan = 0;
    const r = net.body.getReader();
    for (;;) {
      const { done, value } = await r.read(); if (done) break;
      parcalar.push(value); alinan += value.length; ilerleme?.(alinan, toplam);
    }
    const blob = new Blob(parcalar);
    await c.put(url, new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }));
    res = new Response(blob);
  } else ilerleme?.(1, 1);
  return res;
}

async function ac(res) {
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function yukle() {
  const t0 = performance.now();
  const boy = { wasm: 3.8e6, model: 14.4e6 };       // ilerleme yüzdesi için yaklaşık (gzip'li) boyutlar
  const durum = { wasm: 0, model: 0 };
  const bildir = (ad) => (a, t) => {
    durum[ad] = t ? a / t : Math.min(1, a / boy[ad]);
    yolla({ tip: 'ilerleme', oran: (durum.wasm * boy.wasm + durum.model * boy.model) / (boy.wasm + boy.model) });
  };
  const wasmSoz = al('wasm', bildir('wasm')); wasmSoz.catch(() => {});      // hata aşağıda, beklenince ele alınır
  const c = await caches.open(SES_ONBELLEK), adres = (d) => new URL(d, KOK).href;
  const yeniVar = (await c.match(adres(DOSYALAR.model))) && (await c.match(adres(DOSYALAR.ayar)));
  let ayarRes = !yeniVar && await c.match(adres(ONCEKI.ayar)), modelRes = !yeniVar && await c.match(adres(ONCEKI.model));
  const onceki = !!(ayarRes && modelRes);
  if (onceki) {
    // Telefonda önceki model var, yenisi yok: bu açılışta önceki konuşur (o modelin kendi kuralları ve hızıyla),
    // yenisi arkada iner ve bir sonraki açılışta devreye girer. Bağlantı yoksa indirme sessizce bırakılır.
    ayarla(ESKI_SES); YAVAS = ONCEKI.yavas; bildir('model')(1, 1);
    Promise.all([al('ayar'), al('model')]).catch(() => {});
  } else {
    [ayarRes, modelRes] = await Promise.all([al('ayar'), al('model', bildir('model'))]);
    // Önceki ses modelinin dosyaları (14 MB) telefonda yer tutmasın: bu sürümün kullanmadıkları silinir
    try {
      const guncel = new Set(Object.values(DOSYALAR).map(adres));
      for (const istek of await c.keys()) if (!guncel.has(istek.url)) await c.delete(istek);
    } catch { /* temizlik başarısız olursa ses yine çalışır */ }
  }
  const wasmRes = await wasmSoz;
  ayar = await ayarRes.json();
  // İlaç adlarının okunuş sözlüğü (küçük, uygulama dosyalarıyla güncellenir); yoksa kurallar yeter
  try { sozlukYukle(await (await fetch(new URL('data/ses-sozluk.json', KOK))).json()); } catch { /* kurallarla devam */ }
  ort = await import(new URL(DOSYALAR.ort, KOK).href);
  ort.env.wasm.numThreads = 1;              // GitHub Pages çapraz köken yalıtımı vermiyor: tek iş parçacığı
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await ac(wasmRes);
  const model = await ac(modelRes);
  const t1 = performance.now();
  oturum = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const t2 = performance.now();
  await uret(oturum, ayar, cumleFonem('tamam.'), 1);       // ısınma: ilk gerçek cümle daha çabuk başlasın
  yolla({ tip: 'hazir', onceki, sure: { indirme_ve_acma: Math.round(t1 - t0), oturum: Math.round(t2 - t1), isinma: Math.round(performance.now() - t2) } });
}

// Tek parça üretir; ses Float32Array
async function uret(oturum, ayar, fonemler, hiz) {
  const ids = kimlikler(fonemler, ayar.phoneme_id_map);
  const inf = ayar.inference;
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale * YAVAS * uzatma(hiz), inf.noise_w]), [3]),
  };
  const out = await oturum.run(feeds);
  const ses = out[oturum.outputNames[0]].data;
  // Piper gibi: en yüksek değere göre ölçekle
  let m = 0; for (let i = 0; i < ses.length; i++) { const a = Math.abs(ses[i]); if (a > m) m = a; }
  const k = m > 1e-6 ? 0.9 / m : 0;
  const pcm = new Float32Array(ses.length); for (let i = 0; i < ses.length; i++) pcm[i] = ses[i] * k;
  return pcm;
}

async function konus({ id, metin, hiz }) {
  const parcalar = parcala(metin);
  yolla({ tip: 'basla', id, n: parcalar.length });
  for (let k = 0; k < parcalar.length; k++) {
    if (iptal.has(id)) { iptal.delete(id); return; }
    const t0 = performance.now();
    const pcm = await uret(oturum, ayar, cumleFonem(parcalar[k]), hiz);
    yolla({ tip: 'parca', id, k, n: parcalar.length, metin: parcalar[k], pcm, sr: ayar.audio.sample_rate,
      sure: Math.round(performance.now() - t0) }, [pcm.buffer]);
  }
  yolla({ tip: 'son', id });
}

onmessage = (e) => {
  const m = e.data;
  if (m.tip === 'yukle') yukle().catch((err) => yolla({ tip: 'hata', asama: 'yukle', mesaj: String(err?.message || err) }));
  else if (m.tip === 'konus') {
    sira = sira.then(() => (oturum ? konus(m) : Promise.reject(new Error('hazır değil'))))
      .catch((err) => yolla({ tip: 'hata', asama: 'konus', id: m.id, mesaj: String(err?.message || err) }));
  } else if (m.tip === 'iptal') iptal.add(m.id);
};
