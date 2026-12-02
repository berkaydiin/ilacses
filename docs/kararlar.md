# Kararlar

Soru sormadan ilerlemem gereken yerlerde seçtiğim varsayılanlar ve gerekçeleri. "Gözden geçir" işaretli
olanlar, senin bakıp onaylaman ya da değiştirmen gereken kararlar.

## 1. Görüntü kalitesi

**1.1 Bulanıklık ölçüsü: Laplasyen varyansının gri değer varyansına oranı.** Ham Laplasyen varyansı da
denendi. Sentetik sette dengeli doğruluğu daha yüksekti, ama karekodsuz ve keskin yazılı yüzeyi
(test/fixtures/scenes/scene-nocode.jpg) bulanık sayıyordu. Kullanıcı kutunun yazılı yüzünü tutarken "görüntü
bulanık" demek yanlış yönlendirme olur. Oran bu yanlış alarmı vermiyor. Ölçümler docs/kalite-kalibrasyon.md'de.

**1.2 "En az 4 saniye bekleme"yi şöyle yorumladım:** iki kalite uyarısı arasında en az 4 sn geçer. Aynı uyarı
10 sn dolmadan tekrarlanmaz. Kamera açıldıktan sonraki ilk 1,5 sn hiç kalite uyarısı yok, böylece "Kamera açık"
cümlesi duyulur. Histerezis ayrıca var: sorun art arda 5 karede (~0,5 sn) görülünce etkinleşir, 8 karede
(~0,8 sn) iyi kalınca kalkar. Giriş ve çıkış eşikleri farklı. **Gözden geçir:** 4 sn'yi "sorun 4 sn sürmeden
uyarma" diye kastettiysen bu farklı bir davranış; config'te `minGapMs` ve `enterFrames` ile ayarlanır.

**1.3 Karanlık eşiği kalibrasyondan yüksek tutuldu (gözden geçir).** zxing sentetik görüntülerde parlaklık
0,052'ye kadar okuyabiliyor. Uygulama ise 0,18'in altında uyarıyor. Bu, önceki sürümün eşiği ve fenerin
kendiliğinden açıldığı nokta. Gerekçe: gerçek kamerada karanlık, sentetik görüntüde olmayan şeyler getirir
(uzun pozlama, titreme, gürültü). 0,052'de uyarmak, kullanıcıya ışığı açmayı çok geç söylemek olur. Bu
kararın sonucu olarak karanlık uyarısı, kod sentetik olarak okunabilecekken de gelebilir.

**1.4 Parlama eşiği çok hassas çıktı (gözden geçir, telefonda dene).** Kalibrasyon, kodun çevresindeki
doymuş piksel oranı %1,4'ü geçince uyarmayı seçti. Sentetik sette bu ayrım kusursuz, çünkü doymuş pikseli
yalnızca parlama lekesi üretiyor. Gerçek telefonda parlak beyaz kutu, kamera aşırı pozlandığında da doymuş
piksel verebilir. Yanlış alarm verirse `node tools/kalibre_kalite.mjs` sonrasında `glare.enter` elle
yükseltilmeli ya da gerçek fotoğraflarla yeniden kalibre edilmeli.

**1.5 Kalite uyarısı ile yön tarifi çakışırsa yön kazanır.** Kod kenardaysa "sola kaydır" demek daha
işe yarar. Kalite uyarısı yalnızca kod görünmüyorken, karanlıkken ya da kod ortadayken ama okunamıyorken
söylenir.

**1.6 Sentetik kodlarda beyaz modüller karton renginde.** İlk denemede 255 beyaz kullanılmıştı; bu,
parlama olmayan görüntüde %15 doymuş piksel gösterdi. Basılı kodda beyaz, kartonun rengidir.

**1.7 Eşik dosyası elle yazılmıyor.** `js/quality-config.js`, `tools/kalibre_kalite.mjs` tarafından
üretiliyor. Elle değişiklik bir sonraki kalibrasyonda kaybolur. Kalibrasyon dışı ürün kararları
(karanlık alt sınırı 0,18, bekleme süreleri) aracın içinde, gerekçeleriyle yazılı.

## 2. Performans

**2.1 Varsayılan davranış değişmedi (gözden geçir).** Beş seçenek ve birleşimleri ölçüldü (docs/performans.md).
Hiçbiri, karekodun okunma süresini ölçüm gürültüsünün ötesinde kısaltmadı. Aynı ayar üç ayrı çalıştırmada
6x'te 467-656 ms arası verdi. "Fayda sağlamayanı geri al" kuralına uyarak varsayılanları eski haliyle
bıraktım. Fayda sağlamayan kod yollarını (OffscreenCanvas, kare atlama, yarım kare, zamana bağlı tam kare)
sildim.

**2.2 "Hep ilgi bölgesi" seçeneği, sürekli döngüyü hızlandırdığı halde alınmadı.** 6x'te analiz hızı
5,6'dan 7,0 kare/sn'ye çıktı, okuma süresi değişmedi. Ama bu seçenekte bulucu kod sandığı bir yere
kilitlenirse tam kare hiç çözülmüyor. Gerçek kutularda bulucunun yanlış alarm oranını bilmiyoruz, sentetik
sahnelerde de ölçemiyoruz. Telefonda `?gelistirici=1` ile `fullEvery` büyütülerek denenebilir.

**2.3 CPU yavaşlatması ana iş parçacığını taklit ediyor, çözücü işçiyi tam etmiyor.** Bu, ölçümün eski
telefonu tam yansıtmadığı anlamına geliyor. Telefonda ölçmek şart (telefonda yapılacaklar listesinde).

**2.4 SIMD yapılamadı.** zxing-wasm'ın hazır wasm'ında SIMD yok. Yeniden derlemek için gereken emscripten bu
ortamda kurulamadı (pip ve ağ izinleri). İş atlanmadı ama bu madde yapılamadı; ayrıntı docs/performans.md'de.

**2.5 Geliştirici kipi oturumluk.** `?gelistirici=1` bir kez açılınca o sekme kapanana kadar sürüyor
(sessionStorage). Kalıcı bir ayar eklemedim; sıradan kullanıcı yanlışlıkla açmasın.
