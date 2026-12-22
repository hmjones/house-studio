"""Check editor scripts together in page order, including shared declarations."""
from pathlib import Path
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
        scripts.append((root / src[1]).read_text(encoding='utf8'))
subprocess.run(['node', '--check'], input='\n;\n'.join(scripts).encode(), check=True)
print('OK')
