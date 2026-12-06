"""Tanıtım filmi için uygulamanın ekran kaydı (1920x1080 filmin ortasındaki telefon).

tools/record_video.py ile aynı akış, üç farkla:
  1. Saat sabit ve yavaş: sayfa 5 Aralık 20:04'te açılır, saat gerçek zamanın onda biri hızla ilerler. Böylece uygulamanın
     söylediği cümleler ("saat 20:04") her kayıtta aynı çıkar ve ElevenLabs'te önceden üretilen seslerle birebir eşleşir.
  2. Sesler dışarıdan gelir: tools/film/ses/sesler.json (FILM_SES ile değişir) (metin -> wav) varsa uygulamanın her cümlesi o dosyanın süresi kadar sürer.
  3. Anlatıcı, akışın belli anlarında konuşur (senaryo.json'daki "demo" satırları); kayıt o süre kadar bekler.
Çıktı: /tmp/film/demo.mp4 (sessiz, 780x1688) ve /tmp/film/demo.json (zaman çizelgesi: uygulama cümleleri, anlatıcı, bipler).
Kullanım: python3 -m http.server 8765 & ; python3 tools/film/kaydet_demo.py [--plan]
  --plan: ses dosyası olmadan çalışır, uygulamanın söylediği cümleleri yazdırır (ElevenLabs'e verilecek metinler).
"""
import asyncio, base64, json, os, subprocess, sys, tempfile, time, wave
from pathlib import Path
import numpy as np
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
FILM = Path(__file__).resolve().parent
OUT = Path('/tmp/film'); OUT.mkdir(exist_ok=True)
CAM = '/tmp/ilacses-video-cam.y4m'
GTIN = '08699536011097'
GS1 = f'(01){GTIN}(17)280430(10)T2611(21)TESTK7Q2M9'
URL = 'http://localhost:8765/index.html'
PLAN = '--plan' in sys.argv
SENARYO = json.loads((FILM / 'senaryo.json').read_text(encoding='utf-8'))
SES = Path(os.environ.get('FILM_SES', FILM / 'ses'))       # sesler.json ve wav dosyaları burada
SESLER = {} if PLAN or not (SES / 'sesler.json').exists() else json.loads((SES / 'sesler.json').read_text(encoding='utf-8'))


def wav_len(path):
    with wave.open(str(path)) as f: return f.getnframes() / f.getframerate()


def clip_for(text):
    """Metnin ElevenLabs kaydı (yoksa None)"""
    p = SESLER.get(text)
    return SES / p if p else None


def make_cam():
    """Kutunun arka yüzü (5,5 sn) → yan yüzde solda bulanık kod (5 sn) → ortada net kod (6 sn)"""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
    code_png = '/tmp/ilacses-video-code.png'
    js = ("require('bwip-js').toBuffer({bcid:'gs1datamatrix',text:process.argv[2],scale:8,backgroundcolor:'FFFFFF',paddingwidth:2,paddingheight:2})"
          ".then((buf) => require('fs').writeFileSync(process.argv[1], buf))")
    subprocess.run(['node', '-e', js, code_png, GS1], check=True, cwd=ROOT)
    code = Image.open(code_png).convert('RGB')
    F = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    W, H = 1280, 720
    def face(lines, size=26):
        im = Image.new('RGB', (W, H), (120, 105, 90)); d = ImageDraw.Draw(im)
        d.rectangle([60, 60, W - 60, H - 60], fill=(241, 243, 240))
        f = ImageFont.truetype(F, size); y = 110
        for ln in lines: d.text((110, y), ln, font=f, fill=(55, 55, 55)); y += size + 18
        return im
    back = face(['Kullanmadan önce kullanma talimatını okuyunuz.', 'Çocukların göremeyeceği, erişemeyeceği yerde saklayınız.',
                 '25 °C altındaki oda sıcaklığında saklayınız.', 'Reçete ile satılır.', 'Ağızdan kullanılır.'])
    def side(cx, cy, size, blur=0):
        im = face([]); d = ImageDraw.Draw(im); s = int(size * H)
        c = code.resize((s, s), Image.NEAREST)
        x, y = int(cx * W - s / 2), int(cy * H - s / 2)
        im.paste(c, (x, y))
        f = ImageFont.truetype(F, max(16, s // 9))
        for i, ln in enumerate(['GTIN 08699536011097', 'SN TESTK7Q2M9', 'PARTİ T2611', 'SKT 04/2028']):
            d.text((x + s + 24, y + 8 + i * (s // 4)), ln, font=f, fill=(40, 40, 40))
        im = Image.blend(im, Image.effect_noise((W, H), 12).convert('RGB'), 0.05)
        return im.filter(ImageFilter.GaussianBlur(blur)) if blur else im
    frames = [back] * 55 + [side(0.31, 0.55, 0.22, 5)] * 50 + [side(0.45, 0.5, 0.36)] * 60
    with tempfile.TemporaryDirectory() as d:
        for i, f in enumerate(frames): f.save(f'{d}/f{i:03d}.png')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '10', '-i', f'{d}/f%03d.png',
                        '-pix_fmt', 'yuv420p', CAM], check=True)



make_cam()

# Saat: 5 Aralık 2026 20:04, onda bir hızla. Konuşma ve bip zamanları gerçek zamanla (performance) tutulur.
CLOCK = """(() => {
  const BASE = new Date('2026-12-05T20:04:00+03:00').getTime(), p0 = performance.now(), R = Date;
  const now = () => BASE + (performance.now() - p0) / 10;
  class D extends R { constructor(...a) { if (a.length === 0) super(now()); else super(...a); } static now() { return now(); } }
  D.UTC = R.UTC; D.parse = R.parse; window.Date = D;
  window.__real = () => performance.timeOrigin + performance.now();
})();
"""
FAKE_TTS = """
window.__spoken = [];
const synth = {
  speaking: false, pending: false, _q: [], _cur: null, _t: null,
  getVoices() { return [{ name: 'Türkçe', lang: 'tr-TR', voiceURI: 'tr', localService: true }]; },
  addEventListener() {},
  cancel() {
    clearTimeout(this._t); const c = this._cur; this._q = []; this._cur = null; this.speaking = false; this.pending = false;
    if (c) { if (c._started) window.__spoken.at(-1).end = window.__real(); c.onerror && c.onerror({ error: 'interrupted' }); }
  },
  // Uygulama uzun metni cümle cümle sıraya koyar; her parça sırayla okunur. Ses üretimi sıraya girerken başlar.
  speak(u) {
    if (u.partIndex === -1) { setTimeout(() => u.onend && u.onend(), 0); return; }   // sessiz "feda" cümlesi
    u._p = window.__tts ? window.__tts(u.text, u.rate || 1) : null;
    this._q.push(u); this.pending = this.speaking; this.speaking = true;
    if (!this._cur) this._next();
  },
  async _next() {
    const u = this._q.shift();
    if (!u) { this.speaking = false; this.pending = false; return; }
    this._cur = u; this.speaking = true; this.pending = this._q.length > 0;
    let dur = Math.min(11000, 400 + u.text.length * 68 / (u.rate || 1));
    if (u._p) { const d = await u._p; if (this._cur !== u) return; if (d) dur = d * 1000; }
    u._started = true;
    window.__spoken.push({ t: window.__real(), end: window.__real() + dur, text: u.text, rate: u.rate || 1 });
    this._t = setTimeout(() => { this._cur = null; this.pending = this._q.length > 0; u.onend && u.onend(); this._next(); }, dur);
  },
};
Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
window.SpeechSynthesisUtterance = function (text) { this.text = text; };
try {
  localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' }));
  sessionStorage.setItem('ilacses.ipucu', '1');
} catch (e) {}
// Dokunulan yeri göster (izleyen kişi neye basıldığını görsün)
addEventListener('pointerdown', (e) => {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${e.clientX - 28}px;top:${e.clientY - 28}px;width:56px;height:56px;border-radius:50%;
    background:rgba(13,116,128,.35);border:3px solid rgba(13,116,128,.9);z-index:99;pointer-events:none;transition:opacity .6s,transform .6s`;
  document.body.append(d);
  requestAnimationFrame(() => { d.style.opacity = '0'; d.style.transform = 'scale(1.6)'; });
  setTimeout(() => d.remove(), 700);
}, true);
"""


async def tap(page, sel):
    await page.locator(sel).scroll_into_view_if_needed()      # sonuç ekranı uzunsa düğme aşağıda kalabilir
    await page.wait_for_timeout(250)
    box = await page.locator(sel).bounding_box()
    await page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    await page.mouse.down(); await page.mouse.up()


async def wait_quiet(page, extra=900, timeout=20):
    end = time.time() + timeout
    await page.wait_for_timeout(300)
    quiet = None                                  # uygulama ipucunu biraz gecikmeyle söyleyebilir: sessizlik 'extra' ms sürmeli
    while time.time() < end:
        if await page.evaluate('speechSynthesis.speaking'): quiet = None
        elif quiet is None: quiet = time.time()
        elif (time.time() - quiet) * 1000 >= extra: break
        await page.wait_for_timeout(100)




async def record():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}'])
        ctx = await browser.new_context(bypass_csp=True, viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='tr-TR',
                                        timezone_id='Europe/Istanbul', permissions=['camera'], has_touch=True, is_mobile=True)
        await ctx.add_init_script(CLOCK + FAKE_TTS)
        async def tts(text, rate):
            c = clip_for(text)
            return wav_len(c) if c else None
        await ctx.expose_function('__tts', tts)
        page = await ctx.new_page()
        narr = []
        demo = {l['id']: l for l in SENARYO['satirlar'] if l.get('demo')}

        async def narrate(key):
            """Anlatıcı bu noktada konuşur; kayıt cümle bitene kadar bekler"""
            for _ in range(100):                      # uygulamanın son cümlesi bitmeden anlatıcı girmesin
                left = await page.evaluate('Math.max(0, ...window.__spoken.map(s => s.end)) + 450 - window.__real()')
                if left <= 0: break
                await page.wait_for_timeout(min(left, 300))
            line = demo[key]; c = clip_for(line['metin'])
            dur = wav_len(c) if c else len(line['metin']) / 14
            narr.append({'id': key, 't': await page.evaluate('window.__real()') / 1000, 'sure': dur})
            await page.wait_for_timeout(dur * 1000 + 350)

        frames = []
        cdp = await ctx.new_cdp_session(page)
        def on_frame(e):
            frames.append((e.get('metadata', {}).get('timestamp') or time.time(), e['data']))
            asyncio.ensure_future(cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']}))
        cdp.on('Page.screencastFrame', on_frame)
        await page.goto(URL)
        await page.wait_for_function('window.ilacses && ilacses.db', timeout=10000)
        await page.wait_for_function('ilacses.db.count().then(n => n > 20000)', timeout=90000, polling=500)
        await page.evaluate("""ilacses.db.lookup('%s').then(p => ilacses.cabinet.upsertMed({ gtin: '%s', name: p ? p.name : 'DEMO',
            nickname: 'Tansiyon ilacım', times: ['20:00'], ingredient: p && p.ingredient, atc: p && p.atc }))""" % (GTIN, GTIN))
        await page.goto(URL + '#/dolap'); await page.goto(URL + '#/')
        await page.wait_for_function('window.ilacses && ilacses.sound', timeout=10000)
        await page.evaluate("""(() => {
          window.__tones = []; const s = ilacses.sound, orig = s.tone.bind(s);
          s.tone = (f, ms = 70, vol = 0.18, type = 'sine', when = 0) => {
            if (s.enabled) window.__tones.push({ t: window.__real() + when * 1000, f, ms, vol, type });
            return orig(f, ms, vol, type, when);
          };
        })()""")
        await page.wait_for_timeout(800)
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 780, 'maxHeight': 1688, 'everyNthFrame': 1})
        await page.wait_for_timeout(300)
        t0 = await page.evaluate('window.__real()') / 1000
        await page.evaluate('window.__spoken.length = 0; window.__tones.length = 0')
        await page.wait_for_timeout(500)
        await narrate('d1')                                   # "Ana ekranda tek bir büyük düğme var..."
        await tap(page, '#btn-scan')
        await page.wait_for_selector('#view-result:not([hidden])', timeout=40000)
        await wait_quiet(page, 500)
        await narrate('d2')                                   # sonuçtan sonra
        await tap(page, '#btn-taken')
        await wait_quiet(page, 500)
        await narrate('d3')
        await tap(page, 'a[data-nav="dolap"]')
        await page.wait_for_timeout(2200)
        t1 = await page.evaluate('window.__real()') / 1000
        spoken = await page.evaluate('window.__spoken')
        tones = await page.evaluate('window.__tones')
        await cdp.send('Page.stopScreencast')
        await ctx.close(); await browser.close()
        return frames, spoken, tones, narr, t0, t1


frames, spoken, tones, narr, t0, t1 = asyncio.run(record())
uniq = []
spoken = [s for s in spoken if s['text'].strip()]          # açılıştaki sessiz kilit açma cümlesi
for s in spoken:
    if s['text'] not in uniq: uniq.append(s['text'])
if PLAN:
    print(json.dumps(uniq, ensure_ascii=False, indent=1))
    print('süre', round(t1 - t0, 1), 'sn')
    sys.exit()
# Kareleri videoya çevir: her kare bir sonrakine kadar ekranda (CDP zaman damgası gerçek zamanla aynı saat)
with tempfile.TemporaryDirectory() as d:
    keep = [f for f in frames if f[0] <= t1]
    first = max([f for f in keep if f[0] <= t0] or keep[:1], key=lambda f: f[0])
    keep = [(t0, first[1])] + [f for f in keep if f[0] > t0]
    lines = []
    for i, (t, data) in enumerate(keep):
        fn = Path(d) / f'k{i:05d}.jpg'; fn.write_bytes(base64.b64decode(data))
        nxt = keep[i + 1][0] if i + 1 < len(keep) else t1
        lines += [f"file '{fn}'", f'duration {max(0.001, nxt - t):.3f}']
    lines.append(f"file '{fn}'")
    (Path(d) / 'l.txt').write_text('\n'.join(lines))
    tmp = OUT / 'demo.tmp.mp4'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(Path(d) / 'l.txt'),
                    '-vf', 'scale=780:-2:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
                    '-pix_fmt', 'yuv420p', '-an', str(tmp)], check=True)
    tmp.replace(OUT / 'demo.mp4')
missing = [t for t in uniq if not clip_for(t)]
(OUT / 'demo.json').write_text(json.dumps({
    'sure': t1 - t0,
    'uygulama': [{'metin': s['text'], 'bas': s['t'] / 1000 - t0, 'son': s['end'] / 1000 - t0} for s in spoken],
    'anlatici': [{'id': n['id'], 'bas': n['t'] - t0, 'sure': n['sure']} for n in narr],
    'bipler': [{**b, 'bas': b['t'] / 1000 - t0} for b in tones],
    'eksik_ses': missing}, ensure_ascii=False, indent=1))
print('demo:', round(t1 - t0, 1), 'sn;', len(spoken), 'cümle; sesi eksik:', missing)
