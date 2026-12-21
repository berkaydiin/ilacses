"""Uçtan uca test: gerçek Chrome, sahte kamera (video dosyası), sahte konuşma motoru.

Çalıştırma:
  npm install && python3 tools/make_cam_video.py
  python3 -m http.server 8765 -d . &        (proje klasöründen)
  python3 test/e2e.py

Kontrol edilenler:
  1. İlk açılış penceresi, ana sayfa
  2. Kamera açılır, kod yokken "Kodu göremiyorum" uyarısı
  3. Kod solda ve bulanıkken yön tarifi
  4. Kod ortaya gelince okunur, ilaç adı ve tarih söylenir
  5. Dolaba ekleme, tekrar okutunca kısa ad söylenmesi, "Aldım" sonrası çift doz uyarısı
  6. Fotoğraftan okuma: tarihi geçmiş kutuda tehlike uyarısı
  7. axe-core ile erişilebilirlik taraması
"""
import sys, json, time, re
from pathlib import Path
from playwright.sync_api import sync_playwright, Browser

# Testler boyunca uygulamanın söylediği her cümle toplanır (test/konusulanlar.json): telaffuz taraması
# bu gerçek cümleleri seslendirip dinler (tools/telaffuz_tarama.py --konusulanlar)
KONUSULAN = {}
def _kaydet(msg):
    if msg.text.startswith('[ses] '): KONUSULAN[msg.text[6:]] = KONUSULAN.get(msg.text[6:], 0) + 1
_yeni_baglam = Browser.new_context
def _baglam(self, *a, **k):
    c = _yeni_baglam(self, *a, **k); c.on('page', lambda p: p.on('console', _kaydet)); return c
Browser.new_context = _baglam

ROOT = Path(__file__).resolve().parent.parent
CAM = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ilacses-cam.y4m'
AXE = (ROOT / 'node_modules/axe-core/axe.min.js').read_text()
SHOTS = Path('/tmp/ilacses-shots'); SHOTS.mkdir(parents=True, exist_ok=True)
URL = 'http://localhost:8765/index.html'

FAKE_TTS = """
// Uygulamanın kendi sesi bu testlerde kapalı (konuşulanı sahte motordan okuyoruz); kendi sesi ayrı bölümde sınanıyor
try { if (!window.__kendiSesTest) localStorage.setItem('ilacses.kendises', 'kapali'); } catch (e) {}
window.__spoken = [];
const fakeSynth = {
  speaking: false, pending: false, _q: [], _cur: null, _t: null,
  getVoices() { return [{ name: 'Test Türkçe', lang: 'tr-TR', voiceURI: 'test-tr', localService: true }, { name: 'Test Türkçe (Gelişmiş)', lang: 'tr-TR', voiceURI: 'test-tr-hq', localService: true }]; },
  addEventListener() {},
  cancel() { clearTimeout(this._t); const c = this._cur; this._q = []; this._cur = null; this.speaking = false; this.pending = false; c && c.onerror && c.onerror({ error: 'interrupted' }); },
  // Cümleler parça parça gelir; testler için bütün metin bir kez kaydedilir
  speak(u) {
    if (!u.partIndex) { window.__spoken.push({ t: performance.now(), text: u.fullText || u.text, rate: u.rate, voice: u.voice && u.voice.name }); console.debug('[ses] ' + (u.fullText || u.text)); }
    this._q.push(u); this.pending = this.speaking;
    if (!this._cur) this._next();
  },
  _next() {
    const u = this._q.shift();
    if (!u) { this.speaking = false; this.pending = false; return; }
    this._cur = u; this.speaking = true; this.pending = this._q.length > 0;
    this._t = setTimeout(() => { this._cur = null; this.pending = this._q.length > 0; u.onend && u.onend(); this._next(); }, Math.min(1500, 40 * u.text.length));
  },
};
Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
window.SpeechSynthesisUtterance = function (text) { this.text = text; };
window.__srLog = [];
window.SpeechRecognition = window.webkitSpeechRecognition = class {
  start() {
    window.__srLog.push('start');
    const say = window.__srSay; window.__srSay = null;
    setTimeout(() => {
      if (say) this.onresult && this.onresult({ results: [[{ transcript: say }]] });
      this.onend && this.onend();
    }, 150);
  }
  abort() {} stop() {}
};
"""

results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('GEÇTİ ' if ok else 'KALDI ') + name + (f'  [{detail}]' if detail else ''))

def spoken(page):
    return [s['text'] for s in page.evaluate('window.__spoken')]

def wait_spoken(page, pattern, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        for s in spoken(page):
            if re.search(pattern, s): return s
        time.sleep(0.2)
    return None

def wait_new(page, pattern, since, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        for t in spoken(page)[since:]:
            if re.search(pattern, t): return t
        time.sleep(0.2)
    return None

def wait_js(page, expr, timeout=10000, polling=200):
    """wait_for_function'ın CSP'ye takılmayan karşılığı: sıkı CSP sayfada eval'e izin vermediği için
    koşul Playwright'ın kendi kanalından (page.evaluate) yoklanır"""
    end = time.time() + timeout / 1000
    while True:
        try:
            if page.evaluate(expr): return True
        except Exception:
            pass
        if time.time() > end: raise TimeoutError(f'beklenen koşul gelmedi: {expr}')
        time.sleep(polling / 1000)

def axe(page, label):
    page.add_script_tag(content=AXE)
    r = page.evaluate("""async () => { const r = await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21aa','best-practice'] });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, target: v.nodes.slice(0,3).map(n => n.target.join(' ')) })); }""")
    serious = [v for v in r if v['impact'] in ('serious', 'critical')]
    check(f'erişilebilirlik ({label})', not serious, json.dumps(r, ensure_ascii=False) if r else 'ihlal yok')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}',
        '--autoplay-policy=no-user-gesture-required'])
    # axe satır içi betikle eklendiği için bu oturumda CSP aşılır; CSP'nin kendisi aşağıda ayrı bir oturumda sınanır
    ctx = browser.new_context(bypass_csp=True, viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='tr-TR',
                              permissions=['camera'], has_touch=True, is_mobile=True)
    ctx.add_init_script(FAKE_TTS)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.goto(URL)

    # 1) ilk açılış
    page.wait_for_selector('#first-run[open]', timeout=5000)
    page.screenshot(path=SHOTS / '01-ilk-acilis.png')
    axe(page, 'ilk açılış penceresi')
    page.click('#fr-start'); page.click('#first-run button[value="ses"]')
    check('ilk açılış sorusu kapanır', page.evaluate('!document.querySelector("#first-run").open'))
    page.evaluate('ilacses.db.loadDemo()')
    page.wait_for_timeout(300)
    page.goto(URL + '#/'); page.wait_for_timeout(400)
    page.screenshot(path=SHOTS / '02-ana-sayfa.png')
    axe(page, 'ana sayfa')

    # 2-4) tarama
    t0 = time.time()
    page.click('#btn-scan')
    page.wait_for_selector('#view-scan:not([hidden])')
    check('kamera açılır', wait_spoken(page, r'Kamera açık', 5))
    check('fener yoksa fener düğmesi gizli', not page.is_visible('#btn-torch'))
    check('geliştirici ölçümleri normal kipte görünmez', not page.is_visible('#dev-stats'))
    nocode = wait_spoken(page, r'Kodu göremiyorum', 8)
    check('kod yokken uyarı', nocode, nocode or '')
    page.screenshot(path=SHOTS / '03-tarama.png')
    page.wait_for_selector('#view-result:not([hidden])', timeout=30000)
    dt = time.time() - t0
    all_spoken = spoken(page)
    guide = [s for s in all_spoken if re.search(r'kaydır|yaklaştır|uzaklaştır|Sabit tut|Kod ortada', s)]
    check('yön tarifi verildi', guide, ' | '.join(dict.fromkeys(guide)))
    res = all_spoken[-1]
    check('sonuç söylendi: ad + tarih', re.search(r'Parasetamol 500 miligram 20 tablet\. Son kullanma tarihi 23 Ocak 2028', res), res)
    check('sonuç ekranı başlığı', page.inner_text('#result-h') == 'Parasetamol 500 mg 20 tablet', page.inner_text('#result-h'))
    page.screenshot(path=SHOTS / '04-sonuc.png', full_page=True)
    axe(page, 'sonuç')
    diag = page.evaluate('({frames: ilacses.scanner.stats.frames, decodes: ilacses.scanner.stats.decodes, ms: Math.round(ilacses.scanner.stats.decodeMs)})')
    check('tarama süresi', True, f'{dt:.1f} sn (video 9 sn sonra ortada kod gösteriyor), {diag}')

    # 5) dolaba ekle
    page.click('#btn-add')
    page.wait_for_selector('#view-edit:not([hidden])')
    check('ad listeden gelir', page.input_value('#f-name') == 'Parasetamol 500 mg 20 tablet', page.input_value('#f-name'))
    page.fill('#f-nick', 'Baş ağrısı ilacım')
    page.screenshot(path=SHOTS / '05-dolaba-ekle.png', full_page=True)
    axe(page, 'düzenleme formu')
    page.click('#edit-form button[type=submit]')
    page.wait_for_selector('#view-cabinet:not([hidden])')
    page.screenshot(path=SHOTS / '06-dolap.png', full_page=True)
    axe(page, 'dolap')
    check('dolapta 1 ilaç', page.locator('#cab-list .card').count() == 1)

    # Aynı kutuyu hemen yeniden okut (eskiden 8 sn sessiz kalıyordu)
    page.goto(URL + '#/tara')
    page.wait_for_selector('#view-result:not([hidden])', timeout=40000)
    res2 = spoken(page)[-1]
    check('kısa ad önce söylenir', res2.startswith('Baş ağrısı ilacım. Parasetamol'), res2)
    page.click('#btn-taken')
    page.wait_for_timeout(300)
    check('aldım kaydı', wait_spoken(page, r'^Kaydettim: Baş ağrısı ilacım', 3))
    page.screenshot(path=SHOTS / '07-aldim.png', full_page=True)

    t_again = time.time()
    page.click('#btn-again')
    try:
        wait_js(page, 'document.querySelector("#view-result").hidden === false && window.__spoken.at(-1).text.includes("önce aldın")', timeout=40000)
    except Exception:
        print('HATA AYIKLAMA:', page.evaluate('location.hash'), [x[:60] for x in spoken(page)[-5:]], page.evaluate('({run: ilacses.scanner.running, paused: ilacses.scanner.paused, view: ilacses.view})'))
        raise
    res3 = spoken(page)[-1]
    check('çift doz uyarısı en başta', res3.startswith('Dikkat. Bu ilacı 1 dakika önce aldın.'), res3)
    check('çift doz: kırmızı bant', 'is-danger' in page.get_attribute('#result-banner', 'class'))
    check('aynı kutu hemen yeniden okunur', time.time() - t_again < 7, f'{time.time() - t_again:.1f} sn')

    # Yakına gönderme (masaüstü Chrome'da paylaşım menüsü yok: WhatsApp bağlantısı açılır)
    page.evaluate("window.open = (u) => { window.__opened = u; return null; }")
    page.click('#btn-share')
    page.wait_for_timeout(300)
    opened = page.evaluate('window.__opened || ""')
    from urllib.parse import unquote
    check('yakına gönder: WhatsApp metni', opened.startswith('https://wa.me/?text=') and 'Son kullanma' in unquote(opened), unquote(opened)[:160].replace(chr(10), ' | '))

    # Kutu bitti
    check('"Bu kutu bitti" görünür', page.is_visible('#btn-box-done'))
    page.click('#btn-box-done')
    check('kutu bitti olarak işaretlenir', wait_spoken(page, r'bitti olarak işaretledim', 3), spoken(page)[-1][:120])
    page.click('#btn-box-done')

    # Doz saati ekle -> takvim hatırlatıcısı
    page.click('#btn-add')
    page.wait_for_selector('#view-edit:not([hidden])')
    page.check('#f-times input[data-slot="0"]'); page.check('#f-times input[data-slot="2"]')
    page.click('#edit-form button[type=submit]')
    page.wait_for_selector('#remind-dialog[open]', timeout=5000)
    check('kaydedince hatırlatıcı önerilir', page.locator('#rd-google a').count() == 2)
    page.screenshot(path=SHOTS / '14-hatirlatici.png')
    axe(page, 'hatırlatıcı penceresi')
    with page.expect_download() as dl:
        page.click('#btn-rd-ics')
    path = dl.value.path()
    ics = Path(path).read_text()
    check('takvim dosyası iner', ics.count('BEGIN:VEVENT') == 2 and 'RRULE:FREQ=DAILY' in ics, dl.value.suggested_filename)
    page.click('#btn-rd-close')
    page.screenshot(path=SHOTS / '15-dolap-kutular.png', full_page=True)
    # Bugünkü plan ana sayfada ve sesli
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    check('ana sayfada bugünkü dozlar', page.locator('#home-plan li').count() == 2, page.inner_text('#home-plan').replace(chr(10), ' | '))
    page.click('#btn-summary-say')
    check('bugünü sesli dinle', wait_spoken(page, r'^Bugün 2 doz var', 3), spoken(page)[-1][:150])
    page.screenshot(path=SHOTS / '17-bugun.png', full_page=True)
    axe(page, 'ana sayfa, bugünkü plan')

    # 7 günlük rapor
    page.goto(URL + '#/dolap'); page.wait_for_timeout(300)
    page.click('#btn-report')
    page.wait_for_selector('#report-dialog[open]')
    check('7 günlük rapor açılır', 'doz' in page.inner_text('#rp-rate') or 'veri yok' in page.inner_text('#rp-rate'), page.inner_text('#rp-rate'))
    axe(page, 'rapor penceresi')
    page.screenshot(path=SHOTS / '18-rapor.png')
    page.click('#btn-rp-close')

    # Sahip ve açıldıktan sonraki süre
    page.goto(URL + '#/dolap'); page.wait_for_timeout(300)
    page.click('#cab-list a.btn:has-text("Düzenle")')
    page.wait_for_selector('#view-edit:not([hidden])')
    page.fill('#f-owner', 'Annem'); page.fill('#f-pao', '28')
    page.click('#edit-form button[type=submit]')
    page.wait_for_selector('#remind-dialog[open]', timeout=5000)
    page.click('#btn-rd-close')
    page.goto(URL + '#/'); page.wait_for_selector('#view-home:not([hidden])')
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/scenes/scene-00.jpg'))
    wait_js(page, 'window.__spoken.length && /Parasetamol/.test(window.__spoken.at(-1).text)', timeout=15000)
    check('sahip söylenir', 'Bu ilaç Annem için.' in spoken(page)[-1], spoken(page)[-1][:160])
    check('"Bu kutuyu bugün açtım" görünür', page.is_visible('#btn-opened'))
    page.click('#btn-opened')
    check('açılış kaydedilir ve son gün söylenir', wait_spoken(page, r'^Açılış tarihini kaydettim\. Bu kutu \d+ \w+ tarihine kadar', 3), spoken(page)[-1])

    # Sesli komut: ayarı aç, sonuçtan sonra "aldım" de
    page.goto(URL + '#/ayarlar'); page.wait_for_timeout(300)
    page.check('#s-voice')
    page.goto(URL + '#/'); page.wait_for_selector('#view-home:not([hidden])')
    page.evaluate("window.__srSay = 'aldım'")
    n0 = len(spoken(page)); doses0 = page.evaluate('ilacses.cabinet.dosesOf("02000000000015").length')
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/scenes/scene-00.jpg'))
    ok_voice = wait_new(page, r'^Kaydettim: Baş ağrısı ilacım', n0, 15)
    doses1 = page.evaluate('ilacses.cabinet.dosesOf("02000000000015").length')
    check('sesli komut "aldım" dozu kaydeder', ok_voice and doses1 == doses0 + 1 and page.evaluate('window.__srLog.length') >= 1, f'{doses0} -> {doses1} | {ok_voice}')
    page.wait_for_timeout(1500)
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])'); page.uncheck('#s-voice')

    check('dolap kartında kutular ve stok', page.locator('.boxes').count() == 1 and 'Tahmini kalan' in page.inner_text('#cab-list'), page.inner_text('#cab-list').replace(chr(10), ' | ')[:200])
    page.screenshot(path=SHOTS / '08-cift-doz.png', full_page=True)

    # 6) fotoğraftan oku: tarihi geçmiş kutu (scene-02 -> demo kod 3, METFORMIN, SKT Ekim 2026)
    page.goto(URL + '#/')
    page.wait_for_selector('#view-home:not([hidden])')
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/scenes/scene-02.jpg'))
    wait_js(page, 'window.__spoken.at(-1).text.startsWith("Dikkat. Bu kutunun")', timeout=15000)
    res4 = spoken(page)[-1]
    check('tarihi geçmiş kutu: önce uyarı', re.search(r'^Dikkat\. Bu kutunun son kullanma tarihi geçmiş\. Tarih 20 Ekim 2026', res4), res4)
    check('dolapta olmayan ilaç uyarısı', 'dolabında kayıtlı değil' in res4)
    check('dolapta olmayan ilaçta "Aldım" gizli', not page.is_visible('#btn-taken') and not page.is_visible('#btn-undo'))
    page.screenshot(path=SHOTS / '09-tarihi-gecmis.png', full_page=True)

    # Ayarlar, yardım, yüksek karşıtlık
    page.goto(URL + '#/ayarlar'); page.wait_for_timeout(400)
    page.screenshot(path=SHOTS / '10-ayarlar.png', full_page=True)
    axe(page, 'ayarlar')
    page.check('input[name="s-theme"][value="contrast"]')
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    page.screenshot(path=SHOTS / '11-yuksek-karsitlik.png')
    axe(page, 'yüksek karşıtlık ana sayfa')
    page.goto(URL + '#/dolap'); page.wait_for_timeout(300)
    page.screenshot(path=SHOTS / '12-yuksek-karsitlik-dolap.png', full_page=True)
    page.goto(URL + '#/yardim'); page.wait_for_timeout(300)
    axe(page, 'yardım')

    # Uygulamayla gelen TİTCK listesi: gerçek bir GTIN'in adı ve etken maddesi söylenir
    wait_js(page, 'localStorage.getItem("ilacses.paketListe")', timeout=30000)
    n_db = page.evaluate('ilacses.db.count()')
    check('TİTCK listesi ilk açılışta yüklenir', n_db > 20000, f'{n_db} ilaç')
    page.goto(URL + '#/'); page.wait_for_selector('#view-home:not([hidden])')
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/gercek-gtin-cromtol.png'))
    wait_js(page, 'window.__spoken.length && /Cromtol/.test(window.__spoken.at(-1).text)', timeout=15000)
    r_real = spoken(page)[-1]
    check('gerçek barkod: ad, ne ilacı olduğu ve etken madde', r_real.startswith('Cromtol 5 miligram tablet, 28 tablet. İlaç grubu: kalp ve tansiyon ilacı, beta engelleyici. Etken madde: nebivolol hidroklorür.'), r_real)
    page.screenshot(path=SHOTS / '16-gercek-liste.png', full_page=True)

    # Uygulama arka plana geçince kamera durur, dönünce yeniden açılır
    page.goto(URL + '#/tara')
    wait_js(page, 'ilacses.scanner.running', timeout=10000)
    page.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(300)
    stopped = not page.evaluate('ilacses.scanner.running')
    page.evaluate("Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    wait_js(page, 'ilacses.scanner.running', timeout=10000)
    check('arka plana geçince kamera durur, dönünce açılır', stopped)
    page.click('#btn-stop')

    # Liste sürümü aynıysa açılışta büyük liste yeniden indirilmez
    big_before = sum(1 for l in open('/tmp/e2e/server.log') if 'ilaclar.json' in l and 'surum' not in l)
    page.goto(URL + '#/'); page.reload(); page.wait_for_timeout(1500)
    big_after = sum(1 for l in open('/tmp/e2e/server.log') if 'ilaclar.json' in l and 'surum' not in l)
    check('liste her açılışta yeniden indirilmez', big_after == big_before, f'{big_before} -> {big_after}')

    # Excel içe aktarma (TİTCK benzeri dosya)
    page.goto(URL + '#/ayarlar'); page.wait_for_timeout(300)
    page.set_input_files('#file-db', str(ROOT / 'test/fixtures/titck_ornek.xlsx'))
    wait_js(page, 'document.querySelector("#db-status").textContent.includes("eklendi")', timeout=15000)
    check('Excel listesi içe aktarılır', '2 ilaç eklendi' in page.inner_text('#db-status'), page.inner_text('#db-status'))
    check('aranan ilaç bulunur', page.evaluate('ilacses.db.lookup("08699821190094").then(p => p && p.name)') == 'ACNEGEN 20 MG 30 KAPSUL')

    # Çevrimdışı: servis çalışanı hazır olduktan sonra internet kesilir, sayfa yeniden açılır
    page.goto(URL + '#/'); page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.wait_for_timeout(1500)
    page.reload(); page.wait_for_timeout(800)   # sayfa artık servis çalışanının denetiminde
    ctx.set_offline(True)
    page.reload(); page.wait_for_selector('#btn-scan', timeout=10000)
    check('internetsiz açılır', page.is_visible('#btn-scan'))
    page.set_input_files('#file-photo', str(ROOT / 'test/fixtures/scenes/scene-03.jpg'))
    wait_js(page, 'window.__spoken.length && /Son kullanma tarihi/.test(window.__spoken.at(-1).text)', timeout=15000)
    check('internetsiz kod çözülür', True, spoken(page)[-1])
    ctx.set_offline(False)

    # İlaç arama ve adla dolaba ekleme (TİTCK listesinden)
    page.goto(URL + '#/ara'); page.wait_for_selector('#view-search:not([hidden])')
    page.fill('#q', 'cromtol 5')
    wait_js(page, "document.querySelectorAll('#search-results li').length > 0", timeout=10000)
    first = page.inner_text('#search-results li:first-child .res__name')
    check('adla arama: ilk sonuç doğru', first.startswith('Cromtol 5 mg tablet'), first)
    page.fill('#q', 'nebivolol')
    try: wait_js(page, "document.querySelectorAll('#search-results li').length >= 5", timeout=10000)
    except Exception: pass
    check('etken maddeyle arama', page.locator('#search-results li').count() >= 5, page.inner_text('#search-status'))
    # Sesçe benzer ad: tam eşleşme yoksa (duyulduğu gibi yazılmış "kalpol") listedeki en yakın adlar gösterilir
    page.fill('#q', 'kalpol')
    try: wait_js(page, "/Benzer adlar/.test(document.querySelector('#search-status').textContent)", timeout=8000)
    except Exception: pass
    check('adla arama: tam eşleşme yoksa sesçe benzer adlar gösterilir (kalpol -> Calpol)',
          'Benzer adlar: Calpol' in page.inner_text('#search-status') and page.inner_text('#search-results li:first-child .res__name').startswith('Calpol'), page.inner_text('#search-status'))
    # Sesle yazma: telefon "parole 500" yazsa da Parol bulunur, kutuya doğru ad yazılır, sonuç sesle söylenir
    n0 = len(spoken(page)); page.evaluate("window.__srSay = 'parole 500'")
    page.click('#view-search [data-dictate="q"]')
    soz = wait_new(page, r'Parol olarak aradım', n0, 8)
    check('sesle yazma: yanlış duyulan ad listedeki en yakın ilaca çevrilir (parole 500 -> Parol 500)',
          page.input_value('#q') == 'Parol 500' and bool(soz) and 'İlki: Parol' in (soz or '') and page.inner_text('#search-results li:first-child .res__name').startswith('Parol 500'),
          f"kutu {page.input_value('#q')!r} | {soz}")
    n0 = len(spoken(page)); page.click('#view-search [data-dictate="q"]')        # hiçbir şey söylenmedi
    soz = wait_new(page, r'Bir şey duymadım', n0, 8)
    check('sesle yazma: bir şey duyulmazsa söyler', bool(soz), str(spoken(page)[n0:]))
    axe(page, 'ilaç arama')
    page.fill('#q', 'cromtol 5'); page.wait_for_timeout(500)
    page.click('#search-results li:first-child a')
    page.wait_for_selector('#view-edit:not([hidden])')
    page.wait_for_timeout(300)
    check('aramadan dolaba ekleme formu dolu gelir', page.input_value('#f-name').startswith('Cromtol') and 'nebivolol' in page.inner_text('#f-ing'), page.input_value('#f-name') + ' | ' + page.inner_text('#f-ing'))
    page.click('#btn-edit-cancel')

    # Son okutulanlar
    page.goto(URL + '#/gecmis'); page.wait_for_selector('#view-history:not([hidden])')
    n_hist = page.locator('#hist-list li').count()
    check('son okutulanlar listesi', n_hist >= 3, f'{n_hist} kayıt')
    axe(page, 'son okutulanlar')
    n0 = len(spoken(page))
    page.click('#hist-list li:first-child button')
    page.wait_for_selector('#view-result:not([hidden])')
    check('geçmişten sonuç yeniden okunur', wait_new(page, r'Son kullanma', n0, 8))
    n_hist2 = page.evaluate("ilacses.listScans().length")
    check('geçmişten açmak yeni kayıt eklemez', n_hist2 == n_hist, f'{n_hist} -> {n_hist2}')
    page.click('#btn-say-slow'); page.wait_for_timeout(300)
    last = page.evaluate('window.__spoken.at(-1)')
    check('"Yavaş dinle" aynı metni daha yavaş okur', last['rate'] < 0.9 and 'Son kullanma' in last['text'], str(last['rate']))
    # Uzun konuşma durdurulabilir (WCAG 1.4.2): düğme "Sustur" olur, basınca susar
    page.evaluate("ilacses.speaker.say('x'.repeat(10), 'high')"); page.wait_for_timeout(1700)
    page.click('#btn-say-again'); page.wait_for_timeout(100)
    lbl = page.inner_text('#btn-say-again')
    page.click('#btn-say-again'); page.wait_for_timeout(150)
    check('konuşurken "Sustur" çıkar ve susturur', lbl == 'Sustur' and page.inner_text('#btn-say-again') == 'Tekrar dinle' and not page.evaluate('speechSynthesis.speaking'), lbl)
    page.click('#btn-say-again'); page.wait_for_timeout(100); page.keyboard.press('Escape'); page.wait_for_timeout(150)
    check('Escape konuşmayı susturur', not page.evaluate('speechSynthesis.speaking') and page.inner_text('#btn-say-again') == 'Tekrar dinle')
    check('sonuç ekranının başlığı ilacın adı', page.title().endswith('· İlaçSes') and page.title() != 'Sonuç · İlaçSes', page.title())

    # Ekran okuyucu kipinde mikrofon açılmaz (ekran okuyucunun sesini komut sanmasın)
    page.evaluate("ilacses.settings.voiceCommands = true; ilacses.settings.mode = 'ekranokuyucu'; window.__srLog.length = 0; ilacses.listenCommands()")
    check('ekran okuyucu kipinde sesli komut dinlenmez', page.evaluate('window.__srLog.length') == 0 and page.is_hidden('#listen-ind'))
    page.evaluate("ilacses.settings.voiceCommands = false; ilacses.settings.mode = 'ses'")

    # Bip ve uygulamanın sesi aynı ses çıkışını kullanır; ayarlardaki deneme düğmesi durumu söyler
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])')
    page.click('#btn-test-beep')
    try: wait_js(page, "document.querySelector('#s-beep-note').textContent.length > 0", timeout=5000)
    except Exception: pass
    check('bip denemesi: ses çıkışı açık, bip ve kendi ses aynı çıkışta, sonuç yazıyla ve sesle bildirilir',
          page.inner_text('#s-beep-note').startswith('Üç bip çaldım') and page.evaluate("ilacses.sound.durum") == 'running'
          and page.evaluate("ilacses.sound.ctx === ilacses.kendi.ctx"), f"{page.inner_text('#s-beep-note')} | {page.evaluate('ilacses.sound.durum')}")

    # Barkod numarasıyla arama
    page.goto(URL + '#/ara'); page.wait_for_selector('#view-search:not([hidden])')
    page.fill('#q', '8699821190094')
    wait_js(page, "document.querySelectorAll('#search-results li').length === 1", timeout=8000)
    check('barkod numarasıyla arama', page.inner_text('#search-results li .res__name').startswith('Acnegen'), page.inner_text('#search-results li .res__name'))
    page.fill('#q', '8699821190095'); page.wait_for_timeout(600)
    check('hatalı barkod numarası söylenir', 'geçerli değil' in page.inner_text('#search-status'), page.inner_text('#search-status'))

    # Kamera izni verilmezse rehber çıkar
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    page.evaluate("() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('izin yok', 'NotAllowedError')); }")
    page.click('#btn-scan'); page.wait_for_timeout(600)
    check('kamera izni yoksa adım adım rehber', page.is_visible('#cam-help') and page.locator('#cam-help-steps li').count() == 3 and page.is_visible('#btn-cam-retry'))
    page.screenshot(path=SHOTS / '20-kamera-izni.png')
    axe(page, 'kamera izni rehberi')
    check('rehberde fotoğraftan okuma seçeneği', page.locator('#cam-help input[type=file]').count() == 1)
    page.click('#btn-stop'); page.wait_for_timeout(300)

    # Hiç kod görünmezse kamera kendiliğinden kapanır (testte 4 saniye)
    page.evaluate('''(() => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
      setInterval(() => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#7d7d7d'; g.fillRect(Math.random() * 600, 0, 4, 4); }, 100);
      navigator.mediaDevices.getUserMedia = async () => c.captureStream(10);
      ilacses.scanner.idleStop = 4000;
    })()''')
    n0 = len(spoken(page))
    page.click('#btn-scan')
    stopped = wait_new(page, r'İki dakikadır kodu göremedim', n0, 15)
    page.wait_for_timeout(400)
    check('boşta kalan kamera kendiliğinden kapanır', stopped and not page.evaluate('ilacses.scanner.running') and page.evaluate('ilacses.view') == 'home')
    page.reload(); page.wait_for_selector('#btn-scan')

    # Kullanıcı onaylamadan denetleyici değişirse (başka sekme güncelledi) sayfa kendiliğinden yenilenmez;
    # yeni sürüm akışının tamamı aşağıda ayrı sunucuyla sınanıyor
    page.evaluate("window.__notReloaded = true; navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
    page.wait_for_timeout(500)
    check('onaysız sürüm değişiminde sayfa yenilenmez', page.evaluate('window.__notReloaded === true') and not page.is_visible('#update-bar'))
    page.reload(); page.wait_for_selector('#btn-scan')

    # Ana sayfada zamanı gelen doza "Aldım"
    page.evaluate('''(() => { const d = new Date(); const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      ilacses.cabinet.upsertMed({ gtin: '02000000000046', name: 'IBUPROFEN 100 MG/5 ML 150 ML SURUP', nickname: 'Ateş şurubu', times: [hh] }); })()''')
    page.goto(URL + '#/dolap'); page.wait_for_timeout(200)
    page.goto(URL + '#/'); page.wait_for_timeout(400)
    has_take = page.locator('.plan__take').count()
    if has_take: page.click('.plan__take')
    page.wait_for_timeout(300)
    check('ana sayfada "Aldım" dozu kaydeder', has_take and page.evaluate('ilacses.cabinet.dosesOf("02000000000046").length') == 1)

    # Boş ilaç adında hata ekranda da yazar (WCAG 3.3.1)
    page.goto(URL + '#/duzenle/02000000000046'); page.wait_for_selector('#view-edit:not([hidden])')
    # Form ilacın adıyla dolduktan sonra boşaltılır; yoksa geç gelen doldurma boşaltmayı ezer ve hata hiç çıkmaz
    try: page.wait_for_function("document.querySelector('#f-name').value.length > 0", timeout=5000)
    except Exception: pass
    page.fill('#f-name', ''); page.click('#edit-form button[type=submit]')
    try: page.wait_for_selector('#f-name-err', state='visible', timeout=3000)
    except Exception: pass
    check('boş ad hatası ekranda görünür', page.is_visible('#f-name-err') and page.get_attribute('#f-name', 'aria-invalid') == 'true')
    page.goto(URL + '#/dolap'); page.wait_for_timeout(200)
    check('her ekranın kendi başlığı', page.title() == 'İlaç dolabım · İlaçSes', page.title())

    # Yazı boyutu
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])')
    page.check('input[name="s-size"][value="1.3"]')
    page.goto(URL + '#/'); page.wait_for_timeout(300)
    page.screenshot(path=SHOTS / '19-cok-buyuk-yazi.png')
    # Kesilen öğe var mı: görünür her öğenin sağ kenarı ekranın içinde olmalı
    clipped = page.evaluate('''[...document.querySelectorAll('header *, #view-home *')].filter(e => {
      const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && r.right > innerWidth + 1;
    }).map(e => e.tagName + '.' + e.className).slice(0, 5)''')
    check('yazı boyutu "çok büyük": kesilen öğe yok', page.evaluate("getComputedStyle(document.querySelector('#view-home')).zoom").startswith('1.3') and not clipped, str(clipped))
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])')
    page.check('input[name="s-size"][value="1"]')

    # Listeyi silince açılışta kendiliğinden geri gelmez, düğmeyle geri yüklenir
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])')
    page.once('dialog', lambda d: d.accept())
    page.click('#btn-clear-db'); page.wait_for_timeout(500)
    page.reload(); page.wait_for_selector('#view-settings:not([hidden])'); page.wait_for_timeout(1500)
    check('silinen liste açılışta geri gelmez', page.evaluate('ilacses.db.count()') == 0 and page.is_visible('#btn-restore-db'))
    page.click('#btn-restore-db')
    wait_js(page, '/İlaç listesi yüklendi/.test(document.querySelector("#db-status").textContent)', timeout=40000)
    check('hazır liste geri yüklenir', page.evaluate('ilacses.db.count()') > 20000, page.inner_text('#db-status'))

    # Bütün verileri sil: geçmiş de silinir
    page.once('dialog', lambda d: d.accept())
    page.click('#btn-reset'); page.wait_for_timeout(1500)
    check('"Bütün verileri sil" geçmişi de siler', page.evaluate("ilacses.listScans().length") == 0
          and page.evaluate('ilacses.cabinet.meds.length') == 0)

    # Görmeden kullanım: sıfırlamadan sonra ilk açılış yeniden sorulur
    page.wait_for_selector('#first-run[open]', timeout=5000)
    n0 = len(spoken(page))
    page.click('#fr-start')
    check('ilk açılış dokununca seçenekleri sesli anlatır', wait_new(page, r'üç büyük düğme', n0, 5))
    axe(page, 'ilk açılış, ikinci adım')
    page.click('#first-run button[value="gormez"]'); page.wait_for_timeout(300)
    st = page.evaluate("JSON.parse(localStorage.getItem('ilacses.ayarlar.v1'))")
    check('"Ekranı göremiyorum" dokununca oku ve ekran anlatımını açar', st['touchRead'] and st['screenSpeech'] and st['mode'] == 'ses', str({k: st.get(k) for k in ('touchRead', 'screenSpeech', 'mode')}))
    page.wait_for_timeout(2500)
    n0 = len(spoken(page))
    page.click('#view-home a[href="#/ara"]'); page.wait_for_timeout(300)
    check('dokununca oku: ilk dokunuş yalnızca adını söyler', page.evaluate('ilacses.view') == 'home' and wait_new(page, r'^İlaç ara, bağlantı\. Seçmek için tekrar dokun', n0, 3))
    page.click('#view-home a[href="#/ara"]'); page.wait_for_timeout(300)
    check('dokununca oku: ikinci dokunuş seçer', page.evaluate('ilacses.view') == 'search')
    check('yeni ekran açılınca neresi olduğu söylenir', wait_new(page, r'^İlaç ara\. En üstte', n0, 4))
    n0 = len(spoken(page))
    page.click('#btn-screen-say'); page.wait_for_timeout(100)
    page.click('#btn-screen-say'); page.wait_for_timeout(200)
    check('"Ekranı dinle" ekranı baştan anlatır', wait_new(page, r'^İlaç ara\. En üstte ilacın adını', n0, 3))
    page.focus('#q'); page.wait_for_timeout(200)
    check('yazı kutusuna gelince adı söylenir', wait_new(page, r'barkod numarası, yazı kutusu', n0, 3))
    # Ses seçimi ve titreşim gücü
    page.goto(URL + '#/ayarlar'); page.wait_for_selector('#view-settings:not([hidden])'); page.wait_for_timeout(300)
    opts = page.locator('#s-voicepick option').count()
    page.select_option('#s-voicepick', 'test-tr'); page.wait_for_timeout(300)
    check('ses seçici Türkçe sesleri listeler, seçilen sesle konuşur', opts == 3 and page.evaluate('window.__spoken.at(-1).voice') == 'Test Türkçe', f"{opts} seçenek, {page.evaluate('window.__spoken.at(-1).voice')}")
    check('otomatik seçimde en iyi ses önde', 'Gelişmiş' in page.inner_text('#s-voicepick option:first-child'))
    vib = page.evaluate('''(() => { let got; navigator.vibrate = (p) => { got = p; return true; };
      ilacses.sound.strength = 2.4; ilacses.sound.vibrate([80, 120, 80]); return got; })()''')
    check('titreşim gücü desen sürelerini uzatır, araları korur', vib == [192, 120, 192], str(vib))

    # Tanıtım sayfası: erişilebilirlik ve yatay taşma
    page.goto('http://localhost:8765/tanitim.html'); page.wait_for_timeout(800)
    axe(page, 'tanıtım sayfası')
    check('tanıtım sayfasında yatay taşma yok (390 px)', page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    page.click('.box[data-case="gecmis"]'); page.wait_for_timeout(400)
    check('tanıtım sayfasında canlı deneme', page.inner_text('#demo-speech').startswith('Dikkat. Bu kutunun son kullanma tarihi geçmiş.'), page.inner_text('#demo-speech')[:80])
    page.click('.menu-btn'); page.wait_for_timeout(200)
    check('telefonda menü açılır', page.is_visible('#menu a[href="#sss"]'))
    page.keyboard.press('Escape')
    # Video, alt yazı, jüri kiti
    vid = page.evaluate('''(async () => {
      const v = document.querySelector('#nasil video'); v.preload = 'auto'; v.load();
      await new Promise((r, j) => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(() => j('zaman aşımı'), 8000); });
      const t = v.textTracks[0]; t.mode = 'showing';
      await new Promise((r) => setTimeout(r, 800));
      return { dur: v.duration, w: v.videoWidth, cues: t.cues ? t.cues.length : 0 };
    })()''')
    check('tanıtım videosu ve Türkçe alt yazı yüklenir', vid['dur'] > 25 and vid['w'] == 600 and vid['cues'] >= 5, str(vid))
    import subprocess as _sp
    streams = {v: _sp.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', f'video/{v}'],
                          capture_output=True, text=True).stdout.split() for v in ['ilacses-tanitim.mp4', 'ilacses-tanitim-altyazili.mp4', 'ilacses-tanitim-altyazili-en.mp4']}
    check('tanıtım videolarında ses var', all('audio' in x for x in streams.values()), str(streams))
    page.click('details.transcript summary')
    check('videonun yazılı dökümü açılır', page.locator('details.transcript li').count() >= 4 and page.is_visible('details.transcript li'))
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    page.click('[data-copy="kit-metin"]'); page.wait_for_timeout(300)
    clip = page.evaluate('navigator.clipboard.readText()')
    check('jüri kiti metni kopyalanır', clip.startswith('İlaçSes, görme engelli') and 'Kopyalandı' in page.inner_text('#basin .kit__ok'))
    bad = page.evaluate('''Promise.all([...document.querySelectorAll('.downloads a')].map(a => fetch(a.href, { method: 'HEAD' }).then(r => r.ok ? null : a.getAttribute('href'))))
      .then(a => a.filter(Boolean))''')
    check('jüri kitindeki bütün dosyalar indirilebilir', not bad, str(bad))
    ld = page.evaluate("JSON.parse(document.querySelector('script[type=\"application/ld+json\"]').textContent)['@type']")
    check('arama motoru verisi (JSON-LD) geçerli', ld == 'SoftwareApplication')
    check('tanıtım sayfasındaki görseller yüklenir', page.evaluate("Promise.all([...document.images].map(i => (i.loading = 'eager', i.decode().then(() => i.naturalWidth > 0).catch(() => false)))).then(a => a.every(Boolean))"))

    # İngilizce sayfa
    page.goto('http://localhost:8765/en.html'); page.wait_for_timeout(800)
    axe(page, 'İngilizce sayfa')
    check('İngilizce sayfada yatay taşma yok', page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    page.click('.box[data-case="ayni"]'); page.wait_for_timeout(400)
    check('İngilizce sayfada canlı deneme ve açıklama', 'same active ingredient' in page.inner_text('#demo-voice'))

    page.click('#press .kit .btn'); page.wait_for_timeout(300)
    check('İngilizce kit metni kopyalanır', page.evaluate('navigator.clipboard.readText()').startswith('İlaçSes is a web app'))
    check('İngilizce alt yazı varsayılan', page.evaluate("document.querySelector('#how video track[default]').srclang") == 'en')

    # 404 sayfası (GitHub Pages bunu /ilacses/ altında sunar; yerelde kendi adresinden aç)
    n_err = len(errors)
    page.goto('http://localhost:8765/404.html'); page.wait_for_timeout(400)
    check('404 sayfası uygulamaya ve tanıtıma yönlendirir', page.locator('a[href="/index.html"]').count() == 1 and page.locator('a[href="/tanitim.html"]').count() == 1)
    axe(page, '404 sayfası')
    del errors[n_err:]   # yerelde /ilacses/ kökü yok; stil dosyası 404 verir, yayında vermez

    # Demo sayfası
    page.goto('http://localhost:8765/demo.html'); page.wait_for_timeout(1500)
    page.screenshot(path=SHOTS / '13-demo.png', full_page=True)
    check('demo sayfasında 4 kod', page.locator('#sheet canvas').count() == 4)

    errs = [e for e in errors if 'favicon' not in e]
    check('konsol hatası yok', not errs, ' | '.join(errs[:5]))
    browser.close()

    # Görüntü kalitesi uyarıları: kamera sırayla karanlık, parlamalı, bulanık kutu gösterir (6'şar sn, kod okunamaz).
    # Hem sesli kipte (konuşma motoru) hem ekran okuyucu kipinde (aria-live bölgesi) aynı uyarılar gelmeli.
    QCAM = '/tmp/ilacses-cam-kalite.y4m'
    qb = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={QCAM}'])
    LIVE = """window.__live = [];
      addEventListener('DOMContentLoaded', () => {
        for (const id of ['live-polite', 'live-assertive']) {
          const el = document.getElementById(id);
          new MutationObserver(() => { const t = el.textContent.trim(); if (t) window.__live.push(t); }).observe(el, { childList: true, characterData: true, subtree: true });
        }
      });"""
    for mode in ['ses', 'ekranokuyucu']:
        qctx = qb.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR', permissions=['camera'], has_touch=True, is_mobile=True)
        qctx.add_init_script(FAKE_TTS + LIVE + f"""
          try {{ localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: '{mode}', autoTorch: false }}));
                sessionStorage.setItem('ilacses.ipucu', '1'); }} catch (e) {{}}""")
        qp = qctx.new_page()
        qerr = []
        qp.on('pageerror', lambda e: qerr.append(str(e)))
        qp.goto(URL); wait_js(qp, 'window.ilacses && ilacses.db', timeout=10000)
        qp.click('#btn-scan')
        got = {}
        texts = qp.evaluate('import("./js/quality.js").then(m => m.QUALITY_TEXT)')
        end = time.time() + 30
        while time.time() < end and len(got) < 3:
            heard = spoken(qp) if mode == 'ses' else qp.evaluate('window.__live')
            for k, t in texts.items():
                if k not in got and t in heard: got[k] = round(time.time() - (end - 30), 1)
            time.sleep(0.3)
        label = 'sesli kip' if mode == 'ses' else 'ekran okuyucu kipi'
        for k, name in [('karanlik', 'karanlık'), ('parlama', 'parlama'), ('bulanik', 'bulanıklık')]:
            check(f'kalite uyarısı: {name} ({label})', k in got, f'{got.get(k)} sn' if k in got else 'duyulmadı')
        check(f'kalite uyarıları kod okunmadan gelir ({label})', qp.is_visible('#view-scan') and not qp.is_visible('#view-result'))
        check(f'kalite: sayfa hatası yok ({label})', not qerr, ' | '.join(qerr[:3]))
        qctx.close()
    # Geliştirici kipi: ?gelistirici=1 ile taramada kare/sn ve süreler ekranda
    dctx = qb.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR', permissions=['camera'], has_touch=True, is_mobile=True)
    dctx.add_init_script(FAKE_TTS + """try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' }));
      sessionStorage.setItem('ilacses.ipucu', '1'); } catch (e) {}""")
    dp = dctx.new_page()
    dp.goto(URL + '?gelistirici=1'); wait_js(dp, 'window.ilacses && ilacses.scanner', timeout=10000)
    dp.click('#btn-scan'); dp.wait_for_timeout(3500)
    rep = dp.evaluate('ilacses.scanner.perfReport(3000)')
    txt = dp.inner_text('#dev-stats') if dp.is_visible('#dev-stats') else ''
    check('geliştirici kipinde ölçümler ekranda', 'kare/sn' in txt and rep['analysisFps'] and rep['analysisFps'] > 0, f'{txt} | {rep}')
    dctx.close()
    qb.close()

    # Kutunun yazısından tarih (OCR yedeği), iki kipte: karekodsuz barkodda yazıdaki tarih söylenir,
    # karekodla çelişen yazıda uyarı verilir, yazı okunamıyorsa hiçbir şey söylenmez.
    ob = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    FIXO = ROOT / 'test' / 'fixtures' / 'ocr'
    for mode in ['ses', 'ekranokuyucu']:
        octx = ob.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR')
        octx.add_init_script(FAKE_TTS + LIVE + f"""try {{ localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: '{mode}' }}));
          sessionStorage.setItem('ilacses.ipucu', '1'); }} catch (e) {{}}""")
        op = octx.new_page()
        oerr = []
        op.on('pageerror', lambda e: oerr.append(str(e)))
        op.goto(URL); wait_js(op, 'window.ilacses && ilacses.db', timeout=10000)
        wait_js(op, 'ilacses.db.count().then(n => n > 20000)', timeout=60000, polling=500)
        heard = (lambda: spoken(op)) if mode == 'ses' else (lambda: op.evaluate('window.__live'))
        label = 'sesli kip' if mode == 'ses' else 'ekran okuyucu kipi'
        def photo(name, pattern, timeout=40):
            op.goto(URL + '#/'); op.wait_for_timeout(300)
            n0 = len(heard())
            op.set_input_files('#file-photo', str(FIXO / f'{name}.png'))
            end = time.time() + timeout
            while time.time() < end:
                hit = [t for t in heard()[n0:] if re.search(pattern, t)]
                if hit: return hit[0]
                time.sleep(0.3)
            return None
        t0 = time.time()
        a = photo('barkod-skt', r'yazıda son kullanma tarihi Nisan 2028')
        check(f'OCR: karekod yokken yazıdaki tarih söylenir ({label})', a, f'{time.time() - t0:.1f} sn (ilk yükleme dahil)')
        b = photo('karekod-uyusmaz', r'Dikkat\. Kutunun üstündeki yazıda son kullanma tarihi Mayıs 2027 .*kare kod ise (30 )?Nisan 2028 diyor')
        check(f'OCR: karekodla çelişen yazıda uyarı ({label})', b)
        check(f'OCR: uyuşmazlık sonuç ekranında da yazılı ({label})', 'karekodla uyuşmuyor' in op.inner_text('#result-facts'))
        n0 = len(heard())
        op.goto(URL + '#/'); op.wait_for_timeout(300)
        op.set_input_files('#file-photo', str(FIXO / 'karekod-bulanik-yazi.png'))
        op.wait_for_selector('#view-result:not([hidden])', timeout=20000)
        op.wait_for_timeout(8000)
        extra = [t for t in heard()[n0:] if 'yazıda' in t]
        check(f'OCR: yazı okunamıyorsa sessiz kalınır ({label})', not extra, ' | '.join(extra))
        check(f'OCR: sayfa hatası yok ({label})', not oerr, ' | '.join(oerr[:3]))
        octx.close()

    # Android Chrome hatası: cancel()'dan sonra ilk cümle okunmadan "bitti" sayılıyor; sonuçta ilacın adı kayboluyordu.
    # Motor bir ya da iki cümle yutsa da ad duyulmalı.
    for n_swallow in [1, 2]:
        bctx = ob.new_context()
        bctx.add_init_script("""try { localStorage.setItem('ilacses.kendises', 'kapali'); } catch (e) {}
          window.__heard = []; window.__swallowed = [];
          const s = { speaking: false, pending: false, _q: [], _cur: null, _t: null, _swallow: 0,
            getVoices() { return [{ name: 'Test', lang: 'tr-TR', voiceURI: 't', localService: true }]; }, addEventListener() {},
            cancel() { clearTimeout(this._t); const c = this._cur; this._q = []; this._cur = null; this.speaking = false; this.pending = false;
              this._swallow = %d; c && c.onerror && c.onerror({ error: 'interrupted' }); },
            speak(u) { this._q.push(u); this.pending = this.speaking; if (!this._cur) this._next(); },
            _next() { const u = this._q.shift(); if (!u) { this.speaking = false; this.pending = false; return; }
              this._cur = u; this.speaking = true; this.pending = this._q.length > 0;
              if (this._swallow) { this._swallow--; window.__swallowed.push(u.text); this._t = setTimeout(() => { this._cur = null; u.onend && u.onend(); this._next(); }, 5); return; }
              u.onstart && u.onstart();
              this._t = setTimeout(() => { this._cur = null; window.__heard.push(u.text); u.onend && u.onend(); this._next(); }, Math.min(1500, 40 * u.text.length)); } };
          Object.defineProperty(window, 'speechSynthesis', { value: s, configurable: true });
          window.SpeechSynthesisUtterance = function (t) { this.text = t; };
          try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' })); sessionStorage.setItem('ilacses.ipucu', '1'); } catch (e) {}""" % n_swallow)
        bp = bctx.new_page()
        bp.goto(URL); wait_js(bp, 'window.ilacses && ilacses.speaker', timeout=10000)
        bp.evaluate("""() => { ilacses.speaker.say('Kod ortada, telefonu sabit tut, okuyorum.', 'normal');
          setTimeout(() => ilacses.speaker.say('Cromtol 5 miligram tablet, 28 tablet. Etken madde: nebivolol hidroklorür. Son kullanma tarihi 30 Nisan 2028.', 'high'), 300); }""")
        bp.wait_for_timeout(8000)
        heard_b = bp.evaluate('window.__heard')
        check(f'ses motoru kesmeden sonra {n_swallow} cümle yutsa da ilacın adı duyulur (Android Chrome hatası)',
              heard_b[:1] == ['Cromtol 5 miligram tablet, 28 tablet.'] and heard_b.count('Cromtol 5 miligram tablet, 28 tablet.') == 1 and 'Son kullanma tarihi 30 Nisan 2028.' in heard_b,
              json.dumps(heard_b, ensure_ascii=False))
        bctx.close()

    # Uygulamanın kendi sesi: model iner, ses telefonda üretilir, telefonun sesi susar; ekran okuyucu kipinde
    # devreye girmez; dosyalar inmezse ya da telefonun bir sesi seçilirse telefonun sesi konuşur.
    KSPY = """window.__kendiSesTest = true; window.__kaynak = [];
      const _st = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) { window.__kaynak.push(+this.buffer.duration.toFixed(2)); return _st.apply(this, a); };"""
    # Güncelleme: telefonda önceki ses modeli duruyorsa uygulamanın kendi sesi kesilmez. O açılışta önceki model konuşur
    # (kendi kurallarıyla), yenisi arkada iner; sonraki açılışta yenisi konuşur ve önceki dosyalar silinir.
    # Önceki dosyalar depoda olmadığı için içerik olarak bugünkü model önceki adlarla önbelleğe konur: sınanan şey geçiş yoludur.
    ectx = ob.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR')
    ep0 = ectx.new_page(); ep0.goto(URL.replace('index.html', 'manifest.webmanifest'))
    ep0.evaluate("""async () => { const c = await caches.open('ilacses-ses-1');
      for (const [eski, yeni] of [['vendor/ses/tr-dfki-int8.onnx.gz', 'vendor/ses/tr-dfki2-int8.onnx.gz'], ['vendor/ses/tr-dfki.json', 'vendor/ses/tr-dfki2.json']])
        await c.put(new URL(eski, location.href).href, new Response(await (await fetch(new URL(yeni, location.href))).blob())); }""")
    ep0.close()
    ectx.add_init_script(KSPY + FAKE_TTS + LIVE + """try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' }));
      sessionStorage.setItem('ilacses.ipucu', '1'); } catch (e) {}""")
    ONB = """async () => { const c = await caches.open('ilacses-ses-1'); return (await c.keys()).map(r => r.url.split('/').pop()).sort(); }"""
    def ac_ve_soyle():
        ep = ectx.new_page(); ep.goto(URL); wait_js(ep, 'window.ilacses && ilacses.kendi', timeout=10000)
        ep.mouse.click(200, 300)
        wait_js(ep, "['hazir', 'hata'].includes(ilacses.kendi.durum)", timeout=90000)
        ep.evaluate("""() => { window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; }; ilacses.speaker.say('Dikkat. Bu ilaç bitiyor.', 'high'); }""")
        try: wait_js(ep, 'window.__bitti', timeout=40000)
        except Exception: pass
        return ep
    ep = ac_ve_soyle(); ek = ep.evaluate('window.__kaynak')
    check('güncellemeden sonraki ilk açılışta telefondaki önceki ses modeli konuşur (kendi kurallarıyla: "Dikkat." ayrı parça)',
          ep.evaluate('ilacses.kendi.durum') == 'hazir' and ep.evaluate('ilacses.kendi.oncekiModel') is True and len(ek) == 2 and not any('Dikkat' in t for t in spoken(ep)),
          f"durum {ep.evaluate('ilacses.kendi.durum')}, önceki {ep.evaluate('ilacses.kendi.oncekiModel')}, parçalar {ek}, {ep.evaluate('ilacses.kendi.hataMesaji || String()')}")
    try: wait_js(ep, "(%s)().then(a => { window.__onb = a; }) && (window.__onb || []).includes('tr-dfki2-int8.onnx.gz')" % ONB, timeout=30000)
    except Exception: pass
    check('yeni ses modeli o sırada arkada iner', 'tr-dfki2-int8.onnx.gz' in ep.evaluate(ONB) and 'tr-dfki2.json' in ep.evaluate(ONB), str(ep.evaluate(ONB)))
    ep.close()
    ep = ac_ve_soyle(); ek = ep.evaluate('window.__kaynak'); onb = ep.evaluate(ONB)
    check('sonraki açılışta yeni model konuşur ("Dikkat" sonraki cümleyle tek parça) ve önceki dosyalar silinir',
          ep.evaluate('ilacses.kendi.oncekiModel') is False and len(ek) == 1 and 'tr-dfki-int8.onnx.gz' not in onb and 'tr-dfki.json' not in onb,
          f"önceki {ep.evaluate('ilacses.kendi.oncekiModel')}, parçalar {ek}, önbellek {onb}")
    ectx.close()

    for kosul in ['normal', 'inmez']:
        kctx = ob.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR')
        if kosul == 'inmez': kctx.route('**/vendor/ses/*.gz', lambda r: r.fulfill(status=404, body='yok'))
        kctx.add_init_script(KSPY + FAKE_TTS + LIVE + """try { localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' }));
          sessionStorage.setItem('ilacses.ipucu', '1'); } catch (e) {}""")
        kp = kctx.new_page()
        kp.goto(URL); wait_js(kp, 'window.ilacses && ilacses.kendi', timeout=10000)
        kp.mouse.click(200, 300)                                  # ilk dokunuş: ses çıkışı açılır
        wait_js(kp, "['hazir', 'hata'].includes(ilacses.kendi.durum)", timeout=90000)
        durum = kp.evaluate('ilacses.kendi.durum')
        metin = 'Tansiyon ilacım. Cromtol 5 miligram tablet, 28 tablet. Son kullanma tarihi 30 Nisan 2028.'
        kp.evaluate("""(m) => { window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; }; ilacses.speaker.say(m, 'high'); }""", metin)
        if kosul == 'normal':
            check('kendi sesi: model iner ve hazır olur', durum == 'hazir', kp.evaluate('ilacses.kendi.hataMesaji || ""'))
            wait_js(kp, 'window.__kaynak.length > 0', timeout=30000)
            busy = kp.evaluate('ilacses.speaker.busy')
            wait_js(kp, 'window.__bitti', timeout=60000)
            kay = kp.evaluate('window.__kaynak')
            check('kendi sesi konuşur, telefonun sesi susar; bitince "bitti" olur',
                  len(kay) >= 3 and sum(kay) > 4 and busy and not any('Cromtol' in t for t in spoken(kp)) and not kp.evaluate('ilacses.speaker.busy'),
                  f'parça süreleri {kay}, konuşurken meşgul={busy}')
            onb = kp.evaluate("""async () => { const c = await caches.open('ilacses-ses-1'); return (await c.keys()).map(r => r.url.split('/').pop()).sort(); }""")
            check('kendi sesi dosyaları ayrı önbellekte (sürüm güncellemesinde silinmez)',
                  {'ort-wasm-simd-threaded.wasm.gz', 'tr-dfki2-int8.onnx.gz', 'tr-dfki2.json'} <= set(onb), str(onb))
            # Uzun cümle konuşurken "Sustur": hemen susar
            n0 = kp.evaluate('window.__kaynak.length')
            kp.evaluate("ilacses.speaker.say('Bu uzun bir deneme cümlesidir, araya girip susturacağım. Sonraki cümleler hiç duyulmamalı. Hiç biri.', 'high')")
            wait_js(kp, f'window.__kaynak.length > {n0}', timeout=30000)
            kp.evaluate('ilacses.speaker.stop()'); kp.wait_for_timeout(2500)
            check('kendi sesi "Sustur" ile hemen susar, sonraki cümleler gelmez',
                  kp.evaluate(f'window.__kaynak.length') == n0 + 1 and not kp.evaluate('ilacses.speaker.busy'), str(kp.evaluate('window.__kaynak')[n0:]))
            # Ekran okuyucu kipinde kendi sesi devreye girmez, metin aria-live'a yazılır
            n1 = kp.evaluate('window.__kaynak.length')
            kp.evaluate("ilacses.speaker.mode = 'ekranokuyucu'; ilacses.speaker.say('Ekran okuyucu deneme.', 'high')"); kp.wait_for_timeout(1500)
            check('ekran okuyucu kipinde kendi sesi konuşmaz, metin ekran okuyucuya gider',
                  kp.evaluate('window.__kaynak.length') == n1 and 'Ekran okuyucu deneme.' in kp.evaluate('window.__live.join(" | ")'), '')
            kp.evaluate("ilacses.speaker.mode = 'ses'")
            # Yavaş tekrar hızında ses karekökle uzar, cümleler arasındaki duraklama da uzar; boş metin takılmaz
            def zamanlar(metin, hiz):
                kp.evaluate('window.__kaynak = []; window.__bas = []; window.__bitti = false')
                kp.evaluate("""([m, h]) => { const c = ilacses.kendi.ctx; const _s = AudioBufferSourceNode.prototype.start;
                  AudioBufferSourceNode.prototype.start = function (w, ...r) { window.__bas.push([w, this.buffer.duration]); return _s.call(this, w, ...r); };
                  ilacses.speaker.onend = () => { window.__bitti = true; AudioBufferSourceNode.prototype.start = _s; };
                  ilacses.speaker.say(m, 'high', { rate: h }); }""", [metin, hiz])
                wait_js(kp, 'window.__bitti', timeout=60000)
                b = kp.evaluate('window.__bas')
                return sum(d for _, d in b), (b[1][0] - b[0][0] - b[0][1]) if len(b) > 1 else None
            ses1, ara1 = zamanlar('Günde bir kez. Yemekten sonra.', 1)
            ses55, ara55 = zamanlar('Günde bir kez. Yemekten sonra.', 0.55)
            check('yavaş hızda ses en çok 1/√hız kat uzar, cümle arası duraklama 1/hız kat uzar',
                  ara1 is not None and ara55 is not None and 1.15 < ses55 / ses1 < 1.55 and abs(ara55 - 0.5 / 0.55) < 0.06 and abs(ara1 - 0.5) < 0.06,
                  f'ses {ses1:.2f}→{ses55:.2f} sn, ara {ara1}→{ara55}')
            kp.evaluate("window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; }; ilacses.speaker.say('', 'high')")
            kp.wait_for_timeout(1500)
            check('boş metin takılmaz: konuşma hemen biter, ses meşgul kalmaz', not kp.evaluate('ilacses.speaker.busy'), '')
            # Ses çıkışı kapalıyken (telefonlarda kamera açılırken ya da arkadan dönünce olur) söz kaybolmamalı.
            # Kapalı çıkışa verilen ses hata vermeden kaybolur; 1.11.1'de sonuç bu yüzden kendiliğinden okunmuyordu.
            gercek = 'window.__kaynak.filter((d) => d > 0).length'      # çıkışı açma denemesinin bir örneklik sessiz sesi sayılmaz
            def kapat(acilabilir):
                kp.evaluate("""async (acilabilir) => { const c = ilacses.kendi.ctx; window.__resume = window.__resume || c.resume;
                  c.resume = acilabilir ? window.__resume : () => Promise.resolve(); await c.suspend(); }""", acilabilir)
            def ac():
                kp.evaluate('async () => { const c = ilacses.kendi.ctx; c.resume = window.__resume; await c.resume(); }')
            SOYLE = """([m, ek]) => { window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; };
              ilacses.speaker.say(m, 'high'); if (ek) ilacses.speaker.say(ek, 'normal'); }"""
            # 1) Çıkış açılamıyor: yarım saniye içinde telefonun sesi söyler; sırada bekleyen cümle de söylenir
            kapat(False); k0 = kp.evaluate(gercek); s0 = len(spoken(kp)); t0 = time.time()
            kp.evaluate(SOYLE, ['Çıkış kapalıyken sonuç okunur.', 'Sıradaki not da okunur.'])
            ok = wait_new(kp, r'Çıkış kapalıyken sonuç okunur\. Sıradaki not da okunur\.', s0, 5); sure = time.time() - t0
            wait_js(kp, 'window.__bitti', timeout=10000)
            check('ses çıkışı açılamıyorsa söz kaybolmaz: telefonun sesi söyler, sıradaki cümleyle birlikte',
                  bool(ok) and sure < 2.5 and kp.evaluate(gercek) == k0 and not kp.evaluate('ilacses.speaker.busy')
                  and kp.evaluate('ilacses.speaker.kendiAcik') and kp.evaluate('ilacses.kendi.durum') == 'hazir',
                  f"{sure:.1f} sn, {kp.evaluate('ilacses.kendi.olcum.son')}")
            # 2) Kutu okununca sonuç da aynı yoldan kendiliğinden okunur (düğmeye basmadan)
            s0 = len(spoken(kp))
            kp.evaluate("""async () => { const { parseGs1, buildGs1 } = await import('./js/gs1.js'); await ilacses.db.loadDemo();
              const yy = String((new Date().getFullYear() + 1) % 100).padStart(2, '0');
              ilacses.showResult(parseGs1(buildGs1({ gtin: '02000000000015', serial: 'S1', expiry: yy + '0630', batch: 'B1' }))); }""")
            ok = wait_new(kp, r'Son kullanma tarihi', s0, 12)
            check('çıkış kapalıyken okutulan kutunun sonucu kendiliğinden okunur',
                  bool(ok) and kp.evaluate('ilacses.view') == 'result' and kp.evaluate(gercek) == k0, str(spoken(kp)[s0:])[:160])
            kp.evaluate('ilacses.speaker.stop()')
            # 3) Çıkış açılabiliyorsa kısa beklemeden sonra uygulamanın kendi sesi konuşur, telefonun sesi karışmaz
            kapat(True); k0 = kp.evaluate(gercek); s0 = len(spoken(kp))
            kp.evaluate(SOYLE, ['Çıkış yeniden açılınca kendi sesimle konuşurum.', None])
            wait_js(kp, 'window.__bitti', timeout=60000)
            son = kp.evaluate('ilacses.kendi.olcum.son')
            check('ses çıkışı yeniden açılabiliyorsa uygulamanın kendi sesi konuşur',
                  kp.evaluate(gercek) > k0 and not any('yeniden açılınca' in t for t in spoken(kp)[s0:]) and son['cikis'] == 'suspended' and son['sonuc'] == 'uygulamanın sesi', str(son))
            # 4) Çıkış tam konuşma başlarken kapanırsa (açık görünüp ilerlemezse): bir saniye içinde fark edilir, telefonun sesi söyler
            s0 = len(spoken(kp))
            kp.evaluate("""(m) => { const c = ilacses.kendi.ctx; window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; };
              ilacses.speaker.say(m, 'high'); c.resume = () => Promise.resolve(); c.suspend(); }""", 'Ses ilerlemezse telefonun sesi söyler.')
            ok = wait_new(kp, r'Ses ilerlemezse telefonun sesi söyler', s0, 15)
            wait_js(kp, 'window.__bitti', timeout=10000)
            check('konuşma başlarken çıkış kapanırsa fark edilir ve telefonun sesi söyler',
                  bool(ok) and not kp.evaluate('ilacses.speaker.busy') and 'ilerlemedi' in kp.evaluate('ilacses.kendi.olcum.son.sonuc'), str(kp.evaluate('ilacses.kendi.olcum.son')))
            ac()
            # İnternet yokken: sayfa önbellekten açılır, kendi sesi de önbellekten yüklenip konuşur
            kctx.set_offline(True)
            kp.reload(); wait_js(kp, 'window.ilacses && ilacses.kendi', timeout=15000)
            kp.mouse.click(200, 300)
            wait_js(kp, "['hazir', 'hata'].includes(ilacses.kendi.durum)", timeout=60000)
            kp.evaluate("window.__bitti = false; ilacses.speaker.onend = () => { window.__bitti = true; }; ilacses.speaker.say('İnternet yokken de konuşurum.', 'high')")
            wait_js(kp, 'window.__bitti', timeout=60000)
            check('internet yokken kendi sesi önbellekten yüklenir ve konuşur',
                  kp.evaluate('ilacses.kendi.durum') == 'hazir' and kp.evaluate('window.__kaynak.length') > 0 and not any('İnternet yokken' in t for t in spoken(kp)),
                  kp.evaluate('ilacses.kendi.durum'))
            kctx.set_offline(False)
            # Ayarlarda telefonun bir sesi seçilince telefonun sesi konuşur
            kp.goto(URL + '#/ayarlar'); wait_js(kp, 'window.ilacses && ilacses.view === "settings"', timeout=10000)
            label0 = kp.evaluate("document.querySelector('#s-voicepick').options[0].textContent")
            kp.select_option('#s-voicepick', 'test-tr'); kp.wait_for_timeout(1200)
            check('ayarlarda "Otomatik" kendi sesi; telefonun sesi seçilince o konuşur',
                  "kendi sesi" in label0 and any('Bu ses seçildi' in t for t in spoken(kp)), label0)
            rtf = kp.evaluate('ilacses.kendi.ozet()')
            print('   kendi sesi ölçümü (bu bilgisayar, tarayıcı):', rtf)
        else:
            wait_js(kp, 'window.__bitti', timeout=20000)
            check('kendi sesi inemezse telefonun sesi konuşur', durum == 'hata' and any('Cromtol' in t for t in spoken(kp)) and kp.evaluate('window.__kaynak.length') == 0, durum)
        kctx.close()

    # Benzer etkili ilaç uyarısı (ATC 4. düzey): varsayılan kapalı; açılınca iki kipte de söylenir
    for mode, on in [('ses', False), ('ses', True), ('ekranokuyucu', True)]:
        actx = ob.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR')
        extra = ', atcWarning: true' if on else ''
        actx.add_init_script(FAKE_TTS + LIVE + f"""try {{ localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: '{mode}', ocr: false{extra} }}));
          sessionStorage.setItem('ilacses.ipucu', '1'); }} catch (e) {{}}""")
        ap = actx.new_page()
        ap.goto(URL); wait_js(ap, 'window.ilacses && ilacses.db', timeout=10000)
        wait_js(ap, 'ilacses.db.count().then(n => n > 20000)', timeout=60000, polling=500)
        label = 'sesli kip' if mode == 'ses' else 'ekran okuyucu kipi'
        if not on:
            check('benzer etkili ilaç uyarısı varsayılan olarak kapalı', ap.evaluate('ilacses.settings.atcWarning') is False)
            ap.goto(URL + '#/ayarlar'); ap.wait_for_timeout(400)
            check('benzer etkili ilaç ayarı ayarlarda var ve işaretsiz', ap.is_visible('#s-atc') and not ap.is_checked('#s-atc'))
            ap.goto(URL + '#/')
        ap.evaluate("""ilacses.cabinet.upsertMed({ gtin: '08699786030107', name: 'BELOC DURULES 200 MG YAVAŞ SALIMLI FİLM TABLET, 20 ADET',
          ingredient: 'metoprolol tartarat', atc: 'C07AB02', nickname: 'Beloc', times: [] })""")
        heard = (lambda: spoken(ap)) if mode == 'ses' else (lambda: ap.evaluate('window.__live'))
        n0 = len(heard())
        ap.set_input_files('#file-photo', str(ROOT / 'test' / 'fixtures' / 'gercek-gtin-cromtol.png'))
        ap.wait_for_selector('#view-result:not([hidden])', timeout=20000)
        end = time.time() + 8
        hit = None
        while time.time() < end and not hit:
            hit = next((t for t in heard()[n0:] if 'Beloc ile ilaç sınıflandırmasında aynı alt grupta' in t), None)
            time.sleep(0.3)
        if on:
            check(f'benzer etkili ilaç uyarısı ({label})', hit and 'Benzer etkili ilaç' in ap.inner_text('#result-facts'), hit or '')
            grp = next((t for t in heard()[n0:] if t.startswith('Cromtol') and 'İlaç grubu: kalp ve tansiyon ilacı, beta engelleyici.' in t), None)
            check(f'gerçek listedeki ilaçta adın hemen ardından ne ilacı olduğu söylenir ({label})', grp and 'Ne ilacı' in ap.inner_text('#result-facts'), grp or '')
        else:
            check('ayar kapalıyken benzer etkili ilaç uyarısı yok', not hit and 'Benzer etkili ilaç' not in ap.inner_text('#result-facts'))
        actx.close()
    ob.close()

    # Güvenlik: sıkı CSP (bütün sayfalar, ihlal yok), başka sunucuya istek yok, şifreli kasa, parolalı yedek
    CSPLOG = """window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || '') + ' ' + (e.sourceFile || '') + ':' + e.lineNumber));"""
    cb = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}'])
    cctx = cb.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR', permissions=['camera'], has_touch=True, is_mobile=True)
    cctx.add_init_script(FAKE_TTS + CSPLOG + """try { if (!sessionStorage.getItem('tohum')) {
        sessionStorage.setItem('tohum', '1'); sessionStorage.setItem('ilacses.ipucu', '1');
        localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({ onboarded: true, onboardVersion: 2, mode: 'ses' }));
        // Eski sürümün düz metin kayıtları: açılışta şifreli kasaya taşınmalı
        localStorage.setItem('ilacses.dolap.v1', JSON.stringify({ meds: { '08699536011097': { gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET',
          nickname: 'Tansiyon ilacım', ingredient: 'nebivolol hcl', times: ['20:00'], boxes: {} } }, log: [{ gtin: '08699536011097', ts: Date.now() - 3600000 }] }));
        localStorage.setItem('ilacses.gecmis.v1', JSON.stringify([{ raw: 'eski', gtin: '08699536011097', title: 'Cromtol', level: 'ok', ts: Date.now() - 7200000 }]));
      } } catch (e) {}""")
    third = []
    cctx.on('request', lambda r: None if r.url.startswith(('http://localhost:8765/', 'data:', 'blob:')) else third.append(r.url))
    cp = cctx.new_page()
    cerr = []
    cp.on('pageerror', lambda e: cerr.append(str(e)))
    csp_all = {}
    cp.goto(URL); wait_js(cp, 'window.ilacses && ilacses.db', timeout=10000)
    check('kasa: eski düz kayıtlar kayıpsız taşınır', cp.evaluate("ilacses.cabinet.get('08699536011097')?.nickname") == 'Tansiyon ilacım'
          and cp.evaluate("ilacses.cabinet.state.log.length") == 1 and cp.evaluate("ilacses.listScans().length") == 1)
    check('kasa: düz metin silindi, kayıtlar şifreli', cp.evaluate("""(async () => {
        const plainGone = localStorage.getItem('ilacses.dolap.v1') === null && localStorage.getItem('ilacses.gecmis.v1') === null;
        const rec = await ilacses.vault.raw('ilacses.dolap.v1');
        const txt = new TextDecoder().decode(rec.ct);
        const key = await ilacses.vault.raw('__anahtar');
        return ilacses.vault.encrypted && plainGone && !txt.includes('CROMTOL') && key.extractable === false;
      })()"""))
    cp.reload(); wait_js(cp, 'window.ilacses && ilacses.cabinet', timeout=10000)
    check('kasa: yeniden açılınca veri aynı', cp.evaluate("ilacses.cabinet.get('08699536011097')?.nickname") == 'Tansiyon ilacım')
    wait_js(cp, 'ilacses.db.count().then(n => n > 20000)', timeout=60000, polling=500)
    cp.click('#btn-scan')
    cp.wait_for_selector('#view-result:not([hidden])', timeout=40000)
    cp.wait_for_timeout(6000)                                  # OCR (wasm, işçi) de CSP altında çalışsın
    csp_all['uygulama: tarama, sonuç, OCR'] = cp.evaluate('window.__csp')
    cp.goto(URL + '#/ayarlar'); cp.wait_for_timeout(400)
    cp.click('#btn-export'); cp.wait_for_selector('#pass-dialog[open]'); cp.click('#pd-cancel')
    csp_all['uygulama: ayarlar ve parola penceresi'] = cp.evaluate('window.__csp')
    for page_url, wait in [('tanitim.html', 800), ('en.html', 800), ('demo.html', 1500), ('404.html', 300), ('erisilebilirlik.html', 300)]:
        cp.goto('http://localhost:8765/' + page_url); cp.wait_for_timeout(wait)
        csp_all[page_url] = cp.evaluate('window.__csp')
    bad = {k: v for k, v in csp_all.items() if v}
    check('CSP: hiçbir sayfada ve akışta ihlal yok (satır içi betik/stil yok)', not bad, json.dumps(bad, ensure_ascii=False)[:600])
    check('CSP: bütün sayfalarda sıkı politika var', all(
        "script-src 'self' 'wasm-unsafe-eval'" in (ROOT / f).read_text(encoding='utf-8') and "object-src 'none'" in (ROOT / f).read_text(encoding='utf-8')
        for f in ['index.html', 'tanitim.html', 'en.html', 'demo.html', '404.html', 'erisilebilirlik.html']))
    check('veri telefondan çıkmaz: başka hiçbir sunucuya istek yok', not third, ' | '.join(third[:5]))
    check('güvenlik oturumunda sayfa hatası yok', not cerr, ' | '.join(cerr[:3]))
    cctx.close(); cb.close()

    # Parolalı yedek, iki kipte: kısa parola reddedilir, yanlış parola açık hata verir, doğru parola geri yükler
    yb = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    for mode in ['ses', 'ekranokuyucu']:
        yctx = yb.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR', accept_downloads=True)
        yctx.add_init_script(FAKE_TTS + LIVE + f"""try {{ localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: '{mode}' }}));
          sessionStorage.setItem('ilacses.ipucu', '1'); }} catch (e) {{}}""")
        yp = yctx.new_page()
        yp.goto(URL); wait_js(yp, 'window.ilacses && ilacses.cabinet', timeout=10000)
        yp.evaluate("ilacses.cabinet.upsertMed({ gtin: '08699536011097', name: 'CROMTOL 5 MG TABLET, 28 TABLET', nickname: 'Tansiyon ilacım', times: ['20:00'] })")
        heard = (lambda: spoken(yp)) if mode == 'ses' else (lambda: yp.evaluate('window.__live'))
        label = 'sesli kip' if mode == 'ses' else 'ekran okuyucu kipi'
        def said(pattern, since, timeout=8):
            end = time.time() + timeout
            while time.time() < end:
                if any(re.search(pattern, t) for t in heard()[since:]): return True
                time.sleep(0.2)
            return False
        yp.goto(URL + '#/ayarlar'); yp.wait_for_timeout(400)
        PW = 'gizli-parola-42'
        yp.click('#btn-export'); yp.wait_for_selector('#pass-dialog[open]')
        n0 = len(heard())
        yp.fill('#pd-pass', 'kisa'); yp.click('#pd-ok')
        check(f'yedek: kısa parola reddedilir ve söylenir ({label})', said(r'en az 8 karakter', n0) and yp.is_visible('#pd-err'))
        yp.check('#pd-show'); yp.fill('#pd-pass', PW)
        # Görmeden kullanımda (dokununca oku) odaklanan kutunun adı ve içeriği okunur; parola kutusunun içeriği okunmamalı
        yp.evaluate('ilacses.settings.touchRead = true')
        yp.focus('#pd-ok'); yp.focus('#pd-pass'); yp.wait_for_timeout(300)
        yp.evaluate('ilacses.settings.touchRead = false')
        announced = mode != 'ses' or any(t.startswith('Parola, parola kutusu') for t in heard())
        check(f'yedek: parola hiçbir koşulda sesli okunmaz, kutunun adı okunur ({label})', not any(PW in t for t in heard()) and announced)
        with yp.expect_download() as dl:
            yp.click('#pd-ok')
        path_dl = dl.value.path()
        body = Path(path_dl).read_text(encoding='utf-8')
        check(f'yedek: dosya şifreli, içinde ilaç adı yok ({label})', '"bicim": "ilacses-yedek"' in body.replace('":"', '": "') and 'CROMTOL' not in body and 'Tansiyon' not in body)
        check(f'yedek: indirildiği söylenir ({label})', said(r'Parolalı yedek indirildi', n0))
        yp.evaluate('ilacses.cabinet.clear()')
        n1 = len(heard())
        yp.set_input_files('#file-backup', path_dl); yp.wait_for_selector('#pass-dialog[open]')
        yp.fill('#pd-pass', 'yanlis-parola'); yp.click('#pd-ok')
        check(f'yedek: yanlış parolada açık hata, veri değişmez ({label})', said(r'Parola yanlış', n1) and yp.evaluate("ilacses.cabinet.isEmpty"))
        n2 = len(heard())
        yp.set_input_files('#file-backup', path_dl); yp.wait_for_selector('#pass-dialog[open]')
        yp.fill('#pd-pass', PW); yp.click('#pd-ok')
        check(f'yedek: doğru parolayla geri yüklenir ({label})', said(r'Yedek geri yüklendi', n2) and yp.evaluate("ilacses.cabinet.get('08699536011097')?.nickname") == 'Tansiyon ilacım')
        yctx.close()
    yb.close()

    # Çevrimdışı ve güncelleme: sitenin kopyası ayrı bir sunucudan açılır, sonra sw.js değiştirilir.
    # Yeni sürüm beklemeli, kullanıcıya iki kipte de söylenmeli, "Şimdi güncelle" ile etkinleşmeli.
    import shutil, subprocess, socket
    SWDIR = Path('/tmp/ilacses-sw-test')
    shutil.rmtree(SWDIR, ignore_errors=True)
    shutil.copytree(ROOT, SWDIR, ignore=shutil.ignore_patterns('node_modules', '.git', 'docs', 'test', 'tools', 'kit', 'video', '*.mp4'))
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '-d', str(SWDIR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: socket.create_connection(('localhost', 8766), 0.2).close(); break
        except OSError: time.sleep(0.1)
    sb = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    try:
        for mode in ['ses', 'ekranokuyucu']:
            sw_text = (ROOT / 'sw.js').read_text(encoding='utf-8')
            (SWDIR / 'sw.js').write_text(sw_text, encoding='utf-8')
            sctx = sb.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR')
            sctx.add_init_script(FAKE_TTS + LIVE + f"""try {{ localStorage.setItem('ilacses.ayarlar.v1', JSON.stringify({{ onboarded: true, onboardVersion: 2, mode: '{mode}' }}));
              sessionStorage.setItem('ilacses.ipucu', '1'); }} catch (e) {{}}""")
            sp = sctx.new_page()
            sp.goto('http://localhost:8766/index.html')
            wait_js(sp, 'navigator.serviceWorker.controller !== null', timeout=30000)
            label = 'sesli kip' if mode == 'ses' else 'ekran okuyucu kipi'
            old_cache = sp.evaluate('caches.keys()')
            check(f'ilk kurulumda güncelleme haberi yok ({label})', not sp.is_visible('#update-bar'))
            # Çevrimdışı: ağ kesikken sayfa yeniden açılır
            sctx.set_offline(True)
            sp.reload(); sp.wait_for_selector('#btn-scan', timeout=10000)
            check(f'internetsiz açılır ({label})', sp.is_visible('#btn-scan'))
            sctx.set_offline(False)
            # Yeni sürüm yayımlandı
            new_name = f'ilacses-test-{mode}'
            (SWDIR / 'sw.js').write_text(re.sub(r"const CACHE = '[^']+';", f"const CACHE = '{new_name}';", sw_text), encoding='utf-8')
            sp.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update())')
            sp.wait_for_selector('#update-bar:not([hidden])', timeout=20000)
            msg = 'Uygulamanın yeni sürümü hazır'
            heard = (lambda: any(msg in t for t in spoken(sp))) if mode == 'ses' else (lambda: any(msg in t for t in sp.evaluate('window.__live')))
            end = time.time() + 5
            while time.time() < end and not heard(): time.sleep(0.2)
            check(f'yeni sürüm haberi ekranda ve {"sesle" if mode == "ses" else "ekran okuyucuya"} ({label})', heard())
            check(f'yeni sürüm onay gelene kadar bekler ({label})', sp.evaluate('navigator.serviceWorker.getRegistration().then(r => !!r.waiting)'))
            with sp.expect_navigation(timeout=15000):
                sp.click('#btn-update')
            wait_js(sp, 'navigator.serviceWorker.controller !== null', timeout=15000)
            keys = sp.evaluate('caches.keys()')
            check(f'"Şimdi güncelle" yeni sürümü etkinleştirir, eski önbellek silinir ({label})', keys == [new_name], f'{old_cache} -> {keys}')
            sctx.close()
    finally:
        sb.close(); srv.terminate()

# README'deki mimari diyagramı (Mermaid) gerçekten çiziliyor mu: GitHub'ın kullandığı kütüphaneyle ayrıştır ve çiz
with sync_playwright() as p:
    mb = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    mp = mb.new_page()
    mp.set_content('<!doctype html><html><body></body></html>')
    mp.add_script_tag(path=str(ROOT / 'node_modules' / 'mermaid' / 'dist' / 'mermaid.min.js'))
    src = re.search(r'```mermaid\n(.*?)```', (ROOT / 'README.md').read_text(encoding='utf-8'), re.S)[1]
    res = mp.evaluate("""async (src) => {
      try { mermaid.initialize({ startOnLoad: false }); await mermaid.parse(src); const { svg } = await mermaid.render('mimari', src);
        return { ok: true, dugum: (svg.match(/class="node /g) || []).length }; }
      catch (e) { return { ok: false, hata: String(e).slice(0, 300) }; } }""", src)
    check('README mimari diyagramı (Mermaid) hatasız çiziliyor', res.get('ok'), json.dumps(res, ensure_ascii=False))
    mb.close()

print(f"\n{sum(ok for _, ok, _ in results)}/{len(results)} kontrol geçti")
(ROOT / 'test' / 'konusulanlar.json').write_text(json.dumps(dict(sorted(KONUSULAN.items())), ensure_ascii=False, indent=0), encoding='utf-8')
(ROOT / 'test' / 'e2e-sonuc.json').write_text(json.dumps({'tarih': time.strftime('%Y-%m-%d'), 'gecen': sum(ok for _, ok, _ in results), 'toplam': len(results),
    'kontroller': [{'ad': n, 'gecti': ok, 'ayrinti': d[:300]} for n, ok, d in results]}, ensure_ascii=False, indent=1), encoding='utf-8')
