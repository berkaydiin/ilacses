// Konuşma katmanı. İki kip var:
//  - "ses": uygulama Web Speech API ile kendisi konuşur (ekran okuyucu kullanmayanlar için)
//  - "ekranokuyucu": mesajlar aria-live bölgesine yazılır, TalkBack/VoiceOver okur
// İkisi birden açık olursa aynı cümle iki kez duyulur; o yüzden kullanıcı birini seçer.

export class Speaker {
  constructor({ liveAssertive, livePolite, status }) {
    this.liveAssertive = liveAssertive;
    this.livePolite = livePolite;
    this.status = status;
    this.mode = 'ses';
    this.rate = 1;
    this.voice = null;
    this.lastImportant = '';
    this.speaking = false;
    this.onend = null;
    this.supported = 'speechSynthesis' in globalThis;
    if (this.supported) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /^tr(-|_|$)/i.test(v.lang) && /google/i.test(v.name))
          || vs.find((v) => /^tr(-|_|$)/i.test(v.lang)) || null;
      };
      pick();
      speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  get hasTurkishVoice() { return !!this.voice; }

  /** iOS ve bazı Android tarayıcılarında ilk konuşma bir dokunuşla başlatılmalı */
  unlock() {
    if (!this.supported || this._unlocked) return;
    this._unlocked = true;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* yok say */ }
  }

  #toLive(region, text) {
    if (!region) return;
    // Aynı metin art arda gelirse ekran okuyucu okumayabilir; önce temizle
    region.textContent = '';
    setTimeout(() => { region.textContent = text; }, 60);
  }

  /**
   * priority:
   *   'high'   sonuç ve uyarılar: o an konuşulanı keser
   *   'normal' sıraya girer
   *   'low'    yönlendirme: bir şey konuşuluyorsa atlanır
   */
  say(text, priority = 'normal', { rate } = {}) {
    if (!text) return;
    if (this.status) this.status.textContent = text;
    if (priority !== 'low') this.lastImportant = text;

    // Yalnızca en son önemli cümle "bitti" olayını tetikler; kesilen eski cümle tetiklemez
    const token = priority === 'low' ? this._token : (this._token = (this._token || 0) + 1);
    const fireEnd = () => { if (priority !== 'low' && token === this._token) { this.onbusy?.(false); this.onend?.(); } };
    if (priority !== 'low') this.onbusy?.(true);

    if (this.mode === 'ekranokuyucu' || !this.supported) {
      this.#toLive(priority === 'high' ? this.liveAssertive : this.livePolite, text);
      if (priority !== 'low') setTimeout(fireEnd, Math.min(9000, 600 + text.length * 55));
      return;
    }
    const busy = speechSynthesis.speaking || speechSynthesis.pending || !!this._delayed;
    if (priority === 'low' && busy) return;
    // Önemli yeni bir cümle, kısa beklemedeki eski cümleyi geçersiz kılar
    if (priority === 'high' && this._delayed) { clearTimeout(this._delayed); this._delayed = null; }
    if (priority === 'high' && busy) speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'tr-TR';
    if (this.voice) u.voice = this.voice;
    u.rate = rate || this.rate;
    u.onstart = () => { this.speaking = true; };
    u.onend = u.onerror = () => {
      this.speaking = speechSynthesis.speaking;
      if (!speechSynthesis.pending) fireEnd();
    };
    // iOS Safari'de cancel() hemen ardından gelen konuşmayı yutabiliyor; kısa bir ara ver
    if (priority === 'high' && busy) {
      this._delayed = setTimeout(() => { this._delayed = null; speechSynthesis.speak(u); }, 80);
    } else speechSynthesis.speak(u);
  }

  repeat() { if (this.lastImportant) this.say(this.lastImportant, 'high'); }

  stop() {
    this._token = (this._token || 0) + 1;   // durdurulan konuşma "bitti" saymaz
    this.onbusy?.(false);
    if (this._delayed) { clearTimeout(this._delayed); this._delayed = null; }
    if (this.supported) speechSynthesis.cancel();
  }

  get busy() { return this.supported && this.mode === 'ses' && (speechSynthesis.speaking || speechSynthesis.pending); }
}
