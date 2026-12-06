"""İlaçSes tanıtım filmini kurar (1920x1080, 30 fps).

Girdi:
  tools/film/sahne.html          sahneler (her anlatıcı cümlesi bir adım)
  $FILM_SES/sesler.json + wav    metin -> ses dosyası (ElevenLabs; deneme için yer_tutucu_ses.py)
  /tmp/film/demo.mp4, demo.json  kaydet_demo.py'nin çıktısı (aynı seslerle kaydedilmiş olmalı)
Çıktı (video/):
  ilacses-film.mp4               temiz sürüm (sitede <track> ile alt yazı)
  ilacses-film.vtt               Türkçe alt yazı (anlatıcı + "İlaçSes:" ile uygulama)
  ilacses-film.en.vtt            İngilizce alt yazı (film_en_vtt.py)
  ilacses-film-altyazili.mp4     alt yazısı görüntüye gömülü sürüm (sosyal medya); -en.mp4 İngilizcesi
  ilacses-film-kapak.jpg         kapak karesi
Kullanım: python3 tools/film/kur_film.py [--onizle | --ses]
  --onizle: yalnızca her adımın son halini /tmp/film/kare/ altına çizer.
  --parca a3,demo: yalnız bu adımları yeniden çizer, diğer parçaları önceki kurulumdan alır.
  --ses: görüntüyü yeniden çizmeden yalnız sesi, alt yazıyı ve gömülü sürümü yeniler.
"""
import json, math, os, re, shutil, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
FILM = Path(__file__).resolve().parent
SES = Path(os.environ.get('FILM_SES', FILM / 'ses'))
TMP = Path('/tmp/film'); PARTS = TMP / 'parca'; PARTS.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'video'
FPS, W, H, SR = 30, 1920, 1080, 48000
ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
PREVIEW = '--onizle' in sys.argv
ONLY = sys.argv[sys.argv.index('--parca') + 1].split(',') if '--parca' in sys.argv else []   # yalnız bu adımları yeniden çiz

SENARYO = json.loads((FILM / 'senaryo.json').read_text(encoding='utf-8'))
LINES = {l['id']: l for l in SENARYO['satirlar']}
SESLER = json.loads((SES / 'sesler.json').read_text(encoding='utf-8'))
DEMO = json.loads((TMP / 'demo.json').read_text(encoding='utf-8'))

SCENES = [('kanca', ['a1', 'a2', 'a3']), ('rakamlar', ['a4', 'a5', 'a6']), ('cozum', ['a7', 'a8']), ('demo', ['demo']),
          ('ozellikler', ['a9', 'a10', 'a11', 'a12']), ('guven', ['a13', 'a14', 'a15']), ('kapanis', ['a16', 'a17'])]
# Alt yazıda sayılar rakamla yazılır (seslendirme metni harfle).
ALTYAZI = {
    'a4': 'Dünyada en az 2,2 milyar kişinin görme bozukluğu var.',
    'a5': "Türkiye'de 281 binden fazla kişi görme engelli olarak kayıtlı.",
    'a6': 'Görme kaybı en çok 50 yaşın üstünde görülüyor. Bu, en çok ilaç kullanılan yaş grubu.',
    'a13': "Türkiye'deki 23 bin ilacın resmî listesi telefonunuzda. İnternet gerekmiyor.",
    'a17': 'Hemen denemek için: ilacses.app',
}
FADE = 0.35


def decode(path):
    """Ses dosyasını 48 kHz mono float32 diziye çevirir"""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def clip(text):
    fn = SESLER.get(text)
    if not fn: raise SystemExit(f'sesi yok: {text}')
    return decode(SES / fn)


# 1. Zaman çizelgesi
timeline, t = [], 0.0          # {beat, scene, start, dur, lead, narr}
for si, (scene, beats) in enumerate(SCENES):
    for bi, beat in enumerate(beats):
        first, last = bi == 0, bi == len(beats) - 1
        if beat == 'demo':
            dur = DEMO['sure'] + 0.6
            timeline.append({'beat': beat, 'scene': scene, 'start': t, 'dur': dur, 'lead': 0.3, 'first': True, 'last': True})
            t += dur; continue
        audio = clip(LINES[beat]['metin']); nd = len(audio) / SR
        lead = 1.0 if beat == 'a1' else 0.55 if first else 0.3
        tail = 3.2 if beat == 'a17' else 0.8 if last else 0.4
        dur = lead + nd + tail
        timeline.append({'beat': beat, 'scene': scene, 'start': t, 'dur': dur, 'lead': lead, 'narr': nd, 'audio': audio,
                         'first': first, 'last': last})
        t += dur
TOTAL = t
print(f'süre: {TOTAL:.1f} sn ({TOTAL / 60:.2f} dk)')


# 2. Görüntü
def encode_frames(frames_dir, n, dur, first, last, out, fade_in=FADE):
    vf = [f'tpad=stop_mode=clone:stop_duration={max(0, dur - n / FPS):.3f}', f'trim=duration={dur:.3f}']
    if first: vf.append(f'fade=t=in:st=0:d={fade_in}')
    if last: vf.append(f'fade=t=out:st={dur - FADE:.3f}:d={FADE}')
    tmp = out.with_name(out.stem + '.tmp.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(FPS), '-i', str(frames_dir / 'f%05d.jpg'),
                    '-vf', ','.join(vf), *ENC, str(tmp)], check=True)
    tmp.replace(out)


def panel_states():
    """Demo sırasında sağ paneldeki başlık ve 'İlaçSes söylüyor' balonu"""
    label = 'Uygulamanın gerçek ekran kaydı'
    states = [(0.0, label, 'Ana ekranda tek büyük düğme: Kutuyu okut', '')]
    phase = 'Kamera kodu arıyor'
    for u in DEMO['uygulama']:
        if u['son'] - u['bas'] < 0.3: continue           # sonuç gelince yarıda kesilen cümle
        if u['metin'].startswith('Tansiyon ilacım.'): phase = 'Tek okutmada her şey'
        if u['metin'].startswith('Kaydettim'): phase = 'Doz kaydedildi'
        states.append((u['bas'], label, phase, u['metin']))
    return states


def render_video():
    files = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': W, 'height': H})
        page.goto((FILM / 'sahne.html').as_uri()); page.evaluate('document.fonts.ready')
        page.wait_for_timeout(300)
        for i, b in enumerate(timeline):
            out = PARTS / f'{i:02d}-{b["beat"]}.mp4'; files.append(out)
            if ONLY and b['beat'] not in ONLY and out.exists(): continue
            if b['beat'] == 'demo':
                render_demo(page, b, out); continue
            opts = {'metin': LINES[b['beat']]['metin'], 'bas': b['lead'] * 1000, 'sure': b['narr'] * 1000}
            page.evaluate('([b, o]) => show(b, o)', [b['beat'], opts])
            end_ms = page.evaluate('animEnd()')
            n = min(int(b['dur'] * FPS), math.ceil(end_ms / 1000 * FPS) + 1)
            with tempfile.TemporaryDirectory() as d:
                for k in range(n):
                    page.evaluate(f'at({k * 1000 / FPS})')
                    page.screenshot(path=f'{d}/f{k:05d}.jpg', type='jpeg', quality=92)
                encode_frames(Path(d), n, b['dur'], b['first'], b['last'], out, 0.8 if b['beat'] == 'a1' else FADE)
            print(' ', out.name, f'{b["dur"]:.1f} sn, {n} hareketli kare')
        browser.close()
    return files


def render_demo(page, b, out):
    page.evaluate("show('demo')")
    lead = b['lead']
    with tempfile.TemporaryDirectory() as d:
        d = Path(d); lst = []
        states = panel_states()
        for k, (st, label, title, text) in enumerate(states):
            page.evaluate('([a, b, c]) => demoPanel(a, b, c)', [label, title, text])
            page.wait_for_timeout(30)
            fn = d / f'p{k:03d}.png'; page.screenshot(path=str(fn))
            start = 0 if k == 0 else lead + st
            end = lead + states[k + 1][0] if k + 1 < len(states) else b['dur']
            lst += [f"file '{fn}'", f'duration {end - start:.3f}']
        lst.append(f"file '{fn}'")
        (d / 'l.txt').write_text('\n'.join(lst))
        # Telefon ekranının köşeleri yuvarlak: ekran kaydını maskeyle kes
        from PIL import Image, ImageDraw
        m = Image.new('L', (444, 960), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, 443, 959], 48, fill=255); m.save(d / 'mask.png')
        fc = (f'[0:v]fps={FPS},format=yuv420p[bg];'
              f'[1:v]scale=444:960:flags=lanczos,format=rgba,setpts=PTS+{lead}/TB[v];[2:v]format=gray[m];[v][m]alphamerge[ph];'
              f'[bg][ph]overlay=256:60:eof_action=repeat,trim=duration={b["dur"]:.3f},'
              f'fade=t=in:st=0:d={FADE},fade=t=out:st={b["dur"] - FADE:.3f}:d={FADE}[o]')
        tmp = out.with_name(out.stem + '.tmp.mp4')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(d / 'l.txt'),
                        '-i', str(TMP / 'demo.mp4'), '-loop', '1', '-i', str(d / 'mask.png'),
                        '-filter_complex', fc, '-map', '[o]', *ENC, str(tmp)], check=True)
        tmp.replace(out)
    print(' ', out.name, f'{b["dur"]:.1f} sn (ekran kaydı)')


def preview():
    """Kalabalık anların tam boy kareleri: her adımın son hali ve demo panelinin her durumu"""
    kd = TMP / 'kare'; shutil.rmtree(kd, ignore_errors=True); kd.mkdir()
    with sync_playwright() as p:
        browser = p.chromium.launch(); page = browser.new_page(viewport={'width': W, 'height': H})
        page.goto((FILM / 'sahne.html').as_uri()); page.evaluate('document.fonts.ready'); page.wait_for_timeout(300)
        for b in timeline:
            if b['beat'] == 'demo': continue
            page.evaluate('([b, o]) => show(b, o)', [b['beat'], {'metin': LINES[b['beat']]['metin'], 'bas': b['lead'] * 1000, 'sure': b['narr'] * 1000}])
            page.evaluate('at(99999)'); page.screenshot(path=str(kd / f'{b["beat"]}.jpg'), type='jpeg', quality=90)
        browser.close()
    # Demo: ekran kaydının ortasından bir kareyle
    b = next(x for x in timeline if x['beat'] == 'demo')
    print('kareler:', kd)


# 3. Ses
def tone(f, ms, vol, kind):
    n = int(SR * ms / 1000); tt = np.arange(n) / SR
    ph = 2 * np.pi * f * tt
    w = {'square': np.sign(np.sin(ph)) * 0.6, 'triangle': 2 / np.pi * np.arcsin(np.sin(ph)),
         'sawtooth': 2 * (tt * f % 1) - 1}.get(kind, np.sin(ph))
    env = np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / (SR * 0.005))
    return (w * env * vol).astype(np.float32)


def put(buf, at, x, gain=1.0, max_len=None):
    if max_len is not None:
        x = x[:int(max_len * SR)].copy(); f = min(len(x), int(0.03 * SR))
        if f: x[-f:] *= np.linspace(1, 0, f)
    i = int(round(at * SR)); j = min(len(buf), i + len(x))
    buf[i:j] += x[:j - i] * gain


def render_audio():
    buf = np.zeros(int((TOTAL + 0.5) * SR), dtype=np.float32)
    cues = []
    for b in timeline:
        if b['beat'] == 'demo':
            off = b['start'] + b['lead']
            for n in DEMO['anlatici']:
                a = clip(LINES[n['id']]['metin']); put(buf, off + n['bas'], a)
                cues.append((off + n['bas'], off + n['bas'] + len(a) / SR, LINES[n['id']]['metin']))
            for u in DEMO['uygulama']:
                ln = u['son'] - u['bas']
                put(buf, off + u['bas'], clip(u['metin']), 0.85, ln + 0.03)
                if ln >= 0.3: cues.append((off + u['bas'], off + u['son'], 'İlaçSes: ' + u['metin']))
            for t in DEMO['bipler']:
                put(buf, off + t['bas'], tone(t['f'], t['ms'], t['vol'] * 0.9, t['type']))
            continue
        s = b['start'] + b['lead']; put(buf, s, b['audio'])
        cues.append((s, s + b['narr'], ALTYAZI.get(b['beat'], LINES[b['beat']]['metin'])))
    wav = TMP / 'karisim.wav'
    pcm = (np.clip(buf, -1, 1) * 32767).astype('<i2')
    with wave.open(str(wav), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    return wav, cues


def split_cue(a, b, text, maxc=84):
    """Uzun metni en fazla iki satırlık parçalara böler (cümle sınırından, gerekirse virgülden);
    süreyi harf sayısıyla paylaştırır. "İlaçSes: " etiketi yalnız ilk parçada kalır."""
    who = ''
    if text.startswith('İlaçSes: '): who, text = 'İlaçSes: ', text[len('İlaçSes: '):]
    sents = [p.strip() for p in re.split(r'(?<=[.?!])\s+', text) if p.strip()]
    pieces = []
    for p in sents:
        while len(p) > maxc:
            k = p.rfind(', ', 0, maxc); k = k + 1 if k > 20 else p.rfind(' ', 0, maxc)
            pieces.append(p[:k].strip()); p = p[k:].strip()
        pieces.append(p)
    out = []
    for p in pieces:                          # kısa cümleleri birleştir
        if out and len(out[-1]) + 1 + len(p) <= maxc - len(who): out[-1] += ' ' + p
        else: out.append(p)
    total = sum(len(p) for p in out); res, t = [], a
    for k, p in enumerate(out):
        d = (b - a) * len(p) / total; res.append((t, t + d, (who if k == 0 else '') + p)); t += d
    return res


def wrap2(text, width=54):
    """Tek satıra sığmayanı ortaya en yakın boşluktan ikiye böler; noktalama sonrası tercih edilir,
    sayı ile birimi ("1 yıl") ayrılmaz."""
    if len(text) <= width: return text
    best, score = None, 1e9
    for k, ch in enumerate(text):
        if ch != ' ': continue
        sc = abs(k - len(text) / 2)
        if text[k - 1] in ',.:;?!': sc -= 8
        if text[k - 1].isdigit(): sc += 30
        if sc < score: best, score = k, sc
    return text[:best] + '\n' + text[best + 1:]


def ts(x):
    h, r = divmod(x, 3600); m, s = divmod(r, 60)
    return f'{int(h):02d}:{int(m):02d}:{s:06.3f}'


def write_vtt(cues):
    pieces = [c for a, b, text in sorted(cues) for c in split_cue(a, b, text)]
    rows = ['WEBVTT', '']
    for k, (x, y, p) in enumerate(pieces):      # 0,15 sn uzat ama bir sonrakinin üstüne binme
        end = min(y + 0.15, pieces[k + 1][0]) if k + 1 < len(pieces) else y + 0.15
        rows += [f'{ts(x)} --> {ts(end)}', wrap2(p), '']
    (OUT / 'ilacses-film.vtt').write_text('\n'.join(rows), encoding='utf-8')


def burn(src, dst, vtt):
    """Alt yazıyı gömer: ekranın altında yarı saydam koyu kutu, Red Hat Text 500"""
    from fontTools.ttLib import TTFont
    from fontTools.merge import Merger
    with tempfile.TemporaryDirectory() as d:
        parts = []                               # uygulamanın yazı tipi (Red Hat Text 500), woff2 parçalarından tek TTF
        for sub in ('latin', 'latin-ext'):
            f = TTFont(ROOT / f'fonts/red-hat-text-{sub}-500-normal.woff2'); f.flavor = None
            fp = Path(d) / f'p-{sub}.ttf'; f.save(fp); parts.append(str(fp))
        Merger().merge(parts).save(Path(d) / 'RedHatText-500.ttf')
        # ASS: 1920x1080 ölçeğinde, satırları VTT'deki gibi (otomatik kaydırma yok), yarı saydam koyu kutu
        ev = []; demo = next(x for x in timeline if x['beat'] == 'demo')
        for blk in vtt.read_text(encoding='utf-8').strip().split('\n\n')[1:]:
            ln = blk.split('\n'); a, b = ln[0].split(' --> ')
            t2 = lambda x: (lambda h, m, sec: f'{int(h)}:{m}:{float(sec):05.2f}')(*x.split(':'))
            sec = lambda x: sum(float(v) * m for v, m in zip(x.split(':'), (3600, 60, 1)))
            st = 'B' if demo['start'] <= sec(a) < demo['start'] + demo['dur'] else 'A'   # demoda telefonun yanına
            ev.append(f'Dialogue: 0,{t2(a)},{t2(b)},{st},,0,0,0,,' + '\\N'.join(ln[1:]))
        ass = Path(d) / 'a.ass'
        ass.write_text('\n'.join([
            '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 2', '',
            '[V4+ Styles]',
            'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, '
            'StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
            'Style: A,Red Hat Text Medium,46,&H00FFFFFF,&H00FFFFFF,&H33101A1E,&H33101A1E,0,0,0,0,100,100,0,0,3,14,0,2,80,80,56,1',
            'Style: B,Red Hat Text Medium,46,&H00FFFFFF,&H00FFFFFF,&H33101A1E,&H33101A1E,0,0,0,0,100,100,0,0,3,14,0,2,860,80,56,1', '',
            '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text', *ev]), encoding='utf-8')
        tmp = dst.with_name(dst.stem + '.tmp.mp4')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(src), '-vf',
                        f"ass={ass}:fontsdir={d}",
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'copy',
                        '-movflags', '+faststart', str(tmp)], check=True)
        tmp.replace(dst)


if __name__ == '__main__':
    if PREVIEW:
        preview(); sys.exit()
    silent = TMP / 'sessiz.mp4'
    if not ('--ses' in sys.argv and silent.exists()):   # --ses: görüntü aynı kalır, yalnız ses ve alt yazı yeniden
        files = render_video()
        (TMP / 'parcalar.txt').write_text('\n'.join(f"file '{f}'" for f in files))
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(TMP / 'parcalar.txt'),
                        '-c', 'copy', str(silent)], check=True)
    wav, cues = render_audio()
    OUT.mkdir(exist_ok=True)
    write_vtt(cues)
    final = OUT / 'ilacses-film.mp4'; tmp = final.with_name('ilacses-film.tmp.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(silent), '-i', str(wav), '-map', '0:v', '-map', '1:a',
                    '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
                    '-shortest', '-movflags', '+faststart', str(tmp)], check=True)
    tmp.replace(final)
    subprocess.run([sys.executable, str(FILM / 'film_en_vtt.py')], check=True)        # aynı zamanlamayla İngilizce
    burn(final, OUT / 'ilacses-film-altyazili.mp4', OUT / 'ilacses-film.vtt')
    burn(final, OUT / 'ilacses-film-altyazili-en.mp4', OUT / 'ilacses-film.en.vtt')
    # Kapak: demoda sonuç ekranı, balonda son kullanma tarihi
    demo = next(b for b in timeline if b['beat'] == 'demo')
    skt = next(u for u in DEMO['uygulama'] if u['metin'].startswith('Son kullanma'))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{demo["start"] + demo["lead"] + skt["bas"] + 1:.2f}', '-i', str(final),
                    '-frames:v', '1', '-q:v', '3', str(OUT / 'ilacses-film-kapak.jpg')], check=True)
    print('bitti:', final, f'{TOTAL:.1f} sn')
