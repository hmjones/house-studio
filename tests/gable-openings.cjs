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
  // Only the middle of this eave is hidden by a second roof. A distant
  // higher face affects the scene height but must leave both ends visible.
  assert.deepEqual(await run(`(()=>{
   const segments=[]
   const {recordRoof,finishRoofLines}=buildRoofSurfaces({
    roofs:[],initialHeight:8,plane3,m:{},addLines:obj=>segments.push(...obj.geometry.attributes.position.array)
   })
   const face=(a,b,y,h)=>[[a,y,h],[b,y,h],[b,y+2,h],[a,y+2,h]]
   const main=face(0,10,0,10)
   recordRoof([main],[[main[0],main[1]]])
   recordRoof([face(3,7,-1,12),face(0,10,5,15)],[])
   return [finishRoofLines(),segments]
  })()`),[15,[0,10,0,3,10,0,7,10,0,10,10,0]])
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
  const ventTool=async(in3d=true)=>{
   await page.locator('[data-tab=openings]').click()
   await page.locator('[data-tool=gvent]').click()
   await pause()
   assert.equal(await run("document.querySelector('#app').classList.contains('m-3d')"),in3d)
  }
  const project=(x,y,z)=>run(`(()=>{
   const v=new THREE.Vector3(${x},${y},${z}).project(R3.persp),r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  await run("M.levels[1].openings=[];changed();build3dMain()")
  await ventTool()
  assert.equal(await run('TOPT.gv.shape'),'rect')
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
  const faces=async(side,q,kind='gable',match=true,plate=9)=>{
   const [lower,upper]=await run(`(()=>{
    const ax='${side[0]}',sign=${side.endsWith('1')?1:-1},q=${q};
    R3.group.updateMatrixWorld(true);
    return [${plate}-.1,${plate}+.1].map(y=>{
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
  // Cutting the vent extrudes both gable faces. Only the street side
  // should match the exterior veneer, even when seen in cutaway.
  await faces('y1',7)
  assert.ok(await run(`(()=>{
   const inside=y=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(7,y,12),new THREE.Vector3(0,0,1))
    const {object,face}=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.visible)
    return Array.isArray(object.material)?object.material[face.materialIndex]:object.material
   }
   return inside(8.9)===inside(9.1)&&!inside(9.1).map
  })()`),'gable interior keeps the painted wall finish below')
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

  // A lowered bump-out moves only its own plate. Exercise the actual height
  // field, multi-selection and reset on the 3D model.
  await run(`M.wallH=10.5;M.openings=[];M.roofs[0].ridge='y';sel=null;changed();build3dMain();
   R3.controls.target.set(0,9,14);R3.persp.position.set(21,15,60);R3.controls.update();render3(true)`)
  const frontWall=await project(0,5,17.3),sideWall=await project(3.8,4,15.5)
  const height=async value=>{
   await page.locator('#wht').fill(value)
   await page.locator('#wht').press('Enter')
   await pause()
   await run('build3dMain()')
  }
  const plates=()=>run('M.roofs.map(r=>RPL(r))')
  await page.mouse.click(...frontWall)
  await height("9'")
  assert.deepEqual(await plates(),[10.5,9])
  assert.equal(await run('M.walls.filter(w=>w.ht===9).length'),1)
  await page.keyboard.down('Shift')
  await page.mouse.click(...sideWall)
  await page.keyboard.up('Shift')
  assert.deepEqual(await run('[sel.kind,sel.ids?.length]'),['walls',2])
  await height('8')
  assert.equal(await run('M.walls.filter(w=>w.ht===8).length'),2)
  assert.deepEqual(await plates(),[10.5,8])
  const rayAt=(x,y,side=1)=>run(`(()=>{
   R3.group.updateMatrixWorld(true)
   const ray=new THREE.Raycaster(new THREE.Vector3(${x},${y},${30*side}),new THREE.Vector3(0,0,${-side}))
   const h=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag)
   return [h?.object.userData.tag.kind,h?.point.z]
  })()`)
  const patch=await rayAt(2.8,10.25)
  assert.ok(patch[0]==='wall'&&Math.abs(patch[1]-14.464)<.002,'brick closes the gap above the lower hip')
  await page.locator('#wall-height-reset').click()
  assert.deepEqual(await plates(),[10.5,10.5])
  await run('undo()')
  assert.deepEqual(await plates(),[10.5,8])
  await run('undo()')
  assert.deepEqual(await plates(),[10.5,9])
  // Raising the five walls around a garage moves its gable above the level
  // default. The two shoulders and the center over the lower hip still close.
  await run(`pickItems(M.walls.filter(w=>Math.max(w.a.y,w.b.y)<=14.001).map(w=>({kind:'wall',id:w.id})))`)
  assert.equal(await run('sel.ids.length'),5)
  await height("12'")
  assert.deepEqual(await plates(),[12,9])
  // Compare the underlying finishes without the selection highlight.
  await run('sel=null;changedSel();build3dMain()')
  for(const x of [-2.8,0,2.8]){
   const [kind,z]=await rayAt(x,11.9)
   assert.ok(kind==='wall'&&Math.abs(z-14.464)<.002,'raised garage wall closes above the hip at '+x)
   await faces('y1',x,'gable',true,12)
  }
  // A 12' plate falls exactly on a mortar joint. The strip and gable
  // must read as one wall even though the strip uses local coordinates.
  const courses=await run(`(()=>{
   const brick={kind:'brick'},top=()=>13
   const joints=(a,b,origin)=>hatch2d(brick,-3.5-origin,3.5-origin,a,b,[],top,origin)
    .map((v,i)=>Math.round((i%2?v:v+origin)*10000)||0)
   return [joints(11,13,0),[...joints(11,12,5.5),...joints(12,13,0)]]
  })()`)
  assert.deepEqual(courses[1],courses[0],'continuous brick courses over the bump-out in elevation')
  await run('undo();build3dMain()')
  assert.deepEqual(await plates(),[10.5,9])
  assert.equal((await rayAt(2.8,11.9))[0],'gable')
  // The default joined gable wing needs its own lower starting height, too.
  await run(`Object.assign(M.roofs[1],{type:'gable',join:M.roofs[0].id,ridge:'auto',pitch:14});
   delete M.roofs[1].ends;build3dMain()`)
  const wing=await rayAt(0,9.75)
  assert.ok(wing[1]>17.2,'the bump-out gable meets the lowered wall')
  assert.ok(await run(`(()=>{
   const id=M.walls.find(w=>w.a.x===3.5&&w.b.x===3.5).id;
   let top=0;
   R3.group.traverse(m=>{
    if(!m.isMesh||m.userData.tag?.id!==id)return;
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)top=Math.max(top,new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).y)
   });
   return top>=8.9&&top<10.5
  })()`),'the return stops at the wing roof instead of rising through it')

  // A shallow hip touches the outer brick face below the main plate.
  // The projection remains at 8 ft, but the infill must continue above it.
  await run(`Object.assign(M.roofs[1],{type:'hip',join:null,ridge:'x',ends:{y0:'wall'},pitch:3});
   for(const w of M.walls)if(Math.max(w.a.y,w.b.y)>14.01){w.ht=8;w.type='wt-brick'}
   sel=null;ensureTypes();changed();build3dMain()`)
  assert.deepEqual(await plates(),[10.5,8])
  assert.equal(await run('[...projectionInfill(0)].length'),1)
  for(const x of [-4.01,-3,0,3,4.01]){
   const [kind,z]=await rayAt(x,10.25)
   assert.ok(kind==='wall'&&Math.abs(z-14.464)<.002,'outer brick skin stays above the hip at '+x)
   await faces('y1',x,'gable',true,10.5)
  }
  // The brick return must close to the edited plates with no roof over the bay.
  await run(`M.roofs.pop();changed();build3dMain()`)
  assert.equal(await run('[...projectionInfill(0)].length'),1)
  for(const x of [-3,0,3])await faces('y1',x,'gable',true,10.5)
  assert.ok(await run(`(()=>{
   const sample=x=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,8.25,30),new THREE.Vector3(0,0,-1))
    const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.visible)
    return [hit.point.z,hit.uv.x-x,hit.uv.y]
   }
   const ref=sample(-6)
   return [-3,0,3,6].every(x=>sample(x).every((v,i)=>Math.abs(v-ref[i])<.0001))
  })()`),'flush face and continuous brick coordinates across both shoulders')
  await run("addWallSeg({x:-3.5,y:14},{x:3.5,y:14},.375,'wt-int4');changed()")
  assert.equal(await run('[...projectionInfill(0)].length'),0,'respect an actual back wall')
  // The vent and garage share a centerline. Neither opening can hide the other.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-9,-14,18,28,'Garage');
   M.walls.forEach(w=>w.type='wt-brick');ensureTypes();M.wallH=10.5;
   Object.assign(addRoofRect(-9.464,-14.464,9.464,14.464,'gable'),{onLv:0,ridge:'y',pitch:14});
   addOpening('door',0,14,9,{h:8,dt:'garage-paneled'});
   Object.assign(M.openings[0],{s:9,w:9,h:8,dt:'garage-paneled',header:'stone'});
   TOPT.gv.shape='rect';sel=null;changed();build3dMain();render3(true)`)
  await ventTool()
  for(const z of [12,16,14]){
   await page.mouse.move(...await project(2,z,14.464))
   await pause()
   const [sill,w,h,x]=await run(`(()=>{const {g}=T3.place;return [g.yb,g.bw,g.bh,g.w.a.x+g.c]})()`)
   assert.deepEqual([w,h],[.75,2.5])
   assert.ok(Math.abs(sill+1.25-z)<.1&&Math.abs(x)<.001)
  }
  await page.mouse.click(...await project(2,14,14.464))
  await pause()
  await run('build3dMain()')
  for(const x of [-3,3])assert.equal((await rayAt(x,4))[0],'opening')
  const [face,veneer]=await run("(()=>{const w=W(M.openings[0].wallId);return [14+w.t/2,veneerIn(WT(w.type))/12]})()")
  const [kind,depth]=await rayAt(0,14)
  assert.ok(kind==='gvent'&&depth<=face-veneer+.051,'louvers sit behind the window frame plane')
  for(const x of [-.5,.5]){
   const [tag,z]=await rayAt(x,14)
   assert.ok(tag==='wall'&&Math.abs(z-face)<.001,'brick stays flush at both jambs')
  }
  const [headerTag,headerZ]=await rayAt(0,15.35)
  assert.ok(headerTag==='gvent'&&headerZ>face&&headerZ<face+.08,'slim stone header')
  assert.equal((await rayAt(0,15.55))[0],'wall')
  assert.ok((await rayAt(0,12.64))[1]>headerZ,'sill extends beyond the header')
  for(const key of ['stone','none','slim']){
   await page.locator('#gvhdr .sxb').click()
   await page.locator('#gvhdr [data-v='+key+']').click()
   await pause()
   await run('build3dMain()')
   assert.equal((await rayAt(0,15.35))[0],key==='none'?'wall':'gvent')
   assert.equal((await rayAt(0,15.55))[0],key==='stone'?'gvent':'wall')
  }
  await page.mouse.move(...await project(0,14,14.28))
  await page.mouse.down()
  await page.mouse.move(...await project(0,16,14.28),{steps:4})
  await page.mouse.up()
  await pause()
  assert.ok(Math.abs(await run('GV()[0].sill')-14.75)<.1,'drag selected vent vertically')
  await run('undo();build3dMain()')
  assert.ok(Math.abs(await run('GV()[0].sill')-12.75)<.1)
  await run('M.openings=[];GV()[0].sill=4;changed();build3dMain()')
  assert.equal((await rayAt(0,5))[0],'gvent','the vent can move below the wall plate')
  await run(`GV()[0].sill=14;addOpening('window',0,14,3,{sill:8,h:4});changed();build3dMain()`)
  assert.equal((await rayAt(0,11))[0],'opening')
  assert.equal((await rayAt(0,13))[0],'wall')
  assert.equal((await rayAt(0,15))[0],'gvent')
  await run('M.gvents=[];sel=null;changed()')
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevationViewKey(SV.md)'),null,{timeout:15000})
  await ventTool(false)
  const elPoint=await run(`(()=>{const r=stage.getBoundingClientRect(),p=mkW2S([2,16]);return [p.x+r.left,p.y+r.top]})()`)
  await page.mouse.move(...elPoint)
  await pause()
  assert.deepEqual(await run('[EV.place.k,EV.place.z0,EV.place.z1]'),['gvent',14.75,17.25])
  await page.mouse.click(...elPoint)
  await pause()
  assert.equal(await run('GV()[0].sill'),14.75)

  // A raised garage gable spans two short brick walls and a lower hip.
  // There is no wall at the point under the ridge to take the opening.
  await run(`elevLeave();M=blankModel();curLv=0;M.wallH=10;ensureTypes();addLevel();switchLevel(0);
   addRoom(-10,-14,20,28,'Garage');
   for(const w of M.walls)w.type='wt-brick';
   ensureTypes();
   {
    const w=M.walls.find(w=>w.a.y===14&&w.b.y===14),edge=w.t/2;
    const r=Object.assign(addRoofRect(-10-edge,-14-edge,10+edge,14+edge,'gable'),{ridge:'y',pitch:12});
    const middle=splitWall(w,6);
    splitWall(middle,8);moveSeg(middle.id,dir(middle).x*2);
    for(const wall of M.walls)wall.ht=Math.max(wall.a.y,wall.b.y)>14?9:12;
    Object.assign(M.roofs[1],{type:'hip',join:null,ridge:'x',ends:{y0:'wall'},pitch:6});
    GV().push({id:'vent',roofId:r.id,end:'y1',shape:'rect',w:.75,h:3,sill:14})
   }
   sel=null;changed();changedSel();setMode('3d');setTool('window');build3dMain();
   R3.userMoved=true;R3.controls.target.set(0,13,14);R3.persp.position.set(0,13,58);R3.controls.update();render3(true)`)
  const wallCount=await run('M.walls.length')
  const pos=await project(.15,15,14.464)
  await page.mouse.move(...pos)
  await pause()
  const draft=await run('T3.place?.window')
  assert.ok(draft,'window preview on a gable above the bump-out')
  assert.equal(await run('T3.place.li'),1,'use the window floor even though the garage roof bears on Level 1')
  assert.equal(draft.sill,2.5)
  assert.ok(Math.abs(await run('W(T3.place.window.wallId).a.x+T3.place.window.s'))<.001)
  await page.mouse.click(...pos)
  await pause()
  assert.deepEqual(await run("[sel.kind,curLv,M.openings.length,levelArr(0,'openings').length,levelArr(0,'walls').length]"),['opening',1,1,0,wallCount])
  assert.match(await page.locator('#insp .eye').innerText(),/Level 2/)
  assert.deepEqual(await run('schedule().wins[0].lvs'),['Level 2'])
  assert.deepEqual(await run('gablePlanPieces().map(p=>p.w.gable.end).sort()'),['y0','y1'],'draw both garage ends at the upstairs cut, even the one without a window')
  const checkGable=async()=>{
   await run('build3dMain()')
   const [sill,h,v]=await run(`(()=>{
    const g=gvGeo(levelArr(0,'gvents')[0],0),o=levelArr(1,'openings')[0]
    return [lvZ(1)+o.sill,o.h,[g.yb,g.bh]]
   })()`)
   const [tag,z]=await rayAt(0,sill+1)
   assert.equal(tag,'opening')
   assert.ok(z<14.2,'window is recessed')
   assert.equal((await rayAt(1.9,sill+1))[0],'gable')
   assert.ok(v[0]>sill+h+.9&&v[1]===3,'vent stays full size above the window')
   assert.equal((await rayAt(0,v[0]+1))[0],'gvent')
  }
  await checkGable()
  await page.locator('#ohead').fill("5'")
  await page.locator('#ohead').press('Enter')
  await pause()
  assert.equal(await run('lvZ(curLv)+M.openings[0].sill+M.openings[0].h'),16)
  await checkGable()
  await run('undo();undo();build3dMain()')
  assert.equal(await run('M.openings.length'),0)
  assert.equal((await rayAt(0,13))[0],'gable')
  await run('redo();redo();PID=newPID();saveNow();openProject(PID)')
  await checkGable()
  // The gable window stays upstairs even when the saved drawing is downstairs.
  await run('sel={kind:"opening",id:levelArr(1,"openings")[0].id};changedSel()')
  assert.equal(await run('curLv'),1)
  await page.locator('#oh').fill("4'")
  await page.locator('#oh').press('Enter')
  await pause()
  assert.deepEqual(await run('[M.openings[0].sill,M.openings[0].h]'),[1.5,4])
  await page.locator('#ow').fill("15'")
  await page.locator('#ow').press('Enter')
  await pause()
  assert.equal(await run('M.openings[0].w'),draft.w,'reject an edit that would run through the rake')
  await checkGable()
  // Saved by the old version with a sill measured from the garage floor.
  const original=await run('M.openings[0].id')
  await run(`{
   const o=M.openings.pop();o.sill+=lvZ(1);
   switchLevel(0);M.openings.push(o);saveNow();openProject(PID);build3dMain()
  }`)
  assert.deepEqual(await run("[M.openings.length,levelArr(1,'openings').map(o=>[o.id,o.sill])]"),[0,[[original,1.5]]])
  assert.equal(await run('gablePlanPieces().length'),0,'no duplicate on the garage floor')
  await checkGable()
  await run('selTag({kind:"opening",id:levelArr(1,"openings")[0].id})')
  assert.equal(await run('curLv'),1)
  await run('delSel();switchLevel(0);setTool("select");build3dMain()')
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevationViewKey(SV.md)'),null,{timeout:20000})
  await run("setTool('window')")
  const ep=await run('(()=>{const r=stage.getBoundingClientRect(),p=mkW2S([0,13.3]);return [p.x+r.left,p.y+r.top]})()')
  await page.mouse.move(...ep)
  await pause()
  assert.equal(await run('EV.place?.k'),'window')
  await page.mouse.click(...ep)
  await pause()
  assert.equal(await run('M.openings[0]?.wallId'),draft.wallId)
  assert.equal(await run('curLv'),1)
  await checkGable()
  // One front segment has its own height. The two eaves still sit at 12',
  // but the whole roof no longer shares one bearing height. The continuous
  // brick wall opposite the bump-out must still close both slopes and the peak.
  await run(`elevLeave();setMode('3d');setTool('select');sel=null;
   levelArr(0,'walls').find(w=>w.a.y===14&&w.b.y===14).ht=11.5;
   changed();changedSel();build3dMain()`)
  assert.equal(await run('!!roofBearing(M.roofs[0])'),false)
  for(const x of [-7,0,7]){
   await faces('y0',x,'wall',true,12)
   const [kind,z]=await rayAt(x,21-Math.abs(x),-1)
   assert.ok(kind==='wall'&&Math.abs(z+14.464)<.002,'rear brick reaches the rake at '+x)
  }
  // A first-hit test can miss a second face in exactly the same plane.
  // Check both eave returns, the stepped front walls and the bump-out infill.
  const joint=await run(`(()=>{
   const r=M.roofs[0],ws=levelArr(0,'walls'),V=THREE.Vector3
   const at=(x,y,z,dx,dz)=>{
    const ray=new THREE.Raycaster(new V(x+dx,y,z+dz),new V(-dx,0,-dz))
    const hits=ray.intersectObject(R3.group,true).filter(h=>h.object.isMesh&&Math.abs(h.distance-1)<.001)
    return [...new Set(hits.map(h=>h.object.userData.tag.kind))]
   }
   return [-1,1].map(s=>{
    const w=ws.find(w=>w.a.y===14&&w.b.y===14&&(w.a.x+w.b.x)*s>0)
    const front=h=>at(7*s,h,r.y1,0,1)
    return [at(r[s<0?'x0':'x1'],11.23,r.y1-.58,s,0),front(w.ht-.17),front(w.ht+.17)]
   }).concat([[at(0,11.25,r.y1,0,1),at(0,11.75,r.y1,0,1)]])
  })()`)
  const corner=[['wall'],['wall'],['gable']]
  assert.deepEqual(joint,[corner,corner,[['wall'],['gable']]],'one exterior finish at each raised wall joint')
  await checkGable()
  // The roof renders from Level 1, while the gable window belongs to Level 2.
  // Its shutters must be present on the exterior of the brick in both cases.
  await run(`switchLevel(0);addOpening('window',0,-14,3,{h:4,sill:3,shut:'board',shc:'#455652'});
   switchLevel(1);INK=false;LOOK='color';sel={kind:'opening',id:M.openings[0].id};changed();changedSel()`)
  await page.locator('#osh .sxb').click()
  await page.locator('#osh [data-v=louvered]').click()
  await pause()
  assert.equal(await page.locator('#insp [data-shc]').count(),0)
  const checkShutters=async()=>{
   await run('build3dMain()')
   const [half,y]=await run('(()=>{const o=levelArr(1,"openings")[0];return [o.w/2,lvZ(1)+o.sill+1]})()')
   for(const x of [-half-.08,half+.08]){
    const [kind,z]=await rayAt(x,y)
    assert.ok(kind==='opening'&&z>14.5,'gable shutter outside the brick at '+x)
   }
  }
  await checkShutters()
  await page.locator('#insp .prop-tabs button',{hasText:'Materials'}).click()
  const paint=page.locator('#insp [data-finish="project:shutters"]')
  assert.match(await paint.innerText(),/Mixed colors/)
  await paint.click()
  await page.locator('#ex-hex').fill('#567067')
  await page.waitForFunction(()=>window.check("R3.m.shutter.color.clone().convertLinearToSRGB().getHexString()==='567067'"))
  await page.keyboard.press('Escape')
  const savedColors=()=>run("[levelArr(0,'openings')[0].shc||null,M.exteriorMaterials?.shutters?.color||null]")
  assert.deepEqual(await savedColors(),['#455652',null])
  await page.locator('#insp .ex-palette').click()
  await page.locator('dialog [data-finish="project:shutters"]').click()
  await page.locator('#ex-hex').fill('#567067')
  await page.locator('[aria-label="Close materials"]').click()
  assert.deepEqual(await savedColors(),[null,'#567067'])
  await run('undo()')
  assert.deepEqual(await savedColors(),['#455652',null])
  await run('redo();saveNow();openProject(PID);switchLevel(0);setMode("3d")')
  await checkShutters()
  assert.deepEqual(await run(`(()=>{
   const ids=new Set()
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.base===R3.m.shutter)ids.add(m.userData.tag.id)})
   return [R3.m.shutter.color.clone().convertLinearToSRGB().getHexString(),ids.size,levelArr(0,'openings')[0].shut,levelArr(1,'openings')[0].shut]
  })()`),['567067',2,'board','louvered'])
  // A roof drawn at the original lap siding face stays put when the
  // veneer gets thicker. The generated window gable follows the brick.
  const originalEdge=await run('M.roofs[0].y1')
  await run('M.roofs[0].y1=14+wtThick(WT("wt-lap"))/2;changed();build3dMain()')
  const brickEdge=await run('14+wtThick(WT("wt-brick"))/2')
  for(const h of [11.25,13.1]){
   const [kind,z]=await rayAt(7,h)
   assert.equal(kind,h<12?'wall':'gable')
   assert.ok(Math.abs(z-brickEdge)<.001,'gable follows thicker veneer at '+h)
  }
  await run('M.roofs[0].y1='+originalEdge)
  // Change wall construction without redrawing the roof. Its extra inch
  // at the eaves is overhang, even with a thicker gable above the bay.
  await run(`for(const w of M.walls)if(w.type==='wt-brick')w.type='wt-brick4';
   M.roofs[0].gableTypes={y1:'wt-brick'};ensureTypes();changed();build3dMain()`)
  const [projection,edge]=await run('[M.roofs[0].y1,14+wtThick(WT("wt-brick4"))/2]')
  assert.ok(Math.abs(projection-edge-1/12)<.001)
  for(const h of [11.25,13.1]){
   const [kind,z]=await rayAt(7,h)
   assert.equal(kind,h<12?'wall':'gable')
   assert.ok(Math.abs(z-edge)<.001,'gable stays flush with the thinner veneer')
  }
  assert.deepEqual(await run(`[-1,1].map(s=>{
   // Start underneath the roof overhang, just outside the original brick.
   const ray=new THREE.Raycaster(new THREE.Vector3(s*10.65,11.2,13.9),new THREE.Vector3(-s,0,0))
   return ray.intersectObject(R3.group,true).find(h=>h.object.isMesh)?.object.userData.tag.kind
  })`),['wall','wall'])
  await run('switchLevel(1)')
  await run('sel={kind:"roof",id:M.roofs[0].id};delSel()')
  assert.equal(await run('M.openings.length'),0,'deleting the roof removes its hosted windows')
  // Two joined roofs over an upstairs partition. The interior wall stays
  // selectable, but it cannot replace the siding exposed above the wing.
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;M.wallH=10;ensureTypes();
   {
    const t=wtThick(WT('wt-lap')),h=t/2;
    addRoom(-24,-16,33.5,25,'House',t);
    addRoom(9.5,-9,22.5,18,'Wing',t);
    // The downstairs rooms are open to one another at this junction.
    M.walls.find(w=>w.a.x===9.5&&w.b.x===9.5).b.y=-9;
    for(const w of M.walls)w.type='wt-lap';
    stashActive();LVL().push({name:'Level 2',z:11,h:3,stk:3,walls:[],openings:[],rooms:[],cabs:[]});
    const main=Object.assign(addRoofRect(-24-h,-16-h,9.5+h,9+h,'gable'),{onLv:1,pitch:12,ridge:'x'});
    Object.assign(addRoofRect(9.5,-9-h,32+h,9+h,'gable'),{onLv:0,pitch:12,ridge:'x',join:main.id});
    switchLevel(1);
    addWallSeg({x:-24,y:-16},{x:-24,y:9},t,'wt-lap');
    addWallSeg({x:9.5,y:-9},{x:9.5,y:9},.375,'wt-int4');
    addWallSeg({x:9.5,y:-3},{x:32,y:-3},.375,'wt-int4');
    setTool('select');changed();fit();draw();build3dMain()
   }`)
  const outside=()=>run(`(()=>{
   R3.group.updateMatrixWorld(true);
   const ray=new THREE.Raycaster(new THREE.Vector3(14,20,-6),new THREE.Vector3(-1,0,0));
   const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag);
   return [hit?.object.userData.tag.kind,hit?.point.x]
  })()`)
  assert.deepEqual(await outside(),['gable',9.796875])
  assert.equal(await run("gableSupport(M.roofs[0],roofBase(M.roofs[0]),'x1').cover.length"),0)
  assert.equal(await run('gableAttached(M.walls[1],1)'),false)
  const cuts=await run("gablePlanPieces().map(p=>[p.w.a.x,p.w.a.y,p.w.b.y])")
  assert.equal(cuts.length,2,'no duplicate over the real upper exterior wall')
  assert.deepEqual(cuts.find(p=>p[0]===9.5).slice(2),[-9],'stop at the active partition')
  const wingCut=cuts.find(p=>p[0]===32)
  assert.ok(wingCut&&wingCut[1]>-9&&wingCut[1]<-3&&wingCut[2]>3&&wingCut[2]<9,'dark cut ends at both slopes')
  const onPlan=(x,y)=>run(`(()=>{const p=toS({x:${x},y:${y}}),r=stage.getBoundingClientRect();return [p.x+r.left,p.y+r.top]})()`)
  await page.mouse.click(...await onPlan(9.5,0))
  assert.equal(await run('sel?.id===M.walls[1].id'),true)
  const gablePoint=await onPlan(32,0)
  await page.mouse.click(...gablePoint)
  assert.deepEqual(await run('[sel?.kind,curLv]'),['gable',1])
  await run("setTool('window')")
  await page.mouse.move(...gablePoint)
  await page.mouse.click(...gablePoint)
  assert.equal(await run("M.openings[0]?.wallId==='gable:'+M.roofs[1].id+'|x1'"),true)
  await run("undo();sel=null;M.walls[1].a.y=-16;changed();build3dMain()")
  assert.deepEqual(await outside(),['gable',9.796875],'full-width interior wall cannot suppress the generated end')
  await run(`levelArr(0,'walls').find(w=>w.a.x===9.5&&w.b.x===9.5).b.y=9;
   changed();build3dMain()`)
  assert.deepEqual(await outside(),['gable',9.796875],'a continuous wall below stops where the upper gable begins')
  assert.equal(await run(`(()=>{
   const ray=new THREE.Raycaster(new THREE.Vector3(14,20,-6),new THREE.Vector3(-1,0,0));
   return ray.intersectObject(R3.group,true).some(h=>h.object.isMesh&&h.object.userData.tag?.kind==='wall'&&Math.abs(h.point.x-9.796875)<.001)
  })()`),false,'one exterior skin at the junction')
  assert.deepEqual(errors,[])
  // A manually drawn eave wall meets a generated gable above a short return.
  assert.deepEqual(await run(`(()=>{
   const t=wtThick(WT('wt-lap')),w={type:'wt-lap',t,id:'upper',a:{x:12,y:9},b:{x:32,y:9}};
   const foot={...w,id:'foot',a:{x:29,y:9}},turn={...w,id:'turn',a:{x:32,y:-16}};
   const layout=wallJoins([w]),corner=(walls,gables)=>stackedGableJoins(layout,[w],walls,gables)[w.id][1];
   const end=corner([foot,turn],gableEndPlanes());
   return [end.k,Math.max(end.L.x,end.R.x),corner([turn],gableEndPlanes()).k,corner([foot,turn],[]).k,w.b.x]
  })()`),['miter',32.296875,'free','free',32])
  // A setback can land partway along the gable wall below. Use only
  // the rising portion for the miter. An ordinary tee stays untouched.
  assert.deepEqual(await run(`(()=>{
   const t=wtThick(WT('wt-lap')),h=t/2;
   const lower={id:'lower',type:'wt-lap',t,a:{x:32,y:-10},b:{x:32,y:10}};
   const g={ax:'x',v:32+h,lo:-9-h,hi:9+h};
   const corner=(y,turn=lower)=>{
    const w={...lower,id:'upper',a:{x:10,y},b:{x:32,y}};
    const e=stackedGableJoins(wallJoins([w]),[w],[turn],[g])[w.id][1];
    return e.k==='free'?null:e.L.x>e.R.x?e.L:e.R
   };
   return [corner(-9),corner(9,{...lower,a:lower.b,b:lower.a}),corner(0),
    corner(-9,{...lower,topFixed:true}),lower.a.y]
  })()`),[{x:32.296875,y:-9.296875},{x:32.296875,y:9.296875},null,null,-10])
  // A joined gable meets the upper wall. Its ground-floor side wall
  // must not grow up to the overhang and cover the upper gable's corner.
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;M.wallH=10;ensureTypes();
   {
    const t=wtThick(WT('wt-lap')),h=t/2;
    addRoom(10,-10,22,19,'Wing',t);
    for(const w of M.walls)w.type='wt-lap';
    addWallSeg({x:32,y:-29.5},{x:32,y:-10},t,'wt-lap');
    stashActive();LVL().push({name:'Level 2',z:11,h:4,stk:3,walls:[],openings:[],rooms:[],cabs:[]});
    const host=Object.assign(addRoofRect(10-h,-10-h,32+h,9+h,'gable'),{onLv:1,pitch:12,ridge:'x',ov:1});
    Object.assign(addRoofRect(16-h,-29.5-h,32+h,-10-h,'gable'),{onLv:0,pitch:10,ridge:'y',join:host.id});
    switchLevel(1);addWallSeg({x:10,y:-10},{x:32,y:-10},t,'wt-lap');
    switchLevel(0);changed();setMode('3d');build3dMain()
   }`)
  assert.deepEqual(await run(`(()=>{
   R3.group.updateMatrixWorld(true);
   const id=M.walls.find(w=>w.a.y===-29.5).id;
   return [8,14].map(z=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(34,z,-10.5),new THREE.Vector3(-1,0,0))
    return ray.intersectObject(R3.group,true).some(h=>h.object.isMesh&&h.object.userData.tag?.id===id)
   })
  })()`),[true,false])
  // Both slopes reach the siding under the host overhang. Only the
  // high part at the ridge continues past the wall into the valley.
  assert.deepEqual(await run(`(()=>{
   const r=M.roofs[1],covered=(x,dy)=>roofUnder(x,r.y1+dy,0,[r],false,0)!=null;
   return [covered(17,-.01),covered(31,-.01),covered(31,.1),covered(24,.1)]
  })()`),[true,true,false,true])
  // A shuttered window creates a solid gable extrusion. Its end cap
  // must not cover the siding on the mitered upper eave wall.
  assert.deepEqual(await run(`(()=>{
   const r=M.roofs[0],id=r.id+'|x1',wall=levelArr(1,'walls')[0];
   const ops=levelArr(1,'openings');
   ops.push({id:'gable-test',type:'window',style:'casement',wallId:'gable:'+id,
    s:9,w:2,h:4.5,sill:2,side:1,hinge:0,gx:2,gy:3,shut:'board'});
   build3dMain();R3.group.updateMatrixWorld(true);
   const faces=(x,y,dx,dy)=>new THREE.Raycaster(new THREE.Vector3(x,13,y),
    new THREE.Vector3(dx,0,dy)).intersectObject(R3.group,true)
    .filter(h=>h.object.isMesh&&Math.abs(h.distance-(1-wall.t/2))<.001)
    .map(h=>h.object.userData.tag?.id).filter(k=>k===id||k===wall.id)
    .map(k=>k===id?'gable':'wall');
   const result=[faces(32.1,-11,0,1),faces(33,-10.1,-1,0)];
   ops.pop();build3dMain();return result
  })()`),[['wall'],['gable']])
  // Detaching restores the exposed end only when the upper wall no
  // longer covers it. The end at the far side remains a normal gable.
  assert.deepEqual(await run(`(()=>{
   const r=M.roofs[1];sel={kind:'roof',id:r.id};renderInsp();$('#unjoin').click();
   const B=roofBase(r),ends=gableEndPlanes().filter(e=>e.r===r).map(e=>e.k);
   const away=roofBase({...r,y1:r.y1-2});
   return [r.join,B.wsides,B.E.y1===r.y1,ends,away.wsides]
  })()`),[null,['y1'],true,['y0'],[]])
  // Step the lower gable out past an adjoining wing. The upper returns
  // meet the generated window wall even without an explicit upper host.
  await run(`const t=M.walls[0].t;
   switchLevel(1);addWallSeg({x:10,y:9},{x:32,y:9},t,'wt-lap');
   M.openings.push({id:'end-test',type:'window',style:'casement',wallId:'gable:'+M.roofs[0].id+'|x1',
    s:9,w:2,h:4.5,sill:2,side:1,hinge:0,gx:2,gy:3,shut:'board'});
   switchLevel(0);changed();
   const end=M.walls.find(w=>w.a.x===32&&w.b.x===32&&w.b.y===9);
   const before=snapshot();if(!moveSeg(end.id,-2))throw Error('Cannot step out gable');commit(before)`)
  const returnEnds=()=>run("levelArr(1,'walls').map(w=>w.b.x)")
  assert.deepEqual(await returnEnds(),[34,34])
  // Once the upper wall spans the full overhang it becomes a clip plane.
  // Keep the valley above that wall, including in the rendered mesh.
  const joinedWing=()=>run(`(()=>{
   build3dMain();R3.group.updateMatrixWorld(true);
   const r=M.roofs[1],y=r.y1;
   const hit=(x,dy)=>new THREE.Raycaster(new THREE.Vector3(x,35,y+dy),
    new THREE.Vector3(0,-1,0)).intersectObject(R3.group,true)
    .find(h=>h.object.isMesh&&h.object.userData.tag?.kind==='roof')?.object.userData.tag.id===r.id;
   return [hit(24.1,-.1),hit(24.1,.1),hit(24.1,1),hit(31,.1)]
  })()`)
  assert.deepEqual(await joinedWing(),[true,false,false,false])
  await run("addJoin(M.roofs[1],M.roofs[0]);changed()")
  assert.deepEqual(await joinedWing(),[true,true,true,false])
  // A valley against the wall keeps its ridge without extending the
  // entire upper wall to an unrelated higher roof at the other end.
  assert.equal(await run(`(()=>{
   const wall=levelArr(1,'walls')[0];
   return roofClipDs(M.roofs[1]).some(d=>d.valleyWall===wall.id&&!d.passageWall)
  })()`),true)
  await run("levelArr(1,'walls')[0].b.x=32;LVL()[1].stk=3;changed()")
  assert.deepEqual(await returnEnds(),[32,34])
  await run("levelArr(1,'walls')[1].b.x=32;LVL()[1].stk=3;changed();build3dMain()")
  assert.deepEqual(await returnEnds(),[34,34])
  assert.deepEqual(await joinedWing(),[true,true,true,false])
  assert.deepEqual(await run(`(()=>{
   R3.group.updateMatrixWorld(true);
   const side=levelArr(1,'walls')[0],end=M.roofs[0].id+'|x1';
   const face=(x,y,dx,dy)=>new THREE.Raycaster(new THREE.Vector3(x,13,y),
    new THREE.Vector3(dx,0,dy)).intersectObject(R3.group,true)
    .filter(h=>h.object.isMesh&&Math.abs(h.distance-(1-side.t/2))<.001)
    .map(h=>h.object.userData.tag?.id===side.id?'side':h.object.userData.tag?.id===end?'end':'other');
   return [face(34.1,-11,0,1),face(35,-10.1,-1,0),face(32,-11,0,1)]
  })()`),[['side'],['end'],['side']])
  // A lower rear plate should leave the opposite plane and ridge in place.
  await run(`setMode('plan');M=blankModel();curLv=0;ensureTypes();addRoom(-12,-8,24,16,'Wing');addLevel();
   const wing=addRoofRect(-12,-8,12,8,'gable');
   Object.assign(wing,{onLv:1,ridge:'x',pitch:8});
   sel={kind:'roof',id:wing.id};changed();renderInsp()`)
  const heights=()=>run(`(()=>{
   const r=RF(sel.id),B=roofBase(r);
   return [-8,0,8].map(y=>gableTop(r,B,y)-r.th)
  })()`)
  const initialPlates=await heights()
  await page.getByText('Details',{exact:true}).last().click()
  await page.locator('#rplate-y0').selectOption('0')
  const lowered=await heights()
  assert.equal(lowered[0],await run('lvZ(0)+lvH(0)'))
  assert.deepEqual(lowered.slice(1),initialPlates.slice(1))
  await page.locator('#rplate-y0').selectOption('')
  assert.deepEqual(await heights(),initialPlates)
  // Pull one bearing wall back to the start of a bay. Its plate continues
  // across the opening even when only three feet of wall remain.
  await run(`M=blankModel();curLv=0;ensureTypes();M.wallH=10;
   addRoom(-12,-8,24,16,'Garage',.6);
   for(const w of M.walls)w.type='wt-lap';
   for(const w of M.walls.slice(0,2))w.ht=12;
   const garageRoof=Object.assign(addRoofRect(-12,-8,12,8,'gable'),{ridge:'x',pitch:10,onLv:0,on:M.walls.slice(0,2).map(w=>w.id)});
   sel={kind:'roof',id:garageRoof.id};changed();renderInsp()`)
  const garagePlates=await heights()
  assert.equal(garagePlates[2],12)
  await run('M.walls[1].b.x=-9;changed();renderInsp()')
  assert.deepEqual(await heights(),garagePlates)
  if(!await page.locator('#rheight-y1').isVisible())await page.getByText('Details',{exact:true}).last().click()
  await page.locator('#rheight-y1').fill("11'")
  await page.locator('#rheight-y1').press('Enter')
  assert.equal((await heights())[2],11)
  await run('M.walls[1].ht=13;changed();renderInsp()')
  assert.equal((await heights())[2],11)
  await page.locator('#rfollow-y1').check()
  assert.equal((await heights())[2],13)
  await run("sel={kind:'wall',id:M.walls[1].id};delSel();sel={kind:'roof',id:M.roofs[0].id}")
  assert.equal((await heights())[2],13)
  // One offset moves the entire roof, even without a second level.
  await run(`M=blankModel();curLv=0;ensureTypes();M.wallH=10;addRoom(-12,-8,24,16,'Garage');
   Object.assign(addRoofRect(-12,-8,12,8,'gable'),{ridge:'x',pitch:10,onLv:0});
   changed();sel={kind:'roof',id:M.roofs[0].id};changedSel();renderInsp()`)
  await page.locator('#insp .prop-tabs').getByText('Design',{exact:true}).click()
  const setOffset=async inches=>{
   await page.fill('#bearingOffset',String(inches))
   await page.press('#bearingOffset','Enter')
  }
  const surface=()=>run('roofFacesRaw(M.roofs[0]).faces.flat().map(p=>Math.round(p[2]*1200))')
  for(const type of ['gable','hip','shed']){
   await run(`M.roofs[0].type='${type}';changed();renderInsp()`)
   const initial=await surface()
   assert.ok(initial.length)
   await setOffset(14)
   assert.deepEqual(await surface(),initial.map(z=>z+1400))
   await run('stashActive();M=JSON.parse(snapshot());changed();build3dMain();renderInsp()')
   assert.deepEqual(await surface(),initial.map(z=>z+1400))
   await setOffset(0)
   assert.deepEqual(await surface(),initial)
  }
  // Old floor links retain their elevations until explicitly edited.
  await run("M.roofs[0].type='gable';changed();addLevel();setFloorPlate(M.roofs[0],'y1',{level:1,inches:1.5});sel=null;changed();renderInsp()")
  const bearings=()=>run(`(()=>{const r=M.roofs[0];return [lvZ(1),...['y0','y1'].map(s=>RPL(r)+plateOff(r,s))].map(z=>Math.round(z*1200)/100)})()`)
  assert.deepEqual(await bearings(),[132.5,120,134])
  await page.fill('#deckIn','14.75')
  await page.press('#deckIn','Enter')
  assert.deepEqual(await bearings(),[134.75,120,136.25])
  await run('undo()')
  assert.deepEqual(await bearings(),[132.5,120,134])
  await page.fill('#deckIn','200')
  await page.press('#deckIn','Enter')
  assert.deepEqual(await bearings(),[132.5,120,134],'reject a depth that pushes the ridge off the roof')
  await run('deleteTopLevel(1,false)')
  assert.equal(await run('M.roofs[0].floorPlates'),undefined)
  assert.equal(await run('Math.round(M.roofs[0].plateHeights.y1*12)'),134)
  await run("sel={kind:'roof',id:M.roofs[0].id};changedSel();renderInsp()")
  const field=page.locator('#bearingOffset')
  assert.equal(await field.getAttribute('placeholder'),'0″ / 14″')
  await run("setPlateHeight(M.roofs[0],'y0',134/12);changed();renderInsp()")
  assert.equal(await field.inputValue(),'14')
  await run(`addLevel();for(const s of ['y0','y1'])setFloorPlate(M.roofs[0],s,{level:1,inches:1.5});
   stashActive();M=JSON.parse(snapshot());sel={kind:'roof',id:M.roofs[0].id};changed();renderInsp()`)
  assert.equal(await field.inputValue(),'14')
  assert.deepEqual(await bearings(),[132.5,134,134])
  assert.ok(await page.locator('#bearingNote').evaluate(el=>{
   const next=el.nextElementSibling
   return next.getBoundingClientRect().top-el.getBoundingClientRect().bottom>=12
  }),'bearing note needs space before the next control')
  await setOffset(16)
  assert.deepEqual(await bearings(),[132.5,136,136])
  await run('undo()')
  assert.equal(await run('M.roofs[0].floorPlates.y0.level'),1)
  assert.deepEqual(await bearings(),[132.5,134,134])
  assert.deepEqual(errors,[])
  console.log('3D gable windows and vents, roof clearance, split wall finishes, masonry alignment, normals and independent plates passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
