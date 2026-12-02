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
