"""TİTCK ilaç listesini (Excel) uygulamanın okuyacağı data/ilaclar.json dosyasına çevirir.

Neden: Bu dosya uygulamayla birlikte yayımlanırsa, telefona kuran herkes ilk açılışta
bütün ilaç adlarına sahip olur; kimsenin Excel yüklemesi gerekmez.

Kullanım:
  1. TİTCK'nin sitesinden güncel ilaç listesini (Excel) indir.
  2. python3 tools/build_db.py indirilen_dosya.xlsx
  3. data/ilaclar.json oluşur. Uygulamayı yeniden yayımla.

Sütunlar başlıklarından bulunur ("BARKOD" ve "İLAÇ ADI"/"ÜRÜN ADI" gibi).
Gerekenler: pip install pandas openpyxl  (eski .xls için: xlrd)
"""
import json, re, sys, unicodedata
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

def main(path):
    sheets = pd.read_excel(path, sheet_name=None, header=None, dtype=str)
    df = max(sheets.values(), key=len)
    head = code_col = name_col = None
    for r in range(min(30, len(df))):
        cells = [norm(x) for x in df.iloc[r].fillna('')]
        c = next((i for i, x in enumerate(cells) if re.search(r'BARKOD|GTIN|BARCODE', x)), None)
        n = next((i for i, x in enumerate(cells) if i != c and re.search(r'(ILAC|URUN|PREPARAT).*(ADI?\b|ISIM)|^ADI?$|^ILAC$|^URUN$', x)), None)
        if c is not None and n is not None:
            head, code_col, name_col = r, c, n; break
    if head is None:
        sys.exit('Barkod ve ilaç adı sütunları bulunamadı. Başlıkları kontrol et.')
    out, skipped = {}, 0
    for _, row in df.iloc[head + 1:].iterrows():
        code = re.sub(r'\D', '', str(row[code_col] or '').replace('.0', ''))
        name = str(row[name_col] or '').strip()
        if not (8 <= len(code) <= 14) or not name or name == 'nan':
            skipped += 1; continue
        g = code.zfill(14)
        if not check_digit_ok(g):
            skipped += 1; continue
        out.setdefault(g, name)
    dest = Path(__file__).resolve().parent.parent / 'data' / 'ilaclar.json'
    dest.write_text(json.dumps({'source': Path(path).name, 'built': date.today().isoformat(),
                                'products': [{'gtin': g, 'name': n} for g, n in out.items()]}, ensure_ascii=False))
    print(f'{len(out)} ilaç yazıldı -> {dest} ({skipped} satır atlandı, {dest.stat().st_size // 1024} KB)')

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
