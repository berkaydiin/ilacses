"""docs/teknik-rapor.md: yalnızca ölçülmüş sonuçlar. Sayıların hepsi ölçüm dosyalarından okunur, elle yazılmaz.

Kaynaklar: test/e2e-sonuc.json, test/sahne-sonuc.json, test/a11y-sonuc.json, docs/olcumler/*.json, data/, birim testlerinin
çıktısı (bu araç çalıştırır). Ölçüm dosyası yoksa ilgili bölüm "ölçülmedi" diye yazılır.
Kullanım: önce testler ve ölçüm araçları, sonra python3 tools/teknik_rapor.py
"""
import json, re, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
O = ROOT / 'docs' / 'olcumler'


def load(p):
    p = ROOT / p
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


def pct(x): return f'%{round(100 * x)}'
def tr(x, d=1): return f'{x:.{d}f}'.replace('.', ',') if isinstance(x, float) else str(x)
def sn(text): return re.sub(r'(\d)\.(\d)', r'\1,\2', text)   # "1.9 sn" -> "1,9 sn"


def main():
    L = ['# Teknik rapor', '',
         'Bu rapordaki her sayı bir ölçümden geliyor ve `python3 tools/teknik_rapor.py` ile ölçüm dosyalarından üretildi.',
         'Ölçülmeyen şeyler sonda ayrıca listelendi. Ölçümlerin hepsi bu bilgisayarda yapıldı: başsız Chrome, sahte kamera,',
         'sentetik görüntüler. Gerçek telefonda ve gerçek kutuyla yapılmış ölçüm yok.', '']

    # Testler
    unit = subprocess.run(['node', '--test', 'test/unit.test.mjs'], cwd=ROOT, capture_output=True, text=True).stdout
    up, uf = re.search(r'# pass (\d+)', unit), re.search(r'# fail (\d+)', unit)
    e2e, sah, a11y = load('test/e2e-sonuc.json'), load('test/sahne-sonuc.json'), load('test/a11y-sonuc.json')
    L += ['## Testler', '', '| Test | Sonuç | Tarih |', '|---|---|---|',
          f"| Birim testleri (`node --test test/unit.test.mjs`) | {up[1] if up else '?'} geçti, {uf[1] if uf else '?'} kaldı | bu raporla birlikte |"]
    if e2e: L.append(f"| Uçtan uca (`test/e2e.py`, gerçek Chrome) | {e2e['gecen']}/{e2e['toplam']} kontrol geçti | {e2e['tarih']} |")
    if sah: L.append(f"| Sentetik kutu sahneleri: bulucu / çözücü | {sah['bulucu']}/{sah['kodlu']} buldu, {sah['cozucu']}/{sah['kodlu']} okudu, kodsuz {sah['kodsuz']} sahnede yanlış alarm {sah['yanlis_alarm']} | {sah['tarih']} |")
    if a11y:
        r = a11y['sonuclar']
        bad = [x for x in r if x['kenar_karsitligi'] or x['axe'] or x['hedef_24_alti'] or x['akis'] or x['metin_araligi'] or x['adsiz']
               or x.get('klavye', {}).get('ulasilamayan') or x.get('klavye', {}).get('cerceve_yok')]
        L.append(f"| Erişilebilirlik denetimi (WCAG 2.1 AA, `test/a11y_audit.py`) | {len(r) - len(bad)}/{len(r)} ekran-ayar birleşimi temiz | {a11y['tarih'][:10]} |")
    L.append('')

    # Görüntü kalitesi
    k = load('docs/olcumler/kalite.json')
    L += ['## Görüntü kalitesi uyarıları', '']
    if k:
        e = k['esikler']
        L += [f"{k['goruntu']} sentetik görüntüde zxing'in okuyup okuyamadığına göre seçilen eşikler (ayrıntı: `docs/kalite-kalibrasyon.md`):", '',
              '| Ölçü | Eşik | Dengeli doğruluk | Okunamayanı yakalama | Okunanı geçirme |', '|---|---|---|---|---|',
              f"| Bulanıklık (Laplasyen / varyans) | {tr(e['blur']['enter'], 3)} | {pct(k['bulanik']['ba'])} | {pct(k['bulanik']['tpr'])} | {pct(k['bulanik']['tnr'])} |",
              f"| Karanlık (ortalama parlaklık) | ayırma {tr(k['karanlik']['t'], 3)}, uygulamada {tr(e['dark']['enter'], 2)} | {pct(k['karanlik']['ba'])} | {pct(k['karanlik']['tpr'])} | {pct(k['karanlik']['tnr'])} |",
              f"| Parlama (doymuş piksel oranı) | {tr(e['glare']['enter'], 3)} | {pct(k['parlama']['ba'])} | {pct(k['parlama']['tpr'])} | {pct(k['parlama']['tnr'])} |", '',
              f"Ham Laplasyen varyansı ölçüsünün dengeli doğruluğu {pct(k['bulanik_ham']['ba'])} çıktı, ama karekodsuz keskin yazıyı bulanık sayıyordu; bu yüzden oran seçildi.",
              f"Bozulmasız {k['temiz_goruntu']} görüntüde yanlış alarm: {k['temiz_yanlis_alarm']}. Gerçekçi {k['sahne']} sahnede kötü sayılan: {len(k['sahne_kotu'])}.", '']
    if e2e:
        q = [c for c in e2e['kontroller'] if c['ad'].startswith('kalite uyarısı:')]
        if q:
            L += ['Uçtan uca: kamera sırayla karanlık, parlamalı ve bulanık kutu gösterdi (6\'şar sn). Uyarının duyulduğu an, taramanın başından:', '',
                  '| Uyarı | Süre |', '|---|---|'] + [f"| {c['ad'].replace('kalite uyarısı: ', '')} | {sn(c['ayrinti'])} |" for c in q] + ['']
    else:
        L += ['Ölçülmedi.', '']

    # Performans
    L += ['## Performans', '']
    runs = sorted(O.glob('performans-*.json'))
    if runs:
        base = {}
        for f in runs:
            for key, r in json.loads(f.read_text()).items():
                if key.startswith('temel@'): base.setdefault(r['yavaslatma'], []).append(r)
        L += ['Temel ayar (varsayılan), her çalıştırma ayrı satır. Kamera 1920x1080; "adım" ana iş parçacığında bir analiz turu;',
              '"okuma" düğmeye basıştan küçük bir karekodun kabulüne kadar (ortanca). Ayrıntı ve denenen seçenekler: `docs/performans.md`.', '',
              '| CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma (ms) |', '|---|---|---|---|---|---|']
        for rate in sorted(base):
            for r in base[rate]:
                L.append(f"| {rate}x | {tr(r['analysisFps'])} | {tr(r['stepP50'])} / {tr(r['stepP95'])} | {tr(r['decodeFps'])} | {tr(r['decodeP50'])} | {r['okuma_ms']} |")
        L += ['', 'Denenen beş seçenekten hiçbiri okuma süresini ölçüm gürültüsünün ötesinde kısaltmadı; varsayılanlar değişmedi.',
              'CDP yavaşlatması ana iş parçacığını yavaşlatıyor, çözücü işçiyi orantılı yavaşlatmıyor. SIMD denenemedi',
              '(zxing wasm dosyasında SIMD komutu yok, bu ortamda yeniden derlenemedi).', '']
    else:
        L += ['Ölçülmedi.', '']

    # OCR ve PBKDF2
    og = load('docs/olcumler/ocr-guvenlik.json')
    L += ['## OCR yedeği', '']
    if og:
        L += [f"Bu bilgisayarda Node ile ({og['makine']}), kodlar örtülerek, her görüntü 3 kez. Tesseract'ın yüklenmesi: {og['ocr']['yukleme_ms']} ms.", '',
              '| Görüntü | Okuma süreleri (ms) | Bulunan tarih | Güven | Karar |', '|---|---|---|---|---|']
        for f in ['barkod-skt', 'karekod-uyusmaz', 'karekod-bulanik-yazi']:
            r = og['ocr'][f]
            L.append(f"| {f} | {', '.join(map(str, r['sureler_ms']))} | {r['tarih'] or 'yok'} | {r['guven'] or '-'} | {r['karar']} |")
        L.append('')
    if e2e:
        o = [c for c in e2e['kontroller'] if c['ad'].startswith('OCR: karekod yokken')]
        if o: L += ['Tarayıcıda (uçtan uca, başsız Chrome): fotoğraf seçildikten sonra yazıdaki tarihin söylenmesine kadar geçen süre, '
                    'Tesseract\'ın o oturumdaki ilk yüklenmesi dahil: '
                    + '; '.join(f"{c['ad'].split('(')[-1].rstrip(')')} {sn(c['ayrinti'].replace(' (ilk yükleme dahil)', ''))}" for c in o) + '.', '']
    # Kendi ses: hız ve konuşma tanıyıcıyla anlaşılırlık
    st = load('docs/olcumler/ses-tarayici.json')
    taramalar = [(ad, load(f'docs/olcumler/telaffuz-tarama{ek}.json')) for ad, ek in
                 (('Uygulamanın söylediği cümleler', '-konusulanlar'), ('Sayı, tarih, saat, doz', '-sayilar'), ('İlaç adları, etken maddeler, sık kelimeler', ''))]
    if st or any(t for _, t in taramalar):
        L += ['## Uygulamanın kendi sesi', '']
        ondalik = lambda x, n=1: f"{x:.{n}f}".replace('.', ',')
        binlik = lambda x: f"{x:,}".replace(',', '.')
        if st:
            L += [f"Bilgisayardaki tarayıcıda (telefon değil): ilk ses ortanca {st['ilk_ses_ms_ortanca']:.0f} ms, gerçek zaman çarpanı "
                  f"{ondalik(st['gercek_zaman_carpani'], 3)} (1 saniyelik ses {st['gercek_zaman_carpani'] * 1000:.0f} ms'de üretiliyor). "
                  f"Model önbellekten {ondalik(st['yukleme_onbellekten_ms']['toplam'] / 1000)} sn'de açılıyor.", '']
        kars = load('docs/olcumler/ses-karsilastirma.json')
        rows = [(ad, t) for ad, t in taramalar if t]
        if kars:
            # 1.11.0'dan beri: sesin Aralık 2026 sürümü. Tablo iki sesi aynı metin ve aynı hızda karşılaştırır (kararlar 11. bölüm).
            yuzde = lambda k: ' ve '.join('%' + ondalik(x['kelime_hata_orani'] * 100, 2) for x in k)
            L += ['Anlaşılırlık: metin sese çevrilip bir konuşma tanıyıcıyla (Whisper large-v3-turbo, bu bilgisayarda) yeniden yazıya döküldü. '
                  "Uygulamanın sesi 1.11.0'da aynı sesin yeniden eğitilmiş sürümüne geçti; tablo iki sesi aynı metinle, aynı konuşma hızında, "
                  'ikişer koşuda karşılaştırıyor (yanlış duyulan kelime oranı).', '',
                  '| Metin kümesi | Kelime | Önceki ses | Uygulamadaki ses |', '|---|---|---|---|']
            L += [f"| {k['ad']} | {binlik(k['yeni'][0]['kelime'])} | {yuzde(k['onceki'])} | {yuzde(k['yeni'])} |" for k in kars['kumeler'].values()]
            L += ['']
        elif rows:
            L += ['Anlaşılırlık: metin sese çevrilip bir konuşma tanıyıcıyla (Whisper large-v3-turbo, bu bilgisayarda) yeniden yazıya döküldü. '
                  'Karşılaştırma için aynı metinler sesin eğitildiği eSpeak fonemleriyle de üretildi.', '',
                  '| Metin kümesi | Kelime | Yanlış duyulan (bizim kurallar) | Yanlış duyulan (eSpeak) |', '|---|---|---|---|']
            L += [f"| {ad} | {binlik(t['kelime'])} | %{ondalik(t['kelime_hata_orani_bizim_fonemler'] * 100)} | %{ondalik(t['kelime_hata_orani_espeak_fonemleri'] * 100)} |"
                  for ad, t in rows]
            L += ['']
    L += ['## Güvenlik', '']
    if og:
        L += [f"Parolalı yedek: PBKDF2-SHA-256 {og['pbkdf2']['tekrar']:,} tekrar".replace(',', '.') + f" ile şifreleme süresi, 5 deneme: {', '.join(map(str, og['pbkdf2']['sureler_ms']))} ms (bu bilgisayar).", '']
    if e2e:
        names = ['CSP: hiçbir sayfada ve akışta ihlal yok (satır içi betik/stil yok)', 'veri telefondan çıkmaz: başka hiçbir sunucuya istek yok',
                 'kasa: eski düz kayıtlar kayıpsız taşınır', 'kasa: düz metin silindi, kayıtlar şifreli']
        rows = [c for c in e2e['kontroller'] if c['ad'] in names]
        L += ['| Uçtan uca kontrol | Sonuç |', '|---|---|'] + [f"| {c['ad']} | {'geçti' if c['gecti'] else 'KALDI'} |" for c in rows] + ['']

    # Veri
    meta = load('data/ilaclar-surum.json'); d = load('data/ilaclar.json')
    if meta and d:
        atc = sum(1 for r in d['rows'] if r[3])
        L += ['## Veri', '', f"TİTCK listesi {meta['version']}: {meta['count']} ilaç, {atc} tanesinde geçerli ATC kodu (4. ya da 5. düzey). Ayrıntı: `docs/eczaci-kontrol.md`.", '']

    L += ['## Ölçülmeyenler', '',
          '- Gerçek telefonda kare/sn, okuma süresi, pil tüketimi.',
          '- Gerçek ilaç kutularında okuma başarısı, kalite uyarılarının yanlış alarm oranı, OCR doğruluğu.',
          '- Görme engelli kullanıcılarla görev süresi ve başarı.',
          '- TalkBack ve VoiceOver ile gerçek cihazda üç WCAG ölçütü (1.3.2, 4.1.2, 4.1.3).',
          '- GitHub Actions iş akışının GitHub sunucularında çalışması (TİTCK\'ye erişim).',
          '- PBKDF2\'nin telefonda süresi.',
          '- Kendi sesin telefonda üretim hızı ve gerçek dinleyicilerle anlaşılırlığı (yukarıdaki ölçüm bir konuşma tanıyıcıyla yapıldı).', '']
    (ROOT / 'docs' / 'teknik-rapor.md').write_text('\n'.join(L), encoding='utf-8')
    print('docs/teknik-rapor.md yazıldı')


if __name__ == '__main__':
    main()
