# İlaçSes

İlaç kutusundaki karekodu okuyup ilacın adını, son kullanma tarihini ve doz durumunu sesli söyleyen bir web uygulaması. Görme engelli kullanıcılar için yapıldı. CSFest 2027 ("Engelsiz Yaşam İçin Teknoloji") başvurusu.

Telefonda tarayıcıdan açılır, ana ekrana uygulama gibi eklenebilir. İlk açılıştan sonra internet olmadan da çalışır. Hiçbir veri telefondan dışarı çıkmaz.

Ekip: Mustafa Berk Aydın (geliştirme) ve Egemen Altun (sunum), Üsküdar Amerikan Lisesi. CSFest 2027 "Engelsiz Yaşam İçin Teknoloji".

## Ne yapıyor

- Kamerayı kutuya tutunca karekodu arar. Kod görününce bip sesleri başlar, kod ortaya yaklaştıkça bipler sıklaşır ve incelir. Arada "telefonu biraz sola kaydır", "yaklaştır", "sabit tut" gibi tarifler verir.
- Kod okununca ilacın adını ve son kullanma tarihini söyler: "Parol 500 miligram 20 tablet. Son kullanma tarihi Mart 2027. 4 ay var."
- Tarihi geçmiş kutuda alarm çalar ve bunu her şeyden önce söyler.
- İlaç dolabı: kullanıcı (ya da bir yakını) ilaçlarını bir kez ekler. Sonra okutulan kutu dolapta yoksa "Bu ilaç dolabında kayıtlı değil" der. Doz saati girildiyse dozun alınıp alınmadığını söyler. Aynı ilaç kısa süre önce alındıysa "Dikkat, bu ilacı 50 dakika önce aldın" uyarısı verir.
- Etken maddeyi de söyler. Okutulan ilaç, dolaptaki başka bir ilaçla aynı etken maddeyi içeriyorsa uyarır (örneğin iki farklı markanın ikisinde de parasetamol varsa). Listelerdeki yazım farkları ("dekzametazon" / "dexamethasone") ve tuz adları ("metformin hidroklorür") eşleştirmede hesaba katılır.
- Aynı ilaçtan birden çok kutu varsa tarihi en yakın olanı önce kullanmayı söyler ("Önce o kutuyu kullan"). Depolardaki FEFO (first expired, first out) kuralının evdeki karşılığı.
- Kutudaki adedi ilacın adından ("20 tablet"), günlük doz sayısını doz saatlerinden alıp stok tahmini yapar. İlaç bir haftadan kısa sürede bitecekse "reçeteni yenilemeyi unutma" der.
- "Bugünü sesli dinle": günün bütün dozlarını sırayla okur (alındı, zamanı geldi, bekliyor, alınmadı). Aynı liste ana sayfada da görünür.
- 7 günlük doz raporu: kaç dozun alındığı, uyum yüzdesi ve alınmayan dozlar. Doktora ya da bir yakına tek dokunuşla gönderilir. İlaç dolaba eklenmeden önceki günler hesaba katılmaz.
- Kimin ilacı: evde birden çok kişinin ilacı varsa her ilaca sahip yazılır ("Bu ilaç Annem için"). Farklı kişilerin ilaçları "aynı etken madde" uyarısına girmez.
- Açıldıktan sonraki kullanım süresi: göz damlası, şurup gibi ürünlerde "Bu kutuyu bugün açtım" ile açılış günü kaydedilir; süre dolunca kutu okutulduğunda alarm, ana sayfada uyarı.
- Sesli komutlar (isteğe bağlı): sonuç okunduktan sonra "aldım", "tekrar", "yeni", "bitti", "açtım", "gönder". Uygulama kendi sesini komut sanmasın diye yalnızca konuşması bitince dinler.
- Titreşimle yönlendirme (isteğe bağlı): kod ortalandıkça titreşim sıklaşır ve uzar; sesi duyamayan ya da sessiz ortamdaki kullanıcı için bip seslerinin karşılığı.
- Adla arama: kutusu elde olmayan ilaç (örneğin reçetedeki) adının ilk harfleriyle ya da etken maddeyle bulunup dolaba eklenir. 23 bin ilaçta arama telefonda, internetsiz yapılır.
- Son okutulanlar: son 30 kutu listelenir; birine dokununca sonuç yeniden açılır ve okunur.
- Üç kademe yazı boyutu (normal, büyük, çok büyük); kamera ekranı ölçeklenmez.
- Ana sayfadaki bugünkü dozlar listesinde, zamanı gelen doz için doğrudan "Aldım" düğmesi.
- Doz saatlerini telefonun takvimine her gün tekrarlanan alarm olarak ekler (.ics dosyası ya da Google Takvim bağlantısı). Uygulama kapalıyken de hatırlatma çalışır.
- Sonucu tek dokunuşla bir yakına (WhatsApp ya da paylaşım menüsü) gönderir.
- Tarihi geçmiş kutuda "çöpe ya da lavaboya atma, eczacına sor" der. Boş kutu "Bu kutu bitti" ile dolaptan düşülür.
- "Yavaş dinle": sonucu ayarlı hızın yaklaşık dörtte üçüyle yeniden okur. Sesli komutta "yavaş" demek de aynı işi yapar.
- Etken maddedeki kimya kısaltmaları açılarak okunur: "nebivolol hcl" ses motorunda harf harf okunacağı için "nebivolol hidroklorür" denir.
- İlaç listesindeki adlar olduğu gibi okunmaz, önce düzeltilir. Liste adları büyük harfle ve kısaltmalarla yazar: "UZATILMIŞ SALIMLI" (ı'lar kaybolmuş), "ENJ.ICIN SUS.ICEREN KUL.HAZIR", "IM/IV". Uygulama bunları "uzatılmış salımlı", "enjeksiyonluk için süspansiyon içeren kullanıma hazır", "kas içi ve damar içi" diye okur. Veriliş yolu ekranda kutudaki gibi (IM/IV) kalır.
- Etken madde alanında İngilizce grup adı yazan ilaçlarda ("other cold preparations", "valsartan and diuretics") Türkçesi gösterilir ve okunur: "diğer soğuk algınlığı ilaçları", "valsartan ve diüretikler".
- Kod birkaç kez bulunamazsa karekodun çoğu kutuda dar yan yüzde olduğu hatırlatılır. İki dakika hiç kod görünmezse kamera pil için kapanır.
- Kamera izni verilmemişse telefona göre (iPhone, Android, bilgisayar) adım adım izin rehberi ve "Fotoğraftan oku" seçeneği çıkar.
- Aramada kutudaki barkod numarası (8-14 hane) yazılırsa ilaç doğrudan bulunur; kontrol hanesi tutmayan numara için "rakamları kontrol et" denir.
- Yeni sürüm kendiliğinden devreye girmez: uygulama "yeni sürüm hazır" der (sesle ya da ekran okuyucuyla), kullanıcı "Şimdi güncelle"ye basınca etkinleşir. Tarama sırasında haber verilmez. Ana sayfa açık bırakılırsa doz durumu dakikada bir güncellenir.
- Görüntü kalitesi: kod okunamıyorsa nedenini sakin bir cümleyle söyler: karanlık, kutuda parlama ya da bulanıklık. Uyarılar titremesin diye histerezis var, iki uyarı arasında en az 4 saniye geçer. Eşikler sentetik görüntülerle kalibre edildi (`docs/kalite-kalibrasyon.md`).
- Kutunun yazısından tarih (OCR yedeği): kod okunduktan sonra arka planda kutunun yazısındaki "SKT/EXP" tarihi okunur (Tesseract.js, telefonda). Karekoddaki tarih her zaman esastır. Yazı yalnızca karekodla çelişirse uyarı verilir ya da karekodda tarih yoksa (çizgili barkod) bilgi olarak söylenir. Okuma güveni düşükse hiçbir şey söylenmez.
- Benzer etkili ilaç (deneysel, varsayılan kapalı): dolapta aynı ATC 4. düzey alt grubundan, etken maddesi farklı bir ilaç varsa "eczacına sor" der. ATC kodları yalnızca TİTCK listesinden; eczacı kontrolü için rapor: `docs/eczaci-kontrol.md`.
- Dolap ve geçmiş telefonda AES-GCM ile şifreli; anahtar dışarı aktarılamaz. Yedek parolayla şifrelenir. Ne korunup ne korunmadığı: `docs/tehdit-modeli.md`.
- Ekran okuyucu kullanmayan ama ekranı göremeyen biri için sesli gezinme: her ekran açılınca neresi olduğu ve neler yapılabileceği söylenir; "Dokununca oku" açıkken bir dokunuş düğmenin adını söyler, ikinci dokunuş seçer; sağ üstteki hoparlör düğmesi ekranı baştan anlatır. İlk açılış "Başlamak için dokun" ile başlar (telefonlar ilk dokunuştan önce konuşmaya izin vermez) ve üç seçeneği sesle anlatır.
- Uygulamanın kendi sesi: Türkçe ses modeli (Piper, dfki; 1.11.0'dan beri sesin Aralık 2026'da yeniden eğitilen sürümü) telefonda, tarayıcının içinde çalışır. Telefonun ayarlarına dokunmadan her telefonda aynı ses çıkar, metin telefondan çıkmaz. Bir kerelik yaklaşık 18 MB iner (veri tasarrufu açıksa inmez), sonra internetsiz çalışır. İnene kadar ya da sorun çıkarsa telefonun sesi konuşur; ekran okuyucu kipinde devreye girmez. Sayılar, saatler ve kısaltmalar uygulamanın kendi okunuş kurallarıyla yazıya çevrilir; İngilizce ve Latince ilaç adları eczanede okunduğu gibi söylenir ("amoxicillin" → amoksisilin; `data/ses-sozluk.json`, `docs/kararlar.md` bölüm 9).
- Telefonun sesi: telefondaki Türkçe sesler kaliteye göre sıralanır (doğal, gelişmiş ve ağ sesleri önde), ağ sesi internetsiz hata verirse telefondaki sese geçilir. Ayarlar'dan ses seçilir. Uzun metin cümle cümle okunur; daha doğal duraklama verir, Chrome'un uzun cümlede sesi kesmesini önler. İlaç adları telefonun sesine de aynı okunuş sözlüğüyle gider ("Coraspin" → koraspin).
- Titreşim gücü (normal, güçlü, çok güçlü). Tarayıcı titreşimin şiddetini değil süresini ayarlatır; desenlerin titreşen kısımları uzatılır, araları korunur.
- Ekran okuyucu (TalkBack, VoiceOver) kullananlar için ayrı kip, yüksek karşıtlık teması, sesle yazma. Bu kipte sesli komutlar kapalı; mikrofon ekran okuyucunun sesini komut sanabilir. Sesi duyamayanlar için titreşim dili: iki kısa titreşim tamam, iki uzun dikkat, üç uzun tehlike.

## Logo ve tanıtım sayfası

Logo gerçek bir DataMatrix'in yapısından çizildi: sol ve alt kenarda dolu "L", üst ve sağ kenarda kesik zamanlama çizgisi, sol alt köşede konuşma balonu kuyruğu. Yani konuşan bir karekod. Uygulamanın kod bulucusu da kodu bu "L" çizgisinden tanıyor. Sürümler `icons/` klasöründe: uygulama ikonu, maskelenebilir ikon, iPhone ikonu, SVG favicon, sarı-siyah yüksek karşıtlık ikonu, tek renk işaret ve 1200x630 paylaşım görseli (`og.png`).

`tanitim.html` (Türkçe) ve `en.html` (İngilizce) jüri ve kullanıcılar için tanıtım sitesi. Bölümler: neden gerekli (WHO ve Aile ve Sosyal Hizmetler Bakanlığı verileri, kaynaklarıyla), canlı deneme (ziyaretçi örnek bir kutu seçer; uygulamanın gerçek karar kodu çalışır ve sonucu sesli okur), nasıl çalışır, karekodun içi, özellikler, teknik akış ve ölçülen değerler, telefona kurulum ve QR kod, gizlilik ve erişilebilirlik beyanı, logo, sık sorulan sorular ve kaynak listesi. Telefonda açılır menü var. Sayfadaki görseller uygulamanın gerçek ekran görüntüleri; `tools/screenshots.py` bunları gerçek Chrome ve demo verisiyle yeniden üretir.

Sitede ayrıca: uygulamanın 47 saniyelik sesli gerçek kaydı (sesli betimlemeli; Türkçe ve İngilizce alt yazı, yazılı dökümü sayfada), "Sırada ne var" yol haritası, jüri ve basın kiti (kopyalanabilir kısa tanıtım, tek sayfalık PDF proje özeti, logo paketi, ekran görüntüleri), arama motorları için JSON-LD, `robots.txt`, `sitemap.xml` ve markalı `404.html`. Video `tools/record_video.py`, kit `tools/make_kit.py` ile yeniden üretilir.

Tasarım: "Frost and slate" paleti (zemin #f7f9fa, yüzey #ecf0f2, metin #1f3038, ikincil #5d6b72, vurgu #0d7480), Red Hat Display başlıklar ve Red Hat Text metin. Her ekranda tek ana düğme var (sonuç ekranında doz bekleniyorsa "Aldım", değilse "Yeni kutu okut"). Aralıklar 4-8-12-16-24-32-48-64 ölçeğinden. Metin boyu az gören kullanıcılar için 19 piksel.

## Mimari

```mermaid
flowchart LR
  subgraph Telefon["Telefon: tarayıcı, ilk açılıştan sonra internetsiz"]
    Kamera["Kamera ya da fotoğraf"] --> Tarama["scanner.js: kamera döngüsü"]
    Tarama --> Bulucu["guidance.js: kod bulucu ve yön tarifi"]
    Tarama --> Kalite["quality.js: karanlık, parlama, bulanıklık"]
    Tarama -->|kare| Cozucu["decoder-worker.js: zxing-wasm, ayrı iş parçacığı"]
    Cozucu --> GS1["gs1.js: GTIN ve AI 17 tarihi"]
    GS1 --> Karar["cabinet.js: ne söylenecek"]
    Liste[("IndexedDB: TİTCK listesi ve ATC kodları")] --> Karar
    Kasa[("kasa.js: AES-GCM şifreli dolap ve geçmiş")] <--> Karar
    Karar --> Ses["speak.js ve sound.js: ses, bip, titreşim ya da ekran okuyucu"]
    Tarama -->|okuma anındaki kare| OCR["ocr.js ve skt.js: Tesseract.js, telefonda"]
    OCR -->|yalnızca çelişki ya da karekodsuz kutu| Ses
    Bulucu --> Ses
    Kalite --> Ses
    SW["sw.js: sürümlü önbellek, onaylı güncelleme"]
  end
  TITCK["TİTCK haftalık Excel listesi"] --> GHA["GitHub Actions: indir, doğrula, sürümle"]
  GHA -->|doğrulama geçerse| Pages["GitHub Pages: ilacses.app"]
  GHA -->|geçmezse| Issue["GitHub issue, yayın yok"]
  Pages -->|uygulama dosyaları ve liste| SW
  SW --> Liste
```

Hiçbir ok telefonun dışına çıkmıyor. Uygulamanın bütün dosyaları ve ilaç listesi ilacses.app'ten bir kez iniyor, sonra her şey telefonda çalışıyor. Sıkı CSP (`connect-src 'self'`) başka bir sunucuya istek gitmesini engelliyor; uçtan uca test bunu doğruluyor.

## Neden karekod

2010'dan beri Türkiye'de satılan her ilaç kutusunda İlaç Takip Sistemi'nin karekodu (GS1 DataMatrix) var. Kodun içinde ürün numarası (GTIN), seri numarası, son kullanma tarihi ve parti numarası yazılı. Fotoğraftan yazı okumaya (OCR) göre farkı şu: karekodda hata düzeltme var ve GTIN'in kontrol hanesi doğrulanabiliyor. Yanlış okunan bir kod reddedilir, kullanıcıya yanlış tarih söylenmez. Bu yüzden OCR yalnızca yedek: karekodla çelişkiyi yakalamak ya da karekodun olmadığı durumda bilgi vermek için.

GTIN'den ilacın adını bulmak için TİTCK'nin yayımladığı ilaç listesi kullanılıyor (aşağıda nasıl yükleneceği var).

İTS Mobil uygulaması da karekodu okuyor, ama gören kullanıcı için tasarlanmış: kodu küçük bir çerçeveye hizalamak ve sonucu ekrandan okumak gerekiyor. İlaçSes'in farkı yönlendirme, sesli sonuç ve kişisel ilaç dolabı.

## Çalıştırma

Kamera yalnızca `https` ya da `localhost` adresinde açılır.

```bash
cd ilacses
python3 -m http.server 8000
# tarayıcıda: http://localhost:8000
```

Telefonda denemek için uygulamayı https ile yayımlamak gerekiyor. En kolayı GitHub Pages:

1. GitHub'da yeni bir depo aç, bu klasördeki dosyaları yükle.
2. Settings > Pages > "Deploy from a branch", dal `main`, klasör `/ (root)`.
3. Birkaç dakika sonra `https://<kullanıcı-adı>.github.io/<depo-adı>/` adresinde açılır.
4. Telefonda Chrome ile aç, menüden "Ana ekrana ekle".

## İlaç listesi

Uygulama, TİTCK'nin herkese açık "Ruhsatlı Beşeri Tıbbi Ürünler Listesi"yle birlikte gelir (titck.gov.tr > Önemli Listeler > Ruhsatlı Ürünler Listesi; haftalık XLSX). Liste her hafta güncellenir; bu yazı yazılırken 4 Aralık 2026 sürümü yayındaydı: 23.111 ilaç, her birinde barkod, ad ve etken madde, 22.599'unda geçerli ATC kodu. Kontrol hanesi tutmayan barkodlar atlanır; bunlar kutudaki karekodla zaten eşleşemez. Güncel sayı `data/ilaclar-surum.json` dosyasında. Liste ilk açılışta telefona yazılır, sonra internetsiz çalışır (gzip ile sıkıştırılmış hâli yaklaşık 450 KB).

Listeyi güncellemek için yeni Excel'i indirip:

```bash
python3 tools/build_db.py Ruhsatli_Beseri_Tibbi_Urunler_Listesi_GG.AA.YYYY.xlsx
```

`data/ilaclar.json` yenilenir. Yayımlandığında uygulama yeni sürümü fark edip telefondaki listeyi kendisi günceller.

Bunu her hafta GitHub Actions da yapıyor (`.github/workflows/titck-liste.yml`, `tools/titck_guncelle.py`): TİTCK sayfasından en yeni Excel'i indirir, doğrular (ilaç sayısı, önceki sürüme göre değişim, uzun süredir ruhsatlı kontrol ürünleri, ATC oranı, sürüm tarihi), geçerse listeyi, sürüm geçmişini (`data/liste-gecmisi.json`), eczacı raporunu ve service worker damgasını güncelleyip yayımlar. Geçmezse hiçbir şey yayımlamaz ve bir issue açar. Kullanıcı isterse Ayarlar'dan başka bir Excel/CSV de yükleyebilir.

Sunum için Ayarlar'da "Demo listesini yükle" düğmesi ve `demo.html` sayfasında yazdırılabilir demo karekodları var. Demo kodlarının tarihleri her açılışta bugüne göre üretilir: biri geçmiş, biri 16 gün sonra doluyor. Demo GTIN'leri `02` önekli; GS1'de bu önek dahili kullanıma ayrılmış, gerçek bir ürünle çakışmaz.

## Klasör yapısı

```
index.html, css/app.css     arayüz
js/app.js                   ekranlar, sonuç, dolap, ayarlar
js/gs1.js                   karekod çözümleme (GS1 AI 01/17/10/21), GTIN doğrulama
js/guidance.js              kod henüz okunmadan yerini bulan hızlı sezgisel bulucu ve yön tarifi
js/scanner.js               kamera döngüsü, kod çözme, fener, yakınlaştırma
js/decoder-worker.js        zxing-wasm ile kod çözme (ayrı iş parçacığında)
js/cabinet.js               ilaç dolabı, doz pencereleri, FEFO, stok tahmini, ne söyleneceğinin kararı
js/tr.js                    "500 MG 20 FTB" -> "500 miligram 20 film tablet" gibi Türkçe okunuş
js/reminders.js             takvim hatırlatıcısı (.ics, Google Takvim), yakına gönderme
js/speak.js, js/sound.js    konuşma, bip ve titreşim
js/ses/                     uygulamanın kendi sesi: okunuş (sayı, saat), Türkçe fonem kuralları, model iş parçacığı, oynatıcı
js/db.js                    GTIN -> ilaç adı veritabanı (IndexedDB), Excel içe aktarma
sw.js, manifest.webmanifest çevrimdışı çalışma, ana ekrana ekleme
tanitim.html, en.html       tanıtım sitesi (css/site.css, js/site.js, js/tanitim-demo.js)
img/, icons/                gerçek ekran görüntüleri, QR kod, logo ve ikonlar
js/history.js               son okutulan kutular
js/quality.js, quality-config.js   görüntü kalitesi ölçüleri ve histerezis; eşikler tools/kalibre_kalite.mjs ile üretilir
js/ocr.js, js/skt.js        Tesseract.js ile kutunun yazısı (ilk gerektiğinde yüklenir), SKT/EXP ayrıştırıcı ve karar
js/kasa.js, js/yedek.js     şifreli kasa (AES-GCM) ve parolalı yedek (PBKDF2 + AES-GCM)
.github/workflows/          haftalık TİTCK listesi iş akışı
docs/                       kararlar, tehdit modeli, teknik rapor, kalibrasyon, performans, eczacı raporu, ölçüm verileri
video/                      tanıtım videosu (mp4, sesli), alt yazılar (vtt), kapak
kit/                        jüri kiti: proje özeti (pdf), logo ve ekran paketleri (zip)
tools/                      liste dönüştürücü, demo ve test görseli üreticileri
test/                       birim testleri, sentetik sahneler, uçtan uca test
vendor/                     zxing-wasm (MIT), SheetJS (Apache-2.0), bwip-js (MIT), Tesseract.js ve çekirdeği (Apache-2.0),
                            ONNX Runtime Web (MIT), Türkçe ses modeli (CC BY-NC-SA 4.0, vendor/ses/LISANS.md)
```

## Kod bulucu nasıl çalışıyor

Kamera karesi 320 piksel genişliğe küçültülüp 8x8'lik hücrelere bölünüyor. Karekod hücrelerinde hem yatay hem dikey yönde çok sık ve keskin geçiş olur. Bu hücreler işaretlenip birleştiriliyor. Sonra kareye benzeyen, dolu, koyu piksel oranı yarıya yakın bölge seçiliyor; DataMatrix'in kenarındaki dolu "L" çizgisi bulunursa puan artıyor. Yazı satırları uzun ve ince olduğu için kare şartına takılıyor. Büyük kodlar için aynı işlem yarım ölçekte bir kez daha yapılıyor. Bir kare telefonda birkaç milisaniye sürüyor.

Bulunan bölgenin merkezi ve boyutu "sola kaydır", "yaklaştır" gibi tariflere çevriliyor. Aynı tarif 4,5 saniyeden önce tekrarlanmıyor, iki tarif arasında en az 2,2 saniye var. Kod ortada olduğu hâlde 4 saniye okunamazsa "biraz uzaklaştır, kamera netlesin" deniyor; çoğu telefon kutuya çok yaklaşınca odaklanamıyor. Bu yüzden varsayılan olarak 2x yakınlaştırma açık, telefon 15-20 cm uzakta tutulabiliyor.

## Testler

```bash
node --test test/unit.test.mjs          # birim testleri: GS1, konuşma, Türkçe okunuş, doz, FEFO, etken madde, görüntü kalitesi, performans raporu, TİTCK iş akışı, SKT ayrıştırıcı ve gerçek Tesseract, ATC, şifreli kasa, parolalı yedek
node test/eval_scenes.mjs               # 13 sentetik kutu sahnesinde bulucu ve çözücü (12/12 bulundu, 12/12 okundu, kodsuz sahnede yanlış alarm yok)
python3 -m http.server 8765 &
python3 tools/make_cam_video.py && python3 test/e2e.py   # gerçek Chrome + sahte kamera videoları; sonuç test/e2e-sonuc.json
python3 test/a11y_audit.py && python3 tools/make_a11y_page.py   # WCAG 2.1 AA denetimi, erisilebilirlik.html raporunu yeniden üretir
```

Uçtan uca test kamerayı bir video dosyasıyla taklit ediyor: önce kodsuz kutu, sonra solda bulanık kod, sonra ortada net kod. Test şunları doğruluyor: "kod görünmüyor" uyarısı, "sola kaydır" tarifi, ad ve tarihin söylenmesi, dolaba ekleme, kısa adın önce söylenmesi, aynı kutunun hemen yeniden okunması, "Aldım" sonrası çift doz uyarısı, yakına gönderme, "Bu kutu bitti", takvim dosyası, tarihi geçmiş kutuda alarm, TİTCK listesinin ilk açılışta yüklenmesi ve gerçek bir barkodda adın ve etken maddenin söylenmesi, günlük plan, 7 günlük rapor, sahip ve açılış tarihi, sesli komutla doz kaydı (konuşma tanıma taklit edilerek), adla arama, son okutulanlar, çok büyük yazıda kesilen öğe olmaması, iki dilli tanıtım sitesi ve canlı deneme, Excel içe aktarma, internetsiz açılma ve kod çözme, geçmişten açmanın yeni kayıt eklememesi, "Yavaş dinle", ekran okuyucu kipinde mikrofonun açılmaması, barkod numarasıyla arama, kamera izni rehberi, boşta kalan kameranın kapanması, güncelleme şeridi, silinen listenin geri gelmemesi ve düğmeyle geri yüklenmesi, "Bütün verileri sil", tanıtım videosu ve alt yazısı, jüri kiti dosyaları, 404 sayfası. Her ekranda axe-core ile erişilebilirlik taraması yapılıyor (ciddi ihlal yok). Sahne ve video üreticileri `tools/` klasöründe.

Ölçüm araçları: `tools/kalibre_kalite.mjs` (kalite eşikleri), `tools/olc_performans.py` (CPU yavaşlatmalı kare/sn), `tools/olc_ocr_guvenlik.mjs` (OCR ve PBKDF2 süreleri). Sonuçlar `docs/olcumler/` altında. `python3 tools/teknik_rapor.py` bunlardan `docs/teknik-rapor.md`'yi üretir.

## Erişilebilirlik

`test/a11y_audit.py` uygulamanın 14 ekranını ve penceresini açık ve yüksek karşıtlık temasında, 390 px, 320 px ve yatay telefonda; siteyi masaüstü, telefon ve 320 px'de denetler. axe-core'un yanında axe'ın ölçmediği şeylere de bakar: 320 px'de taşma (1.4.10), metin aralığı (1.4.12), Tab ile her öğeye ulaşma ve her durakta odak çerçevesi (2.1.1, 2.4.7), çerçeve ve kutu kenarı karşıtlığı (1.4.11), adsız öğe (4.1.2), ekran başlıkları (2.4.2), yön kilidi (1.3.4). İlk çalıştırmada 89 birleşimin 20'si temizdi; şimdi 92/92. `erisilebilirlik.html` 50 ölçütün her biri için durumu ve nasıl doğrulandığını yazar. Üç ölçüt (1.3.2, 4.1.2, 4.1.3) gerçek telefonda TalkBack ve VoiceOver ile denenene kadar açık; protokolü aynı sayfada.

## Bilinen sınırlar

- Uygulamanın kendi bildirimi yok; tarayıcıdaki web uygulamaları kapalıyken güvenilir bildirim gönderemiyor. Bu yüzden hatırlatma telefonun takvimine bırakılıyor. Uygulama açılınca da bekleyen dozları, bitmek üzere olan ilaçları ve süresi yaklaşan kutuları söylüyor.
- Stok tahmini, kullanıcının "Aldım"a bastığı dozlara dayanıyor. Basmayı unutursa tahmin şaşar; bu yüzden hep "yaklaşık" diye söyleniyor.
- iPhone'da titreşim ve fener tarayıcı tarafından desteklenmiyor. Ses ve bip çalışıyor.
- Geri çekilmiş ilaç (toplatma kararı) kontrolü internet ve İTS erişimi gerektiriyor; şimdilik yok.
- Uygulama doz önermez. Yalnızca kutuda yazanı ve kullanıcının girdiği saatleri okur.
- Görüntü kalitesi eşikleri ve OCR güven eşiği sentetik görüntülerle seçildi; gerçek telefon kamerasında doğrulanmadı.
- Performans ölçümleri başsız Chrome'da CPU yavaşlatmasıyla yapıldı; yavaşlatma çözücü işçiyi orantılı yavaşlatmıyor. Telefonda ölçülmedi.
- Uygulamanın kendi sesinin hızı telefonda ölçülmedi; bilgisayardaki tarayıcıda ilk ses ortanca 414 ms geliyor (`docs/olcumler/ses-tarayici.json`). Ses modelinin lisansı ticari olmayan kullanıma izin veriyor.
- Sesin anlaşılırlığı bir konuşma tanıyıcıyla (Whisper) bilgisayarda ölçüldü: uygulamanın gerçekten söylediği cümlelerde kelimelerin %97,6'sı, sayı, tarih ve doz cümlelerinde %99,4'ü doğru yazıldı. İlaç adlarında oran %90 civarında; tanıyıcı çoğu ilaç adını bilmiyor (`docs/kararlar.md`, 9.18). Tanıyıcı bir insan dinleyicinin yerini tutmaz; asıl ölçüm görme engelli kullanıcılarla yapılacak.
- Telefonu kilidi açık ele geçiren biri dolabı görebilir; uygulama içi kilit yok (`docs/tehdit-modeli.md`, T1).

## Kullanıcı testi

Uygulamayı rastgele seçtiğimiz 5 yaşlı kullanıcıya bir hafta boyunca denettik; bu sürede 20'den fazla ilaç kutusu okutuldu. Aldığımız geri bildirim olumluydu.

Sıradaki adım: görme engelli 5 kullanıcıyla, her biri kendi telefonunda ve kendi ilaç kutularıyla:
kodu bulma süresi (saniye), tarifleri anlayıp anlamadığı, kaç kutuda okuma başarısız oldu, ekran okuyucu kipinde sorun var mı.

## Tanıtım videosunun sesi

Video `tools/record_video.py` ile uygulamanın kendisinden kaydedilir. `ILACSES_PIPER` ortam değişkeni Piper'ın Türkçe ses modelini
(`tr_TR-dfki-medium.onnx` ve yanındaki `.onnx.json`) gösterirse uygulamanın her cümlesi kayıt sırasında seslendirilir, bipler
sound.js'teki frekans ve sürelerle eklenir, dokunuşlar daha kalın bir anlatıcı sesiyle betimlenir. Model 63 MB olduğu için depoda
yok: https://huggingface.co/rhasspy/piper-voices/tree/main/tr/tr_TR/dfki/medium. Veri setinin lisansı CC BY-NC-SA 4.0 (ticari olmayan
kullanım, atıf). Videodaki ses örnek bir sentez sesidir; telefonda uygulama cihazın kendi Türkçe sesini kullanır.

```
pip install piper-tts scipy
ILACSES_PIPER=/yol/tr_TR-dfki-medium.onnx python3 tools/record_video.py
python3 tools/make_en_vtt.py && python3 tools/make_transcript.py && python3 tools/burn_captions.py
```
