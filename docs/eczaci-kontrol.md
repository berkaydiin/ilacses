# Eczacı kontrolü: "benzer etkili ilaç" uyarısı

Bu rapor `python3 tools/eczaci_raporu.py` ile TİTCK listesinin 2026-12-11 sürümünden üretildi. Sayılar elle yazılmadı.

## Durum

Özellik **varsayılan olarak kapalı**. Kullanıcı Ayarlar'dan açmadıkça hiçbir şey söylenmez. Ayardaki metin de
"deneysel, eczacı kontrolünden geçmedi" diyor. Bir eczacı bu raporu onaylamadan varsayılan olarak açılmamalı.

## Kural (tamamı bu)

1. Okutulan ilacın ATC kodu ve dolaptaki ilaçların ATC kodları **yalnızca TİTCK listesinden** alınır.
2. Kodun ilk 5 karakteri (4. düzey, ör. C07AB) aynı olan, dolaptaki başka bir ilaç varsa uyarı verilir.
3. Etken madde adı zaten eşleşiyorsa bu uyarı verilmez, çünkü daha güçlü olan "aynı etken madde" uyarısı söylenir.
4. İki ilaçta da farklı bir kişi adı yazılıysa (ör. "annem", "babam") uyarı verilmez.
5. Geçersiz ya da eksik kodlu ilaçlar hiçbir uyarıya girmez. Kod düzeltilmez, tahmin edilmez.

Yapılmayanlar: Etkileşim kuralı, doz karşılaştırması, 3. düzey ya da üstü gruplama, kombinasyon ilaçların bileşenlerine bakma ve
grup adı söyleme yok. WHO ATC grup adları veride bulunmadığı için uydurulmadı.

## Kullanıcının duyduğu ve gördüğü

Konuşma: "Dikkat. Bu ilaç, dolabındaki *[kısa ad]* ile ilaç sınıflandırmasında aynı alt grupta. Benzer etkili olabilirler.
İkisini birlikte kullanmadan önce eczacına ya da doktoruna sor."

Ekranda: "Benzer etkili ilaç: *[ilaç adı]* (ATC *[4. düzey kod]*)", uyarı renginde.

## Veri

| | Ürün |
|---|---|
| Listedeki ürün | 23113 |
| 5. düzey ATC kodu olan | 21963 |
| Yalnızca 4. düzey kodu olan | 638 |
| Geçerli kodu olmayan (uyarıya hiç girmez) | 512 |
| 4. düzey grup sayısı | 629 |
| Uyarı çıkarabilecek grup (içinde en az 2 farklı 5. düzey kod) | 381 |
| Bu gruplardaki ürün | 20680 |

### Geçersiz sayılan ham kodlar (TİTCK Excel'inden)

Bu kodlar 4. ya da 5. düzey biçimine uymuyor. Yok sayıldılar. Bazıları yazım hatası gibi duruyor (ör. "DO3AX":
O harfi mi sıfır mı?), ama düzeltilmediler.

| Ham kod | Ürün |
|---|---|
| `B05D` | 180 |
| `R05X` | 140 |
| `A10X` | 27 |
| `B05Z` | 14 |
| `V09` | 5 |
| `R05` | 4 |
| `C07B` | 4 |
| `N06AX2I` | 4 |
| `C10A` | 3 |
| `V06C` | 3 |
| `B05C` | 3 |
| `DO3AX` | 3 |
| `V03AB17, V04CG05` | 2 |
| `A09A` | 2 |
| `A12C` | 2 |
| `A10B` | 2 |
| `S03CA0l` | 2 |
| `A02A` | 1 |
| `S01AB02ve J01EB05` | 1 |
| `D08A` | 1 |

## "Ne ilacı" adları

Sonuç ekranında ve konuşmada ilacın adının hemen ardından "İlaç grubu: ..." deniyor. Bu özellik **açık**: kullanıcılar etken
maddeden ilacın ne için olduğunu çoğu zaman çıkaramıyor. Adlar DSÖ ATC grup başlıklarının sade Türkçe karşılıkları
(`js/atc-gruplari.js`); 2. düzey, yaygın gruplarda 3. düzey. Eczacıya soru: her ad doğru ve kullanıcıyı yanıltmayacak kadar temkinli mi?

| Kod | Söylenen ad | Bu adı alan ürün | Uygun mu? (eczacı) |
|---|---|---|---|
| A01 | ağız ve diş ilacı | 88 | |
| A02 | mide ilacı | 0 | |
| A02A | mide asidini gideren ilaç | 63 | |
| A02B | mide asidi, ülser ve reflü ilacı | 410 | |
| A03 | mide ve bağırsak kramplarına karşı ilaç | 278 | |
| A04 | bulantı ve kusma önleyici | 131 | |
| A05 | safra ve karaciğer ilacı | 59 | |
| A06 | kabızlık ilacı | 136 | |
| A07 | ishal ve bağırsak ilacı | 131 | |
| A08 | zayıflama ilacı | 10 | |
| A09 | sindirim enzimi | 29 | |
| A10 | şeker hastalığı ilacı | 0 | |
| A10A | insülin | 91 | |
| A10B | şeker düşürücü ilaç | 884 | |
| A11 | vitamin | 390 | |
| A12 | mineral takviyesi | 180 | |
| A13 | tonik | 0 | |
| A14 | anabolik ilaç | 11 | |
| A15 | iştah açıcı | 0 | |
| A16 | sindirim ve metabolizma ilacı | 126 | |
| B01 | kan sulandırıcı | 0 | |
| B01A | kan sulandırıcı | 403 | |
| B02 | kanamayı durdurucu ilaç | 196 | |
| B03 | kansızlık ilacı | 253 | |
| B05 | serum ya da kan yerine geçen sıvı | 1768 | |
| B06 | kan ilacı | 15 | |
| C01 | kalp ilacı | 165 | |
| C01A | kalp ilacı, dijital | 9 | |
| C01B | kalp ritmi ilacı | 41 | |
| C01D | göğüs ağrısı için damar genişletici | 59 | |
| C02 | tansiyon ilacı | 128 | |
| C03 | idrar söktürücü | 94 | |
| C03C | idrar söktürücü | 52 | |
| C04 | damar genişletici | 11 | |
| C05 | damar koruyucu, varis ve hemoroid ilacı | 75 | |
| C07 | kalp ve tansiyon ilacı, beta engelleyici | 188 | |
| C08 | kalp ve tansiyon ilacı, kalsiyum kanal engelleyici | 204 | |
| C09 | tansiyon ilacı | 1023 | |
| C10 | kolesterol ilacı | 580 | |
| D01 | cilt mantar ilacı | 218 | |
| D02 | cilt yumuşatıcı ve koruyucu | 19 | |
| D03 | yara iyileştirici | 45 | |
| D04 | kaşıntı giderici | 32 | |
| D05 | sedef hastalığı ilacı | 35 | |
| D06 | deriye sürülen antibiyotik | 104 | |
| D07 | deriye sürülen kortizonlu ilaç | 194 | |
| D08 | antiseptik, mikrop öldürücü | 62 | |
| D09 | ilaçlı yara örtüsü | 2 | |
| D10 | sivilce ilacı | 81 | |
| D11 | cilt ilacı | 94 | |
| G01 | kadın hastalıkları için mikrop ve mantar ilacı | 82 | |
| G02 | kadın hastalıkları ilacı | 32 | |
| G03 | hormon ilacı, cinsiyet hormonları | 125 | |
| G03A | doğum kontrol hapı ya da hormonu | 51 | |
| G04 | idrar yolu ve prostat ilacı | 514 | |
| H01 | hipofiz hormonu | 91 | |
| H02 | kortizon | 89 | |
| H03 | tiroid ilacı | 86 | |
| H04 | pankreas hormonu | 1 | |
| H05 | kalsiyum dengesi ilacı | 64 | |
| J01 | antibiyotik | 1656 | |
| J01C | antibiyotik, penisilin grubu | 424 | |
| J02 | mantar ilacı | 216 | |
| J04 | verem ilacı | 86 | |
| J05 | virüs ilacı | 295 | |
| J06 | bağışıklık serumu | 118 | |
| J07 | aşı | 149 | |
| L01 | kanser ilacı | 928 | |
| L02 | hormonal kanser ilacı | 92 | |
| L03 | bağışıklığı güçlendirici ilaç | 69 | |
| L04 | bağışıklık baskılayıcı ilaç | 524 | |
| M01 | iltihap giderici ağrı kesici | 0 | |
| M01A | iltihap giderici ağrı kesici | 860 | |
| M02 | eklem ve kas ağrısı için sürülen ilaç | 163 | |
| M03 | kas gevşetici | 267 | |
| M04 | gut ilacı | 15 | |
| M05 | kemik erimesi ilacı | 192 | |
| M09 | kas ve iskelet ilacı | 2 | |
| N01 | uyuşturma ve narkoz ilacı | 168 | |
| N02 | ağrı kesici | 0 | |
| N02A | güçlü ağrı kesici, opioid | 87 | |
| N02B | ağrı kesici ve ateş düşürücü | 443 | |
| N02C | migren ilacı | 71 | |
| N03 | sara ilacı | 562 | |
| N04 | Parkinson ilacı | 183 | |
| N05 | sakinleştirici ve psikiyatri ilacı | 0 | |
| N05A | psikiyatri ilacı, antipsikotik | 734 | |
| N05B | kaygı giderici | 73 | |
| N05C | uyku ilacı | 73 | |
| N06 | psikiyatri ilacı | 15 | |
| N06A | antidepresan | 421 | |
| N06B | dikkat eksikliği ilacı, uyarıcı | 122 | |
| N06D | bunama ilacı | 378 | |
| N07 | sinir sistemi ilacı | 146 | |
| P01 | parazit ilacı | 39 | |
| P02 | bağırsak kurdu ilacı | 74 | |
| P03 | bit ve uyuz ilacı | 24 | |
| R01 | burun ilacı | 156 | |
| R02 | boğaz ilacı | 41 | |
| R03 | astım ve KOAH ilacı | 466 | |
| R03A | astım ve KOAH için solunan ilaç | 308 | |
| R05 | öksürük ve soğuk algınlığı ilacı | 362 | |
| R06 | alerji ilacı | 274 | |
| R07 | solunum ilacı | 11 | |
| S01 | göz ilacı | 353 | |
| S02 | kulak ilacı | 13 | |
| S03 | göz ve kulak ilacı | 10 | |
| V01 | alerji testi ve aşısı | 5 | |
| V03 | zehirlenme ve özel tedavi ilacı | 244 | |
| V04 | tanı testi | 12 | |
| V06 | besin ürünü | 14 | |
| V07 | tedavi dışı yardımcı ürün | 1 | |
| V08 | görüntüleme için kontrast madde | 224 | |
| V09 | teşhis için radyoaktif ilaç | 128 | |
| V10 | tedavi için radyoaktif ilaç | 8 | |

## Uyarı çıkarabilecek gruplar

Her satırda grubun 4. düzey kodu, içindeki farklı 5. düzey kod sayısı, ürün sayısı ve listedeki etken madde
yazımlarından örnekler var. Eczacının bakması gereken soru şu: Bu grupta iki farklı ilacın birlikte kullanılması,
kullanıcıyı "eczacına sor" diye uyarmayı gerektirir mi?

| 4. düzey | Farklı madde (5. düzey) | Ürün | Örnek etken maddeler | Uyarı uygun mu? (eczacı) |
|---|---|---|---|---|
| B05BB | 2 | 540 | sodyum klorür, kalsiyum klorür.2h2o, pot; sodyum klorür, dekstroz monohidrat | |
| B05BA | 4 | 534 | l-izolösin, l-lösin, l-lizin monohidrat,; saf zeytinyaği, saf soya yaği; karbonhidratlar; combinations | |
| N03AX | 10 | 484 | lamotrijin; topiramat; gabapentin; levetirasetam … | |
| M01AE | 9 | 471 | ibuprofen; naproksen sodyum; ketoprofen; flurbiprofen … | |
| J01DD | 13 | 466 | cefotaxime; ceftazidime; seftriakson disodyum hemiheptahidrat; seftizoksim sodyum … | |
| B05XA | 7 | 430 | potassium chloride; sodyum bikarbonat; sodyum klorür; dipotasyum fosfat/potasyum dihidrajen fo … | |
| N05AH | 4 | 383 | loksapin baz; clozapine; olanzapin; ketiapin fumarat | |
| C10AA | 6 | 380 | simvastatin; lovastatin; pravastatin sodyum; atorvastatin kalsiyum … | |
| C09DA | 8 | 326 | losartan and diuretics; eprosartan, hidroklorotiyazid; valsartan/hidroklorotiyazid; irbesartan ve hidroklorotiyazid … | |
| C09CA | 8 | 273 | losartan potasyum; eprosartan; valsartan; irbesartan … | |
| N02BE | 3 | 273 | parasetamol; parasetamol, combinations excl. psychole; mefenoksalon ve parasetamol | |
| R05CB | 8 | 265 | asetilsistein; bromhexine; karbosistein; ambroxol … | |
| G04BE | 7 | 260 | alprostadil; sildenafil sitrat; tadalafil; vardenafil … | |
| A02BC | 8 | 249 | omeprazol; pantoprazol; lansoprazol; rabeprazol sodyum … | |
| A10BD | 10 | 249 | gliklazid, metformin hcl; metformin hidroklorür ve pioglitazon hid; metformin hidroklorür, sitagliptin; metformin, vildagliptin … | |
| J01CR | 4 | 244 | ampicillin, sulbaktam; amoxicillin trihydrate and potassium cla; sultamicillin; piperasilin sodyum, tazobaktam sodyum | |
| N06AB | 6 | 242 | fluoksetin HCl; citalopram; paroxetine; sertraline … | |
| J01MA | 6 | 231 | Ofloksasin; siprofloksasin; enoksasin; levofloksasin hemihidrat … | |
| N05AX | 6 | 229 | risperidone; aripiprazol; paliperidon; Kariprazin … | |
| M01AB | 6 | 226 | indometazin; diklofenak potasyum; etodolak; asemetazin … | |
| M03BX | 8 | 211 | baclofen; tizanidin; Tolperison hidroklorür; tiyokolşikosid … | |
| N06DA | 5 | 197 | donepezil hidroklorür; rivastigmin hidrojen tartarat; galantamin; donepezil hcl+memantin hcl … | |
| J01DC | 3 | 191 | sefuroksim aksetil; sefaklor monohidrat; sefprozil | |
| B01AC | 16 | 182 | clopidogrel; tiklopidin hidroklorür; asetilsalisilik asit; dipiridamol … | |
| N06DX | 3 | 181 | memantin hcl; ginkgo biloba kuru ekstresi; idebenon/donepezil hci/memantin hcl | |
| R03AK | 6 | 181 | salmeterol ksinafoat and flutikazon prop; arformoterol tartarat/budesonid; formoterol fumarat dihidrat/beklometazon; formoterol fumarat/mometazon furoat … | |
| L04AX | 7 | 165 | azathioprine; thalidomid; metotrexat; lenalidomide … | |
| R03DC | 4 | 165 | zafirlukast; pranlukast hemihidrat; montelukast sodyum; desloratadin ve montelukast sodyum | |
| J01FA | 6 | 163 | eritromisin base; spiramisin; roksitromisin; klaritromisin … | |
| C08CA | 10 | 160 | amlodipin; felodipin; nikardipin hidroklorür; nifedipin … | |
| A11CC | 4 | 159 | kalsiferol; alfacalcidol; kalsitriol; vitamin d3 (kolekalsiferol | |
| J02AC | 4 | 159 | fluconazole; itrakonazol; vorikonazol; posakonazol | |
| N06AX | 12 | 156 | mianserin hidroklorür; trazodone; mirtazapine; bupropion … | |
| R06AX | 10 | 156 | cyproheptadine; astemizol; loratadine; ketotifen … | |
| L04AA | 25 | 148 | at kaynaklı anti t-lenfosit immünoglobül; antithymocyte immunoglobulin (rabbit); mikofenolat mofetil; sirolimus … | |
| M02AA | 11 | 146 | benzidamin hcl; etofenamat; anhidröz piroksikam; ketoprofen … | |
| G04BD | 9 | 144 | flavoksat hidroklorür; oksibutinin klorür; propiverin hcl; tolterodin tartarat … | |
| A10BB | 6 | 137 | glibenclamide; klorpropamid; glibornurid; glipizid … | |
| B01AF | 3 | 131 | rivaroksaban; apiksaban; edoksaban tosilat | |
| M05BA | 7 | 130 | etidronat di sodyum; disodyum klodranat; pamidronat disodyum; alendronat … | |
| V08AB | 7 | 129 | ioheksol; iopamidol; iopromid; ioversol … | |
| J01CA | 5 | 124 | ampicillin; amoxicillin; bakampisilin hcl; Pivmesilinam hidroklorür … | |
| A04AA | 4 | 122 | ondansetron hidroklorür dihidrat; granisetron hidroklorür; tropisetron; palonosetron | |
| J01GB | 4 | 120 | tobramisin; gentamicin sülfat; kanamisin; amikacin | |
| C07AB | 6 | 116 | metoprolol tartarat; atenolol; asebutolol; bisoprolol … | |
| C09AA | 12 | 116 | kaptopril; enalapril maleat; lisinopril dihidrat; perindopril tert-butilamin … | |
| B02BD | 7 | 114 | faktör ii, faktör vii, faktör ix, faktör; oktakog alfa (rekombinant insan koagülas; faktör viii inhibitör by-pass aktivitesi; factor ix … | |
| D01AE | 10 | 107 | methylrosaniline; selenyum sülfid; siklopiroks; terbinafin hidroklorür … | |
| M01AC | 4 | 103 | piroksikam; tenoksikam; lornoksikam; meloksikam | |
| R03BA | 5 | 103 | beklometazon dipropiyonat; budesonid; flutikazon propiyonat; mometasone … | |
| N04BC | 5 | 102 | ropinirol hidroklorür; pramipexole; kabergolin; apomorfin hidroklorid … | |
| A02BA | 5 | 100 | simetidin; ranitidin hcl; famotidin; nizatidine … | |
| N01BB | 8 | 97 | bupivakain hcl; lidokain hidroklorür; mepivakain hidroklorür; prilokain hcl … | |
| L01EA | 6 | 96 | imatinib; dasatinib monohidrat; nilotinib; bosutinib monohidrat … | |
| J05AF | 7 | 94 | zidovudine; lamivudine; abakavir; tenofovir disoproksil fumarat … | |
| A10BH | 5 | 93 | sitagliptin fosfat monohidrat; vildagliptin; saksagliptin hcl; alogliptin benzoat … | |
| C09DX | 5 | 93 | amlodipin besilat + valsartan + hidroklo; olmesartan medoksomil/amlodipin besilat/; sakubitril/valsartan; kandesartan sileksetilamlodipin besilath … | |
| V03AE | 6 | 91 | polistiren sulfonat kalsiyum tuzu; sevelamer karbonat; lantanyum karbonat oktahidrat; kalsiyum diasetat … | |
| A03AX | 4 | 90 | pinaverium; otilonyum bromür, simetikon; valetamat bromür; alverin sitrat, simetikon | |
| J01DB | 5 | 89 | sefaleksin monohidrat; sefazolin; sefadroksil monohidrat; cephradine … | |
| H02AB | 8 | 88 | betametazon; dekzametazon; metilprednizolon asetat; prednisolon … | |
| N06BA | 4 | 87 | metilfenidat hcl; modafinil; atomeksin hidroklorür; armodafinil | |
| C01CA | 6 | 86 | izoproternol; noradrenalin bitartarat; dopamin hcl; dobutamin hidroklorür … | |
| C09DB | 5 | 86 | amlodipin besilat +valsartan; olmesartan medoksomil/amlodipin besilat; telmisartan / s-amlodipin besilat; irbesartan/amlodipin besilat … | |
| D07AC | 10 | 86 | betamethasone; diflukotolon valerat; Diflorazon diasetat; halometasone … | |
| B05AA | 4 | 84 | albumin; dextran; gelatin agents; hydroxyethylstarch | |
| L01BC | 7 | 83 | sitarabin; fluorourasil; gemsitabin hidroklorür; kapesitabin … | |
| R05DB | 5 | 82 | oksalamin; butamirat sitrat; klorfeniramin maleat/levodropropizin; levokloperastin fendizoat … | |
| B03XA | 5 | 80 | epoetin alfa; darbepoetin alfa; metoksi polietilen glikol/epoetin beta; Roksadustat … | |
| C10BX | 4 | 80 | s-amlodipin besilat/atorvastatin kalsiyu; rosuvastatin kalsiyum ve asetilsalisilik; atorvastatin kalsiyum, asetilsalisilik a; amlodipin besilat ve rosuvastatin kalsiy | |
| D01AC | 13 | 78 | klotrimazol; miconazole; Ekonazol nitrat; izokonazol nitrat … | |
| V08CA | 8 | 78 | gadopentetic acid; gadoteric acid; gadodiamid; mangafodipir … | |
| A01AD | 2 | 77 | benzidamin hcl; benzidamin hidroklorür, klorheksidin glu | |
| N02BB | 4 | 77 | metamizol sodyum; nicopyron; vitamin b1, b6, b12, metamizol; propifenazon, kafein | |
| C02KX | 6 | 76 | bosentan monohidrat; ambrisentan; masitentan; riosiguat … | |
| L01EX | 13 | 76 | sunitinib malat; sorafenib; pazopanib; Sunitinib malat … | |
| A10BK | 2 | 74 | dapagliflozin propandiol monohidrat; empagliflozin | |
| R03BB | 6 | 74 | ipratropium bromür; tiotropium bromide; Aklidinyum bromür; glikopironyum bromür … | |
| J06BA | 2 | 73 | insan normal immunglobluni; normal insan immunglobulini | |
| L01CD | 3 | 73 | paklitaksel; docetaxel; kabazitaksel | |
| R03AC | 5 | 73 | salbutamol sülfat; Fenoterol hidrobromür; salmeterol ksinafoat; formoterol … | |
| L01XA | 3 | 72 | cisplatin; karboplatin; okzaliplatin | |
| V03AC | 3 | 72 | Deferoksamin metansülfonat; deferiprone; deferasiroks | |
| A11HA | 4 | 70 | Piridoksin hidroklorür (Vitamin B6); e vitamini-asetat; biotin; dekspantenol | |
| J01XX | 4 | 70 | fosfomisin trometamol; metenamin hippurat; linezolid; daptomisin | |
| V09FX | 3 | 70 | sodyum molibdat ve sodyum pertetnetat; sodyum iyodür; sodyum iyodür (i-131) | |
| A10BX | 3 | 69 | repaglinide; nateglinid; Tirzepatid | |
| A16AX | 8 | 69 | alfa lipoik asit; sodyum fenilbütirat; nitisinon; miglustat … | |
| L04AB | 5 | 67 | etanersept; infliksimab; adalimumab; certolizumab pegol … | |
| C01EB | 6 | 64 | adenozin; trimetazidin dihidroklorür; ibuprofen; ivabradine … | |
| J01XA | 2 | 64 | vankomisin hidroklorür; teikoplanin | |
| R06AE | 3 | 64 | Setirizin dihidroklorür; levosetirizin dihidroklorür; Meklizin dihidroklorür, Piridoksin hidro | |
| J05AB | 9 | 63 | asiklovir; ribavirin; ganciclovir; famciclovir … | |
| R03DA | 6 | 63 | diprophylline; theophylline; aminophylline; benzetamofillin … | |
| H03AA | 3 | 62 | levotiroksin sodyum; liothyronine sodium; combinations of levothyroxine and liothy | |
| R01AD | 9 | 62 | beklometazon dipropriyonat; budesonid; flutikazon propiyonat; mometazon furoat monohidrat … | |
| L04AD | 2 | 61 | Siklosporin; takrolimus monohidrat | |
| H05BX | 3 | 59 | sinakalset hidroklorür; parikalsitol; etelkalsetid hidroklorür | |
| N07BA | 3 | 59 | nicotine; varenicline; Sitizin | |
| C09BB | 6 | 58 | lerkanidipin hcl ve enalapril maleat; amlodipin besilat/lisinopril dihidrat; amlodipin besilat / perindopril erbumin; enalapril and nitrendipine … | |
| D11AX | 9 | 58 | minoksidil; finasteride; hidrokinon; zink pirition … | |
| B01AB | 5 | 57 | heparin sodyum; antithrombin iii; enoksaparin sodyum; sulodexide … | |
| A10BF | 3 | 56 | akarboz; miglitol; vogliboz | |
| N05BA | 6 | 56 | diazepam; medazepam; klorazepat dipotasyum; lorazepam … | |
| A02BX | 3 | 55 | sucralfate; bismuth subcitrate; sodyum aljinat, sodyum bikarbonat, kalsi | |
| A06AD | 6 | 55 | sodyum dihidrojen fosfat monohidrat, di-; laktüloz; makrogol 4000; sodium phosphate … | |
| G01AF | 10 | 55 | metronidazol; klotrimazol; mikonazol nitrat; ornidazol … | |
| N02BA | 3 | 55 | asetilsalisilik asit, sitrik asit, sodyu; diflunisal; asetilsalisilik asit, c vitamini | |
| C09BA | 9 | 54 | enalapril ve hidroklorotiazid; lisinopril dihidrat+hidroklorotiyazid; perindopril tert-butilamin, indapamid; ramipril and hidroklorotiyazid … | |
| J04AB | 4 | 54 | sikloserin; rifampin; rifamisin sodyum; rifabutin | |
| R03AL | 11 | 53 | fenoterol and ipratropium bromide; ipratropium bromür+salbutamol sülfat; umeklidinyum bromür/vilanterol trifenata; indakaterol maleat/glikopironyum bromür … | |
| V03AB | 9 | 53 | edetates; pralidoksim; dimerkaptosüksinik asit; protamin sülfat … | |
| B03AB | 2 | 52 | demir polimaltoz kompleksi; demir proteinsüksinilat | |
| C03CA | 2 | 52 | furosemid; torasemid | |
| N02CC | 6 | 51 | sumatriptan; zolmitriptan; rizatriptan; eletriptan … | |
| C10BA | 4 | 50 | ezetimib ve simvastatin; ezetimib, atorvastatin kalsiyum; rosuvastatin ve ezetimib; Bempedoik asit, ezetimib | |
| D06AX | 4 | 50 | fusidic acid; nitrofurazon; gentamisin; mupirocin | |
| G04BX | 2 | 50 | dapoksetin hidroklorür; pentosan polisülfat sodyum | |
| L04AC | 15 | 50 | basiliksimab; Anakinra; ustekinumab; tocilizumab … | |
| A07EC | 2 | 48 | sülfasalazin; mesalazin | |
| S01XA | 7 | 48 | retinol; sodyum klorür; acetylcysteine; siklosporin … | |
| A05AA | 2 | 47 | Kenodeoksikolik asit; ursodeoksikolik asit | |
| J02AX | 3 | 47 | kaspofungin; mikafungin; anidulafungin | |
| C01DA | 3 | 46 | gliserol trinitrat; isosorbide dinitrate; isosorbit mononitrat | |
| J01CE | 5 | 46 | penisilin g potasyum kristalize; fenoksimetilpenisilin potasyum; benzathine benzylpenicillin; fenoksimetilpenisilin sodyum … | |
| A10BJ | 5 | 44 | eksenatid; liraglutid; liksisenatid; dulaglutide … | |
| D03AX | 2 | 44 | dexpanthenol; centella asiatica ekstresi | |
| A12CC | 5 | 43 | magnesium sulfate; magnezyum sitrat anhidrit; magnezyum aspartat dihidrat; magnesium oxide … | |
| A03AA | 3 | 42 | oksifensiklimin hcl; mebeverin hidroklorür mikropellet; trimebutine maleat | |
| A06AB | 7 | 42 | bisacodyl; phenolphthalein; castor oil; senna glycosides … | |
| G04CA | 5 | 42 | alfuzosin hidroklorür; tamsulosin; terazosin; silodosin … | |
| B02BX | 4 | 41 | Romiplostim; eltrombopag olamin; emicizumab; Marstacimab | |
| J01BA | 2 | 41 | chloramphenicol; tiamfenikol | |
| N07CA | 3 | 41 | betahistin dihidroklorür; cinnarizine; flunarizin hidroklorür | |
| S01ED | 4 | 41 | timolol maleat; betaksolol hidroklorür; karteolol hcl; latanoprost ve timolol maleat | |
| A10AE | 5 | 40 | insülin glarjin; insulin detemir; insulin degludek; insülin glarjin/liksisenatid … | |
| G03GA | 9 | 40 | chorionic gonadotrophin; human menopausal gonadotrophin; urofollitropin; follitropin alfa … | |
| J01FF | 2 | 40 | clindamycin fosfat; lincomisin hcl | |
| D10AF | 6 | 39 | klindamisin fosfat; eritromisin; nadifloksasin; sodyum sülfasetamid … | |
| J05AX | 8 | 38 | inosin pranobeks; maravirok; Maribavir; letermovir … | |
| N02BF | 2 | 38 | gabapentin; pregabalin/siyanokobalamin | |
| N05AE | 3 | 38 | sertindole; ziprasidon; Lurasidon hidroklorür | |
| L03AA | 3 | 37 | filgrastim; pegfilgrastim; lipegfilgrastim | |
| M05BB | 5 | 37 | alendronat sodyum trihidrat ve vitamin d; risedronat sodyum, kalsiyum karbonat ve ; alendronic acid, calcium and colecalcife; risedronat sodyum ve vitamin d3 … | |
| S01AA | 8 | 36 | chloramphenicol; gentamisin; tobramisin; fusidik asit … | |
| A16AA | 4 | 35 | levokarnitin; glutamine; karglumik asit; betain | |
| L01XX | 14 | 35 | asparaginase; hidroksiüre; estramustin sodyum fosfatmonohidrat; roche … | |
| N04BA | 3 | 35 | levodopa, karbidopa monohidrat; levodopa, karbidopa monohidrat, entakapo; Foslevodopa, Foskarbidopa | |
| C07AG | 2 | 34 | labetalol hidroklorür; karvedilol | |
| G03AA | 8 | 34 | etinodiol diasetat, etinilöstradiol; noretisteron enantat, estradiol valerat; levonorgestrel+etinilestradiol; desogestrel, etinilestradiol … | |
| J05AH | 3 | 34 | zanamivir; oseltamivir; Peramivir trihidrat | |
| M03AC | 4 | 34 | vekuronyum bromür; atrakuryum besilat; rokuronyum bromür; cisatrakuryum | |
| N02AA | 2 | 34 | morphine; oksikodon hci | |
| R01AA | 4 | 34 | oxymetazoline; tetryzoline; xylometazoline; naphazoline | |
| R06AA | 8 | 34 | difenhidramin hcl; clemastine; klorfenoksamin hidroklorür; doksilamin süksinat … | |
| S01GX | 8 | 34 | kromolin sodyum; lodoksamid trometamin; emedastin difumarat; azelastin hidroklorür … | |
| B03BA | 5 | 33 | siyanokobalamin (b 12 vitamini; cyanocobalamin tannin complex; cobamamide; folic acid, combinations … | |
| D01BA | 2 | 33 | griseofulvin; terbinafin hidroklorür | |
| L01AX | 2 | 33 | temozolomid; dakarbazin | |
| L01DB | 5 | 33 | doksorubisin hcl; daunorubisin hidroklorür; epirubisin hidroklorür; idarubisin hidroklorür … | |
| L01EB | 5 | 33 | gefitinib; erlotinib hidroklorür; afatinib dimaleat; osimertinib mesilat … | |
| L01EF | 3 | 32 | palbosiklib; ribosiklib süksinat; abemasiklib | |
| N03AF | 2 | 32 | karbamazepin; okskarbazepin | |
| N04BD | 3 | 32 | selegilin hidroklorür; rasagiline mesilat; Safinamid metansülfonat | |
| J06BB | 5 | 31 | anti-d insan immunglobulini; insan tetanöz immunoglobulini; hepatitis b immunoglobulin; antikuduz immunoglobulin fragmanlari-eku … | |
| N05CD | 2 | 31 | nitrazepam; midazolam | |
| R01BA | 4 | 31 | psödoefedrin hcl; fenilpropanolamin, gliseril gayakolat; psödoefedrin hidroklorür/triprolidin hid; phenylephrine, combinations | |
| A03FA | 4 | 30 | metoklopramid hcl; sisaprid; domperidon; itoprid hcl | |
| R03CC | 4 | 30 | salbutamol; terbütalin sülfat; tulobuterol hcl; terbütalin sülfat/guaifenesin | |
| A06AG | 3 | 29 | monobazik sodyum fosfat di-hidrat, dibaz; bisakodil; combinations | |
| D06BB | 4 | 29 | asiklovir; penciclovir; imikimod; asiklovir, hidrokortizon | |
| J01AA | 4 | 29 | demetilklortetrasiklin hcl; doksisiklin; tetrasiklin fosfat; tigesiklin | |
| J05AR | 11 | 29 | lamivudin, zidovudin; emtrisitabin + tenofovir disoproksil fum; elvitegravir/kobisistat/emtrisitabin/ te; lopinavir and ritonavir … | |
| L01BA | 3 | 29 | metotreksat; raltitrexed; pemetrekset disodyum heptahidrat | |
| L02BA | 3 | 29 | tamoxifen; fulvestrant; Elacestrant dihidroklorür | |
| A09AA | 2 | 28 | pankreatin dimetikon; tilaktaz | |
| C10AB | 3 | 28 | gemfibrozil; fenofibrat; Fenofibrik asit | |
| D11AH | 4 | 28 | takrolimus monohidrat; pimecrolimus; dupilumab; Abrositinib | |
| G03DA | 2 | 28 | medroxyprogesterone; progesteron | |
| M01AX | 5 | 28 | nabumeton; glukozamin sulfat kristalize; benzidamin hcl; nimesulid … | |
| N05AL | 2 | 28 | sulpirid; amisulpride | |
| N05CH | 2 | 28 | Melatonin; ramelteon | |
| P01AB | 4 | 28 | metronidazol benzoat; tinidazol; ornidazol; seknidazol | |
| V03AF | 4 | 28 | mesna; calcium folinate; amifostine; rasburikaz | |
| N06BX | 3 | 27 | piracetam; sitikolin; idebenon | |
| A10AD | 5 | 26 | insulin (human); % 25 insülin lispro, % 75 insülin lispro; insulin aspart; insulin degludek, insulin aspart … | |
| J01XD | 2 | 26 | metronidazol; ornidazol | |
| J07BC | 3 | 26 | saflaştirilmiş hepatit b yüzey antijeni; inaktive hepatit a virüsü (gbm suşu); inaktif hepatit a virüsü ve hepatit 8 yü | |
| L01CE | 2 | 26 | topotekan; irinotekan hidroklorür trihidrat | |
| N03AG | 2 | 26 | sodyum valproat; vigabatrin | |
| V09IX | 7 | 26 | 123i-iyobenguan(mibg-123i; (131i) iyobenguan sülfat (131i-mibg); (18 f)florodeoksiglukoz; [18F]-Florodopa … | |
| C03DA | 3 | 25 | Spironolakton; eplerenon; Finerenon | |
| H01AC | 3 | 25 | somatropin; Somapasitan; Somatrogon | |
| M05BX | 4 | 25 | stronsiyum ranelat; Denosumab; Romosozumab; Vosoritid | |
| S01EE | 4 | 25 | latanoprost; bimatoprost; travoprost; Latanoprosten bunod | |
| A02AD | 3 | 24 | dihidroksialuminyum aminoasetat, magnezy; magaldrat; hidrotalsit | |
| H01BA | 3 | 24 | Vazopressin asetat; desmopresin asetat hidrat; terlipressin asetat | |
| J01DH | 3 | 24 | meropenem trihidrat; ertapenem sodyum; imipenem monohidrat ve silastatin sodyum | |
| L01AA | 5 | 24 | siklofosfamid; chlorambucil; melphalan; ifosfamid … | |
| S01BC | 5 | 24 | diklofenak sodyum; sodyum flurbiprofen dihidrat; ketorolak trometamol; nepafenak … | |
| C02AC | 3 | 23 | guanfasin hidroklorür; moxonidine; rilmenidine | |
| C02CA | 2 | 23 | doxazosin; urapidil hcl | |
| D10AD | 5 | 23 | retinoik asit; adapalen; tretinoin, combinations; Adapalen, Benzoil peroksit … | |
| N01AH | 2 | 23 | fentanyl; remifentanil hcl | |
| A03AB | 2 | 22 | otilonyum bromür; synthetic anticholinergics, quaternary a | |
| A16AB | 14 | 22 | imigluseraz; agalsidase alfa; Agalsidaz beta; laronidaz … | |
| M01AG | 2 | 22 | mefenamik asit; flufenamik asit | |
| S01AE | 5 | 22 | ofloksasin; siprofloksasin hidraklorür; levofloksasin hemihidrat; moksifloksasin hidroklorür … | |
| A10AB | 4 | 21 | monokomponent biyosentetik insan insülin; insulin lispro; insulin aspart; insulin glulisin | |
| A12AA | 3 | 21 | calcium glubionate; kalsiyum karbonat; kalsiyum glukonat monohidrat, kalsiyum l | |
| D05AX | 3 | 21 | calcipotriol; tazaroten; betametazon dipropiyonat +kalsipotriol m | |
| D07AB | 5 | 21 | clobetasone; hydrocortisone butyrate; desonide; triamsinolon asetonid … | |
| H01CB | 4 | 21 | somatostatin; octreotide; lanreotid asetat; pasireotid asetat | |
| N01AX | 2 | 21 | ketamin hidroklorür; propofol | |
| N06AA | 6 | 21 | desipramine; imipramin hcl; klomipramin hcl; opipramol … | |
| R03DX | 5 | 21 | omalizumab; roflumilast; mepolizumab; Benralizumab … | |
| S01BA | 8 | 21 | Deksametazon sodyum fosfat; hydrocortisone; prednisolon asetat; betametazon … | |
| C10AX | 5 | 20 | omega-3-triglycerides incl. other esters; ezetimib; evolocumab; Bempedoik asit … | |
| J07BB | 2 | 20 | influenza virüsü yüzey antijeni (inaktif; influenza, inactivated, split virus or s | |
| L01CA | 4 | 20 | vinblastin sülfat; vincristine; vinorelbin tartarat; vinflunin ditartarat | |
| P03AC | 3 | 20 | sumitrin; permetrin; piretrin / piperonil bütoksid | |
| S01CA | 2 | 20 | moksifloksasin hidroklorür/deksametazon ; betamethasone and antiinfectives | |
| B03AD | 3 | 19 | ferrofumarate, folik asit; demir ii sülfat, folik asit, mukoproteaz; demir iii hidroksit polimaltoz kompleksi | |
| D02AE | 2 | 19 | üre; üre, salisilik asit | |
| L01ED | 4 | 18 | seritinib; alectinib hidroklorür; brigatinib; lorlatinib | |
| L01FX | 11 | 18 | gemtuzumab ozogamisin; brentuksimab vedotin; blinatumomab; Enfortumab vedotin … | |
| L03AX | 4 | 18 | bcg vaccine; glatiremer asetat; mifamurtid; pleriksafor | |
| N02AB | 2 | 18 | pethidine; fentanil sitrat | |
| N07XX | 5 | 18 | riluzol; sodyum oksibat; fampiridin; tafamidis … | |
| R06AB | 2 | 18 | klorfeniramin maleat; feniramin hidrojen maleat | |
| C07BB | 3 | 17 | atenolol/klortalidon; bisoprolol fumarat+hidroklorotiyazid; nebivolol hcl / hidroklorotiyazid | |
| C09BX | 2 | 17 | perindopril arjinin/indapamid/amlodipin ; bisoprolol fumarat + perindopril arjinin | |
| R02AA | 4 | 17 | lıdokain hidroklorür; cetylpyridinium; various; benzalkonyum klorür | |
| A07AA | 3 | 16 | nistatin; rifaksimin; fidaksomisin | |
| A11DA | 3 | 16 | vitamin b1; sulbutiamine; Benfotiamin | |
| G01AA | 3 | 16 | kloramfenikol; klindamisin fosfat; nifuratel/nistatin | |
| J01XB | 2 | 16 | kolistimetat sodyum; polimiksin b sulfat | |
| L01EJ | 2 | 16 | ruksolitinib fosfat; Fedratinib dihidroklorür monohidrat | |
| L01FA | 2 | 16 | rituximab; obinutuzumab | |
| L01XK | 4 | 16 | olaparib; Niraparib tosilat monohidrat; talazoparib tosilat; Niraparib tosilat monohidrat, Abirateron | |
| L02BB | 5 | 16 | flutamid; bikalutamid; enzalutamid; apalutamit … | |
| R01AC | 2 | 16 | azelastin hidroklorür; olopatadin hcl | |
| B03BB | 2 | 15 | folik asit; folic acid, combinations | |
| B05CX | 2 | 15 | glisin; mannitol | |
| B06AC | 5 | 15 | c-1 esteraz inhibitörü; ikatibant asetat; konestat alfa; Lanadelumab … | |
| L02AE | 3 | 15 | leuprorelin asetat; goserelin; triptorelin asetat | |
| N02CD | 5 | 15 | erenumab; galcanezumab; Fremanezumab; Rimegepant sülfat … | |
| P02CA | 2 | 15 | mebendazole; albendazole | |
| D08AJ | 3 | 14 | benzalkonyum klorür; setrimid (Setil trimetilamonyum bromid); oktenidin dihidroklorür fenoksietanol | |
| J01RA | 2 | 14 | spiramicin ve metronidazol; ornidazol/siprofloksasin hci | |
| L01BB | 6 | 14 | mercaptopurine; tioguanin; kladribin; fludarabin fosfat … | |
| L01XG | 3 | 14 | bortezomib; karfilzomib; iksazomib sitrat | |
| L02BG | 3 | 14 | anastrozol; letrozol; eksemestan | |
| L03AB | 3 | 14 | interferon beta-1a; peginterferon alfa-2a; peginterferon beta-1a | |
| N01AB | 4 | 14 | enflurane; isoflurane; desfluran; sevofluran | |
| B03AE | 4 | 13 | demir(ii)-glisin, sülfatkompleksi, folik; Tiamine mononitrate (Vitamin B1), Ribofl; iron and multivitamins; demir glukonat, çinko glukonat | |
| C01DX | 2 | 13 | nikorandil; Vericiguat | |
| D06AA | 2 | 13 | Oksitetrasiklin hidroklorür, Polimiksin ; tetrasiklinhidroklorür | |
| G03CA | 3 | 13 | drospirenon, etinilestradiol; estradiol; estriol | |
| G04CB | 2 | 13 | finasteride; dutasteride | |
| J04AK | 6 | 13 | pirazinamid; ethambutol; morfozinamid; bedakuilin … | |
| J07AH | 3 | 13 | meningokokal a,c,w135 ve y gruplarinin s; rekombinant neisseria meningitidis grup  | |
| J07AL | 2 | 13 | 23 pnomokok serotipleri: 1, 2, 3, 4, 5, ; polisakkarid serotip | |
| J07CA | 3 | 13 | difteri, tetanoz, boğmaca ve inaktif çoc; difteri, tetanoz, boğmaca ve inaktif çoc; difteri toksoidi, tetanoz toksoidi, bord | |
| S01LA | 5 | 13 | verteporfin; ranibizumab; aflibersept; Brolucizumab … | |
| A07FA | 3 | 12 | liyofilize laktobasillus reuteri/kültürü; saccharomyces boulardii; bifidobacterium breve+bifidobacterium in | |
| B03AA | 3 | 12 | demir (ii) glisinsülfat kompleksi; fe²'ye ekivalen ferrum fumarat; demir ii sülfat, mukoproteaz | |
| C05AE | 2 | 12 | gliseril trinitrat; diltiazem hidroklorür | |
| C05CA | 4 | 12 | Trokserutin; hidrosmin; okserutin; diosmin, hesperidin | |
| J07BD | 3 | 12 | measles, live attenuated; measles, combinations with mumps and rub; kizamik virüsü enders edmonston suşu (ca | |
| N02AJ | 4 | 12 | parasetamol, kodein fosfat; ibuprofen, kodein fosfat; naproksen sodyum ve kodein fosfat; parasetamol ve tramadol hcl | |
| A02AF | 2 | 11 | magaldrate and antiflatulents; antacids with antiflatulents | |
| A12BA | 3 | 11 | potassium citrate; potasyum sitrat 1 h₂o+, potasyum bikarbo; potassium chloride, amonyum klorur, glut | |
| B02BA | 2 | 11 | phytomenadione; menadione | |
| D04AA | 4 | 11 | dimetinden maleat; feniramin hidrojen maleat; difenhidraminhidroklorür ve çinko oksit; klorfenoksamin hidroklorür | |
| D07BC | 2 | 11 | betametazon/kliokinol; diflukortolon valerat/klorkinaldol | |
| J05AP | 6 | 11 | ribavirin; sofosbuvir; dasabuvir sodyum monohidrat; ledipasvir/sofosbuvir … | |
| L01FD | 4 | 11 | trastuzumab; pertuzumab; trastuzumab emtansine; Trastuzumab Derukstekan | |
| M04AA | 2 | 11 | allopurinol; febuksostat | |
| P01BA | 2 | 11 | klorokin fosfat; hidroksiklorokin sülfat | |
| S01FA | 4 | 11 | atropin sülfat; siklopentolat hidroklorür; tropikamid | |
| D06BA | 2 | 10 | silver sulfadiazine; gümüş sülfadiazin+lidokain | |
| G03AD | 2 | 10 | levonorgestrel; ulipristal asetat | |
| H01BB | 2 | 10 | oxytocin; karbetosin | |
| J04AC | 2 | 10 | izoniyazid; izonikotinik asit hidrazid/piridoksin hc | |
| J05AJ | 3 | 10 | raltegravir; dolutegravir; Kabotegravir sodyum | |
| L01EG | 2 | 10 | temsirolimus; everolimus | |
| L01EL | 2 | 10 | ibrutinib; Akalabrutinib | |
| L01FG | 2 | 10 | bevacizumab; ramusirumab | |
| M01AH | 2 | 10 | celecoxib; rofekoksib | |
| N07AA | 2 | 10 | neostigmin metil sülfat; piridostigmin bromür | |
| B01AE | 3 | 9 | Argatroban monohidrat; bivaluridin; dabigatran etexilate | |
| B01AX | 2 | 9 | fondaparinuks sodyum; Caplacizumab | |
| C01AA | 2 | 9 | digoxin; lanatocide c | |
| J07BH | 2 | 9 | insan rotavirüs r1x4414 canli atenüe suş; pentavalan rotaviriis serotipleri[gl,g2, | |
| L01DC | 2 | 9 | bleomisin sülfat; mitomycin | |
| L01FF | 6 | 9 | nivolumab; pembrolizumab; durvalumab; avelumab … | |
| L04AF | 3 | 9 | Tofasitinib sitrat; Upadasitinib; Ritlesitinib tosilat | |
| A02AA | 2 | 8 | magnesium oksit; magnesium hydroxide | |
| A11AA | 2 | 8 | multivitamin, mineral; multivitamins and trace elements | |
| A14AA | 4 | 8 | metandrostenolon; metenolon enantat; oksimetolon; Dehidroepiandrosteron | |
| B01AD | 5 | 8 | alteplaz; reteplase; tenecteplase; insan protein c … | |
| C01BD | 2 | 8 | amiodaron hidroklorür; İbutilid fumarat | |
| C05AX | 2 | 8 | other preparations, combinations; tribenosid, lidokain hcl | |
| G02CB | 3 | 8 | bromokriptin mesilat; kabergolin; quinagolide | |
| G03BA | 2 | 8 | metiltestosteron; testosteron undekanoat | |
| G03FA | 4 | 8 | östradiol/noretisteron asetat; Estradiol hemihidrat, Didrogesteron; dienogest, estradiol valerat; estradiol, drospirenon | |
| J05AE | 4 | 8 | ritonavir; fosamprenavir; darunavir; Nirmatrelvir, Ritonavir | |
| J06BD | 2 | 8 | palivizumab; Nirsevimab | |
| J07BK | 2 | 8 | varicella, live attenuated; Varisella Zoster Virüsü Glikoprotein E a | |
| L01EE | 4 | 8 | trametinib; kobimetinib hemifumarat; Binimetinib; Selumetinib hidrojen sülfat | |
| L01EM | 2 | 8 | Alpelisib; İnavolisib | |
| L04AE | 3 | 8 | Fingolimod hidroklorür; Siponimod fumarik asit; Etrasimod L-arjinin | |
| M03BA | 4 | 8 | fenprobamat; fenprobamat/parasetamol; karisoprodol ve parasetamol; metokarbamol ve parasetamol | |
| N05AB | 2 | 8 | flufenazin dekanoat; trifluoperazin hidroklorid | |
| N05AF | 2 | 8 | flupentixol; zuclopenthixol | |
| N07BB | 4 | 8 | disulfiram; akamprosat; Naltrekson hidroklorür; nalmefen hidroklorür dihidrat | |
| R01AB | 3 | 8 | efedrin; ksilometazolin hidroklorür, ipratropium ; Oksimetazolin hidroklorür, İpratropium b | |
| C07AA | 3 | 7 | propranolol hcl; timolol maleat; sotalol | |
| D10AX | 2 | 7 | azelaik asit; dapson | |
| G02CX | 3 | 7 | atosiban; agni casti fructus; Fezolinetant | |
| J05AG | 5 | 7 | nevirapine; efavirenz; etravirin; rilpivirin hidroklorür … | |
| N04AA | 2 | 7 | biperiden hcl; bornaprine | |
| N07BC | 2 | 7 | buprenorfin hidroklorür; buprenorphine, nalokson | |
| R05CA | 2 | 7 | guaifenesin; psödoefedrin hcl ve guaifenesin | |
| S01EB | 2 | 7 | pilokarpin hcl; karbakol | |
| S01EC | 4 | 7 | asetazolamid; dorzolamid hidroklorür; brinzolamid; brinzolamid + brimonidin tartarat | |
| A07BA | 2 | 6 | aktif kömür; medicinal charcoal, combinations | |
| A11CA | 2 | 6 | a vitamini; betacarotene | |
| C01BA | 2 | 6 | kinidin feniletil barbitürat; disopiramit fosfat | |
| D07AA | 2 | 6 | hidrokortizon asetat; prednisolone | |
| G03AC | 4 | 6 | medroksi progesteron asetat; etonogestrel; desogestrel; Drospirenon | |
| G03DC | 3 | 6 | noretisteron; linestrenol; etinodiol diasetat | |
| H01CC | 2 | 6 | ganirelix; cetrorelix | |
| J07AM | 2 | 6 | aritilmiş tetanoz toksoidi (alüminyum hi; tetanus toxoid, combinations with diphth | |
| L01AB | 2 | 6 | busulfan; Treosulfan | |
| L01EC | 3 | 6 | vemurafenib; dabrafenib mesilat; Enkorafenib | |
| L04AJ | 4 | 6 | Eculizumab; Ravulizumab; Zilukoplan sodyum; Crovalimab | |
| M03BB | 2 | 6 | klorzoksazon; chlorzoxazone, combinations excl. psycho | |
| R05DA | 3 | 6 | noskapin; dekstrometorfan hidrobromür; kodein, dionie | |
| V10XA | 2 | 6 | Sodyum iyodür-131 (I-131); İyobenguan (131 I) | |
| A01AA | 2 | 5 | sodyum florür; caries prophylactic agents | |
| A02BD | 2 | 5 | lansoprazol, amoxicillin and clarithromy; Amoksisilin, levofloksasin, lansoprazol | |
| A07DA | 2 | 5 | Difenoksilat hidroklorid + atropin sülfa; loperamid | |
| B02AB | 2 | 5 | aprotinin; insan alfa 1-proteinaz inhibitörü | |
| C05AA | 3 | 5 | bizmut subgallat/benzokain/benzalkonyum ; Sinkokain hidroklorür, Prednizolon-21-he; fluokortolon pivalat, fluokortolon kapro | |
| D07XC | 2 | 5 | betametazon dipropiyonat ve salisilik as; mometazon furoat+salisilik asit | |
| G01AX | 4 | 5 | furazolidon; povidone-iodine; siklopiroks; heksetidin | |
| J04AD | 2 | 5 | protionamide; ethionamide | |
| J07BM | 3 | 5 | kuadrivalan human papillomavirüs (tip 6,; human papillomavirus (tip 16 ve 18 l1 pr; 9-valan insan papillomavirüs tipleri [ti | |
| L01FC | 2 | 5 | daratumumab; Isatuximab | |
| L01XE | 2 | 5 | Sunitinib; krizotinib | |
| S02AA | 5 | 5 | nitrofural; rifamisin sv aktif; gentamicin; ciprofloxacin … | |
| S02DA | 2 | 5 | lidokain hidroklorür; fenazon/lidokain hidroklorür | |
| V01AA | 2 | 5 | grass pollen; ev tozu akarlarında standardize alerjen  | |
| V09CA | 2 | 5 | dietilen triamin penta asetik asit kalsi; mertiatide | |
| A06AX | 2 | 4 | glycerol; Lubiproston | |
| C05CX | 2 | 4 | naftazon; susuz essin | |
| D07BB | 2 | 4 | flumetazon pivalat ve kliokinol; desonide | |
| D10AE | 2 | 4 | benzoilperoksit; Klindamisin fosfat, Benzoil peroksit (su | |
| G03DB | 2 | 4 | dydrogesterone; dienogest | |
| L01EH | 3 | 4 | Lapatinib ditosilat; Neratinib maleat; Tukatinib | |
| L01XC | 2 | 4 | panitumumab; ipilimumab | |
| N03AA | 2 | 4 | fenobarbital; pirimidon | |
| S03BA | 2 | 4 | deksametazon; prednisolone | |
| V08AA | 2 | 4 | sodyum amidotrizoat/meglumin amidotrizoa; meglumin iyoksitalmat | |
| V09AA | 2 | 4 | d,1,ekzametazim; bicisate dihidroklorür | |
| A07BC | 2 | 3 | attapulgite; attapulgite, combinations | |
| D08AK | 2 | 3 | merkürokrom (Merbramin); tiomersal | |
| G03FB | 3 | 3 | norgestrel, estradiol valerat; östradiol hemihidrat/noretisteron asetat; Östradiol Valerat+Medroksiprogesteron As | |
| L04AG | 3 | 3 | Natalizumab; Ocrelizumab; Rozanolixizumab | |
| N05CF | 2 | 3 | zopiklon; zolpidem | |
| N07AX | 2 | 3 | pilokarpin nitrat; kolin alfaskerat hidrat | |
| G01AC | 2 | 2 | di-iyodohidroksikinolin; dekualinyum klorür | |
| J01MB | 2 | 2 | nalidiksik asit; oksolinik asit | |
| J07BN | 2 | 2 | Andusomeran; İnaktif SARS-CoV-2 Virüs (hCoV-19/Turkey | |
| M09AX | 2 | 2 | Nusinersen; Risdiplam | |
| S02BA | 2 | 2 | prednizolon +pantokain; deksametazon | |
| V04CJ | 2 | 2 | tirotropin alfa; protirelin | |
| V09BA | 2 | 2 | Sodyum oksidronat; metilendifosfonik asit | |
| V10XX | 2 | 2 | radyum-223 diklorür; lutesyum (177lu) klorür | |

## Eczacıya sorular

1. 4. düzey doğru ayrıntı düzeyi mi, yoksa bazı gruplarda çok mu geniş kalıyor? Örneğin farklı yolla
   verilen ürünler (göz damlası ile tablet) aynı grupta olabilir.
2. Uyarı verilmemesi gereken gruplar var mı? Örneğin vitaminler, elektrolitler, cilde sürülen ürünler.
   Varsa listede "hayır" diye işaretlenmeli; uygulama yalnızca bu açık listeyi kullanır, kendi kuralını eklemez.
3. Kombinasyon ürünler (iki etken maddeli) ayrı 4. düzey gruplarda. Tek maddeli bir ürünle aynı maddeyi
   içerdiklerinde bu uyarı çıkmaz; yalnızca "aynı etken madde" uyarısı (etken madde adı eşleşirse) çıkar. Yeterli mi?
4. Konuşma metni anlaşılır ve yeterince temkinli mi?

## Onay

| Ad soyad | Unvan / oda sicil no | Tarih | Karar |
|---|---|---|---|
| | | | |
