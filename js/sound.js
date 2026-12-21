// Bip sesleri ve titreşim. Park sensörü mantığı: kod ortalandıkça bipler sıklaşır ve incelir.

// Bipler ve uygulamanın kendi sesi aynı ses çıkışını kullanır: biri duyuluyorsa öbürü de duyulur.
// (1.11.0'a kadar ikisinin ayrı çıkışı vardı; iPhone'da bip çıkışı hiç açılmıyordu, kararlar 12.1.)
let ortak = null;
export function sesBaglami() {
  if (!ortak) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try { ortak = new AC(); } catch { return null; }
    // Çıkış kendiliğinden kapanırsa (iPhone'da kamera açılırken, arama gelince, uygulama arkaya gidip dönünce) hemen
    // yeniden açmayı dene. Bir kez dokunuşla açılmış çıkışı tarayıcılar çoğu zaman dokunuşsuz da geri açar.
    ortak.addEventListener?.('statechange', () => {
      if (ortak.state === 'running') { acildi = true; return; }
      if (!acildi || ortak.state === 'closed' || globalThis.document?.hidden) return;
      for (const ms of [0, 250, 1000]) setTimeout(() => { if (ortak.state !== 'running' && !globalThis.document?.hidden) yenidenAc(ortak); }, ms);
    });
  }
  return ortak;
}
let acildi = false;      // çıkış en az bir kez çalıştı mı (ilk açılış dokunuş ister, sonrakiler çoğu zaman istemez)

function yenidenAc(ac) {
  try { ac.resume()?.catch?.(() => {}); } catch { /* yok */ }
  // iPhone'a özgü "interrupted" durumunda yalnız resume() bazen işe yaramıyor; o zaman önce suspend() gerekiyor
  if (ac.state === 'interrupted') setTimeout(() => {
    if (ac.state !== 'interrupted') return;
    try { ac.suspend?.()?.then?.(() => ac.resume())?.catch?.(() => {}); } catch { /* yok */ }
  }, 150);
}

/** iPhone'da sayfanın sesi varsayılan olarak sessiz anahtarına uyar; 'playback' ile müzik gibi çalar (yalnız Safari'de var) */
export function oturumTuru(tur) {
  try { if (navigator.audioSession && navigator.audioSession.type !== tur) navigator.audioSession.type = tur; } catch { /* yok */ }
}

/**
 * Ses çıkışını açar. Telefonlar bunu yalnızca gerçek bir dokunuşun içinde kabul eder; iPhone'da parmağın değdiği an
 * (pointerdown, touchstart) sayılmaz, kalktığı an (touchend, click) sayılır. O yüzden her dokunuşta yeniden denenir.
 */
export function sesiAc() {
  oturumTuru('playback');
  const ac = sesBaglami();
  if (!ac || ac.state === 'running' || ac.state === 'closed') return ac;
  yenidenAc(ac);
  // Eski iPhone'larda çıkış, dokunuş içinde bir örneklik sessiz ses çalınınca açılır
  try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch { /* yok */ }
  return ac;
}

/**
 * Çıkış çalışıyor mu? Çalışmıyorsa açmayı dener ve en çok `ms` bekler. Kapalı çıkışa verilen ses hata vermeden
 * kaybolur; uygulamanın sesi konuşmadan önce buna bakar ve çıkış açılmıyorsa sözü telefonun sesine bırakır.
 */
export function cikisHazir(ms = 400) {
  const ac = sesiAc();
  if (!ac) return Promise.resolve(false);
  if (ac.state === 'running') return Promise.resolve(true);
  return new Promise((resolve) => {
    let bitti = false;
    const son = (v) => { if (bitti) return; bitti = true; clearTimeout(t); ac.removeEventListener?.('statechange', bak); resolve(v); };
    const bak = () => { if (ac.state === 'running') son(true); };
    const t = setTimeout(() => son(ac.state === 'running'), ms);
    ac.addEventListener?.('statechange', bak);
  });
}

const nav = globalThis.navigator || {};
const IOS = /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);

export class Sound {
  constructor() {
    this.enabled = true;
    this.haptics = true;
    this.beepGuide = true;      // yönlendirmede bip
    this.hapticGuide = false;   // yönlendirmede titreşim
    // Tarayıcıda titreşimin şiddeti ayarlanamaz, süresi ayarlanır; uzun darbe daha güçlü hissedilir
    this.strength = 1.6;
    this.level = 0;
    this._timer = null;
  }

  get ctx() { return ortak; }
  #ac() {
    const ac = sesBaglami();
    if (ac && ac.state !== 'running' && ac.state !== 'closed') { try { ac.resume()?.catch?.(() => {}); } catch { /* yok */ } }
    return ac;
  }

  unlock() { sesiAc(); }
  /** Bip duyulabilir mi: çıkış açık mı (ayarlardaki deneme ve tanılama için) */
  get durum() { return ortak ? ortak.state : 'yok'; }
  get titresimTuru() { return navigator.vibrate ? 'var' : (IOS ? 'dokunuş tıkı' : 'yok'); }

  tone(freq, ms = 70, vol = 0.18, type = 'sine', when = 0) {
    if (!this.enabled) return;
    const ac = this.#ac();
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    o.connect(g).connect(ac.destination);
    o.start(t0); o.stop(t0 + ms / 1000 + 0.02);
  }

  /** Titreşim süreleri güç ayarıyla çarpılır (aralar aynı kalır, desen tanınır kalsın) */
  scale(pattern) {
    const p = Array.isArray(pattern) ? pattern : [pattern];
    return p.map((ms, i) => (i % 2 === 0 ? Math.min(1200, Math.round(ms * this.strength)) : ms));
  }
  vibrate(pattern) {
    if (!this.haptics) return;
    if (navigator.vibrate) { try { navigator.vibrate(this.scale(pattern)); } catch { /* yok */ } return; }
    if (IOS) this.#iosTik(pattern);
  }

  /**
   * iPhone'da tarayıcıların titreşim özelliği yok. Tek yol: Safari, açma kapama düğmesi (switch) değişince kısa bir
   * dokunsal tık verir. Apple bunu yalnızca kullanıcının dokunuşu sırasında çalıştırır; yani bir düğmeye basınca
   * hissedilir, kutu okununca kendiliğinden gelen titreşimde hissedilmez. Şiddeti ve süresi ayarlanamaz:
   * desendeki her darbe bir tık olur.
   */
  #iosTik(pattern) {
    const p = Array.isArray(pattern) ? pattern : [pattern];
    let t = 0;
    for (let i = 0; i < p.length && i < 6; i += 2) {
      const tik = () => {
        try {
          const l = document.createElement('label'), c = document.createElement('input');
          c.type = 'checkbox'; c.setAttribute('switch', ''); l.appendChild(c);
          document.head.appendChild(l); l.click(); document.head.removeChild(l);
        } catch { /* yok */ }
      };
      if (t === 0) tik(); else setTimeout(tik, t);
      t += p[i] + (p[i + 1] || 0);
    }
  }

  success() { [660, 880, 1100].forEach((f, i) => this.tone(f, 120, 0.4, 'sine', i * 0.12)); this.vibrate([80, 120, 80]); }
  warning() { this.tone(520, 180, 0.45, 'triangle'); this.tone(390, 260, 0.45, 'triangle', 0.22); this.vibrate([450, 200, 450]); }
  danger() {
    for (let i = 0; i < 3; i++) { this.tone(880, 160, 0.35, 'square', i * 0.36); this.tone(600, 160, 0.35, 'square', i * 0.36 + 0.18); }
    this.vibrate([500, 200, 500, 200, 500]);
  }
  tick() { this.tone(1400, 30, 0.15, 'sine'); }

  /** level 0..1 : 0 = kod yok (sessiz), 1 = kod tam ortada ve doğru uzaklıkta */
  setProximity(level) {
    this.level = level;
    if (!this._timer) this.#loop();
  }

  #loop() {
    const l = this.level;
    if (l <= 0) { this._timer = setTimeout(() => this.#loop(), 300); return; }
    const interval = 900 - 720 * l;          // 900 ms ile 180 ms arası
    const freq = 500 + 700 * l;               // kalınlaşan değil, incelen bip
    // Telefon hoparlörü kısa ve kısık sesi veremiyor: 45 ms ve 0,12-0,20 yerine 70 ms ve 0,30-0,45
    if (this.beepGuide) this.tone(freq, 70, 0.3 + 0.15 * l, 'sine');
    // Titreşimle yönlendirme: kod ortalandıkça hem sıklaşır hem uzar
    if (this.hapticGuide) this.vibrate(Math.round(25 + 45 * l));
    else if (l > 0.85) this.vibrate(15);
    this._timer = setTimeout(() => this.#loop(), interval);
  }

  stopProximity() { clearTimeout(this._timer); this._timer = null; this.level = 0; }
}
