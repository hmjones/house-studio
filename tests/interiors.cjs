// Run from the repository root with Node and Playwright on the module path.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1520,height:972}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const html=fs.readFileSync('index.html','utf8').replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')
  await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/')return route.fulfill({body:html,contentType:'text/html'})
   if(/^\/vendor\/[\w.-]+$/.test(path))return route.fulfill({path:'.'+path})
   return route.abort()
  })
  await page.goto('http://localhost:5173/')
  const run=f=>page.evaluate(f=>window.check(f),f)
  const pause=()=>page.waitForTimeout(100)
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>console.log(e.stack))
  await run(`M=blankModel();curLv=0;ensureTypes();
   const kitchen=addRoom(-15,-6,14,12,'Kitchen'),utility=addRoom(1,-6,12,12,'Utility');
   addOpening('window',-8,-6,3,{sill:3.5,h:4});addOpening('opening',-8,6,5,{caseStyle:'craftsman',caseWidth:5.5});
   addOpening('window',7,6,4,{sill:3.5,h:4});
   const put=(t,x,y,ux,uy,w,extra={})=>addCab({u:2,t,x,y,ux,uy,w,...extra});
   const offset=M.walls[0].t/2;
   put('drawers',-11,-6+offset,1,0,2,{splash:4});
   put('sink',-8,-6+offset,1,0,3,{splash:18});
   put('dw',-5.5,-6+offset,1,0,2,{splash:4});
   put('glass',-11,-6+offset,1,0,2);
   const shelf=cuFit('uopen',2,{x:-5.5,y:-5});
   if(!shelf.ok||shelf.x<=-5.33)throw Error('Shelves must clear the casing');
   put('uopen',shelf.x,shelf.y,shelf.ux,shelf.uy,2);
   put('fridge',-1-offset,0,0,1,3,{fridgeFace:'panel'});
   put('pantry',-1-offset,-2.5,0,1,2,{pantryBase:'drawers'});
   put('pantry',-1-offset,2.5,0,1,2,{pantryBase:'drawers'});
   put('range',-15+offset,0,0,-1,3);
   for(const y of [-2.75,2.75])put('drawers',-15+offset,y,0,-1,2.5,{splash:6});
   for(const x of [4.5,7,9.5]){put('door',x,-6+offset,1,0,2.5);put('garage',x,-6+offset,1,0,2.5,{bay:x===7?'roll':x===4.5?'open':'doors'})}
   put('sink',7,6-offset,-1,0,3,{splash:18});
   sel=null;changed();fit();setTool('select')`)
  const addViews=async x=>{
   await page.locator('[data-k=addiel]').click()
   const [a,b]=await run(`(()=>{const r=svg.getBoundingClientRect(),p=toS({x:${x},y:0});return [r.left+p.x,r.top+p.y]})()`)
   await page.mouse.click(a,b)
   assert.equal(await run("sel?.kind"),'iel')
  }
  await addViews(-8)
  assert.equal(await run("IELS().filter(s=>s.g===sel.id).length"),4)
  await page.locator('#insp [data-open]').first().click()
  await page.waitForFunction(()=>window.check("!!EV.data[SV.md]"))
  assert.equal(await run('interiorSection(SV.md).dir'),'n')
  await page.locator('#ieBeyond').fill("8'")
  await page.locator('#ieBeyond').press('Tab')
  await pause()
  assert.equal(await run('secLive(IELS()[0]).depth'),14.45)
  assert.equal(await run('secLive(IELS()[2]).depth'),6.45)
  const base=()=>run("interiorDims(IELS()[0]).filter(d=>d.autoRow==='base').map(n=>Math.round((n.pts[1][0]-n.pts[0][0])*12))")
  assert.deepEqual(await base(),[24,6,36,24])
  assert.equal(await run("splashStrips(CUN()[1],cuG(CUN()[1]))[0][2]<3.5"),true)
  assert.ok(await page.locator('[data-chain=base]').count()>=3)
  const target=page.locator('[data-chain=upper] path[stroke="transparent"]').first()
  const bounds=await target.boundingBox()
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y)
  await page.mouse.down()
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y-16,{steps:4})
  await page.mouse.up()
  assert.ok(await run("rowStyle(IELS()[0],'upper').offset>.91"))
  await page.locator('#ieRow .sxb').click()
  await page.locator('#ieRow [data-v=base]').click()
  await page.locator('#ieOffset').fill('1\' 0"')
  await page.locator('#ieOffset').blur()
  assert.equal(await run("rowStyle(IELS()[0],'base').offset"),-1)
  await run("elevLeave();sel={kind:'cab',id:CUN()[0].id};changedSel()")
  await page.locator('#cuwd').selectOption('27')
  assert.equal((await base())[0],27)
  await run("undo()")
  assert.equal((await base())[0],24)
  await run("redo()")
  assert.equal((await base())[0],27)
  await addViews(7)
  await run(`M.sheets=[{id:'interiors',no:'A13',name:'Interior elevations',views:[0,1,2,3,4,6].map((j,i)=>({id:'wall'+i,k:'sec:'+IELS()[j].id,x:5.5+i%3*9.8,y:i<3?5.5:15.5,sc:.5}))}];sel=null;changed();saveNow();window.old=PID;newProject(false);openProject(window.old)`)
  assert.equal((await base())[0],27)
  assert.equal(await run("rowStyle(IELS()[0],'base').offset"),-1)
  const refs=()=>run("vpDraw('lv:0',.25).inner")
  assert.match(await refs(),/>A13</)
  await run("SHN('interiors').no='A14';changed()")
  assert.match(await refs(),/>A14</)
  assert.doesNotMatch(await refs(),/>A13</)
  await run("SHN('interiors').no='A13';changed()")
  const views=await run(`SHN('interiors').views.map(v=>{const d=vpDraw(v.k,v.sc);return [d.w/DPI,d.h/DPI,d.inner.includes('NaN'),d.inner.includes('font-size="9.60"'),d.inner.length]})`)
  for(const [w,h,bad,dim,size] of views)assert.ok(w<=9.8&&h<9&&!bad&&dim&&size>2000,JSON.stringify(views))
  assert.ok(await run("vpDraw(SHN('interiors').views[0].k,.5).inner.includes('27\\\"')"))
  assert.ok(await run(`IELS().every(sc=>{
   const im=captureElev('sec:'+sc.id,.5)
   const z=Object.values(im.R.lines).flatMap(lines=>lines.filter((_,i)=>i%2).map(y=>y+im.cy))
   return z.length>0&&Math.min(...z)>=lvZ(sc.li)&&Math.min(...z)<lvZ(sc.li)+.01
  })`))
  assert.equal(await run('IELS()[0].beyond'),8)
  assert.deepEqual(await run(`(()=>{
    const before=snapshot()
    try{
     addRoom(-15,6,14,10,'Dining')
     addOpening('window',-8,16,4,{h:5,sill:2})
     changed()
     const id=M.openings.at(-1).id,s=IELS().find(s=>s.dir==='s')
     const visible=()=>{
      const R=captureElev('sec:'+s.id,.5).R
      return Object.keys(R.byTag).some(k=>R.tags[k]?.id===id&&R.byTag[k].length>0)
     }
     const dims=()=>interiorDims(s).map(d=>d.pts)
     const a=visible(),points=dims();s.beyond=11;changed()
     return [a,visible(),JSON.stringify(points)===JSON.stringify(dims())]
    }finally{M=JSON.parse(before);changed()}
  })()`),[false,true,true])
  if(process.env.INTERIOR_PDF){
   const download=page.waitForEvent('download',{timeout:60000})
   await run('(async()=>exportPdf(await buildMySheets()))()')
   await (await download).saveAs(process.env.INTERIOR_PDF)
  }
  assert.deepEqual(errors,[])
  console.log('Six interior elevations, cabinet width revision, dimension offsets and reopening passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
