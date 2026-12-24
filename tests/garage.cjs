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
  const pause=()=>page.waitForTimeout(100)
  page.setDefaultTimeout(4000)
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-12,-8,24,16,'Garage');
  sel=null;changed();fit();setTool('select');changedSel()`)
  await pause()
  const garageTool=async()=>{
   await page.locator('#tabs [data-tab="openings"]').click()
   await page.locator('#ribbon [data-tool="garage"]').click()
   await pause()
  }
  await garageTool()
  const plan=async(x,y)=>run(`(()=>{const r=svg.getBoundingClientRect(),pt=toS({x:${x},y:${y}});return [r.left+pt.x,r.top+pt.y]})()`)
  const pt=await plan(0,8)
  await page.mouse.move(...pt)
  await pause()
  const exterior=await run('DOORT.ext')
  assert.equal(await run("ghost.dt"),'garage-paneled')
  assert.deepEqual(await run("[ghost.s,ghost.w,ghost.h]"),[12,8,8])
  await page.mouse.click(...pt)
  await pause()
  const door=await run('M.openings[0]')
  assert.equal(door.type,'door')
  assert.equal(door.dt,'garage-paneled')
  assert.equal(await page.locator('#ot,#flip,#hinge,#orec').count(),0)
  assert.match(await page.locator('#insp').textContent(),/Door paint/)
  assert.ok(await run("!openingSVG(M.openings[0]).includes('<path')"),'no swing arc')
  assert.equal(await run('schedule().doors[0].fam'),'Garage')
  assert.equal(await run('garageAt(W(M.openings[0].wallId),12)'),null,'no overlapping placement')
  const offset=async value=>{
   await page.locator('#garage-offset').fill(value)
   await page.locator('#garage-offset').press('Enter')
   await pause()
  }
  await offset('-6"')
  assert.equal(await run('M.openings[0].sill'),-.5)
  await offset("-1' 6\"")
  assert.equal(await run('M.openings[0].sill'),-1.5)
  await offset('4"')
  assert.equal(await run('M.openings[0].sill'),4/12)
  await run('undo();undo();undo();sel={kind:"opening",id:M.openings[0].id};changedSel()')
  await pause()
  assert.equal(await run('M.openings[0].sill'),0)
  const choose=async(id,v)=>{
   await page.locator('#'+id+' .sxb').click()
   await page.locator('#'+id+' [data-v="'+v+'"]').click()
   await pause()
  }
  await choose('dsw',16)
  assert.equal(await run('M.openings[0].w'),16)
  await run("undo()")
  assert.equal(await run('M.openings[0].w'),8)
  await run("undo()")
  assert.equal(await run('M.openings.length'),0)
  await garageTool()
  await choose('garage-w',9)
  assert.equal(await run('TOPT.garage.w'),9)
  await choose('garage-w',8)
  await run("for(const w of M.walls)w.type='wt-brick';ensureTypes();changed()")
  // Place on a brick wall in 3D. The veneer returns to a recessed opening.
  await run(`setMode('3d');setTool('select');sel=null;changedSel();build3dMain();
  R3.userMoved=true;R3.controls.target.set(0,4.6,8);R3.persp.position.set(1,4.6,28);R3.controls.update();render3(true)`)
  await page.waitForTimeout(800)
  await garageTool()
  await page.locator('#insp [data-gz]').last().click()
  await pause()
  const hit=await run(`(()=>{const v=new THREE.Vector3(0,4,8.3).project(R3.persp),r=R3.renderer.domElement.getBoundingClientRect();return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]})()`)
  await page.mouse.move(...hit)
  await pause()
  assert.equal(await run('T3.place.garage.s'),12)
  await page.mouse.click(...hit)
  await pause()
  assert.equal(await run('M.openings[0].dt'),door.dt)
  assert.equal(await run('M.openings[0].sill'),-2.5)
  assert.deepEqual(await run("Array.from(document.querySelector('#ohdr').options,o=>o.value)"),
   ['soldier','stone','cast','cedar','none'])
  const header=async style=>{
   await run(`{const el=document.querySelector('#ohdr');el.value='${style}';el.dispatchEvent(new Event('change'));build3dMain()}`)
   assert.equal(await run('M.openings[0].header'),style)
  }
  const probe=()=>run(`(()=>{
   const wall=W(M.openings[0].wallId),outside=8+wall.t/2;
   R3.group.updateMatrixWorld(true)
   return [[0,5.9],[4.18,3],[.1,1],[3.975,3]].map(([x,y])=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,y,16),new THREE.Vector3(0,0,-1))
    const h=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag)
    return [h.object.userData.tag.kind,h.point.z-outside]
   })
  })()`)
  await header('stone')
  const [lintel,beside,panel,jamb]=await probe()
  assert.equal(lintel[0],'opening')
  assert.ok(lintel[1]>0,'the stone header projects over the lowered door')
  assert.equal(beside[0],'wall','the garage has no casing on masonry')
  assert.ok(panel[1]<-.25&&jamb[1]<-.25,'both the door and its jamb sit behind the brick')
  await header('none')
  assert.equal((await probe())[0][0],'wall')
  await header('soldier')
  // Resize both jambs and the head from an oblique view of the lowered door.
  await run('R3.controls.target.set(0,1.5,8);R3.persp.position.set(10,10,34);R3.controls.update();render3(true)')
  await pause()
  const point=async(x,y)=>run(`(()=>{
   const wall=W(M.openings[0].wallId),v=new THREE.Vector3(${x},${y},8+wall.t/2).project(R3.persp)
   const r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  const resize=async(from,to,key,size)=>{
   const axis=key==='w'?'width':'height'
   await page.mouse.move(...await point(...from));await page.mouse.down()
   await page.mouse.move(...await point(...to),{steps:3})
   const label=page.locator('[data-garage-dimension="'+axis+'"] text')
   await label.waitFor()
   const expected=await run('fmt('+size+')')
   assert.equal(await label.textContent(),expected)
   assert.equal(await page.locator('#toast.on').count(),0)
   assert.equal(await page.locator('#o'+key+'.grip-live').inputValue(),expected)
   assert.equal(await page.locator('#ds'+key+' .sxb span').textContent(),expected)
   assert.equal(await page.locator('#dtpick small').textContent(),await run('garageSizeText(M.openings[0])'))
   // Follow the width label down to grade. It belongs out in front of the opening.
   if(key==='w')assert.ok(await run(`(()=>{
    const svg=document.querySelector('.model-grips'),v=svg.getBoundingClientRect()
    const box=svg.querySelector('[data-garage-dimension] rect').getBoundingClientRect()
    const ray=new THREE.Raycaster()
    ray.setFromCamera({x:(box.left+box.right-2*v.left)/v.width-1,y:1-(box.top+box.bottom-2*v.top)/v.height},R3.persp)
    const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),FDN().ffh),new THREE.Vector3())
    return p.z>8+W(M.openings[0].wallId).t/2&&Math.abs(p.x)<1
   })()`))
   await page.mouse.up();await pause()
   assert.equal(await page.locator('[data-garage-dimension],#insp .grip-live').count(),0)
   assert.equal(await run('M.openings[0].'+key),size)
  }
  await resize([3.8,1],[5,1],'w',9)
  await resize([-3.8,1],[-5,1],'w',10)
  await resize([0,5.3],[0,4.5],'h',7)
  await run('undo();undo();undo()')
  assert.deepEqual(await run('M.openings.map(o=>[o.w,o.h,o.sill])'),[[8,8,-2.5]])
  const parts=async()=>run(`(()=>{
   const o=M.openings[0],meshes=[];
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.tag?.id===o.id)meshes.push(m)})
   R3.group.updateMatrixWorld(true)
   const glass=meshes.filter(m=>m.userData.base===R3.m.glass)
   const reachable=glass.every(m=>{
    const p=m.getWorldPosition(new THREE.Vector3());p.z=16
    const ray=new THREE.Raycaster(p,new THREE.Vector3(0,0,-1))
    return ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag)?.object===m
   })
   const panels=meshes.filter(m=>m.userData.base?.userData.fk==='garage|panel')
   return [glass.length,panels.length,reachable]
  })()`)
  await run("sel=null;changedSel();INK=false;LOOK='color';build3dMain()")
  assert.deepEqual(await parts(),[6,6,true])
  const front=()=>run(`(()=>{
   R3.group.updateMatrixWorld(true)
   return [-2,-.5,.06,4.5,6.5].map(y=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(1,y,16),new THREE.Vector3(0,0,-1))
    return ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag)?.object.userData.tag.kind
   })
  })()`)
  const lowered=['opening','opening','opening','opening','wall']
  assert.deepEqual(await front(),lowered,'the foundation and floor clear the lowered door')
  for(const type of ['slab','basement','crawl']){
   await run(`M.fdn={type:'${type}',face:'brick',baseTop:1,bfin:true};for(const w of M.walls)w.type='wt-lap';ensureTypes();build3dMain()`)
   assert.deepEqual(await front(),lowered,type+' with raised veneer')
  }
  await run(`garageFinish(M.openings[0]).set({kind:'trim',color:'#785438',custom:true});build3dMain()`)
  assert.equal(await run("garageFinish(M.openings[0]).value.color"),'#785438')
  assert.equal(await run("R3.m['garage|face|#785438'].color.getHexString()"),'785438')
  assert.notEqual(await run("exProject('trim').value.color"),'#785438')
  await run("M.openings[0].w=16;INK=true;LOOK='line';build3dMain()")
  assert.deepEqual(await parts(),[12,12,true])
  // A double-width door in front elevation uses the same saved placement size.
  await run('sel=null;M.openings=[];changed()')
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevationViewKey(SV.md)'),null,{timeout:15000})
  await garageTool()
  await choose('garage-w',16)
  await choose('garage-h',7)
  const elPt=await run(`(()=>{const r=stage.getBoundingClientRect(),p=mkW2S([0,4]);return [p.x+r.left,p.y+r.top]})()`)
  await page.mouse.move(...elPt)
  await pause()
  assert.deepEqual(await run('[EV.place.width,EV.place.height]'),[16,7])
  assert.equal(await run('EV.place.z0'),-2.5)
  await page.mouse.click(...elPt)
  await pause()
  assert.deepEqual(await run('M.openings.map(o=>[o.dt,o.w,o.h])'),[[door.dt,16,7]])
  await page.keyboard.press('Shift+ArrowUp')
  await pause()
  assert.equal(await run('M.openings[0].sill'),-2)
  await page.locator('#stage .move-step').click()
  await page.locator('.move-steps button[value="0.5"]').click()
  await page.keyboard.press('Shift+ArrowUp')
  assert.equal(await run('M.openings[0].sill'),-1.75)
  await page.locator('#insp [data-gz="0"]').click()
  await pause()
  assert.equal(await run('M.openings[0].sill'),0)
  assert.equal(await run('DOORT.ext'),exterior)
  assert.deepEqual(errors,[])
  console.log('Garage door placement, sizes, glazing, panels, paint, schedule and undo passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
