"""Builds tests/out/dbg.html: index.html with a few hooks the checks use (__x evaluates inside the app's scope)."""
import os
HERE=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(HERE,'..','index.html'),encoding='utf8').read()
hook='window.__M=()=>M;window.__ss=o=>{sel=o;changedSel()};window.__R=()=>R3;window.__x=(f)=>eval("("+f+")")();'
assert 'init3d();init3dTools();' in s
s=s.replace('init3d();init3dTools();',hook+'init3d();init3dTools();',1).replace('"vendor/','"../../vendor/').replace("'vendor/","'../../vendor/")
s=s.replace('"src/','"../../src/')
os.makedirs(os.path.join(HERE,'out'),exist_ok=True)
open(os.path.join(HERE,'out','dbg.html'),'w',encoding='utf8').write(s)
print('wrote tests/out/dbg.html')
