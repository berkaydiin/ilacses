// Uygulamanın kendi sesi (ana iş parçacığı tarafı): iş parçacığını yönetir, üretilen sesi sırayla çalar.
// Hazır olana kadar ve bir sorun çıkarsa Speaker telefonun sesine döner; bu sınıf yalnızca kendi sesini bilir.

import { DURAK, durak } from './parcala.js';
export { DURAK };

export class KendiSes {
  constructor({ isciUrl = new URL('./isci.js', import.meta.url) } = {}) {
    this.isciUrl = isciUrl;
    this.durum = 'yok';          // yok | iniyor | hazir | hata
    this.oran = 0;               // indirme ilerlemesi 0..1
    this.olcum = { parcalar: [] };   // geliştirici kipi için: her parçanın üretim süresi ve ses süresi
    this.ondurum = null;
    this._id = 0;
    this._aktif = null;          // { id, kaynaklar, bitis, cb }
  }

  get destekli() {
    return typeof Worker !== 'undefined' && typeof DecompressionStream !== 'undefined' && 'caches' in globalThis
      && !!(globalThis.AudioContext || globalThis.webkitAudioContext) && typeof WebAssembly === 'object';
  }

  get hazir() { return this.durum === 'hazir'; }
  get calisiyor() { return !!this._aktif; }

  #durum(d, ek = {}) { this.durum = d; Object.assign(this, ek); this.ondurum?.(d, this); }

  /** İndirmeyi ve modeli açmayı başlatır (bir kez). Söz döner: hazır ya da hata. */
  yukle() {
    if (this._yukleme) return this._yukleme;
    if (!this.destekli) { this.#durum('hata', { hataMesaji: 'tarayıcı desteklemiyor' }); return Promise.resolve(false); }
    this.#durum('iniyor', { oran: 0 });
    this._yukleme = new Promise((resolve) => {
      try { this.isci = new Worker(this.isciUrl, { type: 'module' }); } catch (e) {
        this.#durum('hata', { hataMesaji: String(e) }); resolve(false); return;
      }
      this.isci.onerror = (e) => { if (this.durum === 'iniyor') { this.#durum('hata', { hataMesaji: e.message || 'iş parçacığı' }); resolve(false); } };
      this.isci.onmessage = (e) => {
        const m = e.data;
        if (m.tip === 'ilerleme') { this.oran = m.oran; this.ondurum?.('iniyor', this); }
        else if (m.tip === 'hazir') { this.olcum.yukleme = m.sure; this.#durum('hazir', { oran: 1, oncekiModel: !!m.onceki }); resolve(true); }
        else if (m.tip === 'hata' && m.asama === 'yukle') { this.#durum('hata', { hataMesaji: m.mesaj }); resolve(false); }
        else this.#mesaj(m);
      };
      this.isci.postMessage({ tip: 'yukle' });
    });
    return this._yukleme;
  }

  /** Ses çıkışını ilk dokunuşta açar (telefonlar dokunuşsuz sese izin vermez) */
  ac() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) { try { this.ctx = new AC(); } catch { return; } }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /**
   * Metni söyler. cb: { basla(), bitti(), hata(mesaj) }. Önceki konuşmayı keser.
   * Dönüş: konuşma kimliği.
   */
  konus(metin, { hiz = 1 } = {}, cb = {}) {
    this.sus();
    this.ac();
    const id = ++this._id;
    this._aktif = { id, cb, kaynaklar: [], zaman: 0, basladi: false, bitti: false, gelen: 0, n: null, t0: performance.now(), hiz };
    this.isci.postMessage({ tip: 'konus', id, metin, hiz });
    return id;
  }

  #mesaj(m) {
    const a = this._aktif;
    if (!a || m.id !== a.id) return;                       // kesilmiş eski konuşmanın parçası
    if (m.tip === 'basla') { a.n = m.n; return; }
    if (m.tip === 'hata') { this._aktif = null; a.cb.hata?.(m.mesaj); return; }
    if (m.tip === 'son') { a.uretimBitti = true; this.#bitirDene(a); return; }
    if (m.tip !== 'parca' || !this.ctx) return;
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, m.pcm.length, m.sr);
    buf.copyToChannel(m.pcm, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
    // Duraklama: cümle sonundan sonra 0,5 sn, virgül/iki noktadan sonra 0,25 sn
    const bosluk = m.k === 0 ? 0 : durak(a.sonMetin, a.hiz);
    const bas = Math.max(ctx.currentTime + 0.02, a.zaman + bosluk);
    src.start(bas);
    a.zaman = bas + buf.duration; a.sonMetin = m.metin; a.kaynaklar.push(src); a.gelen++;
    this.olcum.parcalar.push({ uretim_ms: m.sure, ses_ms: Math.round(buf.duration * 1000), harf: m.metin.length });
    if (this.olcum.parcalar.length > 200) this.olcum.parcalar.shift();
    if (!a.basladi) {
      a.basladi = true;
      this.olcum.ilkSesMs = Math.round(performance.now() - a.t0 + (bas - ctx.currentTime) * 1000);
      a.cb.basla?.();
    }
    src.onended = () => { if (this._aktif === a) this.#bitirDene(a); };
  }

  #bitirDene(a) {
    if (a.bitti || !a.uretimBitti || !this.ctx) return;
    if (a.zaman > this.ctx.currentTime + 0.01) {           // son parça henüz çalıyor
      clearTimeout(a._t); a._t = setTimeout(() => this.#bitirDene(a), (a.zaman - this.ctx.currentTime) * 1000 + 20);
      return;
    }
    a.bitti = true;
    if (this._aktif === a) this._aktif = null;
    a.cb.bitti?.();
  }

  /** Konuşmayı keser; kesilen konuşma "bitti" çağırmaz */
  sus() {
    const a = this._aktif; if (!a) return;
    this._aktif = null; clearTimeout(a._t);
    for (const s of a.kaynaklar) { try { s.onended = null; s.stop(); } catch { /* başlamamış */ } }
    this.isci?.postMessage({ tip: 'iptal', id: a.id });
  }

  /** Geliştirici kipi için özet: gerçek zaman çarpanı (üretim süresi / ses süresi) */
  ozet() {
    const p = this.olcum.parcalar; if (!p.length) return null;
    const u = p.reduce((s, x) => s + x.uretim_ms, 0), d = p.reduce((s, x) => s + x.ses_ms, 0);
    return { parca: p.length, rtf: +(u / d).toFixed(3), ilkSesMs: this.olcum.ilkSesMs, yukleme: this.olcum.yukleme };
  }
}
