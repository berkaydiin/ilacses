// Demo karekod sayfası (demo.html). Sıkı CSP satır içi betiğe izin vermediği için ayrı dosyada.
import { expiryText, displayName } from './tr.js';
import { parseGs1Date } from './gs1.js';
const r = await fetch('data/demo.json'); const demo = await r.json();
const offsets = [420, 16, -40, 700];
const ymd = (d) => String(d.getFullYear() % 100).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const sheet = document.getElementById('sheet'); sheet.textContent = '';
demo.products.forEach((p, i) => {
  const d = new Date(); d.setDate(d.getDate() + offsets[i % offsets.length]);
  const exp = ymd(d);
  const serial = 'DEMO' + (i + 1) + Math.random().toString(36).slice(2, 8).toUpperCase();
  const text = `(01)${p.gtin}(21)${serial}(17)${exp}(10)D24${String(i + 1).padStart(2, '0')}`;
  const box = document.createElement('article'); box.className = 'box';
  const c = document.createElement('canvas');
  try { bwipjs.toCanvas(c, { bcid: 'gs1datamatrix', text, scale: 6, paddingwidth: 3, paddingheight: 3, backgroundcolor: 'FFFFFF' }); } catch (e) { console.error(e); }
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${p.name} için demo karekod`);
  const off = offsets[i % offsets.length];
  const tone = off < 0 ? 'danger' : off < 30 ? 'warning' : 'ok';
  const info = document.createElement('div');
  info.innerHTML = `<h2></h2><p></p><span class="tag is-${tone}"></span>`;
  info.querySelector('h2').textContent = displayName(p.name);
  info.querySelector('p').textContent = `Son kullanma: ${expiryText(parseGs1Date(exp))}`;
  info.querySelector('.tag').textContent = off < 0 ? 'Tarihi geçmiş' : off < 30 ? 'Tarihi yaklaşıyor' : 'Geçerli';
  box.append(c, info); sheet.append(box);
});
document.getElementById('btn-print').addEventListener('click', () => print());
