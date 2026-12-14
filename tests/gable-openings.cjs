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
  // The hip over the bump-out dies into the gable wall just above the upper floor.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-9,-14,18,28,'Living');addLevel();
   Object.assign(addRoofRect(-9.297,-14.297,9.297,14.297,'gable'),{onLv:1,ridge:'y',pitch:10});
   switchLevel(0);
   Object.assign(addRoofRect(-6,14,4,18,'hip'),{onLv:0,ridge:'x',ends:{y0:'wall'},pitch:4});
   sel=null;INK=true;LOOK='line';changed();fit();setMode('3d');setTool('select');changedSel();build3dMain();
   R3.userMoved=true;R3.controls.target.set(0,14,14);R3.persp.position.set(0,14,53);R3.controls.update();render3(true)`)
  await pause()
  const point=await run(`(()=>{
   setTool('window')
   const v=new THREE.Vector3(0,20,14.3).project(R3.persp),r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  // A roof ending flush at the outer face must not pull the preview to one side.
  await run('M.roofs[1].y0=14.297;M.roofs[1].pitch=7;build3dMain()')
  await page.mouse.move(point[0]+1,point[1])
  await pause()
  assert.equal(await run('T3.place?.x'),0)
  // The same roof drawn to the wall centerline is clipped back by the model.
  await run('M.roofs[1].y0=14;M.roofs[1].pitch=4;build3dMain()')
  await page.mouse.move(...point)
  await pause()
  const preview=await run('T3.place')
  assert.equal(preview?.li,1)
  assert.equal(preview.x,0)
  await page.mouse.click(...point)
  await pause()
  const win=await run("levelArr(1,'openings')[0]")
  assert.equal(win.sill,preview.ex.sill)
  assert.ok(win.sill>8,'the sill is above the wall plate')
  const blocked=()=>run('[...BLOCKED]')
  assert.deepEqual(await blocked(),[],'the lower roof must not suppress the upstairs window')

  // From outside, the glass must be reachable and the wall must still surround it.
  const front=()=>run(`(()=>{
   R3.group.updateMatrixWorld(true)
   return [18.25,20,22.5].map(y=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(0,y,30),new THREE.Vector3(0,0,-1))
    return ray.intersectObject(R3.group,true).find(h=>h.object.isMesh)?.object.userData.tag?.id
   })
  })()`)
  const visible=[win.wallId,win.id,win.wallId]
  assert.deepEqual(await front(),visible)
  await run("setTool('select');sel=null;M.roofs[1].pitch=7;build3dMain()")
  assert.ok(await run('winTop(M.openings[0],W(M.openings[0].wallId),9)')>win.sill+win.h,
   'a steeper bump-out still leaves room to raise the window')
  assert.deepEqual(await front(),visible)
  await run('M.roofs[1].y0=14.297;build3dMain()')
  assert.deepEqual(await front(),visible,'snapping the lower roof to the outer face preserves the window')

  // At this offset the center fits but the outside jamb crosses the rake.
  await run('M.openings[0].s=5;build3dMain()')
  assert.deepEqual(await blocked(),[win.id])
  assert.equal(await run(`(()=>{let found=false;R3.group.traverse(m=>{
   if(m.isMesh&&m.userData.tag?.id===M.openings[0].id)found=true
  });return found})()`),false)
  await run('M.openings[0].s=9;switchLevel(0);build3dMain()')
  assert.deepEqual(await blocked(),[])
  assert.deepEqual(await front(),visible,'the existing window returns when clear, even from Level 1')
  assert.deepEqual(errors,[])
  console.log('3D gable window placement, wall cutout and roof clearance passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
