"""Sitenin adresini değiştirir: GitHub adresinden kendi alan adına (ya da geri).

Kullanım (proje klasöründen):
  python3 tools/set_domain.py ilacses.com      # kendi alan adına geç
  python3 tools/set_domain.py github           # berkaydiin.github.io/ilacses adresine geri dön

Yaptıkları:
  - Paylaşım görseli, arama motoru bilgisi (canonical, JSON-LD), site haritası, robots.txt,
    PDF özetteki bağlantılar ve erişilebilirlik raporundaki adresler yeni adrese çevrilir
  - 404 sayfasındaki yollar düzeltilir (GitHub adresinde /ilacses/, kendi alan adında /)
  - Uygulamaya giden QR kod yeniden üretilir
  - GitHub Pages için CNAME dosyası yazılır (github seçilirse silinir)
Sonra: python3 tools/make_kit.py ... ile PDF'i yeniden üret, commit ve push.
"""
import re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GITHUB = ('https://berkaydiin.github.io/ilacses/', 'berkaydiin.github.io/ilacses', '/ilacses/')
FILES = ['index.html', 'tanitim.html', 'en.html', 'erisilebilirlik.html', '404.html', 'sitemap.xml', 'robots.txt',
         'tools/ozet.html', 'tools/make_a11y_page.py', 'test/e2e.py']

arg = (sys.argv[1] if len(sys.argv) > 1 else '').strip().lower()
if not arg:
    sys.exit(__doc__)
cname = ROOT / 'CNAME'
current = cname.read_text().strip() if cname.exists() else None
old = GITHUB if not current else (f'https://{current}/', current, '/')

if arg == 'github':
    new = GITHUB
else:
    domain = re.sub(r'^https?://', '', arg).strip('/')
    if not re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+', domain):
        sys.exit(f'Geçersiz alan adı: {arg}')
    new = (f'https://{domain}/', domain, '/')

if old == new:
    sys.exit('Adres zaten bu.')

for f in FILES:
    p = ROOT / f
    if not p.exists():
        continue
    s = p.read_text(encoding='utf-8')
    t = s.replace(old[0], new[0]).replace(old[1], new[1])
    if f in ('404.html', 'test/e2e.py'):
        # 404 sayfası alt klasörde de açılabildiği için yollar köke göre yazılı; yalnızca bu yollar değişir
        t = re.sub(r'(["\'])' + re.escape(old[2]) + r'(index\.html|tanitim\.html|css/site\.css|icons/favicon\.svg)', lambda m: m.group(1) + new[2] + m.group(2), t)
    if t != s:
        p.write_text(t, encoding='utf-8')
        print('güncellendi:', f)

# Uygulamaya giden QR kod (bwip-js ile, SVG)
js = ("require('fs').writeFileSync(process.argv[1], require('bwip-js').toSVG({ bcid: 'qrcode', text: process.argv[2], eclevel: 'M' }))")
subprocess.run(['node', '-e', js, str(ROOT / 'img/qr-uygulama.svg'), new[0]], check=True, cwd=ROOT)
print('QR kod:', new[0])

if arg == 'github':
    cname.unlink(missing_ok=True)
    print('CNAME silindi')
else:
    cname.write_text(new[1] + '\n')
    print('CNAME yazıldı:', new[1])
if arg == 'github':
    print('\nSıradaki: GitHub > Settings > Pages > Custom domain kutusunu boşalt.')
else:
    print('\nSıradaki: GitHub > Settings > Pages > Custom domain kutusuna', new[1], 'yaz, Enforce HTTPS işaretle.')
