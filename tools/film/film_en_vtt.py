"""Tanıtım filminin Türkçe alt yazısından (video/ilacses-film.vtt) aynı zamanlamayla İngilizce alt yazı üretir.
Kullanım: python3 tools/film/film_en_vtt.py   (kur_film.py'den sonra)"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
EN = {
    'Bir ilaç kutusunu elinize alın ve gözlerinizi kapatın.': 'Pick up a medicine box and close your eyes.',
    'Şimdi söyleyin: Bu hangi ilaç? Son kullanma tarihi geçti mi?': 'Now tell me: which medicine is this? Has it expired?',
    'Bu sabahki dozu aldınız mı?': 'Did you take this morning’s dose?',
    'Görmeyen biri için bu soruların cevabı kutunun üstünde yazıyor, ama okuyamıyor.':
        'For a blind person, the answers are printed on the box, but they can’t read them.',
    'Çoğu zaman bir yakınını beklemek zorunda kalıyor.': 'Often they have to wait for a relative to help.',
    'Dünyada en az 2,2 milyar kişinin görme bozukluğu var.': 'At least 2.2 billion people worldwide have a vision impairment.',
    "Türkiye'de 281 binden fazla kişi görme engelli olarak kayıtlı.":
        'In Türkiye, more than 281,000 people are registered as visually impaired.',
    'Görme kaybı en çok 50 yaşın üstünde görülüyor. Bu, en çok ilaç kullanılan yaş grubu.':
        'Vision loss is most common after 50, the age group that takes the most medicine.',
    'İlaçSes bu sorunu, her ilaç kutusunda zaten olan bir şeyle çözüyor: karekodla.':
        'İlaçSes solves this with something every medicine box already has: the 2D code.',
    'Telefonun kamerasını kutuya tutmanız yeterli.': 'Just point the phone’s camera at the box.',
    'İlaçSes kodu bulur, okur ve ilacı size sesli anlatır. Bakın.':
        'İlaçSes finds the code, reads it and tells you about the medicine out loud. Watch.',
    'Ana ekrandaki en büyük düğme: Kutuyu okut.': 'The biggest button on the home screen: Scan the box.',
    'İlaçSes: Kamera açık.': 'İlaçSes: Camera on.',
    'İlaçSes: Kod görünmüyor. Kutuyu yavaşça çevir, başka bir yüzünü dene.':
        'İlaçSes: I can’t see a code. Turn the box slowly and try another side.',
    'İlaçSes: Telefonu biraz sola kaydır.': 'İlaçSes: Move the phone a little to the left.',
    'İlaçSes: Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet.':
        'İlaçSes: My blood pressure pill. Cromtol 5 milligram tablets, 28 tablets.',
    'İlaçSes: İlaç grubu: kalp ve tansiyon ilacı, beta bloker.':
        'İlaçSes: Drug group: heart and blood pressure medicine, beta blocker.',
    'İlaçSes: Etken madde: nebivolol hidroklorür.': 'İlaçSes: Active ingredient: nebivolol hydrochloride.',
    'İlaçSes: Son kullanma tarihi 30 Nisan 2028. 1 yıl 5 ay var.':
        'İlaçSes: Expires 30 April 2028. 1 year and 5 months left.',
    'İlaçSes: Akşam dozu zamanı, 20:00. Henüz almadın.': 'İlaçSes: Time for the evening dose, 20:00. You haven’t taken it yet.',
    'İlaçSes: Alınca "Aldım" düğmesine bas.': 'İlaçSes: When you take it, press “Taken”.',
    'Tek okutmada ilacın adını, ne ilacı olduğunu,': 'With one scan we heard the name, what the medicine is for,',
    'son kullanma tarihini ve dozun zamanının gelip gelmediğini öğrendik.': 'its expiry date and whether the dose is due.',
    'İlaçSes: Kaydettim: Tansiyon ilacım, saat 20:04.': 'İlaçSes: Saved: my blood pressure pill, 20:04.',
    "Aldım'a basınca doz kaydedildi.": 'Pressing “Taken” logged the dose.',
    'Aynı ilacı yanlışlıkla ikinci kez almaya kalkarsanız İlaçSes sizi uyarır.':
        'If you try to take the same medicine twice by mistake, İlaçSes warns you.',
    'Tarihi geçmiş bir kutuda alarm çalar ve bunu her şeyden önce söyler.':
        'On an expired box, an alarm sounds and that’s the first thing it says.',
    'Dolabınızdaki iki ilaç aynı etken maddeyi içeriyorsa sizi uyarır.':
        'If two medicines in your cabinet share an active ingredient, it warns you.',
    'Kutunun üstündeki yazı karekoddaki tarihle çelişirse onu da fark eder.':
        'If the printed date doesn’t match the date in the code, it notices that too.',
    'Kod okunamıyorsa nedenini söyler: ortam karanlık mı, kutuda parlama mı var,':
        'If the code can’t be read, it says why: is it too dark, is there glare on the box,',
    'görüntü bulanık mı.': 'or is the picture blurry.',
    'Ekran okuyucuyla, yalnızca sesle ya da titreşimle kullanılabilir.':
        'It works with a screen reader, with sound only, or with vibration.',
    'Doz saatlerini telefonun takvimine ekler, bir yakınınıza tek dokunuşla haber verir.':
        'It adds dose times to the phone’s calendar and can message a relative with one tap.',
    "Türkiye'deki 23 bin ilacın resmî listesi telefonunuzda. İnternet gerekmiyor.":
        'The official list of 23,000 medicines in Türkiye is on your phone. No internet needed.',
    'Hiçbir bilgi telefondan dışarı çıkmıyor. Dolabınız telefonda şifreli duruyor.':
        'No information leaves the phone. Your cabinet is stored encrypted on the phone.',
    'Ücretsiz. Uygulama mağazası da gerekmiyor; bir internet adresi yeterli.':
        'It’s free. No app store needed, just a web address.',
    'İlaçSes. Kutuyu okut, ilacını dinle.': 'İlaçSes. Scan the box, hear your medicine.',
    'Hemen denemek için: ilacses.app': 'Try it now: ilacses.app',
}


def wrap2(text, width=54):
    if len(text) <= width: return text
    best, score = None, 1e9
    for k, ch in enumerate(text):
        if ch != ' ': continue
        sc = abs(k - len(text) / 2) - (8 if text[k - 1] in ',.:;?!' else 0) + (30 if text[k - 1].isdigit() else 0)
        if sc < score: best, score = k, sc
    return text[:best] + '\n' + text[best + 1:]


src = (ROOT / 'video/ilacses-film.vtt').read_text(encoding='utf-8').strip().split('\n\n')
out = ['WEBVTT', '']
for blk in src[1:]:
    lines = blk.split('\n'); tr = ' '.join(lines[1:])
    if tr not in EN: raise SystemExit(f'Çevirisi olmayan cümle: {tr!r}')
    out += [lines[0], wrap2(EN[tr]), '']
(ROOT / 'video/ilacses-film.en.vtt').write_text('\n'.join(out), encoding='utf-8')
print(len(src) - 1, 'alt yazı')
