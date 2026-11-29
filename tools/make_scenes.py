"""Test için sentetik "ilaç kutusu" sahneleri üretir.

Her sahnede kutu yüzeyi, ilaç adı, küçük yazılar, çizgili barkod (bazılarında) ve
GS1 DataMatrix karekod bulunur. Karekodun konumu, boyutu, bulanıklığı ve ışık düzeyi değişir.
Çıktı: test/fixtures/scenes/*.png ve truth.json (karekodun gerçek konumu)

Kullanım: python3 tools/make_scenes.py
"""
import json, random, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / 'test' / 'fixtures'
OUT = FIX / 'scenes'
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONTB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
codes = sorted(FIX.glob('demo-*.png'))

LINES = ['Her film tablet 500 mg etkin madde içerir.', 'Yardımcı maddeler: laktoz, mısır nişastası',
         'Kullanmadan önce kullanma talimatını okuyunuz.', '25 °C altındaki oda sıcaklığında saklayınız.',
         'Çocukların göremeyeceği, erişemeyeceği yerde saklayınız.', 'Reçete ile satılır.',
         'Ruhsat sahibi: Örnek İlaç San. ve Tic. A.Ş.', 'Ağızdan kullanılır.']

def scene(i, code_png, cx, cy, size, blur=0.0, dark=1.0, rot=0, linear_barcode=True, W=1280, H=720):
    bg = random.choice([(238, 240, 236), (250, 246, 238), (226, 236, 245), (244, 232, 232)])
    img = Image.new('RGB', (W, H), bg)
    d = ImageDraw.Draw(img)
    # Kutunun dışı (masa) ve kutu yüzü
    d.rectangle([0, 0, W, H], fill=(120, 105, 90))
    d.rectangle([40, 30, W - 40, H - 30], fill=bg)
    accent = random.choice([(200, 30, 40), (20, 90, 170), (0, 130, 90)])
    d.rectangle([40, 30, W - 40, 110], fill=accent)
    d.text((70, 140), random.choice(['PAROLİN', 'TANSİYOL', 'METFORİL', 'İBUFEN']), font=ImageFont.truetype(FONTB, 92), fill=(30, 30, 30))
    d.text((74, 250), '500 mg 20 film tablet', font=ImageFont.truetype(FONT, 44), fill=(50, 50, 50))
    f = ImageFont.truetype(FONT, 22)
    y = 330
    for line in random.sample(LINES, 6):
        d.text((74, y), line, font=f, fill=(60, 60, 60)); y += 34
    if linear_barcode:
        x = 760
        for k in range(70):
            wbar = random.choice([2, 2, 4, 6])
            if k % 2 == 0: d.rectangle([x, 560, x + wbar, 650], fill=(20, 20, 20))
            x += wbar
    # Karekod
    code = Image.open(code_png).convert('RGB')
    side = int(size * min(W, H))
    code = code.resize((side, side), Image.NEAREST)
    if rot:
        code = code.rotate(rot, expand=True, fillcolor=bg)
    px, py = int(cx * W - code.width / 2), int(cy * H - code.height / 2)
    img.paste(code, (px, py))
    # Karekodun yanındaki okunur bilgiler (kutularda olduğu gibi)
    d.text((px + code.width + 12, py + 4), 'GTIN 0200000000001', font=ImageFont.truetype(FONT, max(12, side // 9)), fill=(40, 40, 40))
    d.text((px + code.width + 12, py + side // 3), 'SKT 01.2028', font=ImageFont.truetype(FONT, max(12, side // 9)), fill=(40, 40, 40))
    if blur: img = img.filter(ImageFilter.GaussianBlur(blur))
    if dark != 1.0: img = ImageEnhance.Brightness(img).enhance(dark)
    # Hafif sensör gürültüsü
    noise = Image.effect_noise((W, H), 12).convert('RGB')
    img = Image.blend(img, noise, 0.06)
    name = f'scene-{i:02d}.jpg'
    img.save(OUT / name, quality=88)
    return {'file': name, 'code': code_png.name, 'cx': (px + code.width / 2) / W, 'cy': (py + code.height / 2) / H,
            'size': code.width / min(W, H), 'blur': blur, 'dark': dark, 'rot': rot}

truth = []
specs = [
    # cx, cy, size, blur, dark, rot
    (0.50, 0.50, 0.30, 0, 1, 0), (0.18, 0.55, 0.25, 0, 1, 0), (0.82, 0.40, 0.25, 0, 1, 0),
    (0.50, 0.18, 0.22, 0, 1, 0), (0.50, 0.80, 0.22, 0, 1, 0), (0.70, 0.62, 0.10, 0, 1, 0),
    (0.50, 0.50, 0.65, 0, 1, 0), (0.45, 0.55, 0.28, 2.5, 1, 0), (0.55, 0.45, 0.28, 0, 0.35, 0),
    (0.60, 0.55, 0.26, 0, 1, 12), (0.30, 0.35, 0.18, 0.8, 0.8, -8), (0.85, 0.80, 0.14, 0, 1, 0),
]
for i, s in enumerate(specs):
    truth.append(scene(i, codes[i % len(codes)], *s))
# Karekodsuz sahne: bulucu bir şey bulmamalı (yanlış alarm testi)
img = Image.open(OUT / truth[0]['file'])
blank = Image.new('RGB', (1280, 720), (238, 240, 236)); d = ImageDraw.Draw(blank)
d.text((70, 140), 'PAROLİN', font=ImageFont.truetype(FONTB, 92), fill=(30, 30, 30))
y = 300
for line in LINES: d.text((74, y), line, font=ImageFont.truetype(FONT, 22), fill=(60, 60, 60)); y += 34
blank.save(OUT / 'scene-nocode.jpg', quality=88)
truth.append({'file': 'scene-nocode.jpg', 'code': None})
(OUT / 'truth.json').write_text(json.dumps(truth, indent=1))
print(len(truth), 'sahne üretildi')
