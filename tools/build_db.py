"""TİTCK ilaç listesini (Excel) uygulamanın okuyacağı data/ilaclar.json dosyasına çevirir.

Neden: Bu dosya uygulamayla birlikte yayımlanırsa, telefona kuran herkes ilk açılışta
bütün ilaç adlarına sahip olur; kimsenin Excel yüklemesi gerekmez.

Kaynak: titck.gov.tr > Önemli Listeler > Ruhsatlı Ürünler Listesi
        ("Ruhsatlı Beşeri Tıbbi Ürünler Listesi", haftalık, XLSX)

Kullanım:
  python3 tools/build_db.py Ruhsatli_Beseri_Tibbi_Urunler_Listesi.xlsx
  -> data/ilaclar.json  (barkod, ürün adı, etken madde)

Sütunlar başlıklarından bulunur ("BARKOD", "ÜRÜN ADI"/"İLAÇ ADI", "ETKİN MADDE").
Gerekenler: pip install pandas openpyxl  (eski .xls için: xlrd)
"""
import json, re, sys
from datetime import date
from pathlib import Path
import pandas as pd

def norm(s):
    s = str(s).upper().replace('İ', 'I')
    for a, b in zip('ÇŞĞÜÖ', 'CSGUO'): s = s.replace(a, b)
    return re.sub(r'\s+', ' ', s).strip()

def check_digit_ok(g):
    d = [int(c) for c in g]; c = d.pop(); s = 0; w = 3
    for x in reversed(d): s += x * w; w = 1 if w == 3 else 3
    return (10 - s % 10) % 10 == c

def find_columns(df):
    for r in range(min(30, len(df))):
        cells = [norm(x) for x in df.iloc[r].fillna('')]
        c = next((i for i, x in enumerate(cells) if re.search(r'BARKOD|GTIN|BARCODE', x)), None)
        n = next((i for i, x in enumerate(cells) if i != c and re.search(r'(ILAC|URUN|PREPARAT).*(ADI?\b|ISIM)|^ADI?$|^ILAC$|^URUN$', x)), None)
        e = next((i for i, x in enumerate(cells) if re.search(r'ETKIN MADDE|ETKEN MADDE|ACTIVE', x)), None)
        a = next((i for i, x in enumerate(cells) if re.search(r'^ATC', x)), None)
        if c is not None and n is not None:
            return r, c, n, e, a
    return None

ATC_OK = re.compile(r'^[A-Z][0-9]{2}[A-Z]{2}(?:[0-9]{2})?$')   # 4. düzey (C07AB) ya da 5. düzey (C07AB12)


def clean_atc(raw):
    """Listedeki ATC kodunu olduğu gibi alır; yalnızca boşluk ve büyük/küçük harf düzeltilir.
    4. ya da 5. düzey biçimine uymayan (birden çok kod, 3. düzey, O/0 karışıklığı) kodlar boş sayılır: tahmin yok."""
    a = re.sub(r'\s+', '', str(raw or '').replace('\xa0', '')).upper()
    return a if ATC_OK.match(a) else ''


def build_payload(path):
    """Excel'i okur. Döner: (payload, istatistik). Sütun bulunamazsa ValueError."""
    sheets = pd.read_excel(path, sheet_name=None, header=None, dtype=str)
    df = max(sheets.values(), key=len)          # ana sayfa en uzun olanıdır
    found = find_columns(df)
    if not found:
        raise ValueError('Barkod ve ilaç adı sütunları bulunamadı. Başlıkları kontrol et.')
    head, code_col, name_col, ing_col, atc_col = found
    out, skipped, total, atc_bad = {}, 0, 0, 0
    for _, row in df.iloc[head + 1:].iterrows():
        total += 1
        code = re.sub(r'\D', '', str(row[code_col] or '').replace('.0', ''))
        name = re.sub(r'\s+', ' ', str(row[name_col] or '')).strip()
        ing = re.sub(r'\s+', ' ', str(row[ing_col] or '')).strip() if ing_col is not None else ''
        if ing.lower() == 'nan': ing = ''
        if not (8 <= len(code) <= 14) or not name or name == 'nan':
            skipped += 1; continue
        g = code.zfill(14)
        if not check_digit_ok(g):
            skipped += 1; continue
        raw_atc = row[atc_col] if atc_col is not None else ''
        atc = clean_atc(raw_atc)
        if not atc and str(raw_atc or '').strip() not in ('', 'nan'): atc_bad += 1
        out.setdefault(g, (name, ing, atc))
    stamp = re.search(r'(\d{2})\.(\d{2})\.(\d{4})', Path(path).name)
    version = f'{stamp[3]}-{stamp[2]}-{stamp[1]}' if stamp else date.today().isoformat()
    payload = {
        'source': 'TİTCK Ruhsatlı Beşeri Tıbbi Ürünler Listesi',
        'version': version, 'built': date.today().isoformat(),
        'fields': ['gtin', 'name', 'ingredient', 'atc'],
        'rows': [[g, n, i, a] for g, (n, i, a) in out.items()],
    }
    return payload, {'satir': total, 'atlanan': skipped, 'ilac': len(out), 'etkin_madde_sutunu': ing_col is not None,
                     'atc_sutunu': atc_col is not None, 'atc_gecerli': sum(1 for v in out.values() if v[2]), 'atc_bozuk': atc_bad}


def write_payload(payload, dest_dir):
    """data/ilaclar.json ve data/ilaclar-surum.json yazar. Sürüm dosyasında sayı ve özet (SHA-256) de var."""
    import hashlib
    dest_dir = Path(dest_dir); dest_dir.mkdir(parents=True, exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    (dest_dir / 'ilaclar.json').write_text(body)
    meta = {'version': payload['version'], 'count': len(payload['rows']), 'sha256': hashlib.sha256(body.encode()).hexdigest()}
    (dest_dir / 'ilaclar-surum.json').write_text(json.dumps(meta))
    return meta


def main(path):
    payload, st = build_payload(path)
    dest = Path(__file__).resolve().parent.parent / 'data'
    meta = write_payload(payload, dest)
    print(f"{meta['count']} ilaç yazıldı -> {dest / 'ilaclar.json'} ({st['atlanan']} satır atlandı, sürüm {meta['version']})")

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
