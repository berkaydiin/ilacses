// Uygulamanın kendi sesi: metni okunuşa çevirip üretilecek parçalara böler.
import { okunus } from './okunus.js';
import { cumleler } from './fonem.js';

/**
 * Metni parçalar: önce cümleler, sonra virgül, iki nokta ve noktalı virgülden yan cümleler. Her parça ayrı
 * üretilir; araya oynatıcı kısa bir sessizlik koyar (cümle sonunda daha uzun). İlk ses de böylece çabuk başlar.
 */
export function parcala(metin) {
  const out = [];
  for (const c of cumleler(okunus(metin))) {
    const yan = c.split(/(?<=[,;:])\s+/).map((x) => x.trim()).filter(Boolean);
    // Tek kelimelik yan cümle ("Dikkat,") bir sonrakiyle birlikte üretilir: kopuk tek kelimeler doğal durmuyor
    const birlesik = [];
    for (const y of yan) {
      const son = birlesik[birlesik.length - 1];
      if (son !== undefined && !/\s/.test(son) && !/[.!?]$/.test(son)) birlesik[birlesik.length - 1] = `${son} ${y}`;
      else birlesik.push(y);
    }
    out.push(...birlesik);
  }
  return out;
}


export const DURAK = { cumle: 0.5, yan: 0.25 };

/**
 * Hıza göre ses uzatma çarpanı ve duraklama. 1'in üstünde ses doğrudan hızlanır. Altında sesi de aynı oranda
 * uzatınca anlaşılırlık düşüyor (konuşma tanıyıcıyla ölçüldü: 0,55 hızda doğru kelime %74); ses karekökle
 * uzar (%81), yavaşlığın geri kalanını uzayan duraklamalar verir.
 */
export function uzatma(hiz = 1) {
  const h = hiz > 0 ? hiz : 1;
  return h >= 1 ? 1 / h : 1 / Math.sqrt(h);
}
export function durak(oncekiParca, hiz = 1) {
  const h = hiz > 0 ? hiz : 1;
  return (/[.!?]$/.test(oncekiParca || '') ? DURAK.cumle : DURAK.yan) / Math.min(1, h);
}
