"""Uygulamanın kendi sesi için modeli hazırlar ve ölçer.
1. Piper tr_TR-dfki-medium modelinin ağırlıklarını 8 bit tam sayıya (int8, kanal başına ölçek) sıkıştırır:
   63 MB -> ~17 MB. Hesap yine 32 bit kayan noktada yapılır (DequantizeLinear yüklemede bir kez çözülür),
   bu yüzden hız ve ses asıl modele çok yakın kalır. (onnxruntime'ın dinamik int8'i denendi: hem daha
   yavaş hem ses asıl modelden belirgin uzaklaştı; ölçüm docs/kararlar.md'de.)
2. Aynı cümleleri iki modelle, aynı fonemlerle (js/ses/fonem.js) üretir; aradaki farkı
   mel-kepstrum bozulması (MCD, dB, DTW hizalı) ile ölçer. Karşılaştırma için asıl modelin
   kendi rastgeleliğinden (iki farklı tohum) doğan farkı da ölçer.
3. Hızı ölçer: üretim süresi / ses süresi (gerçek zaman çarpanı, RTF; bu bilgisayarda, tek iş parçacığı).
Kullanım: python3 tools/ses_modeli.py /yol/tr_TR-dfki-medium.onnx
Çıktı: vendor/ses/tr-dfki-int8.onnx.gz (uygulama tarayıcıda açar), vendor/ses/tr-dfki.json,
docs/olcumler/ses-modeli.json, /tmp/ses-ornek/*.wav (asıl ve sıkıştırılmış modelle aynı cümleler)"""
import json, os, subprocess, sys, time, wave
from pathlib import Path
import numpy as np, onnxruntime as ort
from scipy.fft import dct
from scipy.signal import stft

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]); OUT = ROOT / 'vendor/ses'; OUT.mkdir(parents=True, exist_ok=True)
Q = Path('/tmp/tr-dfki-int8.onnx')
def agirlik_int8(src, dst, min_boy=4096):
    import onnx
    from onnx import numpy_helper, helper
    m = onnx.load(str(src)); g = m.graph; inits, dq = [], []
    for init in g.initializer:
        a = numpy_helper.to_array(init)
        if a.dtype != np.float32 or a.size < min_boy: inits.append(init); continue
        flat = a.reshape(a.shape[0], -1)
        sc = np.abs(flat).max(1) / 127.0; sc[sc == 0] = 1e-8
        q = np.clip(np.round(flat / sc[:, None]), -127, 127).astype(np.int8).reshape(a.shape)
        n = init.name
        inits += [numpy_helper.from_array(q, n + '_q'), numpy_helper.from_array(sc.astype(np.float32), n + '_s'),
                  numpy_helper.from_array(np.zeros(len(sc), np.int8), n + '_z')]
        dq.append(helper.make_node('DequantizeLinear', [n + '_q', n + '_s', n + '_z'], [n], axis=0, name=n + '_dq'))
    del g.initializer[:]; g.initializer.extend(inits)
    nodes = list(g.node); del g.node[:]; g.node.extend(dq + nodes)
    onnx.save(m, str(dst))

if not Q.exists():
    agirlik_int8(SRC, Q)
cfg = json.loads(Path(str(SRC) + '.json').read_text(encoding='utf-8'))
small = {k: cfg[k] for k in ('audio', 'inference', 'phoneme_id_map')}
small['lisans'] = 'Ses: Piper tr_TR-dfki-medium (Rhasspy). Veri seti DFKI, CC BY-NC-SA 4.0. 8 bit sıkıştırma: İlaçSes.'
(OUT / 'tr-dfki.json').write_text(json.dumps(small, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
SR = cfg['audio']['sample_rate']; MAP = cfg['phoneme_id_map']

TEXTS = ['Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet.', 'İlaç grubu: kalp ve tansiyon ilacı, beta bloker.',
         'Etken madde: nebivolol hidroklorür.', 'Son kullanma tarihi 30 Nisan 2028. 1 yıl 5 ay var.',
         'Akşam dozu zamanı, saat 20:00. Henüz almadın.', 'Görüntü bulanık. Telefonu kıpırdatmadan, kutudan biraz uzakta tut.',
         'Kutunun üstünde parlama var. Kutuyu biraz eğersen yansıma kaybolur.', 'Dikkat! Bu ilacın son kullanma tarihi geçmiş. Kullanma.',
         'Kod görünmüyor. Kutuyu yavaşça çevir, başka bir yüzünü dene.', 'Kaydettim: Tansiyon ilacım, saat 20:04.']
ph = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"""
import {{ okunus }} from '{ROOT}/js/ses/okunus.js'; import {{ cumleFonem, cumleler }} from '{ROOT}/js/ses/fonem.js';
const t = {json.dumps(TEXTS, ensure_ascii=False)};
console.log(JSON.stringify(t.map(x => cumleler(okunus(x)).map(c => cumleFonem(c)))));"""], capture_output=True, text=True, check=True).stdout)

def ids(f):
    out = MAP['^'] + MAP['_']
    for p in f:
        if p in MAP: out += MAP[p] + MAP['_']
    return out + MAP['$']

def sess(path):
    o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), o, providers=['CPUExecutionProvider'])

def synth(s, fon, noise=(0.667, 0.8), seed=0):
    np.random.seed(seed)
    x = np.array([ids(fon)], dtype=np.int64)
    scales = np.array([noise[0], 1.0, noise[1]], dtype=np.float32)
    return s.run(None, {'input': x, 'input_lengths': np.array([x.shape[1]], dtype=np.int64), 'scales': scales})[0].squeeze()

def mfcc(a):
    f, t, Z = stft(a, SR, nperseg=1024, noverlap=768)
    mel = np.abs(Z) ** 2
    n = 40; edges = np.linspace(0, 2595 * np.log10(1 + (SR / 2) / 700), n + 2); hz = 700 * (10 ** (edges / 2595) - 1)
    fb = np.zeros((n, len(f)))
    for i in range(n):
        l, c, r = hz[i], hz[i + 1], hz[i + 2]
        fb[i] = np.clip(np.minimum((f - l) / (c - l), (r - f) / (r - c)), 0, None)
    return dct(np.log(fb @ mel + 1e-10), axis=0, norm='ortho')[1:14].T

def mcd(a, b):
    A, B = mfcc(a), mfcc(b); n, m = len(A), len(B)
    D = np.sqrt(((A[:, None, :] - B[None, :, :]) ** 2).sum(-1))
    C = np.full((n + 1, m + 1), np.inf); C[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(1, m + 1): C[i, j] = D[i - 1, j - 1] + min(C[i - 1, j], C[i, j - 1], C[i - 1, j - 1])
    # yol uzunluğuna böl; MCD ölçeği: 10/ln10 * sqrt(2)
    return float(10 / np.log(10) * np.sqrt(2) * C[n, m] / (n + m))

def save(p, a):
    a = (np.clip(a / max(1e-8, np.abs(a).max()) * 0.9, -1, 1) * 32767).astype('<i2')
    with wave.open(str(p), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes())

S32, S8 = sess(SRC), sess(Q)
smp = Path('/tmp/ses-ornek'); smp.mkdir(exist_ok=True)
d_q, d_seed, rt32, rt8, dur = [], [], 0, 0, 0
for i, sents in enumerate(ph):
    full32, full8 = [], []
    for f in sents:
        t0 = time.perf_counter(); a = synth(S32, f, (0, 0)); rt32 += time.perf_counter() - t0
        t0 = time.perf_counter(); b = synth(S8, f, (0, 0)); rt8 += time.perf_counter() - t0
        dur += len(a) / SR
        d_q.append(mcd(a, b))
        d_seed.append(mcd(synth(S32, f, seed=1), synth(S32, f, seed=2)))
        full32.append(synth(S32, f)); full8.append(synth(S8, f))
    gap = np.zeros(int(SR * 0.25), dtype=np.float32)
    save(smp / f'{i:02d}-asil.wav', np.concatenate([x for a in full32 for x in (a, gap)]))
    save(smp / f'{i:02d}-int8.wav', np.concatenate([x for a in full8 for x in (a, gap)]))
res = {'model_asil_bayt': os.path.getsize(SRC), 'model_int8_bayt': os.path.getsize(Q), 'cumle': len(d_q),
       'mcd_int8_ile_asil_db_ortalama': round(float(np.mean(d_q)), 2), 'mcd_int8_ile_asil_db_en_kotu': round(float(np.max(d_q)), 2),
       'mcd_asil_iki_tohum_db_ortalama': round(float(np.mean(d_seed)), 2),
       'rtf_asil_tek_is_parcacigi': round(rt32 / dur, 3), 'rtf_int8_tek_is_parcacigi': round(rt8 / dur, 3),
       'not': 'MCD: düşük daha yakın. RTF: 1 sn ses için harcanan saniye; ölçüm bu geliştirme bilgisayarında (Python onnxruntime), telefonda değil.'}
(ROOT / 'docs/olcumler/ses-modeli.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
import gzip, shutil
with open(Q, 'rb') as f, gzip.open(OUT / 'tr-dfki-int8.onnx.gz', 'wb', compresslevel=9) as g: shutil.copyfileobj(f, g)
res['model_int8_gzip_bayt'] = os.path.getsize(OUT / 'tr-dfki-int8.onnx.gz')
(ROOT / 'docs/olcumler/ses-modeli.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print(json.dumps(res, ensure_ascii=False, indent=1))
