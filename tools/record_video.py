"""Tanıtım sitesi için uygulamanın gerçek kaydını alır: video (mp4) + Türkçe altyazı (vtt).

Kamera yerine test videosu kullanılır (tools/make_cam_video.py). Bilgisayarda Türkçe ses motoru
olmadığından uygulamanın söylediği cümleler ses yerine altyazıya yazılır; zamanları konuşma
motoruna giden gerçek çağrılardan alınır.

Kullanım (proje klasöründen, sunucu açıkken):
  python3 -m http.server 8765 -d . &
  python3 tools/record_video.py
"""
import base64, subprocess, tempfile, time
from pathlib import Path
import asyncio
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
CAM = '/tmp/ilacses-video-cam.y4m'
# Gerçek bir TİTCK kaydı: Cromtol 5 mg 28 tablet (nebivolol). Tarih, parti ve sıra numarası örnektir.
GTIN = '08699536011097'
GS1 = f'(01){GTIN}(17)280430(10)T2611(21)TESTK7Q2M9'   # sitedeki örnek karekodla aynı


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
URL = 'http://localhost:8765/index.html'
OUT = ROOT / 'video'
OUT.mkdir(exist_ok=True)

# Gerçeğe yakın konuşma süresi: Türkçe TTS 1.0 hızda saniyede ~14 karakter
FAKE_TTS = """
window.__spoken = [];
const synth = {
  speaking: false, pending: false, _q: [], _cur: null, _t: null,
  getVoices() { return [{ name: 'Türkçe', lang: 'tr-TR', voiceURI: 'tr', localService: true }]; },
  addEventListener() {},
  cancel() {
    clearTimeout(this._t); const c = this._cur; this._q = []; this._cur = null; this.speaking = false; this.pending = false;
    if (c) { window.__spoken.at(-1).end = Date.now(); c.onerror && c.onerror({ error: 'interrupted' }); }
  },
  // Uygulama uzun metni cümle cümle sıraya koyar; her parça sırayla, gerçekçi sürede okunur
  speak(u) { this._q.push(u); this.pending = this.speaking; if (!this._cur) this._next(); },
  _next() {
    const u = this._q.shift();
    if (!u) { this.speaking = false; this.pending = false; return; }
    const dur = Math.min(11000, 400 + u.text.length * 68 / (u.rate || 1));
    window.__spoken.push({ t: Date.now(), end: Date.now() + dur, text: u.text });
    this._cur = u; this.speaking = true; this.pending = this._q.length > 0;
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


def ts(sec):
    h, rem = divmod(max(0.0, sec), 3600)
    m, s = divmod(rem, 60)
    return f'{int(h):02d}:{int(m):02d}:{s:06.3f}'


async def tap(page, sel):
    box = await page.locator(sel).bounding_box()
    await page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    await page.mouse.down(); await page.mouse.up()


async def wait_quiet(page, extra=900, timeout=20):
    end = time.time() + timeout
    await page.wait_for_timeout(300)
    while time.time() < end and await page.evaluate('speechSynthesis.speaking'):
        await page.wait_for_timeout(150)
    await page.wait_for_timeout(extra)


async def record():
    """Uygulamayı oynatır ve Chrome'un ekran yayınını kaydeder. Async: Chrome her kareden sonra onay bekler;
    onay geç giderse arada kare çekilmez ve görüntü donar. Burada her kare geldiği anda onaylanır."""
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}',
            '--autoplay-policy=no-user-gesture-required'])
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='tr-TR',
                                        permissions=['camera'], has_touch=True, is_mobile=True)
        await ctx.add_init_script(FAKE_TTS)
        page = await ctx.new_page()
        frames = []
        cdp = await ctx.new_cdp_session(page)
        def on_frame(e):
            frames.append((e.get('metadata', {}).get('timestamp') or time.time(), e['data']))
            asyncio.ensure_future(cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']}))
        cdp.on('Page.screencastFrame', on_frame)
        await page.goto(URL)
        await page.wait_for_function('window.ilacses && ilacses.db', timeout=10000)
        # Liste yüklensin, dolaba okutulacak kutunun ilacı eklensin (doz saati: şimdi)
        await page.wait_for_function('ilacses.db.count().then(n => n > 20000)', timeout=60000, polling=500)
        await page.evaluate('''(() => {
          const d = new Date(); const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
          return ilacses.db.lookup(window.__gtin = '%s').then(p => ilacses.cabinet.upsertMed({ gtin: window.__gtin, name: p ? p.name : 'DEMO', nickname: 'Tansiyon ilacım', times: [hh], ingredient: p && p.ingredient }));
        })()''' % GTIN)
        await page.goto(URL + '#/dolap'); await page.goto(URL + '#/')
        await page.wait_for_timeout(600)
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'maxWidth': 780, 'maxHeight': 1688, 'everyNthFrame': 1})
        await page.wait_for_timeout(300)
        t0 = time.time()                       # videonun başlayacağı an
        await page.evaluate('window.__spoken.length = 0')
        await page.wait_for_timeout(2600)

        await tap(page, '#btn-scan')
        await page.wait_for_selector('#view-result:not([hidden])', timeout=40000)
        await wait_quiet(page, 1200)
        await tap(page, '#btn-taken')
        await wait_quiet(page, 1500)
        await tap(page, 'a[data-nav="dolap"]')
        await page.wait_for_timeout(3200)
        t1 = time.time()

        spoken = await page.evaluate('window.__spoken')
        t_epoch0 = await page.evaluate('Date.now()') / 1000 - (time.time() - t0)
        await cdp.send('Page.stopScreencast')
        await ctx.close(); await browser.close()
        return frames, spoken, t0, t1, t_epoch0


with tempfile.TemporaryDirectory() as vdir:
    frames, spoken, t0, t1, t_epoch0 = asyncio.run(record())
    length = t1 - t0
    mp4 = OUT / 'ilacses-tanitim.mp4'
    # Kareler yalnızca ekran değişince gelir: her kareyi bir sonrakine kadar ekranda tut
    keep = [f for f in frames if f[0] <= t1]
    first = max([f for f in keep if f[0] <= t0] or keep[:1], key=lambda f: f[0])
    keep = [(t0, first[1])] + [f for f in keep if f[0] > t0]
    lst = Path(vdir) / 'list.txt'
    lines = []
    for i, (t, data) in enumerate(keep):
        fn = Path(vdir) / f'k{i:05d}.jpg'; fn.write_bytes(base64.b64decode(data))
        nxt = keep[i + 1][0] if i + 1 < len(keep) else t1
        lines += [f"file '{fn}'", f'duration {max(0.001, nxt - t):.3f}']
    lines.append(f"file '{fn}'")
    lst.write_text('\n'.join(lines))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst),
                    '-vf', 'scale=600:-2:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(mp4)], check=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '19', '-i', str(mp4), '-frames:v', '1', '-q:v', '3',
                    str(OUT / 'ilacses-tanitim-kapak.jpg')], check=True)

    cues = []
    for s in spoken:
        a = s['t'] / 1000 - t_epoch0
        b = s['end'] / 1000 - t_epoch0
        if b <= 0 or a >= length or not s['text'].strip():
            continue
        a, b = max(0, a), min(length, max(b, a + 1.2))
        # Uzun cümleyi ekrana sığacak parçalara böl; süreyi harf sayısına göre paylaştır
        parts, cur = [], ''
        for sent in __import__('re').split(r'(?<=[.!?])\s+', s['text']):
            if cur and len(cur) + len(sent) > 70: parts.append(cur); cur = sent
            else: cur = f'{cur} {sent}'.strip()
        if cur: parts.append(cur)
        total, span = sum(len(x) for x in parts), b - a
        for x in parts:
            d = span * len(x) / total
            cues.append((a, a + d, x)); a += d
    vtt = ['WEBVTT', '']
    for i, (a, b, text) in enumerate(cues, 1):
        vtt += [str(i), f'{ts(a)} --> {ts(b)}', text, '']
    (OUT / 'ilacses-tanitim.vtt').write_text('\n'.join(vtt), encoding='utf-8')
    print(f'{mp4} ({mp4.stat().st_size // 1024} KB, {length:.1f} sn), {len(cues)} altyazı')
    for a, b, text in cues:
        print(f'  {a:5.1f}-{b:5.1f}  {text}')
