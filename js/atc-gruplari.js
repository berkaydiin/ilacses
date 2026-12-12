// İlacın ne ilacı olduğunu sade Türkçeyle söylemek için: ATC kodunun 2. düzeyi (tedavi grubu), yaygın
// gruplarda daha açıklayıcı olan 3. düzey.
//
// Kaynak: DSÖ'nün ATC sınıflandırmasındaki grup başlıkları (WHO Collaborating Centre for Drug Statistics
// Methodology, ATC/DDD Index). Adlar başlıkların birebir çevirisi değil, ilacı kullanan kişinin anlayacağı
// sade karşılıkları. Bir eczacının gözden geçirmesi için hepsi docs/eczaci-kontrol.md'de listeleniyor.
// İlacın kodu yalnızca TİTCK listesinden gelir; kod geçersizse hiçbir şey söylenmez.
//
// Bu bilgi ilacın sınıfıdır, kullanım önerisi değildir: aynı gruptaki bir ilaç başka bir amaçla da
// yazılmış olabilir. Konuşmada "ilaç grubu" denmesinin nedeni bu.

export const ATC_LEVEL2 = {
  A01: 'ağız ve diş ilacı', A02: 'mide ilacı', A03: 'mide ve bağırsak kramplarına karşı ilaç',
  A04: 'bulantı ve kusma önleyici', A05: 'safra ve karaciğer ilacı', A06: 'kabızlık ilacı',
  A07: 'ishal ve bağırsak ilacı', A08: 'zayıflama ilacı', A09: 'sindirim enzimi',
  A10: 'şeker hastalığı ilacı', A11: 'vitamin', A12: 'mineral takviyesi', A13: 'tonik', A14: 'anabolik ilaç',
  A15: 'iştah açıcı', A16: 'sindirim ve metabolizma ilacı',
  B01: 'kan sulandırıcı', B02: 'kanamayı durdurucu ilaç', B03: 'kansızlık ilacı', B05: 'serum ya da kan yerine geçen sıvı',
  B06: 'kan ilacı',
  C01: 'kalp ilacı', C02: 'tansiyon ilacı', C03: 'idrar söktürücü', C04: 'damar genişletici',
  C05: 'damar koruyucu, varis ve hemoroid ilacı', C07: 'kalp ve tansiyon ilacı, beta engelleyici',
  C08: 'kalp ve tansiyon ilacı, kalsiyum kanal engelleyici', C09: 'tansiyon ilacı', C10: 'kolesterol ilacı',
  D01: 'cilt mantar ilacı', D02: 'cilt yumuşatıcı ve koruyucu', D03: 'yara iyileştirici', D04: 'kaşıntı giderici',
  D05: 'sedef hastalığı ilacı', D06: 'deriye sürülen antibiyotik', D07: 'deriye sürülen kortizonlu ilaç',
  D08: 'antiseptik, mikrop öldürücü', D09: 'ilaçlı yara örtüsü', D10: 'sivilce ilacı', D11: 'cilt ilacı',
  G01: 'kadın hastalıkları için mikrop ve mantar ilacı', G02: 'kadın hastalıkları ilacı',
  G03: 'hormon ilacı, cinsiyet hormonları', G04: 'idrar yolu ve prostat ilacı',
  H01: 'hipofiz hormonu', H02: 'kortizon', H03: 'tiroid ilacı', H04: 'pankreas hormonu', H05: 'kalsiyum dengesi ilacı',
  J01: 'antibiyotik', J02: 'mantar ilacı', J04: 'verem ilacı', J05: 'virüs ilacı', J06: 'bağışıklık serumu',
  J07: 'aşı',
  L01: 'kanser ilacı', L02: 'hormonal kanser ilacı', L03: 'bağışıklığı güçlendirici ilaç', L04: 'bağışıklık baskılayıcı ilaç',
  M01: 'iltihap giderici ağrı kesici', M02: 'eklem ve kas ağrısı için sürülen ilaç', M03: 'kas gevşetici',
  M04: 'gut ilacı', M05: 'kemik erimesi ilacı', M09: 'kas ve iskelet ilacı',
  N01: 'uyuşturma ve narkoz ilacı', N02: 'ağrı kesici', N03: 'sara ilacı', N04: 'Parkinson ilacı',
  N05: 'sakinleştirici ve psikiyatri ilacı', N06: 'psikiyatri ilacı', N07: 'sinir sistemi ilacı',
  P01: 'parazit ilacı', P02: 'bağırsak kurdu ilacı', P03: 'bit ve uyuz ilacı',
  R01: 'burun ilacı', R02: 'boğaz ilacı', R03: 'astım ve KOAH ilacı', R05: 'öksürük ve soğuk algınlığı ilacı',
  R06: 'alerji ilacı', R07: 'solunum ilacı',
  S01: 'göz ilacı', S02: 'kulak ilacı', S03: 'göz ve kulak ilacı',
  V01: 'alerji testi ve aşısı', V03: 'zehirlenme ve özel tedavi ilacı', V04: 'tanı testi', V06: 'besin ürünü',
  V07: 'tedavi dışı yardımcı ürün', V08: 'görüntüleme için kontrast madde', V09: 'teşhis için radyoaktif ilaç',
  V10: 'tedavi için radyoaktif ilaç',
};

// 2. düzey çok genişse ya da insanlar ilacı başka adla tanıyorsa 3. düzey
export const ATC_LEVEL3 = {
  A02A: 'mide asidini gideren ilaç', A02B: 'mide asidi, ülser ve reflü ilacı',
  A10A: 'insülin', A10B: 'şeker düşürücü ilaç',
  B01A: 'kan sulandırıcı',
  C01A: 'kalp ilacı, dijital', C01B: 'kalp ritmi ilacı', C01D: 'göğüs ağrısı için damar genişletici',
  C03C: 'idrar söktürücü',
  G03A: 'doğum kontrol hapı ya da hormonu',
  J01C: 'antibiyotik, penisilin grubu',
  M01A: 'iltihap giderici ağrı kesici',
  N02A: 'güçlü ağrı kesici, opioid', N02B: 'ağrı kesici ve ateş düşürücü', N02C: 'migren ilacı',
  N05A: 'psikiyatri ilacı, antipsikotik', N05B: 'kaygı giderici', N05C: 'uyku ilacı',
  N06A: 'antidepresan', N06B: 'dikkat eksikliği ilacı, uyarıcı', N06D: 'bunama ilacı',
  R03A: 'astım ve KOAH için solunan ilaç',
};

/** ATC kodundan sade grup adı; kod geçersizse ya da tabloda yoksa null */
export function drugGroup(atc) {
  const a = String(atc || '').trim().toUpperCase();
  if (!/^[A-Z][0-9]{2}(?:[A-Z](?:[A-Z](?:[0-9]{2})?)?)?$/.test(a)) return null;
  return ATC_LEVEL3[a.slice(0, 4)] || ATC_LEVEL2[a.slice(0, 3)] || null;
}
