const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1040},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});if(!localStorage.getItem('houseStudio.v1'))localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/')
 const run=f=>page.evaluate(f=>window.check(f),f)
 page.setDefaultTimeout(8000)
 await run(`setMode('plan');window.roomTest=M.rooms.find(r=>r.name==='KITCHEN')||M.rooms.find(r=>!r.porch);
 sel={kind:'room',id:roomTest.id};renderInsp();window.beforeCam=R3.persp;window.oldLook=LOOK`)
 assert.equal(await page.locator('#viewRoom').evaluate(el=>getComputedStyle(el).borderRadius),'8px')
 await page.click('#viewRoom')
 await page.waitForTimeout(700)
 fs.mkdirSync('tests/out',{recursive:true})
 await page.screenshot({path:'tests/out/room-view.png'})
 assert.ok(await run('inRm(roomTest,R3.persp.position.x,R3.persp.position.z)&&R3.persp.position.y>4'))
 assert.ok(await run("whole3D()&&R3.persp===beforeCam&&LOOK===oldLook&&R3.controls.enabled&&$('#view > #gl')!==null"))
 assert.ok(await run(`(()=>{const cam=R3.persp;
  const sight=new THREE.Raycaster(cam.position,cam.getWorldDirection(new THREE.Vector3()),0,1);
  return !sight.intersectObjects(MESHES(R3.group),false).length})()`),'Camera should start clear of cabinetry')
 const yaw=await run('R3.persp.rotation.y')
 await page.mouse.move(600,450);await page.mouse.down();await page.mouse.move(810,490);await page.mouse.up()
 assert.notEqual(await run('R3.persp.rotation.y'),yaw)
 const distance=await run('window.startPos=R3.persp.position.clone();R3.controls.getDistance()')
 await page.mouse.wheel(0,-200)
 await page.waitForFunction(()=>window.check('R3.persp.position.distanceTo(startPos)>2'))
 assert.ok(Math.abs(await run('R3.controls.getDistance()')-distance)<.001)
 await page.mouse.wheel(0,200)
 await page.waitForFunction(()=>window.check('R3.persp.position.distanceTo(startPos)<.01'))
 await page.mouse.down({button:'right'});await page.mouse.move(930,490);await page.mouse.up({button:'right'})
 assert.ok(await run('R3.persp.position.distanceTo(startPos)>1'))
 await run('window.eye=R3.persp.position.clone();window.builds=BUILDN')
 await page.keyboard.down('w')
 await page.waitForFunction(()=>window.check('R3.persp.position.distanceTo(eye)>2'))
 await page.keyboard.up('w')
 assert.ok(await run('Math.abs(R3.persp.position.y-eye.y)<.001&&BUILDN===builds'))
 await page.keyboard.down('e')
 await page.waitForFunction(()=>window.check('R3.persp.position.y>eye.y+.3'))
 await page.keyboard.up('e')
 await page.click('#zoom3 [aria-label="Fit model"]')
 assert.ok(await run('!R3.roomCamera&&R3.persp.fov===32&&R3.persp.near===.5'))
 if(await run('LVL().length>1')){
  await run(`setMode('plan');bindLevel(1);
   const upstairs=M.rooms.find(r=>!r.porch)||addRoom(-33,6,13,22,'Bonus room');
   sel={kind:'room',id:upstairs.id};renderInsp()`)
  await page.click('#viewRoom')
  assert.ok(await run('Math.abs(R3.persp.position.y-lvZ(1)-5.25)<.001'))
  await page.click('#lookbtn')
  await page.waitForTimeout(600)
  await page.screenshot({path:'tests/out/room-upstairs.png'})
  await page.click('#pb [data-k="lv:1"]')
  assert.ok(await run('curLv===1&&!R3.roomCamera&&hidden3d()'))
 }
 // Default drywall closes a new room without covering stairs or vaults.
 const ceilings=await run(`(()=>{
  setMode('plan');M=blankModel();curLv=0;M.wallH=9;ensureTypes();
  const normal=addRoom(0,0,20,20,'Flat'),vault=addRoom(20,0,10,20,'Vault');
  vault.ceil='vault';STAIRS().push({id:'st',lv:0,x:8,y:16,w:3,dir:'n',shape:'straight'});
  LOOK='color';INK=false;R3STALE=true;setMode('3d');
  const hits=(x,z)=>new THREE.Raycaster(new THREE.Vector3(x,1,z),new THREE.Vector3(0,1,0))
   .intersectObjects(MESHES(R3.group),false).filter(h=>h.object.userData.ceiling);
  const flat=hits(3,5)[0];R3.persp.position.set(3,5,5);
  return [flat?.object.userData.tag.id===normal.id,Math.round(flat?.point.y),hits(8,14).length,hits(23,5).length,!!indoorView()]
 })()`)
 assert.deepEqual(ceilings,[true,9,0,0,true])
 // Decorative ceiling members stay against the ceiling and out of the vaulted room.
 const details=await run(`(()=>{
  const room=M.rooms[0],original=room.ceilF;
  try{
   return ['drywall','beams','coffered','tray'].map(finish=>{
    room.ceilF=finish;
    let owner,count=0,valid=true;
    buildRoomFinishes({M,LI:0,LVZ:0,H:9,H0:9,m:MAT.color,roomTrim:()=>MAT.color.frame,
     paintSpans:new Map(),tag:t=>{owner=t},add:(g,mat,x,y,z)=>{
      if(g.isBoxGeometry||g.type==='BoxGeometry'){
       count++;
       valid&&=owner.id===room.id&&Math.abs(y+g.parameters.height/2-9)<1e-6
      }
      g.dispose();
      return {userData:{}}
     }});
    return [count,valid,owner]
   })
  }finally{room.ceilF=original}
 })()`)
 assert.deepEqual(details,[0,3,10,4].map(count=>[count,true,null]))
 // Check the two finished wall depths and frame setbacks in the sample house.
 const windows=await run(`(()=>{
  M.trim={casing:'flat',cw:3.5};
  return [['wt-lap',1],['wt-brick',1],['wt-lap',0],['wt-brick',1,'lap'],['wt-brick',1,'stone']].map(([id,sill,finish])=>{
   const ty={...WT(id)},parts=[];
   if(finish)ty.finish={kind:finish};
   const E=wtThick(ty)/2;
   windowInterior((...p)=>parts.push(p),null,0,4,sill,8,E,windowFrameCenter(E,ty));
   return parts
  })
 })()`)
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} should equal ${b}`)
 assert.deepEqual(windows[1],windows[3],'finish override must leave the frame in place')
 assert.deepEqual(windows[1],windows[4],'stone must leave the frame in place')
 for(const [parts,width,depth] of [[windows[0],7.125,3.5],[windows[1],11.125,3.5]]){
  for(const p of parts.slice(0,4)){
   near(p[6]-p[5]/2,-width/24)
   near(p[6]+p[5]/2,-width/24+depth/12)
  }
  const [left,right,head,sill,lcase,rcase,top,stool,apron]=parts
  for(const p of [lcase,rcase,top,stool,apron])near(p[6]+p[5]/2,-width/24)
  near(left[1]-lcase[1],3/16/12)
  near(rcase[0]-right[0],3/16/12)
  near(top[2]-head[2],3/16/12)
  near(stool[3],sill[3]);near(lcase[2],stool[3]);near(apron[3],stool[2])
 }
 assert.equal(windows[2].length,7,'floor-height window should omit projecting stool and apron')
 assert.ok(windows[2].every(p=>p[2]>=0))
 await run(`setMode('plan');M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   addRoom(-12,-6,12,12,'West');addRoom(0,-6,12,12,'East');
   window.partition=M.walls.find(w=>w.a.x===0&&w.b.x===0);
   partition.type='wt-int4';ensureTypes();
   addOpening('door',-6,-6,3);addOpening('opening',0,0,4);addOpening('door',6,-6,3,{h:7});
   sel={kind:'room',id:M.rooms[0].id};changed();renderInsp()`)
 assert.deepEqual(await run('M.openings.map(o=>o.h)'),[8,8,7])
 assert.deepEqual(await run(`[newHead('door',null,8),newHead('opening',null,9),newHead('door',{fam:'garage',h:9},10)]`),[80/12,7,9])
 await page.locator('#insp .prop-tabs').getByText('Materials').click()
 await page.locator('.paint-choice input[aria-label="Wall paint"]').fill('#975632')
 await page.locator('.paint-choice input[aria-label="Trim color"]').fill('#558844')
 await run("sel={kind:'wall',id:partition.id};renderInsp()")
 await page.locator('#insp .prop-tabs').getByText('Materials').click()
 await page.locator('.paint-choice input[aria-label="West"]').fill('#335599')
 const faces=await run(`(()=>{
  sel=null;LOOK='color';INK=false;R3STALE=true;setMode('3d');build3dMain();
  const meshes=MESHES(R3.group);R3.group.updateMatrixWorld(true);
  function hit(x,y,z,dir){
   const h=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dir,0,0)).intersectObjects(meshes,false)[0];
   const mat=h.object.userData.base;
   const face=Array.isArray(mat)?mat[h.face.materialIndex]:mat;
   return ['#975632','#558844','#335599'].find(k=>finishTex({kind:'paint',color:k},false)===face)||'other'
  }
  return [hit(-4,4,4,1),hit(4,4,4,-1),hit(-4,4,4,-1),hit(-4,4,2.1,1),hit(4,4,2.1,-1)]
 })()`)
 assert.deepEqual(faces,['#335599','other','#975632','#558844','other'])
 await run("setMode('plan');sel={kind:'room',id:M.rooms[0].id};renderInsp()")
 await page.locator('#insp .prop-tabs').getByText('Materials').click()
 await page.click('#room-trim')
 await page.click('[data-profile="base"][data-value="kb232"]')
 await page.fill('#trim-bh','7 1/4')
 await page.fill('#trim-bt','1')
 await page.fill('#trim-cw','4.5')
 await page.fill('#trim-ct','1')
 await page.click('[data-profile="crown"][data-value="kb345"]')
 await page.fill('#trim-cp','4')
 await page.click('.trim-settings .ex-apply')
 const trimValues="M.rooms.map(r=>{const t=TRIM(r);return [t.base,t.bh,t.bt,t.cw,t.ct,t.crown,t.cp]})"
 assert.deepEqual(await run(trimValues),[['kb232',7.25,1,4.5,1,'kb345',4],['kb223',5.5,.75,3.5,.75,'none',3.75]])
 await page.click('[aria-label="Close trim"]')
 await page.click('#rtrimall')
 await page.fill('#trim-bh','6')
 await page.click('.trim-settings .ex-apply')
 assert.deepEqual(await run('M.rooms.map(r=>TRIM(r).bh)'),[7.25,6])
 assert.equal(await page.locator('.trim-stock button').count(),18)
 await page.fill('#trim-bh','8')
 assert.equal(await run('TRIM().bh'),6)
 await page.click('.trim-settings .ex-apply')
 assert.equal(await run('TRIM().bh'),8)
 await page.fill('#trim-bh','6')
 await page.click('.trim-settings .ex-apply')
 await page.click('[aria-label="Close trim"]')
 await page.click('#room-trim')
 await page.locator('.trim-settings section').first().getByText('Use house').click()
 await page.click('.trim-settings .ex-apply')
 assert.deepEqual((await run(trimValues))[0],['kb223',6,.75,4.5,1,'kb345',4])
 for(const id of ['kb217','kb145','kb340'])await page.click('[data-value="'+id+'"]')
 await page.click('.trim-settings .ex-apply')
 assert.deepEqual((await run(trimValues))[0],['kb217',7.5,.875,3.5,1.0625,'kb340',2.625])
 assert.deepEqual(await run('[TRIM(M.rooms[0]).ch,TRIM(M.rooms[0]).casing]'),[2.5,'kb145'])
 await page.click('[aria-label="Close trim"]')
 await run(`sel=null;M=blankModel();curLv=0;ensureTypes();addRoom(-5,-5,10,10,'Bath');
  M.fix=['toilet','vanity','tub'].map((kind,i)=>({...FIXDEF[kind],kind,id:'fixture'+i,x:0,y:3-i*3,rot:0}));
  LOOK='color';INK=false;changed();visitRoom(M.rooms[0])`)
 await page.waitForFunction(()=>window.check('roomSpec.hsRoomReady.value&&!R3.refine'))
 assert.ok(await run(`M.fix.every(f=>MESHES(R3.group).some(o=>o.userData.tag?.id===f.id&&o.userData.base?.userData?.polish))`))
 assert.ok(await run(`floorMat('pearl').roughness<floorMat('limestone').roughness&&
  countertopMaterial('quartz',MAT.color).roughness<countertopMaterial('concrete',MAT.color).roughness`))
 assert.ok(await run(`(()=>{const z=indoorView(),probe=roomSpec.hsRoomMap.value;
  R3.persp.position.x+=.1;render3(true);
  return !updateRoomProbe(z,true)&&probe===roomSpec.hsRoomMap.value&&roomSpec.hsRoomReady.value&&
   R3.renderer.getContext().getError()===0})()`))
 // Inspecting an upstairs room must reuse the joined faces from the floor plan.
 assert.equal(await run(`(()=>{
  setMode('plan');sel=null;M=blankModel();curLv=0;ensureTypes();
  addRoom(-10,-12,20,24,'Garage');
  const roof=addRoofRect(-10,-12,10,12,'gable');
  Object.assign(roof,{onLv:0,ridge:'y',pitch:12});
  addLevel();addRoom(-4,-6,8,12,'Bonus');
  sel={kind:'room',id:M.rooms.find(r=>r.name==='Bonus').id};
  withPlanRoofs(()=>M.roofs.forEach(r=>roofFaces(r)));
  const original=joinedRoofFaces;
  let builds=0;
  try{
   joinedRoofFaces=r=>{builds++;return original(r)};
   renderInsp();
   return curLv===1&&M.roofs.some(r=>!r.onLv)&&!!$('#rname')&&builds===0
  }finally{joinedRoofFaces=original}
 })()`),true,'room inspector rebuilt the plan roof geometry')
 assert.deepEqual(errors,[])
 console.log('Room view passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
