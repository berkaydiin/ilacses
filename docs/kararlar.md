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

## 9. Uygulamanın kendi sesi (6 Aralık 2026)

**9.1 Neden.** Telefonun Türkçe sesi telefondan telefona değişiyor, çoğunda robotik, bazı sayıları ve
kısaltmaları yanlış okuyor, Android Chrome'da da cümle yutma hatası var (8.1). Kullanıcıdan telefonun
ayarlarına girip ses indirmesini beklemek, görmeyen biri için gerçekçi değil. Bu yüzden sesi uygulamanın
içine koydum: her telefonda aynı ses, metin telefondan çıkmıyor, internet yalnız ilk indirmede gerekiyor.

**9.2 Ses: Piper tr_TR-dfki-medium.** Açık ağırlıklı, telefonda çalışabilecek boyutta tek Türkçe ses buydu
(aynı projedeki "fahrettin" ve "fettah" sesleri, sahiplerinin isteğiyle kaldırılmış). **Lisans kısıtı:** sesin
eğitildiği veri seti CC BY-NC-SA 4.0. İlaçSes ücretsiz ve ticari olmadığı için kullanılabiliyor. Proje ticari
bir ürüne dönüşürse bu ses değiştirilmeli (`vendor/ses/LISANS.md`).

**9.3 Model 63 MB'tan 17 MB'a.** Ağırlıkları kanal başına ölçekle 8 bit tam sayıya çevirdim. Hesap yine
32 bit kayan noktada yapılıyor (`tools/ses_modeli.py`). Ölçüm, 10 cümlede (18 parça), aynı fonemlerle:
- sıkıştırılmış modelle asıl model arasındaki fark ortalama 2,79 dB MCD (en kötü 3,74);
- asıl modelin kendi rastgeleliğinden doğan fark (iki farklı tohum) ortalama 9,93 dB;
- hız aynı (bu bilgisayarda gerçek zaman çarpanı ikisinde de 0,087).

onnxruntime'ın hazır dinamik int8 sıkıştırmasını da denedim ve bıraktım. Ses asıl modelden belirgin uzaklaştı
(13,75 dB, aynı ölçümde rastgelelik farkı 10,28 dB), üstelik üç kat yavaştı (0,287). Model ve çalışma zamanı
gzip'li duruyor, tarayıcı kendisi açıyor. Bir kerelik indirme: model 14,4 MB, çalışma zamanı 3,8 MB.

**9.4 Fonem çevirici kendi yazdığım kurallar (`js/ses/fonem.js`).** Piper sesleri eSpeak NG'nin fonemleriyle
eğitiliyor, ama eSpeak NG GPL lisanslı. Uygulamaya koymak yerine Türkçenin hece, vurgu ve ses kurallarını
yazdım (ince ve kalın l, ünlüler arası r, ğ'nin uzatması, kapalı hecede açılan ünlüler, ikiz ünsüzler).
eSpeak'i yalnız geliştirme bilgisayarında, karşılaştırma için kullandım (`tools/fonem_olc.py`). 2.519 cümlede
(1.500 ilaç adı, 750 etken madde, uygulamanın kendi cümleleri; 153.011 fonem):
- fonem farkı yüzde 1,81;
- kelimelerin yüzde 95,76'sı birebir aynı.

Kalan farkların çoğu vurgunun yerinde: "efervesan", "insan" gibi kelimelerde eSpeak'in sözlüğü ilk heceyi
vurguluyor, kurallar sonu. Yabancı marka adları Türkçe kurallarla okunuyor (eSpeak de öyle yapıyor).

**9.5 Sayılar ve saatler (`js/ses/okunus.js`).** Telefonun sesi bunları kendisi okuyordu, kendi sesimizde iş
bize düştü:
- "20:00" → "yirmi", "20:04" → "yirmi sıfır dört";
- "23.041" binlik, "2,5" ondalık okunuyor;
- harfsiz kısaltmalar ("TİTCK") harf harf okunuyor.

**9.6 Ne zaman devreye giriyor.**
- **Ne zaman iner:** yalnız uygulama kendisi konuşuyorsa (sesli kip) ve ayarlarda ses "Otomatik"se iniyor.
  Açılıştan 2,5 saniye sonra arka planda başlıyor. Telefonda veri tasarrufu açıksa inmiyor.
- **Ekran okuyucu kipine dokunmuyor:** TalkBack ve VoiceOver kullanıcısı kendi ayarladığı sesle duymaya
  devam ediyor.
- **Hazır olana kadar:** telefonun sesi konuşuyor. İlk kez hazır olduğunda bir kez, yeni sesle haber veriyor.
- **İnmez ya da üretemezse:** telefonun sesine dönüyor. Üst üste üç hatada o oturum boyunca telefonun
  sesinde kalıyor.
- **Telefonun sesini isteyen:** ayarlardaki listeden seçebiliyor.
- **Önbellek:** dosyalar ayrı bir önbellekte (`ilacses-ses-1`). Uygulama güncellenince yeniden inmiyor;
  model değişirse önbelleğin adı değiştirilmeli.

**9.7 Hız, bu bilgisayarda.** Ölçüm Chromium'da, WebAssembly ile ve tek iş parçacığında yapıldı (GitHub Pages
çapraz köken yalıtımı vermediği için birden çok iş parçacığı yok). Sonuçlar `docs/olcumler/ses-tarayici.json`
dosyasında:

| Ölçüm | Sonuç |
|---|---|
| İlk sesin gelmesi, altı sık cümlenin ortancası | 362 ms (en uzunu 815 ms); 1.10.1'de 414 ms |
| Gerçek zaman çarpanı | 0,264 |
| Açılış süresi, ağdan | 2,95 sn |
| Açılış süresi, önbellekten | 3,30 sn |

Açılışın çoğu modelin belleğe kurulması. **Telefonda ölçülmedi.** Telefonlar bu bilgisayardan birkaç kat
yavaş olabilir. Uygulamayı `?gelistirici=1` ile açınca bu iki sayı telefonda ekranın altında görünüyor.
Safari 16.4'ten eski iPhone'larda gereken tarayıcı özelliği (DecompressionStream) yok, orada telefonun sesi
konuşur.

**9.8 İngilizce ve Latince ilaç adları.** Türkçe kurallar "Cromtol"daki c'yi "c" (dʒ), "amoxicillin"i harf harf
Türkçe okuyordu. Artık kelime Türkçede yoksa ve yabancı görünüyorsa eczacıların okuduğu gibi yeniden yazılıyor:
- "amoxicillin" → amoksisilin, "calcium" → kalsiyum, "ceftriaxone" → seftriakson;
- "Coraspin" → koraspin, "Nicorette" → nikoret.

Karar iki yerde veriliyor:
- **Sözlük (`data/ses-sozluk.json`):** `tools/ses_sozluk.mjs`, TİTCK listesindeki 11.595 kelimenin her biri için
  karar veriyor. Türkçe sıklık listesinde (FrequencyWords, CC BY-SA 4.0, yalnız bu araçta kullanılıyor) bulunan
  kelimeye dokunmuyor. Türkçe harfleri düşmüş yazımları düzeltiyor ("icin" → için, "cozelti" → çözelti; 59 kelime).
  c, ph, th, y gibi Türkçede olmayan işaret taşıyanları yeniden yazıyor (3.709 kelime). Sözlük 94 KB ve
  haftalık TİTCK güncellemesiyle yeniden üretiliyor.
- **Sözlükte olmayan kelimeler** (kullanıcının yazdığı adlar, yeni ilaçlar): yalnız güçlü işaret varsa (q, w, x,
  ph, th, ch, ck, ünsüzler arasında y) aynı kurallar çalışıyor. "kesici", "ilacı", "cerrahi" gibi Türkçe
  kelimeler Türkçe okunuyor; bunu birim testleri sınıyor.

Sınır: bu kurallar İngilizce okunuşu değil, Türkiye'de eczanede duyulan okunuşu hedefliyor. Marka adlarının
bir kısmı (örneğin "Euthyrox" → eutiroks) tartışmaya açık. Yanlış okunan bir ad görülürse
`tools/ses_sozluk.mjs` içindeki elle düzeltme listesine eklenir.

**9.9 Türkçe harf ve okunuş denetimi (sürüm 1.10.1).** Kullanıcı Türkçe karakterlerde sorun bildirdi.
Kulakla tek tek dinlemek yerine bir denetim aracı yazdım (`tools/okunus_denetim.mjs`). Araç, TİTCK
listesindeki bütün ilaç adlarını ve etken maddeleri, uygulamanın kendi cümleleriyle birlikte (27.669 metin)
uygulamadaki yoldan geçiriyor ve hata türlerini sayıyor. Düzeltmeden önce ve sonra:

| Hata | Önce | Sonra |
|---|---|---|
| Kısaltma kelimenin içinde açılıyor ("SOLÜSYONU" → "solüsyonüsyonu", "KAPSÜL" → "kapsülül") | 99 | 0 |
| Büyük I'lı kelime i'yle okunuyor ("HAZIRLAMAK" → "hazirlamak") | 1.586 | 13 |
| Okunuşta rakam ya da simge kalıyor ("30adet", "2x60", "b12") | 579 | 0 |
| Noktalı kısaltma cümle sonu gibi okunuyor ("i.v.", "I.U.") | 132 | 0 |
| Türkçe harfli kelimeye yabancı okunuş kuralı uygulanıyor | 36 | 0 |

Kalan 13 kayıt hata değil: "Kabi" bir marka, "alanin" bir amino asit, "SALI.TES" de kısaltma.

Nedenler ve düzeltmeler:
- **Kelime sınırı.** JavaScript'in `\b`'si Ü, Ş, İ'yi harf saymıyor. "SOL" kısaltması "SOLÜSYONU"nun
  içinde eşleşiyordu. tr.js'deki bütün kısaltma kuralları artık Unicode harf sınırıyla çalışıyor. Bu hata
  ekrandaki adı ve telefonun sesini de bozuyordu.
- **Kaybolan Türkçe harfler.** TİTCK büyük harfle yazarken İ yerine I, Ç yerine C kullanabiliyor.
  `tools/ses_sozluk.mjs` artık `js/tr-yazim.js` dosyasını da üretiyor. Bu dosyada Türkçe sıklık listesine göre
  108 kelimenin doğru yazımı var ("HAZIRLAMAK" → hazırlamak, "ICIN" → için, "COZELTI" → çözelti). Karışık
  harfle yazılmış adlarda büyütme sırasında kaybolan ı da korunuyor ("takılan").
- **Sayılar.** "50,000 I.U." artık "elli bin ünite" okunuyor (eskiden "elli virgül sıfır sıfır sıfır").
  Bitişik sayı ve harf ayrılıyor, "Faktör VIII" "faktör sekiz" okunuyor.
- **Vurgu.**
  - -yor ekinde vurgu bir önceki hecede (konuşˈuyor).
  - Çoğul ve vasıta ekinde vurgu çoğul ekinde (ilaçlˈarla).
  - "değil" ve "henüz"de vurgu ilk hecede.
  - Olumsuzluk ekinin "zamanı", "düğmesine" gibi adlarda yanlışlıkla yakalanması düzeldi.
  - ğ'nin iki yanında aynı ünlü varsa tek uzun ünlü okunuyor (çubˈuː).
- **Ölçüm.** eSpeak'le karşılaştırma 4.769 cümlede yapıldı. Fonem farkı %0,97, kelimelerin %96,2'si birebir
  aynı, Türkçe harfli 11.271 kelimenin %97,75'i aynı. Kalan farkların çoğu eSpeak sözlüğünün vurgu
  tercihleri ("salımlı", "kullanım" gibi kelimelerde eSpeak ilk heceyi vurguluyor; Türkçede vurgu sonda).
  Bunları taklit etmedim.

**9.10 Duraklamalar ve hız.** Kullanıcı cümleler ve kelimeler arasında biraz daha boşluk istedi.
- Metin artık cümlelerin yanında virgül, iki nokta ve noktalı virgülden de bölünüyor (`js/ses/parcala.js`).
  Tek kelimelik parça ("Dikkat,") sonrakiyle birleşiyor.
- Duraklama cümle sonunda 0,5 sn, yan cümlede 0,25 sn.
- Konuşma modelin kendi hızından %10 yavaş, ilaç adları daha ayrık duyuluyor.
- Bu bilgisayardaki yeni ölçüm: ilk sesin gelmesi ortanca 414 ms, gerçek zaman çarpanı 0,278
  (`docs/olcumler/ses-tarayici.json`).

**9.11 İngilizce kelimeler için ikinci ses denendi, bırakıldı.** İngilizce kelimeleri ayrı bir İngilizce sesle
(Piper en_US-joe, CC0) okuyan bir sürüm yapıldı ve dinlendi. Kullanıcı yalnız Türkçe sesi daha iyi buldu:
cümle içinde ses değişmesi kopuk duruyordu, indirme de 14 MB büyüyordu. Geri alındı; İngilizce ve Latince adlar
Türkçe sesle, eczanede okunduğu gibi okunmaya devam ediyor (9.8).

**9.12 Uygulama sürümü 1.10.1.**

**9.13 Telaffuz taraması: ses dinlenerek (6 Aralık 2026).** Kural denetimi (9.9) metnin doğru okunuşa çevrilip
çevrilmediğine bakıyordu. Sesin gerçekten doğru duyulup duyulmadığını ölçmek için bir tarama yazdım
(`tools/telaffuz_tarama.py`): 605 metin (uygulamanın cümleleri, rastgele 140 ilaç adı ve etken maddesi, Türkçe
harfli 160 sık kelime) uygulamadaki yoldan sese çevriliyor. Sonra bir konuşma tanıyıcıyla (Whisper large-v3-turbo,
yalnız bu bilgisayarda) yeniden yazıya dökülüp asılla karşılaştırılıyor. Tanıyıcının kendi hatalarını ayırmak
için aynı metinler bir de eSpeak'in fonemleriyle, yani sesin eğitildiği fonemlerle üretildi.

| Fonemler | Yanlış duyulan kelime (3.311 kelimede) |
|---|---|
| Bizim kurallar | %13,1 |
| eSpeak | %16,5 |

Sonuç: Türkçe kurallarımız sesin eğitildiği araçtan daha anlaşılır okutuyor. İki tarafta da yanlış duyulan
kelimelerin çoğu marka ve uzun kimyasal adlar ("poliribosilribitol"). Bunların bir kısmı tanıyıcının
sözlüğünden kaynaklanıyor ("barkod" → barcode, "karekod" → kare kod).

En sık tekrar eden yanlış duyulma "klorür"ün "klorur" diye yazılmasıydı (28 kez). Sondaki ü için iki fonem
seçeneğini aynı tanıyıcıyla 10 ilaç adında, 3 tekrarla denedim. Şu anki seçim (eSpeak'inki) 60 kelimeden 38'ini,
diğeri 28'ini doğru duyurdu. Değiştirmedim. Ünlülerin tek başına seçimi de (ü/ö) 38 kelimede denendi; şu anki
seçim en iyisiydi.

Taramanın bulduğu tek kural hatası: ilaç adlarındaki "IV" ve "IM" kısaltmaları kelime gibi ("iv") okunuyordu.
Artık "i ve" ve "i me" diye harf harf okunuyor.

Taramanın sınırları:
- Tanıyıcı tek başına söylenen kelimelerde bağlam olmadığı için daha çok yanılıyor.
- Seste her üretimde biraz rastgelelik var. Aynı fonemlerle bir kez doğru, bir kez yanlış duyulan kelimeler
  oldu; bu yüzden tek seferlik farklar kural hatası sayılmadı.

**9.14 Uygulama sürümü 1.10.2.**

**9.15 Son kontrol: ses her açıdan ölçüldü (10 Aralık 2026).** Bu turda taramayı iki yeni metin kümesiyle tekrar
ettim. Hepsi bu bilgisayarda, aynı konuşma tanıyıcıyla ölçüldü; telefonda ölçülmedi.

- **Uygulamanın gerçekten söylediği cümleler.** Uçtan uca testler artık konuşulan her cümleyi
  `test/konusulanlar.json` dosyasına yazıyor (63 cümle, 1.010 kelime). Kesik kalan 2 paket sayılmadı.
- **Sayılar.** Tarih, saat, doz ve süre içeren 67 cümle (720 kelime). Bütün tarihler, saatler, dozlar ve süreler
  doğru duyuldu. Yanlış duyulan birkaç kelimede ("dikkat" → diktat) bizim fonemlerimiz eSpeak'inkiyle aynıydı,
  yani bunlar tanıyıcının bağlam hatası.

| Metin kümesi | Bizim kurallar | eSpeak |
|---|---|---|
| Uygulamanın cümleleri (düzeltmeden önce) | %3,27 | %4,85 |
| Uygulamanın cümleleri (düzeltmeden sonra) | %2,97 | %4,26 |
| Sayılar, tarihler, dozlar | %3,06 | %2,78 |
| İlaç adları ve sık kelimeler, 9.13'teki 605 metin (düzeltmeden sonra) | %12,8 | %18,2 |

Düzeltmeler:
- **l'den sonra gelen o (9.18'de geri alındı).** "bloker" iki tarafta da "blüker" duyuluyordu, "hidroklorür" de "hidroklur".
  l'den sonraki o'yu açık o (ɔ) okuttum. 75 kelimelik denemede doğru duyulma 38'den 52'ye, daha geniş 84 kelimelik
  denemede 47'den 55'e çıktı. Bütün o'ları açık okutmak 54/84 verdi; kazanç yalnız l'den sonraki o'dan geliyor.
- **Yavaş hız.** Uygulamadaki hız ayarı 0,6 ile 1,8 arasında; "yavaş tekrar" bunun 0,72 katı, en düşük 0,55.
  Sesi hızla doğru orantılı uzatınca 0,55 hızda kelimelerin yalnız %74'ü doğru duyuldu (1,0 hızda %88,5, 1,5'te
  %93,5). Artık 1'in altında ses karekökle uzuyor, yavaşlığın kalanını uzayan duraklamalar veriyor: 0,55'te %81,1,
  0,72'de %84,7, 0,8'de %87,3 (önce %86,4). 1'in üstünde bir şey değişmedi (`js/ses/parcala.js`, `uzatma` ve `durak`).
- **Hatırlatıcı penceresi.** Başlığı "Takvime hatırlatıcı ekleme" diye okunuyordu; kulağa "ekleme!" diye yasak gibi
  geliyor. Artık "Takvime hatırlatıcı ekliyorsun" diye başlıyor. Tek saatli ilaçta "1 alarm" yerine düz cümle var.
- **Telefonun sesi.** Kendi ses inmemişken ya da kapalıyken telefonun sesi ilaç adlarını yazıldığı gibi okuyordu.
  Okunuş sözlüğü artık ona da uygulanıyor ("Coraspin" → koraspin); sayılara ve Türkçe kelimelere dokunulmuyor.

9.13'teki genel taramada bizim oran %13,1'den %12,8'e indi; eSpeak tarafı %16,5'ten %18,2'ye çıktı. Fonemleri değişmeyen eSpeak tarafındaki bu oynama, seste her üretimde olan rastgelelikten. Yani bu büyüklükteki farklar ölçüm gürültüsü sınırında; asıl kazanç hedeflenen kelimelerde (bloker, klorür) ayrı denemeyle ölçüldü.

Kalan, düzeltilemeyen: "hidroklorür" hâlâ bazen eksik duyuluyor; "kapalıyken" tanıyıcıda "kapalı iken" diye
yazılıyor (ses doğru, yazım farkı). "Dozun"/"dozum" iki tarafta da karışıyor; cümlenin gerisi anlamı veriyor.

**9.16 Son kontrol: uygulamanın geri kalanı (10 Aralık 2026).**
- Bütün sayfalar (uygulamanın her ekranı, tanıtım, İngilizce sayfa, demo, 404, erişilebilirlik) 320, 390 ve 1280 px
  genişlikte açıldı. Konsolda hata ya da uyarı, başka bir sunucuya istek, kırık iç bağlantı ve yatay taşma yok.
  Service worker'ın önbelleğe aldığı 57 dosyanın hepsi var.
- Uçtan uca testlere üç kontrol eklendi: yavaş hızda ses ve duraklama süreleri, boş metnin takılmaması, internet
  yokken kendi sesin önbellekten açılıp konuşması.
- Sayfalardaki "23.041 ilaç" her hafta eskiyordu (4 Aralık listesi 23.111). Sabit sayı yerine "23 binden fazla"
  yazıldı; güncel sayı `data/ilaclar-surum.json`'da. Tanıtım sayfası artık kendi sesin bir kerelik ~18 MB indiğini de
  söylüyor. Proje özetindeki "telefondaki en akıcı sesi seçer" cümlesi kendi sese göre düzeltildi.
- Haftalık iş akışı `js/tr-yazim.js`'i üretiyor ama yayımlarken eklemiyordu; eklendi.
- Teknik rapora kendi sesin hız ve anlaşılırlık ölçümleri eklendi.

**9.17 Uygulama sürümü 1.10.3.**

**9.18 "Yanlış duyulan kelime sıfır olsun" çalışması (10-11 Aralık 2026).** Hedef, konuşma tanıyıcının yanlış yazdığı
kelimeleri sıfıra indirmekti. Sıfıra inmedi; neden inmediği ve nelerin düzeldiği aşağıda. Ölçümlerin hepsi bu
bilgisayarda, Whisper large-v3-turbo ile yapıldı.

*Önce ölçümün kendi hataları.* Tarama aracında dört hata vardı, hepsi sayıyı olduğundan kötü gösteriyordu:
- Tek kelimelik örnekler Python'un `capitalize()` işleviyle büyütülüyordu; "içecek" → "Içecek" oluyor, ses de haklı
  olarak "ıçecek" diyordu.
- Uygulama metni diye alınan cümlelerin bir kısmı kod parçasıydı ("textContent", "kendiSesiVar").
- Tanıyıcı "500mg" yazınca bizim okunuş kuralı bunu "beş yüz me ge" yapıyor, "miligram" yanlış sayılıyordu.
- Klip 30 saniyeyi geçince tanıyıcı sonunu atıyor, atılan kelimeler yanlış sayılıyordu.

Bunlar düzeltildi. Ayrıca aynı sesin iki yazımı artık hata sayılmıyor ("dextroz" = dekstroz, "dializ" = diyaliz,
"lactat" = laktat, sondaki d/t). Rapora harf hata oranı ve metin türüne göre ayrım eklendi.

*Sesin ayarları sorun değil.* Sıkıştırılmamış modelle (63 MB) aynı 202 metin: %13,0; uygulamadaki sıkıştırılmış
modelle %12,6. Fark tekrarlar arası oynamadan (yaklaşık 1 puan) küçük. Sesin rastgelelik ayarları (0,667 → 0,4;
0,8 → 0,5) ve hız (1,1 → 1,0) da aynı aralıkta kaldı (%11,0-12,2). Model büyütmek ya da ayarı değiştirmek bir şey
kazandırmıyor.

*Tek kelimelik deneme yanıltıyor.* En sık söylenen 426 kelimeyi "Şimdi … diyorum" cümlesinde üçer kez söylettim; 320'si
her seferinde doğru yazıldı. Kalanlar için fonem değişiklikleri denedim. Aynı kelimenin art arda söylendiği kliplerde
tanıyıcı bir kez doğru yazınca devamını da doğru yazıyor; bu yüzden bu denemeler farkı olduğundan büyük gösterdi
("mililitrede" için 30'da 16'ya karşı 30'da 30). Aynı kuralları, her klipte başka cümleler olacak biçimde gerçek
cümlelerde yeniden denedim:

| Kural | Önce | Sonra | Karar |
|---|---|---|---|
| "barkodda", "karekodda": ek ayrı söylenir | 0/30 | 22/60 | kaldı |
| Vurgusuz "ül + ünsüz" hecesine ikincil vurgu (sülfat, emülsiyon) | 40/60 | 56/60 | kaldı |
| Duraktan önceki m ve n iki kez ("sildim.", "ilacın,") | 99/132 | 118/132 | kaldı |
| Aynı yerde uzatma işaretiyle (mː, nː) | 99/132 | 62/132 | alınmadı |
| "Dikkat": çift k uzatma işareti yerine iki k | 26/30 | 30/30 | kaldı |
| "eczane", "eczacı": c yerine çift z | 28/30 | 11/30 | denendi, alınmadı |
| "çözelti": l önünde ɛ | 30/30 | 22/30 | geri alındı |
| Ünlüden sonra kelime başı r'yi güçlendirme | 28/30 | 22/30 | geri alındı |
| "mililitrede" iki vurguyla | 25/30 | 23/30 | geri alındı |
| l'den sonra açık o (bloker, klorür; 1.10.3'te eklenmişti) | 19/60 | 15/60 | geri alındı |

l'den sonra açık o satırı 9.15'teki "38'den 52'ye çıktı" sonucunu düzeltiyor: o ölçüm tek kelimelik denemeydi, cümle içinde fark yok.

Bir cümle de değişti: "Bugün 2 dozun var" tanıyıcıda sekiz denemenin sekizinde "dozum var" yazılıyordu (u'dan sonraki n,
m'ye yakın çıkıyor). Cümle artık "Bugün 2 doz var".

*Modelin sınırı olanlar.* "klorür" ve "hidroklorür" çoğu zaman "klorur" yazılıyor. Sesin ü'sünü ölçtüm (ikinci
formant): "gül"de çoğunlukla 1.550-1.750 Hz, "klorür"de 1.400 Hz, "klorur"daki u'da 1.200-1.300 Hz. Yani r'ler arasındaki ü,
u'ya yakın çıkıyor. Altı ayrı yazım denedim, hiçbiri düzeltmedi; araya y koymak ("kloryür") ünlüyü düzeltiyor ama
kelimeye fazladan bir ses ekliyor, kullanmadım. Aynı durum ünsüz kümelerindeki l ve r'de de var ("valsartan" →
vasartan, "sprey" → spey); ince l, uzun l, çift r ve araya boşluk koymak fark etmedi. Bunlar insan dinleyici için
kelimeyi tanınmaz yapmaz ama tanıyıcının yazımını bozar.

*Sonuç.* Yayındaki sürüm (1.10.3) ile bu sürüm aynı araçla, aynı metin kümeleriyle ölçüldü:

| Metin kümesi | Kelime | 1.10.3 | 1.10.4 |
|---|---|---|---|
| Sayı, tarih, saat, doz cümleleri | 720 | %3,9 | %0,6 (4 kelime) |
| Uygulamanın gerçekten söylediği cümleler | 948 | %3,0 | %2,4 |
| İlaç adları, etken maddeler, arayüz metinleri, tek kelimeler | 3.364 | %11,6 | %10,8 |

Son satırdaki fark tekrarlar arası oynamanın (yaklaşık 1 puan) içinde. O kümede hatanın çoğu ilaç adlarında:
tanıyıcı "silazapril", "deksketoprofen" gibi kelimeleri bilmiyor, bir harfini değiştirerek yazıyor (harf hata oranı
%2,7). Sıfıra inmeyen kısım bu ve yukarıdaki model sınırları. Gerçek ölçüm görme engelli dinleyicilerle yapılacak.

**9.19 Aynı çalışmada bulunan okuma hataları.** Asıl kazanç buradan geldi: ses doğru söylüyordu ama söylediği metin
yanlıştı. 23.111 ilacın 5.635'inde adın okunuşu, 610'unda etken maddenin okunuşu değişti.
- **Kaybolan ı.** TİTCK adları büyük harfle yazıyor, uygulama I'yı i sayıyor. "UZATILMIŞ" 269 ilaçta "uzatilmiş",
  "LAKTATLI" 94 ilaçta "laktatli", "SALIM" 37 ilaçta "salim" okunuyordu. Türkçe ekle biten kelimelerde ünlü uyumuna
  bakan bir kural eklendi (`tools/ses_sozluk.mjs`); 411 ilaç düzeldi. Kural yalnız sondaki eke bakar, "aktifleştirilmiş"
  gibi kelimeleri bozmaz.
- **Yanlış "düzeltmeler".** Sıklık listesi yüzünden "alanin" (amino asit) "alanın", "gotu kola" bitkisi "götü kola",
  "Kacin" markası "Kaçın" okunuyordu. Bu kelimeler tablodan çıkarıldı.
- **Yapışık kısaltmalar.** "ENJ.ICIN SUS.ICEREN KUL.HAZIR" → "enjeksiyonluk için süspansiyon içeren kullanıma hazır".
  Yaklaşık 1.200 adda nokta cümle sonu gibi okunuyordu.
- **Veriliş yolu.** IV, IM ve SC harf harf okunuyordu ("i me"); tanıyıcı da "imeyi" yazıyordu. Seste artık "damar içi",
  "kas içi", "cilt altı" deniyor (3.668 ilaç). Ekranda kutudaki gibi kalıyor.
- **İngilizce etken madde.** 421 ilacın etken madde alanında İngilizce ATC grup adı var ("other cold preparations");
  "oter kold preparasyon" diye okunuyordu. Türkçeye çevriliyor ("diğer soğuk algınlığı ilaçları"), ekranda da.
- **Birimler.** Kullanıcının yazdığı takma adda "500mg" geçerse "beş yüz me ge" okunuyordu; artık "miligram".
- **Yanlış ı ile yazılmış markalar.** "Paxlovıd", "Wınrevaır" gibi 11 ad i ile okunuyor ve gösteriliyor.
- Okunuş denetimine (`tools/okunus_denetim.mjs`) iki kontrol eklendi: ünlü uyumu ve çevrilmemiş İngilizce.

**9.20 Uygulama sürümü 1.10.4.**

**9.21 Kalan hataların tek tek sınanması ve cümlelerin yeniden yazılması (11 Aralık 2026).** 1.10.4'ten sonra kalan
hataların hangisi rastlantı, hangisi her seferinde oluyor diye baktım: uygulamanın söylediği 62 cümleyi ve arayüzdeki
199 metni dörder kez seslendirdim. Dört denemenin dördünde yanlış yazılan kelimeler çıktı. Sesin kuralı değişince
düzelmeyenlerde cümleyi değiştirdim; her değişikliği önce eski ve yeni cümleyi 15'er kez söyleterek sınadım:

| Eski | Doğru | Yeni | Doğru |
|---|---|---|---|
| mide asidini nötrleştiren ilaç | 0/15 | mide asidini gideren ilaç | 14/15 |
| kilit simgesine tıkla | 0/15 | kilit işaretine tıkla | 15/15 |
| diğer mineral takviyeleri | 2/15 | diğer mineral destekleri | 15/15 |
| Reçeteni yenilemeyi unutma | 5/15 | Yeni reçete almayı unutma | 15/15 |
| Takvime hatırlatıcı ekliyorsun | 3/15 | Takvim hatırlatıcısı ekliyorsun | 10/15 |
| tanı için radyoaktif ilaç | 9/15 | teşhis için radyoaktif ilaç | 15/15 |
| cilde sürülen antibiyotik | 12/15 | deriye sürülen antibiyotik | 15/15 |
| kalp ritmi ilacı | 10/15 | kalp ritim bozukluğu ilacı | 2/15 (alınmadı) |

Aynı yolla: "Uygulama kapalıyken de çalar" → "kapalı olsa da çalar", "Doz saatlerini" → "İlaç saatlerini" (cümle başındaki
"doz" 20'de 5 doğru), "barkodda … yok" → "barkod … içermiyor", "karekodda ise" → "kare kod ise … diyor". İkiz n ayrı
söyleniyor ("Annem": 20'de 5'ten 16'ya). Cümle başına duraklama işareti koymak işe yaramadı (80'de 55'ten 44'e), alınmadı.
"beta blokör" yazımı "bloker"den kötü çıktı (20'de 2'ye karşı 5).

Dört tekrarın toplamı (`docs/olcumler/uygulama-cumleleri-4-tekrar.json`): arayüz metinlerinde yanlış yazılan kelime
%4,4'ten %2,7'ye, hepsinde %3,3'ten %2,4'e indi. Uygulamanın konuştuğu cümlelerde oran aynı kaldı (%2,1); orada kalan
hataların çoğu üç kelimede: "hidroklorür", "bloker", "ibuprofen". Bunlar ses modelinin sınırı. Başka bir Türkçe ses
modeli denenmedi: modellerin bulunduğu adrese bu ortamdan erişim yok.

**9.22 Uygulama sürümü 1.10.5.**

**9.23 Okuma: üç değişiklik daha (12 Aralık 2026).** Aynı yöntemle (eski ve yeni cümle 15'er kez):
"beta bloker" 15'te 1, "beta engelleyici" 15'te 15 doğru duyuldu; ilaç grubu adlarında "bloker" yerine "engelleyici"
yazıldı (ekranda da). "sesli okur" 6, "yüksek sesle okur" 15; "psikoleptik" 5, "sakinleştirici" 9. Denenip
alınmayanlar: "eczacıya" (10, "eczacına" 11), "güçlendirici" ve "kullanılıyor" (fark 1-2 deneme). Radyoaktif ilaçlardaki
MBQ ve GBQ artık "megabekerel", "gigabekerel" okunuyor; "2 MG/KG" → "her kilogramda 2 miligram".

**9.24 Saat 20:00 tek başına anlaşılmıyordu (12 Aralık 2026).** Kutu okutulunca söylenen "Akşam dozu zamanı, 20:00."
cümlesinde saat ayrı bir parça olarak üretiliyordu: tek kelimelik "yirmi." 15 denemede 1 kez doğru duyuldu
("irini", "ilmi", "yerini"). 20:00 uygulamanın varsayılan akşam saati, yani hata en sık söylenen saatteydi. Üç
değişiklik, hepsi aynı yöntemle (15'er tekrar, şimdiki ses):

| Değişiklik | Önce | Sonra |
|---|---|---|
| Cümle "… zamanı, saat 20:00." oldu | 1/15 | 15/15 |
| Cümle sonunda tek kalan kelime bir önceki parçaya eklenir ("… zamanı, yirmi.") | 1/15 | 10 ve 11/15 |
| İki nokta ve noktalı virgül virgül gibi okunur ("Doz: akşam dozu, 20:00: alınmadı") | 8/15 | 14/15 |
| Aynısı, "saat 20:00: alınmadı" | 4/15 | 15/15 |

İki nokta işareti sesin eğitim verisinde hiç geçmiyor (yeni yayımlanan model dosyasındaki sayım tablosunda yok);
model o işarette rastgele bir ses çıkarıyordu ("yirmi:" -> "yirmik"). Cümle içindeki saatler ("Sabah 08:00, …",
"sabah 08:00 ve akşam 20:00") zaten 15/15 duyuluyordu; oralara "saat" eklemek kazanç getirmedi (14/15), eklenmedi.
Bütün konuşulan cümlelerde ve sayı kümesinde genel oran değişmedi (%1,7 -> %1,9 ve %1,0-1,2 -> %1,0; gürültü içinde).

**9.25 Yeniden eğitilmiş dfki sesi denendi, şimdilik alınmadı (12 Aralık 2026).** Piper deposunda aynı sesin
11 Aralık 2026 tarihli yeni bir sürümü var (aynı veri, aynı lisans, başka bir temel modelden). Aynı metinler, aynı
ses birimleri, yalnız model farklı (yeni modelin önerdiği gürültü ayarları 0,5 ve 0,333 ile):

| Küme | Şimdiki ses | Yeni sürüm |
|---|---|---|
| İlaç adı, etken madde, arayüz metni (iki ayrı örnek, 1.093 ve 1.174 kelime) | %10,4 ve %11,8 | %8,0 ve %8,3 |
| Konuşulan cümleler | %1,7 | %1,5 |
| Sayı, tarih, saat, doz (iki koşu) | %1,0 ve %1,2 | %2,0 ve %2,6 |

Yeni ses ilaç adlarında belirgin biçimde iyi, sayılarda kötü: "tarih" 15 denemede 7 kez doğru duyuldu (şimdiki
seste 15/15; çoğu "talih"), "yedi" -> "idi", "ilaç" -> "iyaç". "tarih" için vurguyu başa alıp a'yı uzatınca 14/15
oluyor, yani kural ayarıyla düzeltilebilir görünüyor; ama bugünkü kuralların hepsi şimdiki sese göre doğrulandı.
Geçiş ayrı bir iş: kuralların yeni seste yeniden doğrulanması, 8 bit sıkıştırmanın yeniden ölçülmesi, herkesin
17 MB'ı yeniden indirmesi. Ayrıca yeni ses aynı ayarda yaklaşık %20 daha yavaş konuşuyor. "fahrettin" ve "fettah"
sesleri denenmedi: sahiplerinin isteğiyle depodan kaldırılmışlar (9.2).

**9.26** Bu değişiklikler ayrı bir sürüm olarak yayımlanmadı; 1.11.0'ın içinde çıktı. 9.25'teki "şimdilik alınmadı"
kararı aynı gün değişti: 11. bölüm.

## 10. Görünüm (12 Aralık 2026)

**10.1 Düzen değişmedi, yüzeyler değişti.** Renkler, yazı tipi, düğme boyutları ve ekranların sırası aynı. Kartlar ve
ikincil düğmeler gri dolgu yerine beyaz yüzey, ince çizgi ve hafif gölge aldı; büyük "Kutuyu okut" düğmesinin altına
gölge geldi. Yüksek karşıtlık temasında gölge yok, çizgi beyaz.

**10.2 Ana sayfadaki dört kısa yol** alt alta dört gri düğmeydi; ikişerli, simgeli kutular oldu. Yazı büyütülünce ya da
ekran daraldığında kendiliğinden alt alta dizilir (320 px ve 1,5 kat yazıda taşma yok).

**10.3 Sonuç ekranında** "Tekrar dinle" ve "Yavaş dinle" yan yana; öteki düğmeler tam genişlikte kaldı. Ekran
okuyucunun okuma sırası değişmedi.

**10.4 Ayarlar** gruplara ayrılmış kartlarda. Bugünün dozlarında durumun yanında renkli bir nokta var (süs; ekran
okuyucuya okunmaz).

**10.5 Denetim.** Erişilebilirlik denetimi 92/92, uçtan uca 179/179; tanıtım sayfasındaki ekran görüntüleri yenilendi.

**10.6 Uygulama sürümü 1.10.6.**

## 11. Sesin yeni sürümüne geçiş (12 Aralık 2026)

**11.1 Karar.** Uygulamanın sesi, aynı sesin Piper deposunda 11 Aralık 2026'da yayımlanan yeniden eğitilmiş
sürümüne geçti (`vendor/ses/tr-dfki2-int8.onnx.gz`, 14,4 MB; aynı konuşmacı, aynı veri, aynı lisans). İlk denemede
(9.25) ilaç adlarında iyi, sayılarda kötüydü. Kurallar bu sese göre yeniden ölçüldü; sonunda üç metin kümesinde de,
iki koşuda da önceki sesten daha az yanlış duyuldu:

| Küme (kelime) | Önceki ses, iki koşu | Yeni ses, iki koşu |
|---|---|---|
| Sayı, tarih, saat, doz (736) | %1,36 ve %1,36 | %0,68 ve %0,54 |
| Uygulamanın söylediği cümleler (957) | %2,09 ve %2,40 | %1,04 ve %1,46 |
| İlaç adı, etken madde, arayüz metni (1.111) | %10,53 ve %10,35 | %8,73 ve %8,37 |

Koşullar: uygulamanın bugünkü metni, iki ses de uygulamaya giren 8 bit haliyle, aynı konuşma hızında, her biri kendi
kurallarıyla; tanıyıcının yarıda bıraktığı paketler iki seste de sayılmadı. Ayrıntı ve en sık yanlışlar:
`docs/olcumler/ses-karsilastirma.json`. Ölçüm bu bilgisayardaki tanıyıcıyla yapıldı; telefonda ya da dinleyicilerle değil.

**11.2 Hız aynı kaldı.** Yeni ses aynı ayarda daha yavaş konuşuyor (aynı 20 cümle 300 sn, önceki ses 258 sn).
Uzunluk çarpanı 1,1'den 0,9'a indi; böylece aynı cümleler 259,6 sn sürüyor. Üstünlük yavaşlıktan gelmiyor: önceki ses
yeni sesin hızına yavaşlatılınca kötüleşti (sayılar %1,0'den %1,7'ye, ilaç adları %10,1'den %11,4'e). Yeni ses
yavaşken cümlelerde biraz daha iyi (%1,5; 0,9 çarpanıyla ayarlar bitmeden önce %1,9-2,0), ama kullanıcının alıştığı
hız değişmesin diye 0,9 seçildi; isteyen ayarlardan yavaşlatır.

**11.3 Bu sese göre seçilen kurallar** (`js/ses/fonem.js` içindeki `AYAR`). Hepsi cümle içinde, her tekrarda başka
sayı ve kelimelerle, yeni seste ölçüldü:

| Kural | Önce | Sonra |
|---|---|---|
| "Tarih" vurgusu ilk hecede ("talih" duyuluyordu) | 3/15 | 15/15 |
| "Dikkat." sonraki cümleyle tek parça üretilir | 10/15 | 14 ve 15/15 |
| "ilaç" kökünde l ince | 13/15 | 15/15 |
| "etken": açık e yerine ɛ ("ekken" duyuluyordu) | 9/15 | 15/15 |
| "alarm" vurgusu ilk hecede ("alar meklenecek") | 5/15 | 13/15 |
| "kime" vurgusu son hecede | 11/15 | 15/15 |
| "kim okusun": baştaki o açık | 9/15 | 14/15 |
| "titreşim": ilk hecede i | 13/15 | 15/15 |
| Parça içindeki virgülden önce m, n ikilenmez ("görünüm, tarama") | 10/15 | 15/15 |
| "klorür": son hecedeki ü iki kez yazılır | 0/20 | 16/20 |
| "hidroklorür": aynısı | 0/20 | 10 ve 11/20 |

İkiz k bu seste uzatma işaretiyle yazılıyor (13/15; iki k ile 10/15). Önceki ses için açılan dört kural yeni seste de
işe yarıyor (30'ar deneme, açık ve kapalı): parça sonunda m, n ikilemesi 30 ve 27, "annem" 27 ve 25, "barkodda" 12 ve
0, "sülfat, emülsiyon" 21 ve 2. Denenip alınmayanlar: l, m, n önündeki açık e'yi her yerde ɛ ya da e yapmak (cümleler
%1,9'dan %2,3 ve %2,4'e), "hidroklorür" için y, uzatma işareti, üç ü, ayrı hece (en iyisi 20'de 8).

**11.4 Yeniden yazılan cümleler** (yeni seste, 15'er deneme): "Kod görünmüyor" -> "Kodu göremiyorum" (8 -> 15),
"kod görmedim" -> "kodu göremedim" (13 -> 15), "23.111 ilaç yüklendi" -> "İlaç listesi yüklendi: 23.111 ilaç"
(11 -> 15; "ilaç yüklendi", "ile çüklendi" duyuluyordu), "listemde yok" -> "listede yok" (13 -> 15), "eğersen" ->
"yatırırsan" (3 -> 15; yanlışların çoğu "eğer sen" diye iki kelime yazılmasıydı). "alarm eklenecek" yerine "alarm
kurulacak" denendi, daha kötüydü (14'e karşı 10); cümle kaldı.

**11.5 Güncellemede ses kesilmez.** Telefonda önceki model duruyorsa o açılışta o konuşur (kendi kuralları ve
hızıyla: `ESKI_SES`), yeni model arkada iner, sonraki açılışta devreye girer ve önceki dosyalar silinir. Bağlantı
yoksa indirme sessizce bırakılır, önceki ses konuşmaya devam eder. Uçtan uca testte üç kontrol bunu doğruluyor.
Sıkıştırmanın sese etkisi öncekinden küçük (asıl modelle fark 1,99 dB, önceki seste 2,79 dB); üretim hızı aynı
düzeyde (1 sn ses için 0,094 sn, önce 0,087 sn; bu bilgisayarda). Tarayıcıda ilk sesin gelmesi ortanca 414 ms'den 490 ms'ye çıktı
(tek kelimelik cümle sonrakiyle birlikte üretildiği için ilk parça uzadı); 1 sn ses 251 ms'de üretiliyor (önce 278 ms).

**11.6 Kalanlar.** "klorür" ilaç adı listesinde hâlâ çoğu kez "klorur" duyuluyor (kısa cümlede 20'de 16, uzun
kliplerde değil). "yedi" her koşuda bir iki kez "idi" yazıldı; kısa cümlelerde 15'te 15 doğru duyulduğu için
düzeltilecek bir yazım bulunamadı. "dekstroz", "ibuprofen", "annem" iki seste de ara sıra yanlış.

**11.7 Uygulama sürümü 1.11.0.**

## 12. Bip, titreşim ve sesle yazma (12 Aralık 2026)

Kullanıcı bildirimi: telefonda bip ve titreşim çalışmıyor, ilaç aramadaki sesle yazma çok kötü. Aşağıdaki
düzeltmelerin hiçbiri gerçek bir iPhone'da denenemedi (elimizde yalnız bilgisayardaki Chromium var); nedenler
kodun okunmasına ve WebKit'in belgelenmiş davranışına dayanıyor. Ayarlar'a bu yüzden bir deneme düğmesi kondu (12.4).

**12.1 Bip neden çıkmıyordu.** Üç ayrı neden bulundu, üçü de iPhone'a özgü:

- Ses çıkışı ilk dokunuşta, parmağın ekrana değdiği anda (`pointerdown`) ve yalnızca bir kez açılmaya çalışılıyordu.
  iPhone bu anı dokunuş saymıyor; parmağın kalktığı anı (`touchend`, `click`) sayıyor. Tek deneme boşa gidiyordu.
  Artık her dokunuşta, çıkış açık değilse yeniden deneniyor (uygulama arka plandan dönünce kapanan çıkış da böyle açılıyor).
- Biplerin ve uygulamanın kendi sesinin ayrı ses çıkışları vardı. Kendi ses her konuşmada çıkışını yeniden açmayı
  denediği için bir düğmeye basınca açılıyor, bip çıkışı kapalı kalıyordu ("ses var, bip yok"). İkisi artık tek
  çıkışı kullanıyor (`js/sound.js`: `sesBaglami`): biri duyuluyorsa öbürü de duyulur.
- iPhone sayfanın sesini varsayılan olarak zil sesi gibi sayar ve yandaki sessiz anahtarı açıkken susturur. Safari'nin
  ses oturumu ayarıyla (`navigator.audioSession.type = 'playback'`) ses müzik gibi çalar; telefon sessizdeyken de
  duyulur. Bedeli: uygulama açıkken arkada çalan müzik durur. İlaç okuyan bir uygulamanın sessiz anahtarı yüzünden
  susması daha büyük sorun sayıldı. Mikrofon dinlerken (sesli komut, sesle yazma) oturum geçici olarak `auto` yapılıyor.

Bipler ayrıca kısık ve kısaydı (45 ms, ses düzeyi 0,12-0,20); telefon hoparlöründe konuşmanın altında kayboluyordu.
Yön bipleri 70 ms ve 0,30-0,45, sonuç sesleri 0,35-0,45 oldu.

**12.2 Titreşim.** iPhone'da hiçbir tarayıcı titreşim veremiyor (`navigator.vibrate` yok); bu düzeltilemez. Tek açık
kapı: Safari, açma kapama düğmesi (`<input type="checkbox" switch>`) değişince kısa bir dokunsal tık veriyor. WebKit'e
Ocak 2025'te giren bir değişiklikten beri (hata kaydı 285120) bu tık yalnızca kullanıcının dokunuşu sırasında çalışıyor. Uygulama
artık iPhone'da bu tıkı kullanıyor: "Aldım" gibi bir düğmeye basınca hissedilir, kutu okununca kendiliğinden gelen
titreşim iPhone'da yine yok. Ayarlardaki not bunu açıkça söylüyor. Android'de titreşim değişmedi.

**12.3 Sesle yazma.** Telefonun tanıyıcısı ilaç adlarını bilmiyor; "Parol" yerine "parole", "Arveles" yerine
"ar veles" yazıyor. Arama da yalnızca tam başlangıç eşleşmesine bakıyordu, sonuç çıkmıyordu. Değişenler:

- Arama: tam eşleşme yoksa sorgu listedeki adların ses anahtarıyla karşılaştırılır (`js/db.js`: `searchSimilar`).
  Anahtar yazımı sese yaklaştırır (ph -> f, x -> ks, w -> v, ikiz harf tek); karşılaştırmada karışan sesler (c/k,
  b/p, d/t, m/n, e/i, o/u) yarım hata sayılır, ünlü ve h düşmesi ucuzdur. Ad bölünmüşse parçalar birleştirilip de
  denenir; "miligram", "tablet" gibi kelimeler ve sayılar ad sayılmaz, söylenen sayı o dozdaki kutuyu öne alır.
  Elle yazarken de çalışır ("kalpol" -> Calpol).
- Sesle yazma: tanıyıcının tek yazısı yerine beş seçeneği alınır; önce tam eşleşen, yoksa listeye sesçe en yakın
  olan seçilir, kutuya bulunan ad yazılır ("parole 500" -> "Parol 500") ve sonuç söylenir: ne duyulduğu, ne
  arandığı, kaç sonuç çıktığı, ilk sonuç. Dinleme bip sesiyle başlar, en çok 10 sn sürer, ikinci dokunuş bitirir.
  Hata nedeni söylenir (bir şey duyulmadı, mikrofon izni yok, internet yok).

Ölçüm (benzetim): 150 ilaç adı uygulamanın sesiyle söylendi, Whisper yazıya çevirdi, çıkan yazı aramaya verildi.
Aranan ilaç ilk beş sonuçta: eski aramada 150'de 24 (%16), yenisinde 104 (%69); 25 sorguda benzer ad gösterildi
ama aranan ilaç değildi. Bu, telefonun kendi tanıyıcısıyla ve insan sesiyle yapılmış bir ölçüm değil; yönü
gösterir, oranı değil. Tanıyıcının beş seçeneğini kullanmanın kazancı bu benzetimde yok.

**12.4 Deneme düğmesi ve tanılama.** Ayarlar > Tarama'da "Bip ve titreşimi dene": üç bip çalar, titreşim verir ve
ses çıkışının açık olup olmadığını, telefonun titreşim verip vermediğini yazıyla ve sesle söyler. Tanılama
bölümüne ses çıkışının durumu ve iPhone ses oturumu eklendi. Bip ve titreşim kutuları açılınca örnek verir.

**12.5 Uygulama sürümü 1.11.1.** Birim testi 88, uçtan uca 186 kontrol.


## 13. Okutulan kutunun sonucu kendiliğinden okunmuyordu (21 Aralık 2026)

**Şikâyet.** 1.11.1'de kutu okununca sonuç sesli okunmuyor, "Tekrar dinle"ye basınca okunuyor.

**Neden.** 1.11.1'den beri bipler ve uygulamanın kendi sesi tek bir ses çıkışını (AudioContext) paylaşıyor. Bu çıkış
kapalıyken ona verilen ses hata vermeden kayboluyor: uygulama konuştuğunu sanıyor, kullanıcı hiçbir şey duymuyor.
Çıkış bir dokunuşla açılır; telefon onu sonradan kendiliğinden kapatabiliyor (iPhone'da kamera açılırken, arama
gelince, uygulama arkaya gidip dönünce; WebKit'te `interrupted` durumunda takılıp `resume()` ile açılmadığı hata
kayıtları var: 273511, 276016, 291892). Sonuç bir dokunuşla değil, kod okununca geldiği için çıkışı o an açacak
dokunuş yok; düğmeye basmak tam da o dokunuşu veriyor. 1.11.1'de bu durumu denetleyen hiçbir şey yoktu.

**Yeniden üretme.** Masaüstü Chromium'da çıkış kapatılıp açılması engellenince 1.11.1 aynı davranışı gösterdi:
6 saniye sonra hiçbir şey söylenmemişti ve uygulama hâlâ "konuşuyorum" diyordu. Bunun kullanıcının telefonunda
olanla aynı şey olduğu telefonda doğrulanmadı; tanılama satırı bunu göstermek için eklendi (aşağıda).

**13.1 Konuşmadan önce çıkışa bakılır.** Kendi sesi konuşmaya başlarken çıkış çalışmıyorsa açmayı dener ve en çok
0,4 saniye bekler (`cikisHazir`, `js/sound.js`). Açılırsa kendi sesi konuşur. Açılmazsa söz telefonun sesine
bırakılır; sırada bekleyen cümleler de onunla söylenir. Bu, modelin hatası sayılmaz: üç hatada kendi sesini kapatan
sayaç artmaz.

**13.2 Ses gerçekten çalıyor mu.** İlk parça çalmaya verildikten 0,8 saniye sonra çıkışın saati ilerlememişse
(çıkış o arada kapanmış ya da açık görünüp çalmıyor) konuşma bırakılır ve telefonun sesi söyler.

**13.3 Çıkış kapanınca hemen yeniden açma.** Çıkışın durumu değişince (`statechange`) uygulama açıksa hemen, 0,25 ve
1 saniye sonra yeniden açmayı dener; `interrupted` durumunda `resume()` yetmezse önce `suspend()` çağırır. Kamera
açıldıktan sonra ve sonuç gösterilirken de bir kez denenir.

**13.4 Telefona düşen söz telefonda kalır.** Telefonun sesi ilk cümleyi yutarsa söz bir kez yeniden denenir. Bu
deneme eskiden kendi sesine dönüyordu; kapalı çıkışta bu, kendi sesi ile telefonun sesi arasında bitmeyen bir döngü
demekti (ilk düzeltmeyi denerken ortaya çıktı). Artık telefona düşen söz yeniden denenirken de telefonda kalır.

**13.5 Tanılama.** Ayarlar > Tanılama'ya "Son konuşma" satırı eklendi: sözü kim söyledi (uygulamanın sesi ya da
telefonun sesi ve nedeni), konuşma başlarken çıkışın durumu, ilk sesin kaç milisaniyede çıktığı.

**Bilinen sınır.** Çıkış "çalışıyor" görünüp saati de ilerlediği hâlde ses vermiyorsa (iOS'ta böyle hata kayıtları
var) bunu uygulama fark edemez. Çıkış kapalıyken bipler de duyulmaz; onların telefonun sesinde bir karşılığı yok.
Hiçbiri gerçek bir iPhone'da denenmedi.

**13.6 Uygulama sürümü 1.11.2.** Birim testi 90, uçtan uca 190 kontrol.
