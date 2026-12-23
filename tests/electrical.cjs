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
  await run(`PBON=true;PBC.plans=PBC.electrical=false;pbApply();pbGo('lv:0');
   if(!M.walls.length)addRoom(-15,-8,30,16,'Living');
   const wall=M.walls.find(isExtW)||M.walls[0];
   LIGHTS().push({id:'ceilingTest',type:'vc-ring',x:wall.a.x+4,y:wall.a.y+4},
    {id:'wallTest',wallId:wall.id,s:2,side:1,type:'vc-bryant',z:6});
   NOTES().push({id:'testNote',x:2,y:3,text:'Check note',size:'m'});
   DIMS().push({id:'testDim',a:{x:0,y:0},b:{x:2,y:0},dir:'h',at:1});
   ENOTES().push({id:'testMark',view:planKey(),k:'line',pts:[[0,0],[3,4]]});
   fit();draw();renderLevels()`)
  const open=k=>page.locator('#pb [data-k="'+k+'"]').first().click()
  const count=()=>run("svg.querySelectorAll('[data-light]').length")
  assert.equal(await count(),0)
  assert.equal(await page.locator('#pb [data-k^="el:"]').count(),await run('LVL().length'))
  await page.click('#tabs [data-tab=electrical]')
  assert.equal(await run('pbCur()'),'el:0')
  assert.equal(await count(),await run('LIGHTS().filter(l=>lightFrame(l)).length'))
  for(const symbol of ['ceiling','wall'])assert.ok(await run(`!!svg.querySelector('[data-symbol="${symbol}"]')`))
  assert.equal(await run("!!svg.querySelector('[data-electrical-background] [data-light]')"),false)
  assert.equal(await run("NOTES().length+DIMS().length"),0)
  if(process.argv[2])await page.screenshot({path:'tests/out/electrical.png'})
  assert.ok(await run("vpDraw('el:0',.25).inner.includes('ceilingTest')"))
  assert.ok(await run("!vpDraw('lv:0',.25).inner.includes('ceilingTest')"))
  assert.equal(await run('pbCur()'),'el:0')
  if(await run('LVL().length>1')){
   await open('el:1')
   assert.equal(await run('planKey()'),'plan:el:1')
   assert.ok(await run("vpDraw('el:1',.25).inner.includes('data-electrical-background')"))
  }
  await open('lv:0')
  await page.locator('#pb [data-k="lv:0"]').click({button:'right'})
  await page.locator('#ctx').getByText('Duplicate with detailing',{exact:true}).click()
  const copy=await run('pbCur()')
  assert.match(copy,/^pv:/)
  assert.ok(await run(`NOTES().some(n=>n.text==='Check note'&&n.id!=='testNote')&&DIMS().some(d=>d.id!=='testDim')&&ENOTES().some(n=>n.view===planKey()&&n.id!=='testMark')`))
  await run("NOTES().find(n=>n.text==='Check note').text='Edited';DIMS().at(-1).at=7;setDrawingOption(planKey(),'cutHeight',5)")
  await page.click('#copy-plan')
  await page.locator('#ctx').getByText('Duplicate',{exact:true}).click()
  assert.equal(await run('NOTES().length+DIMS().length+ENOTES().filter(n=>n.view===planKey()).length'),0)
  assert.equal(await run('planCut()'),5)
  await open('lv:0')
  assert.deepEqual(await run("[NT('testNote').text,DMN('testDim').at]"),['Check note',1])
  assert.equal(await count(),0)
  await run("setTool('ilight')")
  assert.equal(await run('pbCur()'),'el:0')
  await run("duplicatePlan(pbCur(),false)")
  assert.ok(await count())
  await run("setTool('select');saveNow()")
  await page.reload()
  await run('PBON=true;PBC.plans=false;pbApply()')
  await open(copy)
  assert.ok(await run("NOTES().some(n=>n.text==='Edited')&&planCut()===5"))
  await run("sel={kind:'note',id:NOTES().find(n=>n.text==='Edited').id};delSel()")
  assert.ok(await run("!NOTES().some(n=>n.text==='Edited')&&M.notes.some(n=>n.id==='testNote')"))
  await page.locator('#pb [data-k="'+copy+'"]').click({button:'right'})
  await page.locator('#ctx').getByText('Delete view',{exact:true}).click()
  assert.equal(await run('pbCur()'),'lv:0')
  assert.equal(await run(`vpOK('${copy}')`),false)
  await run('undo()')
  assert.equal(await run(`vpOK('${copy}')`),true)
  assert.deepEqual(errors,[])
  console.log('Electrical symbols, navigation, sheets and independent view detailing passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
