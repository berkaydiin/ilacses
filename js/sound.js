// Bip sesleri ve titreşim. Park sensörü mantığı: kod ortalandıkça bipler sıklaşır ve incelir.

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.haptics = true;
    this.beepGuide = true;      // yönlendirmede bip
    this.hapticGuide = false;   // yönlendirmede titreşim
    // Tarayıcıda titreşimin şiddeti ayarlanamaz, süresi ayarlanır; uzun darbe daha güçlü hissedilir
    this.strength = 1.6;
    this.level = 0;
    this._timer = null;
  }

  #ac() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  unlock() { this.#ac(); }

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
  vibrate(pattern) { if (this.haptics && navigator.vibrate) { try { navigator.vibrate(this.scale(pattern)); } catch { /* yok */ } } }

  success() { [660, 880, 1100].forEach((f, i) => this.tone(f, 110, 0.22, 'sine', i * 0.11)); this.vibrate([80, 120, 80]); }
  warning() { this.tone(520, 180, 0.25, 'triangle'); this.tone(390, 260, 0.25, 'triangle', 0.22); this.vibrate([450, 200, 450]); }
  danger() {
    for (let i = 0; i < 3; i++) { this.tone(880, 160, 0.3, 'square', i * 0.36); this.tone(600, 160, 0.3, 'square', i * 0.36 + 0.18); }
    this.vibrate([500, 200, 500, 200, 500]);
  }
  tick() { this.tone(1400, 25, 0.06, 'sine'); }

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
    if (this.beepGuide) this.tone(freq, 45, 0.12 + 0.08 * l, 'sine');
    // Titreşimle yönlendirme: kod ortalandıkça hem sıklaşır hem uzar
    if (this.hapticGuide) this.vibrate(Math.round(25 + 45 * l));
    else if (l > 0.85) this.vibrate(15);
    this._timer = setTimeout(() => this.#loop(), interval);
  }

  stopProximity() { clearTimeout(this._timer); this._timer = null; this.level = 0; }
}
