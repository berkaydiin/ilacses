"""Deneme için Piper ile geçici sesler üretir (ElevenLabs dosyaları gelmeden zamanlamayı denemek için).
Kullanım: ILACSES_PIPER=/yol/tr_TR-dfki-medium.onnx FILM_SES=/tmp/film/ses-piper python3 tools/film/yer_tutucu_ses.py"""
import json, os, wave
from pathlib import Path
import numpy as np
from piper import PiperVoice, SynthesisConfig

FILM = Path(__file__).resolve().parent
OUT = Path(os.environ['FILM_SES']); OUT.mkdir(parents=True, exist_ok=True)
voice = PiperVoice.load(os.environ['ILACSES_PIPER'])
idx = {}
for row in json.loads((FILM / 'uretim.json').read_text(encoding='utf-8')):
    if row['id'] in idx.values(): continue
    pcm = b''.join(c.audio_int16_bytes for c in voice.synthesize(row['soylenis'], SynthesisConfig(length_scale=1.05)))
    fn = f"{row['id']}.wav"
    with wave.open(str(OUT / fn), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(voice.config.sample_rate); w.writeframes(pcm)
    idx[row['metin']] = fn
(OUT / 'sesler.json').write_text(json.dumps(idx, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(idx), 'ses')
