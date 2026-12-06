"""Kendi Türkçe fonem çeviricimizi (js/ses/fonem.js) eSpeak NG'nin çıktısıyla karşılaştırır.
Ses modeli eSpeak fonemleriyle eğitildiği için ne kadar yakınsak model o kadar doğal konuşur.
eSpeak yalnızca bu ölçümde, geliştirici bilgisayarında kullanılır; uygulamaya girmez (GPL).
Kullanım: python3 tools/fonem_olc.py [örnek sayısı] [--hatalar N]
Çıktı: docs/olcumler/fonem.json ve özet."""
import json, subprocess, sys, unicodedata
from collections import Counter
from pathlib import Path
from piper.phonemize_espeak import EspeakPhonemizer

ROOT = Path(__file__).resolve().parent.parent
N = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 2000
SHOW = int(sys.argv[sys.argv.index('--hatalar') + 1]) if '--hatalar' in sys.argv else 0

def lev(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]

rows = [json.loads(l) for l in subprocess.run(['node', str(ROOT / 'tools/fonem_korpus.mjs'), str(N)],
                                              capture_output=True, text=True, check=True).stdout.splitlines()]
esp = EspeakPhonemizer()
tot = Counter(); err = Counter(); wtot = Counter(); werr = Counter(); conf = Counter(); bad = []
for r in rows:
    ref = ' '.join(''.join(s) for s in esp.phonemize('tr', r['okunus']))
    ref = unicodedata.normalize('NFC', ref).strip(); hyp = unicodedata.normalize('NFC', r['fonem']).strip()
    k = r['kaynak']; d = lev(ref, hyp)
    tot[k] += len(ref); err[k] += d
    rw, hw = ref.replace(',', '').replace('.', '').split(), hyp.replace(',', '').replace('.', '').split()
    if len(rw) == len(hw):
        for a, b in zip(rw, hw):
            wtot[k] += 1
            if a != b:
                werr[k] += 1
                if a.replace('ˈ', '') == b.replace('ˈ', ''): conf['yalnız vurgu yeri'] += 1
                else: conf['ses farkı'] += 1
                if len(bad) < 4000: bad.append((a, b, r['okunus']))
    else: conf['kelime sayısı farklı'] += 1
res = {k: {'fonem': tot[k], 'fonem_hata_orani': round(err[k] / tot[k], 4),
           'kelime': wtot[k], 'kelime_dogru_orani': round(1 - werr[k] / max(1, wtot[k]), 4)} for k in tot}
allt, alle = sum(tot.values()), sum(err.values())
res['toplam'] = {'cumle': len(rows), 'fonem': allt, 'fonem_hata_orani': round(alle / allt, 4),
                 'kelime_dogru_orani': round(1 - sum(werr.values()) / max(1, sum(wtot.values())), 4), 'hata_turleri': dict(conf)}
(ROOT / 'docs/olcumler').mkdir(parents=True, exist_ok=True)
(ROOT / 'docs/olcumler/fonem.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print(json.dumps(res, ensure_ascii=False, indent=1))
if SHOW:
    import random; random.seed(1)
    for a, b, t in random.sample(bad, min(SHOW, len(bad))): print(f'{a:28} {b:28} | {t[:60]}')
