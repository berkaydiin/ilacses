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
        if c is not None and n is not None:
            return r, c, n, e
    return None

def main(path):
    sheets = pd.read_excel(path, sheet_name=None, header=None, dtype=str)
    df = max(sheets.values(), key=len)          # ana sayfa en uzun olanıdır
    found = find_columns(df)
    if not found:
        sys.exit('Barkod ve ilaç adı sütunları bulunamadı. Başlıkları kontrol et.')
    head, code_col, name_col, ing_col = found
    out, skipped = {}, 0
    for _, row in df.iloc[head + 1:].iterrows():
        code = re.sub(r'\D', '', str(row[code_col] or '').replace('.0', ''))
        name = re.sub(r'\s+', ' ', str(row[name_col] or '')).strip()
        ing = re.sub(r'\s+', ' ', str(row[ing_col] or '')).strip() if ing_col is not None else ''
        if ing.lower() == 'nan': ing = ''
        if not (8 <= len(code) <= 14) or not name or name == 'nan':
            skipped += 1; continue
        g = code.zfill(14)
        if not check_digit_ok(g):
            skipped += 1; continue
        out.setdefault(g, (name, ing))
    dest = Path(__file__).resolve().parent.parent / 'data' / 'ilaclar.json'
    stamp = re.search(r'(\d{2})\.(\d{2})\.(\d{4})', Path(path).name)
    version = f'{stamp[3]}-{stamp[2]}-{stamp[1]}' if stamp else date.today().isoformat()
    payload = {
        'source': 'TİTCK Ruhsatlı Beşeri Tıbbi Ürünler Listesi',
        'version': version, 'built': date.today().isoformat(),
        'fields': ['gtin', 'name', 'ingredient'],
        'rows': [[g, n, i] for g, (n, i) in out.items()],
    }
    dest.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
    (dest.parent / 'ilaclar-surum.json').write_text(json.dumps({'version': version, 'count': len(out)}))
    print(f'{len(out)} ilaç yazıldı -> {dest} ({skipped} satır atlandı, {dest.stat().st_size // 1024} KB, sürüm {version})')

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
