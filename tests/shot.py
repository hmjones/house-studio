import asyncio,sys,json
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
# usage: shot.py json setupJS camJS out [lines] [level] [cut]
async def main():
    a=sys.argv;J,setup,cam,out=a[1],a[2],a[3],a[4];lines=len(a)>5 and a[5]=='1';lv=int(a[6]) if len(a)>6 else 0;cut=a[7] if len(a)>7 else ''
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':860})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
        await pg.goto(DBG);await pg.wait_for_timeout(1200)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+J+'.json').read() if J!='-' else '{"model":null}')
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        print(await X("()=>{const j=JSON.parse(window.__J);if(j.model){M=j.model;changed()};switchLevel("+str(lv)+");"+setup+";changed();return 'ok'}"))
        if out.endswith('plan.png'):
            await pg.wait_for_timeout(600);await pg.screenshot(path=out);print(errs);return
        await pg.click('.pbi[data-k="3d"]');await pg.wait_for_timeout(2500)
        if cut: await X("()=>{view3.cut=true;view3.cutH="+cut+";cutBarSync&&cutBarSync();render3();return 1}")
        if lines: await X("()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Lines');b&&b.click();return 1}");await pg.wait_for_timeout(1500)
        if cam: await X("()=>{"+cam+";R3.controls.update();render3();return 1}")
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=out,clip={'x':228,'y':110,'width':830,'height':750})
        print(errs)
asyncio.run(main())
