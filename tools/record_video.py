"""Tanıtım sitesi için uygulamanın gerçek kaydını alır: video (mp4) + Türkçe altyazı (vtt).

Kamera yerine test videosu kullanılır (tools/make_cam_video.py). Uygulamanın söylediği cümleler alt yazıya yazılır;
zamanları konuşma motoruna giden gerçek çağrılardan alınır.

Ses (isteğe bağlı): ILACSES_PIPER ortam değişkeni bir Piper Türkçe ses modelini gösterirse (ör. tr_TR-dfki-medium.onnx,
yanında .onnx.json) uygulamanın her cümlesi kayıt sırasında o sesle üretilir ve konuşma süresi gerçek ses süresi olur.
Uygulamanın bipleri de aynı frekans ve sürelerle videoya eklenir. Dokunuşlar ve ekran geçişleri, konuşma aralarında
daha kalın bir anlatıcı sesiyle betimlenir (sesli betimleme). Model 63 MB olduğu için depoda tutulmaz:
https://huggingface.co/rhasspy/piper-voices/tree/main/tr/tr_TR/dfki/medium (veri seti lisansı CC BY-NC-SA 4.0)

Kullanım (proje klasöründen, sunucu açıkken):
  python3 -m http.server 8765 -d . &
  ILACSES_PIPER=/yol/tr_TR-dfki-medium.onnx python3 tools/record_video.py
"""
import base64, os, subprocess, tempfile, time, wave
from pathlib import Path
import asyncio
import numpy as np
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


PIPER = os.environ.get('ILACSES_PIPER')
# Sesli betimleme: konuşmanın anlatmadığı dokunuşlar ve ekran geçişleri
NARR = ['Ana ekran. Kutuyu okut düğmesine dokunuluyor.', 'Aldım düğmesine dokunuluyor.',
        'Dolabım açıldı. İlacın son alındığı saat yazıyor.']
SR = 22050
_voice, _cache = None, {}


def synth(text, rate=1.0, narrator=False):
    """Metni Piper ile seslendirir (float32, 22050 Hz). Anlatıcı: hızlı üretilip yavaşlatılır, böylece süre aynı kalır ses kalınlaşır."""
    global _voice
    key = (text, round(rate, 3), narrator)
    if key in _cache:
        return _cache[key]
    from piper import PiperVoice, SynthesisConfig
    if _voice is None:
        _voice = PiperVoice.load(PIPER)
    k = 0.89 if narrator else 1.0
    with tempfile.TemporaryDirectory() as d:
        w = f'{d}/a.wav'
        with wave.open(w, 'wb') as f:
            _voice.synthesize_wav(text, f, syn_config=SynthesisConfig(length_scale=k / rate))
        if narrator:
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', w, '-af', f'asetrate={SR * k},aresample={SR}', f'{d}/b.wav'], check=True)
            w = f'{d}/b.wav'
        with wave.open(w) as f:
            x = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    _cache[key] = x
    return x


def tone(freq, ms, vol, kind, sr):
    """sound.js'teki tone() ile aynı: 10 ms'de yükselen, ms sonunda sönen üstel zarf"""
    n = int(sr * (ms / 1000 + 0.02)); t = np.arange(n) / sr
    if kind == 'square':
        w = sum(np.sin(2 * np.pi * freq * h * t) / h for h in range(1, int(9000 / freq) + 1, 2)) * 4 / np.pi
    elif kind == 'triangle':
        w = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * freq * t))
    else:
        w = np.sin(2 * np.pi * freq * t)
    up, end = 0.01, ms / 1000
    env = np.where(t < up, 1e-4 * (vol / 1e-4) ** (t / up), vol * (1e-4 / vol) ** np.clip((t - up) / max(1e-3, end - up), 0, 1))
    env[t > end] = 0
    return (w * env).astype(np.float32)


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
    if (c) { if (c._started) window.__spoken.at(-1).end = Date.now(); c.onerror && c.onerror({ error: 'interrupted' }); }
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
    if (u._p) { const d = await u._p; if (this._cur !== u) return; dur = d * 1000; }
    u._started = true;
    window.__spoken.push({ t: Date.now(), end: Date.now() + dur, text: u.text, rate: u.rate || 1 });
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
    await page.locator(sel).scroll_into_view_if_needed()      # sonuç ekranı uzunsa düğme aşağıda kalabilir
    await page.wait_for_timeout(250)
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
        ctx = await browser.new_context(bypass_csp=True, viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='tr-TR',
                                        permissions=['camera'], has_touch=True, is_mobile=True)
        await ctx.add_init_script(FAKE_TTS)
        loop = asyncio.get_running_loop()
        if PIPER:
            async def tts(text, rate):   # ayrı iş parçacığında: ekran kaydının kare onayları beklemesin
                x = await loop.run_in_executor(None, synth, text, rate)
                return len(x) / SR
            await ctx.expose_function('__tts', tts)
        page = await ctx.new_page()
        narr = []

        async def narrate(text):
            """Sesli betimleme: konuşma yokken anlatıcı söyler, bitene kadar beklenir"""
            if not PIPER:
                return
            x = await loop.run_in_executor(None, synth, text, 1.0, True)
            narr.append((time.time(), text))
            await page.wait_for_timeout(len(x) / SR * 1000 + 300)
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
        await page.wait_for_function('window.ilacses && ilacses.sound', timeout=10000)
        await page.evaluate('''(() => {
          window.__tones = []; const s = ilacses.sound, orig = s.tone.bind(s);
          s.tone = (f, ms = 70, vol = 0.18, type = 'sine', when = 0) => {
            if (s.enabled) window.__tones.push({ t: Date.now() + when * 1000, f, ms, vol, type });
            return orig(f, ms, vol, type, when);
          };
        })()''')
        await page.wait_for_timeout(600)
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'maxWidth': 780, 'maxHeight': 1688, 'everyNthFrame': 1})
        if PIPER:                              # ses modeli ve anlatıcı cümleleri kayıttan önce hazır olsun
            for text in NARR: synth(text, 1.0, True)
        await page.wait_for_timeout(300)
        t0 = time.time()                       # videonun başlayacağı an
        await page.evaluate('window.__spoken.length = 0; window.__tones.length = 0')
        await page.wait_for_timeout(600 if PIPER else 2600)
        await narrate(NARR[0])

        await tap(page, '#btn-scan')
        await page.wait_for_selector('#view-result:not([hidden])', timeout=40000)
        await wait_quiet(page, 700 if PIPER else 1200)
        await narrate(NARR[1])
        await tap(page, '#btn-taken')
        await wait_quiet(page, 700 if PIPER else 1500)
        await tap(page, 'a[data-nav="dolap"]')
        await page.wait_for_timeout(500 if PIPER else 3200)
        await narrate(NARR[2])
        await page.wait_for_timeout(1000 if PIPER else 0)
        t1 = time.time()

        spoken = await page.evaluate('window.__spoken')
        tones = await page.evaluate('window.__tones')
        t_epoch0 = await page.evaluate('Date.now()') / 1000 - (time.time() - t0)
        await cdp.send('Page.stopScreencast')
        await ctx.close(); await browser.close()
        return frames, spoken, tones, narr, t0, t1, t_epoch0


def soundtrack(path, spoken, tones, narr, t0, t_epoch0, length):
    """Konuşma, anlatıcı ve bipleri videonun zamanına göre tek ses kanalında birleştirir (44,1 kHz)"""
    from scipy.signal import resample_poly
    sr = 44100; mix = np.zeros(int(length * sr) + 1, dtype=np.float32)
    def put(x, a):
        i = int(round(a * sr))
        if i < 0: x, i = x[-i:], 0
        x = x[:max(0, len(mix) - i)]; mix[i:i + len(x)] += x
    for s in spoken:
        a, b = s['t'] / 1000 - t_epoch0, s['end'] / 1000 - t_epoch0
        x = resample_poly(synth(s['text'], s['rate']), 2, 1).astype(np.float32)[:int((b - a) * sr)]
        put(x * 0.8, a)
    for tn, text in narr:
        put(resample_poly(synth(text, 1.0, True), 2, 1).astype(np.float32) * 0.8, tn - t0)
    for b in tones:
        put(tone(b['f'], b['ms'], b['vol'], b['type'], sr), b['t'] / 1000 - t_epoch0)
    peak = float(np.abs(mix).max() or 1)
    if peak > 0.98: mix *= 0.98 / peak
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr)
        f.writeframes((mix * 32767).astype(np.int16).tobytes())


def sound_cues(tones, t_epoch0, length):
    """Önemli sesler alt yazıda da yazsın: yön bulma bipleri, onay sesi, uyarı sesleri (tık sesleri hariç)"""
    names = {'guide': '[yön bulma bipleri]', 'ok': '[onay sesi]', 'warn': '[uyarı sesi]', 'danger': '[tehlike uyarısı sesi]'}
    groups = []
    for b in sorted(tones, key=lambda b: b['t']):
        a = b['t'] / 1000 - t_epoch0
        if a < 0 or a >= length or b['ms'] <= 25:
            continue
        kind = 'danger' if b['type'] == 'square' else 'warn' if b['type'] == 'triangle' else 'ok' if b['ms'] >= 100 else 'guide'
        if groups and groups[-1][2] == kind and a - groups[-1][1] < 1.2:
            groups[-1][1] = a + b['ms'] / 1000
        else:
            groups.append([a, a + b['ms'] / 1000, kind])
    return [(a, min(length, max(e, a + 1.0)), names[k]) for a, e, k in groups]


with tempfile.TemporaryDirectory() as vdir:
    frames, spoken, tones, narr, t0, t1, t_epoch0 = asyncio.run(record())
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
    if PIPER:
        wav, tmp = Path(vdir) / 'ses.wav', Path(vdir) / 'sesli.mp4'
        soundtrack(wav, spoken, tones, narr, t0, t_epoch0, length)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(mp4), '-i', str(wav), '-map', '0:v', '-map', '1:a',
                        '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k',
                        '-shortest', '-movflags', '+faststart', str(tmp)], check=True)
        tmp.replace(mp4)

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
    cues = sorted(cues + sound_cues(tones, t_epoch0, length))
    vtt = ['WEBVTT', '']
    for i, (a, b, text) in enumerate(cues, 1):
        vtt += [str(i), f'{ts(a)} --> {ts(b)}', text, '']
    (OUT / 'ilacses-tanitim.vtt').write_text('\n'.join(vtt), encoding='utf-8')
    print(f'{mp4} ({mp4.stat().st_size // 1024} KB, {length:.1f} sn), {len(cues)} altyazı')
    for a, b, text in cues:
        print(f'  {a:5.1f}-{b:5.1f}  {text}')
    for tn, text in narr:
        print(f'  {tn - t0:5.1f}  (anlatıcı) {text}')
