const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});if(!localStorage.getItem('houseStudio.v1'))localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/')
 const run=f=>page.evaluate(f=>window.check(f),f)
 page.setDefaultTimeout(9000)
 if(!process.argv[2])await run(`
  M=blankModel();curLv=0;ensureTypes();
  addRoom(0,0,26,18,'Test',wtThick(WT('wt-brick')));
  for(const w of M.walls)w.type='wt-brick';
  addOpening('window',0,8,3);changed()
 `)
 await run(`
  setMode('plan');pbGo('lv:0');fit();showTab('present');
  M.sheets=[{id:'a',no:'A2',name:'Floor plan',views:[{id:'one',k:'lv:0',sc:.25,x:16,y:11}]},
   {id:'b',no:'A3',name:'Details',views:[]}];
  TB().size='archd';renderLevels()
 `)
 const hit=page.locator('.shv .vphit').first()
 const sheet=page.locator('.shv .shsvg')
 const zoom=()=>run('SHV.k')
 const state=()=>run('JSON.stringify(SHEETS())')
 const before=await state()
 await page.click('[data-act="sheets"]')
 await hit.waitFor()
 assert.equal(await page.locator('#sheets').count(),0)
 assert.ok(await page.locator('#stage.sheet .zoom').isVisible())
 const fit=await zoom(),box=await hit.boundingBox()
 const x=Math.round(box.x+.42*box.width),y=Math.round(box.y+.38*box.height)
 const at=()=>run('sheetPt('+x+','+y+')')
 const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' != '+b)
 const focus=await at()
 await page.mouse.move(x,y)
 await page.mouse.wheel(0,-400)
 await page.waitForFunction(k=>window.check('SHV.k')>k,fit)
 near((await at()).x,focus.x);near((await at()).y,focus.y)
 const drag=async(button,dx,dy)=>{
  await page.mouse.move(x,y);await page.mouse.down({button})
  await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up({button})
 }
 const k=await zoom()
 await drag('right',34,23)
 near((await at()).x,focus.x-34/(96*k))
 near((await at()).y,focus.y-23/(96*k))
 await page.keyboard.down('Space');await drag('left',-34,-23);await page.keyboard.up('Space')
 near((await at()).x,focus.x)
 assert.equal(await state(),before)
 await page.keyboard.down('Shift');await drag('left',42,11);await page.keyboard.up('Shift')
 await page.locator('#vpsc').waitFor()
 const moved=JSON.parse(await state())[0].views[0]
 near(moved.x,16+Math.round(42/(6*k))/16)
 assert.equal(moved.y,11);assert.equal(moved.sc,.25)
 await page.keyboard.press('Control+z')
 await page.waitForSelector('#shno')
 assert.equal(await state(),before)
 near(await zoom(),k)
 await page.keyboard.press('f');near(await zoom(),fit)
 await page.click('#zin');near(await zoom(),fit*1.25)
 await page.click('#zout');near(await zoom(),fit)
 await page.click('#zin');await page.click('#zfit');near(await zoom(),fit)

 // Every placement needs its own vector clips and hatching even when
 // the underlying plan and the other placed view share all the same IDs.
 await run("sheetAddView('lv:0')")
 await page.selectOption('#vpsc','0.125')
 await page.waitForFunction(()=>document.querySelectorAll('.shv .vphit').length===2&&!document.querySelector('.shvst').textContent)
 const inspect=async()=>sheet.evaluate(root=>[...root.querySelectorAll('[data-vp]')].map(g=>{
  const ids=[...g.querySelectorAll('[id]')]
  const refs=[...g.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map(m=>m[1])
  return [ids.every(n=>document.getElementById(n.id)===n),
   refs.every(key=>g.contains(document.getElementById(key))),
   refs.some(key=>key.endsWith('mBrick')),refs.some(key=>key.endsWith('exth')),
   !!g.querySelector('clipPath'),!!g.querySelector('[data-wall]')]
 }))
 assert.deepEqual(await inspect(),Array(2).fill([true,true,true,false,true,true]))
 const saved=await run('snapshot()')
 const printed=await run(`(async()=>{
  const output=await buildMySheets();
  const svg=output.sheets[0].svg;
  return [output.sheets.length,svg.includes('vphit'),svg.includes('clip-path='),svg.includes('mBrick)')]
 })()`)
 assert.deepEqual(printed,[2,false,true,true])
 assert.equal(await run('snapshot()'),saved)
 await page.selectOption('.shvnav select','b')
 await page.click('#zin')
 const pos=await at()
 await page.locator('#pb [data-k="lv:0"]').first().dragTo(page.locator('.shvw'),{targetPosition:{
  x:x-(await page.locator('.shvw').boundingBox()).x,y:y-(await page.locator('.shvw').boundingBox()).y}})
 await hit.waitFor()
 const placed=JSON.parse(await state())[1].views[0]
 near(placed.x,Math.round(pos.x*8)/8);near(placed.y,Math.round(pos.y*8)/8)
 await page.click('#vpopen')
 assert.equal(await run('SHV.id'),null)
 await run('M.sheets=[];sheetBrowse()')
 assert.equal(await run('SHEETS().length'),0)
 await page.click('#keep-set')
 assert.ok(await run('SHEETS().length>1&&!!SHN(SHV.id)&&!SHV.preview'))
 await page.click('.shvnav button')
 assert.equal(await sheet.count(),0)
 console.log('Sheet navigation, zoom, pan, move, undo, drop, vector layers and print passed')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
