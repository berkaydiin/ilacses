"""erisilebilirlik.html: WCAG 2.1 AA uygunluk raporu. Denetim sonucu test/a11y-sonuc.json'dan okunur.
Kullanım: python3 test/a11y_audit.py && python3 tools/make_a11y_page.py"""
import json, html
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
audit = json.loads((ROOT / 'test/a11y-sonuc.json').read_text())
res = audit['sonuclar']
n_all = len(res)
n_clean = sum(1 for r in res if not (r['axe'] or r['hedef_24_alti'] or r['akis'] or r['metin_araligi'] or r['adsiz'] or r.get('kenar_karsitligi')
              or r.get('klavye', {}).get('ulasilamayan') or r.get('klavye', {}).get('cerceve_yok')))
screens = len({r['ekran'] for r in res if not r['ayar'].startswith('site')})
import re
version = re.search(r"VERSION = '([\d.]+)'", (ROOT / 'js/app.js').read_text()).group(1)
AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
y, m, d = audit['tarih'][:10].split('-'); tarih = f'{int(d)} {AY[int(m) - 1]} {y}'

U, N, T = 'Uyuyor', 'Uygulanmaz', 'Telefonda doğrulanacak'
# (no, ad, düzey, durum, nasıl doğrulandı)
ROWS = [
 ('1.1.1', 'Metin dışı içerik', 'A', U, 'Bütün görsellerde açıklama, süs görselleri gizli; kamera görüntüsü ekran okuyucudan gizli, yerine sesli tarif. axe ve denetim aracı.'),
 ('1.2.1', 'Yalnız ses ve yalnız video', 'A', N, 'Sitede yalnız sesten ya da yalnız görüntüden oluşan medya yok; tanıtım videosu sesli ve görüntülü.'),
 ('1.2.2', 'Altyazılar (kayıtlı)', 'A', U, 'Videodaki her cümle ve önemli sesler (yön bulma bipleri, onay sesi) Türkçe ve İngilizce alt yazıda.'),
 ('1.2.3', 'Sesli betimleme ya da alternatif', 'A', U, 'Videoda sesli betimleme var; yazılı döküm de ekranda olanları anlatıyor.'),
 ('1.2.4', 'Altyazılar (canlı)', 'AA', N, 'Canlı yayın yok.'),
 ('1.2.5', 'Sesli betimleme (kayıtlı)', 'AA', U, 'Konuşmanın anlatmadığı dokunuşları ve ekran geçişlerini, konuşma aralarında ayrı bir anlatıcı sesi betimliyor.'),
 ('1.3.1', 'Bilgi ve ilişkiler', 'A', U, 'Başlık düzeni, form etiketleri, fieldset/legend, tanım listeleri. axe.'),
 ('1.3.2', 'Anlamlı sıra', 'A', T, 'DOM sırası görsel sırayla aynı (kod incelemesi). TalkBack ve VoiceOver ile okuma sırası telefonda denenecek.'),
 ('1.3.3', 'Duyusal özellikler', 'A', U, 'Talimatlar düğmenin adını söylüyor ("Kutuyu okut"), boyutunu ya da yerini değil. Denetimde bulunup düzeltildi.'),
 ('1.3.4', 'Yön', 'AA', U, 'Uygulama dikey konuma kilitlenmiyor; bütün ekranlar yatay telefonda da denetlendi. Denetimde bulunup düzeltildi.'),
 ('1.3.5', 'Giriş amacını belirleme', 'AA', N, 'Kullanıcının kendi kişisel bilgisini (ad, e-posta, adres) isteyen alan yok.'),
 ('1.4.1', 'Renk kullanımı', 'A', U, 'Uyarılar renkle birlikte yazıyla ve sesle de veriliyor; tehlike, dikkat ve tamam için ayrı titreşim.'),
 ('1.4.2', 'Ses denetimi', 'A', U, 'Uzun konuşmayı başlatan düğme konuşma sürerken "Sustur" oluyor; Escape tuşu da susturuyor. Denetimde bulunup eklendi.'),
 ('1.4.3', 'Karşıtlık (en az)', 'AA', U, 'Metin karşıtlığı açık ve yüksek karşıtlık temasında en az 4,5:1. axe, her ekranda iki temada.'),
 ('1.4.4', 'Metni yeniden boyutlandırma', 'AA', U, 'Uygulamada üç kademe yazı boyutu; tarayıcı yakınlaştırması kapatılmadı. 320 px genişlikte (yüzde 400 yakınlaştırmaya denk) taşma yok.'),
 ('1.4.5', 'Metin görselleri', 'AA', U, 'Logo dışında yazı içeren görsel yok.'),
 ('1.4.10', 'Yeniden akış', 'AA', U, '320 px genişlikte yatay kaydırma yok; kamera görüntüsü istisna. Denetim aracı; menü taşması bulunup düzeltildi.'),
 ('1.4.11', 'Metin dışı karşıtlık', 'AA', U, 'Odak çerçevesi zeminle 4,8:1, yazı kutusu kenarları 5:1. Denetim aracı ölçüyor; ikisi de bulunup düzeltildi.'),
 ('1.4.12', 'Metin aralığı', 'AA', U, 'Satır, harf, kelime ve paragraf aralığı artırılınca kesilen ya da taşan metin yok. Denetim aracı her ekranda.'),
 ('1.4.13', 'Üzerine gelince ya da odakta açılan içerik', 'AA', N, 'Araç ipucu ya da açılır içerik yok.'),
 ('2.1.1', 'Klavye', 'A', U, 'Her etkileşimli öğeye Tab ile ulaşılıyor. Denetim aracı her ekranda Tab sırasını izliyor.'),
 ('2.1.2', 'Klavye tuzağı yok', 'A', U, 'Pencereler Escape ile kapanıyor; Tab döngüsü denetlendi.'),
 ('2.1.4', 'Karakter kısayolları', 'A', N, 'Tek harfli kısayol yok.'),
 ('2.2.1', 'Zamanlama ayarlanabilir', 'A', U, '"Geri al" süresiz duruyor (eskiden 30 saniyeydi, düzeltildi). İki dakika kod görülmezse kamera kapanıyor ama tek dokunuşla yeniden açılıyor; veri kaybı yok.'),
 ('2.2.2', 'Duraklat, durdur, gizle', 'A', U, 'Kendiliğinden hareket eden içerik yok; video yalnızca kullanıcı başlatınca oynuyor.'),
 ('2.3.1', 'Üç parlama', 'A', U, 'Yanıp sönen içerik yok.'),
 ('2.4.1', 'Blokları atlama', 'A', U, 'Sitede "İçeriğe geç" bağlantısı; uygulamada ana bölge (main) ve menü (nav) işaretli.'),
 ('2.4.2', 'Sayfa başlığı', 'A', U, 'Her ekranın kendi başlığı var ("İlaç dolabım · İlaçSes", sonuçta ilacın adı). Denetimde bulunup düzeltildi.'),
 ('2.4.3', 'Odak sırası', 'A', U, 'Ekran değişince odak yeni ekranın başlığına gidiyor; pencereler odağı içinde tutuyor.'),
 ('2.4.4', 'Bağlantı amacı', 'A', U, 'Tekrarlanan "Düzenle", "Aldım" düğmelerinin erişilebilir adında ilacın adı var. axe.'),
 ('2.4.5', 'Birden çok yol', 'AA', U, 'Menü, ana sayfa bağlantıları ve sitede sayfa içi menü.'),
 ('2.4.6', 'Başlıklar ve etiketler', 'AA', U, 'Kod ve metin incelemesi.'),
 ('2.4.7', 'Odak görünür', 'AA', U, 'Her odakta kalın çerçeve; iç düğmeli denetimlerde (saat, video) saran öğede. Denetim aracı her durakta ölçüyor; eksikler bulunup düzeltildi.'),
 ('2.5.1', 'İşaretçi hareketleri', 'A', U, 'Çok parmaklı ya da yol çizen hareket yok.'),
 ('2.5.2', 'İşaretçi iptali', 'A', U, 'Bütün işlemler parmak kalkınca çalışıyor.'),
 ('2.5.3', 'Ad içinde etiket', 'A', U, 'Ekrandaki yazı erişilebilir adın içinde geçiyor. axe ve kod incelemesi.'),
 ('2.5.4', 'Hareketle çalıştırma', 'A', N, 'Telefonu sallamak gibi hareketle çalışan işlem yok.'),
 ('3.1.1', 'Sayfanın dili', 'A', U, 'lang="tr" (İngilizce sayfada "en").'),
 ('3.1.2', 'Bölümlerin dili', 'AA', U, 'Dil değiştiren bağlantı ve metinlerde lang işaretli.'),
 ('3.2.1', 'Odaklanınca', 'A', U, 'Odak almak bağlam değiştirmiyor.'),
 ('3.2.2', 'Girdi yapılınca', 'A', U, 'Ayar değişince yalnızca görünüm değişiyor; ekran değişmiyor.'),
 ('3.2.3', 'Tutarlı gezinme', 'AA', U, 'Menü her ekranda aynı yerde.'),
 ('3.2.4', 'Tutarlı tanımlama', 'AA', U, 'Aynı işlev her yerde aynı adla ("Aldım", "Düzenle").'),
 ('3.3.1', 'Hata tanımlama', 'A', U, 'Boş ilaç adı ekranda yazılı ve sesle bildiriliyor, alan hatalı olarak işaretleniyor. Denetimde bulunup düzeltildi.'),
 ('3.3.2', 'Etiketler ya da talimatlar', 'A', U, 'Her alanın görünür etiketi ve kısa açıklaması var.'),
 ('3.3.3', 'Hata önerisi', 'AA', U, 'Örneğin geçersiz barkod numarasında "rakamları kontrol et".'),
 ('3.3.4', 'Hata önleme', 'AA', U, 'Silme işlemleri onay istiyor; doz kaydı geri alınabiliyor.'),
 ('4.1.1', 'Ayrıştırma', 'A', U, 'WCAG 2.2\'de kaldırıldı; yinelenen kimlik ve geçersiz ARIA axe ile denetleniyor.'),
 ('4.1.2', 'Ad, rol, değer', 'A', T, 'Erişilebilirlik ağacında adsız düğme ya da alan yok (denetim aracı). Gerçek TalkBack ve VoiceOver okunuşu telefonda denenecek.'),
 ('4.1.3', 'Durum mesajları', 'AA', T, 'Sonuç, uyarı ve arama durumu canlı bölgelerle duyuruluyor (kod incelemesi). Ekran okuyucunun bunları kesmeden okuduğu telefonda denenecek.'),
]
counts = {k: sum(1 for r in ROWS if r[3] == k) for k in (U, N, T)}
rows_html = '\n'.join(
    f'          <tr><th scope="row">{no}</th><td data-label="Ölçüt">{html.escape(name)}</td><td data-label="Düzey">{lvl}</td><td data-label="Durum"><span class="st st--{ {U: "ok", N: "na", T: "wait"}[st] }">{st}</span></td><td data-label="Nasıl doğrulandı">{html.escape(how)}</td></tr>'
    for no, name, lvl, st, how in ROWS)

PROTO = [
 ('TalkBack (Android) açık, "Ekran okuyucu" kipi', [
   'İlk açılış sorusu okunuyor mu, iki seçenek de ayrı ayrı seçilebiliyor mu?',
   '"Kutuyu okut" düğmesi bulunuyor mu; tarama ekranına geçince "Tarama açık" duyuluyor mu?',
   'Yön tarifleri ("sola kaydır") TalkBack tarafından okunuyor mu, birbirini kesiyor mu?',
   'Kod okununca sonuç cümlesi bir kez ve kesilmeden okunuyor mu?',
   'Tarihi geçmiş demo kutusunda uyarı her şeyden önce mi geliyor?',
   '"Aldım", "Geri al", "Dolabıma ekle" düğmeleri adlarıyla okunuyor mu?',
   'İlaç ara ekranında sonuç sayısı duyuruluyor mu, sonuçlar arasında kaydırarak gezilebiliyor mu?',
   'Düzenleme formunda ad boş bırakılınca hata okunuyor mu?',
 ]),
 ('VoiceOver (iPhone) açık, "Ekran okuyucu" kipi', ['Yukarıdaki maddelerin aynısı.', 'Ana ekrana eklenmiş uygulamada kamera izni isteniyor mu, rehber çıkıyor mu?']),
 ('Ekran okuyucu kapalı, "Uygulama konuşsun" kipi', [
   'Sonuç konuşurken "Sustur" çalışıyor mu?',
   '"Yavaş dinle" anlaşılır mı, fazla mı yavaş?',
   'Telefon yatayken bütün ekranlar kullanılabiliyor mu?',
   'Telefonun yazı boyutu en büyükteyken uygulamadaki "Çok büyük" ile birlikte kesilen yazı var mı?',
 ]),
]
proto_html = '\n'.join(f'        <h3>{html.escape(h)}</h3>\n        <ol class="proto">\n' + '\n'.join(f'          <li>{html.escape(x)}</li>' for x in items) + '\n        </ol>' for h, items in PROTO)

page = f'''<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Erişilebilirlik uygunluk raporu · İlaçSes</title>
  <meta name="description" content="İlaçSes'in WCAG 2.1 AA ölçütlerine göre ölçüt ölçüt uygunluk durumu ve nasıl doğrulandığı.">
  <meta name="theme-color" content="#0d7480">
  <link rel="icon" href="icons/favicon.svg" type="image/svg+xml">
  <link rel="canonical" href="https://ilacses.app/erisilebilirlik.html">
  <link rel="stylesheet" href="css/site.css">
  <!-- Bu sayfa tools/make_a11y_page.py ile üretilir; elle düzenleme bir sonraki üretimde silinir -->
</head>
<body>
  <a class="skip" href="#ana">İçeriğe geç</a>
  <header class="top">
    <div class="wrap top__in">
      <a class="brand" href="tanitim.html"><svg width="36" height="36" viewBox="7 8 50 50" aria-hidden="true"><path fill="currentColor" d="M12 8h5v5h-5zM12 13h5v5h-5zM12 18h5v5h-5zM12 23h5v5h-5zM12 28h5v5h-5zM12 33h5v5h-5zM12 38h5v5h-5zM12 43h5v5h-5zM17 43h5v5h-5zM22 8h5v5h-5zM22 18h5v5h-5zM22 28h5v5h-5zM22 33h5v5h-5zM22 43h5v5h-5zM27 18h5v5h-5zM27 43h5v5h-5zM32 8h5v5h-5zM32 23h5v5h-5zM32 28h5v5h-5zM32 43h5v5h-5zM37 18h5v5h-5zM37 33h5v5h-5zM37 43h5v5h-5zM42 8h5v5h-5zM42 43h5v5h-5zM47 13h5v5h-5zM47 23h5v5h-5zM47 33h5v5h-5zM47 43h5v5h-5zM12 48v10l12-10z"/></svg>İlaçSes</a>
      <a class="btn btn--secondary" href="tanitim.html">Tanıtım sayfasına dön</a>
    </div>
  </header>
  <main id="ana">
    <section class="band" aria-labelledby="h1">
      <div class="wrap">
        <div class="head">
          <h1 id="h1" class="h1--page">Erişilebilirlik uygunluk raporu</h1>
          <p>İlaçSes uygulaması ve tanıtım sitesi, WCAG 2.1 AA düzeyindeki 50 ölçüte göre. Son denetim: {tarih}, sürüm {version}.</p>
        </div>
        <dl class="facts facts--compact">
          <div><dt>{counts[U]}</dt><dd>ölçüt uyuyor, otomatik denetim ve kod incelemesiyle doğrulandı</dd></div>
          <div><dt>{counts[N]}</dt><dd>ölçüt uygulanmıyor (örneğin canlı yayın yok)</dd></div>
          <div><dt>{counts[T]}</dt><dd>ölçüt gerçek telefonda TalkBack ve VoiceOver ile doğrulanacak; bu yapılana kadar "uyuyor" denmiyor</dd></div>
        </dl>

        <h2 class="sub">Nasıl denetlendi</h2>
        <p>Her sürümde <code>test/a11y_audit.py</code> uygulamanın {screens} ekranını ve penceresini, siteyi ve demo sayfasını gerçek Chrome'da açar. Uygulama ekranları açık ve yüksek karşıtlık temasında, 390 px telefon, 320 px dar ekran ve yatay telefonda ayrı ayrı denetlenir. Toplam {n_all} birleşimin {n_clean}'i temiz çıktı.</p>
        <ul class="checks">
          <li>axe-core ile WCAG 2.0, 2.1 ve 2.2 AA kuralları</li>
          <li>320 px'de yatay kaydırma ve taşan öğe (1.4.10)</li>
          <li>Satır, harf, kelime ve paragraf aralığı artırılınca kesilme (1.4.12)</li>
          <li>Tab ile her öğeye ulaşma, tuzak, her durakta odak çerçevesi ve çerçevenin zeminle karşıtlığı (2.1.1, 2.1.2, 2.4.7, 1.4.11)</li>
          <li>Yazı kutusu kenarlarının karşıtlığı (1.4.11)</li>
          <li>Dokunma hedefleri: uygulamada hepsi en az 44 px</li>
          <li>Erişilebilirlik ağacında adsız düğme ya da alan (4.1.2)</li>
          <li>Her ekranın ayrı başlığı (2.4.2) ve ekranı dikeye kilitlememe (1.3.4)</li>
        </ul>
        <p class="note">İlk denetimde 89 birleşimin 20'si temizdi. Bulunan sorunlar ve düzeltmeler aşağıdaki tabloda "bulunup düzeltildi" diye geçiyor. Otomatik denetim bir ekran okuyucu kullanıcısının deneyimini tam ölçemez; bu yüzden üç ölçüt telefonda test edilene kadar açık bırakıldı.</p>

        <h2 class="sub">Ölçüt ölçüt</h2>
        <div class="wcag-wrap">
          <table class="codes wcag">
            <caption class="vh">WCAG 2.1 AA ölçütleri, durumları ve nasıl doğrulandıkları</caption>
            <thead class="vh-narrow"><tr><th scope="col">No</th><th scope="col">Ölçüt</th><th scope="col">Düzey</th><th scope="col">Durum</th><th scope="col">Nasıl doğrulandı</th></tr></thead>
            <tbody>
{rows_html}
            </tbody>
          </table>
        </div>

        <h2 class="sub" id="protokol">Telefonda test protokolü</h2>
        <p>Açık kalan üç ölçüt bu adımlarla kapanacak. Her madde için sonuç (çalıştı, çalışmadı, takıldı) ve telefon modeli not edilir; sonuçlar bu sayfaya eklenir.</p>
{proto_html}

        <h2 class="sub">Geri bildirim</h2>
        <p>Uygulamayı ekran okuyucuyla kullanırken takıldığın bir yer olursa <a href="https://github.com/berkaydiin/ilacses/issues">GitHub'daki sorun listesine</a> yazabilirsin. Hangi telefonu ve ekran okuyucuyu kullandığını eklersen sorunu tekrarlamak kolaylaşır.</p>
      </div>
    </section>
  </main>
  <footer class="foot">
    <nav class="wrap foot__line foot__inline" aria-label="Bağlantılar">İlaçSes · CSFest 2027 · <a href="tanitim.html">Tanıtım sayfası</a> · <a href="index.html">Uygulama</a></nav>
  </footer>
</body>
</html>
'''
(ROOT / 'erisilebilirlik.html').write_text(page, encoding='utf-8')
print(counts, n_clean, n_all)
