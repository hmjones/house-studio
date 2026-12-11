import asyncio,sys,json,time
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':900})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(DBG);await pg.wait_for_timeout(1200)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+'hj2.json').read())
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        t=time.time();await X("()=>{const j=JSON.parse(window.__J);M=j.model;changed();switchLevel(0);return 1}");print('load',time.time()-t)
        print(await X("()=>{window.__rf=0;window.__rfn=0;const t0=performance.now();build3d();return [performance.now()-t0,window.__rf,window.__rfn,M.roofs.length]}"))
        t=time.time();print(await X("()=>{const t0=performance.now();render3();return performance.now()-t0}"),time.time()-t)
        print(errs)
asyncio.run(main())
