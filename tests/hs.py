"""Shared paths for the browser checks. Run tests/make_dbg.py first after any change to index.html."""
import os
HERE=os.path.dirname(os.path.abspath(__file__))
DBG='file://'+os.path.join(HERE,'out','dbg.html')
MOD=os.path.join(HERE,'models')+'/'
OUT=os.path.join(HERE,'out')+'/'
os.makedirs(OUT,exist_ok=True)
