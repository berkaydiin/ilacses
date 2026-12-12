// Görüntü kalitesi: kod okunamıyorsa nedenini sakin bir cümleyle söylemek için.
//
// Üç ölçü, yönlendirme için zaten küçültülmüş gri kare (320 piksel genişlik) üzerinde hesaplanır:
//   bulanıklık: Laplasyen varyansının gri değer varyansına oranı. Ham Laplasyen varyansı kontrasta ve yazı
//               yoğunluğuna çok bağlı (keskin ama seyrek yazılı yüzeyi bulanık sanıyor); oran bunu dengeliyor
//   parlama   : doymuş (>= 250) piksel oranı; parlak yansıma kodun üstünü beyaza boyar
//   karanlık  : tüm karenin ortalama parlaklığı (0..1)
// Ölçüler kodun bulunduğu yerde (bulucu bir aday verdiyse) ya da karenin ortasında alınır.
//
// Uyarılar titremesin diye histerezis kullanılır: sorun "giriş" eşiğini art arda birkaç karede geçince
// etkin olur, "çıkış" eşiğinin iyi tarafında art arda birkaç kare kalınca kalkar. İki kalite uyarısı
// arasında en az minGapMs (4 sn) geçer. Eşikler quality-config.js'te; o dosya sentetik görüntülerle
// tools/kalibre_kalite.mjs tarafından üretilir.

import { QUALITY } from './quality-config.js';

export const QUALITY_TEXT = {
  karanlik: 'Görüntü karanlık. Işığı açarsan ya da kutuyu ışığa yaklaştırırsan daha kolay okurum.',
  parlama: 'Kutunun üstünde parlama var. Kutuyu biraz yatırırsan yansıma kaybolur.',
  bulanik: 'Görüntü bulanık. Telefonu kıpırdatmadan, kutudan biraz uzakta tut.',
};

/** Ölçü alınacak bölge: bulucunun bulduğu kodun biraz genişletilmiş kutusu, yoksa karenin ortası */
export function qualityRoi(candidate, w, h) {
  if (candidate?.box) {
    const b = candidate.box, px = b.w * 0.15, py = b.h * 0.15;
    const x0 = Math.max(0, (b.x - px) * w), y0 = Math.max(0, (b.y - py) * h);
    const x1 = Math.min(w, (b.x + b.w + px) * w), y1 = Math.min(h, (b.y + b.h + py) * h);
    return { x: x0 | 0, y: y0 | 0, w: Math.max(4, (x1 - x0) | 0), h: Math.max(4, (y1 - y0) | 0) };
  }
  return { x: (w * 0.2) | 0, y: (h * 0.15) | 0, w: (w * 0.6) | 0, h: (h * 0.7) | 0 };
}

/** Parlama için daha geniş bölge: yansıma kodun bir kısmını silince bulucu yalnızca kalan parçayı bulur,
 *  leke ise hemen yanındadır. Kutunun her yanından kendi boyunun %60'ı kadar genişletilir. */
export function glareRoi(candidate, w, h) {
  if (!candidate?.box) return qualityRoi(null, w, h);
  const b = candidate.box;
  return qualityRoi({ box: { x: b.x - b.w * 0.45, y: b.y - b.h * 0.45, w: b.w * 1.9, h: b.h * 1.9 } }, w, h);
}

/** Kare ve bölge için ölçüler. gray: Uint8Array (w*h). groi: parlamanın ölçüleceği bölge */
export function measureQuality(gray, w, h, roi = qualityRoi(null, w, h), groi = roi) {
  let sum = 0, n = 0;
  for (let i = 0; i < gray.length; i += 5) { sum += gray[i]; n++; }
  const brightness = n ? sum / n / 255 : 0;

  const x0 = Math.max(1, roi.x), y0 = Math.max(1, roi.y);
  const x1 = Math.min(w - 2, roi.x + roi.w - 1), y1 = Math.min(h - 2, roi.y + roi.h - 1);
  let s = 0, s2 = 0, l = 0, l2 = 0, sat = 0, m = 0;
  for (let y = y0; y <= y1; y++) {
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const i = row + x, v = gray[i];
      const lap = 4 * v - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      s += v; s2 += v * v; l += lap; l2 += lap * lap; m++;
    }
  }
  let gm = 0;
  const gx0 = Math.max(0, groi.x), gy0 = Math.max(0, groi.y), gx1 = Math.min(w, groi.x + groi.w), gy1 = Math.min(h, groi.y + groi.h);
  for (let y = gy0; y < gy1; y++) for (let x = gx0, i = y * w + gx0; x < gx1; x++, i++) { gm++; if (gray[i] >= 250) sat++; }
  if (!m) return { brightness, lapVar: 0, lapNorm: 0, std: 0, glare: 0 };
  const mean = s / m, lm = l / m;
  const lapVar = Math.max(0, l2 / m - lm * lm);          // Laplasyen varyansı (0..255 ölçeğinde)
  const variance = Math.max(0, s2 / m - mean * mean);
  return {
    brightness,
    lapVar,
    lapNorm: lapVar / Math.max(1, variance),
    std: Math.sqrt(variance),                             // bölgede hiç yapı yoksa bulanıklık ölçülemez
    glare: gm ? sat / gm : 0,
  };
}

/** Histerezisli kalite izleyici. update() her karede, due() konuşmadan önce çağrılır. */
export class QualityMonitor {
  constructor(cfg = QUALITY) {
    this.cfg = cfg;
    this.state = {};
    for (const k of ['karanlik', 'parlama', 'bulanik']) this.state[k] = { active: false, bad: 0, good: 0 };
    this.lastSaid = -Infinity; this.lastKey = null; this.lastKeyAt = -Infinity;
  }

  reset() { for (const s of Object.values(this.state)) Object.assign(s, { active: false, bad: 0, good: 0 }); }

  #step(key, verdict) {           // verdict: true kötü, false iyi, null bilinmiyor
    const s = this.state[key], c = this.cfg;
    if (verdict === null) return;
    if (verdict) { s.bad++; s.good = 0; if (!s.active && s.bad >= c.enterFrames) s.active = true; }
    else { s.good++; s.bad = 0; if (s.active && s.good >= c.exitFrames) s.active = false; }
  }

  update(m) {
    const c = this.cfg, st = this.state;
    // Etkinken çıkış eşiği, değilken giriş eşiği geçerli: aradaki bölgede durum değişmez
    const darkThr = st.karanlik.active ? c.dark.exit : c.dark.enter;
    this.#step('karanlik', m.brightness < darkThr);
    const glareThr = st.parlama.active ? c.glare.exit : c.glare.enter;
    this.#step('parlama', m.glare > glareThr);
    // Karanlıkta ya da düz yüzeyde bulanıklık ölçüsü anlamsız: karar verme
    if (m.std < c.blur.minStd || st.karanlik.active) this.#step('bulanik', null);
    else {
      const blurThr = st.bulanik.active ? c.blur.exit : c.blur.enter;
      this.#step('bulanik', m.lapNorm < blurThr);
    }
    return this.active;
  }

  /** Etkin sorunlar, öncelik sırasıyla: karanlık, parlama, bulanıklık */
  get active() { return ['karanlik', 'parlama', 'bulanik'].filter((k) => this.state[k].active); }

  /** Şimdi söylenmesi gereken uyarı (yoksa null). Söylendiyse said() çağrılmalı. */
  due(now) {
    const key = this.active[0];
    if (!key) return null;
    if (now - this.lastSaid < this.cfg.minGapMs) return null;
    if (key === this.lastKey && now - this.lastKeyAt < this.cfg.repeatMs) return null;
    return key;
  }

  said(key, now) { this.lastSaid = now; this.lastKey = key; this.lastKeyAt = now; }
}
