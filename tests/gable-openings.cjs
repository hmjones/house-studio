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

  // Pick the upstairs gable from Level 1, keeping the 3D view and the chosen shape.
  const ventTool=async()=>{
   await page.locator('[data-tab=openings]').click()
   await page.locator('[data-tool=gvent]').click()
   await pause()
   assert.equal(await run("document.querySelector('#app').classList.contains('m-3d')"),true)
  }
  const project=(x,y,z)=>run(`(()=>{
   const v=new THREE.Vector3(${x},${y},${z}).project(R3.persp),r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  await run("M.levels[1].openings=[];changed();build3dMain()")
  await ventTool()
  await page.locator('#tgv .sxb').click()
  await page.locator('#tgv [data-v=round]').click()
  const upstairs=await project(1,21,14.297)
  await page.mouse.move(...upstairs)
  await pause()
  assert.deepEqual(await run('[curLv,T3.place?.li,T3.place?.v.shape]'),[0,1,'round'])
  await page.mouse.click(...upstairs)
  await pause()
  assert.deepEqual(await run("[tool,sel.kind,curLv,GV()[0].shape,!!document.querySelector('#gvw')]"),
   ['select','gvent',1,'round',true])
  await run('undo()')
  assert.equal(await run('GV().length'),0)
  await run('redo();PID=newPID();saveNow();openProject(PID);build3dMain()')
  assert.deepEqual(await run("levelArr(1,'gvents').map(v=>[v.shape,v.end,v.roofId===M.roofs[0].id])"),
   [['round','y1',true]])
  assert.equal(await run("levelArr(0,'gvents').length"),0)

  // Split a painted brick wall and pull its middle out. The remaining walls
  // stop at the plate, so the gable is now drawn as a separate mesh.
  await run(`M=blankModel();curLv=0;M.wallH=9;ensureTypes();addRoom(-9,-14,18,28,'Living');
   for(const w of M.walls)w.type='wt-brick';
   ensureTypes();
   {
    const w=M.walls.find(w=>w.a.y===14&&w.b.y===14),edge=w.t/2;
    exWall(w).set(exteriorOptions('brick').find(f=>f.pattern==='painted'));
    Object.assign(addRoofRect(-9-edge,-14-edge,9+edge,14+edge,'gable'),{ridge:'y',pitch:14});
    const before=snapshot(),middle=splitWall(w,5.5);
    splitWall(middle,7);moveSeg(middle.id,dir(middle).x*3);
    middle.type='wt-lap';commit(before)
   }
   Object.assign(M.roofs[1],{type:'hip',join:null,ridge:'x',ends:{y0:'wall'},pitch:6});
   sel=null;INK=false;LOOK='color';changed();build3dMain()`)
  const faces=async(side,q,kind='gable',match=true)=>{
   const [lower,upper]=await run(`(()=>{
    const ax='${side[0]}',sign=${side.endsWith('1')?1:-1},q=${q};
    R3.group.updateMatrixWorld(true);
    return [8.9,9.1].map(y=>{
     const origin=ax==='x'?new THREE.Vector3(sign*30,y,q):new THREE.Vector3(q,y,30*sign);
     const outward=ax==='x'?new THREE.Vector3(sign,0,0):new THREE.Vector3(0,0,sign);
     const ray=new THREE.Raycaster(origin,outward.clone().negate());
     const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.visible);
     const {object,face,uv}=hit,mat=Array.isArray(object.material)?object.material[face.materialIndex]:object.material;
     return {kind:object.userData.tag.kind,id:mat.id,outward:face.normal.dot(outward),u:uv.x,v:uv.y}
    })
   })()`)
   assert.equal(lower.kind,'wall')
   assert.equal(upper.kind,kind)
   assert.ok(lower.outward>.999&&upper.outward>.999,side+' must sample shadows on the exterior')
   assert.equal(upper.id===lower.id,match,side+' finish')
   assert.ok(Math.abs(lower.u-upper.u)<1e-4&&Math.abs(upper.v-lower.v-.2)<1e-4,side+' running bond')
  }
  await faces('y1',-7)
  await faces('y1',7)
  await faces('y0',5,'wall')
  // The ridge sits over a gap between the two remaining brick segments.
  await run(`TOPT.gv.shape='tri';setMode('3d');build3dMain();
   R3.userMoved=true;R3.controls.target.set(0,9,14);R3.persp.position.set(13,12.8,50);R3.controls.update();render3(true)`)
  await ventTool()
  const invalid=await project(0,5,17.3)
  await page.mouse.move(...invalid)
  await page.mouse.click(...invalid)
  assert.deepEqual(await run('[tool,T3.place,GV().length]'),['gvent',null,0],'no vent on the hip bump-out')
  const peak=await project(1,14,14.464)
  await page.mouse.move(...peak)
  await pause()
  assert.deepEqual(await run('[T3.place?.v.end,T3.place?.g.mas,GV().length]'),['y1',true,0])
  await page.mouse.click(...peak)
  await pause()
  assert.deepEqual(await run("[tool,sel.kind,sel.id===GV()[0].id,GV()[0].shape]"),['select','gvent',true,'tri'])
  const center=()=>run('(()=>{const g=gvGeo(GV()[0],0);return g.w.a.x+g.c})()')
  assert.ok(Math.abs(await center())<1e-6,'centered on the entire gable')
  assert.ok(await run(`(()=>{let found=false;R3.group.traverse(m=>{
   if(m.isMesh&&m.userData.tag?.id===GV()[0].id)found=true
  });return found})()`),'the vent was built and can be picked')
  await run('M.roofs[0].ridgeAt=1;build3dMain()')
  assert.ok(Math.abs(await center()-1)<1e-6,'the vent follows a ridge edit')
  await run('delete M.roofs[0].ridgeAt;undo();build3dMain()')
  assert.equal(await run('GV().length'),0)
  // Explicit type uses the type finish. An empty end override restores the
  // wall-specific paint, even if the roof has its own default.
  await run("M.roofs[0].gableType='wt-brick';build3dMain()")
  await faces('y1',7,'gable',false)
  await faces('y0',5)
  await run("M.roofs[0].gableTypes={y1:''};build3dMain()")
  await faces('y1',7)
  await run("M.roofs[0].ridge='x';build3dMain()")
  for(const k of ['x0','x1'])await faces(k,5)
  await run("addOpening('window',9,0,3,{sill:8,h:4});build3dMain()")
  await faces('x1',5)
  await run("delete M.roofs[0].gableType;build3dMain()")
  for(const k of ['x0','x1'])await faces(k,5,'wall')
  assert.deepEqual(errors,[])
  console.log('3D gable windows and vents, roof clearance, split wall finishes, masonry alignment and normals passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
