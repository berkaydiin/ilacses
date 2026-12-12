// Türkçe metin yardımcıları: ilaç adını sesli okunacak hale getirme, tarih ve süre ifadeleri.
// Ses motoru "PAROL 500 MG 20 TB" gibi bir adı harf harf ya da yanlış okur.
// Burada adı "Parol 500 miligram 20 tablet" biçimine çeviriyoruz.

import { TR_YAZIM } from './tr-yazim.js';

// JavaScript'in \b'si Türkçe harfleri (Ü, Ş, İ...) kelime harfi saymaz: "SOL" kısaltması "SOLÜSYONU"nun içinde
// eşleşip "solüsyonüsyonu" çıkıyordu. U() düzenli ifadedeki \b'leri Unicode harf sınırına çevirir.
// \uE000: büyütürken ı'yı koruyan geçici işaret (aşağıda NOKTASIZ_I); o da harf sayılır, yoksa "HAZ|ıRLAMAK" kelime sınırı gibi görünür
const SINIR = '(?:(?<![\\p{L}\\p{N}\\uE000])(?=[\\p{L}\\p{N}\\uE000])|(?<=[\\p{L}\\p{N}\\uE000])(?![\\p{L}\\p{N}\\uE000]))';
const U = (re) => new RegExp(re.source.replace(/\\b/g, SINIR), re.flags.includes('u') ? re.flags : re.flags + 'u');

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Listelerde ilaç adları büyük harfle ve karışık yazılır: "ECOPIRIN 100 MG ENTERİK KAPLI TABLET".
// Aynı satırda marka uluslararası yazımla (I = i), Türkçe kelimeler "İ" ile geçebilir.
// Bu yüzden karar kelime kelime verilir: kelimede "İ" ya da "ı" varsa Türkçe kural,
// yoksa I harfi i sayılır. Büyük harfle yazılınca ı'sı kaybolan yaygın kelimeler ayrıca düzeltilir.
// TR_YAZIM: TİTCK listesinde Türkçe harfi kaybolmuş kelimeler ("HAZIRLAMAK" -> hazırlamak, "ICIN" -> için).
// tools/ses_sozluk.mjs Türkçe sıklık listesine bakarak üretir; haftalık liste güncellemesiyle yenilenir.
const TR_DOTLESS = { KAPLI: 'kaplı', SALIMLI: 'salımlı', DAĞILAN: 'dağılan', AĞIZDA: 'ağızda', 'AĞIZ': 'ağız', SIVI: 'sıvı', 'ŞIRINGA': 'şırınga', KARIŞIM: 'karışım', 'ŞIŞE': 'şişe', DIŞ: 'dış', KULLANIMA: 'kullanıma', AÇILIŞ: 'açılış' };
// Karışık yazılmış adlarda ("vücuda takılan") büyütme ı'yı I yapıp bilgiyi siliyor; ı geçici bir işaretle korunur
const NOKTASIZ_I = '\uE000';
const lowerWord = (w) => {
  if (TR_DOTLESS[w]) return TR_DOTLESS[w];
  if (TR_YAZIM[w]) return TR_YAZIM[w];
  if (w.includes('İ') && TR_YAZIM[w.replaceAll('İ', 'I')]) return TR_YAZIM[w.replaceAll('İ', 'I')];   // "Cozeltisi" büyütülünce COZELTİSİ olur
  if (w.includes(NOKTASIZ_I)) {
    // Listede bazı yabancı markalar yanlışlıkla ı ile yazılmış ("Wınrevaır", "Paxlovıd"). Türkçe kelimede ı, w/x/q ile
    // ya da başka bir ünlünün yanında bulunmaz; öyleyse i'dir. "altıinfüzyonluk" gibi yapışık yazım ayrılır.
    const yapisik = w.match(new RegExp(`^(ALT${NOKTASIZ_I})([İI]NF|ENJ)(.*)$`));
    if (yapisik) return 'altı ' + lowerWord(yapisik[2] + yapisik[3]);
    if (/[WXQ]/.test(w) || new RegExp(`[AEİOÖUÜ]${NOKTASIZ_I}|${NOKTASIZ_I}[AEİOÖUÜ]`).test(w)) return w.replaceAll(NOKTASIZ_I, 'i').toLocaleLowerCase('tr-TR');
    return w.replaceAll(NOKTASIZ_I, 'ı').toLocaleLowerCase('tr-TR');
  }
  return (/[İı]/.test(w) ? w : w.replace(/I/g, 'i')).toLocaleLowerCase('tr-TR');
};
const lower = (s) => String(s).split(/(\s+|[,/()+-])/).map(lowerWord).join('');
const upper = (s) => s.toLocaleUpperCase('tr-TR');

/** Türkçe kurallarına göre her kelimenin ilk harfini büyütür (i/İ, ı/I doğru). */
export function titleCaseTr(s) {
  return lower(s).replace(/(^|[\s\-/(])([a-zçğıöşü])/g, (m, p, c) => p + upper(c));
}

// Birimin yalın hali ve "-de/-da" bulunma hali (5 mg/ml -> "her mililitrede 5 miligram")
const UNITS = {
  MG: ['miligram', 'miligramda'], MCG: ['mikrogram', 'mikrogramda'], 'µG': ['mikrogram', 'mikrogramda'],
  UG: ['mikrogram', 'mikrogramda'], G: ['gram', 'gramda'], GR: ['gram', 'gramda'],
  ML: ['mililitre', 'mililitrede'], L: ['litre', 'litrede'], IU: ['ünite', 'ünitede'],
  'İÜ': ['ünite', 'ünitede'], 'Ü': ['ünite', 'ünitede'], U: ['ünite', 'ünitede'],
  DOZ: ['doz', 'dozda'], DOSE: ['doz', 'dozda'], MMOL: ['milimol', 'milimolde'],
  MBQ: ['megabekerel', 'megabekerelde'], GBQ: ['gigabekerel', 'gigabekerelde'], KG: ['kilogram', 'kilogramda'], LT: ['litre', 'litrede'],
};

// Kutularda ve listelerde geçen kısaltmalar
const WORDS = [
  [/\bF\.?\s?TB\b|\bFTB\b|\bFILM\s?TB\b/g, 'film tablet'],
  [/\bFİLM\s?TB\b/g, 'film tablet'],
  [/\bEFF\.?\s?TB\b|\bEFERVESAN\s?TB\b/g, 'efervesan tablet'],
  [/\bTB\b|\bTAB\b|\bTBL\b|\bTABS\b/g, 'tablet'],
  [/\bKAPS?\b|\bKPS\b|\bCAPS?\b/g, 'kapsül'],
  [/\bSR\b(?=\s|$)/g, 'yavaş salımlı'],
  [/\bŞR\b|\bSURUP\b|\bŞRP\b/g, 'şurup'],
  [/\bSUSP\b|\bSÜSP\b/g, 'süspansiyon'],
  [/\bSOL\b|\bSOLUSYON\b/g, 'solüsyon'],
  [/\bAMP\b/g, 'ampul'],
  [/\bFLK\b|\bFLAKON\b/g, 'flakon'],
  [/\bDML\b|\bDAMLA\b/g, 'damla'],
  [/\bPOM\b/g, 'pomad'],
  [/\bSPR\b/g, 'sprey'],
  [/\bSUPP?\b|\bSUPOZ\b/g, 'fitil'],
  [/\bINH\b/g, 'inhaler'],
  [/\bENJ\b/g, 'enjeksiyonluk'],
  [/\bINJ\b/g, 'enjeksiyon'],
  [/\bHCL\b/g, 'hidroklorür'],
  [/\bV[Iİ]T\b(?=\.|\s+[A-Z]\d*\b)/g, 'vitamin'],
  [/\bCOZ\b|\bÇÖZ\b/g, 'çözelti'], [/\bINF\b|\bİNF\b/g, 'infüzyon'], [/\bSUS\b/g, 'süspansiyon'],
  [/\bKONS?\b/g, 'konsantre'], [/\bKULL?\b/g, 'kullanıma'], [/\bLIY\b|\bLİY\b/g, 'liyofilize'], [/\bPED\b/g, 'pediatrik'],
  [/\bHAZ\b\.?(?=\s*[Iİ][CÇ][Iİ]N)/g, 'hazırlamak'], [/\bHAZ\b/g, 'hazır'], [/\bSOD\b(?=\.)/g, 'sodyum'],
  [/\bGRAN\b/g, 'granül'],
  [/\bOFT\b/g, 'göz'],
  [/\bTUP\b/g, 'tüp'],
  [/\bSASE\b|\bSAŞE\b/g, 'saşe'],
  [/\bADET\b/g, 'adet'],
  [/\bX\b(?=\s*\d)/g, ''],
].map(([re, w]) => [U(re), w]);

// Yalnız seste açılan kısaltmalar (ekranda kutudaki gibi kalır): veriliş yolu harf harf okununca anlaşılmıyor ("i me")
const YOL = [
  [/\b[Iİ]\.?\s?V\b\.?/g, 'damar içi'], [/\b[Iİ]\.?\s?M\b\.?/g, 'kas içi'], [/\bS\.?\s?C\b\.?/g, 'cilt altı'],
].map(([re, w]) => [U(re), w]);

/**
 * Ham ilaç adını sese uygun hale getirir.
 *   "PAROL 500 MG 20 TB"            -> "Parol 500 miligram 20 tablet"
 *   "IBUCOLD 100 MG/5 ML 150 ML SR" -> "Ibucold her 5 mililitrede 100 miligram, 150 mililitre şurup"
 */
// Etken madde adındaki kimya kısaltmaları ses motorunda harf harf okunur ("h c l"); açarak söyle
const ING_ABBR = [
  [/\bhc[li]\b/gi, 'hidroklorür'], [/\bhbr\b/gi, 'hidrobromür'], [/\bvit\.?(?=\s|$)/gi, 'vitamin'],
  [/\bmg\b/gi, 'miligram'], [/\bmcg\b|\bµg\b/gi, 'mikrogram'], [/\biu\b/gi, 'ünite'],
  [/\band\/or\b/gi, 've veya'], [/\bwith\b/gi, 'ile'], [/\band\b/gi, 've'],
].map(([re, w]) => [U(re), w]);
// TİTCK listesinde etken madde yerine İngilizce ATC grup adı yazılmış ilaçlar var ("other cold preparations",
// "valsartan and diuretics"). Türkçeye çevrilir; önce uzun kalıplar, sonra tek kelimeler.
const ING_EN = [
  [/\bother cold preparations\b/gi, 'diğer soğuk algınlığı ilaçları'],
  [/\belectrolytes with carbohydrates\b/gi, 'elektrolitler ve karbonhidratlar'],
  [/\belectrolytes in combination with other drugs\b/gi, 'elektrolitler ve diğer ilaçlar'],
  [/\bcombinations of electrolytes\b/gi, 'elektrolit kombinasyonları'],
  [/\bcombinations excl\.? psycholeptics\b/gi, 'sakinleştirici içermeyen kombinasyonlar'],
  [/\bcombinations with psycholeptics\b/gi, 'sakinleştirici içeren kombinasyonlar'],
  [/\bhemodialytics and hemofiltrates\b/gi, 'hemodiyaliz ve hemofiltrasyon çözeltileri'],
  [/\bperitoneal dialytics\b/gi, 'periton diyalizi çözeltileri'],
  [/\bamino acids, incl\.? combinations with polypeptides\b/gi, 'amino asitler, polipeptitli kombinasyonlar dahil'],
  [/\bamino acids\b/gi, 'amino asitler'],
  [/\bhuman menopausal gonadotrophin\b/gi, 'insan menopoz gonadotropini'],
  [/\binsulin \(human\)/gi, 'insan insülini'],
  [/\bimmunoglobulins, normal human, for intravascular adm\.?/gi, 'normal insan immünoglobulini, damar içi kullanım için'],
  [/\bimmunoglobulins, normal human, for extravascular adm\.?/gi, 'normal insan immünoglobulini, damar dışı kullanım için'],
  [/\bother drugs for obstructive airway diseases\b/gi, 'tıkayıcı hava yolu hastalıkları için diğer ilaçlar'],
  [/\bbarium sulfate with suspending agents\b/gi, 'baryum sülfat ve süspansiyon yapıcılar'],
  [/\bvitamin b-complex\b/gi, 'B vitamini kompleksi'],
  [/\bmultivitamins and trace elements\b/gi, 'multivitaminler ve eser elementler'],
  [/\bother combinations of nutrients\b/gi, 'diğer besin kombinasyonları'],
  [/\bcombinations of levothyroxine and liothyronine\b/gi, 'levotiroksin ve liyotironin kombinasyonu'],
  [/\bvitamin b1 in combination with vitamin b6 and\/or vitamin b12\b/gi, 'B1 vitamini, B6 ve veya B12 vitamini ile birlikte'],
  [/\bcalcium, combinations with vitamin d and\/or other drugs\b/gi, 'kalsiyum, D vitamini ve veya diğer ilaçlarla birlikte'],
  [/\bcombinations of nutrients\b/gi, 'besin kombinasyonları'],
  [/\bcastor oil\b/gi, 'hint yağı'],
  [/\bcalcium \(different salts in combination\)/gi, 'kalsiyum, farklı tuzları birlikte'],
  [/\bwart and anti-corn preparations\b/gi, 'siğil ve nasır ilaçları'],
  [/\biron trivalent, oral preparations\b/gi, 'üç değerlikli demir, ağızdan'],
  [/\biron, parenteral preparations\b/gi, 'demir, enjeksiyonluk'],
  [/\bgelatin agents\b/gi, 'jelatin türevleri'],
  [/\bmeningococcus a,\s?c,\s?y,\s?w-135, tetravalent purified polysaccharides antigen conjugated\b/gi, 'dört bileşenli meningokok aşısı'],
  [/\binfluenza, inactivated, split virus or surface antigen\b/gi, 'grip aşısı, inaktif'],
  [/\bvarious alimentary tract and metabolism products\b/gi, 'çeşitli sindirim sistemi ve metabolizma ürünleri'],
  [/\bbcg vaccine\b/gi, 'BCG aşısı'],
  [/\bother respiratory system products\b/gi, 'diğer solunum sistemi ürünleri'],
  [/\bpreparations with salicylic acid derivatives\b/gi, 'salisilik asit türevli ilaçlar'],
  [/\bantipruritics, incl\.? antihistamines, anesthetics, etc\.?/gi, 'kaşıntı gidericiler'],
  [/\bother antipruritics\b/gi, 'diğer kaşıntı gidericiler'],
  [/\bhepatitis b, purified antigen\b/gi, 'hepatit B, saflaştırılmış antijen'],
  [/\bartificial tears and other indifferent preparations\b/gi, 'yapay gözyaşı'],
  [/\bsynthetic anticholinergics, quaternary ammonium compounds\b/gi, 'sentetik antikolinerjikler'],
  [/\bcombinations and complexes of aluminium, calcium and magnesium compounds\b/gi, 'alüminyum, kalsiyum ve magnezyum bileşikleri'],
  [/\bmedicinal charcoal\b/gi, 'tıbbi kömür'],
  [/\bcapsaicin and similar agents\b/gi, 'kapsaisin ve benzeri maddeler'],
  [/\bother diagnostic agents\b/gi, 'diğer teşhis maddeleri'],
  [/\bother non-therapeutic auxiliary products\b/gi, 'diğer yardımcı ürünler'],
  [/\bother antiseptics and disinfectants\b/gi, 'diğer antiseptikler ve dezenfektanlar'],
  [/\banesthetics for topical use\b/gi, 'deriye sürülen anestezikler'],
  [/\bethyl esters of iodised fatty acids\b/gi, 'iyotlu yağ asitlerinin etil esterleri'],
  [/\bother mineral supplements\b/gi, 'diğer mineral destekleri'],
  [/\bmeasles, combinations with mumps and rubella, live attenuated\b/gi, 'kızamık, kabakulak ve kızamıkçık aşısı, canlı'],
  [/\bomega-3-triglycerides incl\.? other esters and acids\b/gi, 'omega 3 trigliseritler'],
  [/\bantipsoriatics for topical use\b/gi, 'deriye sürülen sedef ilaçları'],
  [/\bcaries prophylactic agents\b/gi, 'çürük önleyiciler'],
  [/\bother ectoparasiticides, incl\.? scabicides\b/gi, 'diğer dış parazit ilaçları'],
  [/\bbile acid preparations\b/gi, 'safra asidi ilaçları'],
  [/\btetanus toxoid, combinations with diphtheria toxoid\b/gi, 'tetanoz ve difteri toksoidi'],
  [/\bantiinflammatory preparations, non-steroids for topical use\b/gi, 'deriye sürülen steroid olmayan iltihap gidericiler'],
  [/\bother dermatologicals\b/gi, 'diğer cilt ilaçları'],
  [/\bother preparations\b/gi, 'diğer ilaçlar'],
  [/\bother antiemetics\b/gi, 'diğer bulantı önleyiciler'],
  [/\bhuman papillomavir[uü]s\b/gi, 'insan papilloma virüsü'],
  [/\bin combination with\b/gi, 've'], [/\bcombinations with\b/gi, 'kombinasyonları:'], [/\bother combinations\b/gi, 'diğer kombinasyonlar'],
  [/\bother drugs\b/gi, 'diğer ilaçlar'], [/\benzyme inhibitor\b/gi, 'enzim inhibitörü'], [/\bfolic acid\b/gi, 'folik asit'],
  [/\bacetylsalicylic acid\b/gi, 'asetilsalisilik asit'], [/\balendronic acid\b/gi, 'alendronik asit'],
  [/\bcombinations\b/gi, 'kombinasyonlar'], [/\bdiuretics\b/gi, 'diüretikler'], [/\bthiazides\b/gi, 'tiyazidler'],
  [/\bantiflatulents\b/gi, 'gaz gidericiler'], [/\bantacids\b/gi, 'antasitler'], [/\banalgesics\b/gi, 'ağrı kesiciler'],
  [/\bantibiotics\b/gi, 'antibiyotikler'], [/\bantiinfectives\b/gi, 'enfeksiyon önleyiciler'], [/\bmydriatics\b/gi, 'göz bebeği büyütücüler'],
  [/\bmultivitamins\b/gi, 'multivitaminler'], [/\bvitamins\b/gi, 'vitaminler'], [/\bminerals\b/gi, 'mineraller'],
  [/\bvarious\b/gi, 'çeşitli'], [/\bsequential\b/gi, 'sıralı'], [/, plain\b/gi, ''], [/\biron\b/gi, 'demir'],
  [/\band\/or\b/gi, 've veya'], [/\bwith\b/gi, 'ile'], [/\band\b/gi, 've'],
].map(([re, w]) => [U(re), w]);
/** Etken madde alanındaki İngilizce grup adlarını Türkçeye çevirir; ekranda ve seste aynı metin kullanılır. */
export function ingredientTr(raw) {
  let s = String(raw || '').trim();
  if (!/[a-z]/i.test(s)) return s;
  for (const [re, w] of ING_EN) s = s.replace(re, w);
  return s.replace(/[a-zçğıöşü]{4,}/g, (w) => TR_YAZIM[w] || w).replace(/\s+/g, ' ').trim();   // "zeytinyaği" -> zeytinyağı
}
export function speakableIngredient(raw) {
  let s = ingredientTr(raw);
  for (const [re, w] of ING_ABBR) s = s.replace(re, w);
  s = s.replace(/[a-zçğıöşü]{4,}/g, (w) => TR_YAZIM[w] || w);          // "zeytinyaği" -> zeytinyağı
  return s.replace(/\s*\+\s*/g, ' ve ').replace(/\s+/g, ' ');
}

function romen(r) {
  const V = { I: 1, V: 5, X: 10 }; let n = 0;
  for (let i = 0; i < r.length; i++) { const a = V[r[i]], b = V[r[i + 1]] || 0; n += a < b ? -a : a; }
  return n > 0 && n < 40 ? String(n) : null;
}

export function speakableName(raw) {
  if (!raw) return '';
  let s = upper(String(raw).replaceAll('ı', NOKTASIZ_I))
    .replace(/[*#]+/g, ' ')
    .replace(/\((PSI|ITHAL|İTHAL|KAMU|ESKİ|YENİ)\)/g, ' ')
    // Binlik ayırıcı: "50,000 IU", "1.200.000 IU" (tam kısmı 0 değil, ardından tam üç rakam)
    .replace(/(?<![\d,.])([1-9]\d{0,2})(?:[.,]\d{3})+(?![\d])/g, (m) => m.replace(/[.,]/g, ''))
    // Faktör VIII, tip II gibi Romen rakamları
    .replace(U(/\b(FAKT[ÖO]R[ÜU]?|FACTOR|TİP|TIP|EVRE)\s+([IVX]{1,5})\b/g), (m, a, r) => `${a} ${romen(r) ?? r}`)
    .replace(/\b[Iİ]\.\s?[UÜ]\.?(?=[\s,/]|$)/g, 'IU')
    .replace(/(\d),(\d)/g, '$1 virgül $2')
    .replace(/(\d)\.(\d)/g, '$1 virgül $2')
    .replace(/%\s?(\d+(?: virgül \d+)?)/g, 'yüzde $1 ')
    .replace(/(\d+(?: virgül \d+)?)\s?%/g, 'yüzde $1 ');

  // Birime yapışık yazılmış kelime: "10 MLENJEKSIYONLUK", "500 MGTABLET"
  s = s.replace(/(\d\s?)(MCG|MG|ML)(?=(?:ENJEKS|TABLET|FLAKON|KAPS|FILM|FİLM|AMPUL|ŞURUP|SURUP))/g, '$1$2 ');
  // Oran: 100 MG/5 ML  -> her 5 mililitrede 100 miligram
  s = s.replace(U(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|IU|İÜ|U|Ü|MMOL|MBQ|GBQ)\s?\/\s?(\d+(?: virgül \d+)?)?\s?(ML|G|GR|LT|L|KG|DOZ|DOSE)\b/g),
    (m, n1, u1, n2, u2) => {
      const a = UNITS[u1]?.[0] ?? lower(u1);
      const b = UNITS[u2]?.[1] ?? lower(u2);
      return n2 ? `her ${n2} ${b} ${n1} ${a},` : `her ${b} ${n1} ${a},`;
    });

  // Tek birim: 500 MG -> 500 miligram
  s = s.replace(U(/(\d+(?: virgül \d+)?)\s?(MCG|µG|UG|MG|GR|G|ML|LT|L|IU|İÜ|MMOL|MBQ|GBQ|KG)\b/g),
    (m, n, u) => `${n} ${UNITS[u]?.[0] ?? lower(u)}`);

  // Yapışık yazılmış kısaltmalar ayrılır: "ENJ.ICIN SUS.ICEREN KUL.HAZIR" -> ENJ. ICIN SUS. ICEREN KUL. HAZIR
  for (const [re, w] of YOL) s = s.replace(re, w);
  s = s.replace(/(kas içi|damar içi|cilt altı)\s*\/\s*(?=kas içi|damar içi|cilt altı)/g, '$1 ve ');
  s = s.replace(/\.(?=[A-ZÇĞİÖŞÜ]{2,})/g, '. ');
  for (const [re, w] of WORDS) s = s.replace(re, w);
  // Ad tek bir söz öbeğidir: kelime sonundaki kısaltma noktası cümle sonu gibi okunmasın ("çözelti. için")
  s = s.replace(/(\p{L}{3,})\.(?=\s*[\p{L}\d])/gu, '$1 ');

  s = s.replace(/\s*\+\s*/g, ' artı ').replace(/\s*\/\s*/g, ' ').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/,(\s*,)+/g, ',').trim();
  s = s.replace(/[,.]\s*$/, '').replace(/,(?=[^\s,])/g, ', ');
  // İlk kelime (genelde marka) büyük harfle, gerisi küçük
  const t = lower(s);
  return t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
}

/**
 * Ekranda göstermek için düzgün yazım. Kısaltmalar açılır, birimler küçük harf kalır.
 *   "PAROL 500 MG 20 TB"  -> "Parol 500 mg 20 tablet"
 *   "METFORMIN 1000 MG 60 FTB" -> "Metformin 1000 mg 60 film tablet"
 */
export function displayName(raw) {
  if (!raw) return '';
  // Küçük harf içeriyorsa zaten düzenlenmiş (ör. kullanıcının dolaba yazdığı ad): olduğu gibi bırak
  if (/[a-zçğıöşü]/.test(String(raw))) {
    return String(raw).replace(/\s{2,}/g, ' ').trim().replace(/\p{L}+/gu, (w) => {
      if (!w.includes('ı')) return w;
      if (/^alt[ıI]ı?(inf|enj)/i.test(w)) return w.replace(/^(alt[ıI])/i, '$1 ');                     // "altıinfüzyonluk"
      return /[wxq]/i.test(w) || /[aeioöuüAEİOÖUÜ]ı|ı[aeioöuü]/.test(w) ? w.replaceAll('ı', 'i') : w;   // "Paxlovıd" -> Paxlovid
    });
  }
  let s = upper(String(raw)).replace(/[*#]+/g, ' ').replace(/\((PSI|ITHAL|İTHAL)\)/g, ' ');
  s = s.replace(U(/(\d)\s?(MCG|MG|ML|GR|IU|G)\b/g), (m, n, u) => `${n} ${u}`);
  s = s.replace(/\.(?=[A-ZÇĞİÖŞÜ]{2,})/g, '. ');
  for (const [re, w] of WORDS) s = s.replace(re, w);
  s = s.replace(/(\p{L}{3,})\.(?=\s*[\p{L}\d])/gu, '$1 ');
  // Marka (ilk kelime) büyük harfle, gerisi küçük: "Ecopirin 100 mg enterik kaplı tablet, 90 adet"
  const t = lower(s).replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
  return t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
}

/** "Mart 2027" ya da "15 Mart 2027" */
export function expiryText(exp) {
  if (!exp) return '';
  return exp.endOfMonth ? `${AYLAR[exp.month - 1]} ${exp.year}` : `${exp.day} ${AYLAR[exp.month - 1]} ${exp.year}`;
}

const DAY = 86400000;

/** İki tarih arasındaki farkı konuşma diline çevirir: "4 ay", "12 gün", "1 yıl 2 ay" */
export function spanText(ms) {
  const days = Math.floor(Math.abs(ms) / DAY);
  if (days < 1) {
    const hours = Math.floor(Math.abs(ms) / 3600000);
    if (hours >= 1) return `${hours} saat`;
    const mins = Math.max(1, Math.round(Math.abs(ms) / 60000));
    return `${mins} dakika`;
  }
  if (days < 45) return `${days} gün`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${months} ay`;
  const y = Math.floor(months / 12), m = months % 12;
  return m ? `${y} yıl ${m} ay` : `${y} yıl`;
}

/** "2 saat 10 dakika" gibi kısa süre ifadesi (doz aralıkları için) */
export function durationText(ms) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60), m = totalMin % 60;
  if (h === 0) return `${Math.max(1, m)} dakika`;
  if (m === 0 || h >= 6) return `${h} saat`;
  return `${h} saat ${m} dakika`;
}

/** "08:05" -> "saat 8:05" ; ses motorları bu biçimi doğal okur */
export function clockText(date) {
  const h = date.getHours(), m = date.getMinutes();
  return `saat ${h}:${String(m).padStart(2, '0')}`;
}

export const DOZ_ADLARI = { sabah: 'sabah', ogle: 'öğle', aksam: 'akşam', gece: 'gece' };

/** Saat dilimine göre doz adı: 08:00 -> "sabah", 20:00 -> "akşam" */
export function slotName(hhmm) {
  const h = +String(hhmm).split(':')[0];
  if (h >= 5 && h < 11) return 'sabah';
  if (h >= 11 && h < 16) return 'öğle';
  if (h >= 16 && h < 22) return 'akşam';
  return 'gece';
}
