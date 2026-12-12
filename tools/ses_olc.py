"""Uygulamanın kendi sesini gerçek tarayıcıda (Chromium, WebAssembly, tek iş parçacığı) ölçer ve örnek kaydeder.
Ölçülenler: ilk yükleme (ağdan) ve ikinci açılış (önbellekten) süresi, sık söylenen cümlelerde ilk sesin
gelme süresi, gerçek zaman çarpanı (üretim süresi / ses süresi). Bu bilgisayarda ölçülür; telefon
sayıları için uygulamayı ?gelistirici=1 ile aç, ekranın altında görünür.
Kullanım: python3 test/sunucu.py python3 tools/ses_olc.py
Çıktı: docs/olcumler/ses-tarayici.json, /tmp/ses-ornek/tarayici-*.wav"""
import json, statistics, wave
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = 'http://localhost:8765/index.html'
CUMLELER = [
    'Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet. İlaç grubu: kalp ve tansiyon ilacı, beta bloker. Etken madde: nebivolol hidroklorür. Son kullanma tarihi 30 Nisan 2028. 1 yıl 5 ay var. Akşam dozu zamanı, saat 20:00. Henüz almadın.',
    'Dikkat! Bu ilacın son kullanma tarihi geçmiş. Kullanma.',
    'Kodu göremiyorum. Kutuyu yavaşça çevir, başka bir yüzünü dene.',
    'Telefonu biraz sola kaydır.',
    'Görüntü bulanık. Telefonu kıpırdatmadan, kutudan biraz uzakta tut.',
    'Kaydettim: Tansiyon ilacım, saat 20:04.',
]
SPY = """window.__pcm = [];
const _st = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function (...a) { window.__pcm.push(Array.from(this.buffer.getChannelData(0))); window.__sr = this.buffer.sampleRate; return _st.apply(this, a); };
try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' })); sessionStorage.setItem('ilacses.ipucu', '1'); } catch (e) {}"""

def wait(page, js, ms=120000):
    page.wait_for_timeout(100)
    for _ in range(ms // 200):
        if page.evaluate(js): return
        page.wait_for_timeout(200)
    raise TimeoutError(js)

out = Path('/tmp/ses-ornek'); out.mkdir(exist_ok=True)
res = {'ortam': 'Chromium (Playwright), WebAssembly tek iş parçacığı, geliştirme bilgisayarı; telefon değil'}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(); ctx.add_init_script(SPY)
    yuk = []
    for i in range(2):                                    # 1: ağdan, 2: önbellekten
        pg = ctx.new_page(); pg.goto(URL); wait(pg, 'window.ilacses && ilacses.kendi')
        pg.mouse.click(200, 300)
        t = pg.evaluate("""async () => { const t0 = performance.now(); if (ilacses.kendi.durum === 'yok') ilacses.kendi.yukle();
          await ilacses.kendi.yukle(); return { toplam: Math.round(performance.now() - t0), ...ilacses.kendi.olcum.yukleme }; }""")
        yuk.append(t)
        if i == 0: pg.close()
    res['yukleme_ilk_ms'], res['yukleme_onbellekten_ms'] = yuk
    ilk, rtf = [], []
    for k, c in enumerate(CUMLELER):
        pg.evaluate('window.__pcm = []')
        r = pg.evaluate("""(m) => new Promise((res) => { const t0 = performance.now(); let bas;
          ilacses.kendi.konus(m, {}, { basla: () => { bas = performance.now() - t0; }, bitti: () => res({ bas, ...ilacses.kendi.ozet() }), hata: (e) => res({ hata: e }) }); })""", c)
        ilk.append(round(r['bas'])); rtf.append(r['rtf'])
        pcm = np.concatenate([np.array(x, dtype=np.float32) for x in pg.evaluate('window.__pcm')])
        with wave.open(str(out / f'tarayici-{k}.wav'), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(int(pg.evaluate('window.__sr')))
            w.writeframes((np.clip(pcm, -1, 1) * 32767).astype('<i2').tobytes())
    res['ilk_ses_ms'] = dict(zip(['sonuç (uzun)', 'tarihi geçmiş', 'kod görünmüyor', 'sola kaydır', 'bulanık', 'kaydettim'], ilk))
    res['ilk_ses_ms_ortanca'] = statistics.median(ilk)
    res['gercek_zaman_carpani'] = pg.evaluate('ilacses.kendi.ozet().rtf')
    b.close()
(ROOT / 'docs/olcumler/ses-tarayici.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print(json.dumps(res, ensure_ascii=False, indent=1))
