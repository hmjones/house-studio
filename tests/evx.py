import asyncio,sys
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':900})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(DBG);await pg.wait_for_timeout(1500)
        await pg.evaluate("document.documentElement.classList.contains('dark')&&document.getElementById('themebtn').click()")
        await pg.evaluate("t=>{window.__J=t}",open(MOD+sys.argv[1]+'.json').read())
        await pg.evaluate("f=>__x(f)","()=>{const j=JSON.parse(window.__J);M=j.model||j;changed();switchLevel(0);"+__import__("os").environ.get("SETUP","")+";changed();return 1}")
        for k in sys.argv[2:]:
            await pg.click(f'.pbi[data-k="ev:{k}"]');await pg.wait_for_timeout(3500)
            await pg.screenshot(path=f'{OUT}evx_{sys.argv[1]}_{k}.png',clip={'x':228,'y':110,'width':830,'height':750})
        print(errs)
asyncio.run(main())
