"""Görüntü kalitesi eşiklerini kalibre etmek için sentetik kutu görüntüleri üretir.

Her temel sahnede karekod ortadadır. Üç bozulma ayrı ayrı, kademeli uygulanır:
  bulanik : Gauss bulanıklığı (sigma, 1280x720 piksel cinsinden)
  karanlik: parlaklık çarpanı + sabit sensör gürültüsü (karanlıkta gürültü görece büyür)
  parlama : karekodun üstüne düşen, kenarı yumuşak, doymuş (255) parlak leke; değer = kodun kapanan alan oranı

Çıktı:
  /tmp/ilacses-kalite/*.png ve etiketler.json  (kalibrasyon için, depoya girmez)
  test/fixtures/kalite/*.png                    (birim testleri için 320 piksel genişliğinde gri küçük kopyalar)

Kullanım: python3 tools/make_quality_set.py && node tools/kalibre_kalite.mjs
"""
import json, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / 'test' / 'fixtures'
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/ilacses-kalite')
OUT.mkdir(parents=True, exist_ok=True)
SMALL = FIX / 'kalite'
SMALL.mkdir(parents=True, exist_ok=True)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONTB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
W, H = 1280, 720

BLUR = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8]
DARK = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12, 0.08, 0.05, 0.03]
GLARE = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.65, 0.8]
LINES = ['Kullanmadan önce kullanma talimatını okuyunuz.', '25 °C altındaki oda sıcaklığında saklayınız.',
         'Çocukların göremeyeceği, erişemeyeceği yerde saklayınız.', 'Reçete ile satılır.', 'Ağızdan kullanılır.']


def base(code_png, bg, size, seed):
    random.seed(seed)
    img = Image.new('RGB', (W, H), (120, 105, 90)); d = ImageDraw.Draw(img)
    d.rectangle([40, 30, W - 40, H - 30], fill=bg)
    d.text((70, 60), random.choice(['PAROLİN', 'TANSİYOL', 'METFORİL']), font=ImageFont.truetype(FONTB, 70), fill=(30, 30, 30))
    y = 470
    for line in LINES[:4]:
        d.text((74, y), line, font=ImageFont.truetype(FONT, 22), fill=(60, 60, 60)); y += 34
    side = int(size * H)
    # Basılı kodda beyaz modüller kartonun rengindedir (255 değil); parlama ölçüsü yalnızca yansımayı yakalasın
    c = np.asarray(Image.open(code_png).convert('L').resize((side, side), Image.NEAREST)) < 128
    code = Image.fromarray(np.where(c[..., None], np.array([28, 28, 28], np.uint8), np.array(bg, np.uint8)).astype(np.uint8))
    px, py = W // 2 - side // 2, H // 2 - side // 2 - 20
    img.paste(code, (px, py))
    d.text((px + side + 16, py + 6), 'SKT 01.2028', font=ImageFont.truetype(FONT, 20), fill=(40, 40, 40))
    return img, (px, py, side)


def noisy(arr, sigma, rng):
    return np.clip(arr + rng.normal(0, sigma, arr.shape), 0, 255)


def save(img, name, labels, **meta):
    img.save(OUT / name)
    labels.append({'file': name, **meta})


def main():
    codes = sorted(FIX.glob('demo-*.png'))
    bases = [(codes[0], (238, 240, 236), 0.30), (codes[1], (250, 246, 238), 0.24),
             (codes[2], (226, 236, 245), 0.34), (codes[3], (244, 232, 232), 0.20)]
    labels, rng = [], np.random.default_rng(11)
    for b, (code, bg, size) in enumerate(bases):
        img, (px, py, side) = base(code, bg, size, b)
        arr = np.asarray(img, dtype=np.float32)
        for s in BLUR:
            out = img.filter(ImageFilter.GaussianBlur(s)) if s else img
            save(Image.fromarray(noisy(np.asarray(out, np.float32), 3, rng).astype(np.uint8)), f'b{b}-bulanik-{s}.png', labels, base=b, kind='bulanik', level=s)
        for k in DARK:
            save(Image.fromarray(noisy(arr * k, 3, rng).astype(np.uint8)), f'b{b}-karanlik-{k}.png', labels, base=b, kind='karanlik', level=k)
        yy, xx = np.mgrid[0:H, 0:W]
        cx, cy = px + side * 0.45, py + side * 0.5
        for frac in GLARE:
            out = arr.copy()
            if frac:
                # Kenarı yumuşak elips; çekirdeği doymuş. Yarıçap, kodun yaklaşık "frac" kadarını kapatacak şekilde
                r = side * np.sqrt(frac / np.pi) * 1.15
                dist = np.sqrt(((xx - cx) / 1.3) ** 2 + ((yy - cy) / 0.8) ** 2)
                a = np.clip((r * 1.25 - dist) / (r * 0.35), 0, 1)[..., None]
                out = out * (1 - a) + 255 * a
            save(Image.fromarray(noisy(out, 3, rng).astype(np.uint8)), f'b{b}-parlama-{frac}.png', labels, base=b, kind='parlama', level=frac)
    (OUT / 'etiketler.json').write_text(json.dumps(labels, indent=1))
    # Birim testleri için küçük gri kopyalar (uygulamanın yönlendirme karesiyle aynı boy: 320 genişlik)
    keep = {'b0-bulanik-0.png', 'b0-bulanik-6.png', 'b0-karanlik-1.png', 'b0-karanlik-0.05.png', 'b0-parlama-0.png', 'b0-parlama-0.5.png',
            'b2-bulanik-0.png', 'b2-bulanik-5.png'}
    for f in SMALL.glob('*.png'): f.unlink()
    for name in keep:
        im = Image.open(OUT / name).convert('L')
        im.resize((320, round(im.height * 320 / im.width)), Image.BILINEAR).save(SMALL / name)
    print(len(labels), 'görüntü ->', OUT, '|', len(keep), 'küçük kopya ->', SMALL)


if __name__ == '__main__':
    main()
