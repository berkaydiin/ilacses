"""Uçtan uca test için sahte kamera videosu üretir (Chrome --use-file-for-fake-video-capture).
Sıra: 4 sn kodsuz kutu, 5 sn solda bulanık kod (bulucu görür, çözücü okuyamaz), 6 sn ortada net kod.
Gerekenler: Pillow, ffmpeg.  Kullanım: python3 tools/make_cam_video.py [çıktı.y4m]"""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageFilter
S = Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'scenes'
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ilacses-cam.y4m'
nocode = Image.open(S / 'scene-nocode.jpg').convert('RGB')
left = Image.open(S / 'scene-01.jpg').convert('RGB').filter(ImageFilter.GaussianBlur(5))
center = Image.open(S / 'scene-00.jpg').convert('RGB')
with tempfile.TemporaryDirectory() as d:
    for i, f in enumerate([nocode] * 40 + [left] * 50 + [center] * 60):
        f.save(f'{d}/f{i:03d}.png')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '10', '-i', f'{d}/f%03d.png', '-pix_fmt', 'yuv420p', out], check=True)
print('video:', out)
