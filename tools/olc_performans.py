"""Tarama döngüsünün performansını ölçer: gerçek Chrome, sahte kamera, CDP ile CPU yavaşlatma (1x, 4x, 6x).

İki senaryo, ikisi de 1920x1080 kamera görüntüsüyle (telefon arka kamerasının istenen çözünürlüğü):
  surekli: bulanık karekod ortada; bulucu kodu görür ama çözücü okuyamaz. Döngü 10 sn boyunca ölçülür:
           analiz kare/sn, ana iş parçacığında adım süresi (p50/p95), çözme/sn, işçide çözme süresi.
  okuma  : küçük ve net karekod (test/fixtures/scenes/scene-05.jpg). "Kutuyu okut"tan kodun kabulüne kadar geçen süre,
           DENEME ortam değişkeni kadar (varsayılan 3) denemenin ortancası.
Ayarlar geliştirici kipinde localStorage 'ilacses.perf' ile verilir (js/scanner.js PERF_DEFAULTS).
İlaç listesi yüklenmez (ölçüme karışmasın diye).

Kullanım (sunucu açıkken): python3 tools/olc_performans.py [çıktı.json] [ayar adları...]
"""
import json, statistics, subprocess, sys, tempfile, time
from pathlib import Path
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
S = ROOT / 'test' / 'fixtures' / 'scenes'
URL = 'http://localhost:8765/index.html?gelistirici=1'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/tmp/ilacses-perf.json')
# Bugünkü kodda ayarlanabilenler. Geri alınan seçeneklerin (OffscreenCanvas, kare atlama, yarım kare, zamana bağlı tam kare)
# ölçümleri docs/olcumler/ altında; o kod yolları fayda sağlamadığı için kaldırıldı (docs/performans.md).
CONFIGS = {
    'temel': {},
    'roi': {'fullEvery': 10 ** 9},          # kod görünürken hep kodun çevresi
    'roi4': {'fullEvery': 4},
    'kucult1280': {'fullMaxW': 1280},
    'kucult960': {'fullMaxW': 960},
}
if len(sys.argv) > 2:
    extra = json.loads(sys.argv[2]) if sys.argv[2].startswith('{') else None
    CONFIGS = extra if extra else {k: CONFIGS[k] for k in sys.argv[2:]}
RATES = [1, 4, 6]
SUSTAIN_S = 10


def video(img, path, n=30):
    with tempfile.TemporaryDirectory() as d:
        img.resize((1920, 1080), Image.BICUBIC).save(f'{d}/f.png')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-loop', '1', '-framerate', '10', '-t', str(n / 10), '-i', f'{d}/f.png',
                        '-pix_fmt', 'yuv420p', path], check=True)


def init_script(perf):
    return f"""
    const s = {{ speaking: false, pending: false, getVoices() {{ return []; }}, addEventListener() {{}}, cancel() {{}},
      speak(u) {{ setTimeout(() => u.onend && u.onend(), 300); }} }};
    Object.defineProperty(window, 'speechSynthesis', {{ value: s, configurable: true }});
    window.SpeechSynthesisUtterance = function (t) {{ this.text = t; }};
    try {{
      localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: 'ses', guidance: false, beeps: false }}));
      localStorage.setItem('ilacses.paketListe', 'kapali');
      localStorage.setItem('ilacses.perf', {json.dumps(json.dumps(perf))});
      sessionStorage.setItem('ilacses.ipucu', '1');
    }} catch (e) {{}}"""


def session(browser, perf, rate):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR', permissions=['camera'], is_mobile=True, has_touch=True)
    ctx.add_init_script(init_script(perf))
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_function('window.ilacses && ilacses.scanner', timeout=15000)
    page.wait_for_timeout(500)
    cdp = ctx.new_cdp_session(page)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': rate})
    return ctx, page


def sustained(browser, perf, rate):
    ctx, page = session(browser, perf, rate)
    page.click('#btn-scan')
    page.wait_for_timeout(2500)                      # kamera ve çözücü ısınsın
    page.wait_for_timeout(SUSTAIN_S * 1000)
    r = page.evaluate(f'ilacses.scanner.perfReport({SUSTAIN_S * 1000})')
    r['okundu_mu'] = page.evaluate('ilacses.scanner.dev.firstReadMs') is not None
    ctx.close()
    return r


def read_time(browser, perf, rate, tries=int(__import__("os").environ.get("DENEME", 3))):
    times = []
    for _ in range(tries):
        ctx, page = session(browser, perf, rate)
        page.click('#btn-scan')
        try:
            page.wait_for_function('ilacses.scanner.dev.firstReadMs != null', timeout=40000, polling=100)
            times.append(page.evaluate('ilacses.scanner.dev.firstReadMs'))
        except Exception:
            times.append(None)
        ctx.close()
    ok = [t for t in times if t is not None]
    return {'okuma_ms': statistics.median(ok) if ok else None, 'denemeler': times}


def main():
    blur = Image.open(S / 'scene-00.jpg').convert('RGB').filter(ImageFilter.GaussianBlur(6))
    small = Image.open(S / 'scene-05.jpg').convert('RGB')
    video(blur, '/tmp/perf-surekli.y4m'); video(small, '/tmp/perf-okuma.y4m')
    args = lambda f: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={f}']
    results = json.loads(OUT.read_text()) if OUT.exists() else {}
    with sync_playwright() as p:
        bs = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=args('/tmp/perf-surekli.y4m'))
        br = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=args('/tmp/perf-okuma.y4m'))
        for name, perf in CONFIGS.items():
            for rate in RATES:
                t0 = time.time()
                r = sustained(bs, perf, rate)
                r.update(read_time(br, perf, rate))
                results[f'{name}@{rate}x'] = {'ayar': perf, 'yavaslatma': rate, **r}
                OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False))
                print(f"{name:11} {rate}x  analiz {r['analysisFps']}/sn  adım p50 {r['stepP50']} p95 {r['stepP95']} ms  "
                      f"çözme {r['decodeFps']}/sn p50 {r['decodeP50']} ms  okuma {r['okuma_ms']} ms {r['denemeler']}  "
                      f"okundu={r['okundu_mu']} ({time.time() - t0:.0f} sn)", flush=True)
        bs.close(); br.close()


if __name__ == '__main__':
    main()
