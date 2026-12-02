# Performans ölçümleri

Bütün sayılar bu bilgisayarda, başsız (headless) Chrome'da ve sahte kamerayla ölçüldü. Gerçek telefonda
ölçülmedi. Ham veriler `docs/olcumler/` altında. Tablolar `python3 tools/performans_raporu.py` ile o
dosyalardan üretildi.

## Nasıl ölçüldü

`tools/olc_performans.py`, uygulamayı geliştirici kipinde (`?gelistirici=1`) açar ve CDP ile işlemciyi
yavaşlatır (`Emulation.setCPUThrottlingRate`: 1x, 4x, 6x). Kamera görüntüsü 1920x1080'dir. İki senaryo var:

- **Sürekli döngü:** Bulanık karekod ortada duruyor. Bulucu kodu görüyor ama çözücü okuyamıyor, yani
  tarama hiç durmuyor. 2,5 sn ısınmadan sonra 10 sn ölçülür. "Adım", ana iş parçacığında bir analiz turunun
  süresidir: kareyi küçük canvas'lara çizmek, gri tona çevirmek, kodu aramak, kalite ölçmek ve çözücüye
  gidecek kareyi hazırlamak.
- **Okuma süresi:** Küçük ve net karekod (scene-05, kod kenarı görüntü yüksekliğinin %10'u). "Kutuyu
  okut"a basıldığı andan kodun kabul edildiği ana kadar geçen süre. 3 ya da 5 denemenin ortancası.

İlaç listesi ölçüme karışmasın diye yüklenmedi; sesli yönlendirme ve bipler kapalıydı.

## Bulgular

1. **CPU yavaşlatması işçiyi (Web Worker) orantılı yavaşlatmadı.** Temel ayarda işçideki çözme süresi
   6x'te, 1x'in yalnızca 1,2-1,8 katı oldu (üç ölçüm: 26,8 → 34; 27,9 → 32,8; 27,8 → 48,7 ms). Ana iş
   parçacığındaki adım ise 24,2 ms'den 148,7 ms'ye çıktı (ilk ölçüm). Yani bu düzenek eski telefonun ana iş
   parçacığını taklit ediyor, çözücüyü tam taklit etmiyor. Telefonda çözücü de yavaşlar.
2. **Ana iş parçacığındaki yükün çoğu JavaScript hesabı değil, video karesinin canvas'a çizilip geri
   okunması.** Node'da ölçülen: kod arama kare başına ~1,5-3 ms (ısınmış), kalite ölçüsü 0,26 ms, gri tona
   çevirme 0,27 ms. Tarayıcıda adım 1x'te 22-30 ms. Her adımda video üç kez çiziliyor: 320 piksellik,
   160 piksellik ve çözücüye giden kare.
3. **Okuma süresi ölçümü gürültülü.** Aynı temel ayar, 6x'te üç ayrı çalıştırmada 656, 511 ve 467 ms verdi.
   Bu yüzden okuma süresinde 1,5 kattan küçük farkları gerçek fark saymadım.
4. **SIMD denenemedi.** Uygulamanın kullandığı zxing-wasm 3.1.8'in wasm dosyasında SIMD komutu yok
   (wabt ile tarandı: 0 adet `v128`/`i8x16`/`i32x4`/`f32x4`). npm'deki en son sürüm de aynı dosya. SIMD'li
   bir derleme için zxing-cpp'yi emscripten ile yeniden derlemek gerekiyor; bu ortamda emscripten kurulamadı.
   SIMD'li derleme ancak başka bir makinede yapılabilir.

## Denenen seçenekler ve karar

| Seçenek | Sürekli döngüde etkisi (6x) | Okuma süresine etkisi | Karar |
|---|---|---|---|
| İlgi bölgesi: kod görünürken hep kodun çevresini çöz | Analiz 5,6 → 7,0 kare/sn, adım p95 336,6 → 217 ms (2. ölçüm) | Fark yok (gürültü içinde) | **Alınmadı.** Bulucu yanlış yeri işaretlerse tam kare hiç çözülmez; bu risk sentetik veriyle ölçülemiyor. |
| İlgi bölgesi: 4 çözmeden 1'i tam kare | Temel ile aynı düzeyde (5,6 kare/sn, p95 359,9 ms) | Fark yok | Alınmadı (fayda yok). Ayar olarak duruyor (`fullEvery`). |
| İlgi bölgesi: tam kare en fazla 1,5 sn'de bir | Analiz 4,6 → 6,4 kare/sn | **Kötüleşti:** 6x'te 467 → 923 ms (5 denemenin en kısası 841 ms) | Geri alındı. |
| Küçültme: tam kare 1280 piksel | Belirgin fark yok (adım p50 131,6 / temel 133) | Fark yok | Alınmadı. Ayar olarak duruyor (`fullMaxW`). Uzaktaki küçük kodu okuma riskini artırır. |
| Küçültme: tam kare 960 piksel | Belirgin fark yok | Fark yok | Alınmadı. |
| Küçültme: yarım kareyi 320'lik kareden çiz | Adım p50 133 → 109,1 ms | Fark yok | **Geri alındı:** bulucu, ekranı dolduran büyük kodu (scene-06) kaçırdı; 12 sahnede 12 yerine 11. |
| Kare atlama: adım yavaşsa aralığı aç | Analiz hızı düştü (tasarım gereği) | Fark yok | Geri alındı. |
| OffscreenCanvas: kesme ve küçültme işçide | Adım biraz kısaldı (1x: 24,2 → 20,9 ms) | Kötüleşti (6x'te okuma 656 → 707 ms; 1x'te işçide çözme 26,8 → 44,2 ms) | Geri alındı. |
| SIMD | Ölçülemedi | Ölçülemedi | Yapılamadı (yukarıda 4. madde). |

**Önce/sonra:** Varsayılan davranış değişmedi; "sonra" sütunu "önce" ile aynı. Kalanlar şunlar:

- geliştirici kipi (ekranda kare/sn ve süreler)
- `perfReport()` ölçüm arayüzü
- iki ayar düğmesi (`fullMaxW`, `fullEvery`)
- ölçüm aracı

Bunlarla aynı ölçüm gerçek telefonda yapılabilir.

## Telefonda ölçmek için

Adresin sonuna `?gelistirici=1` ekle ve tara. Kamera görüntüsünün üstünde şu satır görünür:
"Analiz … kare/sn · adım p50/p95 ms · çözme …/sn". Ayar denemek için tarayıcı konsolunda:
`localStorage.setItem('ilacses.perf', JSON.stringify({ fullEvery: 4 }))`, sonra sayfayı yenile.

## Ham tablolar

### 1. Her seçenek tek başına (3 okuma denemesi)
| Seçenek | CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma ortancası (ms) | Denemeler (ms) |
|---|---|---|---|---|---|---|---|
| Temel (değişiklik yok) | 1x | 10 | 24.2 / 54.8 | 9.4 | 26.8 | 135 | 75, 135, 143 |
| Temel (değişiklik yok) | 4x | 6.7 | 105.4 / 277.2 | 3.9 | 33.3 | 467 | 516, 467, 337 |
| Temel (değişiklik yok) | 6x | 5.1 | 148.7 / 381.1 | 2.8 | 34 | 656 | 723, 435, 656 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 1x | 10 | 22.2 / 39.3 | 10 | 11.1 | 144 | 140, 164, 144 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 4x | 8.8 | 79.3 / 168.3 | 5.7 | 19.6 | 397 | 452, 270, 397 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 6x | 7.3 | 103.7 / 210.5 | 4.3 | 17.8 | 441 | 441, 308, 544 |
| Küçültme: tam kare en fazla 1280 piksel | 1x | 10 | 23.9 / 37.7 | 9.9 | 18.3 | 162 | 162, 136, 192 |
| Küçültme: tam kare en fazla 1280 piksel | 4x | 8.1 | 96.6 / 162.2 | 4.7 | 21.9 | 329 | 329, 284, 508 |
| Küçültme: tam kare en fazla 1280 piksel | 6x | 6.2 | 131 / 263.4 | 3.4 | 33.8 | 457 | 384, 457, 490 |
| Küçültme: tam kare en fazla 960 piksel | 1x | 10 | 26.5 / 42.3 | 10 | 14 | 97 | 134, 71, 97 |
| Küçültme: tam kare en fazla 960 piksel | 4x | 7.7 | 93.2 / 195.2 | 4.5 | 23.8 | 255 | 235, 284, 255 |
| Küçültme: tam kare en fazla 960 piksel | 6x | 6.7 | 124.3 / 235.5 | 3.6 | 25.7 | 538 | 582, 521, 538 |
| Kare atlama: adım yavaşsa aralığı aç | 1x | 8.4 | 33.4 / 60.9 | 8.4 | 29 | 135 | 141, 135, 81 |
| Kare atlama: adım yavaşsa aralığı aç | 4x | 2.8 | 147.7 / 345 | 2.7 | 32.9 | 353 | 389, 353, 265 |
| Kare atlama: adım yavaşsa aralığı aç | 6x | 2.4 | 231.6 / 407.3 | 2.2 | 28.7 | 372 | 372, 326, 517 |
| OffscreenCanvas: kesme ve küçültme işçide | 1x | 10 | 20.9 / 30.3 | 8.7 | 44.2 | 137 | 137, 158, 123 |
| OffscreenCanvas: kesme ve küçültme işçide | 4x | 8.6 | 81.2 / 153.8 | 4.7 | 55.8 | 502 | 789, 501, 502 |
| OffscreenCanvas: kesme ve küçültme işçide | 6x | 6.1 | 134.9 / 258.8 | 3 | 53.8 | 707 | 707, 903, 567 |

### 2. Birleşik seçenekler ve yarım kare (5 okuma denemesi)
| Seçenek | CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma ortancası (ms) | Denemeler (ms) |
|---|---|---|---|---|---|---|---|
| Temel (değişiklik yok) | 1x | 10 | 30.1 / 56.4 | 8.8 | 27.9 | 95 | 92, 190, 154, 87, 95 |
| Temel (değişiklik yok) | 4x | 7 | 96.6 / 252.7 | 3.9 | 33.6 | 345 | 322, 352, 345, 309, 380 |
| Temel (değişiklik yok) | 6x | 5.6 | 133 / 336.6 | 3 | 32.8 | 511 | 452, 524, 511, 531, 428 |
| Küçültme: yarım kare 320'lik kareden | 1x | 10.1 | 30.5 / 57.5 | 8.9 | 27.7 | 131 | 179, 121, 163, 74, 131 |
| Küçültme: yarım kare 320'lik kareden | 4x | 7.5 | 82.4 / 215 | 4.3 | 30.6 | 313 | 380, 238, 313, 277, 378 |
| Küçültme: yarım kare 320'lik kareden | 6x | 6.2 | 109.1 / 286.4 | 3.4 | 27.8 | 468 | 538, 644, 355, 468, 442 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 1x | 10 | 18.1 / 27 | 10 | 10.9 | 130 | 130, 118, 83, 140, 131 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 4x | 8.8 | 74.9 / 139.1 | 5.7 | 19 | 385 | 449, 358, 309, 422, 385 |
| İlgi bölgesi: kod görünürken hep kodun çevresi | 6x | 7 | 108.5 / 217 | 4.3 | 19.4 | 497 | 497, 540, 483, 552, 479 |
| Küçültme: tam kare en fazla 1280 piksel | 1x | 10 | 25.7 / 39.5 | 9.9 | 19.2 | 145 | 170, 95, 186, 145, 131 |
| Küçültme: tam kare en fazla 1280 piksel | 4x | 8 | 90.5 / 177.1 | 4.4 | 27.2 | 301 | 292, 482, 301, 122, 408 |
| Küçültme: tam kare en fazla 1280 piksel | 6x | 6.1 | 131.6 / 259 | 3.2 | 24.8 | 494 | 441, 688, 365, 499, 494 |
| İlgi bölgesi (hep) + 1280 | 1x | 10 | 21.7 / 34.5 | 10 | 11.4 | 138 | 98, 164, 135, 145, 138 |
| İlgi bölgesi (hep) + 1280 | 4x | 9.4 | 73.2 / 119.6 | 6.8 | 17.2 | 376 | 337, 376, 331, 424, 407 |
| İlgi bölgesi (hep) + 1280 | 6x | 8 | 91.1 / 190.9 | 5 | 15.4 | 581 | 581, 532, 717, 521, 645 |
| İlgi bölgesi (hep) + 1280 + yarım kare | 1x | 10 | 18.7 / 29.9 | 10 | 12.3 | 121 | 151, 121, 98, 99, 131 |
| İlgi bölgesi (hep) + 1280 + yarım kare | 4x | 9.5 | 71.4 / 113.4 | 7.3 | 16 | 345 | 360, 249, 284, 435, 345 |
| İlgi bölgesi (hep) + 1280 + yarım kare | 6x | 8.3 | 91.8 / 157.3 | 4.7 | 21.2 | 424 | 363, 401, 559, 424, 477 |

### 3. İlgi bölgesi, 4 çözmeden 1'i tam kare (5 deneme)
| Seçenek | CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma ortancası (ms) | Denemeler (ms) |
|---|---|---|---|---|---|---|---|
| İlgi bölgesi: 4 çözmeden 1'i tam kare | 1x | 10 | 22.9 / 54.5 | 8.8 | 14.1 | 130 | 130, 195, 133, 115, 88 |
| İlgi bölgesi: 4 çözmeden 1'i tam kare | 4x | 7.9 | 87.6 / 217.6 | 4.7 | 23.9 | 368 | 474, 368, 307, 414, 315 |
| İlgi bölgesi: 4 çözmeden 1'i tam kare | 6x | 5.6 | 139.2 / 359.9 | 3.5 | 19.8 | 555 | 461, 627, 547, 621, 555 |
| İlgi bölgesi (4'te 1) + 1280 | 1x | 10 | 20.7 / 37.5 | 10 | 11.4 | 128 | 152, 163, 128, 122, 122 |
| İlgi bölgesi (4'te 1) + 1280 | 4x | 7.8 | 97.7 / 191.4 | 4.7 | 24.2 | 314 | 258, 271, 376, 316, 314 |
| İlgi bölgesi (4'te 1) + 1280 | 6x | 5.9 | 146.8 / 286.9 | 3.3 | 27.9 | 448 | 448, 539, 544, 336, 364 |

### 4. İlgi bölgesi, zamana bağlı tam kare (5 deneme)
| Seçenek | CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma ortancası (ms) | Denemeler (ms) |
|---|---|---|---|---|---|---|---|
| Temel (değişiklik yok) | 1x | 10 | 25.6 / 56.3 | 8.7 | 27.8 | 162 | 162, 196, 167, 141, 143 |
| Temel (değişiklik yok) | 4x | 6.8 | 101.2 / 257.9 | 3.5 | 36.5 | 303 | 282, 303, 349, 283, 418 |
| Temel (değişiklik yok) | 6x | 4.6 | 173.4 / 413.2 | 2.4 | 48.7 | 467 | 372, 474, 467, 420, 527 |
| İlgi bölgesi, tam kare en fazla 1,5 sn'de bir | 1x | 10 | 21.7 / 47.7 | 9.6 | 11.8 | 96 | 140, 85, 77, 96, 216 |
| İlgi bölgesi, tam kare en fazla 1,5 sn'de bir | 4x | 8.1 | 79.5 / 185.3 | 5.2 | 19.7 | 681 | 681, 854, 279, 710, 597 |
| İlgi bölgesi, tam kare en fazla 1,5 sn'de bir | 6x | 6.4 | 122.6 / 314.9 | 4 | 18.8 | 923 | 841, 950, 876, 923, 989 |
| İlgi bölgesi (1,5 sn) + 1280 | 1x | 10 | 18.5 / 32.5 | 10 | 11.4 | 175 | 98, 191, 175, 140, 182 |
| İlgi bölgesi (1,5 sn) + 1280 | 4x | 7.9 | 90.6 / 193 | 4.7 | 24.7 | 669 | 458, 669, 474, 874, 813 |
| İlgi bölgesi (1,5 sn) + 1280 | 6x | 6.9 | 116.9 / 209 | 4 | 19.6 | 728 | 755, 800, 556, 661, 728 |
