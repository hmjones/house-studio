"""Pulls the inline scripts out of index.html and checks them with node --check."""
import os,re,subprocess,sys,tempfile
HERE=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(HERE,'..','index.html')).read()
js='\n'.join(re.findall(r'<script(?![^>]*src)[^>]*>(.*?)</script>',s,re.S))
f=tempfile.NamedTemporaryFile('w',suffix='.js',delete=False);f.write(js);f.close()
r=subprocess.run(['node','--check',f.name]);os.unlink(f.name);print('OK' if r.returncode==0 else 'SYNTAX ERROR');sys.exit(r.returncode)
