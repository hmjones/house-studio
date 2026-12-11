import asyncio,sys
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':900})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(DBG);await pg.wait_for_timeout(1200)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+sys.argv[1]+'.json').read())
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        await X("()=>{const j=JSON.parse(window.__J);M=j.model;changed();switchLevel(0);return 1}")
        await pg.click('.pbi[data-k="3d"]');await pg.wait_for_timeout(2500)
        await X("()=>{view3.cut=true;view3.cutH=4;$('#cutbtn').setAttribute('aria-pressed',true);R3.userMoved=true;R3.persp.position.set("+sys.argv[2]+");R3.controls.target.set("+sys.argv[3]+");R3.controls.update();schedule3d();return 1}")
        await pg.wait_for_timeout(2500)
        cv=await X("()=>{const r=R3.renderer.domElement.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
        await pg.mouse.click(cv[0],cv[1]);await pg.wait_for_timeout(600)
        print(await X("()=>JSON.stringify(sel)"),errs)
asyncio.run(main())
