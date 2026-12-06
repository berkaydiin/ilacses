"""Testleri yerel sunucuyla çalıştırır: sunucu yalnızca test süresince açık kalır.
Kullanım: python3 test/sunucu.py python3 test/e2e.py   (proje klasöründen)"""
import functools, http.server, subprocess, sys, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
class Sessiz(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
Handler = functools.partial(Sessiz, directory=str(ROOT))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
try:
    sys.exit(subprocess.call(sys.argv[1:], cwd=ROOT))
finally:
    srv.shutdown()
