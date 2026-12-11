import asyncio,sys
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':860})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(DBG);await pg.wait_for_timeout(1500)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+sys.argv[1]+'.json').read())
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        print(await X("()=>{const j=JSON.parse(window.__J);M=j.model||j;changed();switchLevel(Math.min(1,LVL().length-1));return LVL().map((l,i)=>i+':'+levelArr(i,'walls').length).join(' ')}"))
        await pg.click('.pbi[data-k="3d"]');await pg.wait_for_timeout(3500)
        await pg.screenshot(path=OUT+'o_'+sys.argv[1]+'1.png',clip={'x':228,'y':110,'width':830,'height':750})
        await X("()=>{view3.cut=true;view3.cutH="+sys.argv[2]+";cutBarSync&&cutBarSync();render3();return 1}");await pg.wait_for_timeout(2500)
        await pg.screenshot(path=OUT+'o_'+sys.argv[1]+'2.png',clip={'x':228,'y':110,'width':830,'height':750})
        print(errs)
asyncio.run(main())
