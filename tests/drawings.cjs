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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-14,-10,28,20,'Living');
   addOpening('door',0,10,3);addPorch(-5,10,10,5).roof='none'
   M.sections=[{id:'long',a:{x:0,y:-15},b:{x:0,y:21},name:'Building section'}]
   M.sheets=[{id:'source',no:'A3',name:'Main',views:[{k:'lv:0',id:'main',x:12,y:10}]},
    {id:'mix',no:'A10',name:'Details',views:[{k:'sec:long',id:'section',x:7,y:10,sc:.25}]},
    {id:'other',no:'A11',name:'More details',views:[]}]
   sel=null;changed();fit();setTool('select')`)
  const drag=async(x,y,x2,y2)=>{
   const [a,b]=await run(`(()=>{const r=svg.getBoundingClientRect();return [toS({x:${x},y:${y}}),toS({x:${x2},y:${y2}})].map(p=>[p.x+r.left,p.y+r.top])})()`)
   await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:6});await page.mouse.up();await pause()
  }
  await page.locator('[data-k=addcallout]').click()
  await drag(-6,6,6,16)
  assert.equal(await run('drawings().length'),1)
  await page.locator('#dvName').fill('Front entry')
  await page.locator('#dvName').press('Tab')
  const id=await run('drawings()[0].id')
  assert.equal(await run('vpName(drawings()[0].id)'),'Front entry')
  assert.equal(await run('drawings()[0].anchor.id'),await run('M.openings[0].id'))
  const bubble=await page.locator('svg [data-bubble] circle').first().boundingBox()
  await page.mouse.move(bubble.x+bubble.width/2,bubble.y+bubble.height/2)
  await page.mouse.down()
  await page.mouse.move(bubble.x+60,bubble.y-10,{steps:5})
  await page.mouse.up()
  assert.ok(await run('drawings()[0].bubble.x>1.8'))
  await page.locator('#dvOpen').click()
  await page.waitForFunction(()=>window.check("!!EV.data[SV.md]"))
  assert.equal(await run('SV.md'),id)
  assert.ok(await run(`(()=>{
   const opening=EV.svg.querySelector('[data-open="'+M.openings[0].id+'"]')
   const r=opening.getBoundingClientRect(),b=EV.el.getBoundingClientRect()
   return r.width>10&&r.left>b.left&&r.right<b.right&&r.top>b.top&&r.bottom<b.bottom
  })()`),'door geometry must be visible within the enlarged view')
  await run(`ENOTES().push({view:SV.md,k:'text',id:'mark',pts:[[0,-9]],text:'Entry only'});changed()`)
  await page.locator('#dvCopy').click()
  assert.equal(await run('ENOTES().filter(n=>n.view===SV.md).length'),1)
  await page.locator('#dvClean').click()
  assert.equal(await run('ENOTES().filter(n=>n.view===SV.md).length'),0)
  await run('sheetOpen("mix");sheetAddView(drawings()[0].id)')
  const refs=()=>run('drawingRef(drawings()[0].id)')
  assert.deepEqual(await refs(),['2','A10'])
  const source=()=>run("vpDraw('lv:0',.25).inner")
  assert.ok((await source()).includes('A10'))
  assert.ok(!(await source()).includes('Entry only'))
  assert.ok(await run("vpDraw(drawings()[0].id,.5).inner.includes('Entry only')"))
  assert.deepEqual(await run("(()=>{const a=vpDraw(drawings()[0].id,.5);return [a.w/DPI,a.h/DPI]})()"),[6,5])
  await page.locator('#vpDestination').selectOption('other')
  await run("SHN('other').no='A15';changed()")
  assert.deepEqual(await refs(),['1','A15'])
  assert.ok((await source()).includes('A15'))
  await run("sheetClose();switchLevel(0);(()=>{const b=snapshot();M.openings[0].s+=2;commit(b)})()")
  assert.equal(Math.abs(await run("drawings()[0].crop.x0+6")),2)
  assert.equal(await run("drawings()[0].crop.x0+6"),await run("ENOTES()[0].pts[0][0]"))
  await run("undo()")
  assert.equal(await run("drawings()[0].crop.x0"),-6)
  await run("redo()")
  await run("saveNow();window.old=PID;newProject(false);openProject(window.old)")
  assert.deepEqual(await refs(),['1','A15'])
  assert.deepEqual(errors,[])
  console.log('Saved view and callout checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
