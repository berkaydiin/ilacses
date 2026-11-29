// Tanıtım sayfasındaki canlı deneme: kamera yerine örnek karekod kullanılır, gerisi uygulamanın
// gerçek kodudur (GS1 çözümleme, dolap kararı, Türkçe okunuş, sesler).
import { parseGs1, gtinCheckDigit } from './gs1.js';
import { Cabinet, evaluateScan } from './cabinet.js';
import { Sound } from './sound.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const gt = (n) => { const b = '02000000' + String(n).padStart(5, '0'); return b + gtinCheckDigit(b); };
const ymd = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return String(d.getFullYear() % 100).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };

// Örnek ilaçlar (demo GTIN'leri gerçek ürünlerle çakışmaz)
const PRODUCTS = {
  [gt(1)]: { name: 'PARASETAMOL 500 MG 20 TB', ingredient: 'parasetamol' },
  [gt(2)]: { name: 'AMLODIPIN 5 MG 30 TB', ingredient: 'amlodipin besilat' },
  [gt(3)]: { name: 'METFORMIN 1000 MG 60 FTB', ingredient: 'metformin hidroklorür' },
  [gt(5)]: { name: 'MINOSET 500 MG 30 TABLET', ingredient: 'paracetamol' },
};

// Hazır bir ilaç dolabı: tansiyon ilacı dolapta, doz saati şu an; parasetamol de dolapta
function presetCabinet() {
  const c = new Cabinet(mem());
  const now = new Date();
  const hh = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  c.upsertMed({ gtin: gt(2), name: PRODUCTS[gt(2)].name, nickname: 'Tansiyon ilacım', times: [hh], ingredient: PRODUCTS[gt(2)].ingredient });
  c.upsertMed({ gtin: gt(1), name: PRODUCTS[gt(1)].name, nickname: 'Baş ağrısı ilacım', ingredient: PRODUCTS[gt(1)].ingredient });
  return c;
}

export const CASES = {
  tansiyon: { gtin: gt(2), serial: 'DEMO2B9M4X', exp: ymd(420), batch: 'D2402' },
  gecmis: { gtin: gt(3), serial: 'DEMO3C3P8Z', exp: ymd(-40), batch: 'D2403' },
  ayni: { gtin: gt(5), serial: 'DEMO5E7T2K', exp: ymd(300), batch: 'D2405' },
};

const sound = new Sound();
let voice = null;
const pickVoice = () => {
  const vs = globalThis.speechSynthesis?.getVoices?.() || [];
  voice = vs.find((v) => /^tr/i.test(v.lang)) || null;
};
if (globalThis.speechSynthesis) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }

export function run(key, { speak = true } = {}) {
  const c = CASES[key];
  const hri = `(01)${c.gtin}(21)${c.serial}(17)${c.exp}(10)${c.batch}`;
  const parsed = parseGs1(hri);
  const ev = evaluateScan(parsed, PRODUCTS[c.gtin], presetCabinet(), new Date());
  if (speak) {
    sound.unlock();
    if (ev.level === 'danger') sound.danger(); else if (ev.level === 'warning') sound.warning(); else sound.success();
    if (globalThis.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(ev.speech);
      u.lang = 'tr-TR'; if (voice) u.voice = voice;
      setTimeout(() => speechSynthesis.speak(u), ev.level === 'danger' ? 1100 : 450);
    }
  }
  return { hri, ev };
}

export function stop() { globalThis.speechSynthesis?.cancel(); }
export const hasTurkishVoice = () => !!voice;
