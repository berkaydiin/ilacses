"""Telaffuz taraması: uygulamanın kendi sesi metni doğru mu söylüyor?

Her metin uygulamadaki yoldan geçer (okunus -> fonem -> ses modeli), çıkan ses bir konuşma tanıyıcıyla
(Whisper large-v3-turbo, sherpa-onnx, yalnız bu bilgisayarda) yeniden yazıya çevrilir ve asıl metinle
karşılaştırılır. Tanıyıcının kendi hatalarını ayırmak için aynı metin bir de eSpeak NG'nin fonemleriyle
(sesin eğitildiği fonemler) üretilir:
  - bizim fonemlerle yanlış, eSpeak fonemleriyle doğru duyulan kelime -> fonem kuralımızda şüphe
  - ikisinde de yanlış -> model, tanıyıcı ya da okunuş (sayı, kısaltma) sorunu; elle bakılır
Ses ve tanıma yavaş olduğu için iş parçalar halinde yapılır ve /tmp/tarama altında saklanır;
komut tekrar çalıştırılınca kaldığı yerden devam eder.

Kullanım: python3 tools/telaffuz_tarama.py [--derlem genel|konusulanlar|sayilar] [--sure SN] [--rapor]
  --derlem: genel (varsayılan): uygulama metinleri, ilaç adları, Türkçe harfli kelimeler;
            konusulanlar: uçtan uca testlerde uygulamanın gerçekten söylediği cümleler (test/konusulanlar.json);
            sayilar: tarih, saat, doz, süre içeren cümleler (güvenlik için en önemli kısım)
  --sure: bu çalıştırmada en çok kaç saniye çalışsın (varsayılan 480)
  --rapor: biten parçalardan raporu yazar: docs/olcumler/telaffuz-tarama[-ad].json"""
import difflib, gzip, json, os, random, re, subprocess, sys, time, unicodedata
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
AD = sys.argv[sys.argv.index('--derlem') + 1] if '--derlem' in sys.argv else 'genel'
TMP = Path('/tmp/tarama' + ('' if AD == 'genel' else '-' + AD)); TMP.mkdir(exist_ok=True)
RAPOR = ROOT / ('docs/olcumler/telaffuz-tarama.json' if AD == 'genel' else f'docs/olcumler/telaffuz-tarama-{AD}.json')
ASR = Path('/tmp/asr/sherpa-onnx-whisper-turbo')
SURE = float(sys.argv[sys.argv.index('--sure') + 1]) if '--sure' in sys.argv else 480
T_BASLA = time.time()
lower = lambda s: s.replace('I', 'ı').replace('İ', 'i').lower()


def node(js):
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)


# 1. Derlem (bir kez hazırlanır)
DERLEM = TMP / 'derlem.json'
if not DERLEM.exists() and AD == 'konusulanlar':
    k = json.loads((ROOT / 'test/konusulanlar.json').read_text(encoding='utf-8'))
    test_cumlesi = re.compile(r'^(x+|\s*|Bu uzun bir deneme.*|Ekran okuyucu deneme\.|Kod ortada, telefonu.*)$')
    DERLEM.write_text(json.dumps([['konuşulan', t] for t in k if not test_cumlesi.match(t)], ensure_ascii=False), encoding='utf-8')
if not DERLEM.exists() and AD == 'sayilar':
    random.seed(7)
    AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
    c = []
    for ay in AY:
        c.append(f'Son kullanma tarihi {random.randint(1, 31)} {ay} {random.randint(2026, 2031)}. {random.randint(1, 4)} yıl {random.randint(1, 11)} ay var.')
    for _ in range(10):
        c.append(f'Dikkat. Bu kutunun son kullanma tarihi geçmiş. Tarih {random.randint(1, 28)} {random.choice(AY)} {random.randint(2024, 2026)}, {random.randint(2, 300)} gün önce doldu.')
    for hm in ['08:00', '08:30', '09:15', '12:00', '12:45', '13:05', '18:30', '20:00', '20:04', '21:45', '22:10', '23:59', '00:30', '07:07']:
        c.append(f'{random.choice(["Sabah", "Öğle", "Akşam", "Gece"])} dozu zamanı, {hm}. Henüz almadın.')
    for d in ['0,5 miligram', '2,5 miligram', '12,5 mikrogram', '0,25 mikrogram', '1000 miligram', '850 miligram', '37,5 miligram',
              'her 5 mililitrede 250 miligram', 'her mililitrede 100 ünite', 'yüzde 0,9 sodyum klorür', 'yüzde 5 dekstroz',
              '50000 ünite', '1 virgül 5 mililitre', '160 miligram 12,5 miligram', '30 adet', '28 film kaplı tablet', '100 mililitre şurup']:
        c.append(f'İlaç {d}.')
    for _ in range(8):
        c.append(f'Bugün {random.randint(2, 6)} dozun var, {random.randint(1, 2)} tanesi kaldı. Bu ilacı {random.randint(2, 55)} dakika önce aldın.')
    c += ['Bu ilacı 3 saat önce aldın.', '23.111 ilaç yüklendi.', 'Bu kutu 7 Ocak tarihine kadar kullanılabilir.', '1 yıl 1 ay var.', '11 ay var.', '2 gün var.']
    DERLEM.write_text(json.dumps([['sayı', t] for t in c], ensure_ascii=False), encoding='utf-8')
if not DERLEM.exists():
    random.seed(11)
    sik = [l.split()[0] for l in (ROOT / 'tools/veri/tr_50k.txt').read_text(encoding='utf-8').splitlines()[:20000] if l.strip()]
    trk = [w for w in sik if re.search('[çğıöşü]', w) and len(w) >= 4][:3000]
    kelimeler = random.sample(trk, 160)
    items = node(r"""
import { readFileSync, readdirSync } from 'node:fs';
import { speakableName, speakableIngredient } from './js/tr.js';
const db = JSON.parse(readFileSync('data/ilaclar.json')); const fi = Object.fromEntries(db.fields.map((f, i) => [f, i]));
let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const out = [];
for (const row of [...db.rows].sort(() => r() - 0.5).slice(0, 140)) {
  out.push(['ilaç adı', speakableName(row[fi.name])]);
  if (row[fi.ingredient]) out.push(['etken madde', 'Etken madde: ' + speakableIngredient(row[fi.ingredient]) + '.']);
}
const seen = new Set();
for (const f of readdirSync('js')) {
  if (!f.endsWith('.js')) continue;
  for (const m of readFileSync('js/' + f, 'utf8').matchAll(/(['`])((?:(?!\1)[^\\\n$]){12,180})\1/g)) {
    const t = m[2];
    if (!/[çğıöşüÇĞİÖŞÜ]/.test(t) || (t.match(/ /g) || []).length < 2 || /[<>{}=;|]|\/\/|\.js|\$\{/.test(t) || seen.has(t)) continue;
    seen.add(t); out.push(['uygulama', t]);
  }
}
console.log(JSON.stringify(out));""")
    items += [['kelime', w.capitalize() + '.'] for w in kelimeler]
    DERLEM.write_text(json.dumps(items, ensure_ascii=False), encoding='utf-8')
items = json.loads(DERLEM.read_text(encoding='utf-8'))

# Okunuş ve bizim fonemler (node), eSpeak fonemleri (yalnız bu araçta)
FON = TMP / 'fonem.json'
if not FON.exists():
    inp = json.dumps([t for _, t in items], ensure_ascii=False)
    ours = node(f"""
import {{ readFileSync }} from 'node:fs';
import {{ okunus, sozlukYukle }} from './js/ses/okunus.js'; import {{ cumleFonem }} from './js/ses/fonem.js';
import {{ parcala }} from './js/ses/parcala.js';
sozlukYukle(JSON.parse(readFileSync('data/ses-sozluk.json')));
console.log(JSON.stringify({inp}.map(t => ({{ okunus: okunus(t), parcalar: parcala(t).map(p => [p, cumleFonem(p).join('')]) }}))));""")
    from piper.phonemize_espeak import EspeakPhonemizer
    esp = EspeakPhonemizer()
    for o in ours:
        o['espeak'] = [[p, ''.join(c for s_ in esp.phonemize('tr', p) for c in s_)] for p, _ in o['parcalar']]
    FON.write_text(json.dumps(ours, ensure_ascii=False), encoding='utf-8')
fon = json.loads(FON.read_text(encoding='utf-8'))

# 2. Ses modeli (uygulamadaki sıkıştırılmış model, uygulamadaki hız)
import onnxruntime as ort
MODEL = TMP / 'tr.onnx'
if not MODEL.exists(): MODEL.write_bytes(gzip.decompress((ROOT / 'vendor/ses/tr-dfki-int8.onnx.gz').read_bytes()))
cfg = json.loads((ROOT / 'vendor/ses/tr-dfki.json').read_text(encoding='utf-8'))
MAP, SR, INF = cfg['phoneme_id_map'], cfg['audio']['sample_rate'], cfg['inference']
so = ort.SessionOptions(); so.intra_op_num_threads = 2
S = ort.InferenceSession(str(MODEL), so, providers=['CPUExecutionProvider'])


def synth(f, seed):
    np.random.seed(seed)
    ids = MAP['^'] + MAP['_']
    for p in f:
        if p in MAP: ids = ids + MAP[p] + MAP['_']
    ids += MAP['$']
    x = np.array([ids], dtype=np.int64)
    a = S.run(None, {'input': x, 'input_lengths': np.array([x.shape[1]], dtype=np.int64),
                     'scales': np.array([INF['noise_scale'], INF['length_scale'] * 1.1, INF['noise_w']], dtype=np.float32)})[0].squeeze()
    return a / max(1e-6, np.abs(a).max()) * 0.9


def item_ses(i, kaynak):
    parts = []
    for k, (p, f) in enumerate(fon[i][kaynak]):
        parts += [synth(f, 1000 * i + k), np.zeros(int(SR * (0.5 if re.search(r'[.!?]$', p) else 0.25)), np.float32)]
    return np.concatenate(parts + [np.zeros(int(SR * 0.5), np.float32)])


# 3. Paketler: ~24 saniyelik kliplere birden çok metin (Whisper 30 sn'lik pencereyle çalışır)
PAKET = TMP / 'paketler.json'
if not PAKET.exists():
    paketler, cur, dur = [], [], 0.0
    for i, o in enumerate(fon):
        d = sum(len(f) for _, f in o['parcalar']) * 0.085 + 1.0            # kabaca süre tahmini
        if cur and dur + d > 22: paketler.append(cur); cur, dur = [], 0.0
        cur.append(i); dur += d
    if cur: paketler.append(cur)
    PAKET.write_text(json.dumps(paketler))
paketler = json.loads(PAKET.read_text())

if '--rapor' not in sys.argv:
    import sherpa_onnx
    rec = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=str(ASR / 'turbo-encoder.int8.onnx'), decoder=str(ASR / 'turbo-decoder.int8.onnx'),
                                                     tokens=str(ASR / 'turbo-tokens.txt'), language='tr', task='transcribe', num_threads=2)
    for n, pk in enumerate(paketler):
        out = TMP / f'paket-{n:03d}.json'
        if out.exists(): continue
        if time.time() - T_BASLA > SURE: print('süre doldu; tekrar çalıştırınca devam eder'); break
        res = {'items': pk}
        for kaynak in ('parcalar', 'espeak'):
            a = np.concatenate([item_ses(i, kaynak) for i in pk])
            if len(a) > SR * 29.5: a = a[:int(SR * 29.5)]
            s = rec.create_stream(); s.accept_waveform(SR, a.astype(np.float32)); rec.decode_stream(s)
            res[kaynak] = s.result.text
        out.write_text(json.dumps(res, ensure_ascii=False), encoding='utf-8')
        print(f'paket {n + 1}/{len(paketler)}', flush=True)
    done = len(list(TMP.glob('paket-*.json')))
    print(f'bitti: {done}/{len(paketler)}')
    if done < len(paketler): sys.exit(0)

# 4. Rapor
# Tanıyıcı kısaltma ve İngilizce yazım kullanabiliyor ("5 mg", "sodium"): karşılaştırmadan önce okunuşa çevrilir
ASR_YAZIM = {'mg': 'miligram', 'ml': 'mililitre', 'mcg': 'mikrogram', 'µg': 'mikrogram', 'iu': 'ünite', 'sodium': 'sodyum',
             'potassium': 'potasyum', 'calcium': 'kalsiyum', 'magnesium': 'magnezyum'}
def kel(t):
    t = lower(t).replace('â', 'a').replace('î', 'i').replace('û', 'u')
    return [ASR_YAZIM.get(w, w) for w in re.findall(r"[a-zçğıöşü]+", t)]
sonuclar = [json.loads(p.read_text(encoding='utf-8')) for p in sorted(TMP.glob('paket-*.json'))]
hyps = [re.sub(r'(?i)\b(mg|ml|mcg|iu)\b', lambda m: ASR_YAZIM[m.group(1).lower()], r[k]) for r in sonuclar for k in ('parcalar', 'espeak')]
# Tanıyıcının yazdığı rakamları da okunuşa çevir (karşılaştırma yazıyla)
hyps_o = node(f"""import {{ okunus }} from './js/ses/okunus.js'; console.log(JSON.stringify({json.dumps(hyps, ensure_ascii=False)}.map(t => okunus(t))));""")
toplam = {'parcalar': [0, 0], 'espeak': [0, 0]}
suphe, ikisi = {}, {}
kesik = 0
for r_i, r in enumerate(sonuclar):
    ref_w, ref_item = [], []
    for i in r['items']:
        ws = kel(fon[i]['okunus']); ref_w += ws; ref_item += [i] * len(ws)
    # Tanıyıcı uzun klipte yazmayı erken bırakabiliyor (belirteç sınırı); o paketler sayılmaz
    if min(len(kel(hyps_o[2 * r_i])), len(kel(hyps_o[2 * r_i + 1]))) < 0.75 * len(ref_w): kesik += 1; continue
    yanlis = {}
    for kaynak, h in (('parcalar', hyps_o[2 * r_i]), ('espeak', hyps_o[2 * r_i + 1])):
        hw = kel(h); sm = difflib.SequenceMatcher(a=ref_w, b=hw, autojunk=False); bad = set()
        for op, a0, a1, b0, b1 in sm.get_opcodes():
            if op in ('replace', 'delete'):
                if op == 'replace' and ''.join(ref_w[a0:a1]) == ''.join(hw[b0:b1]): continue   # "kare kod" = "karekod"
                for k in range(a0, a1): bad.add((k, ' '.join(hw[b0:b1]) if op == 'replace' else '—'))
        toplam[kaynak][0] += len({k for k, _ in bad}); toplam[kaynak][1] += len(ref_w)
        yanlis[kaynak] = {k: h_ for k, h_ in bad}
    for k, w in enumerate(ref_w):
        it = items[ref_item[k]]
        if k in yanlis['parcalar'] and k not in yanlis['espeak']:
            suphe.setdefault(w, []).append({'duyulan': yanlis['parcalar'][k], 'kaynak': it[0], 'metin': it[1][:90]})
        elif k in yanlis['parcalar']:
            ikisi.setdefault(w, []).append({'duyulan': yanlis['parcalar'][k], 'kaynak': it[0]})
rapor = {
    'metin': sum(len(r['items']) for r in sonuclar), 'kelime': toplam['parcalar'][1], 'sayilmayan_kesik_paket': kesik,
    'kelime_hata_orani_bizim_fonemler': round(toplam['parcalar'][0] / toplam['parcalar'][1], 4),
    'kelime_hata_orani_espeak_fonemleri': round(toplam['espeak'][0] / toplam['espeak'][1], 4),
    'not': 'Konuşma tanıyıcı (Whisper turbo) yeniden yazıya çevirdi; tanıyıcının kendi hataları ikisinde de vardır.',
    'yalniz_bizde_yanlis': dict(sorted(suphe.items(), key=lambda x: -len(x[1]))),
    'ikisinde_de_yanlis': {w: v for w, v in sorted(ikisi.items(), key=lambda x: -len(x[1]))},
}
RAPOR.write_text(json.dumps(rapor, ensure_ascii=False, indent=1), encoding='utf-8')
print(json.dumps({k: v for k, v in rapor.items() if not isinstance(v, dict)}, ensure_ascii=False, indent=1))
print('\n# yalnız bizim fonemlerle yanlış duyulan kelimeler (kelime: duyulan)')
for w, v in list(rapor['yalniz_bizde_yanlis'].items())[:80]: print(f"{w:22} {len(v)}x  {', '.join(sorted({x['duyulan'] for x in v}))[:70]}")
print('\n# ikisinde de yanlış (ilk 50)')
for w, v in list(rapor['ikisinde_de_yanlis'].items())[:50]: print(f"{w:22} {len(v)}x  {', '.join(sorted({x['duyulan'] for x in v}))[:70]}")
