"""Tanıtım videosunun Türkçe alt yazısından (video/ilacses-tanitim.vtt) aynı zamanlamayla İngilizce alt yazı üretir.
Çeviri cümle cümle yapılır; videoda geçen her cümlenin karşılığı burada. Bilinmeyen cümle çıkarsa hata verir.
Kullanım: python3 tools/make_en_vtt.py"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SLOT = {'Sabah': 'Morning', 'Öğle': 'Midday', 'Akşam': 'Evening', 'Gece': 'Night'}
AY = {'Ocak': 'January', 'Şubat': 'February', 'Mart': 'March', 'Nisan': 'April', 'Mayıs': 'May', 'Haziran': 'June', 'Temmuz': 'July',
      'Ağustos': 'August', 'Eylül': 'September', 'Ekim': 'October', 'Kasım': 'November', 'Aralık': 'December'}
FIXED = {
    'Kamera açık.': 'Camera on.',
    'Kod görünmüyor.': "I can't see a code.",
    'Kodu göremiyorum.': "I can't see a code.",
    'Kutuyu yavaşça çevir, başka bir yüzünü dene.': 'Turn the box slowly and try another side.',
    'Telefonu biraz sola kaydır.': 'Move the phone a little to the left.',
    'Tansiyon ilacım.': 'My blood pressure pills.',
    'Cromtol 5 miligram tablet, 28 tablet.': 'Cromtol 5 milligram tablets, 28 tablets.',
    'Etken madde: nebivolol hidroklorür.': 'Active ingredient: nebivolol hydrochloride.',
    'Henüz almadın.': "You haven't taken it yet.",
    'Alınca "Aldım" düğmesine bas.': 'Press "Aldım" (Taken) once you take it.',
}
PATTERNS = [
    (r'Son kullanma tarihi (\d+) (\w+) (\d{4})\.', lambda m: f'Expiry date {m[1]} {AY[m[2]]} {m[3]}.'),
    (r'(\d+) yıl (\d+) ay var\.', lambda m: f"{m[1]} year{'s' if m[1] != '1' else ''} {m[2]} month{'s' if m[2] != '1' else ''} left."),
    (r'(Sabah|Öğle|Akşam|Gece) dozu zamanı, (?:saat )?(\d\d:\d\d)\.', lambda m: f'{SLOT[m[1]]} dose is due, {m[2]}.'),
    (r'Kaydettim: Tansiyon ilacım, saat (\d\d:\d\d)\.', lambda m: f'Saved: my blood pressure pills, {m[1]}.'),
]


SOUND = {'[yön bulma bipleri]': '[guidance beeps]', '[onay sesi]': '[confirmation sound]', '[uyarı sesi]': '[warning sound]',
         '[tehlike uyarısı sesi]': '[danger alert sound]'}


def sentence(s):
    if s in SOUND:
        return SOUND[s]
    if s in FIXED:
        return FIXED[s]
    for pat, fn in PATTERNS:
        m = re.fullmatch(pat, s)
        if m:
            return fn(m)
    raise SystemExit(f'Çevirisi olmayan cümle: {s!r} (tools/make_en_vtt.py içine ekle)')


def translate(text):
    return ' '.join(sentence(s) for s in re.split(r'(?<=[.!?])\s+', text.strip()) if s)


src = (ROOT / 'video/ilacses-tanitim.vtt').read_text(encoding='utf-8')
out = ['WEBVTT', '']
for block in re.split(r'\n\n+', src.strip())[1:]:
    lines = block.strip().split('\n')
    out += [lines[0], lines[1], translate(' '.join(lines[2:])), '']
(ROOT / 'video/ilacses-tanitim.en.vtt').write_text('\n'.join(out), encoding='utf-8')
print('\n'.join(out))
