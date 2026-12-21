// Uygulamanın kendi sesi (ana iş parçacığı tarafı): iş parçacığını yönetir, üretilen sesi sırayla çalar.
// Hazır olana kadar ve bir sorun çıkarsa Speaker telefonun sesine döner; bu sınıf yalnızca kendi sesini bilir.

import { DURAK, durak } from './parcala.js';
import { sesiAc, cikisHazir } from '../sound.js';
export { DURAK };

// Ses çıkışı kapalıysa açılması için beklenen süre ve ilk parçanın gerçekten çalmaya başladığının denetlendiği an (ms).
// Kapalı çıkışa verilen ses hata vermeden kaybolur: kullanıcı hiçbir şey duymaz, uygulama konuştuğunu sanar.
const CIKIS_BEKLE = 400, CALIYOR_MU = 800;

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
    this.ctx = sesiAc();          // bip sesleriyle ortak çıkış (js/sound.js)
  }

  /**
   * Metni söyler. cb: { basla(), bitti(), hata(mesaj) }. Önceki konuşmayı keser.
   * Dönüş: konuşma kimliği.
   */
  konus(metin, { hiz = 1 } = {}, cb = {}) {
    this.sus();
    this.ac();
    const id = ++this._id;
    const a = this._aktif = { id, cb, kaynaklar: [], zaman: 0, basladi: false, bitti: false, gelen: 0, n: null, t0: performance.now(), hiz };
    this.olcum.son = { cikis: this.ctx ? this.ctx.state : 'yok', ilkSesMs: null, sonuc: 'bekliyor' };   // tanılama için
    const uret = () => this.isci.postMessage({ tip: 'konus', id, metin, hiz });
    if (this.ctx?.state === 'running') uret();
    else {
      // Çıkış kapalı (iPhone'da kamera açılırken ya da uygulama arkadan dönünce olur): açılmasını kısa süre bekle,
      // açılmazsa sözü telefonun sesine bırak. Beklerken model boşuna çalışmasın diye üretim de bekler.
      cikisHazir(CIKIS_BEKLE).then((acik) => {
        if (this._aktif !== a) return;                       // bu arada kesildi
        if (acik) uret(); else this.#cikisKapali(a, 'çıkış açılmadı');
      });
    }
    return id;
  }

  /** Ses çıkışı çalışmıyor: bu konuşmayı bırak, Speaker telefonun sesiyle söylesin ('cikis' model hatası sayılmaz) */
  #cikisKapali(a, neden) {
    if (this._aktif !== a) return;
    this.sus();
    if (this.olcum.son) this.olcum.son.sonuc = `telefonun sesi (${neden}, ${this.ctx ? this.ctx.state : 'yok'})`;
    a.cb.hata?.('cikis');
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
      if (this.olcum.son) Object.assign(this.olcum.son, { ilkSesMs: this.olcum.ilkSesMs, sonuc: 'uygulamanın sesi' });
      a.cb.basla?.();
      // Çıkış bu arada kapandıysa ya da açık görünüp ilerlemiyorsa ses duyulmaz: saat ilerliyor mu diye bir kez bak
      const c0 = ctx.currentTime;
      a._bekci = setTimeout(() => {
        if (this._aktif === a && (ctx.state !== 'running' || ctx.currentTime < c0 + 0.05)) this.#cikisKapali(a, 'ses ilerlemedi');
      }, CALIYOR_MU);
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
    this._aktif = null; clearTimeout(a._t); clearTimeout(a._bekci);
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
