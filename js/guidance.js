// Kod henüz çözülemeden "kod nerede?" sorusunu yanıtlayan hızlı sezgisel bulucu.
// Amaç: görme engelli kullanıcıya "sola kaydır", "yaklaştır" diyebilmek.
//
// Yöntem: küçültülmüş gri görüntüyü 8x8 piksellik hücrelere böleriz. Kare kod (DataMatrix)
// hücreleri hem yatayda hem dikeyde çok sık ve yüksek kontrastlı geçiş içerir. Böyle hücreleri
// işaretler, komşuları birleştirir ve kareye en çok benzeyen, en dolu bölgeyi seçeriz.
// Yazı satırları uzun ve ince olduğu için kare şartına takılır. Son olarak DataMatrix'in
// kenarındaki dolu "L" çizgisini ararız; bulunursa güven puanı artar.

const CELL = 8;

export function toGray(rgba, w, h, out) {
  const g = out && out.length === w * h ? out : new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return g;
}

export function analyzeOnce(gray, w, h) {
  const gw = Math.floor(w / CELL), gh = Math.floor(h / CELL);
  const score = new Float32Array(gw * gh);
  let sum = 0, maxScore = 0;

  for (let i = 0; i < gray.length; i += 7) sum += gray[i];
  const brightness = sum / Math.ceil(gray.length / 7) / 255;

  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      let ex = 0, ey = 0, mn = 255, mx = 0;
      const x0 = cx * CELL, y0 = cy * CELL;
      for (let y = y0; y < y0 + CELL; y++) {
        const row = y * w;
        for (let x = x0; x < x0 + CELL; x++) {
          const v = gray[row + x];
          if (v < mn) mn = v; if (v > mx) mx = v;
          if (x + 1 < w) ex += Math.abs(gray[row + x + 1] - v);
          if (y + 1 < h) ey += Math.abs(gray[row + w + x] - v);
        }
      }
      const contrast = mx - mn;
      if (contrast < 55) continue;
      const lo = Math.min(ex, ey), hi = Math.max(ex, ey) || 1;
      if (lo / hi < 0.35) continue;                 // yalnızca tek yönde çizgi: barkod çubuğu ya da kenar
      const s = lo / (CELL * CELL * 255);
      score[cy * gw + cx] = s;
      if (s > maxScore) maxScore = s;
    }
  }

  const thr = Math.max(0.05, maxScore * 0.45);
  // İşaretle ve bir hücre genişlet (modüller arası boşluklar bölgeyi bölmesin)
  const mark = new Uint8Array(gw * gh);
  for (let i = 0; i < mark.length; i++) if (score[i] >= thr) mark[i] = 1;
  const grown = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!mark[y * gw + x]) continue;
    grown[y * gw + x] = 1;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < gh && xx >= 0 && xx < gw && mark[yy * gw + xx]) n++;
    }
    if (n < 2) grown[y * gw + x] = 0;               // tek başına kalan gürültü hücresi
  }
  // Boşluk doldurma: iki işaretli hücre arasındaki tek boş hücre
  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
    const i = y * gw + x;
    if (grown[i]) continue;
    if ((grown[i - 1] && grown[i + 1]) || (grown[i - gw] && grown[i + gw])) grown[i] = 2;
  }

  // Bağlı bileşenler
  const label = new Int32Array(gw * gh).fill(-1);
  const comps = [];
  const stack = [];
  for (let i = 0; i < grown.length; i++) {
    if (!grown[i] || label[i] >= 0) continue;
    const c = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0, s: 0 };
    label[i] = comps.length; stack.push(i);
    while (stack.length) {
      const k = stack.pop();
      const x = k % gw, y = (k / gw) | 0;
      c.n++; c.s += score[k];
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (const nb of [k - 1, k + 1, k - gw, k + gw]) {
        if (nb < 0 || nb >= grown.length) continue;
        if ((nb === k - 1 && x === 0) || (nb === k + 1 && x === gw - 1)) continue;
        if (grown[nb] && label[nb] < 0) { label[nb] = comps.length; stack.push(nb); }
      }
    }
    comps.push(c);
  }

  let best = null;
  for (const c of comps) {
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
    if (bw < 2 || bh < 2) continue;
    const aspect = Math.min(bw, bh) / Math.max(bw, bh);
    const fill = c.n / (bw * bh);
    if (aspect < 0.5 || fill < 0.5) continue;
    const mean = c.s / c.n;
    const px = { x: c.x0 * CELL, y: c.y0 * CELL, w: bw * CELL, h: bh * CELL };
    const finder = finderScore(gray, w, h, px);
    const dark = darkRatio(gray, w, h, px);
    // Karekodda koyu modüller alanın yaklaşık yarısıdır; yazı bloklarında bu oran çok daha düşük
    const darkFit = Math.max(0, 1 - Math.abs(dark - 0.5) / 0.3);
    const q = c.n * mean * fill * fill * aspect * (1 + 1.5 * finder) * (0.2 + darkFit);
    if (!best || q > best.q) best = { q, px, aspect, fill, mean, finder, dark, darkFit, n: c.n };
  }

  let candidate = null;
  if (best) {
    const { px } = best;
    candidate = {
      cx: (px.x + px.w / 2) / w,
      cy: (px.y + px.h / 2) / h,
      size: Math.max(px.w, px.h) / Math.min(w, h),
      box: { x: px.x / w, y: px.y / h, w: px.w / w, h: px.h / h },
      finder: best.finder,
      dark: best.dark,
      confidence: Math.min(1, best.mean * 4 * best.fill * (0.6 + 0.4 * best.finder) * (0.4 + 0.6 * best.darkFit)),
      sharpness: sharpnessIn(gray, w, h, px),
    };
  }
  return { brightness, candidate, sharpness: candidate ? candidate.sharpness : sharpnessIn(gray, w, h, { x: w * 0.25, y: h * 0.25, w: w * 0.5, h: h * 0.5 }) };
}

export const MIN_CONFIDENCE = 0.1;

export function halfScale(gray, w, h) {
  const hw = w >> 1, hh = h >> 1, out = new Uint8Array(hw * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const i = 2 * y * w + 2 * x;
    out[y * hw + x] = (gray[i] + gray[i + 1] + gray[i + w] + gray[i + w + 1]) >> 2;
  }
  return { gray: out, w: hw, h: hh };
}

/**
 * Kareyi iki ölçekte inceler: tam boyutta küçük kodlar, yarı boyutta ekranı dolduran büyük kodlar
 * daha iyi bulunur. Güveni eşiğin altındaki adaylar (çoğunlukla yazı blokları) atılır.
 */
export function analyzeFrame(gray, w, h, half = null) {
  const a = analyzeOnce(gray, w, h);
  let best = a.candidate;
  if (w >= 240) {
    // Tarayıcıda yarım ölçekli kare doğrudan canvas'a ayrıca çizilir (daha iyi örnekleme)
    const s = half || halfScale(gray, w, h);
    const b = analyzeOnce(s.gray, s.w, s.h).candidate;
    if (b && (!best || b.confidence > best.confidence * 1.15)) best = b;
  }
  a.raw = best;
  a.candidate = best && best.confidence >= MIN_CONFIDENCE ? best : null;
  if (a.candidate) a.sharpness = a.candidate.sharpness;
  return a;
}

/** Bölgedeki koyu piksel oranı (yerel orta-nokta eşiğiyle) */
function darkRatio(gray, w, h, b) {
  let mn = 255, mx = 0;
  const x1 = Math.min(w, b.x + b.w), y1 = Math.min(h, b.y + b.h);
  for (let y = b.y; y < y1; y += 2) for (let x = b.x; x < x1; x += 2) { const v = gray[y * w + x]; if (v < mn) mn = v; if (v > mx) mx = v; }
  const t = (mn + mx) / 2;
  let d = 0, n = 0;
  for (let y = b.y; y < y1; y++) for (let x = b.x; x < x1; x++) { n++; if (gray[y * w + x] < t) d++; }
  return n ? d / n : 0;
}

/** DataMatrix'in iki dolu kenarı ("L" deseni) var mı? 0..1 */
function finderScore(gray, w, h, b) {
  const pad = 4;
  const x0 = Math.max(0, b.x - pad), y0 = Math.max(0, b.y - pad);
  const x1 = Math.min(w - 1, b.x + b.w + pad), y1 = Math.min(h - 1, b.y + b.h + pad);
  // Yerel eşik: bölgenin ortalaması
  let s = 0, n = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { s += gray[y * w + x]; n++; }
  const t = s / n;
  // Kenardan içeri doğru birkaç piksel tarar, en koyu çizginin koyu piksel oranını döndürür
  const lineDark = (fixed, dir, from, to, vertical) => {
    let best = 0;
    for (let off = 0; off <= pad + 3; off++) {
      let dark = 0, tot = 0;
      const f = fixed + off * dir;
      for (let p = from; p <= to; p++) {
        const x = vertical ? f : p, y = vertical ? p : f;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        tot++; if (gray[y * w + x] < t) dark++;
      }
      if (tot) best = Math.max(best, dark / tot);
    }
    return best;
  };
  const inset = Math.round(Math.min(b.w, b.h) * 0.15);
  const L = lineDark(x0, 1, y0 + inset, y1 - inset, true);
  const R = lineDark(x1, -1, y0 + inset, y1 - inset, true);
  const T = lineDark(y0, 1, x0 + inset, x1 - inset, false);
  const B = lineDark(y1, -1, x0 + inset, x1 - inset, false);
  const pairs = [L * B, L * T, R * B, R * T];
  const m = Math.max(...pairs);
  return Math.max(0, Math.min(1, (m - 0.45) / 0.4));
}

/** Ortalama mutlak Laplasyen: odak/bulanıklık ölçüsü (0..1 civarı) */
function sharpnessIn(gray, w, h, b) {
  const x0 = Math.max(1, b.x | 0), y0 = Math.max(1, b.y | 0);
  const x1 = Math.min(w - 2, (b.x + b.w) | 0), y1 = Math.min(h - 2, (b.y + b.h) | 0);
  let s = 0, n = 0;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const i = y * w + x;
    s += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]);
    n++;
  }
  return n ? s / n / 255 : 0;
}

/**
 * Bulucu sonucundan kullanıcıya verilecek yönlendirmeyi üretir.
 * Arka kamerada görüntünün solu sahnenin solu olduğu için kod soldaysa telefon sola kaydırılır.
 */
export function guidanceFor(c, { brightness }) {
  if (!c) return { key: brightness < 0.18 ? 'karanlik' : 'yok', level: 0 };
  const dx = c.cx - 0.5, dy = c.cy - 0.5;
  const off = Math.max(Math.abs(dx), Math.abs(dy));
  const centered = off < 0.16;
  // Proximity: ortalanma ve uygun büyüklük
  const sizeOk = c.size >= 0.16 && c.size <= 0.6;
  const sizeFactor = c.size < 0.16 ? 0.35 + 0.65 * (c.size / 0.16) : c.size > 0.6 ? 0.7 : 1;
  const level = Math.max(0.08, (1 - Math.min(1, off / 0.5)) * sizeFactor * (0.5 + 0.5 * c.confidence));

  let key;
  if (!centered) {
    if (Math.abs(dx) >= Math.abs(dy)) key = dx < 0 ? 'sol' : 'sag';
    else key = dy < 0 ? 'yukari' : 'asagi';
  } else if (c.size < 0.16) key = 'yaklas';
  else if (c.size > 0.6) key = 'uzaklas';
  else if (c.sharpness < 0.06) key = 'sabit';
  else key = 'iyi';
  return { key, level: sizeOk && centered ? Math.max(level, 0.8) : level, dx, dy };
}

export const GUIDE_TEXT = {
  yok: 'Kodu göremiyorum. Kutuyu yavaşça çevir, başka bir yüzünü dene.',
  karanlik: 'Görüntü karanlık. Işığı açarsan ya da kutuyu ışığa yaklaştırırsan daha kolay okurum.',
  sol: 'Telefonu biraz sola kaydır.',
  sag: 'Telefonu biraz sağa kaydır.',
  yukari: 'Telefonu biraz yukarı kaydır.',
  asagi: 'Telefonu biraz aşağı kaydır.',
  yaklas: 'Kod uzakta. Telefonu yaklaştır.',
  uzaklas: 'Çok yakın. Telefonu biraz uzaklaştır.',
  sabit: 'Kod bulanık. Sabit tut, biraz uzaklaştır.',
  iyi: 'Kod ortada. Sabit tut.',
};
