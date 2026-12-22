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
  page.setDefaultTimeout(20000)
  page.on('console',m=>{if(/WebGLProgram|THREE.WebGLState|GL_INVALID/.test(m.text()))errors.push(m.text())})
  const click=selector=>page.locator(selector).click()
  const tab=()=>page.locator('#insp .prop-tabs button',{hasText:'Materials'}).click()
  const choose=name=>click('dialog [data-name="'+name+'"]')
  const wait=f=>page.waitForFunction(f=>window.check(f),f)
  await run("curLv=0;sample();sel=null;INK=false;LOOK='color';changed();fit();setMode('3d');setTool('select');changedSel();build3dMain()")
  await page.waitForTimeout(450)
  await run("sel={kind:'fdn',id:'fdn'};changedSel()")
  const before=await run('[snapshot(),hist.length]')
  const brick='#insp [data-finish="project:brick"]'
  await click(brick)
  await page.locator('[data-name="Whitewashed"]').hover()
  await wait("exPreview?.value.name==='Whitewashed'")
  assert.equal(await run("exSteps(M.rooms.find(r=>r.porch)).value.name"),'Whitewashed')
  await page.keyboard.press('Escape')
  assert.ok(await run('snapshot()')===before[0],'Hover changed the model')
  assert.deepEqual(await run('[hist.length,exPreview]'),[before[1],null])
  await click(brick)
  assert.equal(await page.locator('#ex-bond').count(),0)
  await choose('Reclaimed')
  assert.equal(await run("exProject('brick').value.name"),'Reclaimed')
  await run('undo()')
  assert.equal(await run("exProject('brick').value.name"),'Antique red')
  await run('redo()')
  assert.equal(await run("exProject('brick').value.name"),'Reclaimed')
  await run("sel={kind:'fdn',id:'fdn'};changedSel()")
  await click(brick)
  await click('[data-coat=painted]')
  await page.locator('#ex-hex').fill('2a3')
  assert.equal(await page.locator('#ex-hex').evaluate(el=>el.checkValidity()),false)
  await page.locator('#ex-hex').fill('#526558')
  await page.locator('#ex-name').fill('Garden gate')
  await click('[aria-label="Close materials"]')
  await run('build3dMain()')
  assert.deepEqual(await run(`(()=>{
   const f=exProject('brick').value,cap=finishTex(rowlockFinish(f),false),tags=new Set()
   let aligned=true
   R3.group.traverse(o=>{
    if(o.userData.base!==cap)return
    tags.add(o.userData.tag.kind)
    const {uv,position:p}=o.geometry.attributes
    for(let i=8;i<p.count;i++)for(let j=8;j<i;j++)
     if(p.getX(i)===p.getX(j)&&uv.getX(i)!==uv.getX(j))aligned=false
   })
   return [f.name,f.pattern,f.color,mortarColor(f),[...tags].sort(),aligned]
  })()`),['Garden gate','painted','#526558','#45554a',['foundationPart','pstep'],true])
  // The wall alternates half-brick offsets. Every rowlock joint runs the full depth.
  assert.deepEqual(await run(`(()=>{
   const f={...exteriorOptions('brick')[0],mortar:'#ffffff'}
   function white(f,x,y){
    const rgb=finishTex(f,false).map.image.getContext('2d').getImageData(x,y,1,1).data
    return rgb[1]>200
   }
   const cap=rowlockFinish(f)
   return [white(f,67,22),white(f,67,67),white(cap,45,22),white(cap,45,140),white(cap,22,140)]
  })()`),[false,true,true,true,false])
  await click('#fface .sxb')
  await click('#fface [data-v=stone]')
  const stone='#insp [data-finish="project:stone"]'
  await click(stone)
  await choose('Tennessee fieldstone')
  assert.equal(await run("exProject('stone').value.pattern"),'field')
  await click(stone)
  await click('[data-reset]')
  assert.equal(await run("exProject('stone').value.pattern"),'lime')
  await run('build3dMain()')
  assert.deepEqual(await run(`(()=>{
   const tags=new Set()
   R3.group.traverse(o=>{
    if(o.userData.tag?.kind==='pstep'&&o.userData.base?.userData?.fk)
     tags.add(o.userData.base.userData.fk.split('|')[1])
   })
   return [...tags].sort()
  })()`),['stone','stoneSlab'])
  await run("sel={kind:'wall',id:M.walls.find(w=>w.type==='wt-lap').id};changedSel()")
  await tab()
  const construction=await run("JSON.stringify([W(sel.id).t,WT(W(sel.id).type).layers])")
  const wall='#insp [data-finish^="wallFinish:"]'
  await click(wall)
  await choose('Slate blue')
  await click('#insp [data-finish="type:wt-lap"]')
  await page.locator('#ex-color').fill('#b0ab94')
  await click('[aria-label="Close materials"]')
  assert.deepEqual(await run("[exWall(W(sel.id)).value.color,exType(WT('wt-lap')).value.color]"),['#4b5354','#b0ab94'])
  await click(wall)
  await click('[data-reset]')
  assert.equal(await run("exWall(W(sel.id)).value.color"),'#b0ab94')
  assert.equal(await run("JSON.stringify([W(sel.id).t,WT(W(sel.id).type).layers])"),construction)
  await click(wall)
  await page.locator('#ex-hex').fill('#563422')
  await wait("exPreview?.value.color==='#563422'")
  await page.keyboard.press('Escape')
  assert.equal(await run('exPreviewCleanup.length'),0)
  assert.equal(await run("exWall(W(sel.id)).value.color"),'#b0ab94')
  await click('#insp [data-finish="project:trim"]')
  await click('.ex-recent button[aria-label^="Garden gate"]')
  assert.equal(await page.locator('#ex-color').inputValue(),'#526558')
  await page.locator('#ex-hex').fill('435345')
  await wait("R3.m.extTrim.color.getHexString()==='435345'")
  assert.notEqual(await run("R3.m.frame.color.getHexString()"),'435345')
  await click('[aria-label="Close materials"]')
  await run("sel={kind:'roof',id:M.roofs.find(r=>!r.porchOf).id};changedSel()")
  // A new selection resets the page. Refreshing the same roof keeps its finish controls open.
  const activePage=()=>page.locator('#insp .prop-tabs button[aria-pressed="true"]').innerText()
  assert.equal(await activePage(),'Design')
  await tab()
  await run('renderInsp();applyHL(true)')
  assert.equal(await activePage(),'Materials')
  assert.equal(await page.locator('#insp .prop-page:visible').count(),1)
  await click('#insp [data-finish^="roofFinish:"]')
  await choose('Standing seam')
  // Copper on the main roof carries through to its linked dormer, leaving the entry gable alone.
  const entryCover=await run('exRoof(RF(sel.id)).value')
  await run("sel={kind:'roof',id:DORS()[0].roof};changedSel()")
  await tab()
  await click('#insp [data-finish^="roofFinish:"]')
  await choose('Standing seam copper')
  await run("PID='material-test';saveNow();openProject(PID);build3dMain()")
  assert.deepEqual(await run('exRoof(M.roofs.find(r=>!r.porchOf)).value'),entryCover)
  assert.equal(await run('exRoof(RF(DORS()[0].roof)).value.name'),'Standing seam copper')
  assert.equal(await run('exDormer(DORS()[0]).value.name'),'Standing seam copper')
  assert.ok(await run(`(()=>{
   const ids=new Set(),d=DORS()[0]
   R3.group.traverse(m=>{if(m.userData.roofFolds)ids.add(m.userData.tag.id)})
   return ids.has(d.roof)&&ids.has(d.id)
  })()`))
  assert.deepEqual(await run(`[exProject('trim').value.color,exProject('brick').value.name,exType(WT('wt-lap')).value.color,exRoof(M.roofs.find(r=>!r.porchOf)).value.pattern]`),['#435345','Garden gate','#b0ab94','metal'])
  assert.deepEqual(await run(`(()=>{
   const q=fdnCalc().stems.find(q=>!q.full),p=M.rooms.find(r=>r.porch)
   const field=exteriorOptions('stone')[1],alt=exteriorOptions('stone')[2]
   exStem(q).set(field);exPorchBase(p).set(alt)
   const a=exStem(q).value.pattern,b=exSteps(p).value.pattern
   exSteps(p).set(field);exPorchBase(p).set(null);exStem(q).set(null)
   return [a,b,exSteps(p).value.pattern,exStem(q).value.pattern]
  })()`),['field','cut','field','lime'])
  assert.deepEqual(errors,[])
  console.log('Exterior presets, live color, running bond, rowlocks, links, overrides, undo and project reload passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
