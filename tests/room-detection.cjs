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
  const load=async model=>{
   await run("M="+(model?JSON.stringify(model):"blankModel()")+";curLv=0;sel=null;ensureTypes();changed();fit();setTool('select');changedSel()")
   await pause()
  }
  if(process.argv[2]){
   await load(JSON.parse(fs.readFileSync(process.argv[2])).model)
   const before=await run('snapshot()')
   await run("runAct('detect')")
   await pause()
   const uses=()=>run("M.rooms.filter(r=>r.roomUse).map(r=>r.roomUse).sort()")
   const expected=['Closet','Closet','Closet','Closet','Closet','Hall','Hall']
   assert.deepEqual(await uses(),expected)
   assert(await run("FIX().every(f=>!roomAtPt(f)?.roomUse)"))
   assert.equal(await page.locator('.rlab[data-closet] [data-sz]').count(),0)
   await run("sel=null;changedSel();fit();draw()")
   await pause()
   await page.locator('#plan').first().screenshot({path:'tests/out/rooms.png'})
   await run("runAct('detect')")
   assert.deepEqual(await uses(),expected)
   await page.keyboard.press('Control+z')
   assert.deepEqual(await run("M.rooms.map(r=>r.name)"),JSON.parse(before).rooms.map(r=>r.name))
   await run("M.rooms=M.rooms.filter(r=>r.porch);runAct('detect')")
   assert.deepEqual(await uses(),expected)
  }
  await load()
  await run(`addRoom(0,0,10,3);M.rooms=[];
   window.entry=(i,type='door')=>{const w=M.walls[i];M.openings.push({id:uid('o'),wallId:w.id,s:len(w)/2,type,w:2,h:7,sill:0,side:1,hinge:0})};
   entry(0);changed();fit();runAct('detect')`)
  assert.equal(await run('M.rooms[0].name'),'Closet')
  const choose=async(id,v)=>{
   await page.click('#'+id+' .sxb')
   await page.click('#'+id+' [data-v="'+v+'"]')
  }
  await choose('rtagdetail','view')
  assert.equal(await page.locator('.rlab [data-sz]').count(),1)
  await choose('ruse','Room')
  await run("M=JSON.parse(JSON.stringify(M));changed();runAct('detect')")
  assert.equal(await run('M.rooms[0].roomUse'),'Room')
  await run("M.rooms=[];entry(2);changed();runAct('detect')")
  assert.equal(await run("M.rooms[0].name"),'Hall')
  await page.fill('#rname','Gallery')
  await page.press('#rname','Tab')
  await run("runAct('detect')")
  assert.equal(await run('M.rooms[0].name'),'Gallery')
  await run("M.rooms=[];M.openings[1].type='window';changed();runAct('detect')")
  assert.equal(await run("M.rooms[0].name"),'Room 1')
  assert.deepEqual(errors,[])
  console.log('Room detection, label settings, overrides and repeated detection passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
