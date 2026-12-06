"""TİTCK "Ruhsatlı Beşeri Tıbbi Ürünler Listesi"ni indirir, doğrular ve sürümler.

GitHub Actions (.github/workflows/titck-liste.yml) bunu haftada bir çalıştırır. Doğrulama geçerse
data/ilaclar.json, data/ilaclar-surum.json ve data/liste-gecmisi.json güncellenir, service worker sürümü
yeniden damgalanır (kullanıcıların telefonuna "yeni sürüm hazır" bildirimi gider). Geçmezse hiçbir dosyaya
dokunulmaz, rapor yazılır ve çıkış kodu 2 olur (iş akışı bu durumda issue açar).

Kullanım:
  python3 tools/titck_guncelle.py                       # TİTCK sayfasından en son listeyi indir
  python3 tools/titck_guncelle.py --kaynak liste.xlsx   # elde olan dosyayı kullan
  seçenekler: --kuru (hiçbir şey yazma)  --rapor rapor.md  --cikti klasör (varsayılan data/)  --en-az 15000

Çıkış kodları: 0 = güncellendi ya da değişiklik yok, 2 = doğrulama/indirme hatası (yayımlanmadı).
"""
import argparse, json, os, re, subprocess, sys, tempfile, urllib.request
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_db  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PAGE = 'https://www.titck.gov.tr/dinamikmodul/85'
UA = 'Mozilla/5.0 (ilacses liste guncelleyici; +https://ilacses.app)'
# Uzun süredir ruhsatlı, askıda olmayan ürünler (27.11.2026 listesinden, ruhsat 1969-1994). Biri ruhsattan
# kalkabilir; en az 7'si yeni listede yoksa dosya büyük olasılıkla yanlış ya da eksiktir.
SENTINELS = ['08699508750917', '08699522480432', '08699531380181', '08699540014107', '08699540751125',
             '08699546015757', '08699569011279', '08699570380036', '08699591570096']
MAX_CHANGE = 0.10     # önceki sürüme göre ilaç sayısı en fazla %10 değişebilir
MAX_SKIPPED = 0.05    # geçersiz barkodlu satır oranı en fazla %5
MIN_INGREDIENT = 0.90 # etkin maddesi dolu ürün oranı en az %90
MIN_ATC = 0.90        # geçerli ATC kodu (4. ya da 5. düzey) olan ürün oranı en az %90


def find_latest_url(html):
    """Sayfadaki .xlsx bağlantılarından dosya adındaki tarihe göre en yenisini seçer"""
    best = None
    for href in re.findall(r'href="([^"]+\.xlsx)"', html, flags=re.I):
        m = re.search(r'(\d{2})\.(\d{2})\.(\d{4})', href)
        if not m or 'Listesi' not in href:
            continue
        key = (m[3], m[2], m[1])
        if best is None or key > best[0]:
            best = (key, href if href.startswith('http') else 'https://www.titck.gov.tr' + href)
    if not best:
        raise RuntimeError('TİTCK sayfasında liste dosyası (.xlsx) bağlantısı bulunamadı; sayfa yapısı değişmiş olabilir.')
    return best[1]


def download(dest_dir):
    req = urllib.request.Request(PAGE, headers={'User-Agent': UA})
    html = urllib.request.urlopen(req, timeout=60).read().decode('utf-8', 'replace')
    url = find_latest_url(html)
    name = re.search(r'([^/]+\.xlsx)$', url)[1]
    # Dosya adındaki tarihi build_db'nin tanıdığı biçimde koru
    m = re.search(r'(\d{2}\.\d{2}\.\d{4})', name)
    path = Path(dest_dir) / f'Ruhsatli_Beseri_Tibbi_Urunler_Listesi_{m[1]}.xlsx'
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    data = urllib.request.urlopen(req, timeout=120).read()
    if len(data) < 10_000 or not data.startswith(b'PK'):
        raise RuntimeError(f'İndirilen dosya Excel değil ya da çok küçük ({len(data)} bayt): {url}')
    path.write_bytes(data)
    return path, url


def validate(payload, stats, previous, min_count):
    """Hata listesi döner (boşsa geçti)"""
    errors = []
    n = len(payload['rows'])
    if n < min_count:
        errors.append(f'İlaç sayısı çok az: {n} (en az {min_count} bekleniyordu).')
    if stats['satir'] and stats['atlanan'] / stats['satir'] > MAX_SKIPPED:
        errors.append(f"Geçersiz barkodlu satır oranı yüksek: {stats['atlanan']}/{stats['satir']}.")
    if not stats['etkin_madde_sutunu']:
        errors.append('Etkin madde sütunu bulunamadı.')
    else:
        filled = sum(1 for r in payload['rows'] if r[2])
        if n and filled / n < MIN_INGREDIENT:
            errors.append(f'Etkin maddesi dolu ürün oranı düşük: {filled}/{n}.')
    if not stats.get('atc_sutunu'):
        errors.append('ATC kodu sütunu bulunamadı.')
    elif n and stats['atc_gecerli'] / n < MIN_ATC:
        errors.append(f"Geçerli ATC kodu olan ürün oranı düşük: {stats['atc_gecerli']}/{n}.")
    if any(not r[1].strip() for r in payload['rows']):
        errors.append('Adı boş ürün var.')
    gtins = {r[0] for r in payload['rows']}
    if n >= min_count:
        found = sum(1 for g in SENTINELS if g in gtins)
        if found < len(SENTINELS) - 2:
            errors.append(f'Uzun süredir ruhsatlı kontrol ürünlerinden yalnızca {found}/{len(SENTINELS)} listede.')
    if previous:
        pn = previous.get('count') or 0
        if pn and abs(n - pn) / pn > MAX_CHANGE:
            errors.append(f'İlaç sayısı önceki sürüme göre çok değişti: {pn} -> {n}.')
        if payload['version'] < previous.get('version', ''):
            errors.append(f"Liste önceki sürümden eski: {payload['version']} < {previous['version']}.")
    return errors


def report(lines, path):
    if path:
        Path(path).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines))


def output(**kv):
    """GitHub Actions adım çıktıları"""
    gh = os.environ.get('GITHUB_OUTPUT')
    if gh:
        with open(gh, 'a') as f:
            for k, v in kv.items(): f.write(f'{k}={v}\n')


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--kaynak'); ap.add_argument('--kuru', action='store_true'); ap.add_argument('--rapor')
    ap.add_argument('--cikti', default=str(ROOT / 'data')); ap.add_argument('--en-az', type=int, default=15000)
    ap.add_argument('--damgalama', action='store_true', help='service worker sürümünü yeniden damgala (iş akışı açar)')
    a = ap.parse_args(argv)
    out = Path(a.cikti)
    previous = None
    if (out / 'ilaclar-surum.json').exists():
        previous = json.loads((out / 'ilaclar-surum.json').read_text())
    with tempfile.TemporaryDirectory() as tmp:
        try:
            src, url = (Path(a.kaynak), a.kaynak) if a.kaynak else download(tmp)
            payload, stats = build_db.build_payload(src)
        except Exception as e:  # indirme ya da okuma hatası
            report([f'# TİTCK listesi güncellenemedi ({date.today()})', '', f'Hata: {e}', '', 'Yayımlanan liste değişmedi.'], a.rapor)
            output(sonuc='hata')
            return 2
        errors = validate(payload, stats, previous, a.en_az)
        head = [f'Kaynak: {url}', f"Sürüm: {payload['version']}  İlaç: {len(payload['rows'])}  Satır: {stats['satir']}  Atlanan: {stats['atlanan']}",
                f"Önceki: {previous.get('version') if previous else '-'} ({previous.get('count') if previous else '-'} ilaç)"]
        if errors:
            report([f'# TİTCK listesi doğrulanamadı ({date.today()})', '', *head, '', 'Doğrulama hataları:', *[f'- {e}' for e in errors], '',
                    'Liste yayımlanmadı; uygulamadaki liste değişmedi.'], a.rapor)
            output(sonuc='hata')
            return 2
        if previous and previous.get('version') == payload['version'] and previous.get('count') == len(payload['rows']):
            report(['Değişiklik yok: liste zaten bu sürümde.', *head], a.rapor)
            output(sonuc='ayni', surum=payload['version'])
            return 0
        if a.kuru:
            report(['Kuru çalışma: doğrulama geçti, dosya yazılmadı.', *head], a.rapor)
            output(sonuc='kuru', surum=payload['version'])
            return 0
        old = {}
        if (out / 'ilaclar.json').exists():
            old = {r[0] for r in json.loads((out / 'ilaclar.json').read_text())['rows']}
        meta = build_db.write_payload(payload, out)
        new = {r[0] for r in payload['rows']}
        hist_path = out / 'liste-gecmisi.json'
        hist = json.loads(hist_path.read_text()) if hist_path.exists() else []
        hist.append({'version': meta['version'], 'count': meta['count'], 'sha256': meta['sha256'], 'kaynak': str(url),
                     'eklenen': len(new - old) if old else None, 'cikan': len(old - new) if old else None, 'tarih': date.today().isoformat()})
        hist_path.write_text(json.dumps(hist, ensure_ascii=False, indent=1))
        if a.damgalama:
            # Eczacı raporu yeni listeye göre yeniden üretilsin (sayılar elle yazılmaz), sonra önbellek damgası
            subprocess.run([sys.executable, str(ROOT / 'tools' / 'eczaci_raporu.py'), '--excel', str(src)], check=True)
            subprocess.run(['node', str(ROOT / 'tools' / 'ses_sozluk.mjs')], check=True)      # yeni ilaç adlarının okunuşu
            subprocess.run([sys.executable, str(ROOT / 'tools' / 'sw_surum.py')], check=True)
        report([f"Güncellendi: {meta['version']} ({meta['count']} ilaç).", *head], a.rapor)
        output(sonuc='guncellendi', surum=meta['version'])
        return 0


if __name__ == '__main__':
    sys.exit(main())
