// Run from the repository root with Node and Playwright on the module path.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1296,height:788}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const html=fs.readFileSync('index.html','utf8').replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')
  await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/')return route.fulfill({body:html,contentType:'text/html'})
   if(path==='/exterior.mjs')return route.fulfill({path:'.'+path,contentType:'text/javascript'})
   if(/^\/vendor\/[\w.-]+$/.test(path))return route.fulfill({path:'.'+path})
   return route.abort()
  })
  await page.goto('http://localhost:5173/')
  const run=f=>page.evaluate(f=>window.check(f),f)
  page.on('console',msg=>{
   if(msg.type()==='error'&&/THREE|WebGL|GLSL/.test(msg.text()))errors.push(msg.text())
  })
  page.setDefaultTimeout(20000)
  const settled=()=>page.waitForFunction(()=>window.check('!!R3.contacts&&!R3.refine&&!R3.fullRatio'))
  await run("curLv=0;sample();sel=null;changed();fit();setMode('3d');setTool('select');R3.userMoved=false;build3dMain()")
  await page.waitForTimeout(350)
  const colors=await run("JSON.stringify(WTS().map(t=>t.finish))")
  await page.locator('#lookbtn').click()
  await page.waitForFunction(()=>window.check('!!R3.daylight'))
  await settled()
  assert.equal(await run("liveColor()&&R3.ground.visible&&R3.m===mats(false)&&R3.m!==mats(true)"),true)
  assert.equal(await run("R3.scene.background.isColor&&R3.scene.background.equals(new THREE.Color(BG3D()))&&R3.sun.intensity>5&&!R3.daylight.refine(BUILDN)"),true)
  assert.match(await run("R3.m.roof.customProgramCacheKey()"),/^house-cedar-garden/)
  assert.equal(await run("R3.m.roof.polygonOffset"),false,'Color roof joins must use true surface depth')
  // The fallback shader has already rendered while the panoramas load.
  // Reusing its key leaves the real windows on procedural noise.
  assert.equal(await run("R3.m.glass.customProgramCacheKey()"),'house-garden-glass')
  assert.equal(await run("R3.renderer.properties.get(R3.m.glass).uniforms.grove.value.isTexture"),true)
  assert.equal(await run("R3.m.glass.transparent"),true)
  assert.equal(await run("R3.renderer.properties.get(R3.m.roof).uniforms.finishDetail.value.isDataTexture"),true)
  const refined=()=>run("R3.renderer.properties.get(R3.m.roof).uniforms.refined.value")
  assert.equal(await refined(),true)
  assert.match(await run("R3.m.entry.customProgramCacheKey()"),/^house-oak-garden/)
  assert.equal(await run("JSON.stringify(WTS().map(t=>t.finish))"),colors)
  // Cursor and grip feedback live outside the WebGL canvas. They must never
  // discard the settled lighting or restart its timer, even on entry and exit.
  const bounds=await page.locator('#gl').boundingBox()
  const watchFrames=()=>run("window.hoverFrame=R3.renderer.info.render.frame")
  const noRedraw=()=>run("window.hoverFrame===R3.renderer.info.render.frame&&!R3.refine&&!R3.fullRatio")
  await watchFrames()
  await page.mouse.move(bounds.x+8,bounds.y+8)
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2,{steps:6})
  assert.equal(await noRedraw(),true,'hovering the model should preserve the settled frame')
  await page.mouse.move(1,1)
  assert.equal(await noRedraw(),true,'leaving the canvas should preserve the settled frame')
  await run('sel={kind:"opening",id:M.openings[0].id};changedSel()')
  await settled()
  const grip=await page.locator('.model-grips circle').first().boundingBox()
  await watchFrames()
  await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2)
  assert.match(await page.locator('.model-grips').textContent(),/Move opening/)
  assert.equal(await noRedraw(),true,'grip hover should only update the overlay')
  await page.mouse.move(1,1)
  assert.equal(await page.locator('.model-grips').textContent(),'')
  assert.equal(await noRedraw(),true,'leaving a grip should only update the overlay')
  await run('sel=null;changedSel()')
  await settled()
  // A placement preview really does change the scene. It must still appear
  // and be removed on tool changes without waiting for another pointer event.
  const windowPoint=await run(`(()=>{
   setTool('window')
   const o=M.openings[0],w=W(o.wallId),u=dir(w)
   const p=new THREE.Vector3(w.a.x+u.x*o.s,o.sill+o.h/2,w.a.y+u.y*o.s).project(R3.persp)
   return [(1+p.x)/2,(1-p.y)/2]
  })()`)
  await watchFrames()
  await page.mouse.move(bounds.x+bounds.width*windowPoint[0],bounds.y+bounds.height*windowPoint[1])
  assert.equal(await run("T3.ghost.visible&&R3.renderer.info.render.frame>window.hoverFrame"),true)
  await watchFrames()
  await run("setTool('select')")
  assert.equal(await run("!T3.ghost.visible&&!T3.place&&R3.renderer.info.render.frame>window.hoverFrame"),true)
  await settled()
  // Compare actual framebuffer pixels and check the idle pass leaves the scene usable.
  const pixels=await run(`(()=>{
    const {renderer:r,scene:s}=R3,gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const read=()=>{const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a}
    const final=read(),pass=R3.contacts
    // Hold sky sampling at settled quality to isolate contact shading.
    r.render(s,R3.persp)
    const before=read()
    r.autoClear=false
    try{r.render(pass.composite,pass.camera)}finally{r.autoClear=true}
    const after=read()
    let shaded=0,lit=0,changed=0,peak=0
    for(let i=0;i<after.length;i+=4){
      if(before[i]-after[i]>3)shaded++
      if(after[i]-before[i]>3)lit++
      const delta=Math.abs(final[i]-after[i])
      if(delta>2)changed++
      peak=Math.max(peak,delta)
    }
    return {shaded,lit,changed,peak,batches:pass.bounce.uniforms.batch.value,error:gl.getError(),restored:s.overrideMaterial===null&&r.getRenderTarget()===null&&r.autoClear}
  })()`)
  assert.ok(pixels.shaded>100&&pixels.lit===0,JSON.stringify(pixels))
  assert.equal(pixels.batches,4)
  assert.ok(pixels.changed>100&&pixels.peak<=24,JSON.stringify(pixels))
  assert.equal(pixels.error,0)
  assert.equal(pixels.restored,true)
  // Orbit at high DPI. Only the main pass should run until the last movement settles.
  const orbit=await run(`(()=>{
    const {renderer:r,contacts,persp:c,controls}=R3,build=BUILDN
    r.setPixelRatio(2);R3.userMoved=true
    const target=contacts.target,mask=contacts.mask,paint=r.render
    let n=0
    r.render=function(...a){n++;return paint.apply(this,a)}
    try{
     for(let j=0;j<4;j++){c.position.x+=.25;controls.update()}
     window.sameContactTargets=()=>target===R3.contacts.target&&mask===R3.contacts.mask
     return {frames:n,ratio:r.getPixelRatio(),scheduled:!!R3.refine,rebuilt:BUILDN!==build,
      refined:r.properties.get(R3.m.roof).uniforms.refined.value,
      shadow:r.shadowMap.needsUpdate,draws:r.info.render.calls,triangles:r.info.render.triangles}
    }finally{r.render=paint}
  })()`)
  assert.equal(orbit.frames,4)
  assert.equal(orbit.refined,false)
  assert.equal(orbit.scheduled,true)
  assert.equal(orbit.rebuilt,false)
  assert.equal(orbit.shadow,false)
  assert.ok(orbit.ratio<2)
  await settled()
  assert.equal(await refined(),true)
  assert.equal(await run("R3.renderer.getPixelRatio()===2&&window.sameContactTargets()"),true)
  await run('R3.renderer.setPixelRatio(1);sel={kind:"roof",id:M.roofs[0].id};changedSel()')
  const highlighted=()=>run("(()=>{let count=0;R3.group.traverseVisible(o=>{if(o.material===R3.m.selRoof)count++});return count})()")
  assert.ok(await highlighted()>0)
  await run('sel=null;changedSel()')
  assert.equal(await highlighted(),0)
  // A finish edit should rebuild the correct continuous texture and keep Color active.
  await run("WT('wt-lap').finish.color='#526c72';build3dMain()")
  await settled()
  assert.equal(await run("R3.m===MAT.color&&finishTex(WT('wt-lap').finish,false).map.colorSpace===THREE.SRGBColorSpace"),true)
  await page.locator('#cutbtn').click()
  await page.waitForFunction(()=>window.check('view3.cut&&R3.renderer.clippingPlanes.length===1&&!R3.refine'))
  await page.locator('#cutbtn').click()
  await page.waitForFunction(()=>window.check('!view3.cut&&!R3.renderer.clippingPlanes.length'))
  await page.locator('#inkbtn').click()
  assert.equal(await run("INK&&!R3.refine&&R3.m!==MAT.color&&!R3.sun.castShadow&&R3.sun.shadow.normalBias===0"),true)
  await page.locator('#lookbtn').click()
  await settled()
  assert.equal(await run("liveColor()&&R3.ground.visible&&R3.sun.castShadow&&localStorage.getItem('houseStudio.ink')==='0'"),true)
  // Shaded horizontal surfaces should receive neutral sky light.
  assert.ok(await run("R3.hemi.color.r===R3.hemi.color.g&&R3.hemi.color.g===R3.hemi.color.b"))
  // Beadboard shares a texture with siding but only the porch gets sheltered lighting.
  assert.deepEqual(await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();sel=null;addRoom(-16,-9,32,18,'Living')
   const porch=addPorch(-10,9,20,7);porch.roof='shed';build3dMain()
   let ceiling
   R3.group.traverseVisible(o=>{if(o.isMesh&&o.userData.tag?.kind==='pceil'&&o.material===R3.m.porchCeiling)ceiling=o})
   const d=ceiling.geometry.attributes.openingDistance
   return [ceiling.material!==finishTex({kind:'lap',color:'#f3f1ec',exp:3.5},false),
    d.getZ(0)===20,d.getW(0)>d.getW(2),d.getW(2)===0]
  })()`),[true,true,true,true])
  assert.equal(await run("R3.m.deck.color.getHexString()"),'bdb6aa')
  await settled()
  await run("view3.mode='front';build3dMain()")
  assert.equal(await run("!R3.refine&&R3.m===mats(true)&&R3.renderer.toneMappingExposure===.95"),true)
  assert.equal(await run('R3.renderer.getContext().getError()'),0)
  assert.deepEqual(errors,[])
  console.log('Color, hover, grips, placement, selection, idle shading, orbit, Cutaway, Lines and elevation passed',orbit)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
