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

## 3. Çevrimdışı çalışma ve TİTCK listesi

**3.1 Yeni sürüm artık kendiliğinden devreye girmiyor.** Önceden yeni service worker kurulur kurulmaz
etkinleşiyordu (`skipWaiting`). Şimdi bekliyor. Uygulama kullanıcıya hem ekranda hem sesle ya da ekran
okuyucuyla "yeni sürüm hazır" diyor. Kullanıcı "Şimdi güncelle"ye basınca etkinleşip sayfa yenileniyor.
Gerekçe: Bir görme engelli kullanıcının ekranı, örneğin dolabını dinlerken habersizce yenilenmemeli.
Tarama sırasında haber verilmiyor; tarama bitince veriliyor.

**3.2 Önbellek sürümü elle yazılmıyor.** `tools/sw_surum.py`, önbelleğe alınan her dosyanın SHA-256
özetinden ve uygulama sürümünden bir önbellek adı üretiyor. Birim testi, damga eskiyse kalıyor. Böylece bir
dosya değişip sürüm artırılmazsa, kullanıcılarda eski dosyanın kalması mümkün olmuyor. Uygulama sürümü
1.9.0 yapıldı.

**3.3 Güncelleme bildirimindeki şerit artık `role="alert"` değil.** Haber her iki kipte de konuşma
sınıfından (`speaker.say`) gidiyor. Ekran okuyucu kipinde bu zaten bir aria-live bölgesi. Şerit ayrıca
alert olsaydı ekran okuyucu aynı cümleyi iki kez okurdu.

**3.4 İş akışı haftada bir, pazartesi 09:17'de çalışıyor (gözden geçir).** TİTCK listeyi haftalık
yayımlıyor. Sayfada son liste 27.11.2026 tarihli, bir önceki 20.11.2026; ikisi de cuma.

**3.5 Doğrulama kuralları (gözden geçir):**
- en az 15.000 ilaç;
- önceki sürüme göre sayı en fazla %10 değişebilir;
- geçersiz barkodlu satır en fazla %5;
- etkin maddesi dolu ürün oranı en az %90;
- adı boş ürün olmamalı;
- liste önceki sürümden eski olmamalı;
- 1969-1994 arası ruhsatlı, askıda olmayan 9 kontrol ürününden en az 7'si listede olmalı.

Eşikler sezgisel. Gerçek bir haftalık değişimin %10'u aşması (toplu ruhsat iptali gibi) yanlış alarm
verir. O durumda issue açılır, yayın durur ve sen bakıp elle onaylarsın.

**3.6 İş akışını GitHub'da çalıştırmadım.** Yerel testler var: indirme bağlantısını seçme, doğrulama, yazma,
sürümleme, hata durumunda hiçbir dosyaya dokunmama, iş akışı dosyasının yapısı. Ama GitHub'ın sunucularının
titck.gov.tr'ye erişip erişemediğini bilmiyoruz. TİTCK yurt dışı IP'leri ya da otomatik istekleri
engelliyorsa iş akışı her hafta issue açar. İlk denemeyi Actions sekmesinden "kuru" seçeneğiyle elle
çalıştırman gerekiyor. actionlint ile denetlemeyi denedim; GitHub'dan çalıştırılabilir dosya indirmek izin
sisteminde reddedildi. Yerine YAML yapısını Python'la denetleyen bir test yazdım.

**3.7 Listeyi kim yayımlıyor?** Doğrulama geçerse iş akışı `github-actions[bot]` adıyla main dalına
commit atıyor. Pages, sitenin main dalından yayımlandığı için yeni liste kendiliğinden yayına çıkmalı.
Bunu da gerçekte denemedim.

## 4. OCR yedeği (kutunun yazısından tarih)

**4.1 OCR varsayılan olarak açık (gözden geçir).** Görüntü telefondan çıkmıyor, bütün dosyalar sitenin
kendisinden geliyor. İlk kullanımda yaklaşık 6 MB indiriliyor (çekirdek 2,9 MB + karakter verisi 2,9 MB +
kütüphane). Telefon "veri tasarrufu" kipindeyse ve dosyalar daha önce inmemişse OCR hiç başlamıyor.
Ayarlardan kapatılabiliyor. Bunu açık bıraktım, çünkü karekoddaki tarihle kutudaki yazının çelişmesi
güvenlik açısından önemli bir uyarı.

**4.2 OCR her okumadan sonra arka planda çalışıyor, sonucu bekletmiyor.** İlaç adı ve karekoddaki tarih
hemen söyleniyor. OCR sonucu geldiğinde yalnızca şu iki durumda ikinci bir cümle söyleniyor:
- karekodda tarih yoksa;
- yazıdaki tarih karekodla çelişiyorsa.

Bu arada başka bir kutu okutulduysa ya da sonuç ekranından çıkıldıysa OCR sonucu atılıyor. Sürekli tarama
kipinde de, bir sonraki kutuya geçilince düşüyor (gözden geçir: sürekli kipte uyuşmazlık uyarısı
kaçabilir).

**4.3 "Düşük güven" tanımı:**
- yazıda SKT, EXP, "Son Kullanma" gibi bir etiket bulunmalı;
- tarihi oluşturan kelimelerin Tesseract güveni 70'in altında olmamalı;
- birbirinden farklı iki SKT olmamalı.

Bunlardan biri tutmazsa hiçbir şey söylenmiyor. 70 değeri sentetik görüntülerde seçildi: net yazıda
kelime güveni 91-97, bulanık yazıda Tesseract hiç metin döndürmedi. Gerçek kutularla kalibre edilmedi.

**4.4 Okunan kodların üstü OCR'den önce beyazla örtülüyor.** Örtülmeden denendiğinde çizgili barkodun
yanındaki "SKT: 04/2028" satırı, Tesseract'ın hiçbir sayfa düzeni kipinde (3, 6, 11) okunamadı. Örtülünce
güven 91-92 ile okundu.

**4.5 Yalnızca İngilizce karakter verisi kullanılıyor.** SKT/EXP etiketleri ve rakamlar ASCII. Türkçe veri
paketi 15 MB'tan büyük, indirme yükünü ikiye katlardı. Ay adları (NİS, ŞUB) normalize edilerek tanınıyor.
Ancak Tesseract "İ" ve "Ş" harflerini İngilizce veriyle yanlış okuyabilir. "NİS 2028" gibi ay adlı
tarihler telefonda denenmeli.

**4.6 Yazıdaki tarih geçmişse ve karekodda tarih yoksa** "süresi dolmuş görünüyor, kare kodu okut ya da
eczacına sor" deniyor. Kesin bir "kullanma" denmiyor, çünkü kaynak OCR.

## 5. Benzer etkili ilaç (ATC 4. düzey)

**5.1 Varsayılan olarak kapalı, ayar metninde "eczacı kontrolünden geçmedi" yazıyor.** docs/eczaci-kontrol.md
bir eczacı tarafından onaylanmadan açılmamalı.

**5.2 Bozuk ATC kodları düzeltilmedi.** TİTCK listesinde 4. ya da 5. düzey biçimine uymayan 402 ham kod
var. Örnekler: "B05D", "R05X" (3. düzey), "DO3AX" (sıfır yerine O harfi gibi duruyor), "V03AB17, V04CG05"
(iki kod). Bunlar boş sayıldı ve bu ürünler uyarıya hiç girmiyor. O'yu sıfıra çevirmek kolaydı, ama
"kural uydurma" ilkesine aykırı olurdu.

**5.3 Aynı 5. düzey kodlu ama etken madde adı farklı yazılmış ürünler** (ör. listede hem "metoprolol
süksinat" hem "metaprolol süksinat" yazımı var) "aynı etken madde" uyarısını değil, "benzer etkili"
uyarısını alıyor. ATC 5. düzeyin aynı madde olduğunu söylemek yeni bir kural olurdu; yapmadım. Eczacı
raporundaki 3. soru bununla ilgili.

**5.4 Grup adı söylenmiyor.** WHO'nun ATC grup adları (ör. "beta blokerler, seçici") TİTCK listesinde
yok. Ezberden yazmak uydurma sayılırdı. Konuşmada yalnızca "aynı alt grupta", ekranda ise kod (C07AB)
var.

**5.5 Liste biçimi değişti (ATC sütunu eklendi).** Mevcut kullanıcıların telefonundaki liste, sürüm aynı
(2026-11-27) olsa bile bir kez yeniden yükleniyor (`BUNDLE_FORMAT`). İlk açılışta yaklaşık 2,5 MB yeniden
iniyor. Dolaptaki eski kayıtlara ATC kodu listeden ekleniyor.

**5.6 Eczacı raporu veriyle birlikte güncelleniyor.** Haftalık iş akışı yeni liste geldiğinde raporu da
yeniden üretiyor. Ama eczacının işaretlediği "uyarı uygun mu?" sütunu her üretimde boşalıyor. Onay
alındıktan sonra o liste ayrı bir dosyaya (ör. data/atc-onay.json) taşınmalı. Bunu yapmadım, çünkü henüz
bir onay yok.

## 6. Güvenlik

**6.1 Şifrelenenler: dolap, doz kayıtları ve okutma geçmişi. Ayarlar şifrelenmedi (gözden geçir).**
Ayarlar, kasa açılmadan önce lazım (hangi kipte konuşulacağı). "Görmeden kullanım" seçimi düz metinde
kalıyor. Gerekçe ve risk docs/tehdit-modeli.md'de (T1, T2).

**6.2 Şifrelemenin sınırı açıkça yazıldı.** Anahtar dışarı aktarılamıyor ama aynı tarayıcı profilinde
duruyor. Telefonu açık ele geçiren biri ya da profili bütünüyle kopyalayan kararlı biri veriyi
görebilir. Uygulama içi PIN eklemedim; her açılışta parola yazmak görme engelli kullanıcı için ağır bir
yük. WebAuthn (parmak izi) ile isteğe bağlı kilit bir sonraki adım olabilir.

**6.3 Kayıpsız taşıma sırası:** şifreli yaz → geri oku → çöz → birebir karşılaştır → ancak o zaman düz
metni sil. Herhangi bir adım başarısız olursa düz metin yerinde kalıyor ve uygulama o açılışta düz metinle
çalışıyor. Çözülemeyen şifreli kayıt silinmiyor, `bozuk:` önekiyle kenara alınıyor. Bunu geri getiren bir
arayüz yok.

**6.4 Yazmalar eşzamansız.** Dolap bellekte tutuluyor, her değişiklik sırayla şifrelenip yazılıyor
(milisaniyeler). "Aldım"a basıp sekmeyi o milisaniyeler içinde kapatmak, son değişikliği kaybettirebilir.
Önceki sürümde localStorage'a anında yazılıyordu. Risk küçük ama sıfır değil.

**6.5 Yedek artık parolasız üretilmiyor.** Parola en az 8 karakter, PBKDF2-SHA-256 ile 600.000 tekrar
(OWASP 2023 önerisi). Eski cihazda anahtar türetme bir iki saniye sürebilir. Parola unutulursa yedek
açılamıyor; bu, parola penceresinde söyleniyor. Eski parolasız yedekler hâlâ geri yüklenebiliyor.

**6.6 CSP `<meta>` etiketiyle verildi.** GitHub Pages HTTP başlığı ayarlamaya izin vermiyor. Bu yüzden
`frame-ancestors` (tıklama tuzağı) ve ihlal raporlama yok. Bunun için satır içi bütün betik ve stiller
dosyalara taşındı: demo sayfası, 404 sayfası, SVG tanımları. `wasm-unsafe-eval` gerekli, çünkü zxing ve
Tesseract WebAssembly.

**6.7 Testlerde CSP'yi yalnızca axe için aşıyorum.** axe-core sayfaya satır içi betikle ekleniyor ve sıkı
CSP bunu doğru olarak engelliyor. Ana uçtan uca oturum ve erişilebilirlik denetimi `bypass_csp` ile
çalışıyor. CSP ayrı bir oturumda, aşılmadan sınanıyor: tarama, OCR, ayarlar ve bütün sayfalar, sıfır ihlal.
Playwright'ın `wait_for_function`'ı sayfada `eval` kullandığı için yerine CSP'ye takılmayan bir yoklama
yardımcısı (`wait_js`) yazdım. Sonuç olarak OCR, ATC, kalite ve güncelleme testleri de CSP altında çalışıyor.

**6.8 Parola kutusunun içeriği hiçbir kipte sesli okunmuyor.** Görmeden kullanım kipi, odaklanan yazı
kutusunun içeriğini okuyordu. "Parolayı göster" açılınca kutu "text" olduğu için parola sesli
okunacaktı. Kutu `data-secret` ile işaretlendi; yalnızca adı ("Parola, parola kutusu") okunuyor.

## 7. Belgeleme

**7.1 Teknik rapor elle yazılmadı.** `tools/teknik_rapor.py`, ölçüm dosyalarından üretiyor:
- test/e2e-sonuc.json, test/sahne-sonuc.json, test/a11y-sonuc.json;
- docs/olcumler/*.json;
- birim testlerini kendisi çalıştırıyor.

Bir ölçüm dosyası yoksa bölüm "ölçülmedi" yazıyor. Bu yüzden rapordaki her sayının bir kaynağı var.
Ölçülmeyenler raporun sonunda ayrıca listeli.

**7.2 Mimari diyagram Mermaid.** GitHub README'de doğrudan çiziyor. Uçtan uca testte, GitHub'ın kullandığı
kütüphaneyle (mermaid 11) ayrıştırılıp çiziliyor; bozulursa test kalıyor.

**7.3 README'deki sıkıştırılmış liste boyutu güncellendi.** ATC kodları eklenince gzip -9 ile 458.443 bayt
(448 KB) ölçüldü. Eski "420 KB" değeri artık doğru değildi. "Kontrol hanesi tutmayan 111 barkod" sayısı
yeniden sayıldı ve değişmedi.

## 8. İlacın adının duyulmaması ve "ne ilacı" (5 Aralık 2026)

**8.1 Hata: ilacın adı söylenmiyordu.** Sonuç cümlesi doğru kuruluyordu ve ilk cümle ilacın adıydı. Uygulama
sonucu söylemeden önce o an süren yönlendirme konuşmasını kesiyor (`cancel()`). Bazı Android Chrome
sürümleri, kesmeden hemen sonra sıraya giren ilk cümleyi okumadan "bitti" sayıyor. Arkasından gelen etken
madde ve tarih cümleleri ise normal okunuyordu. Hatayı tarayıcıda, bu davranışı taklit eden bir ses
motoruyla birebir yeniden ürettim. Testler gerçek ses motoru yerine taklidini kullandığı için önceden
yakalanmamıştı. Düzeltme üç parçalı:
- kesmeden sonra motor gerçekten susana kadar (en fazla 500 ms) bekleniyor;
- sıraya önce sessiz, boş bir "feda" cümlesi konuyor;
- ilk cümle gerçekçi bir sürede bitmediyse bütün metin bir kez baştan okunuyor.

Uçtan uca test, motor bir ya da iki cümle yutsa da adın tam bir kez duyulduğunu doğruluyor. **Gerçek
telefonda doğrulanmadı.**

**8.2 "Ne ilacı" artık söyleniyor ve varsayılan olarak açık (gözden geçir).** Adın hemen ardından "İlaç
grubu: ..." deniyor: TİTCK listesindeki ATC kodunun 2. düzeyi, yaygın gruplarda 3. düzey. Listede geçerli
ATC kodu olan 22.529 ilacın hepsine bir ad düşüyor. 5. işte grup adı söylememiştim, çünkü veride grup adı
yoktu ve "kural uydurma" ilkesine uymak istedim. Sen açıkça istediğin için DSÖ ATC grup başlıklarının sade
Türkçe karşılıklarını yazdım (`js/atc-gruplari.js`: 93 adet 2. düzey, 22 adet 3. düzey ad). Bunlar benim çevirim. Eczacının gözden
geçirmesi için hepsi ürün sayılarıyla `docs/eczaci-kontrol.md`'de listeli. Konuşmada "ilaç grubu"
deniyor, "bu ilaç şu hastalık için" denmiyor; aynı gruptaki bir ilaç başka bir amaçla da yazılmış olabilir.

**8.3 Uygulama sürümü 1.9.1.**
