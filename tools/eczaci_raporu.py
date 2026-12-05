"""docs/eczaci-kontrol.md: "benzer etkili ilaç" uyarısını bir eczacının gözden geçirmesi için rapor üretir.

Bütün sayılar data/ilaclar.json'dan (TİTCK listesi) hesaplanır. --excel verilirse, geçersiz sayılıp yok sayılan
ham ATC kodları da TİTCK Excel dosyasından listelenir.
Kullanım: python3 tools/eczaci_raporu.py [--excel Ruhsatli_Beseri_Tibbi_Urunler_Listesi_GG.AA.YYYY.xlsx]
"""
import argparse, collections, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--excel'); a = ap.parse_args()
    d = json.loads((ROOT / 'data' / 'ilaclar.json').read_text())
    rows = d['rows']
    n = len(rows)
    lvl5 = [r for r in rows if len(r[3]) == 7]
    lvl4 = [r for r in rows if len(r[3]) == 5]
    none = n - len(lvl5) - len(lvl4)
    groups = collections.defaultdict(list)
    for r in rows:
        if r[3]: groups[r[3][:5]].append(r)
    trig = {}
    for g, rs in groups.items():
        subs = {r[3] for r in rs if len(r[3]) == 7}
        # 4. düzeyde aynı, 5. düzeyde (madde) farklı en az iki ürün varsa uyarı çıkabilir
        if len(subs) >= 2: trig[g] = rs
    bad = None
    if a.excel:
        import pandas as pd, build_db
        df = pd.read_excel(a.excel, header=None, dtype=str)
        found = build_db.find_columns(df)
        head, _, _, _, atc_col = found
        raw = df.iloc[head + 1:, atc_col].fillna('').astype(str).str.replace('\xa0', '').str.strip()
        bad = collections.Counter(x for x in raw if x and not build_db.clean_atc(x))

    L = []
    L += [f"# Eczacı kontrolü: \"benzer etkili ilaç\" uyarısı", '',
          f"Bu rapor `python3 tools/eczaci_raporu.py` ile TİTCK listesinin {d['version']} sürümünden üretildi. Sayılar elle yazılmadı.", '',
          '## Durum', '',
          'Özellik **varsayılan olarak kapalı**. Kullanıcı Ayarlar\'dan açmadıkça hiçbir şey söylenmez. Ayardaki metin de',
          '"deneysel, eczacı kontrolünden geçmedi" diyor. Bir eczacı bu raporu onaylamadan varsayılan olarak açılmamalı.', '',
          '## Kural (tamamı bu)', '',
          '1. Okutulan ilacın ATC kodu ve dolaptaki ilaçların ATC kodları **yalnızca TİTCK listesinden** alınır.',
          '2. Kodun ilk 5 karakteri (4. düzey, ör. C07AB) aynı olan, dolaptaki başka bir ilaç varsa uyarı verilir.',
          '3. Etken madde adı zaten eşleşiyorsa bu uyarı verilmez, çünkü daha güçlü olan "aynı etken madde" uyarısı söylenir.',
          '4. İki ilaçta da farklı bir kişi adı yazılıysa (ör. "annem", "babam") uyarı verilmez.',
          '5. Geçersiz ya da eksik kodlu ilaçlar hiçbir uyarıya girmez. Kod düzeltilmez, tahmin edilmez.', '',
          'Yapılmayanlar: Etkileşim kuralı, doz karşılaştırması, 3. düzey ya da üstü gruplama, kombinasyon ilaçların bileşenlerine bakma ve',
          'grup adı söyleme yok. WHO ATC grup adları veride bulunmadığı için uydurulmadı.', '',
          '## Kullanıcının duyduğu ve gördüğü', '',
          'Konuşma: "Dikkat. Bu ilaç, dolabındaki *[kısa ad]* ile ilaç sınıflandırmasında aynı alt grupta. Benzer etkili olabilirler.',
          'İkisini birlikte kullanmadan önce eczacına ya da doktoruna sor."', '',
          'Ekranda: "Benzer etkili ilaç: *[ilaç adı]* (ATC *[4. düzey kod]*)", uyarı renginde.', '',
          '## Veri', '',
          '| | Ürün |', '|---|---|',
          f'| Listedeki ürün | {n} |',
          f'| 5. düzey ATC kodu olan | {len(lvl5)} |',
          f'| Yalnızca 4. düzey kodu olan | {len(lvl4)} |',
          f'| Geçerli kodu olmayan (uyarıya hiç girmez) | {none} |',
          f'| 4. düzey grup sayısı | {len(groups)} |',
          f'| Uyarı çıkarabilecek grup (içinde en az 2 farklı 5. düzey kod) | {len(trig)} |',
          f'| Bu gruplardaki ürün | {sum(len(v) for v in trig.values())} |', '']
    if bad is not None:
        L += ['### Geçersiz sayılan ham kodlar (TİTCK Excel\'inden)', '',
              'Bu kodlar 4. ya da 5. düzey biçimine uymuyor. Yok sayıldılar. Bazıları yazım hatası gibi duruyor (ör. "DO3AX":',
              'O harfi mi sıfır mı?), ama düzeltilmediler.', '', '| Ham kod | Ürün |', '|---|---|']
        L += [f'| `{k}` | {v} |' for k, v in bad.most_common()] + ['']
    # "Ne ilacı" adları (js/atc-gruplari.js): sonuçta adın hemen ardından söylenir, bu özellik açık
    src = (ROOT / 'js' / 'atc-gruplari.js').read_text(encoding='utf-8')
    names = {}
    for block in ('ATC_LEVEL3', 'ATC_LEVEL2'):
        body = re.search(block + r' = \{(.*?)\};', src, re.S)[1]
        for code, name in re.findall(r"([A-Z][0-9]{2}[A-Z]?): '([^']+)'", body): names[code] = name
    used = collections.Counter()
    for r in rows:
        if r[3]: used[r[3][:4] if r[3][:4] in names else r[3][:3]] += 1
    L += ['## "Ne ilacı" adları', '',
          'Sonuç ekranında ve konuşmada ilacın adının hemen ardından "İlaç grubu: ..." deniyor. Bu özellik **açık**: kullanıcılar etken',
          'maddeden ilacın ne için olduğunu çoğu zaman çıkaramıyor. Adlar DSÖ ATC grup başlıklarının sade Türkçe karşılıkları',
          '(`js/atc-gruplari.js`); 2. düzey, yaygın gruplarda 3. düzey. Eczacıya soru: her ad doğru ve kullanıcıyı yanıltmayacak kadar temkinli mi?', '',
          '| Kod | Söylenen ad | Bu adı alan ürün | Uygun mu? (eczacı) |', '|---|---|---|---|']
    L += [f'| {c} | {names[c]} | {used.get(c, 0)} | |' for c in sorted(names)] + ['']
    L += ['## Uyarı çıkarabilecek gruplar', '',
          'Her satırda grubun 4. düzey kodu, içindeki farklı 5. düzey kod sayısı, ürün sayısı ve listedeki etken madde',
          'yazımlarından örnekler var. Eczacının bakması gereken soru şu: Bu grupta iki farklı ilacın birlikte kullanılması,',
          'kullanıcıyı "eczacına sor" diye uyarmayı gerektirir mi?', '',
          '| 4. düzey | Farklı madde (5. düzey) | Ürün | Örnek etken maddeler | Uyarı uygun mu? (eczacı) |', '|---|---|---|---|---|']
    for g in sorted(trig, key=lambda k: (-len(trig[k]), k)):
        rs = trig[g]
        subs = sorted({r[3] for r in rs if len(r[3]) == 7})
        ex = []
        for code in subs:
            ing = next((r[2] for r in rs if r[3] == code and r[2]), '')
            if ing and ing not in ex: ex.append(ing)
        ex_text = '; '.join(e[:40] for e in ex[:4]) + (' …' if len(ex) > 4 else '')
        L.append(f'| {g} | {len(subs)} | {len(rs)} | {ex_text} | |')
    L += ['', '## Eczacıya sorular', '',
          '1. 4. düzey doğru ayrıntı düzeyi mi, yoksa bazı gruplarda çok mu geniş kalıyor? Örneğin farklı yolla',
          '   verilen ürünler (göz damlası ile tablet) aynı grupta olabilir.',
          '2. Uyarı verilmemesi gereken gruplar var mı? Örneğin vitaminler, elektrolitler, cilde sürülen ürünler.',
          '   Varsa listede "hayır" diye işaretlenmeli; uygulama yalnızca bu açık listeyi kullanır, kendi kuralını eklemez.',
          '3. Kombinasyon ürünler (iki etken maddeli) ayrı 4. düzey gruplarda. Tek maddeli bir ürünle aynı maddeyi',
          '   içerdiklerinde bu uyarı çıkmaz; yalnızca "aynı etken madde" uyarısı (etken madde adı eşleşirse) çıkar. Yeterli mi?',
          '4. Konuşma metni anlaşılır ve yeterince temkinli mi?', '',
          '## Onay', '', '| Ad soyad | Unvan / oda sicil no | Tarih | Karar |', '|---|---|---|---|', '| | | | |', '']
    (ROOT / 'docs' / 'eczaci-kontrol.md').write_text('\n'.join(L), encoding='utf-8')
    print(f'{n} ürün, {len(groups)} grup, {len(trig)} uyarı çıkarabilecek grup -> docs/eczaci-kontrol.md')


if __name__ == '__main__':
    main()
