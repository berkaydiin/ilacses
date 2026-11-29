"""Tanıtım sayfalarındaki "kaydın yazılı dökümü"nü alt yazılardan yeniden üretir (tanitim.html, en.html).
Söylenenler VTT'den gelir; ekranda olanların zamanı alt yazılara göre hesaplanır (kayıt aracındaki akışla aynı sıra).
Kullanım: python3 tools/record_video.py && python3 tools/make_en_vtt.py && python3 tools/make_transcript.py"""
import html, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def cues(path):
    out = []
    for block in re.split(r'\n\n+', path.read_text(encoding='utf-8').strip())[1:]:
        lines = block.strip().split('\n')
        a, b = [sum(float(x) * 60 ** i for i, x in enumerate(reversed(t.split(':')))) for t in lines[1].split(' --> ')]
        out.append([a, b, ' '.join(lines[2:])])
    return out


def merge_result(c, start, end):
    """Sonuç konuşması cümle cümle okunur; dökümde tek satır olsun. Diğer konuşmalar ayrı kalır."""
    merged = []
    for a, b, t in c:
        if t.startswith('['):
            continue
        if merged and start <= a < end and start <= merged[-1][0] < end:
            merged[-1][1] = b; merged[-1][2] += ' ' + t
        else:
            merged.append([a, b, t])
    return merged


def mmss(t):
    return f'{int(t) // 60}:{int(t) % 60:02d}'


SCREEN = {
    'tr': ['Ana sayfa açık. Bugünkü dozlarda "Tansiyon ilacım" için "Zamanı geldi" yazıyor.',
           '"Kutuyu okut" düğmesine basılıyor, kamera açılıyor. Kamerada kutunun arka yüzü var; karekod görünmüyor.',
           'Kutu çevriliyor; karekod görüntünün sol kenarında, bulanık. Uygulama onu sarı çerçeveyle işaretliyor.',
           'Kod ortaya geliyor ve okunuyor. Sonuç ekranı: yeşil "Doz zamanı" şeridi, ilacın adı, son kullanma tarihi, etken madde. Konuşma sürerken "Tekrar dinle" düğmesi "Sustur" oluyor.',
           '"Aldım" düğmesine basılıyor. Şerit "Alındı olarak kaydedildi" oluyor.',
           '"Dolabım" açılıyor: ilacın kartında doz saati ve en son alındığı saat görünüyor.'],
    'en': ["The home screen. Under today's doses, \"My blood pressure pills\" is marked as due.",
           'The "Kutuyu okut" (Scan the box) button is pressed and the camera opens. It shows the back of the box, with no code in view.',
           'The box is turned. The code appears at the left edge of the picture, blurred; the app marks it with a yellow frame.',
           'The code reaches the centre and is read. The result screen shows a green "dose due" banner, the drug name, expiry date and active ingredient. While the app speaks, the "Tekrar dinle" (Listen again) button turns into "Sustur" (Stop).',
           '"Aldım" (Taken) is pressed. The banner changes to "Saved as taken".',
           '"Dolabım" (My cabinet) opens. The medicine\'s card shows its dose time and when it was last taken.'],
}
LABEL = {'tr': ('Ekranda', 'Uygulama', 'Ses'), 'en': ('On screen', 'App', 'Sound')}

for page, vtt, lang, summary in [('tanitim.html', 'ilacses-tanitim.vtt', 'tr', 'Kaydın yazılı dökümü: söylenenler ve ekranda olanlar'),
                                 ('en.html', 'ilacses-tanitim.en.vtt', 'en', 'Transcript: what the app says and what happens on screen')]:
    c = cues(ROOT / 'video' / vtt)
    find = lambda *words: next(x for x in c if any(w in x[2] for w in words))   # konuşmayı içeriğinden bul
    cam, left, res, saved = find('Kamera', 'Camera'), find('sola', 'left'), find('Tansiyon ilacım.', 'My blood pressure pills.'), find('Kaydettim', 'Saved')
    events = [(0, 's', SCREEN[lang][0]), (max(0, cam[0] - 0.6), 's', SCREEN[lang][1]), (max(0, left[0] - 2), 's', SCREEN[lang][2]),
              (res[0] - 0.01, 's', SCREEN[lang][3]), (saved[0] - 0.01, 's', SCREEN[lang][4]), (saved[1] + 1.2, 's', SCREEN[lang][5])]
    events += [(a, 'a', t) for a, b, t in merge_result(c, res[0], saved[0])]
    events += [(a, 'n', t.strip('[]')) for a, b, t in c if t.startswith('[')]
    events.sort(key=lambda e: (e[0], e[1] != 's'))
    items = []
    for t, kind, text in events:
        if kind == 's':
            items.append(f'              <li class="tr--screen"><span class="tr__t">{mmss(t)}</span> <span class="tr__who">{LABEL[lang][0]}:</span> {html.escape(text, quote=False)}</li>')
        elif kind == 'n':
            items.append(f'              <li class="tr--screen"><span class="tr__t">{mmss(t)}</span> <span class="tr__who">{LABEL[lang][2]}:</span> {html.escape(text.capitalize(), quote=False)}</li>')
        else:
            items.append(f'              <li><span class="tr__t">{mmss(t)}</span> <span class="tr__who">{LABEL[lang][1]}:</span> “{html.escape(text, quote=False)}”</li>')
    p = ROOT / page
    s = p.read_text(encoding='utf-8')
    s2 = re.sub(r'(<summary>' + re.escape(summary) + r'</summary>\n\s*<ol>\n)(.*?)(\n\s*</ol>)', lambda m: m.group(1) + '\n'.join(items) + m.group(3), s, count=1, flags=re.S)
    if s2 == s:
        raise SystemExit(f'{page}: döküm bölümü bulunamadı')
    p.write_text(s2, encoding='utf-8')
    print(page, len(items), 'satır')
