# Ses modeli: lisans ve kaynak

`tr-dfki2-int8.onnx.gz`, Piper projesinin **tr_TR-dfki-medium** Türkçe sesinden türetildi
(Rhasspy, https://huggingface.co/rhasspy/piper-voices/tree/main/tr/tr_TR/dfki/medium).
Kullanılan sürüm, deponun 11 Aralık 2026'da yayımladığı yeniden eğitilmiş model dosyasıdır
(63.221.984 bayt). Dosya adındaki "2" bunu gösterir; 1.10.x sürümlerindeki ilk dosya `tr-dfki-int8.onnx.gz` idi.

- Sesin eğitildiği veri seti DFKI'nin Türkçe konuşma kayıtlarıdır ve
  **CC BY-NC-SA 4.0** lisanslıdır (https://creativecommons.org/licenses/by-nc-sa/4.0/).
  Bu yüzden bu model ve bu klasördeki türevi de aynı lisansla, yalnızca ticari olmayan amaçla kullanılabilir.
- İlaçSes'in yaptığı değişiklik: ağırlıklar kanal başına ölçekle 8 bit tam sayıya sıkıştırıldı
  (`tools/ses_modeli.py`), dosya gzip ile paketlendi. Ses verisi ya da model mimarisi değiştirilmedi.
- `tr-dfki2.json`: modelin ayar dosyasından ses birimi tablosu ve ses ayarları.

İlaçSes ücretsizdir ve ticari değildir. Proje ticari bir ürüne dönüşürse bu ses çıkarılmalı ya da ticari
kullanıma izin veren bir sesle değiştirilmelidir.
