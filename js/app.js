// İlaçSes ana denetleyici: ekranlar arası geçiş, tarama sonucu, dolap ve ayarlar.
import { Speaker } from './speak.js';
import { KendiSes } from './ses/motor.js';
import { sozlukYukle, telefonOkunus } from './ses/okunus.js';
import { Sound, oturumTuru } from './sound.js';
import { Scanner } from './scanner.js';
import { Cabinet, evaluateScan, boxKey, planSpeech, adherenceText } from './cabinet.js';
import { shareOrDownloadIcs, googleCalendarLinks, resultShareText, shareText } from './reminders.js';
import { addScan, listScans, clearScans, setHistoryStorage } from './history.js';
import { openVault } from './kasa.js';
import { encryptBackup, decryptBackup, isEncryptedBackup, MIN_PASSWORD } from './yedek.js';
import { parseGs1, toGtin14, isValidGtin } from './gs1.js';
import * as db from './db.js';
import { parseExpiryText, decideOcr } from './skt.js';
import { readText, ocrSupported, ocrReady, quadBox } from './ocr.js';
import { displayName, speakableName, ingredientTr, expiryText, spanText, durationText, clockText, slotName, AYLAR } from './tr.js';

export const VERSION = '1.11.2';
const $ = (s) => document.querySelector(s);
const SETTINGS_KEY = 'ilacses.ayarlar.v1';
const DEFAULTS = { mode: 'ses', rate: 1, textScale: 1, guidance: true, beeps: true, haptics: true, hapticGuide: false, vibStrength: 1.6, voiceURI: '', screenSpeech: false, touchRead: false, onboardVersion: 0, voiceCommands: false, zoom: true, autoTorch: true, continuous: false, theme: 'auto', onboarded: false, ocr: true, atcWarning: false };

// ---------- ayarlar ----------
function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
const settings = loadSettings();
// Geliştirici kipi: adres sonuna ?gelistirici=1 eklenince bu sekme boyunca taramada ölçümler ekranda görünür
const DEV = (() => {
  try {
    if (new URLSearchParams(location.search).has('gelistirici')) sessionStorage.setItem('ilacses.gelistirici', '1');
    return sessionStorage.getItem('ilacses.gelistirici') === '1';
  } catch { return false; }
})();
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* yok */ } applySettings(); }

// Uygulamanın kendi Türkçe sesi: telefonun ayarlarına dokunmadan her telefonda aynı ses (js/ses/).
// Hazır olana kadar telefonun sesi konuşur. Testler kapatmak için localStorage 'ilacses.kendises' = 'kapali' yazar.
const kendi = new KendiSes();
const speaker = new Speaker({ liveAssertive: $('#live-assertive'), livePolite: $('#live-polite'), status: $('#status'), kendi });
const sound = new Sound();
// Dolap ve geçmiş şifreli kasada (AES-GCM, dışarı aktarılamayan anahtar). Eski düz kayıtlar kayıpsız taşınır.
const vault = await openVault();
setHistoryStorage(vault.storage);
const cabinet = new Cabinet(vault.storage);
const scanner = new Scanner({
  video: $('#video'), overlay: $('#overlay'), speaker, sound, settings,
  onResult: (p) => {
    // Anlık görüntü videodan küçültülmüş olabilir: kod kutularını aynı ölçeğe getir
    const f = scanner.lastFrame, k = f ? f.width / (scanner.video.videoWidth || f.width) : 1;
    const codes = scanner.lastCodes.map(quadBox).map((b) => ({ x0: b.x0 * k, y0: b.y0 * k, x1: b.x1 * k, y1: b.y1 * k }));
    showResult(p, { image: f, codes });
  },
  onState: () => {},
  onIdle: () => {
    scanner.stop();
    speaker.say('İki dakikadır kodu göremedim. Pil bitmesin diye kamerayı kapattım. Yeniden okutmak için "Kutuyu okut" düğmesine bas.', 'high');
    location.hash = '#/';
  },
});

if (DEV) {
  try { Object.assign(scanner.perf, JSON.parse(localStorage.getItem('ilacses.perf') || '{}')); } catch { /* yok say */ }
  const box = $('#dev-stats');
  box.hidden = false;
  setInterval(() => {
    const k = kendi.ozet();
    const ses = k ? ` · ses: gerçek zaman çarpanı ${k.rtf}, ilk ses ${k.ilkSesMs} ms` : '';
    if (!scanner.running) { if (ses) box.textContent = ses.slice(3); return; }
    const r = scanner.perfReport(3000);
    box.textContent = `Analiz ${r.analysisFps} kare/sn · adım ${r.stepP50}/${r.stepP95} ms · çözme ${r.decodeFps}/sn, ${r.decodeP50} ms${ses}`;
  }, 1000);
}

function applySettings() {
  speaker.mode = settings.mode;
  speaker.rate = settings.rate;
  speaker.setVoice(settings.voiceURI);
  speaker.kendiAcik = settings.voiceURI === '';     // "Otomatik": hazırsa uygulamanın kendi sesi
  kendiSesiHazirla();
  sound.haptics = settings.haptics;
  sound.strength = settings.vibStrength || 1.6;
  sound.enabled = true;
  const theme = settings.theme === 'auto' ? (matchMedia('(prefers-contrast: more)').matches ? 'contrast' : 'light') : settings.theme;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--zoom', String(settings.textScale || 1));
  document.querySelector('meta[name="theme-color"]').content = theme === 'contrast' ? '#000000' : '#0d7480';
}

/** Kendi sesini arka planda indirir: yalnız uygulama kendisi konuşuyorsa, ses "Otomatik"se ve veri tasarrufu kapalıysa */
function kendiSesiVar() {
  try { if (localStorage.getItem('ilacses.kendises') === 'kapali') return false; } catch { /* yok */ }
  return kendi.destekli;
}
function kendiSesiHazirla() {
  if (!kendiSesiVar() || kendi.durum !== 'yok') return;
  if (settings.mode !== 'ses' || settings.voiceURI !== '' || navigator.connection?.saveData) return;
  // Açılış hızını etkilemesin: sayfa yüklendikten biraz sonra başla
  clearTimeout(kendiSesiHazirla._t);
  kendiSesiHazirla._t = setTimeout(() => { if (kendi.durum === 'yok') kendi.yukle(); }, 2500);
}
// Telefonun sesi de ilaç adlarını doğru okusun: okunuş sözlüğü açılıştan sonra yüklenir (önbellekte, küçük)
setTimeout(() => {
  fetch('data/ses-sozluk.json').then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return;
    sozlukYukle(d); speaker.telefonOkunus = telefonOkunus;
  }).catch(() => {});
}, 1500);
kendi.ondurum = (d) => {
  if (currentView === 'settings') renderVoices();
  if (d !== 'hazir') return;
  // İlk kez hazır olduğunda bir kez, yeni sesle haber ver
  let duyuruldu = true; try { duyuruldu = localStorage.getItem('ilacses.kendises.duyuru') === '1'; localStorage.setItem('ilacses.kendises.duyuru', '1'); } catch { /* yok */ }
  if (!duyuruldu && unlocked && settings.mode === 'ses' && !scanner.running) speaker.say('Uygulamanın kendi sesi hazır. Bundan sonra bu sesle konuşacağım.', 'normal');
};
applySettings();

// İlk dokunuşta ses ve konuşmayı aç (mobil tarayıcılar bunu ister)
let unlocked = false;   // telefonlar ilk dokunuştan önce konuşmaya izin vermez
// iPhone parmağın değdiği anı (pointerdown) dokunuş saymaz, kalktığı anı (touchend, click) sayar; ses çıkışı uygulama
// arka plana gidince de kapanabilir. O yüzden bir kez değil, her dokunuşta denenir (açıksa hiçbir şey yapmaz).
const unlock = (e) => { unlocked = true; speaker.unlock(e?.type !== 'pointerdown'); sound.unlock(); };
for (const olay of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(olay, unlock, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && unlocked) sound.unlock(); });

let toastTimer;
function toast(text, ms = 3500) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- yönlendirme (hash) ----------
const VIEWS = { '': 'home', tara: 'scan', sonuc: 'result', dolap: 'cabinet', duzenle: 'edit', ayarlar: 'settings', yardim: 'help', ara: 'search', gecmis: 'history' };
let currentView = null;
let waitingWorker = null, updateAnnounced = false;   // bekleyen yeni sürüm (servis çalışanı bölümü)
let idleStopTimer = null;

function route() {
  const [, name = '', arg] = location.hash.replace(/^#\/?/, '#').split(/[#/]/);
  const view = VIEWS[name] || 'home';
  if (view === 'scan') { startScan(); return; }
  if (view !== 'scan' && view !== 'result' && scanner.running) scanner.stop();
  if (view === 'result' && !lastScan) { location.hash = '#/'; return; }
  show(view, arg);
}

// Her ekranın kendi başlığı olsun: ekran okuyucu ve sekme listesi nerede olunduğunu söyler (2.4.2)
const TITLES = { home: 'İlaçSes: ilaç kutusunu sesli okuyan uygulama', scan: 'Tarama açık', result: 'Sonuç', cabinet: 'İlaç dolabım',
  search: 'İlaç ara', history: 'Son okuttuklarım', edit: 'İlacı düzenle', settings: 'Ayarlar', help: 'Nasıl kullanılır?' };
function show(view, arg) {
  if (view !== 'result') stopListening();
  // Ekran değişince bir önceki ekranın penceresi açık kalmasın
  if (view !== currentView) document.querySelectorAll('#remind-dialog[open], #report-dialog[open], #pass-dialog[open]').forEach((d) => d.close?.());
  currentView = view;
  if (waitingWorker && view !== 'scan') setTimeout(offerUpdate, 1500);   // taramada ertelenen güncelleme haberi
  document.title = view === 'home' ? TITLES.home : `${TITLES[view]} · İlaçSes`;
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.view !== view; });
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === ({ cabinet: 'dolap', settings: 'ayarlar' })[view]) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (view === 'home') renderHome();
  if (view === 'cabinet') renderCabinet();
  if (view === 'settings') renderSettings();
  if (view === 'edit') renderEdit(arg);
  if (view === 'history') renderHistory();
  if (view === 'search') setTimeout(() => $('#q').focus(), 60);
  announceScreen(view);
  const h = document.querySelector(`.view[data-view="${view}"] h1`);
  // Ekran okuyucu yeni ekranın başlığından başlasın
  if (h && view !== 'home') setTimeout(() => h.focus({ preventScroll: false }), 30);
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

// ---------- sesli arayüz: ekranı görmeyen ama ekran okuyucu kullanmayan biri için ----------
// Her ekranın sözlü özeti. Düğmelerin adı söylenir; yer bilgisi yalnızca ek ipucu (WCAG 1.3.3).
function screenSummary(view, detailed = false) {
  const open = document.querySelector('dialog[open]');
  if (open) return [...open.querySelectorAll('h2, p:not([hidden]), button:not([hidden])')].filter((e) => e.offsetParent).map((e) => e.textContent.trim()).join('. ');
  const names = (meds) => meds.map((m) => m.nickname || speakableName(m.name)).join(', ');
  switch (view) {
    case 'home': {
      const plan = cabinet.todayPlan();
      const due = plan.filter((x) => x.status === 'zamani').length;
      let t = 'Ana sayfa. "Kutuyu okut" düğmesi ekranın üst yarısında; dokununca kamera açılır.';
      if (plan.length) t += ` Bugün ${plan.length} doz var${due ? `, ${due} tanesinin zamanı geldi` : ''}.`;
      return t + (detailed
        ? ' Onun altında sırayla İlaç dolabım, Fotoğraftan oku, Son okuttuklarım, İlaç ara ve Nasıl kullanılır düğmeleri var. En üstte Dolabım ve Ayarlar bağlantıları, sağ üst köşede bu ekranı dinleme düğmesi.'
        : ' Diğer düğmeler onun altında.');
    }
    case 'cabinet': {
      const meds = cabinet.meds;
      const t = `İlaç dolabım. ${meds.length ? `${meds.length} ilaç var: ${names(meds)}.` : 'Dolabın boş.'}`;
      return t + (detailed ? ' En üstte 7 günlük rapor ve Sesli oku düğmeleri, altında İlaç ara ve ekle düğmesi. Her ilacın kartında Aldım ve Düzenle düğmeleri var.' : '');
    }
    case 'search': {
      const n = document.querySelectorAll('#search-results li').length;
      return `İlaç ara. En üstte ilacın adını, etken maddesini ya da barkod numarasını yazacağın kutu var${SR ? ', yanında Sesle yaz düğmesi' : ''}.${n ? ` Altında ${n} sonuç listelendi.` : ''}`;
    }
    case 'history': {
      const n = listScans().length;
      return `Son okuttuklarım. ${n ? `${n} kutu var. Birine dokununca sonucunu yeniden okurum.` : 'Henüz kutu okutmadın.'}`;
    }
    case 'edit': return `${$('#edit-h').textContent}. Sırayla ilacın adı, kısa adı, kimin ilacı, doz saatleri ve not alanları var. En altta Kaydet düğmesi.`;
    case 'settings': return 'Ayarlar. Yukarıdan aşağıya: kim okusun, görmeden kullanım, ses ve konuşma hızı, yazı boyutu, titreşim gücü, görünüm, tarama, ilaç listesi ve yedek.';
    case 'help': return 'Nasıl kullanılır. En üstteki düğme bu sayfanın tamamını yüksek sesle okur.';
    case 'scan': return 'Tarama açık. Telefonu kutuya tut. Kamera görüntüsüne dokununca son tarifi tekrar söylerim. En altta Taramayı durdur düğmesi var.';
    case 'result': return lastScan ? `${lastScan.ev.speech} Altta Aldım, Yeni kutu okut, Tekrar dinle ve Yavaş dinle düğmeleri var.` : '';
    default: return '';
  }
}
let announceTimer = null;
function announceScreen(view) {
  clearTimeout(announceTimer);
  // Tarama ve sonuç ekranı zaten kendileri konuşuyor
  if (!settings.screenSpeech || settings.mode !== 'ses' || !unlocked || view === 'scan' || view === 'result') return;
  announceTimer = setTimeout(() => {
    if (currentView !== view) return;
    if (speaker.tag === 'ekran' && speaker.busy) speaker.stop();   // önceki ekranın özeti yarım kalsın
    speaker.say(screenSummary(view), 'normal', { tag: 'ekran' });
  }, 400);
}

// Dokununca oku: bir dokunuş adını söyler, 3 saniye içinde ikinci dokunuş seçer.
// Klavye (Enter) ve programla tetiklenen tıklamalar (sesli komut) beklemeden geçer.
const TOUCH_SEL = 'button, a[href], label.file-btn, label.choice, summary, input[type=checkbox], input[type=radio]';
function labelOf(el) {
  if (el.matches('label.choice') || el.matches('input[type=checkbox], input[type=radio]')) {
    const inp = el.matches('input') ? el : el.querySelector('input');
    const txt = (el.matches('input') ? (inp.labels?.[0]?.textContent || inp.getAttribute('aria-label') || '') : el.textContent).trim().replace(/\s+/g, ' ');
    return `${txt}. ${inp.type === 'radio' ? (inp.checked ? 'Seçili.' : 'Seçili değil.') : (inp.checked ? 'Açık.' : 'Kapalı.')}`;
  }
  if (el.matches('summary')) return `${el.textContent.trim()}. ${el.parentElement.open ? 'Açık bölüm.' : 'Kapalı bölüm.'}`;
  const name = (el.getAttribute('aria-label') || el.textContent).trim().replace(/\s+/g, ' ');
  return `${name}, ${el.tagName === 'A' ? 'bağlantı' : 'düğme'}.`;
}
let touchTarget = null, touchAt = 0;
document.addEventListener('click', (e) => {
  if (!settings.touchRead || settings.mode !== 'ses' || !e.isTrusted || e.detail === 0) return;
  const el = e.target.closest(TOUCH_SEL);
  if (!el || el.matches('.camera__tap') || el.closest('#first-run')) return;
  const target = el.matches('input') ? (el.closest('label.choice') || el) : el;
  if (touchTarget === target && Date.now() - touchAt < 3000) { touchTarget = null; return; }   // ikinci dokunuş: seç
  e.preventDefault(); e.stopImmediatePropagation();
  touchTarget = target; touchAt = Date.now();
  unlock();
  speaker.say(`${labelOf(target)} Seçmek için tekrar dokun.`, 'high');
}, true);
// Seçilen onay kutusunun ya da seçeneğin yeni durumu
document.addEventListener('change', (e) => {
  if (!settings.touchRead || settings.mode !== 'ses' || !e.target.matches('input[type=checkbox], input[type=radio]')) return;
  const host = e.target.closest('label.choice') || e.target;
  setTimeout(() => speaker.say(labelOf(host), 'high'), 50);
});
// Yazı kutusuna gelince adını söyle
document.addEventListener('focusin', (e) => {
  if (!settings.touchRead || settings.mode !== 'ses' || !e.target.matches('input[type=text], input[type=search], input[type=time], input[type=range], input[type=password], select, textarea')) return;
  const el = e.target;
  const label = (el.labels?.[0]?.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
  // Parola kutusunun içeriği hiçbir zaman yüksek sesle okunmaz ("Parolayı göster" açık olsa da)
  const secret = el.type === 'password' || el.dataset.secret != null;
  if (label) speaker.say(`${label}, ${el.tagName === 'SELECT' ? 'seçim listesi' : el.type === 'range' ? 'kaydırıcı' : secret ? 'parola kutusu' : 'yazı kutusu'}.${el.value && el.type !== 'range' && !secret ? ` İçinde yazan: ${el.value}.` : ''}`, 'high');
});

$('#btn-screen-say').addEventListener('click', () => { unlock(); speaker.say(screenSummary(currentView, true), 'high', { tag: 'ekran' }); });

// ---------- ana sayfa ----------
const PLAN_LABEL = { alindi: 'Alındı', zamani: 'Zamanı geldi', gelecek: 'Bekliyor', kacirildi: 'Alınmadı' };
async function renderHome() {
  const items = homeStatus().filter((it) => it.kind !== 'doz');
  const plan = cabinet.todayPlan();
  const list = $('#home-summary-list');
  list.replaceChildren(...items.map((it) => Object.assign(document.createElement('li'), { textContent: it.text, className: it.level ? `is-${it.level}` : '' })));
  $('#home-plan').replaceChildren(...plan.map((x) => {
    const li = document.createElement('li'); li.className = `is-${x.status}`;
    const name = x.med.nickname || displayName(x.med.name);
    const status = x.status === 'alindi' ? `Alındı ${clockText(new Date(x.taken.ts)).replace('saat ', '')}` : PLAN_LABEL[x.status];
    li.append(
      Object.assign(document.createElement('span'), { className: 'plan__time', textContent: x.hhmm }),
      Object.assign(document.createElement('span'), { textContent: x.med.owner ? `${name} (${x.med.owner})` : name }),
      Object.assign(document.createElement('span'), { className: 'plan__status', textContent: status }),
    );
    if (x.status === 'zamani') {
      li.classList.add('has-take');
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn--secondary plan__take', textContent: 'Aldım' });
      b.setAttribute('aria-label', `${name}, ${slotName(x.hhmm)} dozu: aldım olarak kaydet`);
      b.addEventListener('click', () => {
        cabinet.recordDose(x.med.gtin);
        sound.success();
        speaker.say(`Kaydettim: ${x.med.nickname || speakableName(x.med.name)}, ${clockText(new Date())}.`, 'high');
        renderHome();
      });
      li.append(b);
    }
    return li;
  }));
  $('#home-plan').hidden = plan.length === 0;
  $('#home-summary').hidden = items.length === 0 && plan.length === 0;
  const n = await db.count();
  const fact = $('#home-fact');
  fact.hidden = n < 1000;
  fact.textContent = `${n.toLocaleString('tr-TR')} ilacın adını ve etken maddesini tanır. İnternet olmadan da çalışır.`;
  const hint = $('#db-hint');
  if (n === 0 && cabinet.isEmpty) {
    hint.hidden = false;
    hint.innerHTML = 'İlaç listesi henüz yüklenmedi. Tarih yine de okunur; adı söyleyebilmem için <a href="#/ayarlar">Ayarlar</a>dan liste yükle ya da ilacı dolabına ekle.';
  } else hint.hidden = true;
}

function homeStatus(now = new Date()) {
  const out = [];
  for (const { med, st } of cabinet.dueNow(now)) {
    out.push({ kind: 'doz', level: 'warning', text: `Şimdi alınacak: ${med.nickname || displayName(med.name)} (${slotName(st.slot.hhmm)} ${st.slot.hhmm})`, speak: `${med.nickname || speakableName(med.name)}, ${slotName(st.slot.hhmm)} dozu zamanı.` });
  }
  for (const { med, st } of cabinet.runningLow(now)) {
    const name = med.nickname || displayName(med.name);
    out.push({ level: 'warning', text: `Bitmek üzere: ${name} (yaklaşık ${st.daysLeft} gün)`, speak: `${med.nickname || speakableName(med.name)} yaklaşık ${st.daysLeft} gün sonra bitecek. Yeni reçete almayı unutma.` });
  }
  for (const e of cabinet.expiringBoxes(now)) {
    const name = e.med.nickname || displayName(e.med.name);
    const when = expiryText(e.box.expiry);
    out.push(e.expired
      ? { level: 'danger', text: e.reason === 'acilis' ? `Açıldıktan sonraki süresi dolmuş: ${name}` : `Süresi dolmuş kutu: ${name} (${when})`, speak: e.reason === 'acilis' ? `${e.med.nickname || speakableName(e.med.name)} kutusunun açıldıktan sonraki kullanım süresi doldu.` : `${e.med.nickname || speakableName(e.med.name)} kutularından birinin süresi ${when} tarihinde doldu.` }
      : { level: 'warning', text: `Süresi yaklaşan: ${name} (${spanText(e.left)} kaldı)`, speak: `${e.med.nickname || speakableName(e.med.name)} kutularından birinin süresinin dolmasına ${spanText(e.left)} kaldı.` });
  }
  return out;
}

$('#btn-summary-say').addEventListener('click', () => {
  const extra = homeStatus().filter((i) => i.kind !== 'doz').map((i) => i.speak);
  speaker.say([planSpeech(cabinet.todayPlan()), ...extra].join(' '), 'high');
});

// ---------- tarama ----------
async function startScan({ auto = false } = {}) {
  unlock();
  clearTimeout(idleStopTimer);
  // Art arda taramada aynı kutu birkaç saniye yok sayılır; elle başlatılınca hemen okunur
  if (!auto) scanner.resetCooldown();
  show('scan');
  if (location.hash !== '#/tara') history.replaceState(null, '', '#/tara');
  setCamHelp(null);
  $('#guide-text').textContent = 'Kamera açılıyor';
  try {
    if (!scanner.running) await scanner.start();
    else scanner.resume();
    sound.unlock();        // kamera açılırken ses çıkışı kapanabiliyor (iPhone): bipler ve sonuç için yeniden aç
    $('#btn-torch').hidden = !scanner.hasTorch;
    $('#btn-torch').setAttribute('aria-pressed', String(scanner.torchOn));
    $('#btn-torch').textContent = scanner.torchOn ? 'Feneri kapat' : 'Feneri aç';
    const first = !sessionStorage.getItem('ilacses.ipucu');
    sessionStorage.setItem('ilacses.ipucu', '1');
    // Kamera açılırken kod okunduysa sonuç ekranı zaten gelmiştir: sonucun okunmasını kesme
    if (currentView === 'scan' && !scanner.paused) {
      speaker.say(first ? 'Kamera açık. Telefonu kutudan bir karış uzakta tut ve kutuyu yavaşça çevir.' : 'Kamera açık.', 'high');
    }
  } catch (err) {
    const msg = cameraError(err);
    $('#guide-text').textContent = msg;
    setCamHelp(err);
    speaker.say(`${msg} ${$('#cam-help-steps').textContent ? 'Ekranda adımlar var. ' : ''}Kamera olmadan da kutunun fotoğrafını seçebilirsin.`, 'high');
  }
}

// Kamera izni verilmediyse ne yapılacağını telefona göre anlat
function camHelpSteps(err) {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (err?.name !== 'NotAllowedError' && err?.name !== 'SecurityError') return [];
  if (ios) return [
    'Ayarlar uygulamasını aç, aşağı kaydırıp Safari\'ye gir.',
    '"Kamera" satırına dokun ve "İzin Ver" ya da "Sor" seç.',
    'Bu sayfaya dön ve "Tekrar dene"ye bas.',
  ];
  if (/Android/.test(ua)) return [
    'Adres çubuğunun solundaki kilit ya da ayar işaretine dokun.',
    '"İzinler" ya da "Site ayarları"na gir, "Kamera"yı aç.',
    'Bu sayfaya dön ve "Tekrar dene"ye bas.',
  ];
  return [
    'Adres çubuğundaki kilit işaretine tıkla.',
    'Kamera iznini "İzin ver" yap.',
    '"Tekrar dene"ye bas.',
  ];
}
function setCamHelp(err) {
  const box = $('#cam-help');
  $('#view-scan').classList.toggle('has-help', !!err);
  box.hidden = !err;
  $('#btn-stop').textContent = err ? 'Ana sayfaya dön' : 'Taramayı durdur';
  $('#btn-stop').className = `btn btn--xl ${err ? 'btn--secondary' : 'btn--primary'}`;
  if (!err) return;
  $('#cam-help-msg').textContent = cameraError(err);
  $('#cam-help-steps').replaceChildren(...camHelpSteps(err).map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('#cam-help-steps').hidden = !$('#cam-help-steps').children.length;
  setTimeout(() => $('#cam-help-h').focus?.(), 50);
}
$('#btn-cam-retry').addEventListener('click', () => startScan());

function cameraError(err) {
  switch (err?.name) {
    case 'NotAllowedError': case 'SecurityError': return 'Kamera izni verilmedi. Tarayıcı ayarlarından bu siteye kamera izni ver, sonra tekrar dene.';
    case 'NotFoundError': case 'OverconstrainedError': return 'Kamera bulunamadı. İstersen "Fotoğraftan oku" ile kutunun fotoğrafını seçebilirsin.';
    case 'NotReadableError': return 'Kamera başka bir uygulama tarafından kullanılıyor. O uygulamayı kapatıp tekrar dene.';
    case 'InsecureContext': return 'Kamera yalnızca güvenli bağlantıda çalışır.';
    default: return 'Kamera açılamadı. Sayfayı yenileyip tekrar dene.';
  }
}

$('#btn-scan').addEventListener('click', () => { location.hash = '#/tara'; });
$('#btn-stop').addEventListener('click', () => { const wasRunning = scanner.running; scanner.stop(); if (wasRunning) speaker.say('Tarama durdu.', 'high'); location.hash = '#/'; });
$('#btn-repeat-guide').addEventListener('click', () => speaker.repeat());
$('#btn-torch').addEventListener('click', async () => {
  const on = !scanner.torchOn;
  if (await scanner.setTorch(on)) {
    $('#btn-torch').setAttribute('aria-pressed', String(on));
    $('#btn-torch').textContent = on ? 'Feneri kapat' : 'Feneri aç';
    speaker.say(on ? 'Fener açık.' : 'Fener kapalı.', 'high');
  }
});
// Yönlendirme metnini ekranda da göster
new MutationObserver(() => { if (currentView === 'scan') $('#guide-text').textContent = $('#status').textContent; })
  .observe($('#status'), { childList: true, characterData: true, subtree: true });

async function onPhoto(e) {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  unlock();
  speaker.say('Fotoğraf inceleniyor.', 'high');
  const results = await scanner.decodeFile(f);
  const parsed = results.map((r) => parseGs1(r.text)).filter((p) => p.ok)
    .sort((a, b) => (a.kind === 'gs1' ? -1 : 1) - (b.kind === 'gs1' ? -1 : 1))[0];
  if (!parsed) { speaker.say('Bu fotoğrafta karekod bulamadım. Kodu yakından ve net çekmeyi dene.', 'high'); toast('Fotoğrafta karekod bulunamadı'); return; }
  showResult(parsed, { image: f, codes: results.filter((r) => r.position).map((r) => quadBox(r.position)) });
}
$('#file-photo').addEventListener('change', onPhoto);
$('#file-photo-2').addEventListener('change', onPhoto);

// ---------- sonuç ----------
let lastScan = null;
let undoTimer = null;

async function showResult(parsed, { fromHistory = false, image = null, codes = [] } = {}) {
  // İlk açılışta liste hâlâ yazılıyorsa birkaç saniye bekle; yoksa ilaç "listede yok" sanılır
  await Promise.race([bundleReady, new Promise((r) => setTimeout(r, 8000))]);
  const product = await db.lookup(parsed.gtin);
  const ev = evaluateScan(parsed, product, cabinet, new Date(), { atcWarning: settings.atcWarning });
  if (ev.med) cabinet.addBox(parsed.gtin, parsed);
  lastScan = { parsed, product, ev };
  // Geçmişten açılan kayıt yeni bir okutma değildir
  if (!fromHistory) addScan({ raw: parsed.raw, gtin: parsed.gtin, title: ev.title, level: ev.level, expiry: parsed.expiry?.iso });

  sound.unlock();          // sonuç kendiliğinden okunacak: çıkış kapandıysa şimdi açmayı dene
  if (ev.level === 'danger') sound.danger(); else if (ev.level === 'warning') sound.warning(); else sound.success();

  const banner = $('#result-banner');
  banner.className = `banner is-${ev.level}`;
  banner.textContent = ev.flags.expired ? 'Son kullanma tarihi geçmiş. Kullanma.'
    : ev.flags.doubleDose ? 'Bu ilacı kısa süre önce aldın.'
      : ev.flags.notInCabinet ? 'Bu ilaç dolabında kayıtlı değil.'
        : ev.flags.nearExpiry ? 'Son kullanma tarihi yaklaşıyor.'
          : ev.flags.unknownName ? 'İlacın adı listede yok.'
            : ev.flags.doseDue ? 'Doz zamanı.' : 'Kutu okundu.';
  $('#result-h').textContent = ev.title;
  $('#result-sub').textContent = ev.subtitle;
  $('#result-sub').hidden = !ev.subtitle;
  const dl = $('#result-facts');
  dl.replaceChildren(...ev.facts.map((f) => {
    const d = document.createElement('div');
    const dt = Object.assign(document.createElement('dt'), { textContent: f.label });
    const dd = Object.assign(document.createElement('dd'), { textContent: f.value, className: f.tone === 'danger' || f.tone === 'warning' ? `is-${f.tone}` : '' });
    d.append(dt, dd); return d;
  }));
  $('#btn-taken').hidden = !ev.med || ev.flags.expired || ev.flags.paoExpired;
  // Ekranda tek ana düğme: doz bekleniyorsa "Aldım", değilse "Yeni kutu okut"
  const takenFirst = !$('#btn-taken').hidden && (ev.flags.doseDue || !ev.med?.times.length);
  $('#btn-taken').className = `btn btn--xl ${takenFirst ? 'btn--primary' : 'btn--secondary'}`;
  $('#btn-again').className = `btn btn--xl ${takenFirst ? 'btn--secondary' : 'btn--primary'}`;
  $('#btn-undo').hidden = true;
  $('#btn-add').textContent = ev.med ? 'Bilgilerini düzenle' : 'Dolabıma ekle';
  $('#btn-opened').hidden = !(ev.flags.canOpen && ev.med);
  const box = ev.med ? cabinet.get(parsed.gtin)?.boxes[boxKey(parsed)] : null;
  $('#btn-box-done').hidden = !box;
  $('#btn-box-done').textContent = box?.done ? 'Kutu bitmedi, geri al' : 'Bu kutu bitti';

  show('result');
  document.title = `${ev.title} · İlaçSes`;
  if (location.hash !== '#/sonuc') history.pushState(null, '', '#/sonuc');

  speaker.onend = null;
  speaker.say(ev.speech, 'high');
  setTalking($('#btn-say-again'));

  // Kamera bir süre açık kalsın, "Yeni kutu okut" hemen çalışsın
  clearTimeout(idleStopTimer);
  idleStopTimer = setTimeout(() => { if (currentView === 'result') scanner.stop(); }, 60000);

  if (settings.continuous && !ev.flags.expired && !ev.flags.doubleDose && !ev.flags.paoExpired) {
    speaker.onend = () => {
      speaker.onend = null;
      setTimeout(() => { if (currentView === 'result') { history.replaceState(null, '', '#/tara'); startScan({ auto: true }); } }, 1800);
    };
  } else if (settings.voiceCommands && SR && settings.mode !== 'ekranokuyucu') {
    speaker.onend = () => { speaker.onend = null; listenCommands(); };
  }
  if (image && !fromHistory) ocrFollowUp(lastScan, image, codes);
}

// ---------- kutunun yazısından tarih (OCR yedeği) ----------
// Karekoddaki tarih (GS1 AI 17) her zaman esastır. Yazıdan okunan tarih yalnızca karekodda tarih yoksa
// bilgi olarak, karekodla çelişiyorsa uyarı olarak söylenir; okuma güveni düşükse hiçbir şey söylenmez.
let ocrToken = 0;
async function ocrFollowUp(scan, image, codes) {
  if (!settings.ocr || !ocrSupported()) return;
  if (navigator.connection?.saveData && !ocrReady()) return;     // veri tasarrufunda ilk indirmeyi yapma
  const token = ++ocrToken;
  let d;
  try {
    const { text, words } = await readText(image, codes);
    d = decideOcr(scan.parsed.expiry || null, parseExpiryText(text, words));
  } catch { return; }                                             // OCR yüklenemedi: sessiz kal
  // Bu arada başka bir kutu okutulduysa ya da ekrandan çıkıldıysa söyleme
  if (token !== ocrToken || lastScan !== scan || currentView !== 'result') return;
  scan.ocr = d;
  if (d.fact) {
    const row = document.createElement('div');
    const dd = Object.assign(document.createElement('dd'), { textContent: d.fact.value, className: d.fact.tone ? `is-${d.fact.tone}` : '' });
    row.append(Object.assign(document.createElement('dt'), { textContent: d.fact.label }), dd);
    $('#result-facts').append(row);
  }
  if (d.action === 'sessiz') return;
  if (d.action === 'uyari' || d.fact?.tone === 'danger') sound.warning();
  scan.ev.speech += ` ${d.text}`;                                   // "Tekrar dinle" bunu da okusun
  speaker.say(d.text, 'normal');
}

$('#btn-again').addEventListener('click', () => { speaker.onend = null; history.replaceState(null, '', '#/tara'); startScan(); });
$('#btn-say-again').addEventListener('click', () => { if (lastScan) speaker.say(lastScan.ev.speech, 'high'); });
// Tarih ve uyarıları kaçıran biri için aynı metin daha yavaş
const sayslow = () => { if (lastScan) speaker.say(lastScan.ev.speech, 'high', { rate: Math.max(0.55, (settings.rate || 1) * 0.72) }); };
$('#btn-say-slow').addEventListener('click', sayslow);
$('#btn-taken').addEventListener('click', () => {
  if (!lastScan?.ev.med) return;
  const { parsed, ev } = lastScan;
  const st = cabinet.doseStatus(parsed.gtin);
  cabinet.recordDose(parsed.gtin, parsed.serial);
  sound.success();
  let msg = `Kaydettim: ${ev.med.nickname || speakableName(ev.med.name)}, ${clockText(new Date())}.`;
  if (st?.doubleDose) msg += ' Dikkat, bu ilacı kısa süre önce de almıştın.';
  speaker.say(msg, 'high');
  toast(`Alındı olarak kaydedildi (${clockText(new Date()).replace('saat ', '')})`);
  // Ekrandaki "doz zamanı / alınmadı" bilgisi artık yanlış: güncelle, geri alınırsa eskisine dön
  const banner = $('#result-banner');
  const dozDd = [...document.querySelectorAll('#result-facts dt')].find((dt) => dt.textContent === 'Doz')?.nextElementSibling;
  lastScan.before = { banner: banner.textContent, cls: banner.className, doz: dozDd?.textContent, dozCls: dozDd?.className };
  banner.textContent = `Alındı olarak kaydedildi, ${clockText(new Date())}.`;
  banner.className = st?.doubleDose ? 'banner is-warning' : 'banner is-ok';
  if (dozDd) { dozDd.textContent = `alındı, ${clockText(new Date()).replace('saat ', '')}`; dozDd.className = ''; }
  $('#btn-taken').hidden = true;
  // Süre sınırı yok (2.2.1): "Geri al" sonuç ekranından çıkılana kadar durur
  $('#btn-undo').hidden = false;
});
$('#btn-undo').addEventListener('click', () => {
  if (lastScan && cabinet.undoLastDose(lastScan.parsed.gtin)) {
    speaker.say('Son kaydı sildim.', 'high');
    const b = lastScan.before;
    if (b) {
      $('#result-banner').textContent = b.banner; $('#result-banner').className = b.cls;
      const dozDd = [...document.querySelectorAll('#result-facts dt')].find((dt) => dt.textContent === 'Doz')?.nextElementSibling;
      if (dozDd) { dozDd.textContent = b.doz; dozDd.className = b.dozCls; }
    }
    $('#btn-undo').hidden = true; $('#btn-taken').hidden = false;
  }
});
$('#btn-add').addEventListener('click', () => { location.hash = `#/duzenle/${lastScan.parsed.gtin}`; });
$('#btn-share').addEventListener('click', async () => {
  if (!lastScan) return;
  const r = await shareText(resultShareText(lastScan.ev, lastScan.parsed));
  if (r === 'whatsapp') speaker.say('WhatsApp açılıyor. Kime göndereceğini seç.', 'high');
});
$('#btn-opened').addEventListener('click', () => {
  if (!lastScan?.ev.med) return;
  const { parsed } = lastScan;
  if (!cabinet.get(parsed.gtin).boxes[boxKey(parsed)]) cabinet.addBox(parsed.gtin, parsed);
  cabinet.setBoxOpened(parsed.gtin, boxKey(parsed));
  const med = cabinet.get(parsed.gtin);
  const st = cabinet.paoStatus(med, med.boxes[boxKey(parsed)]);
  speaker.say(`Açılış tarihini kaydettim. Bu kutu ${st.deadline.getDate()} ${AYLAR[st.deadline.getMonth()]} tarihine kadar kullanılabilir.`, 'high');
  $('#btn-opened').hidden = true;
});

$('#btn-box-done').addEventListener('click', () => {
  if (!lastScan) return;
  const { parsed } = lastScan;
  const box = cabinet.get(parsed.gtin)?.boxes[boxKey(parsed)];
  if (!box) return;
  const done = !box.done;
  cabinet.setBoxDone(parsed.gtin, boxKey(parsed), done);
  speaker.say(done ? 'Bu kutuyu bitti olarak işaretledim. Kutuyu atabilirsin.' : 'Kutuyu yeniden kullanımda olarak işaretledim.', 'high');
  $('#btn-box-done').textContent = done ? 'Kutu bitmedi, geri al' : 'Bu kutu bitti';
});

// ---------- ilaç arama ----------
let searchTimer = null, searchSeq = 0, sonArama = null;
async function runSearch() {
  const q = $('#q').value.trim();
  sonArama = null;
  const seq = ++searchSeq;
  const status = $('#search-status'), list = $('#search-results');
  if (q.length < 2) { list.replaceChildren(); status.textContent = q ? 'En az iki harf yaz.' : ''; return; }
  status.textContent = 'Aranıyor';
  let res;
  const digits = q.replace(/\s+/g, '');
  if (/^\d{8,14}$/.test(digits)) {
    // Kutunun üstündeki barkod numarası yazıldıysa doğrudan o ilacı bul
    const g = toGtin14(digits);
    const p = g && isValidGtin(g) ? await db.lookup(g) : null;
    res = p ? [p] : [];
    if (seq !== searchSeq) return;
    if (!p) {
      list.replaceChildren();
      status.textContent = g && isValidGtin(g) ? 'Bu barkod numarası listede yok.' : 'Bu barkod numarası geçerli değil. Rakamları kontrol et.';
      return;
    }
  } else res = await db.search(q, 30);
  // Tam eşleşme yoksa sesçe benzer adlar: sesle yazmada telefon ilaç adını bildiği bir kelimeye çevirir ("parole"),
  // elle yazarken de ad duyulduğu gibi yazılır ("kalpol")
  let benzer = null;
  if (!res.length && !/^\d+$/.test(digits)) { benzer = await db.searchSimilar(q, 30); if (benzer) res = benzer.rows; }
  if (seq !== searchSeq) return;
  const adet = `${res.length === 30 ? '30 ya da daha fazla' : res.length} sonuç`;
  status.textContent = benzer ? `Bu adla ilaç yok. Benzer adlar: ${benzer.adlar.slice(0, 3).map((a) => displayName(a)).join(', ')}. ${adet}. Eklemek istediğine dokun.`
    : res.length ? `${adet}. Eklemek istediğine dokun.` : 'Sonuç yok. Adı farklı yazmayı ya da etken maddeyle aramayı dene.';
  sonArama = { q, res, benzer };
  list.replaceChildren(...res.map((p) => {
    const li = document.createElement('li');
    const a = Object.assign(document.createElement('a'), { href: `#/duzenle/${p.gtin}` });
    const inCab = cabinet.get(p.gtin);
    a.append(
      Object.assign(document.createElement('span'), { className: 'res__name', textContent: displayName(p.name) }),
      Object.assign(document.createElement('span'), { className: 'res__sub', textContent: [p.ingredient && `Etken madde: ${ingredientTr(p.ingredient)}`, inCab && 'Dolabında var'].filter(Boolean).join(' · ') }),
    );
    li.append(a);
    return li;
  }));
}
$('#q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 200); });
$('#search-form').addEventListener('submit', (e) => { e.preventDefault(); runSearch(); });

// ---------- son okutulanlar ----------
function renderHistory() {
  const list = listScans();
  $('#hist-empty').hidden = list.length > 0;
  $('#btn-hist-clear').hidden = list.length === 0;
  $('#hist-list').replaceChildren(...list.map((x) => {
    const li = document.createElement('li');
    const b = Object.assign(document.createElement('button'), { type: 'button', className: `res ${x.level !== 'ok' ? `res--${x.level}` : ''}` });
    const d = new Date(x.ts);
    const when = d.toDateString() === new Date().toDateString() ? `bugün ${clockText(d).replace('saat ', '')}` : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ' ' + clockText(d).replace('saat ', '');
    b.append(
      Object.assign(document.createElement('span'), { className: 'res__name', textContent: x.title }),
      Object.assign(document.createElement('span'), { className: 'res__sub', textContent: `Okutulma: ${when}${x.level === 'danger' ? ' · uyarı vardı' : ''}` }),
    );
    b.addEventListener('click', () => { const p = parseGs1(x.raw); if (p.ok) showResult(p, { fromHistory: true }); });
    li.append(b);
    return li;
  }));
}
$('#btn-hist-clear').addEventListener('click', () => { clearScans(); renderHistory(); speaker.say('Listeyi temizledim.', 'high'); });

$('#btn-help-say').addEventListener('click', () => {
  const text = [...document.querySelectorAll('#view-help h2, #view-help p, #view-help li')].map((e) => e.textContent.trim()).filter(Boolean).join(' ');
  speaker.say(text, 'high');
});

// ---------- dolap ----------
function medSummary(med, now = new Date()) {
  const lines = [];
  if (med.times.length) lines.push({ text: 'Doz: ' + med.times.map((t) => `${slotName(t)} ${t}`).join(', ') });
  const st = cabinet.doseStatus(med.gtin, now);
  if (st?.last) {
    const d = new Date(st.last.ts);
    const today = d.toDateString() === now.toDateString();
    lines.push({ text: `En son: ${today ? 'bugün' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} ${clockText(d).replace('saat ', '')}` });
  }
  if (st?.due) lines.push({ text: `Şimdi alınacak (${slotName(st.slot.hhmm)} ${st.slot.hhmm})`, level: 'warning' });
  const boxes = Object.values(med.boxes).filter((b) => b.expiry);
  if (boxes.length) {
    const soonest = boxes.map((b) => ({ b, end: new Date(b.expiry.year, b.expiry.month - 1, b.expiry.day, 23, 59, 59) })).sort((a, b) => a.end - b.end)[0];
    const left = soonest.end - now;
    lines.push({
      text: `${boxes.length} kutu · en yakın son kullanma: ${expiryText(soonest.b.expiry)}${left < 0 ? ' (geçmiş)' : left < 30 * 864e5 ? ` (${spanText(left)} kaldı)` : ''}`,
      level: left < 0 ? 'danger' : left < 30 * 864e5 ? 'warning' : '',
    });
  }
  if (med.owner) lines.unshift({ text: `Kimin: ${med.owner}` });
  if (med.paoDays) {
    const opened = Object.values(med.boxes).filter((b) => b.openedAt && !b.done)
      .map((b) => cabinet.paoStatus(med, b, now)).sort((a, b) => a.deadline - b.deadline)[0];
    lines.push(opened
      ? { text: `Açık kutu ${opened.deadline.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} tarihine kadar kullanılabilir${opened.expired ? ' (süresi doldu)' : ''}`, level: opened.expired ? 'danger' : opened.left < 3 * 864e5 ? 'warning' : '' }
      : { text: `Açıldıktan sonra ${med.paoDays} gün kullanılır` });
  }
  const stock = cabinet.stockStatus(med.gtin, now);
  if (stock) lines.push({ text: `Tahmini kalan: ${stock.remaining} adet${stock.daysLeft !== null ? `, yaklaşık ${stock.daysLeft} gün` : ''}`, level: stock.daysLeft !== null && stock.daysLeft <= 7 ? 'warning' : '' });
  if (med.note) lines.push({ text: `Not: ${med.note}` });
  return lines;
}

function boxesDetails(med) {
  const entries = Object.entries(med.boxes);
  if (!entries.length) return null;
  const d = document.createElement('details'); d.className = 'boxes';
  const sum = document.createElement('summary');
  const active = entries.filter(([, b]) => !b.done).length;
  sum.textContent = `Kutular (${active} kullanımda${entries.length > active ? `, ${entries.length - active} bitti` : ''})`;
  const ul = document.createElement('ul');
  entries.sort(([, a], [, b]) => (a.expiry?.iso || '9').localeCompare(b.expiry?.iso || '9')).forEach(([key, b]) => {
    const li = document.createElement('li'); if (b.done) li.className = 'is-done';
    const label = Object.assign(document.createElement('span'), { textContent: `Son kullanma ${b.expiry ? expiryText(b.expiry) : 'bilinmiyor'}${b.done ? ' (bitti)' : ''}` });
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn--secondary', textContent: b.done ? 'Geri al' : 'Bitti' });
    btn.setAttribute('aria-label', `${label.textContent}: ${b.done ? 'kullanımda olarak işaretle' : 'bitti olarak işaretle'}`);
    const wasDone = !!b.done;
    btn.addEventListener('click', () => {
      cabinet.setBoxDone(med.gtin, key, !wasDone);
      speaker.say(wasDone ? 'Kutu yeniden kullanımda.' : 'Kutu bitti olarak işaretlendi.', 'high');
      renderCabinet();
    });
    li.append(label, btn); ul.append(li);
  });
  d.append(sum, ul);
  return d;
}

let remindMed = null;
function openReminder(med) {
  remindMed = med;
  const name = med.nickname || displayName(med.name);
  const saatler = med.times.map((t) => `${slotName(t)} ${t}`);
  // Saatten sonra ek gelmesin ("10:21'de" sesli okumada bozuluyor): saatler cümlenin sonunda, iki noktadan sonra
  $('#rd-text').textContent = saatler.length === 1
    ? `${name} için takvimine her gün çalan bir alarm eklenecek: ${saatler[0]}. Uygulama kapalı olsa da çalar.`
    : `${name} için takvimine her gün çalan ${saatler.length} alarm eklenecek: ${saatler.slice(0, -1).join(', ')} ve ${saatler[saatler.length - 1]}. Uygulama kapalı olsa da çalar.`;
  const box = $('#rd-google');
  box.replaceChildren(...googleCalendarLinks(med).map((l) => {
    const a = Object.assign(document.createElement('a'), { className: 'btn btn--secondary', href: l.url, target: '_blank', rel: 'noopener', textContent: `Google Takvim'e ekle: ${l.slot} ${l.time}` });
    return a;
  }));
  const d = $('#remind-dialog');
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  // Başlık "Takvime hatırlatıcı ekleme" sesli okununca "ekleme!" (yapma) gibi duyuluyordu
  speaker.say(`Takvim hatırlatıcısı ekliyorsun. ${$('#rd-text').textContent}`, 'high');
}
$('#btn-rd-ics').addEventListener('click', async () => {
  if (!remindMed) return;
  const r = await shareOrDownloadIcs(remindMed);
  if (r === 'downloaded') speaker.say('Takvim dosyası indirildi. Dosyayı açınca takvimine eklenir.', 'high');
});
$('#btn-rd-close').addEventListener('click', () => $('#remind-dialog').close?.());

function renderCabinet() {
  const list = $('#cab-list');
  const meds = cabinet.meds;
  $('#cab-empty').hidden = meds.length > 0;
  $('#btn-cab-say').hidden = meds.length === 0;
  list.replaceChildren(...meds.map((med) => {
    const card = document.createElement('article');
    card.className = 'card';
    const h = document.createElement('h2');
    h.textContent = med.nickname || displayName(med.name);
    card.append(h);
    if (med.nickname) card.append(Object.assign(document.createElement('p'), { className: 'card__name', textContent: displayName(med.name) }));
    const ul = document.createElement('ul'); ul.className = 'card__meta';
    for (const l of medSummary(med)) ul.append(Object.assign(document.createElement('li'), { textContent: l.text, className: l.level ? `is-${l.level}` : '' }));
    card.append(ul);
    const actions = document.createElement('div'); actions.className = 'card__actions';
    const taken = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn--secondary', textContent: 'Aldım' });
    taken.setAttribute('aria-label', `${h.textContent}: aldım olarak kaydet`);
    taken.addEventListener('click', () => {
      cabinet.recordDose(med.gtin);
      sound.success();
      speaker.say(`Kaydettim: ${med.nickname || speakableName(med.name)}, ${clockText(new Date())}.`, 'high');
      renderCabinet();
    });
    const edit = Object.assign(document.createElement('a'), { className: 'btn btn--secondary', href: `#/duzenle/${med.gtin}`, textContent: 'Düzenle' });
    edit.setAttribute('aria-label', `${h.textContent}: düzenle`);
    actions.append(taken, edit);
    if (med.times.length) {
      const rem = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn--secondary', textContent: 'Takvime hatırlatıcı ekle' });
      rem.setAttribute('aria-label', `${h.textContent}: takvime hatırlatıcı ekle`);
      rem.addEventListener('click', () => openReminder(med));
      actions.append(rem);
    }
    const boxes = boxesDetails(med);
    if (boxes) card.append(boxes);
    card.append(actions);
    return card;
  }));
}

$('#btn-cab-say').addEventListener('click', () => {
  const meds = cabinet.meds;
  const parts = [`Dolabında ${meds.length} ilaç var.`];
  for (const m of meds) {
    const name = m.nickname ? `${m.nickname}, ${speakableName(m.name)}` : speakableName(m.name);
    const times = m.times.length ? `Doz saatleri: ${m.times.map((t) => `${slotName(t)} ${t}`).join(', ')}.` : '';
    parts.push(`${name}. ${times}`);
  }
  const extra = homeStatus().map((i) => i.speak);
  speaker.say([...parts, ...extra].join(' '), 'high');
});

// ---------- düzenleme ----------
let editing = null;
async function renderEdit(gtin) {
  const med = cabinet.get(gtin);
  const fromScan = lastScan?.parsed.gtin === gtin ? lastScan : null;
  const product = fromScan?.product || await db.lookup(gtin);
  editing = { gtin, parsed: fromScan?.parsed || null, ingredient: product?.ingredient || med?.ingredient || '', atc: product?.atc || med?.atc || '' };
  $('#f-ing').textContent = editing.ingredient ? `Etken madde: ${ingredientTr(editing.ingredient)}` : '';
  $('#f-ing').hidden = !editing.ingredient;
  $('#edit-h').textContent = med ? 'İlacı düzenle' : 'İlacı dolaba ekle';
  document.title = `${$('#edit-h').textContent} · İlaçSes`;
  $('#f-name').value = med?.name ? displayName(med.name) : product?.name ? displayName(product.name) : '';
  $('#f-nick').value = med?.nickname || '';
  $('#f-name-err').hidden = true; $('#f-name').removeAttribute('aria-invalid');
  $('#f-note').value = med?.note || '';
  $('#f-owner').value = med?.owner || '';
  $('#f-pao').value = med?.paoDays || '';
  const owners = [...new Set(cabinet.meds.map((m) => m.owner).filter(Boolean))];
  $('#owners').replaceChildren(...owners.map((o) => Object.assign(document.createElement('option'), { value: o })));
  const times = med?.times || [];
  const defaults = ['08:00', '13:00', '20:00', '23:00'];
  document.querySelectorAll('#f-times .time').forEach((row, i) => {
    const [cb, , tm] = [row.querySelector('input[type=checkbox]'), null, row.querySelector('input[type=time]')];
    const match = times.find((t) => slotIndex(t) === i);
    cb.checked = !!match; tm.value = match ? match.padStart(5, '0') : defaults[i];
  });
  $('#btn-edit-delete').hidden = !med;
}
const slotIndex = (t) => ['sabah', 'öğle', 'akşam', 'gece'].indexOf(slotName(t));

$('#edit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#f-name').value.trim();
  if (!name) {
    $('#f-name-err').hidden = false; $('#f-name').setAttribute('aria-invalid', 'true');
    speaker.say('İlacın adını yazmalısın.', 'high'); $('#f-name').focus(); return;
  }
  $('#f-name-err').hidden = true; $('#f-name').removeAttribute('aria-invalid');
  const times = [...document.querySelectorAll('#f-times .time')]
    .filter((r) => r.querySelector('input[type=checkbox]').checked)
    .map((r) => r.querySelector('input[type=time]').value).filter(Boolean);
  const med = cabinet.upsertMed({ gtin: editing.gtin, name, nickname: $('#f-nick').value, times, note: $('#f-note').value, ingredient: editing.ingredient || undefined, atc: editing.atc || undefined, owner: $('#f-owner').value, paoDays: $('#f-pao').value });
  if (editing.parsed) cabinet.addBox(editing.gtin, editing.parsed);
  location.hash = '#/dolap';
  if (med.times.length) {
    speaker.say(`${med.nickname || speakableName(med.name)} dolabına kaydedildi. İlaç saatlerini takvimine alarm olarak eklemek ister misin?`, 'high');
    // Kullanıcı bu arada başka ekrana geçtiyse pencere yanlış ekranın üstünde açılmasın
    setTimeout(() => { if (currentView === 'cabinet') openReminder(med); }, 400);
  } else {
    speaker.say(`${med.nickname || speakableName(med.name)} dolabına kaydedildi.`, 'high');
    toast('Dolaba kaydedildi');
  }
});
$('#btn-edit-cancel').addEventListener('click', () => history.back());
$('#btn-edit-delete').addEventListener('click', () => {
  const med = cabinet.get(editing.gtin);
  if (!med) return;
  if (!confirm(`${med.nickname || displayName(med.name)} dolaptan çıkarılsın mı? Doz kayıtları da silinir.`)) return;
  cabinet.removeMed(editing.gtin);
  speaker.say('Dolaptan çıkardım.', 'high');
  location.hash = '#/dolap';
});

// Sesle yazma (destekleyen tarayıcılarda)
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const DIKTE_HATA = {
  'no-speech': 'Bir şey duymadım. Düğmeye basıp bip sesinden sonra söyle.',
  'not-allowed': 'Mikrofon izni yok. Telefonun ayarlarından bu site için mikrofona izin ver.',
  'service-not-allowed': 'Mikrofon izni yok. Telefonun ayarlarından bu site için mikrofona izin ver.',
  'audio-capture': 'Mikrofona ulaşamadım. Başka bir uygulama kullanıyor olabilir.',
  network: 'Sesle yazma internet istiyor; şu an bağlantı yok.',
};
/**
 * İlaç arama kutusuna sesle yazma. Telefonun tanıyıcısı ilaç adlarını bilmez; o yüzden tek bir yazıya güvenilmez:
 * tanıyıcının bütün seçenekleri aramaya verilir, önce tam eşleşen, yoksa listedeki adlara sesçe en yakın olan seçilir.
 */
async function aramayaYaz(secenekler) {
  let secilen = null;
  for (const s of secenekler) { if ((await db.search(s, 1)).length) { secilen = { yazi: s }; break; } }
  if (!secilen) {
    for (const s of secenekler) {
      const b = await db.searchSimilar(s, 5);
      if (b && (!secilen || b.puan < secilen.puan)) secilen = { yazi: s, puan: b.puan, ad: b.adlar[0] };
    }
  }
  const duyulan = secenekler[0];
  if (secilen?.ad) {
    // Bulunan adı ve söylenen sayıyı kutuya yaz: "parole 500" -> "Parol 500"
    const sayi = (secilen.yazi.match(/\d+(?:[.,]\d+)?/g) || []).join(' ');
    $('#q').value = `${displayName(secilen.ad)}${sayi ? ' ' + sayi : ''}`;
  } else $('#q').value = secilen?.yazi || duyulan;
  await runSearch();
  const { res = [], benzer } = sonArama || {};
  const ilk = res[0] ? ` İlki: ${speakableName(res[0].name)}.` : '';
  const adet = `${res.length === 30 ? '30 ya da daha fazla' : res.length} sonuç.`;
  if (secilen?.ad) return `"${duyulan}" duydum, ${displayName(secilen.ad)} olarak aradım. ${adet}${ilk}`;
  if (res.length) return benzer ? `"${duyulan}" duydum. Bu adla ilaç yok, benzer adları gösteriyorum. ${adet}${ilk}` : `${$('#q').value}. ${adet}${ilk}`;
  return `"${duyulan}" duydum, listede bulamadım. Daha yavaş söylemeyi ya da yazmayı dene.`;
}
if (SR) {
  document.querySelectorAll('[data-dictate]').forEach((btn) => {
    btn.hidden = false;
    let dinleyen = null;
    btn.addEventListener('click', () => {
      if (dinleyen) { try { dinleyen.stop(); } catch { /* yok */ } return; }      // ikinci dokunuş: dinlemeyi bitir
      const input = document.getElementById(btn.dataset.dictate);
      const rec = dinleyen = new SR();
      rec.lang = 'tr-TR'; rec.interimResults = false; rec.maxAlternatives = 5; rec.continuous = false;
      let sonuc = false, bekci = 0;
      const bitir = () => { clearTimeout(bekci); if (dinleyen === rec) dinleyen = null; btn.textContent = 'Sesle yaz'; oturumTuru('playback'); };
      speaker.stop();
      btn.textContent = 'Dinliyorum';
      rec.onresult = async (ev) => {
        const son = ev.results[ev.results.length - 1];
        const secenekler = [...new Set(Array.from(son, (a) => String(a.transcript || '').trim()).filter(Boolean))];
        if (!secenekler.length) return;
        sonuc = true;
        if (input.id === 'q') speaker.say(await aramayaYaz(secenekler), 'high');
        else { input.value = secenekler[0]; input.dispatchEvent(new Event('input', { bubbles: true })); speaker.say(`Yazdım: ${input.value}`, 'high'); }
      };
      rec.onend = () => { bitir(); if (!sonuc && !rec._hata) speaker.say(DIKTE_HATA['no-speech'], 'high'); };
      rec.onerror = (e) => { rec._hata = true; bitir(); if (e?.error !== 'aborted') speaker.say(DIKTE_HATA[e?.error] || 'Anlayamadım, tekrar dene.', 'high'); };
      // Mikrofon açıkken iPhone'un ses oturumu kayda izin vermeli; bitince yeniden müzik gibi çalar (js/sound.js)
      oturumTuru('auto');
      // Kısa bip: konuşmaya ne zaman başlanacağı ekran görmeden de anlaşılsın. Dinleme en çok 10 sn sürer.
      sound.tone(880, 70, 0.3);
      bekci = setTimeout(() => { try { rec.stop(); } catch { /* yok */ } }, 10000);
      try { rec.start(); } catch { rec._hata = true; bitir(); speaker.say('Sesle yazma başlatılamadı.', 'high'); }
    });
  });
}
const SETTING_BOXES = [['s-ocr', 'ocr'], ['s-atc', 'atcWarning'], ['s-screenspeech', 'screenSpeech'], ['s-touchread', 'touchRead'], ['s-guidance', 'guidance'], ['s-beeps', 'beeps'], ['s-haptics', 'haptics'], ['s-hapticguide', 'hapticGuide'], ['s-voice', 'voiceCommands'], ['s-zoom', 'zoom'], ['s-torch', 'autoTorch'], ['s-continuous', 'continuous']];

// ---------- sesli komutlar ----------
// Uygulama kendi sesini komut sanmasın diye yalnızca konuşma bittikten sonra, kısa bir süre dinlenir.
let rec = null;
const COMMANDS = [
  { re: /\bald[ıi]m\b|\baldım\b|kaydet/, btn: '#btn-taken', again: true },
  { re: /yavaş/, run: () => sayslow(), again: true },
  { re: /tekrar|bir daha|anlamad/, run: () => lastScan && speaker.say(lastScan.ev.speech, 'high'), again: true },
  { re: /\byeni\b|okut|tara|başka/, btn: '#btn-again' },
  { re: /bitti/, btn: '#btn-box-done', again: true },
  { re: /açt[ıi]m/, btn: '#btn-opened', again: true },
  { re: /gönder|paylaş/, btn: '#btn-share' },
  { re: /dolab/, run: () => { location.hash = '#/dolap'; } },
];
function stopListening() {
  if (rec) { try { rec.abort(); } catch { /* yok */ } rec = null; oturumTuru('playback'); }
  const ind = document.getElementById('listen-ind');
  if (ind) ind.hidden = true;
}
function listenCommands() {
  if (!SR || !settings.voiceCommands || settings.mode === 'ekranokuyucu' || currentView !== 'result') return;
  stopListening();
  rec = new SR();
  rec.lang = 'tr-TR'; rec.interimResults = false; rec.maxAlternatives = 3; rec.continuous = false;
  const me = rec;
  rec.onresult = (e) => {
    const alts = [...e.results[0]].map((a) => a.transcript.toLocaleLowerCase('tr-TR'));
    const cmd = COMMANDS.find((c) => alts.some((a) => c.re.test(a)));
    stopListening();
    if (!cmd) { speaker.say('Anlayamadım. Düğmeleri de kullanabilirsin.', 'high'); return; }
    if (cmd.btn) {
      const b = $(cmd.btn);
      if (!b || b.hidden) { speaker.say('Bu kutu için bu işlem yok.', 'high'); return; }
      b.click();
    } else cmd.run();
    if (cmd.again) speaker.onend = () => { speaker.onend = null; listenCommands(); };
  };
  rec.onerror = () => { if (rec === me) stopListening(); };
  rec.onend = () => { if (rec === me) stopListening(); };
  $('#listen-ind').hidden = false;
  sound.tone(880, 70, 0.3);
  oturumTuru('auto');                // mikrofon açıkken iPhone'un ses oturumu kayda izin vermeli
  try { rec.start(); } catch { stopListening(); }
}

// ---------- doz raporu ----------
$('#btn-report').addEventListener('click', () => {
  const rep = cabinet.adherence();
  $('#rp-rate').textContent = rep.planned ? `%${Math.round(100 * rep.rate)} (${rep.taken}/${rep.planned} doz)` : 'Henüz veri yok';
  $('#rp-text').replaceChildren(...adherenceText(rep, { forShare: true }).split('\n').slice(1).map((l) => Object.assign(document.createElement('p'), { textContent: l })));
  const d = $('#report-dialog');
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  speaker.say(adherenceText(rep), 'high');
});
$('#btn-rp-say').addEventListener('click', () => speaker.say(adherenceText(cabinet.adherence()), 'high'));
$('#btn-rp-share').addEventListener('click', () => shareText(adherenceText(cabinet.adherence(), { forShare: true })));
$('#btn-rp-close').addEventListener('click', () => $('#report-dialog').close?.());

// ---------- ayarlar ----------
async function renderSettings() {
  document.querySelectorAll('input[name="s-mode"]').forEach((r) => { r.checked = r.value === settings.mode; });
  document.querySelectorAll('input[name="s-theme"]').forEach((r) => { r.checked = r.value === settings.theme; });
  document.querySelectorAll('input[name="s-size"]').forEach((r) => { r.checked = +r.value === +(settings.textScale || 1); });
  document.querySelectorAll('input[name="s-vib"]').forEach((r) => { r.checked = +r.value === +(settings.vibStrength || 1.6); });
  $('#s-vib-note').hidden = 'vibrate' in navigator;
  $('#s-rate').value = settings.rate; $('#s-rate-out').textContent = settings.rate.toFixed(1);
  for (const [id, key] of SETTING_BOXES) $('#' + id).checked = !!settings[key];
  $('#s-voice-row').hidden = !SR;
  $('#s-voice-note').hidden = !SR || settings.mode !== 'ekranokuyucu';
  $('#btn-restore-db').hidden = !db.bundleDisabled();
  renderVoices();
  const n = await db.count();
  const bv = db.bundledVersion();
  const bvText = bv ? ` Uygulamayla gelen liste: TİTCK Ruhsatlı Beşeri Tıbbi Ürünler Listesi, ${new Date(bv).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}.` : '';
  $('#db-count').textContent = n ? `Yüklü listede ${n.toLocaleString('tr-TR')} ilaç var.${bvText}` : 'Henüz ilaç listesi yüklenmedi.';
  $('#app-version').textContent = VERSION;
  renderDiag();
}

function voiceLabel(v, i) {
  const net = v.localService === false;
  return `${v.name}${i === 0 ? ' (en iyisi)' : ''}${net ? ' · internet ister' : ''}`;
}
function renderVoices() {
  const sel = $('#s-voicepick');
  const vs = speaker.voices;
  sel.replaceChildren(
    Object.assign(document.createElement('option'), { value: '', textContent: kendiSesiVar() ? `Otomatik: İlaçSes'in kendi sesi${kendi.durum === 'iniyor' ? ` (iniyor, yüzde ${Math.round(kendi.oran * 100)})` : kendi.durum === 'hata' ? ` (yüklenemedi, şimdilik ${vs[0]?.name || 'telefonun sesi'})` : ''}` : vs.length ? `Otomatik: ${vs[0].name}` : 'Otomatik' }),
    ...vs.map((v, i) => Object.assign(document.createElement('option'), { value: v.voiceURI, textContent: voiceLabel(v, i) })),
  );
  sel.value = vs.some((v) => v.voiceURI === settings.voiceURI) ? settings.voiceURI : '';
  sel.disabled = !vs.length && !kendiSesiVar();
  $('#voice-info').textContent = speaker.kendiKonusur ? 'Şu an uygulamanın kendi sesi konuşuyor. Telefonda kalıyor, internet istemiyor. Telefonunun bir sesini tercih edersen listeden seçebilirsin.'
    : kendi.durum === 'iniyor' && settings.voiceURI === '' ? `Uygulamanın kendi sesi iniyor (yüzde ${Math.round(kendi.oran * 100)}, bir kerelik yaklaşık 18 MB). Bitene kadar telefonun sesi konuşur.`
    : !speaker.supported ? 'Bu tarayıcı konuşamıyor. Ekran okuyucu seçeneğini kullan.'
    : !vs.length ? 'Telefonda Türkçe ses bulunamadı. Aşağıdaki adımlarla Türkçe ses indir.'
      : `Telefonunda ${vs.length} Türkçe ses var. Şu an konuşan: ${speaker.voice?.name}. Beğenmezsen listeden başka birini seçip "Sesi dene"ye bas.`;
}
speaker.onvoices = () => { if (currentView === 'settings') renderVoices(); };
$('#s-voicepick').addEventListener('change', (e) => {
  settings.voiceURI = e.target.value; saveSettings(); renderVoices();
  speaker.say(`Bu ses seçildi. ${speakableName('PAROL 500 MG 20 TB')}. Son kullanma tarihi Mart 2027.`, 'high');
});

function renderDiag() {
  const caps = scanner.caps || {};
  $('#diag').textContent = [
    `Sürüm: ${VERSION}`,
    `Güvenli bağlam (https): ${isSecureContext}`,
    `Yerleşik barkod okuyucu: ${'BarcodeDetector' in window ? 'var' : 'yok'}`,
    `Konuşma: ${speaker.supported ? (speaker.voice ? speaker.voice.name + ' (' + speaker.voice.lang + (speaker.voice.localService === false ? ', ağ sesi' : '') + ')' : 'Türkçe ses yok') : 'desteklenmiyor'}`,
    `Türkçe ses sayısı: ${speaker.voices.length}`,
    `Uygulamanın kendi sesi: ${!kendi.destekli ? 'tarayıcı desteklemiyor' : { yok: settings.voiceURI ? 'kapalı (telefonun sesi seçili)' : 'henüz inmedi', iniyor: `iniyor, yüzde ${Math.round(kendi.oran * 100)}`, hazir: 'hazır', hata: `yüklenemedi (${kendi.hataMesaji})` }[kendi.durum]}`,
    `Sesle yazma: ${SR ? 'var' : 'yok'}`,
    `Titreşim: ${sound.titresimTuru}`,
    `Ses çıkışı (bip ve kendi ses): ${sound.durum}${navigator.audioSession ? `, oturum ${navigator.audioSession.type}` : ''}`,
    `Son konuşma: ${kendi.olcum.son ? `${kendi.olcum.son.sonuc}; başlarken çıkış ${kendi.olcum.son.cikis}${kendi.olcum.son.ilkSesMs != null ? `, ilk ses ${kendi.olcum.son.ilkSesMs} ms` : ''}` : (speaker.kendiKonusur ? 'henüz yok' : 'telefonun sesi')}`,
    `Kamera yakınlaştırma: ${caps.zoom ? `${caps.zoom.min}-${caps.zoom.max}` : 'bilinmiyor (tarama açıkken bakılır)'}`,
    `Fener: ${caps.torch ? 'var' : 'bilinmiyor/yok'}`,
    `Çözülen kare: ${scanner.stats.decodes}, son çözme süresi: ${Math.round(scanner.stats.decodeMs)} ms`,
  ].join('\n');
}

document.querySelectorAll('input[name="s-mode"]').forEach((r) => r.addEventListener('change', () => {
  settings.mode = r.value; saveSettings();
  $('#s-voice-note').hidden = !SR || settings.mode !== 'ekranokuyucu';
  speaker.say(r.value === 'ses' ? 'Bundan sonra ben konuşacağım.' : 'Bundan sonra ekran okuyucun okuyacak.', 'high');
}));
document.querySelectorAll('input[name="s-theme"]').forEach((r) => r.addEventListener('change', () => { settings.theme = r.value; saveSettings(); }));
document.querySelectorAll('input[name="s-size"]').forEach((r) => r.addEventListener('change', () => { settings.textScale = +r.value; saveSettings(); }));
// Seçince örnek titreşim: kullanıcı farkı hemen hissetsin
document.querySelectorAll('input[name="s-vib"]').forEach((r) => r.addEventListener('change', () => { settings.vibStrength = +r.value; saveSettings(); sound.vibrate([80, 120, 80]); }));
$('#s-rate').addEventListener('input', (e) => { settings.rate = +e.target.value; $('#s-rate-out').textContent = settings.rate.toFixed(1); saveSettings(); });
// Bip ve titreşim denemesi: çalışmıyorsa nedenini söyler (ses çıkışı kapalı mı, telefon titreşim veriyor mu)
$('#btn-test-beep').addEventListener('click', () => {
  speaker.stop(); sound.unlock();
  const eskiAcik = sound.enabled, eskiTit = sound.haptics;
  sound.enabled = true; sound.haptics = true; sound.success(); sound.enabled = eskiAcik; sound.haptics = eskiTit;
  setTimeout(() => {
    const tit = { var: 'Titreşim de verdim.', 'dokunuş tıkı': 'Bu telefonda titreşim yok; iPhone yalnızca düğmeye dokunduğun anda kısa bir tık verir.', yok: 'Bu tarayıcı titreşim veremiyor.' }[sound.titresimTuru];
    const metin = sound.durum === 'running'
      ? `Üç bip çaldım. ${tit} Bipleri duymadıysan telefonun ses düzeyini aç.`
      : 'Ses çıkışı açılamadı. Ekrana bir kez dokunup yeniden dene.';
    $('#s-beep-note').textContent = metin;
    if (settings.mode === 'ses') speaker.say(metin, 'high');
  }, 700);
});
$('#btn-test-voice').addEventListener('click', () => speaker.say(`${speakableName('PAROL 500 MG 20 TB')}. Son kullanma tarihi Mart 2027.`, 'high'));
for (const [id, key] of SETTING_BOXES) {
  $('#' + id).addEventListener('change', (e) => {
    settings[key] = e.target.checked; saveSettings();
    if (key === 'voiceCommands' && e.target.checked) speaker.say('Sesli komutlar açık. Sonucu okuduktan sonra seni dinlerim. Aldım, tekrar, yeni, bitti, açtım ya da gönder diyebilirsin.', 'high');
    if (key === 'hapticGuide' && e.target.checked) sound.vibrate([40, 80, 60, 60, 90]);
    if (key === 'beeps' && e.target.checked) sound.tone(900, 70, 0.4);            // açınca örnek bir bip
    if (key === 'haptics' && e.target.checked) sound.vibrate([80, 120, 80]);
    if (key === 'touchRead' && e.target.checked) speaker.say('Dokununca oku açık. Bir düğmeye bir kez dokununca adını söylerim, seçmek için tekrar dokun.', 'high');
  });
}

$('#file-db').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  const st = $('#db-status');
  try {
    const res = await db.importFile(f, (m) => { st.textContent = m; });
    st.textContent = `${res.products.length.toLocaleString('tr-TR')} ilaç eklendi${res.skipped ? `, ${res.skipped} satır atlandı` : ''}.`;
    speaker.say(st.textContent, 'high');
    renderSettings();
  } catch (err) {
    st.textContent = `Yüklenemedi: ${err.message}`;
    speaker.say(st.textContent, 'high');
  }
});
$('#btn-demo-db').addEventListener('click', async () => {
  const list = await db.loadDemo();
  $('#db-status').textContent = `${list.length} demo ilacı eklendi. Demo karekodlarını "Demo karekodları" sayfasında bulabilirsin.`;
  speaker.say($('#db-status').textContent, 'high');
  renderSettings();
});
$('#btn-clear-db').addEventListener('click', async () => {
  if (!confirm('Yüklü ilaç listesi silinsin mi? Dolabın etkilenmez.')) return;
  await db.clearProducts(); db.setBundleEnabled(false); renderSettings();
  speaker.say('İlaç listesini sildim. Uygulamayla gelen listeyi istersen geri yükleyebilirsin.', 'high');
});
$('#btn-restore-db').addEventListener('click', async () => {
  db.setBundleEnabled(true);
  const st = $('#db-status');
  st.textContent = 'Liste yükleniyor';
  await db.clearProducts();
  const n = await db.ensureBundled((d, t) => { st.textContent = `Liste yükleniyor: ${Math.round(100 * d / t)}%`; });
  st.textContent = n ? `İlaç listesi yüklendi: ${n.toLocaleString('tr-TR')} ilaç.` : 'Liste yüklenemedi. İnternet bağlantını kontrol et.';
  speaker.say(st.textContent, 'high');
  renderSettings();
});
// ---------- parolalı yedek ----------
// Parola penceresi: kip 'indir' (yeni parola) ya da 'ac' (yedeğin parolası). Sonuç her iki kipte de söylenir.
function askPassword(kind) {
  const d = $('#pass-dialog'), pass = $('#pd-pass'), err = $('#pd-err');
  $('#pd-h').textContent = kind === 'indir' ? 'Yedeğe parola koy' : 'Yedeğin parolası';
  $('#pd-desc').textContent = kind === 'indir'
    ? `En az ${MIN_PASSWORD} karakterlik bir parola yaz. Yedeği açmak için bu parola gerekecek; unutursan yedek açılamaz.`
    : 'Bu yedek parolayla şifrelenmiş. Yedeği alırken yazdığın parolayı yaz.';
  $('#pd-ok').textContent = kind === 'indir' ? 'Yedeği indir' : 'Yedeği aç';
  pass.value = ''; pass.type = 'password'; $('#pd-show').checked = false;
  pass.autocomplete = kind === 'indir' ? 'new-password' : 'current-password';
  err.hidden = true; pass.removeAttribute('aria-invalid');
  return new Promise((resolve) => {
    const done = (v) => { $('#pass-form').onsubmit = null; $('#pd-cancel').onclick = null; d.onclose = null; if (d.open) d.close(); resolve(v); };
    $('#pass-form').onsubmit = (e) => {
      e.preventDefault();
      if (kind === 'indir' && pass.value.length < MIN_PASSWORD) {
        err.textContent = `Parola en az ${MIN_PASSWORD} karakter olmalı.`; err.hidden = false;
        pass.setAttribute('aria-invalid', 'true'); speaker.say(err.textContent, 'high'); pass.focus(); return;
      }
      done(pass.value);
    };
    $('#pd-cancel').onclick = () => done(null);
    d.onclose = () => done(null);
    d.showModal(); pass.focus();
    speaker.say($('#pd-desc').textContent, 'normal');
  });
}
$('#pd-show').addEventListener('change', (e) => { $('#pd-pass').type = e.target.checked ? 'text' : 'password'; });

$('#btn-export').addEventListener('click', async () => {
  const pw = await askPassword('indir');
  if (pw == null) return;
  speaker.say('Yedek şifreleniyor.', 'high');
  const text = await encryptBackup(cabinet.exportJson(), pw);
  const blob = new Blob([text], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `ilacses-yedek-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  speaker.say('Parolalı yedek indirildi. Parolanı unutma.', 'high'); toast('Parolalı yedek indirildi');
});
$('#file-backup').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  try {
    let text = await f.text();
    if (isEncryptedBackup(text)) {
      const pw = await askPassword('ac');
      if (pw == null) return;
      text = await decryptBackup(text, pw);
    }
    cabinet.importJson(text);                 // eski, parolasız yedekler de açılır
    await vault.flush();
    speaker.say('Yedek geri yüklendi.', 'high'); toast('Yedek geri yüklendi');
  } catch (err) { speaker.say(err.message, 'high'); toast(err.message); }
});
$('#btn-reset').addEventListener('click', async () => {
  if (!confirm('Dolap, doz kayıtları, ilaç listesi ve ayarlar silinsin mi? Bu geri alınamaz.')) return;
  cabinet.clear(); clearScans(); await vault.flush(); await db.clearProducts(); db.setBundleEnabled(true);
  try { localStorage.removeItem(SETTINGS_KEY); sessionStorage.clear(); } catch { /* yok */ }
  location.hash = '#/'; location.reload();
});

// ---------- ilk açılış ----------
function firstRun() {
  if ((settings.onboardVersion || 0) >= 2) return;
  const d = $('#first-run');
  if (!d.showModal) { settings.onboarded = true; settings.onboardVersion = 2; saveSettings(); return; }
  $('#fr-start').addEventListener('click', () => {
    unlock();
    $('#fr-step1').hidden = true; $('#fr-step2').hidden = false;
    $('#fr-h').focus();
    speaker.say('Hoş geldin. Uygulamayı nasıl kullanacağını seç. Ekranda üst üste üç büyük düğme var. En üstteki: Ekranı göremiyorum, uygulama konuşsun. Ortadaki: Ekranı görebiliyorum. En alttaki: TalkBack ya da VoiceOver kullanıyorum. Ekranı göremiyorsan en üsttekine dokun.', 'high');
  });
  d.querySelectorAll('#fr-step2 button').forEach((b) => b.addEventListener('click', () => {
    unlock();
    const v = b.value;
    settings.mode = v === 'ekranokuyucu' ? 'ekranokuyucu' : 'ses';
    settings.touchRead = v === 'gormez'; settings.screenSpeech = v === 'gormez';
    settings.onboarded = true; settings.onboardVersion = 2; saveSettings();
    d.close();
    speaker.say(v === 'gormez'
      ? 'Tamam. Her ekranda neresi olduğunu söyleyeceğim. Bir düğmeye bir kez dokununca adını söylerim; seçmek için tekrar dokun. "Kutuyu okut" düğmesi ekranın üst yarısında. Sağ üst köşedeki düğme ekranı baştan anlatır.'
      : v === 'ses' ? 'Hazırım. "Kutuyu okut" düğmesine basınca kamera açılır.'
        : 'Hazırım. Bundan sonra mesajlar ekran okuyucuna gider.', 'high');
  }));
  d.showModal();
}

// ---------- servis çalışanı (çevrimdışı) ----------
// Yeni sürüm indirilince bekler. Kullanıcıya hem ekranda hem sesle (ya da ekran okuyucuyla) haber verilir;
// "Şimdi güncelle"ye basınca yeni sürüm etkinleşir ve sayfa yenilenir. Tarama sırasında haber verilmez.
function offerUpdate() {
  if (!waitingWorker || currentView === 'scan') return;
  $('#update-bar').hidden = false;
  if (!updateAnnounced) {
    updateAnnounced = true;
    speaker.say('Uygulamanın yeni sürümü hazır. Güncellemek için ekranın altındaki "Şimdi güncelle" düğmesine bas.', 'normal');
  }
}
if ('serviceWorker' in navigator && isSecureContext) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !waitingWorker) return;      // ilk kurulumda yenileme yok
    reloading = true; location.reload();
  });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const consider = (w) => { if (w && navigator.serviceWorker.controller) { waitingWorker = w; offerUpdate(); } };
    consider(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') consider(w); });
    });
    // Uygulama uzun süre açık kalırsa (dolap ekranı) saatte bir ve sekmeye dönünce yeni sürüm var mı bak
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
$('#btn-update').addEventListener('click', () => {
  if (waitingWorker) waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  else location.reload();
});

const bundleReady = db.ensureBundled((done, total) => {
  const hint = $('#db-hint');
  if (currentView === 'home') { hint.hidden = false; hint.textContent = `İlaç listesi hazırlanıyor: ${Math.round(100 * done / total)}%`; }
}).then(async (n) => {
  // Dolaptaki eski kayıtlara listeden etken madde ekle (aynı etken madde uyarısı için)
  for (const m of cabinet.meds) {
    if (!m.ingredient || !m.atc) {
      const p = await db.lookup(m.gtin);
      if (p?.ingredient && !m.ingredient) cabinet.setIngredient(m.gtin, p.ingredient);
      if (p?.atc && !m.atc) cabinet.setAtc(m.gtin, p.atc);
    }
  }
  if (currentView === 'home') renderHome();
  if (n && currentView === 'settings') renderSettings();
});

// ---------- konuşmayı durdurma (WCAG 1.4.2) ----------
// Uzun konuşmayı başlatan düğme konuşma sürerken "Sustur" olur; Escape tuşu da susturur.
const SAY_BTNS = ['#btn-say-again', '#btn-say-slow', '#btn-summary-say', '#btn-help-say', '#btn-cab-say', '#btn-rp-say', '#btn-screen-say'];
let talkingBtn = null;
// Simgeli düğmede yazı yok: "Sustur" erişilebilir ada ve basılı durumuna yazılır
const isIcon = (b) => b.classList.contains('topnav__say');
function relabel(b, talking) {
  if (isIcon(b)) { b.setAttribute('aria-label', talking ? 'Sustur' : b.dataset.label); b.setAttribute('aria-pressed', String(talking)); }
  else b.textContent = talking ? 'Sustur' : b.dataset.label;
}
function setTalking(btn) {
  if (talkingBtn && talkingBtn !== btn) relabel(talkingBtn, false);
  talkingBtn = settings.mode === 'ses' && speaker.supported ? btn : null;
  if (talkingBtn) relabel(talkingBtn, true);
}
speaker.onbusy = (busy) => {
  if (!busy && talkingBtn) { relabel(talkingBtn, false); talkingBtn = null; }
};
for (const sel of SAY_BTNS) {
  const b = $(sel);
  b.dataset.label = isIcon(b) ? b.getAttribute('aria-label') : b.textContent;
  // Yakalama aşamasında: konuşuyorsa yalnızca sustur, düğmenin asıl işini yapma
  b.addEventListener('click', (e) => { if (talkingBtn === b) { e.stopImmediatePropagation(); speaker.onend = null; speaker.stop(); } }, true);
  b.addEventListener('click', () => { if (!talkingBtn) setTalking(b); });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && talkingBtn) { speaker.onend = null; speaker.stop(); } });

// Test ve otomasyon için küçük bir kapı
globalThis.ilacses = { scanner, cabinet, speaker, kendi, sound, db, showResult, settings, VERSION, listenCommands, vault, listScans, get view() { return currentView; } };

route();
firstRun();
let wasScanning = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    wasScanning = (scanner.running || !!scanner._starting) && currentView === 'scan';
    if (scanner.running || scanner._starting) scanner.stop();
    speaker.stop();
  } else if (wasScanning && currentView === 'scan') {
    wasScanning = false;
    startScan({ auto: true });
  } else if (currentView === 'home') renderHome();
});
// Ana sayfa açık kalırsa doz durumu ("Bekliyor" → "Zamanı geldi") kendiliğinden güncellensin
setInterval(() => { if (currentView === 'home' && !document.hidden) renderHome(); }, 60000);

