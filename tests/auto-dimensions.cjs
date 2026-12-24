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
   if(/^\/(?:vendor|src)\/[\w.-]+$/.test(path))return route.fulfill({path:'.'+path})
   return route.abort()
  })
  if(process.argv[2]){
   const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
   await page.addInitScript(m=>localStorage.getItem('houseStudio.v1')||localStorage.setItem('houseStudio.v1',JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}})),model)
  }
  await page.goto('http://localhost:5173/')
  const run=f=>page.evaluate(f=>window.check(f),f)
  const pause=()=>page.waitForTimeout(100)
  page.setDefaultTimeout(4000)
  await run(`PBON=true;pbApply();pbGo('lv:0');
   // The exterior-only checks below also run on saved plans with both sets enabled.
   if(interiorSettings())setAutoDimensions(false,true);
   if(!M.walls.length)addRoom(-15,-8,30,16,'Living');
   if(!M.openings.length)M.openings.push({id:'testWindow',wallId:M.walls[0].id,type:'window',s:4,w:3,h:4,sill:3});
   fit();draw();renderLevels()`)
  const manual=await run('JSON.stringify(DIMS())')
  await page.click('[data-tab=annotate]')
  await page.click('[data-act=auto-dimension]')
  await page.locator('#ctx').getByText(/^(Add|Regenerate) exterior dimensions/).click()
  await pause()
  const rows=await run('autoDimensions()')
  const framing=await run(`(()=>{
   const brick=M.walls.find(w=>w.type==='wt-brick'),int=M.walls.filter(w=>!isExtW(w));
   const framing=autoDimensions().map(d=>[d.a,d.b]);
   const old=M.manualDimTo;
   M.manualDimTo={ext:'face',int:'face'};
   const stable=JSON.stringify(framing)===JSON.stringify(autoDimensions().map(d=>[d.a,d.b]));
   if(old)M.manualDimTo=old;else delete M.manualDimTo;
   return {stable,brick:brick&&(brick.t/2-dimensionFrame(brick).outer)*12,
    centers:int.every(w=>dimLines(w).offs.length===1&&Math.abs(dimLines(w).offs[0])<1e-6),
    refs:autoDimensions().every(d=>[d.a,d.b].every(p=>{
     const w=W(p.key);if(!w)return !!p.opening;
     const axis=d.dir==='h'?'x':'y';
     return Math.abs(Math.abs(p[axis]-w.a[axis])-Math.abs(dimensionFrame(w).outer))<1e-6
    }))}
  })()`)
  assert.ok(framing.stable&&framing.centers&&framing.refs)
  if(process.argv[2])assert.ok(Math.abs(framing.brick-5.125)<1e-6)
  assert.equal(rows.filter(d=>d.kind==='overall').length,4)
  assert.equal(new Set(rows.map(d=>d.id)).size,rows.length)
  const opening=rows.find(d=>d.kind==='openings')
  assert.ok(opening)
  for(const side of ['x0','x1','y0','y1']){
   const set=rows.filter(d=>d.side===side)
   const offsets=set.filter(d=>d.kind==='offsets')
   const axis=side[0]==='x'?'y':'x',length=d=>d.b[axis]-d.a[axis]
   assert.ok(set.every(d=>length(d)>0))
   if(offsets.length)assert.ok(Math.abs(offsets.reduce((s,d)=>s+length(d),0)-length(set.at(-1)))<.001)
   if(process.argv[2])assert.equal(new Set(set.map(d=>d.kind)).size,3)
  }
  assert.equal(await run('JSON.stringify(DIMS())'),manual)
  assert.equal(await run("svg.querySelectorAll('[data-chain]').length"),rows.length)
  console.log('Checked',rows.length,'exterior dimensions')
  await run(`M.openings.find(o=>o.id==='${opening.b.key}').s+=.25;draw()`)
  const moved=await run(`DMN('${opening.id}')`)
  assert.ok(Math.abs(Math.hypot(moved.b.x-opening.b.x,moved.b.y-opening.b.y)-.25)<1e-5)
  await run(`M.openings.find(o=>o.id==='${opening.b.key}').s-=.25;
   sel={kind:'dim',id:'${opening.id}'};changedSel();delSel()`)
  assert.equal(await run('autoDimensions().length'),rows.length-1)
  await run('undo()')
  assert.equal(await run('autoDimensions().length'),rows.length)
  await page.click('[data-act=auto-dimension]')
  await page.locator('#ctx').getByText('Regenerate exterior dimensions').click()
  assert.equal(await run('JSON.stringify(DIMS())'),manual)
  await run('duplicatePlan(pbCur(),false)')
  assert.equal(await run('autoDimensions().length'),0)
  await run("pbGo('lv:0');duplicatePlan(pbCur(),true)")
  assert.equal(await run('autoDimensions().length'),rows.length)
  await run("setAutoDimensions(false);pbGo('lv:0');fit();saveNow()")
  await page.reload()
  await run("pbGo('lv:0');fit()")
  assert.equal(await run('autoDimensions().length'),rows.length)
  if(!process.argv[2]){assert.deepEqual(errors,[]);return}
  await page.click('[data-tab=annotate]')
  await page.click('[data-act=auto-dimension]')
  await page.locator('#ctx').getByText('Add interior dimensions').click()
  const interior=await run("autoDimensions().filter(d=>d.kind==='interior')")
  assert.ok(interior.some(d=>d.dir==='h')&&interior.some(d=>d.dir==='v'))
  assert.equal(new Set(interior.map(d=>d.id)).size,interior.length)
  assert.ok(await run(`autoDimensions().filter(d=>d.kind==='interior').every(d=>{
   const k=d.dir==='h'?'x':'y'
   return [d.a,d.b].every((p,i)=>{
    const w=W(p.key),f=dimensionFrame(w)
    return Math.abs(p[k]-w.a[k]-(isExtW(w)?(i?1:-1)*f.outer:f.center))<1e-6
   })
  })`))
  assert.equal(await run("JSON.stringify(DIMS())"),manual)
  assert.equal(await run("capturePlan(0,false,()=>[.25,'']).g.match(/data-dim=\"auto-interior-/g).length"),interior.length)
  const id=interior[0].id
  await run(`sel={kind:'dim',id:'${id}'};changedSel();delSel()`)
  assert.equal(await run('autoDimensions().length'),rows.length+interior.length-1)
  await run('undo();duplicatePlan(pbCur(),false)')
  assert.equal(await run('autoDimensions().length'),0)
  await run("pbGo('lv:0');duplicatePlan(pbCur(),true)")
  assert.equal(await run('autoDimensions().length'),rows.length+interior.length)
  await run("pbGo('lv:0');setAutoDimensions(false,true)")
  assert.equal(await run('autoDimensions().length'),rows.length)
  console.log('Checked',interior.length,'interior dimensions')
  for(const s of [10,18,36]){
   await run(`view.s=${s};viewFast()`)
   assert.ok(await run(`[...svg.querySelectorAll('.rlab')].every(l=>
    l.firstElementChild.getBoundingClientRect().width<=+l.dataset.lw*view.s)`))
  }
  await run('fit()')
  await page.screenshot({path:'tests/out/autofit.png'})
  const c=await run("capturePlan(0,false,()=>[.25,''])")
  await page.setViewportSize({width:2500,height:2100})
  await page.evaluate(c=>document.body.innerHTML='<svg width="'+c.w+'" height="'+c.h+'">'+c.g+'</svg>',c)
  const name=await page.locator('[data-room-name]').filter({hasText:'MASTER BEDROOM'}).first().boundingBox()
  assert.ok(name.width>150&&name.width<170)
  const labels=await page.locator('[data-chain] text').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()))
  assert.equal(labels.length,rows.length)
  for(const [i,a] of labels.entries()){
   assert.ok(a.left>0&&a.right<c.w&&a.top>0&&a.bottom<c.h)
   for(const b of labels.slice(i+1))assert.ok(a.right<=b.left||a.left>=b.right||a.top>=b.bottom||a.bottom<=b.top)
  }
  await page.screenshot({path:'tests/out/automap.png',clip:{x:130,y:135,width:1310,height:440}})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
