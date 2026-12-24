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
    .replace('R3.updHandle=()=>','window.dragState=()=>({targets,kind:D?.type,preview:D?.preview?.children.length,builds:BUILDN});R3.updHandle=()=>')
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

  if(process.argv[2]){
   await page.evaluate(model=>{window.fixture=model},JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model)
   await run("M=window.fixture;curLv=0;ensureTypes();setTool('select');sel={kind:'cab',id:CUN().find(c=>c.t==='trash').id};true")
   // A completed run may have a sink tight against the pullout. Check the
   // collision first, then make space in the in-memory fixture for the drag.
   const blocked=await run(`(()=>{
    const c=CB(sel.id),b=cuBody(c),x=c.x;
    const sink=CUN().find(s=>s.t==='sink'&&Math.abs(s.y-c.y)<1e-6&&Math.abs(s.x+s.w/2-x+c.w/2)<1e-6);
    if(!sink)return null;
    cuMoveTo(c,{x:b.x-2/12,y:b.y},0);
    M.cabs=M.cabs.filter(s=>s!==sink);
    return c.x-x
   })()`)
   if(blocked!=null)assert.ok(Math.abs(blocked)<1e-6,'cannot nudge through the adjacent sink')
  }else{
   await run("M=blankModel();curLv=0;ensureTypes();addRoom(-8,-6,16,12,'Kitchen');sel=null;changed();setMode('plan');fit();CUTOOL={t:'fridge',w:3};setTool('cab')")
   await pause()
   await page.click('#fridgeFront .sxb')
   await page.click('#fridgeFront [data-v="1"]')
   await run("const c=cuAdd('fridge',3,cuFit('fridge',3,{x:0,y:-5},CUTOOL),cuPlacement());cuAdd('door',2,cuFit('door',2,{x:c.x+2.5,y:-5}));setTool('select');sel={kind:'cab',id:c.id};changedSel();true")
   assert.deepEqual(await run('[CB(sel.id).paneled,cuD(CB(sel.id))]'),[true,2])
  }
  await run("setMode('3d');true")
  await pause()
  await page.locator('#view .move-step').click()
  await page.locator('.move-steps button[value="2"]').click()
  await page.locator('#view .move-step').click()
  await page.locator('#move-options input').click()
  const setup=await run(`(()=>{
   const c=CB(sel.id),z=cuZ(c)[1]
   R3.userMoved=true
   R3.controls.target.set(c.x,z*.65,c.y+1)
   R3.persp.position.set(c.x,z+3,c.y+11)
   R3.controls.update();render3(true)
   const r=R3.renderer.domElement.getBoundingClientRect(),g=dragState().targets.find(t=>t.i===0)
   return {x:r.left+g.x,y:r.top+g.y,start:c.x,builds:BUILDN}
  })()`)
  if(!process.argv[2]){
   const fronts=await run(`(()=>{
    const meshes=MESHES(R3.group)
    const front=(id,z)=>Math.max(...meshes.filter(o=>o.userData.tag?.id===id&&o.geometry.type==='BoxGeometry'&&Math.abs(o.position.y-z)<o.geometry.parameters.height/2).map(o=>o.position.z+o.geometry.parameters.depth/2))
    const pulls=meshes.filter(o=>o.userData.tag?.id===sel.id&&o.geometry.type==='CylinderGeometry'&&o.geometry.parameters.height>1)
    return {base:front(CUN().find(c=>c.t==='door').id,1),faces:[1,5,7].map(z=>front(sel.id,z)),pulls:pulls.map(o=>o.geometry.parameters.height).sort()}
   })()`)
   for(const d of fronts.faces)assert.ok(Math.abs(d-fronts.base)<.001)
   assert.deepEqual(fronts.pulls,[1.5,2,2])
  }
  await page.mouse.move(setup.x,setup.y)
  await page.mouse.down()
  await page.mouse.move(setup.x-(process.argv[2]?28:80),setup.y,{steps:5})
  await pause()
  const state=await run('({...dragState(),x:CB(sel.id).x})')
  console.log('Full builds during drag:',state.builds-setup.builds)
  assert.equal(state.kind,'cuslide')
  assert.ok(state.preview>0)
  assert.equal(state.builds,setup.builds)
  assert.notEqual(state.x,setup.start)
  const steps=(state.x-setup.start)*12/2
  assert.ok(steps<-.99,'drag left by at least one step')
  assert.ok(Math.abs(steps-Math.round(steps))<1e-6,'3D movement uses the selected 2-inch increment')
  await page.mouse.up()
  await pause()
  assert.equal(await run('CB(sel.id).x'),state.x)
  if(!process.argv[2]){
   for(const v of [0,1]){
    await page.click('#fridgeFront .sxb')
    await page.click('#fridgeFront [data-v="'+v+'"]')
    await pause()
    assert.equal(await run('CB(sel.id).paneled'),!!v)
    assert.equal(await run('cuD(CB(sel.id))'),v?2:2.5)
   }
   await page.waitForFunction(()=>window.check('!t3'))
   const builds=await run("BUILDN")
   await run("sel={kind:'cab',id:CUN().find(c=>c.id!==sel.id).id};changedSel()")
   await pause()
   assert.equal(await run('BUILDN'),builds,'switching cabinets rebuilt the scene')
   await run("sel=null;setTool('select');changedSel()")
   await page.waitForFunction(()=>window.check('R3.cutawayLevel===null'))
  }
  assert.deepEqual(errors,[])
  console.log('3D cabinet drag passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
