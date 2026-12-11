import asyncio,sys
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':860})
        await pg.goto(DBG);await pg.wait_for_timeout(1500)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+__import__('os').environ.get('J','pool2')+'.json').read())
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        await X("()=>{const j=JSON.parse(window.__J);M=j.model;changed();switchLevel(1);return 1}")
        await pg.click('.pbi[data-k="3d"]');await pg.wait_for_timeout(3000)
        print(await X(sys.argv[1]))
asyncio.run(main())
