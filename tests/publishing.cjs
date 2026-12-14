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

  page.setDefaultTimeout(10000)
  page.on('dialog',d=>d.accept())
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-12,-9,24,18,'Studio');changed();
    M.sheetSets=[{id:'other',name:'Draft'},{id:'issue',name:'Issue'}]
    M.tableOptions={doors:{sort:'width'}}
    setOffice({firm:'Studio',notes:[{h:'General',p:['Review']}]})
    const K=sheetKit(),x=(K.X0+K.aw/2)/DPI,y=(K.Y0+K.ah/2)/DPI
    M.sheets=[{id:'alt',no:'OLD',name:'Other cover',set:'other',views:[{id:'vp',k:'std:cover',x,y}]}]
    M.drawings=[];M.enotes=[]
    for(let i=0;i<15;i++){
     const id='view:sample'+i,name='Drawing '+i
     if(i>0){
      M.drawings.push({id,name,scale:.25,hide:[],...(i>12?{parent:'lv:0',electrical:true}:{parent:'blank',crop:{x0:0,y0:0,x1:24,y1:8}})})
      M.enotes.push({id:'n'+i,view:id,k:'line',pts:[[2,-4],[22,-4]],weight:2})
     }
     M.sheets.push({id:'s'+i,no:'X'+i,name,set:'issue',views:[{id:'v'+i,k:i?id:'std:cover',x,y,sc:.25,noN:true}]})
    }
    M.sheets[0].views.push({...M.sheets[2].views[0],id:'otherVP'})
    sheetsOpen(false,'issue')`)
  const click=id=>page.locator('#'+id).click()
  const input=async(id,value)=>{const f=page.locator(id);await f.fill(value);await f.blur()}
  const ready=()=>page.waitForSelector('#shpdf:enabled')
  await ready()
  // Publishing straight from plan view must frame a real model even when
  // the interactive 3D canvas is hidden and has no CSS dimensions.
  assert.ok(await run("R3.persp.aspect>0&&R3.persp.position.toArray().every(Number.isFinite)"))
  const contrast=await page.locator('.shin image').first().evaluate(async el=>{
   const img=new Image();img.src=el.getAttribute('href');await img.decode()
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=100
   const g=canvas.getContext('2d');g.drawImage(img,0,0,160,100)
   const pixels=g.getImageData(0,0,160,100).data.filter((_,i)=>i%4===0)
   return Math.max(...pixels)-Math.min(...pixels)
  })
  assert.ok(contrast>25,'Cover should contain visible geometry')
  const checks=await run(`(()=>{
   const root=document.createElement('div')
   root.innerHTML='<div class="shin"><svg width="300" height="150"><svg width="100" height="100" viewBox="0 0 100 100"><g data-crop-source="1"><text x="120" y="20">Outside</text><text x="95" y="45">Partial</text></g><text x="120" y="70">Local</text></svg></svg></div>'
   document.body.appendChild(root)
   try{return inspectSheetText(root,{sheets:[{no:'A'}]})}finally{root.remove()}
  })()`)
  assert.equal(checks.length,2)
  assert.match(checks.join(' '),/Partial.*Local/)
  await click('shtb')
  const printPlan=()=>run("capturePlan(0,false,()=>[.25]).g")
  assert.match(await printPlan(),/fill="url\(#exth\)"/)
  await page.locator('#tb_wallInk').selectOption('bold')
  await page.locator('#tb_scheduleFit').selectOption('large')
  assert.match(await printPlan(),/fill="#252525"/)
  await input('#tb_client','Sample client')
  await input('#tb_revision','R02')
  await input('[data-body="0"]','Office paragraph')
  const png=await page.locator('#tbname').screenshot()
  await page.locator('#tbfile').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:png})
  await page.locator('#tbmodel').waitFor()
  await input('#tbname','Issue defaults')
  await click('tbsave')
  const preset=await run("localStorage.getItem('hs.issue.templates')")
  assert.doesNotMatch(preset,/Sample client|R02|data:image/)
  assert.match(preset,/Office paragraph/)
  await run("M.tableOptions={};delete TB().wallInk;delete TB().scheduleFit")
  await click('tbapply')
  assert.deepEqual(await run('[TB().wallInk,TB().scheduleFit]'),['bold','large'])
  assert.equal(await run('M.tableOptions.doors.sort'),'width')
  assert.equal(await run('TB().office==null'),true)
  await page.locator('#tbOfficeSource').selectOption('project')
  await input('#tb_firm','Project studio')
  assert.equal(await run("JSON.parse(localStorage.getItem('hs-office')).firm"),'Studio')
  await run("localStorage.setItem('hs-office',JSON.stringify({firm:'Other studio'}))")
  assert.equal(await run('OFFICE().firm'),'Project studio')
  await click('tbnumber')
  await click('shtb')
  await ready()
  assert.equal(await run("SHN('alt').no"),'OLD')
  const pages=page.locator('#shbody .shin')
  assert.equal(await pages.count(),15)
  const cover=await pages.first().textContent()
  assert.doesNotMatch(cover,/OTHER COVER|OLD/)
  assert.match(cover,/R02/)
  assert.match(cover,/Office paragraph/)
  assert.match(cover,/Project studio/i)
  assert.ok((await pages.first().locator('image').first().getAttribute('href')).startsWith('data:image/jpeg'))
  for(let i=0;i<15;i++)assert.ok(cover.includes((i>12?'E'+(i-12):'A'+(i+1))+'DRAWING '+i))
  assert.equal(await run('issuePages'),null)
  assert.equal(await page.locator('#shcheck').textContent(),'Review · 0')
  if(process.env.PUBLISH_PDF){
   const [download]=await Promise.all([page.waitForEvent('download',{timeout:60000}),click('shpdf')])
   await download.saveAs(process.env.PUBLISH_PDF)
  }
  await click('shx')
  await run("saveNow();window.pinned=PID;newProject(false)")
  assert.equal(await run('OFFICE().firm'),'Other studio')
  await run('openProject(window.pinned)')
  assert.equal(await run('OFFICE().firm'),'Project studio')
  await run(`SHN('s2').views=[];SHN('s3').views[0].k='view:missing'
    M.enotes.push({view:'view:sample6',id:'long',k:'text',pts:[[23,-2]],text:'Beyond viewport'})
    Object.assign(SHN('s4').views[0],{title:'Original',titleSource:'Old name',x:0})
    M.drawings.push({id:'view:lost',parent:'lv:0',name:'Lost',callout:true,crop:{x0:0,y0:0,x1:1,y1:1}})
    SHN('s5').views[0].k='lv:0';sheetsOpen(false,'issue')`)
  await ready()
  await click('shcheck')
  const issues=await page.locator('#shreview').textContent()
  for(const t of ['Empty sheet','Missing view','Check drawing title','outside the drawing area','Unplaced callout','Check clipped text “Beyond viewport”'])assert.ok(issues.includes(t),issues)
  assert.deepEqual(errors,[])
  console.log('Office template, selected cover, numbering, 15-sheet index and publishing review passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
