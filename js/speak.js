// Konuşma katmanı. İki kip var:
//  - "ses": uygulama Web Speech API ile kendisi konuşur (ekran okuyucu kullanmayanlar için)
//  - "ekranokuyucu": mesajlar aria-live bölgesine yazılır, TalkBack/VoiceOver okur
// İkisi birden açık olursa aynı cümle iki kez duyulur; o yüzden kullanıcı birini seçer.
// "ses" kipinde konuşan iki motor olabilir: uygulamanın kendi sesi (js/ses/, hazırsa ve seçiliyse)
// ya da telefonun sesi (Web Speech API). Kendi sesi hazır değilse ya da hata verirse telefonun sesi konuşur.

export class Speaker {
  constructor({ liveAssertive, livePolite, status, kendi = null }) {
    this.kendi = kendi;          // KendiSes (js/ses/motor.js) ya da null
    this.kendiAcik = true;       // ayarlarda telefonun bir sesi seçilirse false
    this._kq = [];               // kendi sesi için sıradaki konuşmalar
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
  unlock(tam = true) {
    this.kendi?.ac();
    // Telefonun sesi de ilk konuşmayı bir dokunuşun içinde ister. iPhone'da parmağın değdiği an sayılmadığı için
    // bir kez o anda, bir kez de parmak kalkınca (tam) denenir.
    if (!this.supported || this._unlocked === 'tam' || (!tam && this._unlocked)) return;
    this._unlocked = tam ? 'tam' : 'yarim';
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
  say(text, priority = 'normal', { rate, tag = null, retry = false, telefon = false } = {}) {
    if (!text) return;
    if (priority !== 'low') this.tag = tag;      // örneğin 'ekran': yeni ekran duyurusu eskisini kesebilsin
    if (this.status) this.status.textContent = text;
    if (priority !== 'low') this.lastImportant = text;

    // Yalnızca en son önemli cümle "bitti" olayını tetikler; kesilen eski cümle tetiklemez
    const token = priority === 'low' ? this._token : (this._token = (this._token || 0) + 1);
    if (priority === 'high') this._kes = (this._kes || 0) + 1;      // öncekileri kesen her söz (ve stop) yeni bir kuşak başlatır
    const fireEnd = () => { if (priority !== 'low' && token === this._token) { this.onbusy?.(false); this.onend?.(); } };
    if (priority !== 'low') this.onbusy?.(true);

    // telefon: bu söz kendi sesinden telefonun sesine düşmüş; yeniden denemeleri de telefonun sesiyle yapılır
    if (this.mode !== 'ekranokuyucu' && this.kendiKonusur && !telefon) { this.#sayKendi(text, priority, rate, fireEnd, token); return; }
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

    // İlaç adlarının okunuşu (İngilizce/Latince adlar, Türkçe harfsiz yazımlar) telefonun sesi için de düzeltilir;
    // ekranda ve ekran okuyucuda metin olduğu gibi kalır
    const okunacak = this.telefonOkunus ? this.telefonOkunus(text) : text;
    const parts = priority === 'low' ? [okunacak] : Speaker.sentences(okunacak);
    // Bazı Android Chrome sürümleri cancel()'dan hemen sonra sıraya giren ilk cümleyi okumadan "bitti" sayıyor;
    // sonuç ekranında bu, ilacın adının (ilk cümle) hiç duyulmaması demek. İlk cümle gerçekçi bir sürede
    // bitmediyse bütün metin bir kez daha baştan okunur.
    const swallowed = (u) => u._sentAt && performance.now() - u._sentAt < Math.min(400, 25 * u.text.length);
    const us = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'tr-TR';
      if (this.voice) u.voice = this.voice;
      u.rate = rate || this.rate;
      u.fullText = text; u.partIndex = i;          // testler ve kayıt için: tüm cümle
      u.onstart = () => { this.speaking = true; u._sentAt = performance.now(); };
      const last = i === parts.length - 1;
      const retryIfSwallowed = () => {
        if (i !== 0 || retry || priority === 'low' || token !== this._token || part.length < 4 || !swallowed(u)) return false;
        this.say(text, 'high', { rate, tag, retry: true, telefon: true });
        return true;
      };
      u.onend = () => {
        if (retryIfSwallowed()) return;
        this.speaking = speechSynthesis.speaking; if (last) fireEnd();
      };
      u.onerror = (e) => {
        this.speaking = speechSynthesis.speaking;
        // Ağ sesi (internet gerekir) hata verdiyse telefondaki sese geçip kalan metni yeniden oku
        if (e?.error && /network|synthesis/.test(e.error) && this.voice?.localService === false && !this._fellBack) {
          this._fellBack = true;
          const local = this.voices.find((v) => v.localService !== false);
          if (local) { this.voice = local; if (token === this._token) this.say(parts.slice(i).join(' '), priority, { rate, telefon: true }); return; }
        }
        if (e?.error !== 'interrupted' && retryIfSwallowed()) return;
        if (last || e?.error !== 'interrupted') fireEnd();
      };
      return u;
    });
    const speakAll = (afterCancel = false) => {
      // Kesmeden sonra önce sessiz, boş bir "feda" cümlesi: motor ilk cümleyi yutacaksa bunu yutsun
      // (yeniden denemede iki tane: motor bu kez daha fazlasını yutmuş olabilir)
      for (let k = afterCancel ? (retry ? 2 : 1) : 0; k > 0; k--) {
        const pad = new SpeechSynthesisUtterance(' ');
        pad.volume = 0; pad.lang = 'tr-TR'; pad.partIndex = -1;
        speechSynthesis.speak(pad);
      }
      const now = performance.now();
      us.forEach((u) => { u._sentAt = now; speechSynthesis.speak(u); });
    };
    // cancel() eşzamansız: motor gerçekten susana kadar (en fazla 500 ms) bekle, sonra konuş.
    // iOS Safari ve Android Chrome, susmadan gelen ilk cümleyi yutabiliyor.
    if (priority === 'high' && busy) {
      const t0 = performance.now();
      const go = () => {
        if (speechSynthesis.speaking && performance.now() - t0 < 500) { this._delayed = setTimeout(go, 40); return; }
        this._delayed = null; speakAll(true);
      };
      this._delayed = setTimeout(go, 80);
    } else speakAll();
  }

  /** Şu an konuşan motor uygulamanın kendi sesi mi */
  get kendiKonusur() { return !!(this.kendi?.hazir && this.kendiAcik); }

  #sayKendi(text, priority, rate, fireEnd, token) {
    const busy = this.kendi.calisiyor || this._kq.length > 0;
    if (priority === 'low' && busy) return;
    const kes = this._kes;
    const is = () => this.kendi.konus(text, { hiz: rate || this.rate }, {
      basla: () => { this.speaking = true; },
      bitti: () => {
        this.speaking = false;
        const next = this._kq.shift();
        if (next) next(); else fireEnd();
      },
      hata: (neden) => {
        // Kendi sesi bu metni söyleyemedi: bu kez telefonun sesiyle söyle
        this.speaking = false;
        // Ses çıkışının kapalı olması ('cikis') modelin hatası değil, geçici bir durum: kendi sesini kapatmaya saymaz
        if (neden !== 'cikis') {
          this._kendiHata = (this._kendiHata || 0) + 1;
          if (this._kendiHata >= 3) this.kendiAcik = false;         // üst üste sorun: bu oturumda telefona geç
        }
        // Bu söz kesilmediyse telefonun sesi söyler; sırada bekleyenler de onunla birlikte söylenir (yoksa hiç okunmazlardı)
        if (priority === 'low') this.#telefonaDus(text, 'low', rate);
        else if (kes === this._kes) {
          const kalan = this._kq.map((f) => f.metin); this._kq = [];
          this.#telefonaDus([text, ...kalan].join(' '), priority, rate);
        }
      },
    });
    is.metin = text;
    if (priority === 'high' || !busy) { this._kq = []; is(); } else this._kq.push(is);
  }

  #telefonaDus(text, priority, rate) {
    this.say(text, priority === 'low' ? 'low' : 'high', { rate, telefon: true });
  }

  repeat() { if (this.lastImportant) this.say(this.lastImportant, 'high'); }

  stop() {
    this._token = (this._token || 0) + 1;   // durdurulan konuşma "bitti" saymaz
    this._kes = (this._kes || 0) + 1;
    this.onbusy?.(false);
    if (this._delayed) { clearTimeout(this._delayed); this._delayed = null; }
    this._kq = []; this.kendi?.sus(); this.speaking = false;
    if (this.supported) speechSynthesis.cancel();
  }

  get busy() {
    if (this.mode !== 'ses') return false;
    if (this.kendiKonusur && (this.kendi.calisiyor || this._kq.length)) return true;
    return this.supported && (speechSynthesis.speaking || speechSynthesis.pending);
  }
}
