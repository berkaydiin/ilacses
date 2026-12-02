"""docs/olcumler/performans-*.json dosyalarından docs/performans.md'deki tabloları üretir (elle sayı yazılmasın diye)."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
NAMES = {
    'temel': 'Temel (değişiklik yok)', 'roi': 'İlgi bölgesi: kod görünürken hep kodun çevresi', 'roi4': 'İlgi bölgesi: 4 çözmeden 1\'i tam kare',
    'kucult1280': 'Küçültme: tam kare en fazla 1280 piksel', 'kucult960': 'Küçültme: tam kare en fazla 960 piksel',
    'kareatlama': 'Kare atlama: adım yavaşsa aralığı aç', 'offscreen': 'OffscreenCanvas: kesme ve küçültme işçide',
    'yarim': 'Küçültme: yarım kare 320\'lik kareden', 'roi+1280': 'İlgi bölgesi (hep) + 1280',
    'roi+1280+yarim': 'İlgi bölgesi (hep) + 1280 + yarım kare', 'roi4+1280': 'İlgi bölgesi (4\'te 1) + 1280',
    'roiZaman': 'İlgi bölgesi, tam kare en fazla 1,5 sn\'de bir', 'roiZaman+1280': 'İlgi bölgesi (1,5 sn) + 1280',
}
def f(x, d=1): return '–' if x is None else (f'{x:.{d}f}' if isinstance(x, float) else str(x))
def table(path):
    data = json.loads(Path(path).read_text())
    rows = ['| Seçenek | CPU | Analiz kare/sn | Adım p50 / p95 (ms) | Çözme/sn | İşçide çözme p50 (ms) | Okuma ortancası (ms) | Denemeler (ms) |',
            '|---|---|---|---|---|---|---|---|']
    for key, r in data.items():
        name = key.rsplit('@', 1)[0]
        rows.append(f"| {NAMES.get(name, name)} | {r['yavaslatma']}x | {f(r['analysisFps'])} | {f(r['stepP50'])} / {f(r['stepP95'])} | "
                    f"{f(r['decodeFps'])} | {f(r['decodeP50'])} | {f(r['okuma_ms'])} | {', '.join(f(t) for t in r['denemeler'])} |")
    return '\n'.join(rows)
if __name__ == '__main__':
    print(table(sys.argv[1]))
