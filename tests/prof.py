import asyncio,sys,json,time
from playwright.async_api import async_playwright
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from hs import DBG,MOD,OUT
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']);pg=await b.new_page(viewport={'width':1400,'height':900})
        await pg.goto(DBG);await pg.wait_for_timeout(1200)
        await pg.evaluate("t=>{window.__J=t}",open(MOD+sys.argv[1]+'.json').read())
        X=lambda f:pg.evaluate("f=>__x(f)",f)
        await X("()=>{const j=JSON.parse(window.__J);M=j.model;changed();switchLevel(0);return 1}")
        c=await pg.context.new_cdp_session(pg);await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{'interval':2000});await c.send('Profiler.start')
        await X("()=>{build3d();return 1}")
        pr=(await c.send('Profiler.stop'))['profile']
        nodes={n['id']:n for n in pr['nodes']};cnt={}
        for s in pr['samples']:cnt[s]=cnt.get(s,0)+1
        agg={}
        for i,k in cnt.items():
            f=nodes[i]['callFrame'];key=f['functionName']+':'+str(f['lineNumber']);agg[key]=agg.get(key,0)+k
        for k,v in sorted(agg.items(),key=lambda x:-x[1])[:25]:print(v,k)
        # inclusive: walk parents
        par={}
        for n in pr['nodes']:
            for ch in n.get('children',[]):par[ch]=n['id']
        inc={}
        for i,k in cnt.items():
            seen=set();j=i
            while j is not None:
                f=nodes[j]['callFrame'];key=f['functionName']+':'+str(f['lineNumber'])
                if key not in seen:inc[key]=inc.get(key,0)+k;seen.add(key)
                j=par.get(j)
        print('---inclusive')
        for k,v in sorted(inc.items(),key=lambda x:-x[1])[:30]:print(v,k)
asyncio.run(main())
