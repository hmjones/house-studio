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
  page.setDefaultTimeout(4000)
  // A room rectangle spanning an angled recess must not hide exterior walls.
  await run("M="+JSON.stringify(JSON.parse(fs.readFileSync('tests/models/boxj.json','utf8')).model)+";curLv=0;ensureTypes();changed();fit();pbGo('fdn')")
  await pause()

  const joined=async count=>{
   const result=await run(`(()=>{
    const f=fdnCalc(),rings=k=>foundationPath(f.stems.map(q=>q[k])).split("M").length-1
    return [f.stems.length,rings('wallRing'),rings('footRing')]
   })()`)
   assert.deepEqual(result,[count,2,2])
  }
  await joined(8)
  assert.equal(await run("fdnCalc().stems.filter(q=>q.vt).length"),8)
  // At rest, use the same ink and finish patterns as the level plans.
  const checkPlanInk=markup=>{
   const colors=new Set(markup.match(/#[\da-f]{6}\b/gi))
   for(const color of colors){
    const rgb=color.slice(1).match(/../g).map(v=>parseInt(v,16))
    assert.ok(Math.max(...rgb)-Math.min(...rgb)<=12,'Unexpected plan color '+color)
   }
  }
  for(const [face,pattern] of [['brick','mBrick'],['stone','mStone']]){
   await run(`M.fdn.face='${face}';M.planDetail='fine';changed();draw()`)
   checkPlanInk(await run('svg.innerHTML'))
   assert.ok(await page.locator('#plan .wdet [fill="url(#'+pattern+')"]').count())
   const sheet=await run('capturePlan(0,true,()=>[.25]).g')
   checkPlanInk(sheet)
   assert.match(sheet,/fill="url\(#exth\)"/)
  }
  await run("M.planDetail='medium';draw()")
  assert.ok(await page.locator('#plan .wdet [fill="#fff"]').count())
  assert.equal(await page.locator('#plan .wdet [fill="url(#mStone)"]').count(),0)
  await run("M.planDetail='coarse';draw()")
  assert.equal(await page.locator('#plan .wdet').count(),0)
  assert.ok(await page.locator('#plan path[fill="#1d1e20"]').count())
  await run("M=blankModel();curLv=0;ensureTypes();addRoom(-18,-12,24,20,'Living');addRoom(6,-6,12,20,'Kitchen');addRoom(-6,8,12,6,'Foyer');changed();fit();pbGo('fdn')")
  await pause()

  await joined(8)
  const click=async expr=>{
   const [x,y]=await coords(expr)
   await page.mouse.click(x,y);await pause()
  }
  const coords=expr=>run(`(()=>{const r=svg.getBoundingClientRect(),f=fdnCalc(),q=f.stems[0],p=toS(${expr});return [p.x+r.left,p.y+r.top]})()`)
  const input=async(id,value)=>{
   const el=page.locator('#fd-'+id)
   await el.fill(value);await el.press('Tab');await pause()
  }
  const wall='q.P(4,q.c)'
  const original=await run("JSON.stringify(M.walls)")
  await click(wall)
  assert.equal(await run("sel.part"),'wall')
  assert.equal(await page.locator('[data-fd-grip] circle').getAttribute('fill'),'#2f55d4')
  await page.locator('[data-fd-grip]').click()
  assert.equal(await run("sel.part"),'wall')
  await input('t','10"')
  assert.equal(await run("fdnCalc().stems[0].t"),10/12)
  assert.equal(await run("fdnCalc().stems[1].t"),8/12)
  await input('offset','-2"')
  assert.equal(await run("fdnCalc().stems[0].offset"),-2/12)
  await joined(8)
  await click('q.P(4,q.c+.8)')
  assert.equal(await run('sel.part'),'foot')
  await input('fwid','30"')
  assert.equal(await run("fdnCalc().stems[0].fwid"),2.5)
  await page.locator('#fdOther').click()
  await page.keyboard.press('ArrowUp');await pause()
  assert.equal(await run("fdnCalc().stems[0].offset"),-1/12)
  const dragBy=async(expr,dx,dy)=>{
   const [x,y]=await coords(expr),s=await run('view.s')
   await page.mouse.move(x,y);await page.mouse.down()
   await page.mouse.move(x+dx*s,y+dy*s,{steps:4});await page.mouse.up();await pause()
  }
  await dragBy(wall,0,-.5)
  assert.equal(await run("fdnCalc().stems[0].offset"),5/12)
  await joined(8)
  assert.equal(await run("JSON.stringify(M.walls)"),original)
  await run("undo()")
  assert.equal(await run("fdnCalc().stems[0].offset"),-1/12)
  await run("redo();stashActive();M=JSON.parse(snapshot());changed();build3dMain()")
  assert.equal(await run("fdnCalc().stems[0].offset"),5/12)
  await click(wall)
  assert.doesNotMatch(await run("capturePlan(0,true,()=>[.25]).g"),/data-foundation=|#7da5ff88/)
  await page.locator('#fdReset').click()
  assert.equal(await run("fdnCalc().stems[0].offset"),0)
  assert.equal(await run("fdnCalc().stems[0].fwid"),2.5)
  await joined(8)
  await run("M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');addPorch(-9,9,18,7);changed();fit();pbGo('fdn')")
  await pause()

  await joined(4)
  await click('f.piers[0]')
  assert.equal(await run("sel.part"),'pier')
  await input('size','14"')
  await dragBy('f.piers[0]',.5,0)
  assert.ok(await run("Math.abs(fdnCalc().piers[0].at-fdnCalc().piers[0].home-.5)<1e-6"))
  await click('({x:f.piers[0].x+.83,y:f.piers[0].y})')
  assert.equal(await run("sel.part"),'pad')
  await input('w','28"')
  assert.equal(await run('fdnCalc().piers[0].w'),28/12)
  await dragBy('({x:-12,y:f.gpos[0]})',0,1)
  assert.equal(await run('sel.kind'),'girder')
  assert.equal(await run('fdnCalc().piers[0].y'),1)
  assert.equal(await run('fdnCalc().piers[0].size'),14/12)
  await page.locator('#gauto').click()
  assert.equal(await run('fdnCalc().piers[0].y'),0)
  assert.equal(await run('fdnCalc().piers[0].size'),14/12)
  assert.equal(await run('fdnCalc().pads.length'),0)
  assert.ok(await run('fdnCalc().skirts.length>0'))
  assert.equal(await page.locator('#plan [data-pstep], #plan [data-part="post"]').count(),0)
  assert.doesNotMatch(await run('capturePlan(0,true,()=>[.25]).g'),/data-pstep|data-prpart="ppost"/)
  const level=await run('capturePlan(0,false,()=>[.25]).g')
  assert.match(level,/data-pstep/)
  assert.match(level,/data-prpart="ppost"/)
  await click('({x:0,y:-5})')
  assert.equal(await run("sel.kind"),'fdn')
  await run("M.fdn.type='basement';changed();fit()")
  await click(wall)
  await input('t','12"')
  await run("saveNow();window.saved=PID;newProject(false);openProject(window.saved);pbGo('fdn')")
  assert.equal(await run("fdnCalc().stems[0].t"),1)
  assert.equal(await run("fdnCalc().piers[0].size"),14/12)
  await run("M.fdn.type='slab';changed();build3dMain()")
  await joined(4)
  assert.equal(await run('fdnCalc().piers.length'),0)
  await run("M.fdn.type='none';changed()")
  assert.equal(await page.locator('[data-foundation]').count(),0)
  await run("sample();curLv=0;ensureTypes();changed();fit();pbGo('fdn')")
  await joined(8)
  await click('f.pads.find(p=>p.chim)')
  assert.equal(await run('sel.kind'),'chim')
  await click('({x:f.pads[0].x+f.pads[0].chim.w/2+.5,y:f.pads[0].y})')
  assert.equal(await run('sel.part'),'pad')
  await input('d','72"')
  assert.equal(await run('fdnCalc().pads[0].d'),6)

  // A split strip, a crossing wall footing and an overlapping pad have
  // one outer boundary and four clear bays. No seam at the split or pad.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-12,20,24,'Living');
    M.fdn={type:'slab',drawn:[
     {kind:'foot',id:'left',a:{x:-10,y:0},b:{x:-5,y:0},t:2},
     {kind:'foot',id:'right',a:{x:-5,y:0},b:{x:10,y:0},t:2},
     {kind:'wall',id:'cross',a:{x:0,y:-12},b:{x:0,y:12},t:.67,fwid:2}
    ]};changed();fit();pbGo('fdn')`)
  const volume=await run('fdnCalc().stats.cy')
  await run("M.fdn.drawn.push({kind:'pad',id:'pad',x:4,y:0,w:2,d:2});changed();draw()")
  assert.equal(await run('fdnCalc().stats.cy'),volume)
  assert.deepEqual(await run('fdnCalc().footings().map(poly=>poly.length)'),[5])
  assert.equal(await page.locator('#plan [data-footings]').count(),1)
  assert.equal(await page.locator('#plan [data-fd-item] rect[stroke-dasharray]:not([stroke="none"])').count(),0)
  await click('({x:-7,y:0})')
  assert.equal(await run('sel.id'),'left')
  await click('({x:7,y:0})')
  assert.equal(await run('sel.id'),'right')
  console.log('Foundation joins, individual selections, linked supports, drag, nudge, reset and undo passed')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
