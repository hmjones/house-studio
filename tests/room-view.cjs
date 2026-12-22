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
  if(/^\/(vendor\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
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
 const distance=await run('R3.controls.getDistance()')
 await page.mouse.wheel(0,-200)
 await page.waitForFunction(d=>window.check('R3.controls.getDistance()')<d,distance)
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
 assert.deepEqual(errors,[])
 console.log('Room view passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
