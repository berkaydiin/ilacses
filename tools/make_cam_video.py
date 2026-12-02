"""Uçtan uca test için sahte kamera videoları üretir (Chrome --use-file-for-fake-video-capture).

1) /tmp/ilacses-cam.y4m: 4 sn kodsuz kutu, 5 sn solda bulanık kod (bulucu görür, çözücü okuyamaz), 6 sn ortada net kod.
2) /tmp/ilacses-cam-kalite.y4m: görüntü kalitesi uyarıları için 6'şar sn: karanlık, kodun üstünde parlama, çok bulanık.
   Üçünde de kod okunamaz (bozulma düzeyleri docs/kalite-kalibrasyon.md'deki okunamayan kademelerden).
Gerekenler: Pillow, numpy, ffmpeg.  Kullanım: python3 tools/make_cam_video.py [çıktı.y4m] [kalite.y4m]"""
import subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
S = Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'scenes'
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ilacses-cam.y4m'
out_q = sys.argv[2] if len(sys.argv) > 2 else '/tmp/ilacses-cam-kalite.y4m'


def video(frames, path):
    with tempfile.TemporaryDirectory() as d:
        for i, f in enumerate(frames):
            f.save(f'{d}/f{i:03d}.png')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '10', '-i', f'{d}/f%03d.png', '-pix_fmt', 'yuv420p', path], check=True)
    print('video:', path)


nocode = Image.open(S / 'scene-nocode.jpg').convert('RGB')
left = Image.open(S / 'scene-01.jpg').convert('RGB').filter(ImageFilter.GaussianBlur(5))
center = Image.open(S / 'scene-00.jpg').convert('RGB')
video([nocode] * 40 + [left] * 50 + [center] * 60, out)

# Kalite videosu: scene-00'da kod ortada, kenarı 216 piksel
arr = np.asarray(center, np.float32)
dark = Image.fromarray(np.clip(arr * 0.06 + np.random.default_rng(1).normal(0, 2, arr.shape), 0, 255).astype(np.uint8))
yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
dist = np.sqrt(((xx - 630) / 1.3) ** 2 + ((yy - 360) / 0.8) ** 2)
a = np.clip((110 - dist) / 30, 0, 1)[..., None]
glare = Image.fromarray((arr * (1 - a) + 255 * a).astype(np.uint8))
blur = center.filter(ImageFilter.GaussianBlur(9))
video([dark] * 60 + [glare] * 60 + [blur] * 60, out_q)
