# Teknik rapor

Bu rapordaki her sayı bir ölçümden geliyor ve `python3 tools/teknik_rapor.py` ile ölçüm dosyalarından üretildi.
Ölçülmeyen şeyler sonda ayrıca listelendi. Ölçümlerin hepsi bu bilgisayarda yapıldı: başsız Chrome, sahte kamera,
sentetik görüntüler. Gerçek telefonda ve gerçek kutuyla yapılmış ölçüm yok.

## Testler

| Test | Sonuç | Tarih |
|---|---|---|
| Birim testleri (`node --test test/unit.test.mjs`) | 87 geçti, 1 kaldı | bu raporla birlikte |
| Uçtan uca (`test/e2e.py`, gerçek Chrome) | 186/186 kontrol geçti | 2026-12-12 |
| Sentetik kutu sahneleri: bulucu / çözücü | 12/12 buldu, 12/12 okudu, kodsuz 1 sahnede yanlış alarm 0 | 2026-12-10 |
| Erişilebilirlik denetimi (WCAG 2.1 AA, `test/a11y_audit.py`) | 92/92 ekran-ayar birleşimi temiz | 2026-12-12 |

## Görüntü kalitesi uyarıları

128 sentetik görüntüde zxing'in okuyup okuyamadığına göre seçilen eşikler (ayrıntı: `docs/kalite-kalibrasyon.md`):

| Ölçü | Eşik | Dengeli doğruluk | Okunamayanı yakalama | Okunanı geçirme |
|---|---|---|---|---|
| Bulanıklık (Laplasyen / varyans) | 0,447 | %91 | %94 | %87 |
| Karanlık (ortalama parlaklık) | ayırma 0,052, uygulamada 0,18 | %100 | %100 | %100 |
| Parlama (doymuş piksel oranı) | 0,014 | %100 | %100 | %100 |

Ham Laplasyen varyansı ölçüsünün dengeli doğruluğu %94 çıktı, ama karekodsuz keskin yazıyı bulanık sayıyordu; bu yüzden oran seçildi.
Bozulmasız 12 görüntüde yanlış alarm: 0. Gerçekçi 13 sahnede kötü sayılan: 0.

Uçtan uca: kamera sırayla karanlık, parlamalı ve bulanık kutu gösterdi (6'şar sn). Uyarının duyulduğu an, taramanın başından:

| Uyarı | Süre |
|---|---|
| karanlık (sesli kip) | 1,9 sn |
| parlama (sesli kip) | 7,1 sn |
| bulanıklık (sesli kip) | 13,2 sn |
| karanlık (ekran okuyucu kipi) | 1,8 sn |
| parlama (ekran okuyucu kipi) | 7,0 sn |
| bulanıklık (ekran okuyucu kipi) | 13,1 sn |

## Performans

Temel ayar (varsayılan), her çalıştırma ayrı satır. Kamera 1920x1080; "adım" ana iş parçacığında bir analiz turu;
"okuma" düğmeye basıştan küçük bir karekodun kabulüne kadar (ortanca). Ayrıntı ve denenen seçenekler: `docs/performans.md`.

| CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma (ms) |
|---|---|---|---|---|---|
| 1x | 10 | 24,2 / 54,8 | 9,4 | 26,8 | 135 |
| 1x | 10 | 30,1 / 56,4 | 8,8 | 27,9 | 95 |
| 1x | 10 | 25,6 / 56,3 | 8,7 | 27,8 | 162 |
| 4x | 6,7 | 105,4 / 277,2 | 3,9 | 33,3 | 467 |
| 4x | 7 | 96,6 / 252,7 | 3,9 | 33,6 | 345 |
| 4x | 6,8 | 101,2 / 257,9 | 3,5 | 36,5 | 303 |
| 6x | 5,1 | 148,7 / 381,1 | 2,8 | 34 | 656 |
| 6x | 5,6 | 133 / 336,6 | 3 | 32,8 | 511 |
| 6x | 4,6 | 173,4 / 413,2 | 2,4 | 48,7 | 467 |

Denenen beş seçenekten hiçbiri okuma süresini ölçüm gürültüsünün ötesinde kısaltmadı; varsayılanlar değişmedi.
CDP yavaşlatması ana iş parçacığını yavaşlatıyor, çözücü işçiyi orantılı yavaşlatmıyor. SIMD denenemedi
(zxing wasm dosyasında SIMD komutu yok, bu ortamda yeniden derlenemedi).

## OCR yedeği

Bu bilgisayarda Node ile (Intel(R) Xeon(R) Processor @ 2.80GHz, Node v22.23.5), kodlar örtülerek, her görüntü 3 kez. Tesseract'ın yüklenmesi: 346 ms.

| Görüntü | Okuma süreleri (ms) | Bulunan tarih | Güven | Karar |
|---|---|---|---|---|
| barkod-skt | 274, 203, 193 | 2028-04-30 | high | bildir |
| karekod-uyusmaz | 284, 281, 266 | 2027-05-31 | high | uyari |
| karekod-bulanik-yazi | 476, 606, 554 | yok | - | sessiz |

Tarayıcıda (uçtan uca, başsız Chrome): fotoğraf seçildikten sonra yazıdaki tarihin söylenmesine kadar geçen süre, Tesseract'ın o oturumdaki ilk yüklenmesi dahil: sesli kip 1,7 sn; ekran okuyucu kipi 1,6 sn.

## Uygulamanın kendi sesi

Bilgisayardaki tarayıcıda (telefon değil): ilk ses ortanca 490 ms, gerçek zaman çarpanı 0,251 (1 saniyelik ses 251 ms'de üretiliyor). Model önbellekten 3,1 sn'de açılıyor.

Anlaşılırlık: metin sese çevrilip bir konuşma tanıyıcıyla (Whisper large-v3-turbo, bu bilgisayarda) yeniden yazıya döküldü. Uygulamanın sesi 1.11.0'da aynı sesin yeniden eğitilmiş sürümüne geçti; tablo iki sesi aynı metinle, aynı konuşma hızında, ikişer koşuda karşılaştırıyor (yanlış duyulan kelime oranı).

| Metin kümesi | Kelime | Önceki ses | Uygulamadaki ses |
|---|---|---|---|
| Sayı, tarih, saat, doz | 736 | %1,36 ve %1,36 | %0,68 ve %0,54 |
| Uygulamanın söylediği cümleler | 957 | %2,09 ve %2,40 | %1,04 ve %1,46 |
| İlaç adı, etken madde, arayüz metni (638 metnin üçte biri) | 1.111 | %10,53 ve %10,35 | %8,73 ve %8,37 |

## Güvenlik

Parolalı yedek: PBKDF2-SHA-256 600.000 tekrar ile şifreleme süresi, 5 deneme: 530, 474, 490, 351, 299 ms (bu bilgisayar).

| Uçtan uca kontrol | Sonuç |
|---|---|
| kasa: eski düz kayıtlar kayıpsız taşınır | geçti |
| kasa: düz metin silindi, kayıtlar şifreli | geçti |
| CSP: hiçbir sayfada ve akışta ihlal yok (satır içi betik/stil yok) | geçti |
| veri telefondan çıkmaz: başka hiçbir sunucuya istek yok | geçti |

## Veri

TİTCK listesi 2026-12-04: 23111 ilaç, 22599 tanesinde geçerli ATC kodu (4. ya da 5. düzey). Ayrıntı: `docs/eczaci-kontrol.md`.

## Ölçülmeyenler

- Gerçek telefonda kare/sn, okuma süresi, pil tüketimi.
- Gerçek ilaç kutularında okuma başarısı, kalite uyarılarının yanlış alarm oranı, OCR doğruluğu.
- Görme engelli kullanıcılarla görev süresi ve başarı.
- TalkBack ve VoiceOver ile gerçek cihazda üç WCAG ölçütü (1.3.2, 4.1.2, 4.1.3).
- GitHub Actions iş akışının GitHub sunucularında çalışması (TİTCK'ye erişim).
- PBKDF2'nin telefonda süresi.
- Kendi sesin telefonda üretim hızı ve gerçek dinleyicilerle anlaşılırlığı (yukarıdaki ölçüm bir konuşma tanıyıcıyla yapıldı).
