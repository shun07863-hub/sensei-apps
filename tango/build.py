# 使い方: python3 build.py  → index.html（1ファイル）を作る
import base64, hashlib, pathlib, re
d = pathlib.Path(__file__).parent
VERSION = '2026-12-25c'
html = (d / 'src.html').read_text(encoding='utf-8')
html = html.replace('/*VERSION*/', VERSION)
import json
levels = [json.loads(p.read_text(encoding='utf-8')) for p in sorted((d / 'wordlists').glob('*.json'))]
html = html.replace('/*LEVELS*/', json.dumps(levels, ensure_ascii=False))
html = html.replace('/*ENGINE*/', (d / 'engine.js').read_text(encoding='utf-8'))
html = html.replace('/*APP*/', (d / 'app.js').read_text(encoding='utf-8'))
scripts = re.findall(r'<script>(.*?)</script>', html, flags=re.S)
assert len(scripts) == 1
h = base64.b64encode(hashlib.sha256(scripts[0].encode('utf-8')).digest()).decode()
csp = ("default-src 'none'; script-src 'sha256-%s'; style-src 'unsafe-inline'; img-src data:; "
       "connect-src 'none'; media-src 'none'; font-src 'none'; form-action 'none'; base-uri 'none'" % h)
html = html.replace('<!--CSP-->', '<meta http-equiv="Content-Security-Policy" content="%s">' % csp)
(d / 'index.html').write_text(html, encoding='utf-8')
print('ok', len(html), 'bytes')
