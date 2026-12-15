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
  const point=(x,y)=>run(`(()=>{const r=svg.getBoundingClientRect(),p=toS({x:${x},y:${y}});return [p.x+r.left,p.y+r.top]})()`)
  const dragBox=async(a,b,shift=false)=>{
   if(shift)await page.keyboard.down('Shift')
   await page.mouse.move(...a);await page.mouse.down()
   await page.mouse.move(...b,{steps:5});await page.mouse.up()
   if(shift)await page.keyboard.up('Shift')
   await pause()
  }
  const plan=async()=>{await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-12,32,24,'Living');
    for(const x of [-4,4])addWallSeg({x,y:-7},{x,y:7},.375,'wt-int4');
    addOpening('window',-4,0,2);sel=null;changed();setMode('plan');setTool('select');fit();changedSel()`);await pause()}
  await plan()
  const shiftClick=async p=>{await page.keyboard.down('Shift');await page.mouse.click(...p);await page.keyboard.up('Shift');await pause()}
  const coords=()=>run('M.walls.slice(4).map(w=>[w.a.x,w.a.y,w.b.x,w.b.y])')
  await page.mouse.click(...await point(-4,4))
  await shiftClick(await point(4,4))
  assert.equal(await run('sel.kind'),'walls')
  const original=await coords(),one=1/12
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await coords(),[[-4+one,-7,-4+one,7],[4+one,-7,4+one,7]])
  await page.keyboard.press('Shift+ArrowDown')
  assert.equal((await coords())[0][1],-6.5)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  assert.deepEqual(await coords(),original)
  // A room fill is empty space for marquee drags. A window travels with its host.
  await dragBox(await point(-5,-8),await point(5,8))
  assert.deepEqual(await run('[sel.kind,sel.ids.length]'),['walls',2])
  await dragBox(await point(4,4),await point(6,4))
  assert.deepEqual(await coords(),[[-2,-7,-2,7],[6,-7,6,7]])
  assert.equal(await run('openingGeo(M.openings[0]).c.x'),-2)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await coords(),original)
  // Dragging right to left includes partial intersections.
  await dragBox(await point(6,3),await point(-6,4))
  assert.equal(await run('sel.ids.length'),2)
  await page.mouse.move(...await point(-4,3));await page.mouse.down()
  await page.mouse.move(...await point(-2,3),{steps:3})
  await page.keyboard.press('Escape');await page.mouse.up()
  assert.deepEqual(await coords(),original)
  assert.equal(await page.locator('.selection-box').count(),0)
  await shiftClick(await point(4,3))
  assert.equal(await run('sel.kind'),'wall')
  // A mixed selection stays together after a drag and a keyboard move.
  await run(`sel=null;POSTS().push({id:'p1',x:0,y:0,s:.6});NOTES().push({id:'n1',x:1,y:2,text:'A',size:'m'});changed()`)
  await dragBox(await point(-2,-2),await point(3,4))
  assert.equal(await run('sel?.kind'),'multi')
  await dragBox(await point(0,0),await point(1,1))
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await run("[PS('p1').x,PS('p1').y,NT('n1').x,NT('n1').y]"),[1.5,1,2.5,3])
  await page.keyboard.press('Control+z')
  assert.deepEqual(await run("[PS('p1').x,NT('n1').x]"),[1,2])
  // Moving opposite walls shifts the connecting walls once, with their openings.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-6,-4,12,8,'Living');
   addOpening('window',0,4,2);addRoofRect(-6,-4,6,4,'gable');sel=null;changed();fit();
   pickItems([...M.walls.slice(2).map(w=>({kind:'wall',id:w.id})),{kind:'opening',id:M.openings[0].id}])`)
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await run('[M.walls.length,M.walls[0].a.x,M.walls[0].b.x,openingGeo(M.openings[0]).c.x,M.roofs[0].x0,M.roofs[0].x1,M.rooms[0].x]'),[4,-5.5,6.5,.5,-5.5,6.5,-5.5])
  await page.keyboard.press('Control+z')
  assert.equal(await run('M.walls[0].a.x'),-6)
  // A split pair should have no new joint between them, and a bad move is atomic.
  await run(`splitWall(M.walls[0],6);changed();pickItems([M.walls[0],M.walls[4]].map(w=>({kind:'wall',id:w.id})))`)
  await page.keyboard.press('Shift+ArrowDown')
  assert.deepEqual(await run('[M.walls.length,M.walls[0].b.y,M.walls[4].a.y,M.walls[2].a.y,M.roofs[0].y0]'),[5,-3.5,-3.5,-3.5,-3.5])
  const state=await run('[snapshot(),hist.length]')
  await dragBox(await point(-3,-3.5),await point(-3,3))
  assert.deepEqual(await run('[snapshot(),hist.length]'),state)
  // Stepping a pair of split sections out and back leaves no orphan returns.
  await run(`M=blankModel();curLv=0;ensureTypes();addWallSeg({x:-9,y:0},{x:9,y:0},.5,'wt-lap');
    splitWall(M.walls[0],12);splitWall(M.walls[0],9);splitWall(M.walls[0],6);
    sel=null;changed();pickItems(M.walls.slice(2).map(w=>({kind:'wall',id:w.id})))`)
  await page.keyboard.press('ArrowUp')
  assert.equal(await run('M.walls.length'),6)
  await page.keyboard.press('ArrowDown')
  assert.deepEqual(await run('[M.walls.length,M.walls.every(w=>Math.abs(w.a.y)+Math.abs(w.b.y)<1e-6)]'),[4,true])
  await run(`M=blankModel();curLv=0;ensureTypes();for(const x of [-5,0,5])addWallSeg({x:x-1.5,y:0},{x:x+1.5,y:0},.5,'wt-lap');
    sel=null;INK=true;LOOK='line';changed();setMode('3d');setTool('select');changedSel();build3dMain();
    R3.userMoved=true;R3.controls.target.set(0,4,0);R3.persp.position.set(0,11,29);R3.controls.update();render3(true)`)
  await pause()
  const scene=await run('screenItems("3d")')
  assert.equal(scene.length,3)
  const [left,mid]=scene.sort((a,b)=>a.x0-b.x0)
  const camera=await run('R3.persp.position.toArray()')
  await dragBox([left.x0-12,left.y0-12],[mid.x1+12,mid.y1+12],true)
  assert.deepEqual(await run('[sel.kind,sel.ids.length]'),['walls',2])
  assert.deepEqual(await run('R3.persp.position.toArray()'),camera)
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await run('M.walls.map(w=>w.a.x)'),[-6.5+one,-1.5+one,3.5])
  await pause()
  const cx=(mid.x0+mid.x1)/2,cy=(mid.y0+mid.y1)/2
  await dragBox([cx,cy],[cx+45,cy])
  const after=await run('M.walls.map(w=>w.a.x)')
  assert.ok(after[0]>-6&&Math.abs(after[1]-after[0]-5)<1e-6&&after[2]===3.5)
  assert.deepEqual(await run('R3.persp.position.toArray()'),camera)
  await dragBox([cx,cy-60],[cx+40,cy-40],true)
  assert.equal(await run('sel'),null)
  await dragBox([cx,cy-60],[cx+40,cy-40])
  assert.notDeepEqual(await run('R3.persp.position.toArray()'),camera)
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-12,-6,24,12,'Hall');
   for(const x of [-5,4])addOpening('window',x,6,3);
   sel=null;changed();build3dMain()`)
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevKey()'),null,{timeout:15000})
  const win=await run('screenItems("elev").filter(a=>a.tag.kind==="opening").sort((a,b)=>a.x0-b.x0)')
  assert.equal(win.length,2)
  await dragBox([win[0].x0-10,win[0].y0-10],[win[1].x1+10,win[1].y1+10])
  assert.equal(await run('sel?.items?.length'),2)
  const a=await run('M.openings.map(o=>o.s)')
  await page.keyboard.press('Shift+ArrowRight')
  const b=await run('M.openings.map(o=>o.s)')
  assert.ok(b.every((s,i)=>s===a[i]+.5))
  await page.waitForFunction(()=>window.check('!EV.busy&&EV.key[SV.md]===elevKey()'),null,{timeout:15000})
  const {x0,x1,y0,y1}=win[0],px=await run('1/elevPx()')
  await dragBox([(x0+x1)/2+px*.5,(y0+y1)/2],[(x0+x1)/2+px*1.5,(y0+y1)/2])
  const c=await run('M.openings.map(o=>o.s)')
  assert.ok(c.every((s,i)=>s===b[i]+1),'drag both windows in elevation')
  assert.deepEqual(errors,[])
  console.log('Multi-select, box direction, mixed moves, wall joins, undo, 3D orbit and elevation nudges passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
