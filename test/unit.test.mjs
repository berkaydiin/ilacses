// Çalıştırma: node --test test/
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { parseGs1, isValidGtin, parseGs1Date, toGtin14, buildGs1, gtinCheckDigit, GS } from '../js/gs1.js';
import { speakableName, displayName, expiryText, spanText, durationText, slotName } from '../js/tr.js';
import { Cabinet, evaluateScan } from '../js/cabinet.js';

const NOW = new Date(2026, 10, 29, 9, 0, 0); // 29 Kasım 2026, 09:00
const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

// Kontrol hanesi geçerli örnek GTIN'ler (02 öneki: dahili kullanım, gerçek ürünle çakışmaz)
const G1 = '0200000000001' + gtinCheckDigit('0200000000001');

test('GTIN kontrol hanesi', () => {
  assert.equal(isValidGtin('08699821190094'), isValidGtin('8699821190094'));
  assert.ok(isValidGtin('4006381333931'));   // bilinen geçerli EAN-13
  assert.ok(!isValidGtin('4006381333932'));
  assert.ok(isValidGtin(G1));
  assert.equal(toGtin14('8699821190094'), '08699821190094');
});

test('GS1 tarihi: gün 00 = ay sonu, kayan yüzyıl penceresi', () => {
  const d = parseGs1Date('270300', NOW);
  assert.equal(d.year, 2027); assert.equal(d.month, 3); assert.equal(d.day, 31); assert.ok(d.endOfMonth);
  assert.equal(parseGs1Date('280229', NOW).day, 29);       // 2028 artık yıl
  assert.equal(parseGs1Date('270229', NOW), null);         // 2027'de 29 Şubat yok
  assert.equal(parseGs1Date('271301', NOW), null);
  assert.equal(parseGs1Date('990101', NOW).year, 1999);    // 2026'dan 73 yıl ileri -> geçmiş yüzyıl
});

test('parantezli (HRI) biçim', () => {
  const r = parseGs1(`(01)${G1}(21)ABC123XYZ(17)270331(10)P2409`, { now: NOW });
  assert.ok(r.ok); assert.equal(r.gtin, G1); assert.equal(r.serial, 'ABC123XYZ'); assert.equal(r.batch, 'P2409');
  assert.equal(r.expiry.iso, '2027-03-31'); assert.equal(r.confidence, 'high');
});

test('ham biçim, GS ayırıcılı ve ]d2 önekli', () => {
  const raw = ']d2' + buildGs1({ gtin: G1, serial: 'SN99887766', expiry: '280115', batch: 'L-77' });
  const r = parseGs1(raw, { now: NOW });
  assert.ok(r.ok); assert.equal(r.serial, 'SN99887766'); assert.equal(r.expiry.iso, '2028-01-15'); assert.equal(r.batch, 'L-77');
});

test('<GS> metin olarak yazılmış ayırıcı', () => {
  const r = parseGs1(`01${G1}21SN1<GS>1727033110B5`, { now: NOW });
  assert.equal(r.serial, 'SN1'); assert.equal(r.batch, 'B5'); assert.equal(r.expiry.iso, '2027-03-31');
});

test('ayırıcısı kaybolmuş dizgide seri numarası onarımı', () => {
  const r = parseGs1(`01${G1}21K7Q2M9X1727063010PARTI5`, { now: NOW });
  assert.ok(r.ok); assert.equal(r.serial, 'K7Q2M9X'); assert.equal(r.expiry.iso, '2027-06-30'); assert.equal(r.batch, 'PARTI5');
  assert.equal(r.confidence, 'low');
});

test('sıra: önce tarih sonra parti, seri en sonda', () => {
  const r = parseGs1(`01${G1}17261231${'10'}LOT1${GS}21SERI42`, { now: NOW });
  assert.equal(r.batch, 'LOT1'); assert.equal(r.serial, 'SERI42'); assert.equal(r.expiry.iso, '2026-12-31');
});

test('düz EAN-13 barkod', () => {
  const r = parseGs1('8699821190094', { now: NOW });
  assert.equal(r.kind, 'barcode'); assert.equal(r.gtin, '08699821190094'); assert.equal(r.ok, isValidGtin('8699821190094'));
});

test('bozuk okuma reddedilir', () => {
  const bad = G1.slice(0, 13) + ((+G1[13] + 1) % 10);
  assert.equal(parseGs1(`(01)${bad}(17)270331`, { now: NOW }).ok, false);
  assert.equal(parseGs1('', { now: NOW }).ok, false);
  assert.equal(parseGs1('merhaba dünya', { now: NOW }).ok, false);
});

test('ilaç adını sese çevirme', () => {
  assert.equal(speakableName('PAROL 500 MG 20 TB'), 'Parol 500 miligram 20 tablet');
  assert.equal(speakableName('METFORMIN 1000 MG 60 FTB'), 'Metformin 1000 miligram 60 film tablet');
  assert.equal(speakableName('IBUPROFEN 100 MG/5 ML 150 ML SURUP'), 'İbuprofen her 5 mililitrede 100 miligram, 150 mililitre şurup');
  assert.equal(speakableName('ALDARA 5% %5 0.25 GR 12 KREM *'), 'Aldara yüzde 5 yüzde 5 0 virgül 25 gram 12 krem');
  assert.equal(speakableName('İLAÇ 2,5 MG 28 KAPS'), 'İlaç 2 virgül 5 miligram 28 kapsül');
  assert.equal(speakableName('DIAZEPAM DESITIN 10MG REKTAL TUP (PSI)'), 'Diazepam desitin 10 miligram rektal tüp');
});

test('ekran adı', () => {
  assert.equal(displayName('PAROL 500 MG 20 TB'), 'Parol 500 mg 20 tablet');
  assert.equal(displayName('METFORMIN 1000 MG 60 FTB'), 'Metformin 1000 mg 60 film tablet');
  assert.equal(displayName('IBUPROFEN 100 MG/5 ML 150 ML SURUP'), 'İbuprofen 100 mg/5 ml 150 ml şurup');
  assert.equal(displayName('DIAZEPAM DESITIN 10MG REKTAL TUP (PSI)'), 'Diazepam desitin 10 mg rektal tüp');
  assert.equal(displayName('ECOPIRIN 100 MG ENTERİK KAPLI TABLET, 90 ADET'), 'Ecopirin 100 mg enterik kaplı tablet, 90 adet');
  assert.equal(displayName(displayName('PAROL 500 MG 20 TB')), 'Parol 500 mg 20 tablet');
});

test('tarih ve süre ifadeleri', () => {
  assert.equal(expiryText(parseGs1Date('270300', NOW)), 'Mart 2027');
  assert.equal(expiryText(parseGs1Date('270315', NOW)), '15 Mart 2027');
  assert.equal(spanText(12 * 86400000), '12 gün');
  assert.equal(spanText(122 * 86400000), '4 ay');
  assert.equal(spanText(430 * 86400000), '1 yıl 2 ay');
  assert.equal(durationText(130 * 60000), '2 saat 10 dakika');
  assert.equal(slotName('08:00'), 'sabah'); assert.equal(slotName('20:30'), 'akşam'); assert.equal(slotName('23:30'), 'gece');
});

test('dolap: doz zamanı, alındı ve çift doz uyarısı', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'AMLODIPIN 5 MG 30 TB', nickname: 'Tansiyon ilacım', times: ['08:00', '20:00'] });
  const parsed = parseGs1(`(01)${G1}(21)A1(17)271231(10)L1`, { now: NOW });

  let ev = evaluateScan(parsed, null, c, NOW);
  assert.ok(ev.flags.doseDue, 'sabah dozu bekleniyor olmalı');
  assert.match(ev.speech, /Tansiyon ilacım\. Amlodipin 5 miligram 30 tablet\./);
  assert.match(ev.speech, /Sabah dozu zamanı/);

  c.recordDose(G1, 'A1', new Date(2026, 10, 29, 8, 10).getTime());
  ev = evaluateScan(parsed, null, c, NOW);
  assert.ok(ev.flags.doubleDose, '50 dakika önce alınmış: çift doz uyarısı');
  assert.equal(ev.level, 'danger');
  assert.match(ev.speech, /^Dikkat\. Bu ilacı 50 dakika önce aldın\./);

  const later = new Date(2026, 10, 29, 15, 0);
  ev = evaluateScan(parsed, null, c, later);
  assert.ok(!ev.flags.doubleDose);
  assert.match(ev.speech, /Bugün en son saat 8:10 aldın\. Sıradaki doz akşam, saat 20:00\./);
  assert.ok(evaluateScan(parsed, null, c, new Date(2026, 10, 29, 13, 0)).flags.doubleDose, '4 saat 50 dk sonra tekrar: uyarı');

  const evening = new Date(2026, 10, 29, 19, 30);
  ev = evaluateScan(parsed, null, c, evening);
  assert.ok(ev.flags.doseDue); assert.match(ev.speech, /Akşam dozu zamanı, saat 20:00/);
});

test('dolap: gece yarısını geçen doz penceresi', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'X 1 MG 10 TB', times: ['23:30'] });
  const st = c.doseStatus(G1, new Date(2026, 10, 30, 0, 45));
  assert.ok(st.due, '23:30 dozu 00:45te hâlâ pencerede');
});

test('tarama: tarihi geçmiş kutu önce uyarılır', () => {
  const c = new Cabinet(memStore());
  const parsed = parseGs1(`(01)${G1}(17)261015`, { now: NOW });
  const ev = evaluateScan(parsed, { name: 'PARASETAMOL 500 MG 20 TB' }, c, NOW);
  assert.equal(ev.level, 'danger');
  assert.match(ev.speech, /^Dikkat\. Bu kutunun son kullanma tarihi geçmiş\. Tarih 15 Ekim 2026/);
});

test('tarama: dolapta olmayan ilaç uyarısı ve yakın tarih', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: '0' + '200000000002'.padEnd(12, '0') + '0', name: 'BAŞKA' });
  const parsed = parseGs1(`(01)${G1}(17)261215`, { now: NOW });
  const ev = evaluateScan(parsed, { name: 'PARASETAMOL 500 MG 20 TB' }, c, NOW);
  assert.ok(ev.flags.notInCabinet); assert.ok(ev.flags.nearExpiry); assert.equal(ev.level, 'warning');
  assert.match(ev.speech, /dolabında kayıtlı değil/); assert.match(ev.speech, /16 gün kaldı/);
});

test('dolap: süresi yaklaşan kutular ve yedekleme', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'A' });
  c.addBox(G1, parseGs1(`(01)${G1}(21)K1(17)261210`, { now: NOW }));
  c.addBox(G1, parseGs1(`(01)${G1}(21)K2(17)290101`, { now: NOW }));
  c.addBox(G1, parseGs1(`(01)${G1}(21)K1(17)261210`, { now: NOW })); // aynı kutu iki kez eklenmez
  assert.equal(Object.keys(c.get(G1).boxes).length, 2);
  const ex = c.expiringBoxes(NOW);
  assert.equal(ex.length, 1); assert.equal(ex[0].key, 'K1');
  const c2 = new Cabinet(memStore()); c2.importJson(c.exportJson());
  assert.equal(c2.get(G1).name, 'A');
});

import { rowsToProducts } from '../js/db.js';
test('Excel satırlarından barkod ve ad sütununu bulma', () => {
  const rows = [
    ['TİTCK İLAÇ FİYAT LİSTESİ', '', ''], [],
    ['SIRA', 'BARKOD', 'İLAÇ ADI', 'FİRMA ADI', 'PERAKENDE SATIŞ FİYATI'],
    [1, '8699821190094', 'ACNEGEN 20 MG 30 KAPSUL', 'BİO-GEN', '47.81'],
    [2, '8698856350091', 'ALDARA 5% %5 0.25 GR 12 KREM *', 'MEDA', '364.45'],
    [3, '1234', 'BOZUK', 'X', '1'],
  ];
  const r = rowsToProducts(rows);
  assert.equal(r.columns.codeCol, 1); assert.equal(r.columns.nameCol, 2);
  assert.equal(r.products.length, 2);
  assert.equal(r.products[0].gtin, '08699821190094');
  // Başlıksız dosya: içerikten tahmin
  const r2 = rowsToProducts([['8699821190094', 'ACNEGEN 20 MG 30 KAPSUL', '47'], ['8698856350091', 'ALDARA 12 KREM', '3']]);
  assert.equal(r2.products.length, 2);
});

import { packCount, boxKey } from '../js/cabinet.js';
test('kutudaki adet addan çıkarılır', () => {
  assert.equal(packCount('PAROL 500 MG 20 TB'), 20);
  assert.equal(packCount('Metformin 1000 mg 60 film tablet'), 60);
  assert.equal(packCount('ACNEGEN 20 MG 30 KAPSUL'), 30);
  assert.equal(packCount('IBUPROFEN 100 MG/5 ML 150 ML SURUP'), null);
});

test('FEFO: tarihi daha yakın kutu varsa önce o kullanılır', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'AMLODIPIN 5 MG 30 TB' });
  const old = parseGs1(`(01)${G1}(21)ESKI(17)270131`, { now: NOW });
  const neu = parseGs1(`(01)${G1}(21)YENI(17)280630`, { now: NOW });
  c.addBox(G1, old); c.addBox(G1, neu);
  let ev = evaluateScan(neu, null, c, NOW);
  assert.ok(ev.flags.useOtherFirst);
  assert.match(ev.speech, /tarihi daha yakın bir kutusu var: 31 Ocak 2027\. Önce o kutuyu kullan\./);
  ev = evaluateScan(old, null, c, NOW);
  assert.match(ev.speech, /Bu ilaçtan 2 kutun var\. Tarihi en yakın olan bu, önce bunu kullan\./);
  // Eski kutu bitince uyarı kalkar
  c.setBoxDone(G1, boxKey(old));
  ev = evaluateScan(neu, null, c, NOW);
  assert.ok(!ev.flags.useOtherFirst);
});

test('stok tahmini ve reçete hatırlatması', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'AMLODIPIN 5 MG 30 TB', times: ['08:00', '20:00'] });
  const p = parseGs1(`(01)${G1}(21)K1(17)281231`, { now: NOW });
  c.addBox(G1, p);
  const added = c.get(G1).boxes.K1.addedAt;
  for (let i = 0; i < 22; i++) c.recordDose(G1, 'K1', added + (i + 1) * 1000);
  const st = c.stockStatus(G1);
  assert.equal(st.remaining, 8); assert.equal(st.daysLeft, 4);
  const ev = evaluateScan(p, null, c, new Date(added + 13 * 3600000));
  assert.ok(ev.flags.runningLow);
  assert.match(ev.speech, /yaklaşık 4 gün sonra bitecek\. Yeni reçete almayı unutma\./);
  assert.equal(c.runningLow().length, 1);
});

test('tarihi geçmiş kutuda atık uyarısı', () => {
  const c = new Cabinet(memStore());
  const ev = evaluateScan(parseGs1(`(01)${G1}(17)261015`, { now: NOW }), { name: 'X 1 MG 10 TB' }, c, NOW);
  assert.match(ev.speech, /Çöpe ya da lavaboya atma; eczacına sor/);
});

import { buildIcs, googleCalendarLinks } from '../js/reminders.js';
test('takvim dosyası: her doz saati için günlük tekrarlanan alarm', () => {
  const med = { gtin: G1, name: 'AMLODIPIN 5 MG 30 TB', nickname: 'Tansiyon, sabah', times: ['08:00', '20:00'], note: '' };
  const ics = buildIcs(med, NOW);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART:20261130T080000/);        // 09:00'da üretildi: sabah dozu yarından başlar
  assert.match(ics, /DTSTART:20261129T200000/);
  assert.match(ics, /RRULE:FREQ=DAILY/); assert.match(ics, /TRIGGER:PT0M/);
  assert.match(ics, /SUMMARY:İlaç: Tansiyon\\, sabah \(sabah dozu\)/);  // virgül kaçışlı
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const links = googleCalendarLinks(med, NOW);
  assert.equal(links.length, 2); assert.match(links[0].url, /recur=RRULE%3AFREQ%3DDAILY/);
});

import { sharedIngredients, ingredientKeys } from '../js/cabinet.js';
test('etken madde eşleştirme: yazım farkları ve tuz adları', () => {
  assert.deepEqual(sharedIngredients('dekzametazon', 'dexamethasone'), ['deksametason']);
  assert.deepEqual(sharedIngredients('paracetamol', 'parasetamol'), ['parasetamol']);
  assert.deepEqual(sharedIngredients('metformin hcl', 'Linagliptin, Metformin hidroklorür'), ['metformin']);
  assert.deepEqual(sharedIngredients('amlodipin besilat', 'valsartan'), []);
  assert.deepEqual([...ingredientKeys('Linagliptin, Metformin hidroklorür')], ['linagliptin', 'metformin']);
});

test('tarama: dolapta aynı etken maddeli başka ilaç varsa uyarı', () => {
  const c = new Cabinet(memStore());
  const G2 = '0200000000002' + gtinCheckDigit('0200000000002');
  c.upsertMed({ gtin: G2, name: 'PAROL 500 MG 20 TB', nickname: 'Baş ağrısı ilacım', ingredient: 'parasetamol' });
  const ev = evaluateScan(parseGs1(`(01)${G1}(17)281231`, { now: NOW }), { name: 'MINOSET 500 MG 30 TABLET', ingredient: 'paracetamol' }, c, NOW);
  assert.ok(ev.flags.sameIngredient); assert.equal(ev.level, 'warning');
  assert.match(ev.speech, /Dikkat\. Bu ilaç, dolabındaki Baş ağrısı ilacım ile aynı etken maddeyi içeriyor: paracetamol\./);
  const ok = evaluateScan(parseGs1(`(01)${G1}(17)281231`, { now: NOW }), { name: 'X 5 MG 30 TABLET', ingredient: 'amlodipin besilat' }, c, NOW);
  assert.ok(!ok.flags.sameIngredient); assert.match(ok.speech, /Etken madde: amlodipin besilat\./);
});

test('gerçek liste adlarında kutu adedi', () => {
  assert.equal(packCount('TAGLİN 50 MG TABLET, 180 ADET'), 180);
  assert.equal(packCount('Lernipin 10 mg Film Kaplı Tablet (30 adet)'), 30);
  assert.equal(packCount('DESRINAL 2.5 MG/5ML 150 ML SURUP'), null);
});

import { planSpeech, adherenceText } from '../js/cabinet.js';
test('bugünkü plan: alındı, zamanı geldi, gelecek, kaçırıldı', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'AMLODIPIN 5 MG 30 TB', nickname: 'Tansiyon ilacım', times: ['08:00', '13:00', '20:00'] });
  c.get(G1).createdAt = new Date(2026, 10, 20).getTime();
  c.recordDose(G1, null, new Date(2026, 10, 29, 8, 5).getTime());
  // Öğle dozunun penceresi akşam dozunun penceresi açılınca (18:00) kapanır
  const plan = c.todayPlan(new Date(2026, 10, 29, 18, 30));
  assert.deepEqual(plan.map((x) => x.status), ['alindi', 'kacirildi', 'zamani']);
  assert.deepEqual(c.todayPlan(new Date(2026, 10, 29, 12, 30)).map((x) => x.status), ['alindi', 'zamani', 'gelecek']);
  const sp = planSpeech(plan);
  assert.match(sp, /^Bugün 3 doz var, 1 tanesi kaldı\. Sabah 08:00, Tansiyon ilacım: alındı, saat 8:05\. Öğle 13:00, Tansiyon ilacım: alınmadı\./);
});

test('7 günlük doz uyumu', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'METFORMIN 1000 MG 60 FTB', times: ['08:00', '20:00'] });
  c.get(G1).createdAt = new Date(2026, 10, 1).getTime();
  // 23-29 Kasım: 29'u 21:00 itibarıyla 14 doz; 26 akşamı hariç hepsi alındı
  for (let d = 23; d <= 29; d++) for (const h of [8, 20]) if (!(d === 26 && h === 20)) c.recordDose(G1, null, new Date(2026, 10, d, h, 10).getTime());
  const rep = c.adherence(new Date(2026, 10, 29, 21, 0));
  assert.equal(rep.planned, 14); assert.equal(rep.taken, 13);
  assert.match(adherenceText(rep), /Son 7 günde 14 dozdan 13 tanesi alındı, yüzde 93\./);
  assert.match(adherenceText(rep), /Alınmayan: 26 Kasım akşam\./);
  // Dolaba yeni eklenen ilaç, eklenmeden önceki günler için cezalandırılmaz
  c.get(G1).createdAt = new Date(2026, 10, 29, 7, 0).getTime();
  assert.equal(c.adherence(new Date(2026, 10, 29, 21, 0)).planned, 2);
});

test('açıldıktan sonraki kullanım süresi', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: G1, name: 'X %0,5 GOZ DAMLASI 5 ML', paoDays: 28 });
  const p = parseGs1(`(01)${G1}(21)D1(17)281231`, { now: NOW });
  c.addBox(G1, p);
  let ev = evaluateScan(p, null, c, NOW);
  assert.ok(ev.flags.canOpen);
  c.setBoxOpened(G1, 'D1', new Date(2026, 9, 20).getTime());       // 20 Ekim'de açıldı -> 17 Kasım'da doldu
  ev = evaluateScan(p, null, c, NOW);
  assert.ok(ev.flags.paoExpired); assert.equal(ev.level, 'danger');
  assert.match(ev.speech, /^Dikkat\. Bu kutu 20 Ekim tarihinde açılmış\. Açıldıktan sonra 28 gün kullanılabilir, süresi 11 gün önce doldu\./);
  assert.equal(c.expiringBoxes(NOW)[0].reason, 'acilis');
});

test('sahip: konuşmada söylenir; farklı kişilerin ilaçları etken madde çakışması sayılmaz', () => {
  const c = new Cabinet(memStore());
  const G2 = '0200000000002' + gtinCheckDigit('0200000000002');
  c.upsertMed({ gtin: G2, name: 'PAROL 500 MG 20 TB', owner: 'Annem', ingredient: 'parasetamol' });
  c.upsertMed({ gtin: G1, name: 'MINOSET 500 MG 30 TABLET', owner: 'Babam', ingredient: 'paracetamol' });
  const ev = evaluateScan(parseGs1(`(01)${G1}(17)281231`, { now: NOW }), null, c, NOW);
  assert.match(ev.speech, /Minoset 500 miligram 30 tablet\. Bu ilaç Babam için\./);
  assert.ok(!ev.flags.sameIngredient);
  c.upsertMed({ gtin: G1, name: 'MINOSET 500 MG 30 TABLET', owner: 'Annem', ingredient: 'paracetamol' });
  assert.ok(evaluateScan(parseGs1(`(01)${G1}(17)281231`, { now: NOW }), null, c, NOW).flags.sameIngredient);
});

// ---------- konuşma katmanı ----------
import { Speaker } from '../js/speak.js';
test('kesilen cümle "bitti" olayını tetiklemez, yalnızca sonuncusu tetikler', async () => {
  const region = () => ({ textContent: '' });
  const sp = new Speaker({ liveAssertive: region(), livePolite: region(), status: region() });
  sp.mode = 'ekranokuyucu';
  let ends = 0;
  sp.onend = () => { ends++; };
  sp.say('birinci cümle', 'high');
  sp.say('ikinci', 'high');
  sp.say('yönlendirme', 'low');
  await new Promise((r) => setTimeout(r, 1300));
  assert.equal(ends, 1);
  sp.say('üçüncü', 'high');
  sp.stop();
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(ends, 1, 'durdurulan konuşma bitti saymaz');
});

test('kendi sesi "ses çıkışı kapalı" derse söz kaybolmaz: telefona düşer, sıradaki cümleyle; kendi sesi kapanmaz', async () => {
  const region = () => ({ textContent: '' });
  const yuksek = region();
  // Sahte kendi sesi: çağrıları toplar, sonucu test verir
  const kendi = { hazir: true, calisiyor: false, cagri: [], ac() {}, sus() { this.calisiyor = false; },
    konus(m, o, cb) { this.calisiyor = true; this.cagri.push({ m, cb }); } };
  const sp = new Speaker({ liveAssertive: yuksek, livePolite: region(), status: region(), kendi });
  let ends = 0; sp.onend = () => { ends++; };
  sp.say('Parol. Son kullanma tarihi Mart 2027.', 'high');
  sp.say('Kutunun yazısında da aynı tarih var.', 'normal');          // sırada bekler
  assert.equal(kendi.cagri.length, 1);
  kendi.calisiyor = false; kendi.cagri[0].cb.hata('cikis');
  await new Promise((r) => setTimeout(r, 120));
  // Bu ortamda telefonun sesi yok: söz ekran okuyucu bölgesine düşer (telefonda speechSynthesis söyler)
  assert.equal(yuksek.textContent, 'Parol. Son kullanma tarihi Mart 2027. Kutunun yazısında da aynı tarih var.');
  assert.equal(sp.busy, false, 'sırada bekleyen kalmaz');
  await new Promise((r) => setTimeout(r, 5200));
  assert.equal(ends, 1, 'telefona düşen söz bitince "bitti" bir kez tetiklenir');
  // Çıkışın kapalı olması modelin hatası sayılmaz: kaç kez olursa olsun kendi sesi açık kalır
  for (let i = 0; i < 4; i++) { sp.say(`deneme ${i}`, 'high'); kendi.calisiyor = false; kendi.cagri.at(-1).cb.hata('cikis'); }
  assert.equal(sp.kendiAcik, true);
  await new Promise((r) => setTimeout(r, 120));
  // Kesilmiş bir söz sonradan hata verirse telefona düşmez (yeni söz eskisinin üstüne okunmasın)
  sp.say('eski söz', 'high'); const eski = kendi.cagri.at(-1);
  sp.say('yeni söz', 'high');
  yuksek.textContent = ''; eski.cb.hata('cikis');
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(yuksek.textContent, '', 'kesilen söz geri gelmez');
  // Modelin kendi hatası üst üste üç kez olursa bu oturumda telefonun sesine geçilir
  for (let i = 0; i < 3; i++) { sp.say(`hata ${i}`, 'high'); if (!sp.kendiKonusur) break; kendi.calisiyor = false; kendi.cagri.at(-1).cb.hata('model'); }
  assert.equal(sp.kendiAcik, false);
});

test('telefona düşen söz yeniden denenirken kendi sesine geri dönmez (kapalı çıkışta sonsuz döngü olmaz)', async () => {
  // Sahte telefon sesi: her cümleyi 10 ms'de "bitti" sayar; uygulama bunu "ilk cümle yutuldu" diye bir kez yeniden dener
  const soylenen = [];
  const eskiS = globalThis.speechSynthesis, eskiU = globalThis.SpeechSynthesisUtterance;
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.speechSynthesis = { speaking: false, pending: false, getVoices: () => [], cancel() {},
    speak(u) { if (u.partIndex === 0) soylenen.push(u.fullText); setTimeout(() => u.onend?.({}), 10); } };
  try {
    const region = () => ({ textContent: '' });
    const kendi = { hazir: true, calisiyor: false, cagri: [], ac() {}, sus() { this.calisiyor = false; },
      konus(m, o, cb) { this.calisiyor = true; this.cagri.push({ m, cb }); } };
    const sp = new Speaker({ liveAssertive: region(), livePolite: region(), status: region(), kendi });
    sp.say('Parol 500 miligram. Son kullanma tarihi Mart 2027.', 'high');
    kendi.calisiyor = false; kendi.cagri[0].cb.hata('cikis');
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(kendi.cagri.length, 1, 'kendi sesi bir kez denendi, yeniden denemeler ona dönmedi');
    assert.equal(soylenen.length, 2, 'telefonun sesi bir kez söyledi, bir kez yeniden denedi');
  } finally {
    if (eskiS === undefined) delete globalThis.speechSynthesis; else globalThis.speechSynthesis = eskiS;
    if (eskiU === undefined) delete globalThis.SpeechSynthesisUtterance; else globalThis.SpeechSynthesisUtterance = eskiU;
  }
});

import { speakableIngredient } from '../js/tr.js';
test('etken madde kısaltmaları sesli okunacak hale gelir', () => {
  assert.equal(speakableIngredient('nebivolol hcl'), 'nebivolol hidroklorür');
  assert.equal(speakableIngredient('dekstrometorfan HBr + guaifenesin'), 'dekstrometorfan hidrobromür ve guaifenesin');
  assert.equal(speakableIngredient('amlodipin besilat'), 'amlodipin besilat');
});

test('cümlelere bölme hiçbir harfi kaybetmez, ondalık sayıyı bölmez', () => {
  const t = 'Dikkat. Bu kutunun son kullanma tarihi geçmiş. Kullanma. Saat 14:50. Doz 2.5 ml şurup. Etken madde: parasetamol';
  const parts = Speaker.sentences(t);
  assert.equal(parts.join(' '), t);
  assert.equal(parts[0], 'Dikkat.');
  assert.ok(parts.some((p) => p.includes('2.5 ml')));
});
test('Türkçe sesler kaliteye göre sıralanır', () => {
  const vs = [{ name: 'Yelda', lang: 'tr-TR', localService: true }, { name: 'Yelda (Gelişmiş)', lang: 'tr-TR', localService: true },
    { name: 'Microsoft Emel Online (Natural)', lang: 'tr-TR', localService: false }, { name: 'Samantha', lang: 'en-US' }];
  assert.deepEqual(Speaker.turkishVoices(vs).map((v) => v.name), ['Microsoft Emel Online (Natural)', 'Yelda (Gelişmiş)', 'Yelda']);
});

// ---------- görüntü kalitesi ----------
import { execFileSync as _exec } from 'node:child_process';
import fs from 'node:fs';
import { measureQuality, qualityRoi, glareRoi, QualityMonitor, QUALITY_TEXT } from '../js/quality.js';
import { QUALITY } from '../js/quality-config.js';
import { analyzeFrame as _analyze } from '../js/guidance.js';
const _gray = (f) => {
  const b = _exec('python3', ['-c', 'from PIL import Image;import sys;im=Image.open(sys.argv[1]).convert("L");im=im.resize((320,round(im.height*320/im.width)),Image.BILINEAR);sys.stdout.buffer.write(im.width.to_bytes(4,"little")+im.tobytes())', f]);
  const w = b.readUInt32LE(0); const g = new Uint8Array(b.subarray(4));
  return { gray: g, w, h: g.length / w };
};
const _measure = (f) => {
  const { gray, w, h } = _gray(f);
  const a = _analyze(gray, w, h);
  return measureQuality(gray, w, h, qualityRoi(a.candidate, w, h), glareRoi(a.candidate, w, h));
};
const _feed = (m, n, mon = new QualityMonitor()) => { for (let i = 0; i < n; i++) mon.update(m); return mon; };

test('kalite: sentetik görüntülerde karanlık, parlama ve bulanıklık ayrı ayrı tanınır', () => {
  const K = 'test/fixtures/kalite/';
  const cases = [
    ['b0-bulanik-0.png', []], ['b2-bulanik-0.png', []], ['b0-karanlik-1.png', []], ['b0-parlama-0.png', []],
    ['b0-bulanik-6.png', ['bulanik']], ['b2-bulanik-5.png', ['bulanik']],
    ['b0-karanlik-0.05.png', ['karanlik']], ['b0-parlama-0.5.png', ['parlama']],
  ];
  for (const [f, want] of cases) assert.deepEqual(_feed(_measure(K + f), 10).active, want, f);
});

test('kalite: gerçekçi sahnelerde yanlış alarm yok (karekodsuz yazılı yüzey dahil)', () => {
  const truth = JSON.parse(fs.readFileSync('test/fixtures/scenes/truth.json'));
  for (const t of truth) assert.deepEqual(_feed(_measure(`test/fixtures/scenes/${t.file}`), 10).active, [], t.file);
});

test('kalite: histerezis titremeyi önler, art arda kare sayısı tutmadan durum değişmez', () => {
  const ok = { brightness: 0.6, lapNorm: 2, std: 60, glare: 0 };
  const dark = { ...ok, brightness: QUALITY.dark.enter - 0.02 };
  const between = { ...ok, brightness: (QUALITY.dark.enter + QUALITY.dark.exit) / 2 };   // iki eşiğin arası
  const mon = new QualityMonitor();
  _feed(dark, QUALITY.enterFrames - 1, mon);
  assert.deepEqual(mon.active, [], 'giriş için yeterli kare yok');
  mon.update(dark);
  assert.deepEqual(mon.active, ['karanlik']);
  _feed(between, 50, mon);
  assert.deepEqual(mon.active, ['karanlik'], 'eşikler arasında kalınca durum korunur');
  // tek iyi karede kalkmaz; iyi kare dizisi kötü kareyle bölünürse sayaç sıfırlanır
  _feed(ok, QUALITY.exitFrames - 1, mon); mon.update(dark); _feed(ok, QUALITY.exitFrames - 1, mon);
  assert.deepEqual(mon.active, ['karanlik']);
  mon.update(ok);
  assert.deepEqual(mon.active, []);
});

test('kalite: iki uyarı arasında en az 4 sn, aynı uyarı 10 sn içinde tekrarlanmaz, öncelik sırası', () => {
  assert.ok(QUALITY.minGapMs >= 4000);
  const mon = _feed({ brightness: 0.6, lapNorm: 0.01, std: 60, glare: 0.5 }, 10);
  assert.deepEqual(mon.active, ['parlama', 'bulanik']);
  assert.equal(mon.due(0), 'parlama');
  mon.said('parlama', 0);
  assert.equal(mon.due(QUALITY.minGapMs - 1), null);
  assert.equal(mon.due(QUALITY.minGapMs), null, 'aynı uyarı repeatMs dolmadan gelmez');
  _feed({ brightness: 0.6, lapNorm: 0.01, std: 60, glare: 0 }, QUALITY.exitFrames, mon);
  assert.equal(mon.due(QUALITY.minGapMs), 'bulanik');
  assert.ok(Object.values(QUALITY_TEXT).every((t) => !t.includes('!')), 'sakin dil: ünlem yok');
});

test('kalite: düz yüzeyde ya da karanlıkta bulanıklık kararı verilmez', () => {
  assert.deepEqual(_feed({ brightness: 0.6, lapNorm: 0.01, std: 3, glare: 0 }, 20).active, []);
  assert.deepEqual(_feed({ brightness: 0.05, lapNorm: 0.01, std: 30, glare: 0 }, 20).active, ['karanlik']);
});

// ---------- performans ölçümü ----------
test('performans: varsayılanlar ölçümden sonra değişmedi, ölçüm raporu doğru hesaplanır', async () => {
  const hadDoc = 'document' in globalThis;
  globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };
  const { Scanner, PERF_DEFAULTS } = await import('../js/scanner.js');
  if (!hadDoc) after(() => { delete globalThis.document; });   // sonraki testler tarayıcı sanmasın
  assert.deepEqual(PERF_DEFAULTS, { fullMaxW: 1600, fullEvery: 2 }, 'docs/performans.md: hiçbir seçenek okuma süresini güvenilir biçimde kısaltmadı');
  const sc = new Scanner({ settings: { perf: { fullEvery: 4 } }, sound: {}, speaker: {} });
  assert.equal(sc.perf.fullEvery, 4, 'geliştirici ayarı varsayılanı ezer');
  const now = performance.now();
  // 11 adım, 100 ms arayla: 10 kare/sn; süreler 1..11 ms
  for (let i = 0; i <= 10; i++) sc.dev.steps.push({ t: now - 1000 + i * 100, ms: i + 1 });
  for (let i = 0; i <= 4; i++) sc.dev.decodes.push({ t: now - 1000 + i * 250, ms: 20 + i, round: 30 + i });
  sc.dev.steps.push({ t: now - 60000, ms: 999 });      // pencerenin dışında: sayılmaz
  const r = sc.perfReport(5000);
  assert.equal(r.analysisFps, 10);
  assert.equal(r.stepP50, 6);
  assert.equal(r.stepP95, 11);
  assert.equal(r.decodeFps, 4);
  assert.equal(r.decodeP50, 22);
});

// ---------- TİTCK listesi güncelleme ve service worker sürümü ----------
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
const _py = (args, opts = {}) => {
  try { return { code: 0, out: _exec('python3', args, { encoding: 'utf8', ...opts }) }; }
  catch (e) { return { code: e.status, out: (e.stdout || '') + (e.stderr || '') }; }
};
const FIXTURE = 'test/fixtures/titck_gercek_bicim_27.11.2026.xlsx';

test('TİTCK sayfasından en yeni liste bağlantısı seçilir', () => {
  const html = '<a href="https://titck.gov.tr/storage/Archive/2026/dynamicModulesAttachment/RuhsatlBeeriTbbirnlerListesi20.11.2026_a.xlsx">XLSX</a>'
    + '<a href="https://titck.gov.tr/storage/Archive/2026/dynamicModulesAttachment/RuhsatlBeeriTbbirnlerListesi27.11.2026_b.xlsx">XLSX</a>'
    + '<a href="https://titck.gov.tr/storage/Archive/2025/dynamicModulesAttachment/RuhsatlBeeriTbbirnlerListesi31.12.2025_c.xlsx">XLSX</a>'
    + '<a href="/storage/x/Fiyat_Listesi_01.12.2026.pdf">PDF</a>';
  const r = _py(['-c', 'import sys; sys.path.insert(0,"tools"); from titck_guncelle import find_latest_url; print(find_latest_url(sys.argv[1]))', html]);
  assert.match(r.out.trim(), /27\.11\.2026_b\.xlsx$/);
});

test('TİTCK listesi: doğrulama geçerse yazılır ve sürümlenir, aynı sürüm yeniden yazılmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'titck-'));
  const r = _py(['tools/titck_guncelle.py', '--kaynak', FIXTURE, '--cikti', dir, '--en-az', '50']);
  assert.equal(r.code, 0, r.out);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'ilaclar-surum.json')));
  const body = fs.readFileSync(path.join(dir, 'ilaclar.json'));
  assert.equal(meta.version, '2026-11-27');
  assert.equal(meta.count, 60);
  assert.equal(meta.sha256, crypto.createHash('sha256').update(body).digest('hex'), 'özet dosyanın kendisiyle tutuyor');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'liste-gecmisi.json'))).length, 1);
  const again = _py(['tools/titck_guncelle.py', '--kaynak', FIXTURE, '--cikti', dir, '--en-az', '50']);
  assert.equal(again.code, 0); assert.match(again.out, /Değişiklik yok/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'liste-gecmisi.json'))).length, 1);
});

test('TİTCK listesi: doğrulama geçmezse hiçbir dosya değişmez, rapor yazılır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'titck-'));
  const before = JSON.stringify({ version: '2026-11-20', count: 1000, sha256: 'x' });
  const cases = [
    [{ version: '2026-11-20', count: 1000 }, /önceki sürüme göre çok değişti/],      // 1000 -> 60
    [{ version: '2027-01-01', count: 60 }, /önceki sürümden eski/],
  ];
  for (const [prev, re] of cases) {
    fs.writeFileSync(path.join(dir, 'ilaclar-surum.json'), JSON.stringify(prev));
    const rapor = path.join(dir, 'rapor.md');
    const r = _py(['tools/titck_guncelle.py', '--kaynak', FIXTURE, '--cikti', dir, '--en-az', '50', '--rapor', rapor]);
    assert.equal(r.code, 2, r.out);
    assert.match(fs.readFileSync(rapor, 'utf8'), re);
    assert.ok(!fs.existsSync(path.join(dir, 'ilaclar.json')), 'liste yazılmadı');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'ilaclar-surum.json'))), prev, 'sürüm dosyası değişmedi');
  }
  // Çok az ilaç (eşik varsayılan 15000) ve okunamayan dosya
  fs.rmSync(path.join(dir, 'ilaclar-surum.json'));
  assert.equal(_py(['tools/titck_guncelle.py', '--kaynak', FIXTURE, '--cikti', dir]).code, 2);
  const bad = path.join(dir, 'bozuk.xlsx'); fs.writeFileSync(bad, 'bu bir excel değil');
  const r = _py(['tools/titck_guncelle.py', '--kaynak', bad, '--cikti', dir]);
  assert.equal(r.code, 2); assert.match(r.out, /güncellenemedi/);
  assert.ok(!fs.existsSync(path.join(dir, 'ilaclar.json')));
  void before;
});

test('service worker sürümü önbellekteki dosyalarla güncel (damga eskiyse test kalır)', () => {
  const r = _py(['tools/sw_surum.py', '--kontrol']);
  assert.equal(r.code, 0, r.out);
  const sw = fs.readFileSync('sw.js', 'utf8');
  const v = fs.readFileSync('js/app.js', 'utf8').match(/export const VERSION = '([^']+)'/)[1];
  assert.match(sw, new RegExp(`const CACHE = 'ilacses-v${v.replace(/\./g, '\\.')}-[0-9a-f]{8}'`));
  assert.ok(!/skipWaiting\(\)\)/.test(sw.split("addEventListener('install'")[1].split('});')[0]), 'kurulumda kendiliğinden etkinleşmez');
});

test('iş akışı dosyası: doğrulama geçmezse yayımlamaz, issue açar', () => {
  const r = _py(['-c', `
import yaml, json
w = yaml.safe_load(open('.github/workflows/titck-liste.yml'))
on = w.get('on') or w.get(True)
steps = w['jobs']['guncelle']['steps']
by = {s.get('name'): s for s in steps}
print(json.dumps({'cron': on['schedule'][0]['cron'], 'perm': w['permissions'],
  'pub_if': by['Yayımla']['if'], 'issue_if': by['Hata bildir (issue)']['if'], 'coe': by['İndir, doğrula ve sürümle'].get('continue-on-error')}))`]);
  assert.equal(r.code, 0, r.out);
  const w = JSON.parse(r.out);
  assert.match(w.pub_if, /outcome == 'success'/); assert.match(w.pub_if, /guncellendi/);
  assert.match(w.issue_if, /outcome == 'failure'/);
  assert.equal(w.coe, true);
  assert.deepEqual(w.perm, { contents: 'write', issues: 'write' });
});

// ---------- yazıdan son kullanma tarihi (OCR yedeği) ----------
import { parseExpiryText, findDates, sameExpiry, decideOcr } from '../js/skt.js';
const W = (...t) => t.map((x) => ({ text: x, confidence: 92 }));
const iso = (r) => r && r.date.iso;

test('SKT/EXP ayrıştırıcı: Türkiye ve AB kutularındaki biçimler', () => {
  const cases = [
    ['SKT: 04/2028', '2028-04-30', 'month'], ['S.K.T. 04.2028', '2028-04-30', 'month'], ['SKT 30.04.2028', '2028-04-30', 'day'],
    ['Son Kullanma Tarihi: 15.11.2027', '2027-11-15', 'day'], ['SON KUL. TAR.: 03-2029', '2029-03-31', 'month'],
    ['EXP 2028-04', '2028-04-30', 'month'], ['EXP: 2028/04/15', '2028-04-15', 'day'], ['Exp. 04/28', '2028-04-30', 'month'],
    ['EXP NİS 2028', '2028-04-30', 'month'], ['EXP APR 2028', '2028-04-30', 'month'], ['SKT: ŞUB 2027', '2027-02-28', 'month'],
    ['skt:30.04.28', '2028-04-30', 'day'],
  ];
  for (const [text, want, prec] of cases) {
    const r = parseExpiryText(text, W(...text.split(/\s+/)));
    assert.equal(iso(r), want, text); assert.equal(r.date.precision, prec, text); assert.equal(r.label, 'exp', text);
  }
});

test('SKT ayrıştırıcı: üretim tarihi atlanır, OCR harf karışıklığı düzeltilir, geçersiz tarih alınmaz', () => {
  const t = 'ÜRT. TAR.: 01.2025\nSKT: 01.2028\nPARTİ: T2611';
  assert.equal(iso(parseExpiryText(t, W('01.2025', '01.2028'))), '2028-01-31');
  assert.equal(findDates(t).find((d) => d.date.year === 2025).label, 'mfg');
  assert.equal(iso(parseExpiryText('MFG 2025-02 EXP 2027-02', W('2025-02', '2027-02'))), '2027-02-28');
  assert.equal(iso(parseExpiryText('SKT: O4/2O28', W('O4/2O28'))), '2028-04-30', 'O harfi sıfır');
  assert.equal(parseExpiryText('SKT: 31.02.2028', W('31.02.2028')), null, '31 Şubat yok');
  assert.equal(parseExpiryText('SKT: 13/2028', W('13/2028')), null, '13. ay yok');
  assert.equal(parseExpiryText('Reçete ile satılır. 25 °C altında saklayınız.'), null);
});

test('SKT ayrıştırıcı: düşük güvende ya da belirsizlikte "low" döner', () => {
  assert.equal(parseExpiryText('SKT: 04/2028', [{ text: '04/2028', confidence: 41 }]).confidence, 'low', 'kelime güveni düşük');
  assert.equal(parseExpiryText('SKT: 04/2028').confidence, 'low', 'kelime güveni bilinmiyor');
  assert.equal(parseExpiryText('04/2028', W('04/2028')).confidence, 'low', 'etiket yok');
  assert.equal(parseExpiryText('SKT 04/2028 SKT 05/2029', W('04/2028', '05/2029')).confidence, 'low', 'iki farklı SKT');
  assert.equal(parseExpiryText('SKT 04/2028', W('04/2028')).confidence, 'high');
});

test('karekod ana kaynak: aynıysa sessiz, farklıysa uyarı, karekodsuzsa bildir, düşük güvende sessiz', () => {
  const ai = parseGs1Date('280400');                // Nisan 2028, ay sonu
  const hi = (t) => parseExpiryText(t, W(...t.split(' ')));
  assert.ok(sameExpiry(ai, hi('SKT 04/2028').date));
  assert.ok(sameExpiry(ai, hi('SKT 30.04.2028').date));
  assert.ok(!sameExpiry(parseGs1Date('280415'), hi('SKT 30.04.2028').date));
  assert.equal(decideOcr(ai, hi('SKT 04/2028')).action, 'sessiz');
  const u = decideOcr(ai, hi('SKT 05/2027'));
  assert.equal(u.action, 'uyari');
  assert.match(u.text, /Mayıs 2027/); assert.match(u.text, /kare kod ise Nisan 2028 diyor/); assert.match(u.text, /esas alıyorum/);
  const b = decideOcr(null, hi('SKT 04/2028'), new Date(2026, 11, 2));
  assert.equal(b.action, 'bildir'); assert.match(b.text, /Nisan 2028/);
  assert.match(decideOcr(null, hi('SKT 04/2025'), new Date(2026, 11, 2)).text, /süresi .* önce dolmuş/);
  assert.equal(decideOcr(ai, parseExpiryText('SKT 05/2027', [{ text: '05/2027', confidence: 30 }])).action, 'sessiz', 'düşük güvende uyarı da yok');
  assert.equal(decideOcr(null, null).action, 'sessiz');
});

test('OCR yedeği gerçek Tesseract ile: net yazı okunur, uyuşmazlık yakalanır, bulanık yazıda sessiz kalınır', async () => {
  const { createWorker } = await import('tesseract.js');
  const w = await createWorker('eng', 1, { langPath: path.resolve('vendor/tesseract/lang'), cachePath: path.join(os.tmpdir(), 'ilacses-tess'), gzip: true, logger: () => {} });
  await w.setParameters({ tessedit_pageseg_mode: '11' });
  // Uygulamadaki gibi: zxing'in bulduğu kodların üstü OCR'den önce beyazla örtülür (js/ocr.js prepare)
  const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
  const wasm = fs.readFileSync('vendor/zxing_reader.wasm');
  prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) }, fireImmediately: true });
  const read = async (f) => {
    const src = `test/fixtures/ocr/${f}.png`;
    const codes = (await readBarcodes(new Uint8Array(fs.readFileSync(src)), { formats: ['DataMatrix', 'EAN13'], tryHarder: true, textMode: 'HRI' })).map((r) => r.position);
    const masked = path.join(os.tmpdir(), `ilacses-ocr-${f}.png`);
    _exec('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw
im = Image.open(sys.argv[1]).convert('RGB'); d = ImageDraw.Draw(im)
for q in json.loads(sys.argv[3]):
    xs = [p['x'] for p in q.values()]; ys = [p['y'] for p in q.values()]
    w, h = max(xs) - min(xs), max(ys) - min(ys); m = 0.12; e = 0.1 * w
    d.rectangle([min(xs) - w * m, min(ys) - h * m - e, max(xs) + w * m, max(ys) + h * m + e], fill=(255, 255, 255))
im.save(sys.argv[2])`, src, masked, JSON.stringify(codes)]);
    const { data } = await w.recognize(masked);
    return parseExpiryText(data.text, (data.words || []).map((x) => ({ text: x.text, confidence: x.confidence })));
  };
  const ai = parseGs1Date('280430');
  try {
    const a = await read('barkod-skt');
    assert.equal(a?.date.iso, '2028-04-30'); assert.equal(a.confidence, 'high');
    assert.equal(decideOcr(null, a, new Date(2026, 11, 2)).action, 'bildir');
    const b = await read('karekod-uyusmaz');
    assert.equal(b?.date.iso, '2027-05-31');
    assert.equal(decideOcr(ai, b).action, 'uyari');
    const c = await read('karekod-bulanik-yazi');
    assert.equal(decideOcr(ai, c).action, 'sessiz', JSON.stringify(c));
  } finally { await w.terminate(); }
});

// ---------- benzer etkili ilaç (ATC 4. düzey) ----------
import { atcLevel4 } from '../js/cabinet.js';
test('ATC 4. düzey: yalnızca geçerli kodlar, tahmin yok', () => {
  assert.equal(atcLevel4('C07AB12'), 'C07AB');
  assert.equal(atcLevel4('c07ab'), 'C07AB');
  for (const bad of ['', null, 'R05X', 'B05D', 'DO3AX', 'N06AX2I', 'V03AB17, V04CG05', 'C07']) assert.equal(atcLevel4(bad), null, String(bad));
  const r = _py(['-c', 'import sys; sys.path.insert(0,"tools"); from build_db import clean_atc; print([clean_atc(x) for x in ["C01BB01\\xa0", " c07ab12 ", "DO3AX", "V03AB17, V04CG05", "R05X", "nan", None]])']);
  assert.equal(r.out.trim(), "['C01BB01', 'C07AB12', '', '', '', '', '']");
});

test('benzer etkili ilaç uyarısı: varsayılan kapalı; açıkken aynı alt grup ve farklı etken madde', () => {
  const c = new Cabinet(memStore());
  c.upsertMed({ gtin: '08699786751408', name: 'BELOC ZOK 50 MG', ingredient: 'metoprolol süksinat', atc: 'C07AB02', nickname: 'Beloc' });
  const parsed = parseGs1('(01)08699536011097(17)280430(10)T2611');
  const product = { gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET', ingredient: 'nebivolol hcl', atc: 'C07AB12' };
  const now = new Date(2026, 11, 2);
  const off = evaluateScan(parsed, product, c, now);
  assert.ok(!off.flags.similarEffect, 'ayar kapalıyken uyarı yok');
  assert.ok(!off.speech.includes('alt grupta'));
  const on = evaluateScan(parsed, product, c, now, { atcWarning: true });
  assert.ok(on.flags.similarEffect);
  assert.match(on.speech, /dolabındaki Beloc ile ilaç sınıflandırmasında aynı alt grupta\. Benzer etkili olabilirler/);
  assert.ok(on.facts.some((f) => f.label === 'Benzer etkili ilaç' && f.value.includes('ATC C07AB')));
  // Farklı alt grup: uyarı yok
  assert.ok(!evaluateScan(parsed, { ...product, atc: 'C09AA02' }, c, now, { atcWarning: true }).flags.similarEffect);
  // Geçersiz kod: uyarı yok (tahmin yok)
  assert.ok(!evaluateScan(parsed, { ...product, atc: 'C07A' }, c, now, { atcWarning: true }).flags.similarEffect);
  // Aynı etken madde zaten uyarılıyorsa ikinci uyarı yok
  c.upsertMed({ gtin: '08699786751408', name: 'BELOC ZOK 50 MG', ingredient: 'nebivolol', atc: 'C07AB12', nickname: 'Beloc' });
  const same = evaluateScan(parsed, product, c, now, { atcWarning: true });
  assert.ok(same.flags.sameIngredient && !same.flags.similarEffect);
});

test('TİTCK listesinden ATC kodu okunur ve doğrulanır', () => {
  const r = _py(['-c', `import sys, json; sys.path.insert(0,"tools"); import build_db
p, st = build_db.build_payload("${FIXTURE}"); print(json.dumps({"f": p["fields"], "st": st, "r": p["rows"][0]}))`]);
  const j = JSON.parse(r.out);
  assert.deepEqual(j.f, ['gtin', 'name', 'ingredient', 'atc']);
  assert.ok(j.st.atc_sutunu && j.st.atc_gecerli >= 55, JSON.stringify(j.st));
  assert.match(j.r[3], /^[A-Z][0-9]{2}[A-Z]{2}([0-9]{2})?$/);
});

test('eczacı raporu yayımlanan listeyle aynı sürümden üretilmiş', () => {
  const rep = fs.readFileSync('docs/eczaci-kontrol.md', 'utf8');
  const v = JSON.parse(fs.readFileSync('data/ilaclar-surum.json')).version;
  assert.match(rep, new RegExp(`listesinin ${v} sürümünden`));
  assert.match(rep, /varsayılan olarak kapalı/);
});

// ---------- güvenlik: şifreli kasa ve parolalı yedek ----------
import { IDBFactory } from 'fake-indexeddb';
import { openVault } from '../js/kasa.js';
import { encryptBackup, decryptBackup, isEncryptedBackup, PBKDF2_ITERATIONS } from '../js/yedek.js';

const OLD_CABINET = JSON.stringify({ meds: { '08699536011097': { gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET', nickname: 'Tansiyon ilacım', ingredient: 'nebivolol hcl', times: ['20:00'], boxes: { K1: { expiry: { iso: '2028-04-30' } } } } }, log: [{ gtin: '08699536011097', ts: Date.now() - 3600000 }] });
const OLD_HISTORY = JSON.stringify([{ raw: '(01)08699536011097', gtin: '08699536011097', title: 'Cromtol', level: 'ok', expiry: '2028-04-30', ts: 1764600000000 }]);
const hasBytes = (u8, text) => Buffer.from(u8).includes(Buffer.from(text));

test('kasa: eski düz kayıtlar kayıpsız taşınır, diskte düz metin kalmaz, anahtar dışarı aktarılamaz', async () => {
  const idb = new IDBFactory(), ls = memStore();
  ls.setItem('ilacses.dolap.v1', OLD_CABINET); ls.setItem('ilacses.gecmis.v1', OLD_HISTORY); ls.setItem('ilacses.ayarlar.v1', '{"mode":"ses"}');
  const v = await openVault({ storage: ls, idb });
  assert.ok(v.encrypted);
  assert.equal(v.storage.getItem('ilacses.dolap.v1'), OLD_CABINET, 'dolap birebir aynı');
  assert.equal(v.storage.getItem('ilacses.gecmis.v1'), OLD_HISTORY, 'geçmiş birebir aynı');
  assert.equal(ls.getItem('ilacses.dolap.v1'), null, 'düz metin silindi');
  assert.equal(ls.getItem('ilacses.gecmis.v1'), null);
  assert.equal(ls.getItem('ilacses.ayarlar.v1'), '{"mode":"ses"}', 'ayarlar şifrelenmez, yerinde');
  const rec = await v.raw('ilacses.dolap.v1');
  assert.ok(rec.ct instanceof Uint8Array && rec.iv.length === 12);
  assert.ok(!hasBytes(rec.ct, 'CROMTOL') && !hasBytes(rec.ct, 'nebivolol'), 'şifreli veride ilaç adı yok');
  const key = await v.raw('__anahtar');
  assert.equal(key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', key));
  // Yaz, kapat, yeniden aç: aynı veri
  const c = new Cabinet(v.storage);
  c.upsertMed({ gtin: '08699786030107', name: 'BELOC DURULES 200 MG', ingredient: 'metoprolol tartarat' });
  await v.flush();
  const v2 = await openVault({ storage: ls, idb });
  const c2 = new Cabinet(v2.storage);
  assert.equal(c2.get('08699536011097').nickname, 'Tansiyon ilacım');
  assert.equal(c2.get('08699786030107').ingredient, 'metoprolol tartarat');
  assert.equal(c2.state.log.length, 1);
});

test('kasa: taşıma doğrulanamazsa düz metin silinmez; çözülemeyen kayıt kenara alınır', async () => {
  const idb = new IDBFactory(), ls = memStore();
  ls.setItem('ilacses.dolap.v1', OLD_CABINET);
  // Geri okunan veri farklı çıkarsa (bozuk depolama benzetimi) taşıma yapılmamalı
  const lying = { ...crypto.subtle, generateKey: (...a) => crypto.subtle.generateKey(...a), encrypt: (...a) => crypto.subtle.encrypt(...a),
    decrypt: async (...a) => new TextEncoder().encode('başka bir şey').buffer };
  const v = await openVault({ storage: ls, idb, subtle: lying });
  assert.equal(v.encrypted, false);
  assert.equal(ls.getItem('ilacses.dolap.v1'), OLD_CABINET, 'düz metin yerinde');
  assert.equal(v.storage.getItem('ilacses.dolap.v1'), OLD_CABINET, 'uygulama veriyi görüyor');
  // Gerçek şifrelemeyle tekrar: bu kez taşınır
  const ok = await openVault({ storage: ls, idb });
  assert.ok(ok.encrypted); assert.equal(ok.storage.getItem('ilacses.dolap.v1'), OLD_CABINET);
  // Kayıt bozulursa: açılış çökmez, kayıt silinmez kenara alınır
  const idb2 = new IDBFactory(), ls2 = memStore();
  ls2.setItem('ilacses.dolap.v1', OLD_CABINET);
  const v3 = await openVault({ storage: ls2, idb: idb2 });
  const rec = await v3.raw('ilacses.dolap.v1'); rec.ct[0] ^= 0xff;
  await new Promise((res) => { const r = idb2.open('ilacses-kasa', 1); r.onsuccess = () => { const t = r.result.transaction('kayit', 'readwrite'); t.objectStore('kayit').put(rec, 'ilacses.dolap.v1'); t.oncomplete = res; }; });
  const v4 = await openVault({ storage: ls2, idb: idb2 });
  assert.equal(v4.storage.getItem('ilacses.dolap.v1'), null);
  const keys = await new Promise((res) => { const r = idb2.open('ilacses-kasa', 1); r.onsuccess = () => { const q = r.result.transaction('kayit').objectStore('kayit').getAllKeys(); q.onsuccess = () => res(q.result); }; });
  assert.ok(keys.some((k) => String(k).startsWith('bozuk:ilacses.dolap.v1')), 'bozuk kayıt kenarda');
});

test('kasa: IndexedDB ya da WebCrypto yoksa eski davranış (düz localStorage), veri kaybı yok', async () => {
  const ls = memStore(); ls.setItem('ilacses.dolap.v1', OLD_CABINET);
  const v = await openVault({ storage: ls, idb: null });
  assert.equal(v.encrypted, false);
  assert.equal(v.storage.getItem('ilacses.dolap.v1'), OLD_CABINET);
});

test('parolalı yedek: doğru parolayla açılır, yanlışta açık hata, kısa parola reddedilir, dosyada düz metin yok', async () => {
  const c = new Cabinet(memStore()); c.importJson(OLD_CABINET);
  const plain = c.exportJson();
  const enc = await encryptBackup(plain, 'doğru-parola-1');
  const j = JSON.parse(enc);
  assert.equal(j.kdf.tekrar, PBKDF2_ITERATIONS); assert.equal(PBKDF2_ITERATIONS, 600000);
  assert.ok(isEncryptedBackup(enc) && !isEncryptedBackup(plain));
  assert.ok(!enc.includes('CROMTOL') && !enc.includes('nebivolol') && !enc.includes('Tansiyon'), 'yedek dosyasında düz metin yok');
  assert.equal(await decryptBackup(enc, 'doğru-parola-1'), plain);
  await assert.rejects(decryptBackup(enc, 'yanlış-parola'), /Parola yanlış/);
  await assert.rejects(encryptBackup(plain, 'kısa'), /en az 8/);
  // Bozulmuş dosya
  const bad = JSON.parse(enc); bad.veri = bad.veri.slice(0, -8) + 'AAAAAAA='; 
  await assert.rejects(decryptBackup(JSON.stringify(bad), 'doğru-parola-1'), /bozulmuş/);
  // Eski parolasız yedek hâlâ açılır
  const c2 = new Cabinet(memStore()); c2.importJson(plain);
  assert.equal(c2.get('08699536011097').nickname, 'Tansiyon ilacım');
});

// ---------- ne ilacı: ATC'ye göre ilaç grubu ----------
import { drugGroup, ATC_LEVEL2 } from '../js/atc-gruplari.js';
test('ilaç grubu: sade adlar, yaygın gruplarda 3. düzey, geçersiz kodda sessiz', () => {
  assert.equal(drugGroup('N02BE01'), 'ağrı kesici ve ateş düşürücü');      // parasetamol
  assert.equal(drugGroup('C07AB12'), 'kalp ve tansiyon ilacı, beta engelleyici');
  assert.equal(drugGroup('J01CA04'), 'antibiyotik, penisilin grubu');
  assert.equal(drugGroup('J01FA10'), 'antibiyotik');
  assert.equal(drugGroup('A10BA02'), 'şeker düşürücü ilaç');
  assert.equal(drugGroup('C10AA05'), 'kolesterol ilacı');
  assert.equal(drugGroup('C07AB'), 'kalp ve tansiyon ilacı, beta engelleyici', '4. düzey kod da olur');
  for (const bad of ['', null, 'DO3AX', 'V03AB17, V04CG05', 'Z99AA01']) assert.equal(drugGroup(bad), null, String(bad));
  assert.ok(Object.values(ATC_LEVEL2).every((t) => t === t.toLocaleLowerCase('tr-TR') || /KOAH|Parkinson/.test(t)), 'küçük harf, cümle içinde okunur');
});

test('listedeki ATC kodlu her ilacın bir grup adı var', () => {
  const d = JSON.parse(fs.readFileSync('data/ilaclar.json'));
  const missing = d.rows.filter((r) => r[3] && !drugGroup(r[3])).map((r) => r[3]);
  assert.deepEqual([...new Set(missing)], []);
});

test('sonuçta ilacın adından hemen sonra ne ilacı olduğu söylenir', () => {
  const parsed = parseGs1('(01)08699536011097(17)280430(10)T2611');
  const ev = evaluateScan(parsed, { gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET', ingredient: 'nebivolol hcl', atc: 'C07AB12' }, new Cabinet(memStore()), new Date(2026, 11, 5));
  assert.match(ev.speech, /^Cromtol 5 miligram tablet, 28 tablet\. İlaç grubu: kalp ve tansiyon ilacı, beta engelleyici\. Etken madde/);
  assert.equal(ev.facts[0].label, 'Ne ilacı');
  const none = evaluateScan(parsed, { gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET', ingredient: 'nebivolol hcl', atc: '' }, new Cabinet(memStore()), new Date(2026, 11, 5));
  assert.ok(!none.speech.includes('İlaç grubu'), 'kod yoksa uydurma yok');
});

// --- Uygulamanın kendi sesi: okunuş ve fonemler ---
import { okunus, sayiYazi, yabanciOku, yabanciMi, sozlukYukle } from '../js/ses/okunus.js';
import { kelimeFonem, cumleFonem, kimlikler, cumleler } from '../js/ses/fonem.js';

test('sayılar Türkçe yazıya döner', () => {
  assert.equal(sayiYazi(0), 'sıfır');
  assert.equal(sayiYazi(28), 'yirmi sekiz');
  assert.equal(sayiYazi(100), 'yüz');
  assert.equal(sayiYazi(1000), 'bin');
  assert.equal(sayiYazi(2028), 'iki bin yirmi sekiz');
  assert.equal(sayiYazi(23041), 'yirmi üç bin kırk bir');
  assert.equal(sayiYazi(1500000), 'bir milyon beş yüz bin');
});

test('okunuş: saat, ondalık, binlik, yüzde, kısaltma', () => {
  assert.equal(okunus('saat 20:00'), 'saat yirmi');
  assert.equal(okunus('saat 20:04.'), 'saat yirmi sıfır dört.');
  assert.equal(okunus('2,5 mililitre'), 'iki virgül beş mililitre');
  assert.equal(okunus('0,05'), 'sıfır virgül sıfır beş');
  assert.equal(okunus('23.041 ilaç'), 'yirmi üç bin kırk bir ilaç');
  assert.equal(okunus('%5 dekstroz'), 'yüzde beş dekstroz');
  assert.equal(okunus('TİTCK listesi'), 'te i te ce ka listesi');
  assert.equal(okunus('Alınca "Aldım" düğmesine bas.'), 'Alınca Aldım düğmesine bas.');
  assert.equal(okunus('WhatsApp açılıyor.'), 'vatsap açılıyor.');
});

test('fonemler: Türkçe ses kuralları', () => {
  const f = (w) => kelimeFonem(w).join('');
  assert.equal(f('tablet'), 'tablˈɛt');                 // kapalı hecede e -> ɛ, son hece vurgulu
  assert.equal(f('kalem'), 'kalˈæm');                   // l/m/n önünde e -> æ
  assert.equal(f('ilacı'), 'iladʒˈɯ');                  // "ilaç" kökünde l ince (AYAR.inceL), c -> dʒ
  assert.equal(f('kalın'), 'kaɫˈɯn');                   // art ünlü yanında kalın l
  assert.equal(f('ağrı'), 'aːɾˈɯ');                    // ğ önceki ünlüyü uzatır, ünlüler arası ɾ
  assert.equal(f('değil'), 'dˈejɪl');                   // ince ünlüden sonra ğ -> j; vurgu ilk hecede
  assert.equal(f('gece'), 'ɟedʒˈɛ');                     // ince ünlü önünde g -> ɟ
  assert.equal(f('dikkat'), 'dikːˈat');                   // ikiz k uzatma işaretiyle (bu seste; ilk sürümde iki k idi)
  assert.equal(f('madde'), 'madːˈɛ');                    // öteki ikiz patlamalılar uzar
  assert.equal(f('kullanma'), 'kʊɫɫˈanma');              // -ma eki vurgusuz
  assert.equal(f('sodyum'), 'sˈɔdjʊm');                  // -yum: vurgu önceki hecede
  assert.equal(f('ve'), 'vɛ');                           // vurgusuz bağlaç
  assert.equal(cumleFonem('Kamera açık.').join(''), 'kameɾˈa atʃˈɯk.');
  // İki nokta ve noktalı virgül modelin tanımadığı işaretler: virgül olarak gider
  assert.ok(!cumleFonem('Doz: akşam dozu; alınmadı.').some((p) => p === ':' || p === ';'));
  assert.equal(cumleFonem('Etken madde: parasetamol.').filter((p) => p === ',').length, 1);
});

test('fonem kimlikleri Piper biçiminde: ^ _ f _ ... $', () => {
  const map = { '^': [1], '_': [0], '$': [2], a: [14], ' ': [3], 'ˈ': [120] };
  assert.deepEqual(kimlikler(['ˈ', 'a', ' ', 'a', '?'], map), [1, 0, 120, 0, 14, 0, 3, 0, 14, 0, 2]);
  assert.deepEqual(cumleler('Bir. İki! Üç?'), ['Bir.', 'İki!', 'Üç?']);
});

test('ses modeli fonem tablosu, fonem çeviricinin ürettiği her sembolü içerir', () => {
  const map = JSON.parse(fs.readFileSync(new URL('../vendor/ses/tr-dfki2.json', import.meta.url))).phoneme_id_map;
  const ornek = 'Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet. İlaç grubu: kalp ve tansiyon ilacı, beta engelleyici. Görüntü bulanık; ışığı aç! Değil mi? Öğle, yoğurt, rüzgâr, şeker, çocuk, gölge, jilet, xanax.';
  const eksik = [...new Set(cumleFonem(okunus(ornek)))].filter((p) => !(p in map));
  assert.deepEqual(eksik, []);
});

test('yabancı ilaç adları Türkçe okunuşla yazılır', () => {
  const y = (w) => yabanciOku(w);
  assert.equal(y('amoxicillin'), 'amoksisilin');
  assert.equal(y('calcium'), 'kalsiyum');
  assert.equal(y('nicotine'), 'nikotin');
  assert.equal(y('ceftriaxone'), 'seftriakson');
  assert.equal(y('acetylcysteine'), 'asetilsistein');
  assert.equal(y('phenolphthalein'), 'fenolftalein');
  assert.equal(y('Cromtol'), 'kromtol');
  assert.equal(y('Euthyrox'), 'eutiroks');
  assert.equal(y('balance'), 'balans');
  assert.equal(y('mililitre'), 'mililitre');          // iki ünsüzden sonraki e okunur
  assert.ok(yabanciMi('clarithromycin') && yabanciMi('lipanthyl') && !yabanciMi('kesici') && !yabanciMi('ilacı'));
  assert.equal(okunus('WhatsApp ve Google Takvim'), 'vatsap ve gugıl Takvim');
});

test('ilaç okunuş sözlüğü: Türkçe harfsiz yazımlar ve yabancı adlar; Türkçe kelimelere dokunmaz', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../data/ses-sozluk.json', import.meta.url)));
  assert.equal(d.icin, 'için'); assert.equal(d.cozelti, 'çözelti'); assert.equal(d.kapsul, 'kapsül');
  assert.equal(d.coraspin, 'koraspin'); assert.equal(d.amoxicillin, 'amoksisilin');
  for (const w of ['cerrahi', 'cilt', 'kesici', 'tablet', 'mililitre', 'majezik', 'parol']) assert.ok(!(w in d), w);
  sozlukYukle({ coraspin: 'koraspin' });
  assert.equal(okunus('Coraspin 100 miligram'), 'koraspin yüz miligram');
  sozlukYukle({});
});

test('Türkçe harfler: büyük harfli adlarda kaybolan harfler geri gelir, kısaltmalar kelimenin içinde açılmaz', () => {
  assert.equal(speakableName('% 10 MANNITOL SOLÜSYONU, 500 ML SETLI'), 'Yüzde 10 mannitol solüsyonu, 500 mililitre setli');
  assert.equal(speakableName('EVINOLLE 400 I.U. YUMUŞAK KAPSÜL, 30 ADET'), 'Evinolle 400 ünite yumuşak kapsül, 30 adet');
  assert.equal(speakableName('ALFASID ORAL SUSPANSIYON HAZIRLAMAK ICIN KURU TOZ 250 MG/5 ML, 40 ML'),
    'Alfasid oral süspansiyon hazırlamak için kuru toz her 5 mililitrede 250 miligram, 40 mililitre');
  assert.equal(speakableName('Skyrizi 180 mg (1 adet vücuda takılan enjektör)'), 'Skyrizi 180 miligram (1 adet vücuda takılan enjektör)');
  assert.equal(speakableName('DEVIT-3 300,000 I.U./ML'), 'Devit-3 her mililitrede 300000 ünite');
  assert.equal(speakableName('KOAGÜLASYON FAKTÖR VIII 500 IU'), 'Koagülasyon faktör 8 500 ünite');
  assert.equal(displayName('GÖZ DAMLASI, COZELTI 5 ML'), 'Göz damlası, çözelti 5 ml');
});

test('okunuş: noktalı kısaltma, bitişik sayı, vitamin adı, Romen rakamı', () => {
  assert.equal(okunus('i.v. infüzyon'), 'i ve infüzyon');
  assert.equal(okunus('iv enjeksiyonluk çözelti'), 'i ve enjeksiyonluk çözelti');
  assert.equal(okunus('30adet'), 'otuz adet');
  assert.equal(okunus('2x60 mililitre'), 'iki çarpı altmış mililitre');
  assert.equal(okunus('vitamin B12 ve D3'), 'vitamin be on iki ve de üç');
  assert.equal(okunus('faktörü XIII'), 'faktörü on üç');
});

test('fonem: Türkçe vurgu ve ğ kuralları', () => {
  const f = (w) => kelimeFonem(w).join('');
  assert.equal(f('konuşuyor'), 'konuʃˈujɔr');          // -yor: vurgu önceki hecede
  assert.equal(f('zamanı'), 'zamanˈɯ');                 // ad, olumsuzluk eki sanılmaz
  assert.equal(f('almadın'), 'ˈaɫmadɯn');               // olumsuzluk eki vurgusuz
  assert.equal(f('ilaçlarla'), 'ilatʃɫˈarɫa');          // -lar-la
  assert.equal(f('çubuğu'), 'tʃubˈʊː');                 // ğ'nin iki yanındaki aynı ünlü tek uzun ünlü
  assert.equal(f('ağaç'), 'ˈaːtʃ');
});

test('kendi ses: metin cümle ve yan cümlelere bölünür (araya duraklama girer)', async () => {
  const { parcala } = await import('../js/ses/parcala.js');
  assert.deepEqual(parcala('Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet.'),
    ['Tansiyon ilacım.', 'kromtol beş miligram tablet,', 'yirmi sekiz tablet.']);
  assert.deepEqual(parcala('Dikkat, bu ilacın tarihi geçmiş.'), ['Dikkat, bu ilacın tarihi geçmiş.']);
  // Cümle sonunda tek başına kalan kelime bir önceki parçaya eklenir ("yirmi." tek başına anlaşılmıyor)
  assert.deepEqual(parcala('Akşam dozu zamanı, 20:00. Henüz almadın.'), ['Akşam dozu zamanı, yirmi.', 'Henüz almadın.']);
  assert.deepEqual(parcala('Akşam dozu zamanı, saat 20:00.'), ['Akşam dozu zamanı,', 'saat yirmi.']);
  assert.deepEqual(parcala('Tamam.'), ['Tamam.']);
});


test('kendi ses: yavaş hızda ses karekökle uzar, duraklar uzar; hızlıda duraklar kısalmaz', async () => {
  const { uzatma, durak } = await import('../js/ses/parcala.js');
  assert.equal(uzatma(1), 1);
  assert.ok(Math.abs(uzatma(1.5) - 1 / 1.5) < 1e-9);
  assert.ok(Math.abs(uzatma(0.64) - 1.25) < 1e-9);
  assert.equal(uzatma(0), 1); assert.equal(uzatma(undefined), 1);
  assert.equal(durak('Bitti.', 1), 0.5); assert.equal(durak('tablet,', 1), 0.25);
  assert.equal(durak('Bitti.', 0.5), 1); assert.equal(durak('Bitti.', 1.8), 0.5);
});

test('fonem: denenip geri alınan kurallar geri gelmesin (bloker, mililitrede, çözelti eSpeak ile aynı)', () => {
  const f = (w) => kelimeFonem(w).join('');
  assert.equal(f('bloker'), 'bɫokˈɛr');
  assert.equal(f('mililitrede'), 'mililˈɪtredɛ');
  assert.equal(f('çözelti'), 'tʃœzæltˈɪ');
});

test('telefon sesi de ilaç adlarını okunuşuyla alır; sayılar ve Türkçe kelimeler dokunulmaz', async () => {
  const { telefonOkunus } = await import('../js/ses/okunus.js');
  sozlukYukle({ coraspin: 'koraspin' });
  assert.equal(telefonOkunus('Coraspin 100 miligram, 28 tablet. Günde bir kez.'), 'koraspin 100 miligram, 28 tablet. Günde bir kez.');
  sozlukYukle({});
});

test('okunuş: birim kısaltmaları açılır (kullanıcının yazdığı takma adlar için)', () => {
  assert.equal(okunus('Parol 500mg'), 'Parol beş yüz miligram');
  assert.equal(okunus('0,5 MG'), 'sıfır virgül beş miligram');
  assert.equal(okunus('25 mcg, 5 ml'), 'yirmi beş mikrogram, beş mililitre');
  assert.equal(okunus('100 mg/5 ml şurup'), 'her beş mililitrede yüz miligram şurup');
  assert.equal(okunus('10MG/ML'), 'her mililitrede on miligram');
  assert.equal(okunus('1000 IU'), 'bin ünite');
  assert.equal(okunus('IM/IV ampul'), 'i me i ve ampul');
  assert.equal(okunus('5 günde 3 gram'), 'beş günde üç gram');          // "g" ile başlayan kelime birim sanılmaz
  assert.equal(okunus('Magnezyum Mg'), 'Magnezyum me ge');             // element simgesi birim değil
});

test('ilaç adı: büyük harfte kaybolan ı ünlü uyumuyla geri gelir (uzatılmış, laktatlı, salım, dağılabilir)', () => {
  assert.equal(speakableName('XEPLION 150 MG UZATILMIŞ SALIMLI ENJEKSIYONLUK SUSPANSIYON'), 'Xeplion 150 miligram uzatılmış salımlı enjeksiyonluk süspansiyon');
  assert.match(speakableName('%5 DEKSTROZ LAKTATLI RINGER COZELTISI SETLI, 1000 ML'), /dekstroz laktatlı ringer çözeltisi setli/);
  assert.match(speakableName('CALPOL 250 MG DAĞILABILIR TABLET'), /dağılabilir tablet/);
  assert.match(speakableName('X 30 MG KONTROLLU SALIM TABLETI'), /kontrollü salım tableti/);
  assert.match(speakableName('BYANNLI 700 MG'), /^Byannli/);                         // marka adına dokunulmaz
  assert.match(speakableName('ASPIRIN 100 MG TABLET'), /^Aspirin/);
});

test('ilaç adı: yapışık ve noktalı kısaltmalar açılır, nokta cümle sonu gibi okunmaz', () => {
  assert.equal(speakableName('AGRIPPAL 2.5 ML IM/SC ENJ.ICIN SUS.ICEREN KUL.HAZIR ENJEKTOR'),
    'Agrippal 2 virgül 5 mililitre kas içi ve cilt altı enjeksiyonluk için süspansiyon içeren kullanıma hazır enjektör');
  assert.equal(speakableName('GENTA 80 MG I.M./I.V. AMPUL'), 'Genta 80 miligram kas içi ve damar içi ampul');
  assert.equal(displayName('GENTA 80 MG I.M./I.V. AMPUL'), 'Genta 80 mg i.m./i.v. ampul');        // ekranda kutudaki gibi
  assert.match(speakableName('KOATE FAKTOR VIII 500 IU'), /faktör 8 500 ünite/);
  assert.match(speakableName('İRİTEC 100 MG/5 ML IV INFUZYON ICIN KON. COZ. ICEREN FLAKON'), /damar içi infüzyon için konsantre çözelti içeren flakon/);
  assert.match(speakableName('CEPHIX PEDIATRIK SUSPANSIYON HAZ. ICIN KURU TOZ'), /süspansiyon hazırlamak için kuru toz/);
  assert.match(speakableName('DENEME 10 MLENJEKSIYONLUK COZELTI'), /10 mililitre enjeksiyonluk çözelti/);
  assert.match(speakableName('X Cozeltisi Iceren Flakon'), /çözeltisi içeren flakon/);
  assert.equal(displayName('AGRIPPAL 2.5 ML IM/SC ENJ.ICIN SUS.ICEREN KUL.HAZIR ENJEKTOR'), 'Agrippal 2.5 ml im/sc enjeksiyonluk için süspansiyon içeren kullanıma hazır enjektör');
  assert.equal(speakableName('VIT. B12 AMP'), 'Vitamin b12 ampul');
});

test('etken madde: küçük harfle yazılmış Türkçe harfsiz kelimeler düzelir', () => {
  assert.equal(speakableIngredient('saflaştirilmiş hepatit b yüzey antijeni'), 'saflaştırılmış hepatit b yüzey antijeni');
  assert.equal(speakableIngredient('kizamik, kizamikçik'), 'kızamık, kızamıkçık');
  assert.equal(speakableIngredient('zeytinyaği'), 'zeytinyağı');
});

test('etken madde: İngilizce ATC grup adları Türkçeye çevrilir (ekranda ve seste)', async () => {
  const { ingredientTr } = await import('../js/tr.js');
  assert.equal(ingredientTr('other cold preparations'), 'diğer soğuk algınlığı ilaçları');
  assert.equal(ingredientTr('valsartan and diuretics'), 'valsartan ve diüretikler');
  assert.equal(ingredientTr('parasetamol, combinations excl. psycholeptics'), 'parasetamol, sakinleştirici içermeyen kombinasyonlar');
  assert.equal(ingredientTr('vitamin b-complex, plain'), 'B vitamini kompleksi');
  assert.equal(ingredientTr('parasetamol'), 'parasetamol');
  assert.equal(speakableIngredient('amoxicillin and enzyme inhibitor'), 'amoxicillin ve enzim inhibitörü');
});

test('fonem: barkodda eki ayrı söylenir; madde ve çözelti değişmez', () => {
  const f = (w) => kelimeFonem(w).join('');
  assert.equal(f('çözelti'), 'tʃœzæltˈɪ');              // ɛ denendi, cümle içinde daha kötü çıktı
  assert.equal(f('barkodda'), 'barkɔd dˈa');
  assert.equal(f('madde'), 'madːˈɛ');
});

test('yazım tablosu: ilaç dilinde başka anlama gelen kelimeler "düzeltilmez" (alanin, gotu kola)', async () => {
  const { TR_YAZIM } = await import('../js/tr-yazim.js');
  for (const w of ['alanin', 'gotu', 'susu', 'alin']) assert.equal(TR_YAZIM[w], undefined, w);
  assert.equal(speakableIngredient('l-alanin, gotu kola özütü'), 'l-alanin, gotu kola özütü');
  assert.equal(speakableIngredient('aktifleştirilmiş kömür'), 'aktifleştirilmiş kömür');
});

test('fonem: vurgusuz ül + ünsüz hecesi ikincil vurgu alır (sülfat, emülsiyon); vurgulu ya da açık hece almaz', () => {
  const f = (w) => kelimeFonem(w).join('');
  assert.equal(f('sülfat'), 'sˌølfˈat');
  assert.match(f('emülsiyon'), /emˌølsi/);
  assert.equal(f('ovül'), 'ovˈøl');
  assert.doesNotMatch(f('gülü'), /ˌ/);
});

test('ilaç adı: listede yanlışlıkla ı ile yazılmış yabancı markalar i ile okunur ve gösterilir', () => {
  assert.match(speakableName('Paxlovıd 150 mg/100 mg Film Kaplı Tablet (30 adet)'), /^Paxlovid /);
  assert.match(displayName('Wınrevaır 45 mg Enjeksiyonluk Çözelti'), /^Winrevair 45 mg/);
  assert.equal(displayName('Kullanıma hazır şırınga, sıvı'), 'Kullanıma hazır şırınga, sıvı');      // Türkçe kelimelerdeki ı kalır
  assert.equal(displayName('Baş ağrısı ilacım'), 'Baş ağrısı ilacım');
});

test('fonem: duraktan önceki m ve n iki kez yazılır; cümle içindekilere dokunulmaz', () => {
  const f = (t) => cumleFonem(t).join('');
  assert.match(f('İlaç listesini sildim.'), /sɪldˈɪmm\.$/);
  // Parça içindeki virgülden önce tek kalır ("görünüm, tarama" -> "görünümü" duyuluyordu), parçanın sonunda iki kez
  assert.match(f('Bu senin ilacın, dikkat.'), /ˈɯn,/);
  assert.match(f('Bu ilaç senin.'), /nˈɪnn\.$/);
  assert.doesNotMatch(f('Bu senin ilacın, dikkat.'), /sænˈɪnn|sænnˈɪn/);
  assert.match(f('yüz miligram'), /mm$/);
});

test('fonem: sese özel yazımlar ve eski ses ayarı', async () => {
  const { ayarla, AYAR, ESKI_SES } = await import('../js/ses/fonem.js');
  const f = (t) => cumleFonem(t).join('');
  assert.equal(f('Tarih'), 'tˈaɾɪh'); assert.equal(f('tarihi'), 'taɾihˈɪ');      // yalnız yalın "tarih" özel
  assert.equal(f('Etken madde'), 'ɛtkˈɛn madːˈɛ'); assert.equal(f('kime'), 'kimˈɛ');
  const { parcala } = await import('../js/ses/parcala.js');
  assert.deepEqual(parcala('Dikkat. Bu ilaç bitiyor.'), ['Dikkat, Bu ilaç bitiyor.']);
  assert.deepEqual(parcala('Kime? Tamam.'), ['Kime?', 'Tamam.']);
  const simdiki = { ...AYAR };
  try {
    ayarla(ESKI_SES);
    assert.equal(f('Dikkat.'), 'dikkˈat.'); assert.equal(f('Tarih'), 'taɾˈɪh'); assert.equal(f('ilacı'), 'iɫadʒˈɯ');
    assert.deepEqual(parcala('Dikkat. Bu ilaç bitiyor.'), ['Dikkat.', 'Bu ilaç bitiyor.']);
  } finally { ayarla(simdiki); }
});

test('fonem: ikiz n ayrı söylenir (annem), tek n değişmez', () => {
  assert.equal(kelimeFonem('annem').join(''), 'an nˈæm');
  assert.doesNotMatch(kelimeFonem('benim').join(''), / /);
});

test('arama: tam eşleşme yoksa sesçe benzer adlar (sesle yazma ve duyulduğu gibi yazım)', async () => {
  const db = await import('../js/db.js');
  assert.equal(db.sesAnahtari('THERAFLU'), 'teraflu'); assert.equal(db.sesAnahtari('Xanax'), 'ksanaks'); assert.equal(db.sesAnahtari('A-FERİN'), 'aferin');
  assert.equal(db.sesUzakligi('parole', 'parol'), 0.75);          // sondaki ünlü kolay düşer
  assert.equal(db.sesUzakligi('kalpol', 'calpol'), 0.5);          // c ile k karışır
  assert.equal(db.sesUzakligi('pahali', 'parol', 1.5), Infinity); // sınır aşılınca erken bırakır
  db.dizinKur([
    { gtin: '1', name: 'PAROL 500 MG TABLET, 20 ADET', ingredient: 'parasetamol' }, { gtin: '2', name: 'PAROL PLUS FILM TABLET', ingredient: 'parasetamol, kafein' },
    { gtin: '3', name: 'CALPOL SUSPANSIYON, 150 ML', ingredient: 'parasetamol' }, { gtin: '4', name: 'ARVELES 25 MG FİLM KAPLI TABLET', ingredient: 'deksketoprofen' },
    { gtin: '5', name: 'A-FERIN FORTE FILM TABLET', ingredient: 'parasetamol' }, { gtin: '6', name: 'AUGMENTIN 1000 MG FILM TABLET', ingredient: 'amoksisilin' },
  ]);
  const ilk = async (q) => { const b = await db.searchSimilar(q); return b ? `${b.adlar[0]}|${b.rows[0].name.split(',')[0]}` : null; };
  assert.equal(await ilk('parole 500'), 'PAROL|PAROL 500 MG TABLET');      // söylenen sayı o kutuyu öne alır
  assert.equal(await ilk('kalpol'), 'CALPOL|CALPOL SUSPANSIYON');
  assert.equal(await ilk('ar veles 25 miligram'), 'ARVELES|ARVELES 25 MG FİLM KAPLI TABLET');   // bölünmüş ad, ad olmayan kelimeler
  assert.equal(await ilk('aferin'), 'A-FERIN|A-FERIN FORTE FILM TABLET');
  assert.equal(await ilk('ogmentin1000'), 'AUGMENTIN|AUGMENTIN 1000 MG FILM TABLET');           // bitişik yazılmış sayı
  assert.equal(await ilk('deksketoprofin'), 'ARVELES|ARVELES 25 MG FİLM KAPLI TABLET');         // etken madde adından
  assert.equal(await ilk('masa lambası'), null); assert.equal(await ilk('500'), null);
  assert.equal((await db.search('parol', 5)).length, 2);                                        // tam arama değişmedi
});

