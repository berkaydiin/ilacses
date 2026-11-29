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
    this.voiceURI = '';          // kullanıcının seçtiği ses (boşsa en iyisi)
    this.voices = [];
    if (this.supported) {
      const pick = () => { this.voices = Speaker.turkishVoices(speechSynthesis.getVoices()); this.#choose(); this.onvoices?.(this.voices); };
      pick();
      speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  /**
   * Türkçe sesleri kaliteye göre sıralar. Ses motoru telefondan telefona değişir; adlarında
   * "doğal / gelişmiş / ağ" geçenler (Google ağ sesi, iPhone'da Yelda Gelişmiş, Edge'de doğal sesler)
   * belirgin biçimde daha akıcı.
   */
  static turkishVoices(all) {
    const score = (v) => {
      const n = `${v.name} ${v.voiceURI || ''}`;
      let s = 0;
      if (/natural|neural|doğal|wavenet|premium/i.test(n)) s += 6;
      if (/enhanced|gelişmiş|geliştirilmiş/i.test(n)) s += 5;
      if (/network|online/i.test(n) || v.localService === false) s += 3;
      if (/google/i.test(n)) s += 2;
      if (/compact|kompakt|espeak/i.test(n)) s -= 4;
      if (/^tr[-_]TR$/i.test(v.lang)) s += 1;
      return s;
    };
    return all.filter((v) => /^tr(-|_|$)/i.test(v.lang)).map((v) => ({ v, s: score(v) }))
      .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name)).map((x) => x.v);
  }

  #choose() {
    const want = this.voiceURI && this.voices.find((v) => v.voiceURI === this.voiceURI);
    // İnternet yoksa ağ sesi çalışmaz: telefondaki en iyi sese geç
    const usable = this.voices.filter((v) => v.localService !== false || navigator.onLine !== false);
    this.voice = want || usable[0] || this.voices[0] || null;
  }

  setVoice(uri) { this.voiceURI = uri || ''; this.#choose(); }

  /** Uzun metni cümlelere böler: daha doğal duraklama, Chrome'un uzun cümlede sesi kesmesine karşı da önlem */
  static sentences(text) {
    // Yalnızca noktalama + boşlukta böl: "2.5 ml", "14:50" gibi sayılar bölünmez, hiçbir harf kaybolmaz
    const parts = String(text).split(/(?<=[.!?])\s+/);
    const out = [];
    for (const raw of parts) {
      const p = raw.trim(); if (!p) continue;
      // Çok kısa parçaları (örneğin "Dikkat.") bir sonrakine katma: vurgu kaybolmasın
      if (out.length && out[out.length - 1].length + p.length < 60 && !/^(Dikkat|Uyarı)\.$/.test(out[out.length - 1])) out[out.length - 1] += ' ' + p;
      else out.push(p);
    }
    return out.length ? out : [String(text)];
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
  say(text, priority = 'normal', { rate, tag = null } = {}) {
    if (!text) return;
    if (priority !== 'low') this.tag = tag;      // örneğin 'ekran': yeni ekran duyurusu eskisini kesebilsin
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

    const parts = priority === 'low' ? [text] : Speaker.sentences(text);
    const us = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'tr-TR';
      if (this.voice) u.voice = this.voice;
      u.rate = rate || this.rate;
      u.fullText = text; u.partIndex = i;          // testler ve kayıt için: tüm cümle
      u.onstart = () => { this.speaking = true; };
      const last = i === parts.length - 1;
      u.onend = () => { this.speaking = speechSynthesis.speaking; if (last) fireEnd(); };
      u.onerror = (e) => {
        this.speaking = speechSynthesis.speaking;
        // Ağ sesi (internet gerekir) hata verdiyse telefondaki sese geçip kalan metni yeniden oku
        if (e?.error && /network|synthesis/.test(e.error) && this.voice?.localService === false && !this._fellBack) {
          this._fellBack = true;
          const local = this.voices.find((v) => v.localService !== false);
          if (local) { this.voice = local; if (token === this._token) this.say(parts.slice(i).join(' '), priority, { rate }); return; }
        }
        if (last || e?.error !== 'interrupted') fireEnd();
      };
      return u;
    });
    const speakAll = () => us.forEach((u) => speechSynthesis.speak(u));
    // iOS Safari'de cancel() hemen ardından gelen konuşmayı yutabiliyor; kısa bir ara ver
    if (priority === 'high' && busy) {
      this._delayed = setTimeout(() => { this._delayed = null; speakAll(); }, 80);
    } else speakAll();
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
