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
  await page.goto('http://localhost:5173/')
  const run=f=>page.evaluate(f=>window.check(f),f)
  const pause=()=>page.waitForTimeout(100)
  page.setDefaultTimeout(4000)
  const reset=async tool=>{
   await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-8.25,-6.25,16.5,12.5,'Kitchen');
    sel=null;changed();setMode('plan');fit();CUTOOL={t:'door',w:1.5};setTool('${tool}')`)
   await pause()
  }
  async function hover(x,y){
   const pt=await run(`(()=>{const b=svg.getBoundingClientRect(),p=toS({x:${x},y:${y}});return [p.x+b.left,p.y+b.top]})()`)
   await page.mouse.move(...pt)
   await pause()
   return pt
  }
  const guide=page.locator('#plan [data-placement-center]')
  await reset('cab')
  const pt=await hover(.04,-5)
  assert.equal(await guide.getAttribute('data-placement-center'),'Wall center')
  const before=await run('[cabGhost.x,cabGhost.y]')
  assert.ok(Math.abs(before[0])<1e-5)
  await page.mouse.click(...pt)
  await pause()
  assert.deepEqual(await run('[CUN()[0].x,CUN()[0].y]'),before)
  assert.equal(await guide.count(),0)
  assert.equal(await run('JSON.stringify(M).includes("guides")'),false)
  await hover(4.4,-5)
  assert.equal(await guide.getAttribute('data-placement-center'),'Gap center')
  await hover(2,-5)
  assert.equal(await guide.count(),0)
  await hover(.04,.04)
  assert.equal(await guide.locator('path').count(),2)
  assert.deepEqual(await run('cuBody(cabGhost)'),{x:0,y:0})
  await run("islandDraft={length:7,turn:'auto',settings:islandDefaults()};true")
  await hover(-.04,-.04)
  assert.equal(await guide.locator('path').count(),2)
  assert.deepEqual(await run('[cabGhost.x,cabGhost.y]'),[0,0])
  await reset('furn')
  await hover(.04,.04)
  assert.equal(await guide.locator('path').count(),2)
  await hover(1,1)
  assert.equal(await guide.count(),0)
  await reset('bath')
  await run("fixKind='toilet'")
  await hover(.04,-5)
  assert.equal(await guide.getAttribute('data-placement-center'),'Wall center')
  assert.equal(await run('fixGhost.x'),0)
  // An offset 36" sink under a 30" sill used to leave a 3.35" gap to a 15" pullout.
  await reset('cab')
  const gaps=await run(`(()=>{
   const sink=cuAdd('sink',3,cuFit('sink',3,{x:0,y:-5}))
   const face=cuFit('sink',3,cuBody(sink),{skip:sink}).face
   const w=face.w
   M.openings.push({id:'low',type:'window',wallId:w.id,s:len(w)/2+.109375*dir(w).x,w:3,h:5,sill:2.5})
   const target=sink.x+2.125,p={x:target,y:-5}
   const preview=cuFit('trash',1.25,p,{guides:[]})
   const trash=cuAdd('trash',1.25,cuFit('trash',1.25,{x:target+.3,y:-5}))
   trash.x=target+.279375
   if(!cuMoveTo(trash,{x:target-.1,y:-5},undefined,[]))throw Error('Drag failed')
   const blocked=lay=>cuBlocks(face,{x:1,y:0},lay,2,trash).some(([a,b])=>a<=target-.55-face.A.x&&b>=target-.55-face.A.x)
   const upper=blocked(['wall']),tall=blocked(['floor','wall'])
   M.openings[0].type='door'
   return [preview.x-target,trash.x-target,upper,tall,blocked(['floor'])]
  })()`)
  assert.ok(gaps.slice(0,2).every(gap=>Math.abs(gap)<1e-8))
  assert.deepEqual(gaps.slice(2),[true,true,true])
  assert.deepEqual(errors,[])
  console.log('Plan placement guides passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
