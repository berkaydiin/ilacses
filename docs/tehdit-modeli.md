# Tehdit modeli

İlaçSes'in sunucusu yok. Bütün veri kullanıcının telefonunda, tarayıcının içinde duruyor. Bu belge neyi
koruduğumuzu, kime karşı koruduğumuzu ve nerede korumadığımızı yazıyor. "Korumuyor" diye yazılan yerler
bilerek bırakılmış boşluklar; her birinin gerekçesi yanında.

## Korunan şeyler

| Varlık | Nerede | Neden hassas |
|---|---|---|
| İlaç dolabı: ilaç adları, takma adlar ("Tansiyon ilacım"), doz saatleri, kutular, kişi adları ("annem") | Şifreli kasa (IndexedDB, AES-GCM) | Kişinin hangi hastalık için ilaç kullandığını ele verir |
| Doz kayıtları (son 90 gün) | Şifreli kasa | Tedaviye uyum, günlük düzen |
| Son okutulan 30 kutu | Şifreli kasa | Aynı |
| Ayarlar | localStorage, düz metin | "Görmeden kullanım" seçimi kişinin görme durumu hakkında ipucu verir (aşağıda) |
| Yedek dosyası | Kullanıcının indirdiği yer | Dolabın tamamı |
| Kamera görüntüsü | Yalnızca bellekte, anlık | Kutunun üstündeki her şey |
| İlaç listesi (TİTCK) | IndexedDB, düz metin | Kamuya açık veri, gizli değil |

## Güven sınırları

1. **Telefonun tarayıcısı.** Aynı kaynaktan (ilacses.app) çalışan kod verinin tamamına erişir; bu kod
   güvenilir kabul ediliyor.
2. **GitHub Pages.** Uygulamanın kodu buradan geliyor. Hesap ele geçirilirse bütün kullanıcılara farklı kod
   gidebilir.
3. **TİTCK listesi.** İlaç adları ve ATC kodları dışarıdan geliyor; içerik güvenilmeyen veri gibi ele alınıyor.
4. **GitHub Actions.** Haftalık iş akışı listeyi indirip depoya yazıyor. İzinleri: `contents: write`,
   `issues: write`.
5. **Depodaki üçüncü taraf kütüphaneler:** zxing-wasm, Tesseract.js ve çekirdeği, bwip-js, SheetJS. Hepsi
   `vendor/` içinde, sabit sürümde, bu siteden sunuluyor; CDN yok.

## Tehditler ve önlemler

| # | Tehdit | Önlem | Kalan risk |
|---|---|---|---|
| T1 | Kilidi açık telefonu eline alan biri uygulamayı açar, dolabı görür | Yok. Uygulama içi PIN eklenmedi (aşağıda gerekçe) | **Yüksek.** Telefon kilidi tek korumadır |
| T2 | Telefonun dosyalarına erişen biri (adli kopya, root, yedekleme aracı) tarayıcı verisini okur | Dolap ve geçmiş AES-GCM 256 ile şifreli. Anahtar dışarı aktarılamaz (`extractable: false`) | **Orta.** Anahtar da aynı tarayıcı profilinde, IndexedDB'de duruyor. Profili bütünüyle kopyalayan kararlı bir saldırgan, tarayıcıyı kullanarak veriyi çözebilir. Şifreleme düz metnin dosyalarda, tanılama dökümlerinde ya da kopyalanan localStorage içinde görünmesini önlüyor; kararlı saldırgana karşı tam koruma değil |
| T3 | Yedek dosyası sızar (mesajla gönderilir, buluta yüklenir, kaybolan USB) | Yedek parolayla şifreli: PBKDF2-SHA-256, 600.000 tekrar, 16 bayt tuz, AES-GCM 256. Parolasız yedek artık üretilmiyor | **Düşük-orta.** Zayıf parolada çevrimdışı tahmin denemesi mümkün (en az 8 karakter isteniyor). Eski parolasız yedekler hâlâ geri yüklenebiliyor (geri uyumluluk) |
| T4 | Kod enjeksiyonu (XSS): ilaç adı, karekod içeriği ya da OCR metni sayfaya kod olarak girer | Dışarıdan gelen her metin DOM'a `textContent` ile yazılıyor. Tek `innerHTML` sabit bir metin. Sıkı CSP: yalnızca kendi kaynağından betik, satır içi betik/stil yok, `eval` yok (yalnızca `wasm-unsafe-eval`), `connect-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'` | **Düşük.** Enjeksiyon olsa bile CSP dışarıya veri gönderilmesini ve dış betik yüklenmesini engeller. CSP `<meta>` ile verildiği için `frame-ancestors` ve raporlama yok |
| T5 | Veri telefondan çıkar (analitik, CDN, OCR servisi) | Sunucu yok, analitik yok, CDN yok. OCR (Tesseract) telefonda çalışıyor. CSP `connect-src 'self'` | **Çok düşük.** Uçtan uca test, bütün akışlarda başka bir sunucuya tek istek gitmediğini doğruluyor |
| T6 | Kötü niyetli karekod (çok uzun, bozuk, kontrol karakterli) | GS1 ayrıştırıcı biçimi ve GTIN kontrol hanesini doğruluyor; tutmayan okuma reddediliyor. Metin `textContent` ile yazılıyor | Düşük |
| T7 | TİTCK listesi bozuk ya da yanlış gelir | İş akışı yayımlamadan önce doğruluyor: sayı, değişim oranı, kontrol ürünleri, sürüm tarihi, ATC oranı. Geçmezse yayımlamıyor ve issue açıyor | **Orta.** Doğrulama biçimi ve büyüklüğü kontrol ediyor, her ilaç adının doğruluğunu değil. Yanlış bir ad söylenebilir. Karekoddaki tarih listeye bağlı değil |
| T8 | Tedarik zinciri: kütüphane güncellemesiyle kötü kod gelir | Kütüphaneler depoda sabit sürümde, `package-lock.json` var, CDN yok | **Orta.** Kütüphane güncellenirken içerik gözden geçirilmeli; otomatik güncelleme yok |
| T9 | GitHub hesabı ele geçirilir, site değiştirilir | İş akışı izinleri en az düzeyde | **Düşük olasılık, yüksek etki.** Hesapta iki adımlı doğrulama açık olmalı (senin kontrol etmen gereken bir ayar) |
| T10 | Eski ya da kurcalanmış önbellek | Service worker önbellek adı dosya özetinden üretiliyor. Yeni sürüm kullanıcı onaylayınca etkinleşiyor | Düşük |
| T11 | Kulak misafiri: ilaç adı yüksek sesle söylenir | Doğası gereği. Ekran okuyucu kipi ve kulaklık kullanılabilir | Kullanıcının ortamına bağlı |
| T12 | Parola yüksek sesle okunur ya da ekrandan görülür | Parola kutusunun içeriği hiçbir kipte sesli okunmuyor ("Parolayı göster" açıkken de); test var. Parola hiçbir yere yazılmıyor | Düşük |
| T13 | Kamera görüntüsü saklanır | Yalnızca okuma anındaki kare, OCR için bellekte tutuluyor; diske ya da ağa gitmiyor | Çok düşük |
| T14 | Şifreli kayıt bozulur, kullanıcı dolabını kaybeder | Çözülemeyen kayıt silinmiyor, `bozuk:` önekiyle kenara alınıyor. Eski düz kayıtlar ancak şifreli kopya geri okunup birebir doğrulandıktan sonra siliniyor | **Düşük.** Kenardaki bozuk kaydı geri getiren bir arayüz yok |
| T15 | Tıklama tuzağı (sayfanın başka bir sitenin içine gömülmesi) | GitHub Pages başlık ayarına izin vermiyor; `<meta>` ile `frame-ancestors` çalışmıyor. Geri alınamaz tek eylem ("Bütün verileri sil") ayrıca onay istiyor | Düşük |

## Bilerek yapılmayanlar

- **Uygulama içi PIN ya da parola (T1):** Görme engelli bir kullanıcının her açılışta parola yazması,
  uygulamanın asıl işini (hızlıca kutuyu okutmak) zorlaştırır. Telefonun kendi kilidi bu işi daha iyi
  yapıyor. İsteğe bağlı bir kilit, WebAuthn (parmak izi) ile anahtarı sarmalayarak eklenebilir; bu bir
  sonraki adım.
- **Ayarların şifrelenmesi:** Ayarlar uygulama açılırken, kasa açılmadan önce lazım; örneğin hangi kipte
  konuşulacağı. "Görmeden kullanım" seçimi düz metinde. Bu, kişinin görme durumu hakkında ipucu veriyor.
  Kabul edilen bir risk.
- **İlaç listesinin şifrelenmesi:** Kamuya açık veri.
- **Sunucu:** Yok, eklenmedi.

## Testler

- Birim testleri (test/unit.test.mjs):
  - kayıpsız taşıma, doğrulama başarısız olunca düz metnin korunması, bozuk kaydın kenara alınması;
  - IndexedDB yoksa eski davranış;
  - anahtarın dışarı aktarılamaması, şifreli veride ilaç adının geçmemesi;
  - parolalı yedekte doğru ve yanlış parola, kısa parola, bozulmuş dosya, eski yedeğin açılması.
- Uçtan uca testler (test/e2e.py):
  - gerçek tarayıcıda eski düz kayıtların taşınması;
  - bütün sayfalarda ve tarama, OCR, ayarlar akışlarında sıfır CSP ihlali;
  - başka sunucuya sıfır istek;
  - iki kipte parolalı yedek, kısa ve yanlış parola;
  - parolanın sesli okunmaması.
