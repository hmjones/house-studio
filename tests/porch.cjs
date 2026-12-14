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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');
    addOpening('door',0,9,3,{rec:{d:2,head:'round'}})
    sel={kind:'opening',id:M.openings[0].id};changed();fit();setTool('select');changedSel()`)
  assert.equal(await page.getByText('Add stoop and steps',{exact:true}).count(),0)
  await run(`(()=>{const p=addPorch(-10,9,20,7);
   Object.assign(p,{roof:'shed',rail:'wood',colStyle:'round',colMax:7});
   sel={kind:'room',id:p.id};changed();changedSel()})()`)
  const roof=async style=>{
   await page.locator('#insp [aria-label="Roof shape"] [data-shape="'+style+'"]').click()
   await pause()
  }
  const inspect=()=>run(`(()=>{
   const p=M.rooms.find(r=>r.porch),s=porchStep(p)
   const plan=capturePlan(0,false,()=>[.25]).g
   build3dMain()
   const tags=new Set()
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.tag)tags.add(m.userData.tag.kind)})
   return {roof:p.roof,posts:porchPosts(p).length,style:p.colStyle,step:[s.mid,s.w],
    beam:plan.includes('data-prpart="pbeam"'),column:plan.includes('data-prpart="ppost"'),
    pads:fdnCalc().pads.filter(a=>a.post).length,rails:porchRails(p).length,
    cover:M.roofs.some(r=>r.porchOf===p.id),tags:[...tags]}
  })()`)
  const before=await inspect()
  assert.ok(before.posts&&before.beam&&before.column&&before.cover&&before.tags.includes('pbeam'))
  await roof('none')
  const open=await inspect()
  assert.equal(open.roof,'none')
  assert.ok(!open.cover&&!open.posts&&!open.beam&&!open.column&&!open.pads)
  assert.deepEqual(open.step,before.step)
  assert.ok(open.rails)
  for(const k of ['pbeam','pceil','ppost','pbracket'])assert.ok(!open.tags.includes(k),k)
  for(const k of ['pdeck','prail','pstep'])assert.ok(open.tags.includes(k),k)
  assert.equal(await page.locator('#insp [data-porch-part=pbeam], #insp #psupport').count(),0)
  await run('undo()')
  assert.equal((await inspect()).posts,before.posts)
  await run('redo()')
  assert.equal((await inspect()).posts,0)
  await run("sel={kind:'room',id:M.rooms.find(r=>r.porch).id};changedSel()")
  await roof('gable')
  const back=await inspect()
  assert.equal(back.posts,before.posts)
  assert.equal(back.style,'round')
  assert.ok(back.beam&&back.tags.includes('pbeam'))

  // Widen a shed porch past the end of a stacked gable wall with a window.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-9,-14,18,28,'Living');addLevel();
   addOpening('window',0,14,3,{sill:2.5,h:5});
   Object.assign(addRoofRect(-9.297,-14.297,9.297,14.297,'gable'),{onLv:1,ridge:'y',pitch:10});
   switchLevel(0);window.porch=addPorch(-7,14,14,8);
   Object.assign(porch,{roof:'shed',pitch:4});sel={kind:'room',id:porch.id};
   INK=true;changed();fit();setMode('3d');setTool('select');changedSel();build3dMain()`)
  await pause()
  await run(`R3.userMoved=true;R3.controls.target.set(0,9,9);
   R3.persp.position.set(43,29,88);R3.controls.update();render3(true)`)
  const checkWall=async()=>{
   const state=await run(`(()=>{
    const win=levelArr(1,'openings')[0],wall=levelArr(1,'walls').find(w=>w.id===win.wallId)
    R3.group.updateMatrixWorld(true)
    const ray=new THREE.Raycaster(new THREE.Vector3(4,14,24),new THREE.Vector3(0,0,-1))
    const face=ray.intersectObject(R3.group,true).some(h=>h.object.isMesh&&
     h.object.userData.tag?.id===wall.id&&Math.abs(h.point.z-(14+wall.t/2))<.01)
    return {face,blocked:BLOCKED.has(win.id)}
   })()`)
   assert.deepEqual(state,{face:true,blocked:false})
  }
  const point=(x,z,y=-.25)=>run(`(()=>{
   const v=new THREE.Vector3(${x},${y},${z}).project(R3.persp)
   const r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  const dragEdge=async(from,to)=>{
   await page.mouse.move(...await point(...from));await page.mouse.down()
   await page.mouse.move(...await point(...to),{steps:3});await pause()
  }
  // Cast through the center of the live label to check where it sits at grade.
  const dimension=()=>run(`(()=>{
   const svg=document.querySelector('.model-grips'),labels=svg.querySelectorAll('text')
   const box=labels[0].parentNode.querySelector('rect').getBoundingClientRect(),v=svg.getBoundingClientRect()
   const ray=new THREE.Raycaster()
   ray.setFromCamera({x:(box.left+box.right-2*v.left)/v.width-1,y:1-(box.top+box.bottom-2*v.top)/v.height},R3.persp)
   const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),FDN().ffh),new THREE.Vector3())
   return {labels:[...labels].map(t=>t.textContent),x:p.x,z:p.z}
  })()`)
  await checkWall()
  await dragEdge([7,18],[13,18])
  assert.equal(await run('porch.w'),20)
  await checkWall()
  const width=await dimension()
  assert.deepEqual(width.labels,[await run('fmt(porch.w)')])
  const lastStep=await run('(()=>{const s=fdnCalc().steps[0];return s.edge+(s.n-1)*s.tr})()')
  assert.ok(width.z>lastStep&&width.x>-7&&width.x<13)
  await page.mouse.up();await pause()
  assert.equal(await page.locator('.model-grips text').count(),0)
  await checkWall()
  await dragEdge([3,22],[3,24])
  const depth=await dimension()
  assert.deepEqual(depth.labels,[await run('fmt(10)')])
  assert.ok(depth.x>13&&depth.z>14&&depth.z<24)
  await page.mouse.up();await pause()
  assert.deepEqual(errors,[])
  console.log('Porch roof, supports, stairs, upper wall and 3D dimension checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
