"""Tanıtım videosunun alt yazısı görüntüye gömülü sürümünü üretir (her oynatıcıda görünsün diye).
Alt yazı uygulamanın üstüne değil, videonun altına eklenen koyu bir banda yazılır; ekran kapanmaz.
Kullanım: python3 tools/burn_captions.py   (çıktı: video/ilacses-tanitim-altyazili.mp4 ve -en.mp4)"""
import re, subprocess, sys, tempfile
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.merge import Merger

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'video/ilacses-tanitim.mp4'
W, H, BAND = 600, 1298, 230

def font_dir(tmp):
    # Uygulamanın yazı tipi (Red Hat Text 500), woff2 parçalarından tek TTF
    parts = []
    for sub in ('latin', 'latin-ext'):
        f = TTFont(ROOT / f'fonts/red-hat-text-{sub}-500-normal.woff2'); f.flavor = None
        p = Path(tmp) / f'p-{sub}.ttf'; f.save(p); parts.append(str(p))
    Merger().merge(parts).save(Path(tmp) / 'RedHatText-500.ttf')
    return tmp

def ass_time(t):
    h, m, s = t.split(':'); s = float(s)
    return f'{int(h)}:{int(m):02d}:{int(s):02d}.{int(round((s % 1) * 100)):02d}'

def to_ass(vtt, label):
    events = []
    for block in re.split(r'\n\n+', vtt.strip())[1:]:
        lines = block.strip().split('\n')
        a, b = lines[1].split(' --> ')
        text = ' '.join(lines[2:]).replace('"', '“', 1).replace('"', '”', 1)
        events.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},Alt,,0,0,0,,{text}')
    return f'''[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H + BAND}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Alt,Red Hat Text,33,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,32,32,{H + 46},1
Style: Etiket,Red Hat Text,20,&H00A2ACB0,&H00A2ACB0,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,32,32,{H + 14},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,9:00:00.00,Etiket,,0,0,0,,{label}
''' + '\n'.join(events) + '\n'

with tempfile.TemporaryDirectory() as tmp:
    fd = font_dir(tmp)
    for vtt, label, out in [('ilacses-tanitim.vtt', 'UYGULAMANIN SÖYLEDİĞİ', 'ilacses-tanitim-altyazili.mp4'),
                            ('ilacses-tanitim.en.vtt', 'WHAT THE APP SAYS (TRANSLATED FROM TURKISH)', 'ilacses-tanitim-altyazili-en.mp4')]:
        ass = Path(tmp) / 'a.ass'; ass.write_text(to_ass((ROOT / 'video' / vtt).read_text(encoding='utf-8'), label), encoding='utf-8')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(SRC),
                        '-vf', f"pad={W}:{H + BAND}:0:0:color=0x1f3038,ass={ass}:fontsdir={fd}",
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'copy',
                        str(ROOT / 'video' / out)], check=True)
        print(out, (ROOT / 'video' / out).stat().st_size // 1024, 'KB')
