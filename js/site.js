// Tanıtım sitesi: mobil menü, bölüm vurgusu ve canlı deneme
import { run, stop, hasTurkishVoice } from './tanitim-demo.js';

const $ = (s) => document.querySelector(s);
const lang = document.documentElement.lang;
const T = lang === 'en'
  ? { noVoice: 'Your browser has no Turkish voice, so the result is shown as text only. The app speaks Turkish.', menu: 'Menu', close: 'Close' }
  : { noVoice: 'Tarayıcında Türkçe ses yok; sonuç yalnızca yazılı gösteriliyor.', menu: 'Menü', close: 'Kapat' };

// Mobil menü
const btn = $('.menu-btn'), nav = $('#menu');
btn?.addEventListener('click', () => {
  const open = btn.getAttribute('aria-expanded') !== 'true';
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? T.close : T.menu;
  nav.classList.toggle('is-open', open);
});
nav?.addEventListener('click', (e) => {
  if (e.target.closest('a') && btn.getAttribute('aria-expanded') === 'true') btn.click();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn?.getAttribute('aria-expanded') === 'true') { btn.click(); btn.focus(); } });

// Kaydırınca üst çubuğa ince çizgi; görünen bölümün menüde işaretlenmesi
const top = $('.top');
addEventListener('scroll', () => top.classList.toggle('is-scrolled', scrollY > 8), { passive: true });
const links = [...document.querySelectorAll('.nav a[href^="#"]')];
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    for (const a of links) {
      if (a.getAttribute('href') === `#${en.target.id}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  }
}, { rootMargin: '-45% 0px -50% 0px' });
links.forEach((a) => { const sec = document.querySelector(a.getAttribute('href')); if (sec) io.observe(sec); });

// Canlı deneme
const boxes = [...document.querySelectorAll('.box')];
const glossEN = {
  tansiyon: 'In English: "My blood pressure pill. Amlodipine 5 mg, 30 tablets. Active ingredient: amlodipine besylate. Expiry date … The dose is due now and you have not taken it yet."',
  gecmis: 'In English: "Warning. This box has expired … Do not use this medicine. Do not throw it in the bin or the sink; ask your pharmacist." Then the name follows.',
  ayni: 'In English: "Warning. This medicine contains the same active ingredient as the headache pill in your cabinet: paracetamol. Ask your pharmacist or doctor before taking them together."',
};
boxes.forEach((b) => b.addEventListener('click', () => {
  boxes.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  const { hri, ev } = run(b.dataset.case);
  $('#demo-code').textContent = hri;
  // Telefonda sonuç kutuların altında kalıyor: sonuca kaydır
  if (matchMedia('(max-width: 900px)').matches) {
    $('.demo__out').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  const sp = $('#demo-speech');
  sp.textContent = ev.speech;
  sp.classList.toggle('is-danger', ev.level === 'danger');
  const notes = [];
  if (lang === 'en') notes.push(glossEN[b.dataset.case]);
  setTimeout(() => {
    if (!hasTurkishVoice()) notes.push(T.noVoice);
    $('#demo-voice').textContent = notes.join(' ');
  }, 300);
}));
$('#demo-stop')?.addEventListener('click', stop);

// Jüri kiti: tanıtım metnini panoya kopyala
document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const text = document.getElementById(b.dataset.copy)?.textContent.trim() || '';
  const ok = b.parentElement.querySelector('.kit__ok');
  const en = document.documentElement.lang === 'en';
  try {
    await navigator.clipboard.writeText(text);
    if (ok) ok.textContent = en ? 'Copied.' : 'Kopyalandı.';
  } catch {
    // Pano izni yoksa metni seçili bırak; kullanıcı kendisi kopyalasın
    const r = document.createRange(); r.selectNodeContents(document.getElementById(b.dataset.copy));
    getSelection().removeAllRanges(); getSelection().addRange(r);
    if (ok) ok.textContent = en ? 'Text selected. Press Ctrl+C to copy.' : 'Metin seçildi. Kopyalamak için Ctrl+C.';
  }
  setTimeout(() => { if (ok) ok.textContent = ''; }, 4000);
}));
