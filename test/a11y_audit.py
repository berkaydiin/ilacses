"""WCAG 2.1 AA denetimi: axe'ın tek başına yakalayamadığı ölçütleri de ölçer.

Her ekran için, açık ve yüksek karşıtlık temasında, 390 px telefon, 320 px dar ekran ve yatay telefonda:
  - axe-core (wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa, best-practice)
  - 1.4.10 yeniden akış: 320 px'de yatay kaydırma yok
  - 1.4.12 metin aralığı: satır 1.5, harf 0.12em, kelime 0.16em, paragraf 2em verilince taşma ya da kesilme yok
  - 2.5.8 hedef boyutu (WCAG 2.2): düğmeler en az 24 px; proje hedefi 44 px
  - 2.1.1 / 2.1.2 / 2.4.7 klavye: her etkileşimli öğeye Tab ile ulaşılır, tuzak yok, odak çerçevesi görünür
  - 2.4.2 sayfa başlığı: her ekranın kendi başlığı var
  - 1.3.4 yön: manifest ekranı dikeye kilitlemiyor, yatay telefonda taşma yok
  - 1.4.11 metin dışı karşıtlık: odak çerçevesi ve yazı kutusu kenarı zeminle en az 3:1
  - 4.1.2 ad, rol, değer: erişilebilirlik ağacında adı boş etkileşimli öğe yok

Çalıştırma:  python3 -m http.server 8765 &   python3 test/a11y_audit.py
Çıktı: test/a11y-sonuc.json ve ekrana özet
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
AXE = (ROOT / 'node_modules/axe-core/axe.min.js').read_text()
BASE = 'http://localhost:8765/'
CAM = '/tmp/ilacses-cam.y4m'
FAKE = """
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false,
  getVoices() { return [{ name: 'Türkçe', lang: 'tr-TR' }]; }, addEventListener() {}, cancel() {}, speak(u) { setTimeout(() => u.onend && u.onend(), 50); } } });
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
"""

SPACING_CSS = """* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; }
p, li, dd { margin-bottom: 2em !important; }"""

JS_TARGETS = """() => {
  const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, label.file-btn, [role=button], [tabindex]:not([tabindex="-1"])';
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    if (el.matches('input.sr-only, .sr-only')) continue;            // dosya seçici: tıklanan yer etiketi
    if (el.closest('[hidden], dialog:not([open])')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden') continue;
    // Metin içindeki bağlantılar 2.5.8'den muaf (satır içi)
    const inline = el.tagName === 'A' && cs.display === 'inline' && el.closest('p, li, dd, td');
    // Onay kutusu ve radyo: tıklanabilir alan onları saran etiket
    let w = r.width, h = r.height;
    if (el.matches('input[type=checkbox], input[type=radio]')) { const l = el.closest('label'); if (l) { const lr = l.getBoundingClientRect(); w = lr.width; h = lr.height; } }
    out.push({ tag: el.tagName.toLowerCase(), text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(w), h: Math.round(h), inline: !!inline });
  }
  return out;
}"""

JS_CLIPPED = """() => {
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[hidden], dialog:not([open]), .sr-only, .vh, .vh-narrow, svg, video, canvas, pre')) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.right > innerWidth + 1 && cs.position !== 'fixed') bad.push('taşan: ' + el.tagName + '.' + el.className + ' ' + (el.textContent || '').trim().slice(0, 30));
    const hides = ['hidden', 'clip'].includes(cs.overflowX) || ['hidden', 'clip'].includes(cs.overflowY);
    if (hides && el.textContent.trim() && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)
        && !el.matches('.camera, .phone, .shot, .toast'))
      bad.push('kesilen: ' + el.tagName + '.' + el.className + ' ' + el.textContent.trim().slice(0, 30));
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.unshift('yatay kaydırma: ' + document.documentElement.scrollWidth + 'px');
  return [...new Set(bad)].slice(0, 8);
}"""

JS_FOCUSABLES = """() => { document.querySelectorAll('[data-a11y-id]').forEach(e => delete e.dataset.a11yId); return [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"])')]
  .filter(el => { if (el.closest('[hidden], dialog:not([open])')) return false;
    // Kapalı açılır bölümün içi Tab sırasında yok sayılır (doğru davranış); başlığı (summary) sayılır
    const d = el.closest('details:not([open])'); if (d && el.tagName !== 'SUMMARY') return false;
    // Radyo grubu Tab ile tek durak, grup içinde ok tuşları: yalnızca seçili (yoksa ilk) radyoyu say
    if (el.type === 'radio') { const g = [...document.querySelectorAll(`input[type=radio][name="${el.name}"]`)]; const stop = g.find(r => r.checked) || g[0]; if (stop !== el) return false; } const m = document.querySelector('dialog[open]'); if (m && !m.contains(el)) return false;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return (r.width && r.height && cs.visibility !== 'hidden') || el.matches('.sr-only'); })
  .map((el, i) => (el.dataset.a11yId = 'f' + i)); }"""

CONTRAST = r"""const __rgb = (c) => (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
const __lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const __cr = (a, b) => { const [x, y] = [__lum(__rgb(a)), __lum(__rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const __bgOf = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(.*, 0\)|transparent/.test(c)) return c; } return getComputedStyle(document.body).backgroundColor; };"""
JS_ACTIVE = """() => { """ + CONTRAST + """ const el = document.activeElement; if (!el || el === document.body) return null;
  const cs = getComputedStyle(el);
  // Dosya seçici gizli; odak çerçevesi saran etikette (focus-within) görünür
  const host = el.matches('.sr-only') ? el.closest('label') || el : el;
  const hs = getComputedStyle(host);
  const has = (n) => { const c = getComputedStyle(n); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2) || (c.boxShadow && c.boxShadow !== 'none'); };
  // İç düğmeli denetimlerde (video, saat) çerçeve saran öğede olabilir (:focus-within)
  const ring = has(host) || (host.parentElement && host.parentElement.matches(':focus-within') && has(host.parentElement));
  const ringEl = has(host) ? host : host.parentElement;
  const rc = ring ? __cr(getComputedStyle(ringEl).outlineColor, __bgOf(ringEl)) : 0;
  return { id: el.dataset.a11yId || null, tag: el.tagName.toLowerCase(), ring: ring && rc >= 3, rc: Math.round(rc * 10) / 10, text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 30) }; }"""


def axe(page):
    page.add_script_tag(content=AXE)
    return page.evaluate("""async () => (await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] }))
      .violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, target: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }))""")


def keyboard(page, limit=120):
    ids = page.evaluate(JS_FOCUSABLES)
    seen, no_ring, order = set(), [], []
    page.evaluate('document.activeElement && document.activeElement.blur && document.activeElement.blur()')
    for _ in range(min(limit, len(ids) * 2 + 4)):
        page.keyboard.press('Tab')
        a = page.evaluate(JS_ACTIVE)
        if not a: continue
        order.append(a['id'])
        if a['id']: seen.add(a['id'])
        if not a['ring']: no_ring.append(f"{a['tag']} '{a['text']}'")
        if len(seen) == len(ids) and order.count(order[0]) > 1: break
    missing = [i for i in ids if i not in seen]
    names = page.evaluate("(ids) => ids.map(i => { const e = document.querySelector(`[data-a11y-id=${i}]`); if (!e) return '(yeniden çizildi)'; return e.tagName.toLowerCase() + ' ' + (e.innerText || e.getAttribute('aria-label') || e.id).trim().slice(0, 30); })", missing)
    return {'odaklanabilir': len(ids), 'ulasilamayan': names, 'cerceve_yok': sorted(set(no_ring))[:6]}


def unnamed(page):
    snap = page.locator('body').aria_snapshot()
    bad = [ln.strip() for ln in snap.splitlines() if any(ln.strip().startswith(f'- {r}') for r in ('button', 'link', 'textbox', 'checkbox', 'radio', 'combobox', 'slider'))
           and ln.strip().rstrip(':') in ('- button', '- link', '- textbox', '- checkbox', '- radio', '- combobox', '- slider')]
    return bad


JS_BORDERS = """() => { """ + CONTRAST + """
  return [...document.querySelectorAll('input[type=text], input[type=search], input[type=time], select, textarea')].filter(e => e.getBoundingClientRect().width && !e.closest('[hidden]'))
    .map(e => ({ id: e.id, cr: Math.round(__cr(getComputedStyle(e).borderTopColor, __bgOf(e)) * 10) / 10 })).filter(x => x.cr < 3); }"""

results = []
def audit(page, screen, cfg, kb=True):
    r = {'ekran': screen, 'ayar': cfg, 'baslik': page.title()}
    r['axe'] = axe(page)
    t = page.evaluate(JS_TARGETS)
    r['hedef_24_alti'] = [f"{x['tag']} '{x['text']}' {x['w']}x{x['h']}" for x in t if not x['inline'] and (x['w'] < 24 or x['h'] < 24)]
    r['hedef_44_alti'] = [f"{x['tag']} '{x['text']}' {x['w']}x{x['h']}" for x in t if not x['inline'] and (x['w'] < 44 or x['h'] < 44)]
    r['akis'] = page.evaluate(JS_CLIPPED)
    r['adsiz'] = unnamed(page)
    r['kenar_karsitligi'] = page.evaluate(JS_BORDERS)
    if kb: r['klavye'] = keyboard(page)
    # Metin aralığı (1.4.12)
    h = page.add_style_tag(content=SPACING_CSS); page.wait_for_timeout(150)
    r['metin_araligi'] = page.evaluate(JS_CLIPPED)
    h.evaluate('e => e.remove()')
    results.append(r)
    fails = len(r['kenar_karsitligi']) + len(r['axe']) + len(r['hedef_24_alti']) + len(r['akis']) + len(r['metin_araligi']) + len(r['adsiz']) + (len(r.get('klavye', {}).get('ulasilamayan', [])) + len(r.get('klavye', {}).get('cerceve_yok', [])) if kb else 0)
    print(f"{'TAMAM ' if not fails else 'SORUN '} {screen:28} {cfg:22} {r['baslik'][:40]}")
    if fails:
        for k in ('axe', 'hedef_24_alti', 'akis', 'metin_araligi', 'adsiz', 'kenar_karsitligi'):
            if r[k]: print(f'        {k}: {json.dumps(r[k], ensure_ascii=False)[:400]}')
        if kb and (r['klavye']['ulasilamayan'] or r['klavye']['cerceve_yok']): print(f"        klavye: {json.dumps(r['klavye'], ensure_ascii=False)[:400]}")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}'])
    for theme in ('light', 'contrast'):
        for (w, hgt, label) in ((390, 844, 'telefon'), (320, 640, '320px'), (844, 390, 'yatay')):
            cfg = f'{theme}/{label}'
            ctx = b.new_context(bypass_csp=True, viewport={'width': w, 'height': hgt}, locale='tr-TR', permissions=['camera'])
            ctx.add_init_script(FAKE)
            ctx.add_init_script("try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: %s, onboardVersion: %s, theme: '%s' })) } catch (e) {}" % ('false' if label == 'telefon' else 'true', '0' if label == 'telefon' else '2', theme))
            page = ctx.new_page()
            page.goto(BASE + 'index.html')
            if label == 'telefon':
                page.wait_for_selector('#first-run[open]'); audit(page, 'ilk açılış penceresi', cfg)
                page.click('#fr-start'); page.click('#first-run button[value="ses"]')
            page.wait_for_function('window.ilacses && ilacses.db', timeout=10000)
            page.wait_for_function('ilacses.db.count().then(n => n > 20000)', timeout=60000, polling=500)
            page.evaluate("""async () => {
              await ilacses.db.loadDemo();
              const d = new Date(); const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
              ilacses.cabinet.upsertMed({ gtin: '02000000000015', name: 'PARASETAMOL 500 MG 20 TB', nickname: 'Baş ağrısı ilacım', times: [hh, '21:00'], owner: 'Annem' });
              ilacses.cabinet.upsertMed({ gtin: '02000000000022', name: 'AMLODIPIN 5 MG 30 TB', times: ['08:00'] });
            }""")
            page.goto(BASE + 'index.html#/dolap'); page.goto(BASE + 'index.html#/'); page.wait_for_timeout(1500)
            audit(page, 'ana sayfa', cfg)
            page.evaluate("""async () => { const { parseGs1, buildGs1 } = await import('./js/gs1.js');
              const p = parseGs1('(01)02000000000015(17)280123(10)D2401(21)A11Y1'); await ilacses.showResult(p); }""")
            page.wait_for_selector('#view-result:not([hidden])'); page.wait_for_timeout(400)
            audit(page, 'sonuç (dolaptaki ilaç)', cfg)
            page.evaluate("""async () => { const { parseGs1 } = await import('./js/gs1.js'); await ilacses.showResult(parseGs1('(01)02000000000039(17)241001(10)D2403(21)A11Y2')); }""")
            page.wait_for_timeout(400); audit(page, 'sonuç (tarihi geçmiş)', cfg)
            for route, name in (('dolap', 'ilaç dolabı'), ('ara', 'ilaç arama'), ('gecmis', 'son okutulanlar'), ('duzenle/02000000000015', 'ilaç düzenleme'), ('ayarlar', 'ayarlar'), ('yardim', 'yardım')):
                page.goto(BASE + 'index.html#/' + route); page.wait_for_timeout(500)
                if route == 'ara': page.fill('#q', 'parol'); page.wait_for_timeout(600)
                audit(page, name, cfg)
            page.goto(BASE + 'index.html#/dolap'); page.wait_for_timeout(400)
            page.click('#btn-report'); page.wait_for_timeout(300); audit(page, 'doz raporu penceresi', cfg)
            page.keyboard.press('Escape')
            page.locator('.card button:has-text("Takvime")').first.click(); page.wait_for_timeout(300); audit(page, 'hatırlatıcı penceresi', cfg)
            page.keyboard.press('Escape')
            page.goto(BASE + 'index.html#/'); page.wait_for_timeout(200)
            page.click('#btn-scan'); page.wait_for_selector('#view-scan:not([hidden])'); page.wait_for_timeout(1500)
            audit(page, 'tarama', cfg, kb=False)
            page.click('#btn-stop'); page.wait_for_timeout(300)
            page.evaluate("() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); }")
            page.click('#btn-scan'); page.wait_for_timeout(600)
            audit(page, 'kamera izni rehberi', cfg)
            ctx.close()
    # Tanıtım siteleri (tek tema)
    for (w, hgt, label) in ((1440, 900, 'masaüstü'), (390, 844, 'telefon'), (320, 640, '320px')):
        ctx = b.new_context(bypass_csp=True, viewport={'width': w, 'height': hgt}, locale='tr-TR')
        page = ctx.new_page()
        for url, name in (('tanitim.html', 'tanıtım (TR)'), ('en.html', 'tanıtım (EN)'), ('demo.html', 'demo karekodları'), ('erisilebilirlik.html', 'erişilebilirlik raporu')):
            if not (ROOT / url).exists(): continue
            page.goto(BASE + url); page.wait_for_timeout(700)
            audit(page, name, f'site/{label}', kb=(label != '320px'))
        ctx.close()
    b.close()

# Manifest yön kilidi (1.3.4)
man = json.loads((ROOT / 'manifest.webmanifest').read_text())
orient_ok = man.get('orientation') in (None, 'any', 'natural')
print(('TAMAM ' if orient_ok else 'SORUN ') + f"manifest yönü: {man.get('orientation')}")
titles = {r['ekran']: r['baslik'] for r in results if not r['ayar'].startswith('site') and not any(w in r['ekran'] for w in ('penceresi', 'rehberi', 'sonuç'))}
same = len(set(titles.values())) < len(titles)
print(('SORUN ' if same else 'TAMAM ') + f'ekran başlıkları ayrı mı: {len(set(titles.values()))} farklı / {len(titles)} ekran')

(ROOT / 'test/a11y-sonuc.json').write_text(json.dumps({'tarih': time.strftime('%Y-%m-%d %H:%M'), 'manifest_yon_ok': orient_ok, 'sonuclar': results}, ensure_ascii=False, indent=1))
bad = [r for r in results if r['kenar_karsitligi'] or r['axe'] or r['hedef_24_alti'] or r['akis'] or r['metin_araligi'] or r['adsiz'] or r.get('klavye', {}).get('ulasilamayan') or r.get('klavye', {}).get('cerceve_yok')]
print(f'\n{len(results) - len(bad)}/{len(results)} ekran-ayar birleşimi temiz')
sys.exit(1 if bad or not orient_ok or same else 0)
