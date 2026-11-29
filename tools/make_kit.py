"""Jüri ve basın kitini üretir: kit/ilacses-proje-ozeti.pdf, kit/ilacses-logo.zip, kit/ilacses-ekranlar.zip

Kullanım (proje klasöründen, sunucu açıkken; önce tools/screenshots.py):
  python3 tools/make_kit.py BİRİM_TEST_SAYISI UÇTAN_UCA_KONTROL_SAYISI
"""
import sys, zipfile, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / 'kit'; KIT.mkdir(exist_ok=True)
unit, e2e = sys.argv[1], sys.argv[2]
AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
d = datetime.date.today()

src = (ROOT / 'tools/ozet.html').read_text(encoding='utf-8')
tmp = ROOT / 'tools/_ozet.html'
tmp.write_text(src.replace('{{TARIH}}', f'{d.day} {AYLAR[d.month - 1]} {d.year}').replace('{{BIRIM}}', unit).replace('{{UCTAN}}', e2e), encoding='utf-8')
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = b.new_page()
        pg.goto('http://localhost:8765/tools/_ozet.html'); pg.wait_for_load_state('networkidle')
        pg.evaluate('document.fonts.ready')
        over = pg.evaluate("(() => { const m = document.querySelector('main'); return m.scrollHeight - m.clientHeight; })()")
        if over > 1: raise SystemExit(f'Özet bir sayfaya sığmıyor ({over}px taşıyor)')
        pg.pdf(path=str(KIT / 'ilacses-proje-ozeti.pdf'), format='A4', print_background=True, margin={'top': '0', 'right': '0', 'bottom': '0', 'left': '0'})
        pg.set_viewport_size({'width': 794, 'height': 1123})
        pg.screenshot(path='/tmp/ilacses-ozet.png')
        b.close()
finally:
    tmp.unlink(missing_ok=True)

with zipfile.ZipFile(KIT / 'ilacses-logo.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f, n in [('img/logo.svg', 'ilacses-ikon.svg'), ('img/logo-karsitlik.svg', 'ilacses-ikon-karsitlik.svg'), ('icons/mark.svg', 'ilacses-isaret.svg'),
                 ('icons/icon-512.png', 'ilacses-ikon-512.png'), ('icons/icon-192.png', 'ilacses-ikon-192.png'), ('icons/og.png', 'ilacses-paylasim-gorseli.png')]:
        z.write(ROOT / f, n)
    z.writestr('OKUBENI.txt', 'İlaçSes logo paketi\n\nRenkler: petrol mavisi #0d7480, koyu #1f3038, zemin #f7f9fa. Yüksek karşıtlık: sarı #ffd400, siyah #000000.\n'
               'Yazı tipi: Red Hat Display (başlık), Red Hat Text (metin).\n'
               'Logo bir DataMatrix karekodun yapısından çizildi; sol alt köşedeki kuyruk onu konuşma balonuna çevirir.\n'
               'Logoyu döndürmeden, oranını bozmadan ve renklerini değiştirmeden kullanın.\n')

SHOTS = [('ekran-karsilama', 'ilk açılış: ekran okuyucu sorusu'), ('ekran-ana-sayfa', 'ana sayfa ve bugünkü dozlar'), ('ekran-tarama', 'tarama ve yön tarifi'),
         ('ekran-sonuc', 'sonuç: dolaptaki ilaç'), ('ekran-tehlike', 'sonuç: tarihi geçmiş kutu'), ('ekran-dolap', 'ilaç dolabı'), ('ekran-karsitlik', 'yüksek karşıtlık teması')]
with zipfile.ZipFile(KIT / 'ilacses-ekranlar.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for i, (f, desc) in enumerate(SHOTS, 1):
        z.write(ROOT / f'img/{f}.png', f'{i:02d}-{f}.png')
    z.writestr('OKUBENI.txt', 'İlaçSes ekran görüntüleri (uygulamanın gerçek ekranları, 390x844 telefon, 2x)\n\n' +
               '\n'.join(f'{i:02d}-{f}.png: {desc}' for i, (f, desc) in enumerate(SHOTS, 1)) + '\n')
for f in sorted(KIT.iterdir()):
    print(f'{f.name}: {f.stat().st_size // 1024} KB')
