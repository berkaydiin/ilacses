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

