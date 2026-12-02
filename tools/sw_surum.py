"""Service worker önbellek adını uygulama sürümü ve önbelleğe alınan dosyaların özetiyle damgalar.

sw.js'teki CORE listesindeki her dosyanın içeriği SHA-256 ile özetlenir; ad 'ilacses-v<sürüm>-<özet8>' olur.
Böylece herhangi bir dosya değişince sw.js de değişir, tarayıcı yeni sürümü indirir ve uygulama
"yeni sürüm hazır" der. Elle sürüm artırmayı unutmak mümkün olmaz.

Kullanım: python3 tools/sw_surum.py            (damgala)
          python3 tools/sw_surum.py --kontrol  (damga güncel değilse çıkış kodu 1)
"""
import hashlib, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SW = ROOT / 'sw.js'


def core_files(sw_text):
    body = re.search(r'const CORE = \[(.*?)\];', sw_text, re.S)[1]
    return [f for f in re.findall(r"'([^']+)'", body) if f != './']


def stamp():
    text = SW.read_text(encoding='utf-8')
    version = re.search(r"export const VERSION = '([^']+)'", (ROOT / 'js' / 'app.js').read_text(encoding='utf-8'))[1]
    h = hashlib.sha256()
    for f in core_files(text):
        h.update(f.encode() + b'\0' + (ROOT / f).read_bytes() + b'\0')
    return text, f'ilacses-v{version}-{h.hexdigest()[:8]}'


if __name__ == '__main__':
    text, name = stamp()
    current = re.search(r"const CACHE = '([^']+)';", text)[1]
    if '--kontrol' in sys.argv:
        if current != name:
            sys.exit(f'sw.js damgası eski: {current} (olması gereken {name}). python3 tools/sw_surum.py çalıştır.')
        print('sw.js damgası güncel:', name)
    else:
        SW.write_text(text.replace(f"const CACHE = '{current}';", f"const CACHE = '{name}';"), encoding='utf-8')
        print(current, '->', name)
