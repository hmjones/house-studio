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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-15,-8,30,16,'Living');
   addOpening('window',-9,8,5,{h:5.5,sill:2.25,style:'casement',ux:2,uy:2,uhs:[1.5,4],ugy:[2,4],gx:2,shut:'louvered',shc:'#455652'});
   addWallSeg({x:0,y:-5},{x:4,y:-5},.5,'wt-lap');
   sel=null;changed();fit();setTool('select');changedSel()`)
  await pause()
  const plan=(x,y)=>run(`(()=>{const r=svg.getBoundingClientRect(),p=toS({x:${x},y:${y}});return [r.left+p.x,r.top+p.y]})()`)
  const click=async p=>{await page.mouse.move(...p);await pause();await page.mouse.click(...p);await pause()}
  const windows=()=>run("M.openings.filter(o=>o.type==='window')")
  const [source]=await windows(),defaults=await run('TOPT.win')
  const settings=({id,wallId,s,...rest})=>rest
  const check=async n=>{
   const all=await windows(),copy=all.at(-1)
   assert.equal(all.length,n)
   assert.equal(new Set(all.map(o=>o.id)).size,n)
   assert.deepEqual(all[0],source)
   assert.deepEqual(settings(copy),settings(source))
   assert.deepEqual(await run('[sel,tool,PASTE]'),[{kind:'opening',id:copy.id},'select',null])
   assert.deepEqual(await run('TOPT.win'),defaults)
   return copy
  }
  // The Properties action copies the selected window, never the tool defaults.
  const start=await plan(-9,8)
  await click(start)
  await page.locator('#insp').getByRole('button',{name:'Duplicate',exact:true}).click()
  assert.equal(await run('copyingWindow()'),true)
  await click(await plan(2,-5))
  assert.equal((await windows()).length,1,'a narrow wall must not shrink the window')
  assert.equal(await run('copyingWindow()'),true)
  const mid=await plan(0,8)
  await page.mouse.move(...mid);await pause()
  const ghost=await run('ghost')
  assert.deepEqual(settings(ghost),settings(source))
  await click(mid)
  const first=await check(2)
  assert.equal(first.s,ghost.s)
  assert.ok(await run('M.openings[1].uhs!==M.openings[0].uhs && M.openings[1].ugy!==M.openings[0].ugy'))
  await page.keyboard.press('Control+z')
  assert.deepEqual(await windows(),[source])
  await page.keyboard.press('Control+Shift+z')
  assert.deepEqual(await windows(),[source,first])
  // Right-click works even with no selection. Escape discards only the preview.
  await page.mouse.click(...start,{button:'right'})
  await page.getByRole('menuitem',{name:'Duplicate window'}).click()
  await page.mouse.move(...start);await pause()
  assert.ok(await run('Math.abs(ghost.s-M.openings[0].s)>=ghost.w'),'avoid an occupied opening')
  await page.keyboard.press('Escape')
  assert.deepEqual(await run('[PASTE,ghost,tool]'),[null,null,'select'])
  assert.deepEqual(await windows(),[source,first])
  // Copy onto a perpendicular wall and edit a row without touching the source.
  await click(start)
  await page.keyboard.press('Control+d')
  await click(await plan(15,0))
  const side=await check(3)
  assert.notEqual(side.wallId,source.wallId)
  await run('M.openings[2].ugy[0]=3')
  assert.deepEqual((await windows())[0],source)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await windows(),[source,first])
  // Ctrl+D uses the same copy in 3D.
  await click(start)
  await run(`setMode('3d');build3dMain();R3.userMoved=true;R3.controls.target.set(0,4.6,8);
   R3.persp.position.set(1,4.6,38);R3.controls.update();render3(true)`)
  await page.keyboard.press('Control+d');await pause()
  const hit=await run(`(()=>{const v=new THREE.Vector3(9,4,8.3).project(R3.persp),r=R3.renderer.domElement.getBoundingClientRect();return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]})()`)
  await page.mouse.move(...hit);await pause()
  const preview=await run('T3.place?.window')
  assert.deepEqual(settings(preview),settings(source))
  await click(hit)
  const third=await check(3)
  assert.equal(third.s,preview.s)
  // Elevation paste shows the copied sill, unit count and height. Place between
  // existing openings with room for one more by first removing the middle copy.
  await run('sel=null;M.openings.splice(1,1);changed()')
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevationViewKey(SV.md)'),null,{timeout:15000})
  await run("selTag({kind:'opening',id:M.openings[0].id})")
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  const ep=await run(`(()=>{const r=stage.getBoundingClientRect(),p=mkW2S([0,4]);return [p.x+r.left,p.y+r.top]})()`)
  await page.mouse.move(...ep);await pause()
  assert.deepEqual(await run('[EV.place.z0,EV.place.z1,EV.place.ux,EV.place.style]'),[2.25,7.75,2,'casement'])
  await page.keyboard.press('Escape')
  assert.deepEqual(await run('[EV.place,PASTE,tool]'),[null,null,'select'])
  await page.keyboard.press('Control+v')
  await page.mouse.move(ep[0]+1,ep[1])
  await click(ep)
  assert.equal((await check(3)).s,first.s)
  // Opposite wall directions with a six-inch stagger at both ends.
  await run(`M=blankModel();curLv=0;ensureTypes();
   addWallSeg({x:-4,y:0},{x:3.5,y:0},.59375,'wt-lap');
   M.walls.push({...M.walls[0],id:'reverse',a:{x:4,y:0},b:{x:-3.5,y:0}});
   addOpening('window',-.5,0,3,{sill:3,h:4});
   M.openings[0].wallId='reverse';M.openings[0].s=4.5;
   const roof=addRoofRect(-4,-8,4,0,'gable');roof.on=['reverse',M.walls[0].id];
   sel=null;changed()`)
  assert.deepEqual(await run(`[M.walls.length,len(M.walls[0]),openingGeo(M.openings[0]).c.x,
   M.openings[0].wallId===M.walls[0].id,M.roofs[0].on.length,
   M.roofs[0].wallLinks.y1.ids[0]===M.walls[0].id]`),[1,8,-.5,true,1,true])
  const probe=()=>run(`(()=>{
   build3dMain();R3.group.updateMatrixWorld(true);
   const hit=(x,y)=>new THREE.Raycaster(new THREE.Vector3(x,y,2),new THREE.Vector3(0,0,-1),0,4)
    .intersectObject(R3.group,true).filter(h=>h.object.isMesh).map(h=>h.object.userData.tag?.kind);
   return [hit(-1.6,4.3).includes('wall'),hit(-1.6,4.3).includes('opening'),
    hit(2,4.3).includes('wall'),hit(-1.6,2).includes('wall')]
  })()`)
  assert.deepEqual(await probe(),[false,true,true,true])
  await run("M.openings[0].s+=2;changed()")
  assert.deepEqual(await probe(),[true,false,false,true])
  // Moving a matching wall over another normalizes in one undoable edit.
  await run(`M=blankModel();curLv=0;ensureTypes();
   addWallSeg({x:0,y:0},{x:0,y:8},.59375,'wt-lap');
   addWallSeg({x:2,y:1},{x:2,y:9},.59375,'wt-lap');
   addWallSeg({x:0,y:9},{x:0,y:12},.59375,'wt-lap');
   changed();{const before=snapshot();moveWall(M.walls[1].id,2);commit(before)}`)
  assert.deepEqual(await run('M.walls.map(len)'),[9,3])
  await run('undo()')
  assert.deepEqual(await run('M.walls.map(len)'),[8,8,3])
  await run('redo()')
  assert.deepEqual(await run('M.walls.map(len)'),[9,3])
  await run(`M.walls.push({...M.walls[0],id:'different',wallFinish:{color:'#123456'}});changed()`)
  assert.equal(await run('M.walls.length'),3)
  // Radial veneer joints, recessed sash and shared cedar tone.
  for(const [type,roofIndex] of [['wt-brick',1],['wt-stone',2]]){
   const [joint,unit,frame,header,expected]=await run(`(()=>{
    M=blankModel();curLv=0;ensureTypes();addRoom(-10,-8,20,16,'Living');
    for(const w of M.walls)w.type='${type}';
    ensureTypes();addOpening('window',-4,8,3,{style:'round',h:3,sill:3});
    addOpening('window',4,8,3,{h:4,sill:3,header:'cedar'});
    const roofs=exteriorOptions('roof');exProject('roof').set(roofs[${roofIndex}]);
    sel=null;LOOK='color';INK=false;changed();build3dMain();R3.group.updateMatrixWorld(true);
    const hit=(x,y)=>new THREE.Raycaster(new THREE.Vector3(x,y,11),new THREE.Vector3(0,0,-1))
     .intersectObject(R3.group,true).find(h=>h.object.isMesh);
    const face=8+W(M.openings[0].wallId).t/2;
    return [hit(-4,6.18).point.z-face,hit(-3.94,6.18).point.z-face,hit(-4,5.91).point.z-face,
     hit(4,7.3).object.material.color.getHexString(),new THREE.Color(roofs[${roofIndex}===1?1:0].color).multiplyScalar(.9).getHexString()]
   })()`)
   assert.ok(unit>joint && joint>0 && frame<-.2,JSON.stringify({type,joint,unit,frame}))
   assert.equal(header,expected)
   // Interior paint and veneer share wall geometry. The window must stay
   // clear and the two faces must keep independent material assignments.
   const painted=await run(`(()=>{
    const id=M.openings[0].wallId;
    M.rooms[0].accents={[id]:'#845533'};
    changed();build3dMain();R3.group.updateMatrixWorld(true);
    const wallAt=(x,z,dir)=>new THREE.Raycaster(new THREE.Vector3(x,4.5,z),new THREE.Vector3(0,0,dir))
     .intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag?.id===id);
    const material=h=>[h.object.material].flat()[h.face.materialIndex];
    const inside=wallAt(0,5,1),outside=wallAt(0,11,-1);
    return [material(inside)===finishTex({kind:'paint',color:'#845533'},false),
     material(inside)!==material(outside),!wallAt(-4,5,1),
     inside.object.geometry.attributes.uv.count===inside.object.geometry.attributes.position.count]
   })()`)
   assert.deepEqual(painted,[true,true,true,true])
  }
  assert.deepEqual(errors,[])
  console.log('Window duplication in plan, 3D and elevation, fit, cancel, undo and independent settings passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
