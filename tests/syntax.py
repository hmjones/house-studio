"""Check editor scripts together in page order, including shared declarations."""
from pathlib import Path
import hashlib
import re
import subprocess

root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text(encoding='utf8')
scripts = []
for attrs, body in re.findall(r'<script([^>]*)>(.*?)</script>', html, re.S):
    src = re.search(r'src="([^"]+)"', attrs)
    if not src:
        scripts.append(body)
    elif src[1].startswith('src/'):
        path, _, version = src[1].partition('?v=')
        source = (root / path).read_text(encoding='utf8')
        if version:
            digest = hashlib.sha256(source.encode()).hexdigest()[:10]
            if version != digest:
                raise SystemExit(f'Update index.html to load {path}?v={digest}')
        scripts.append(source)
subprocess.run(['node', '--check'], input='\n;\n'.join(scripts).encode(), check=True)
print('OK')
