# Görüntü kalitesi kalibrasyonu

Bu dosya `node tools/kalibre_kalite.mjs` ile üretildi. Sayıların hepsi sentetik görüntülerde ölçüldü; gerçek
telefon kamerasında doğrulanmadı.

Yöntem: `tools/make_quality_set.py` dört farklı kutu sahnesi üretir (kod ortada, kenar uzunluğu görüntü
yüksekliğinin %20-34'ü). Her sahneye üç bozulma kademeli uygulanır. Her görüntüde iki şey ölçülür:
uygulamanın yönlendirme için kullandığı 320 piksellik gri karede kalite ölçüleri ve zxing-wasm'ın
(uygulamadaki ayarlarla) 1280x720 görüntüde karekodu okuyup okuyamadığı. Her bozulma için "okunamıyor"
durumunu en iyi ayıran eşik, dengeli doğruluğa göre seçildi.

## Seçilen eşikler

| Ölçü | Ayırma eşiği (ölçülen) | Dengeli doğruluk | Okunamayanı yakalama | Okunanı geçirme | Uygulamadaki giriş / çıkış |
|---|---|---|---|---|---|
| Laplasyen varyansı / gri varyans (bulanıklık) | 0.447 | %91 | %94 | %87 | 0.447 / 0.581 |
| Ortalama parlaklık (karanlık) | 0.052 | %100 | %100 | %100 | 0.18 / 0.23 |
| Doymuş piksel oranı (parlama) | 0.014 | %100 | %100 | %100 | 0.014 / 0.009 |

Karşılaştırma: ham Laplasyen varyansı tek başına kullanılsaydı en iyi eşik 1952.5, dengeli doğruluk
%94 olurdu; ama karekodsuz, keskin yazılı yüzeyi (scene-nocode) bulanık sayıyordu. Bu yüzden oran seçildi.

Karanlık için giriş eşiği 0.18: ölçülen ayırma eşiği 0.052, alt sınır 0.18
(gerekçe docs/kararlar.md'de). Bulanıklık, bölgede yapı yoksa (gri değer standart sapması < 12)
ve karanlık uyarısı etkinken ölçülmez.

## Yanlış alarm denetimi

Bozulmasız 12 görüntüde kötü sayılan: 0.

Gerçekçi sahneler (test/fixtures/scenes, JPEG, gürültülü):

| Sahne | Sahnedeki bulanıklık / ışık | Laplasyen oranı | Parlaklık | Doymuş oran | Kalite kararı |
|---|---|---|---|---|---|
| scene-00.jpg | 0 / 1 | 1.863 | 0.713 | 0 | iyi |
| scene-01.jpg | 0 / 1 | 3.144 | 0.728 | 0 | iyi |
| scene-02.jpg | 0 / 1 | 2.432 | 0.726 | 0 | iyi |
| scene-03.jpg | 0 / 1 | 4.488 | 0.731 | 0 | iyi |
| scene-04.jpg | 0 / 1 | 3.927 | 0.726 | 0 | iyi |
| scene-05.jpg | 0 / 1 | 5.724 | 0.743 | 0 | iyi |
| scene-06.jpg | 0 / 1 | 0.678 | 0.66 | 0 | iyi |
| scene-07.jpg | 2.5 / 1 | 0.904 | 0.745 | 0 | iyi |
| scene-08.jpg | 0 / 0.35 | 3.019 | 0.271 | 0 | iyi |
| scene-09.jpg | 0 / 1 | 2.396 | 0.719 | 0 | iyi |
| scene-10.jpg | 0.8 / 0.8 | 2.472 | 0.585 | 0 | iyi |
| scene-11.jpg | 0 / 1 | 9.165 | 0.729 | 0 | iyi |
| scene-nocode.jpg | 0 / 1 | 1.027 | 0.911 | 0 | iyi |

## Ölçümler

### Bulanıklık (Gauss sigma, 1280x720 piksel)
| Görüntü | Bozulma | lapNorm | zxing okudu mu |
|---|---|---|---|
| b0-bulanik-0.png | 0 | 1.592 | evet |
| b0-bulanik-0.5.png | 0.5 | 1.526 | evet |
| b0-bulanik-1.png | 1 | 1.356 | evet |
| b0-bulanik-1.5.png | 1.5 | 1.128 | evet |
| b0-bulanik-2.png | 2 | 0.893 | evet |
| b0-bulanik-2.5.png | 2.5 | 0.67 | evet |
| b0-bulanik-3.png | 3 | 0.487 | evet |
| b0-bulanik-3.5.png | 3.5 | 0.342 | evet |
| b0-bulanik-4.png | 4 | 0.241 | hayır |
| b0-bulanik-5.png | 5 | 0.183 | hayır |
| b0-bulanik-6.png | 6 | 0.197 | hayır |
| b0-bulanik-8.png | 8 | 0.06 | hayır |
| b1-bulanik-0.png | 0 | 2.817 | evet |
| b1-bulanik-0.5.png | 0.5 | 2.684 | evet |
| b1-bulanik-1.png | 1 | 2.325 | evet |
| b1-bulanik-1.5.png | 1.5 | 1.829 | evet |
| b1-bulanik-2.png | 2 | 1.347 | evet |
| b1-bulanik-2.5.png | 2.5 | 0.945 | evet |
| b1-bulanik-3.png | 3 | 0.63 | evet |
| b1-bulanik-3.5.png | 3.5 | 0.409 | hayır |
| b1-bulanik-4.png | 4 | 0.426 | hayır |
| b1-bulanik-5.png | 5 | 0.198 | hayır |
| b1-bulanik-6.png | 6 | 0.1 | hayır |
| b1-bulanik-8.png | 8 | 0.015 | hayır |
| b2-bulanik-0.png | 0 | 1.374 | evet |
| b2-bulanik-0.5.png | 0.5 | 1.317 | evet |
| b2-bulanik-1.png | 1 | 1.168 | evet |
| b2-bulanik-1.5.png | 1.5 | 0.977 | evet |
| b2-bulanik-2.png | 2 | 0.792 | evet |
| b2-bulanik-2.5.png | 2.5 | 0.618 | evet |
| b2-bulanik-3.png | 3 | 0.468 | evet |
| b2-bulanik-3.5.png | 3.5 | 0.279 | evet |
| b2-bulanik-4.png | 4 | 0.247 | evet |
| b2-bulanik-5.png | 5 | 0.154 | evet |
| b2-bulanik-6.png | 6 | 0.05 | hayır |
| b2-bulanik-8.png | 8 | 0.043 | hayır |
| b3-bulanik-0.png | 0 | 3.155 | evet |
| b3-bulanik-0.5.png | 0.5 | 2.982 | evet |
| b3-bulanik-1.png | 1 | 2.5 | evet |
| b3-bulanik-1.5.png | 1.5 | 1.875 | evet |
| b3-bulanik-2.png | 2 | 1.287 | evet |
| b3-bulanik-2.5.png | 2.5 | 0.819 | evet |
| b3-bulanik-3.png | 3 | 0.511 | hayır |
| b3-bulanik-3.5.png | 3.5 | 0.411 | hayır |
| b3-bulanik-4.png | 4 | 0.265 | hayır |
| b3-bulanik-5.png | 5 | 0.062 | hayır |
| b3-bulanik-6.png | 6 | 0.035 | hayır |
| b3-bulanik-8.png | 8 | 0.015 | hayır |

### Karanlık (parlaklık çarpanı)
| Görüntü | Bozulma | brightness | zxing okudu mu |
|---|---|---|---|
| b0-karanlik-1.png | 1 | 0.83 | evet |
| b0-karanlik-0.7.png | 0.7 | 0.581 | evet |
| b0-karanlik-0.5.png | 0.5 | 0.414 | evet |
| b0-karanlik-0.35.png | 0.35 | 0.289 | evet |
| b0-karanlik-0.25.png | 0.25 | 0.206 | evet |
| b0-karanlik-0.18.png | 0.18 | 0.148 | evet |
| b0-karanlik-0.12.png | 0.12 | 0.098 | evet |
| b0-karanlik-0.08.png | 0.08 | 0.065 | evet |
| b0-karanlik-0.05.png | 0.05 | 0.04 | hayır |
| b0-karanlik-0.03.png | 0.03 | 0.024 | hayır |
| b1-karanlik-1.png | 1 | 0.862 | evet |
| b1-karanlik-0.7.png | 0.7 | 0.603 | evet |
| b1-karanlik-0.5.png | 0.5 | 0.43 | evet |
| b1-karanlik-0.35.png | 0.35 | 0.301 | evet |
| b1-karanlik-0.25.png | 0.25 | 0.214 | evet |
| b1-karanlik-0.18.png | 0.18 | 0.154 | evet |
| b1-karanlik-0.12.png | 0.12 | 0.102 | evet |
| b1-karanlik-0.08.png | 0.08 | 0.067 | evet |
| b1-karanlik-0.05.png | 0.05 | 0.042 | hayır |
| b1-karanlik-0.03.png | 0.03 | 0.024 | hayır |
| b2-karanlik-1.png | 1 | 0.811 | evet |
| b2-karanlik-0.7.png | 0.7 | 0.567 | evet |
| b2-karanlik-0.5.png | 0.5 | 0.405 | evet |
| b2-karanlik-0.35.png | 0.35 | 0.283 | evet |
| b2-karanlik-0.25.png | 0.25 | 0.201 | evet |
| b2-karanlik-0.18.png | 0.18 | 0.145 | evet |
| b2-karanlik-0.12.png | 0.12 | 0.096 | evet |
| b2-karanlik-0.08.png | 0.08 | 0.063 | evet |
| b2-karanlik-0.05.png | 0.05 | 0.039 | hayır |
| b2-karanlik-0.03.png | 0.03 | 0.023 | hayır |
| b3-karanlik-1.png | 1 | 0.831 | evet |
| b3-karanlik-0.7.png | 0.7 | 0.581 | evet |
| b3-karanlik-0.5.png | 0.5 | 0.414 | evet |
| b3-karanlik-0.35.png | 0.35 | 0.29 | evet |
| b3-karanlik-0.25.png | 0.25 | 0.206 | evet |
| b3-karanlik-0.18.png | 0.18 | 0.148 | evet |
| b3-karanlik-0.12.png | 0.12 | 0.098 | evet |
| b3-karanlik-0.08.png | 0.08 | 0.065 | evet |
| b3-karanlik-0.05.png | 0.05 | 0.04 | hayır |
| b3-karanlik-0.03.png | 0.03 | 0.023 | hayır |

### Parlama (kodun kapanan alan oranı)
| Görüntü | Bozulma | glare | zxing okudu mu |
|---|---|---|---|
| b0-parlama-0.png | 0 | 0 | evet |
| b0-parlama-0.05.png | 0.05 | 0.01 | evet |
| b0-parlama-0.1.png | 0.1 | 0.021 | hayır |
| b0-parlama-0.15.png | 0.15 | 0.031 | hayır |
| b0-parlama-0.2.png | 0.2 | 0.043 | hayır |
| b0-parlama-0.3.png | 0.3 | 0.045 | hayır |
| b0-parlama-0.4.png | 0.4 | 0.263 | hayır |
| b0-parlama-0.5.png | 0.5 | 0.077 | hayır |
| b0-parlama-0.65.png | 0.65 | 0.103 | hayır |
| b0-parlama-0.8.png | 0.8 | 0.126 | hayır |
| b1-parlama-0.png | 0 | 0 | evet |
| b1-parlama-0.05.png | 0.05 | 0.012 | evet |
| b1-parlama-0.1.png | 0.1 | 0.022 | hayır |
| b1-parlama-0.15.png | 0.15 | 0.033 | hayır |
| b1-parlama-0.2.png | 0.2 | 0.045 | hayır |
| b1-parlama-0.3.png | 0.3 | 0.03 | hayır |
| b1-parlama-0.4.png | 0.4 | 0.041 | hayır |
| b1-parlama-0.5.png | 0.5 | 0.054 | hayır |
| b1-parlama-0.65.png | 0.65 | 0.073 | hayır |
| b1-parlama-0.8.png | 0.8 | 0.092 | hayır |
| b2-parlama-0.png | 0 | 0 | evet |
| b2-parlama-0.05.png | 0.05 | 0.011 | evet |
| b2-parlama-0.1.png | 0.1 | 0.017 | hayır |
| b2-parlama-0.15.png | 0.15 | 0.026 | hayır |
| b2-parlama-0.2.png | 0.2 | 0.046 | hayır |
| b2-parlama-0.3.png | 0.3 | 0.056 | hayır |
| b2-parlama-0.4.png | 0.4 | 0.075 | hayır |
| b2-parlama-0.5.png | 0.5 | 0.096 | hayır |
| b2-parlama-0.65.png | 0.65 | 0.129 | hayır |
| b2-parlama-0.8.png | 0.8 | 0.156 | hayır |
| b3-parlama-0.png | 0 | 0 | evet |
| b3-parlama-0.05.png | 0.05 | 0.009 | evet |
| b3-parlama-0.1.png | 0.1 | 0.019 | hayır |
| b3-parlama-0.15.png | 0.15 | 0.028 | hayır |
| b3-parlama-0.2.png | 0.2 | 0.037 | hayır |
| b3-parlama-0.3.png | 0.3 | 0.019 | hayır |
| b3-parlama-0.4.png | 0.4 | 0.026 | hayır |
| b3-parlama-0.5.png | 0.5 | 0.033 | hayır |
| b3-parlama-0.65.png | 0.65 | 0.044 | hayır |
| b3-parlama-0.8.png | 0.8 | 0.054 | hayır |
