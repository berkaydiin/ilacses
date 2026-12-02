// Kamera, kod çözme ve sesli yönlendirme döngüsü.
//
// Her ~100 ms'de kareyi küçültüp guidance.js ile "kod nerede?" diye bakarız ve yön söyleriz.
// Aynı anda tam çözünürlüklü kareyi (ya da kodun çevresinden kesilmiş bölgeyi) çözücüye yollarız.
// Android Chrome'da yerleşik BarcodeDetector varsa onu da kullanırız; daha hızlıdır.

import { analyzeFrame, guidanceFor, GUIDE_TEXT, toGray } from './guidance.js';
import { parseGs1 } from './gs1.js';
import { QualityMonitor, QUALITY_TEXT, measureQuality, qualityRoi, glareRoi } from './quality.js';

const ANALYZE_MS = 100;
const GUIDE_MIN_GAP = 2200;      // iki yönlendirme cümlesi arası en az süre
const SAME_GUIDE_GAP = 4500;     // aynı cümle tekrarlanmadan önce
const NO_CODE_FIRST = 3000;      // kod hiç görünmezse ilk uyarı
const NO_CODE_REPEAT = 7000;
const SAME_BOX_COOLDOWN = 8000;  // sürekli taramada aynı kutuyu tekrar okumama süresi
const BARCODE_WAIT = 1500;       // çizgili barkod bulununca karekodu bekleme süresi
const IDLE_STOP = 120000;        // iki dakika hiç kod görünmezse kamera kapanır (pil)
// Çözücüye giden kare ayarları. Ölçülen seçenekler ve sonuçları docs/performans.md'de; denenen değişikliklerin hiçbiri
// okuma süresini güvenilir biçimde kısaltmadığı için varsayılanlar önceki davranışla aynı. Geliştirici kipinde
// (adres sonunda ?gelistirici=1) localStorage 'ilacses.perf' ile değiştirilebilir; telefonda ölçmek için.
export const PERF_DEFAULTS = {
  fullMaxW: 1600,      // tam kare çözülürken en fazla bu genişliğe küçültülür
  fullEvery: 2,        // kod görünüyorsa her N çözmeden biri tam kare, diğerleri kodun çevresi (2 = sırayla)
};
const DEV_KEEP = 400;  // geliştirici ölçümleri için saklanan son örnek sayısı

// Kalite uyarısı yalnızca kullanıcıya yön tarif etmediğimiz durumlarda söylenir (yön daha işe yarar)
const QUALITY_KEYS = new Set(['yok', 'karanlik', 'iyi', 'sabit']);
const SIDE_HINT = 'Karekod genellikle kutunun dar yan yüzünde, küçük bir kare olarak durur. Kutuyu yan çevir.';

export class Scanner {
  constructor({ video, overlay, speaker, sound, onResult, onState, onIdle, settings }) {
    Object.assign(this, { video, overlay, speaker, sound, onResult, onState, onIdle, settings });
    this.stream = null; this.track = null;
    this.running = false; this.paused = false;
    this.worker = null; this.workerBusy = false; this.workerReady = false; this.reqId = 0; this.pending = new Map();
    this.detector = null;
    this.smooth = null; this.lastSeen = 0; this.startedAt = 0;
    this.lastGuide = { key: null, at: 0, said: 0, streak: 0 };
    this.lastAccepted = { key: null, at: 0 };
    this.pendingBarcode = null;
    this.torchOn = false; this.torchAuto = false; this.caps = {};
    this.stats = { frames: 0, decodes: 0, decodeMs: 0 };
    this.cvs = document.createElement('canvas');
    this.ctx = this.cvs.getContext('2d', { willReadFrequently: true });
    this.cvsHalf = document.createElement('canvas');
    this.ctxHalf = this.cvsHalf.getContext('2d', { willReadFrequently: true });
    this.cvsFull = document.createElement('canvas');
    this.ctxFull = this.cvsFull.getContext('2d', { willReadFrequently: true });
    this.grayBuf = null; this.grayHalfBuf = null;
    this.decodeToggle = 0;
    this.idleStop = IDLE_STOP;
    this.quality = new QualityMonitor();
    this.lastQuality = null;
    this.perf = { ...PERF_DEFAULTS, ...(settings?.perf || {}) };
    this.dev = { steps: [], decodes: [], startAt: 0, firstReadMs: null };
    this.lastStepMs = 0;
    this.seenCodes = new Map();      // bu taramada okunan kodların yeri (OCR'den önce örtmek için)
    this.lastCodes = [];
  }

  /** Son windowMs içindeki ölçümler (geliştirici kipi ve ölçüm aracı için) */
  perfReport(windowMs = 10000) {
    const now = performance.now();
    const pick = (arr) => arr.filter((x) => now - x.t <= windowMs);
    const pct = (vals, p) => { if (!vals.length) return null; const v = [...vals].sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * v.length))]; };
    const rate = (arr) => (arr.length > 1 ? (arr.length - 1) / ((arr.at(-1).t - arr[0].t) / 1000) : 0);
    const st = pick(this.dev.steps), de = pick(this.dev.decodes);
    const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
    return {
      analysisFps: r1(rate(st)), stepP50: r1(pct(st.map((x) => x.ms), 0.5)), stepP95: r1(pct(st.map((x) => x.ms), 0.95)),
      decodeFps: r1(rate(de)), decodeP50: r1(pct(de.map((x) => x.ms), 0.5)), decodeP95: r1(pct(de.map((x) => x.ms), 0.95)),
      roundP50: r1(pct(de.map((x) => x.round), 0.5)), firstReadMs: this.dev.firstReadMs, perf: { ...this.perf },
    };
  }

  #devPush(list, item) { list.push(item); if (list.length > DEV_KEEP) list.shift(); }

  // ---------- çözücü ----------
  #ensureWorker() {
    if (this.worker) return;
    try {
      this.worker = new Worker(new URL('./decoder-worker.js', import.meta.url));
      this.worker.onmessage = (e) => {
        if (e.data.ready) { this.workerReady = true; return; }
        const cb = this.pending.get(e.data.id);
        if (cb) { this.pending.delete(e.data.id); cb(e.data); }
      };
      this.worker.onerror = () => { this.workerBusy = false; };
    } catch (err) {
      console.warn('Worker başlatılamadı', err);
    }
  }

  decode(payload, transfer = []) {
    this.#ensureWorker();
    return new Promise((resolve) => {
      if (!this.worker) return resolve({ results: [] });
      const id = ++this.reqId;
      const timer = setTimeout(() => { this.pending.delete(id); resolve({ results: [], error: 'zaman aşımı' }); }, 6000);
      this.pending.set(id, (d) => { clearTimeout(timer); resolve(d); });
      this.worker.postMessage({ id, ...payload }, transfer);
    });
  }

  /** Bir fotoğraf dosyasından kod okur (kamera yoksa ya da test için) */
  async decodeFile(file) {
    const buf = await file.arrayBuffer();
    const d = await this.decode({ bytes: buf }, [buf]);
    return d.results || [];
  }

  // ---------- kamera ----------
  /** Aynı anda iki kez çağrılırsa ikincisi birincisini bekler */
  start() {
    if (this.running) return Promise.resolve();
    if (!this._starting) this._starting = this.#start().finally(() => { this._starting = null; });
    return this._starting;
  }

  async #start() {
    this._abort = false;
    if (!window.isSecureContext) throw Object.assign(new Error('insecure'), { name: 'InsecureContext' });
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NotSupportedError' });
    this.#ensureWorker();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    // Kamera açılırken durdurulduysa (ekran kapandı, kullanıcı geri döndü) akışı hemen bırak
    if (this._abort) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; return; }
    this.track = this.stream.getVideoTracks()[0];
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    await this.video.play();
    await this.#tuneCamera();

    if ('BarcodeDetector' in window && !this.detector) {
      try {
        const fmts = await BarcodeDetector.getSupportedFormats();
        if (fmts.includes('data_matrix')) this.detector = new BarcodeDetector({ formats: ['data_matrix', 'ean_13'].filter((f) => fmts.includes(f)) });
      } catch { this.detector = null; }
    }
    try { this.wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* desteklenmiyor */ }

    this.running = true; this.paused = false;
    this.smooth = null; this.lastSeen = 0; this.startedAt = performance.now();
    this.dev.steps.length = 0; this.dev.decodes.length = 0; this.dev.firstReadMs = null;
    this.seenCodes.clear();
    this.lastGuide = { key: null, at: 0, said: performance.now(), streak: 0 };
    this.quality.reset();
    this.onState?.('scanning');
    this.#loop();
  }

  async #tuneCamera() {
    const t = this.track;
    this.caps = t?.getCapabilities?.() || {};
    const adv = [];
    if (this.caps.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' });
    // Çoğu telefon kutuya çok yaklaşınca odaklanamaz. Hafif yakınlaştırma kullanıcıyı
    // 15-20 cm mesafede tutar; kod yine büyük görünür ve odak düzgün olur.
    if (this.settings.zoom && this.caps.zoom && this.caps.zoom.max >= 1.5) {
      adv.push({ zoom: Math.min(2, this.caps.zoom.max) });
    }
    for (const c of adv) { try { await t.applyConstraints({ advanced: [c] }); } catch { /* yok say */ } }
  }

  get hasTorch() { return !!this.caps.torch; }

  async setTorch(on) {
    if (!this.track || !this.caps.torch) return false;
    try { await this.track.applyConstraints({ advanced: [{ torch: !!on }] }); this.torchOn = !!on; return true; } catch { return false; }
  }

  stop() {
    this._abort = true;
    this.running = false;
    this.sound.stopProximity();
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null; this.track = null; this.torchOn = false; this.torchAuto = false;
    this.video.srcObject = null;
    try { this.wakeLock?.release(); } catch { /* yok */ }
    this.wakeLock = null;
    this.#drawOverlay(null);
    this.onState?.('idle');
  }

  pause() { this.paused = true; this.sound.stopProximity(); this.#drawOverlay(null); }

  /** Kullanıcı taramayı kendisi başlattıysa aynı kutuyu hemen yeniden okuyabilmeli */
  resetCooldown() { this.lastAccepted = { key: null, at: 0, gtin: null }; this.pendingBarcode = null; }
  resume() {
    this.paused = false; this.smooth = null; this.lastSeen = 0; this.startedAt = performance.now();
    this.lastGuide = { key: null, at: 0, said: performance.now(), streak: 0 };
    this.quality.reset();
  }

  // ---------- döngü ----------
  #loop() {
    if (!this.running) return;
    const tick = async () => {
      if (!this.running) return;
      const t0 = performance.now();
      if (!this.paused && this.video.readyState >= 2) {
        try { await this.#step(); } catch (err) { console.warn(err); }
      }
      setTimeout(tick, Math.max(10, ANALYZE_MS - (performance.now() - t0)));
    };
    tick();
  }

  async #step() {
    const v = this.video;
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return;
    this.stats.frames++;
    const tStep = performance.now();

    // 1) Küçük kare: yönlendirme
    const w = 320, h = Math.round(vh * w / vw);
    if (this.cvs.width !== w) { this.cvs.width = w; this.cvs.height = h; this.cvsHalf.width = w >> 1; this.cvsHalf.height = h >> 1; }
    this.ctx.drawImage(v, 0, 0, w, h);
    this.ctxHalf.drawImage(v, 0, 0, w >> 1, h >> 1);
    const img = this.ctx.getImageData(0, 0, w, h);
    const imgH = this.ctxHalf.getImageData(0, 0, w >> 1, h >> 1);
    this.grayBuf = toGray(img.data, w, h, this.grayBuf);
    this.grayHalfBuf = toGray(imgH.data, w >> 1, h >> 1, this.grayHalfBuf);
    const a = analyzeFrame(this.grayBuf, w, h, { gray: this.grayHalfBuf, w: w >> 1, h: h >> 1 });
    this.lastQuality = measureQuality(this.grayBuf, w, h, qualityRoi(a.candidate, w, h), glareRoi(a.candidate, w, h));
    this.quality.update(this.lastQuality);
    this.#updateSmooth(a.candidate);
    this.#guide(a);

    // 2) Yerleşik çözücü (varsa)
    if (this.detector && !this.detecting) {
      this.detecting = true;
      this.detector.detect(v).then((codes) => {
        for (const c of codes) {
          const [tl, tr, br, bl] = c.cornerPoints || [];
          this.#handleText(c.rawValue, c.format === 'data_matrix' ? 'DataMatrix' : 'EAN13', 'native', tl && { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl });
        }
      }).catch(() => {}).finally(() => { this.detecting = false; });
    }

    // 3) zxing: sırayla tam kare ve kodun çevresi
    if (!this.workerBusy && this.worker) {
      const region = this.#decodeRegion(vw, vh);
      const t0 = performance.now();
      const done = (d) => {
        this.workerBusy = false;
        this.stats.decodes++; this.stats.decodeMs = performance.now() - t0;
        this.#devPush(this.dev.decodes, { t: performance.now(), ms: d.ms || 0, round: performance.now() - t0 });
        // Kodun yeri: çözülen kesitten video koordinatlarına (kutunun yazısı okunurken kod örtülsün)
        const k = region.sw / region.ow;
        const toVideo = (q) => q && Object.fromEntries(Object.entries(q).map(([n, pt]) => [n, { x: region.sx + pt.x * k, y: region.sy + pt.y * k }]));
        for (const r of d.results || []) this.#handleText(r.text, r.format, 'zxing', toVideo(r.position));
      };
      this.workerBusy = true;
      this.ctxFull.imageSmoothingEnabled = true;
      if (this.cvsFull.width !== region.ow || this.cvsFull.height !== region.oh) { this.cvsFull.width = region.ow; this.cvsFull.height = region.oh; }
      this.ctxFull.drawImage(v, region.sx, region.sy, region.sw, region.sh, 0, 0, region.ow, region.oh);
      const full = this.ctxFull.getImageData(0, 0, region.ow, region.oh);
      this.decode({ image: full }, [full.data.buffer]).then(done);
    }
    this.lastStepMs = performance.now() - tStep;
    this.#devPush(this.dev.steps, { t: performance.now(), ms: this.lastStepMs });
  }

  #decodeRegion(vw, vh) {
    const maxW = this.perf.fullMaxW;
    const s = this.smooth;
    this.decodeToggle = (this.decodeToggle + 1) % this.perf.fullEvery;
    if (this.decodeToggle !== 0 && s && performance.now() - this.lastSeen < 600) {
      // Kodun çevresinden geniş bir kesit, tam çözünürlükte (küçük kodlar için)
      const side = Math.max(s.size * Math.min(vw, vh) * 1.9, 200);
      const sx = Math.max(0, s.cx * vw - side / 2), sy = Math.max(0, s.cy * vh - side / 2);
      const sw = Math.min(vw - sx, side), sh = Math.min(vh - sy, side);
      const scale = Math.min(2, Math.max(1, 480 / Math.max(sw, sh)));
      return { sx, sy, sw, sh, ow: Math.round(sw * scale), oh: Math.round(sh * scale) };
    }
    const scale = Math.min(1, maxW / vw);
    return { sx: 0, sy: 0, sw: vw, sh: vh, ow: Math.round(vw * scale), oh: Math.round(vh * scale) };
  }

  #updateSmooth(c) {
    const now = performance.now();
    if (!c) { this.#drawOverlay(now - this.lastSeen < 400 ? this.smooth : null); return; }
    this.lastSeen = now;
    if (!this.smooth) this.smooth = { ...c };
    else {
      const k = 0.5;
      for (const key of ['cx', 'cy', 'size', 'sharpness', 'confidence']) this.smooth[key] += k * (c[key] - this.smooth[key]);
      this.smooth.box = c.box;
    }
    this.#drawOverlay(this.smooth);
  }

  #guide(a) {
    const now = performance.now();
    const c = now - this.lastSeen < 400 ? this.smooth : null;
    const g = guidanceFor(c, { brightness: a.brightness });
    this.sound.beepGuide = !!this.settings.beeps;
    this.sound.hapticGuide = !!this.settings.hapticGuide;
    if (this.settings.beeps || this.settings.hapticGuide) this.sound.setProximity(c ? g.level : 0);
    else this.sound.stopProximity();

    // Karanlıkta feneri bir kez kendiliğinden aç
    if (g.key === 'karanlik' && this.hasTorch && !this.torchOn && !this.torchAuto && this.settings.autoTorch) {
      this.torchAuto = true;
      this.setTorch(true).then((ok) => ok && this.speaker.say('Ortam karanlık, feneri açtım.', 'low'));
      return;
    }

    const L = this.lastGuide;
    L.streak = g.key === L.key ? L.streak + 1 : 1;
    L.key = g.key;
    if (L.streak < 2) return;                                    // titremeyi önle: iki kez üst üste aynı sonuç
    if (this.speaker.busy) return;

    let text = null;
    if (g.key === 'yok' || g.key === 'karanlik') {
      const since = now - Math.max(this.lastSeen, this.startedAt);
      if (since > this.idleStop && this.onIdle) { this.onIdle(); return; }
      const gap = L.lastNoCode ? NO_CODE_REPEAT : NO_CODE_FIRST;
      if (since > NO_CODE_FIRST && now - L.said > gap) {
        // Üçüncü uyarıdan sonra kodun yerini anlat; çoğu kişi ön yüzde arar
        L.noCodeCount = (L.noCodeCount || 0) + 1;
        text = g.key === 'yok' && L.noCodeCount % 3 === 0 ? SIDE_HINT : GUIDE_TEXT[g.key];
        // Karanlığı kalite izleyicisi zaten söylüyor (histerezisli); aynı cümle iki yoldan gelmesin
        if (text === GUIDE_TEXT.karanlik && this.quality.active.includes('karanlik')) text = null;
        L.lastNoCode = now;
      }
    } else {
      L.lastNoCode = 0;
      const sameAsLast = L.saidKey === g.key;
      if (now - L.said > (sameAsLast ? SAME_GUIDE_GAP : GUIDE_MIN_GAP)) text = GUIDE_TEXT[g.key];
      // Kod ortada ve net ama hâlâ çözülemiyorsa: odak sorunu
      if (g.key === 'iyi' && now - (L.goodSince || (L.goodSince = now)) > 4000 && now - L.said > 5000) {
        text = 'Kod ortada ama okunamıyor. Telefonu biraz uzaklaştır, kamera netlesin.';
        L.goodSince = now;
      }
    }
    if (g.key !== 'iyi') L.goodSince = 0;

    // Görüntü kalitesi: kod okunamıyorsa ve yön tarif etmiyorsak nedenini söyle (karanlık, parlama, bulanıklık)
    let qKey = null;
    if (QUALITY_KEYS.has(g.key) && now - this.startedAt > this.quality.cfg.startDelayMs) {
      qKey = this.quality.due(now);
      if (qKey) text = QUALITY_TEXT[qKey];
    }
    if (text && this.settings.guidance) {
      L.said = now; L.saidKey = g.key;
      if (qKey) { this.quality.said(qKey, now); L.lastNoCode = now; }
      this.speaker.say(text, 'low');
    }
  }

  #handleText(text, format, source, position = null) {
    if (!this.running || this.paused || !text) return;
    const parsed = parseGs1(text);
    if (!parsed.ok) return;                                       // kontrol hanesi tutmayan yanlış okuma
    parsed.format = format; parsed.source = source;
    if (position) this.seenCodes.set(text, position);
    const key = parsed.serial ? `${parsed.gtin}/${parsed.serial}` : `${parsed.gtin}/${parsed.batch || ''}/${parsed.ais['17'] || ''}`;
    const now = performance.now();
    if (this.lastAccepted.gtin === parsed.gtin && now - this.lastAccepted.at < SAME_BOX_COOLDOWN && (this.lastAccepted.key === key || parsed.kind === 'barcode')) return;

    if (parsed.kind === 'barcode') {
      // Çizgili barkodda tarih yok. Biraz bekleyip karekodu yakalamayı dene.
      if (!this.pendingBarcode) {
        this.pendingBarcode = { parsed, at: now };
        setTimeout(() => {
          const p = this.pendingBarcode;
          this.pendingBarcode = null;
          if (p && this.running && !this.paused) this.#accept(p.parsed, `${p.parsed.gtin}/barkod`);
        }, BARCODE_WAIT);
      }
      return;
    }
    this.pendingBarcode = null;
    this.#accept(parsed, key);
  }

  #accept(parsed, key) {
    if (this.dev.firstReadMs == null) this.dev.firstReadMs = Math.round(performance.now() - this.startedAt);
    this.lastFrame = this.#snapshot();
    this.lastCodes = [...this.seenCodes.values()];               // video koordinatlarında, okunan kodlar
    this.seenCodes.clear();
    this.lastAccepted = { key, at: performance.now(), gtin: parsed.gtin };
    this.sound.stopProximity();
    this.pause();
    this.onResult?.(parsed);
  }

  /** Kabul anındaki kare (kutunun yazısından tarih okumak için); video koordinatlarıyla aynı ölçek için en fazla 2000 piksel */
  #snapshot() {
    const v = this.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    const s = Math.min(1, 2000 / vw);
    const c = document.createElement('canvas');
    c.width = Math.round(vw * s); c.height = Math.round(vh * s);
    try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); } catch { return null; }
    return c;
  }

  #drawOverlay(c) {
    const o = this.overlay;
    if (!o) return;
    const r = o.getBoundingClientRect();
    if (o.width !== Math.round(r.width) || o.height !== Math.round(r.height)) { o.width = Math.round(r.width); o.height = Math.round(r.height); }
    const g = o.getContext('2d');
    g.clearRect(0, 0, o.width, o.height);
    if (!c || !c.box || !this.video.videoWidth) return;
    // video "object-fit: cover" ile gösteriliyor: koordinatları ekrana eşle
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    const s = Math.max(o.width / vw, o.height / vh);
    const ox = (o.width - vw * s) / 2, oy = (o.height - vh * s) / 2;
    const x = ox + c.box.x * vw * s, y = oy + c.box.y * vh * s, w = c.box.w * vw * s, h = c.box.h * vh * s;
    g.lineWidth = 6; g.strokeStyle = '#ffd400';
    g.strokeRect(x - 6, y - 6, w + 12, h + 12);
  }
}
