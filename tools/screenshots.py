"""Tanıtım sayfası ve paylaşım görseli için uygulamanın gerçek ekran görüntülerini üretir.

Gerçek Chrome, sahte kamera (tools/make_cam_video.py videosu) ve demo verisiyle çalışır.
Çıktı: img/ekran-*.png
Kullanım:  python3 -m http.server 8765 &   python3 tools/screenshots.py
"""
import re, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'img'; OUT.mkdir(exist_ok=True)
URL = 'http://localhost:8765/index.html'
CAM = '/tmp/ilacses-cam.y4m'
FAKE_TTS = """
window.__spoken = [];
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
  speaking: false, pending: false, getVoices() { return [{ name: 'Türkçe', lang: 'tr-TR' }]; }, addEventListener() {}, cancel() {},
  speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 300); } } });
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
"""

def shot(page, name, full=False):
    page.wait_for_timeout(700)
    page.screenshot(path=OUT / f'ekran-{name}.png', full_page=full)
    print('ekran-' + name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}'])
    ctx = b.new_context(bypass_csp=True, viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='tr-TR', permissions=['camera'])
    ctx.add_init_script(FAKE_TTS)
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_selector('#first-run[open]')
    page.click('#fr-start')
    shot(page, 'karsilama')
    page.click('#first-run button[value="ses"]')
    page.wait_for_function('localStorage.getItem("ilacses.paketListe")', timeout=60000)
    page.evaluate('ilacses.db.loadDemo()')

    # Dolap: iki ilaç, biri sabah alınmış
    page.evaluate("""(() => {
      const c = ilacses.cabinet, now = new Date();
      const at = (h, m) => { const d = new Date(now); d.setHours(h, m, 0, 0); return d.getTime(); };
      c.upsertMed({ gtin: '02000000000022', name: 'AMLODIPIN 5 MG 30 TB', nickname: 'Tansiyon ilacım', times: ['08:00', '20:00'], ingredient: 'amlodipin besilat', owner: 'Annem' });
      c.upsertMed({ gtin: '02000000000015', name: 'PARASETAMOL 500 MG 20 TB', nickname: 'Baş ağrısı ilacım', ingredient: 'parasetamol' });
      c.get('02000000000022').createdAt = now.getTime() - 3 * 864e5;
      c.recordDose('02000000000022', null, at(8, 10));
    })()""")
    page.goto(URL + '#/'); page.wait_for_timeout(500)
    shot(page, 'ana-sayfa')

    # Tarama: bulanık kod soldayken yön tarifi
    page.goto(URL + '#/tara')
    page.wait_for_function("/kaydır/.test(document.querySelector('#guide-text').textContent)", timeout=30000)
    shot(page, 'tarama')
    page.wait_for_selector('#view-result:not([hidden])', timeout=30000)
    page.evaluate('window.scrollTo(0, 0)')
    shot(page, 'sonuc')

    page.goto(URL + '#/dolap'); page.wait_for_timeout(500)
    shot(page, 'dolap')

    # Tarihi geçmiş kutu (fotoğraftan)
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/scenes/scene-02.jpg'))
    page.wait_for_selector('#view-result:not([hidden]) .banner.is-danger', timeout=20000)
    shot(page, 'tehlike')

    # Yüksek karşıtlık
    page.evaluate("ilacses.settings.theme = 'contrast'; document.documentElement.dataset.theme = 'contrast'")
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    shot(page, 'karsitlik')
    b.close()
