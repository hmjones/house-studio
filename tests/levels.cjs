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
  await run("M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-8,-7,16,14,'Living');changed();fit();setTool('select');renderInsp()");
  const input=async(id,val)=>{await page.locator('#'+id).fill(val);await page.locator('#'+id).press('Tab');await pause()};
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,[a,b].join(' != '));
  await input('whin',"10'-1\"");await input('lvCeiling',"10'");await input('lvFraming','14 3/4"');
  close(await run('framingAbove(0)'),14.75/12);
  await run('addLevel();addLevel();switchLevel(0);renderInsp()');
  const top=await run('lvZ(2)');
  close(await run('lvZ(1)'),135.75/12);close(await run("stairCalc({lv:0}).rise"),135.75);
  await input('lvFraming','12"');close(await run('lvZ(2)'),top-2.75/12);
  await run("undo()");close(await run("lvZ(2)"),top);
  await run("redo()");close(await run("lvZ(2)"),top-2.75/12);
  await input('lvFraming','14 3/4"');
  await run("stashActive();M=JSON.parse(snapshot());changed();setMode('3d');build3dMain()");
  close(await run("RPL({onLv:2})"),top+8);
  assert.match(await page.locator('#lvFraming').inputValue(),/2 3\/4/)
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes()
    addRoom(-8,-7,16,14,'Living');addRoom(8,-7,10,14,'Garage')
    changed();fit();setTool('select');addLevel();switchLevel(0)
    M.enotes=[{view:'plan:0',kind:'text',x:0,y:0,text:'test'}]
    M.sheets=[{id:'test',no:'A1',name:'First',views:[{k:'lv:0'},{k:'std:notes:1'}]}]
    renderPB()`)
  await page.locator('[data-k=addlower]').first().click()
  assert.equal(await page.locator('dialog input:checked').count(),1)
  await page.locator('dialog [value=create]').click()
  assert.deepEqual(await run('[mainLevel(),lvZ(1),lvZ(2),M.rooms.length,M.rooms[0].w,fdnCalc().stems.length]'),[1,0,10,1,16,4])
  assert.match(await run('capturePlan(0,false,()=>[.25]).g'),/GARAGE ABOVE/)
  assert.doesNotMatch(await run('capturePlan(1,false,()=>[.25]).g'),/data-slab-above/)
  assert.ok(await run(`(()=>{
   const garage=levelArr(1,'rooms').find(r=>r.slabOnGrade),first=slabOutlineSVG()
   garage.w+=3;const wide=slabOutlineSVG();garage.w-=3
   garage.outlineBelow=false;const hidden=slabOutlineSVG();garage.outlineBelow=true
   return first!==wide&&!hidden
  })()`))
  assert.deepEqual(await run('[M.enotes[0].view,...M.sheets[0].views.map(v=>v.k)]'),['plan:1','lv:1','std:notes:2'])
  await run('undo()')
  assert.equal(await run('LVL().length'),2)
  await run('redo()')
  assert.equal(await run('LVL().length'),3)
  await input('whin',"9'")
  await input('lvFraming','14 3/4"')
  close(await run('lvZ(0)'),-9-14.75/12)
  close(await run('lvZ(1)'),0)
  await run("switchLevel(1);sel={kind:'room',id:M.rooms.find(r=>r.name==='Garage').id};changedSel()")
  await input('slabDrop','6"')
  close(await run("M.rooms.find(r=>r.name==='Garage').slabDrop"),.5)
  await run('stashActive();M=JSON.parse(snapshot());changed();setMode("3d");build3dMain()')
  assert.equal(await run('cutRange().lo'),-11)
  await run("SITE().walkout='y0'")
  for(const md of ['front','rear','left','right']){
   const r=await run(`(()=>{const {R,cy}=captureElev('${md}',.25);return [R.grade[1]+cy,R.grade.at(-1)+cy,[1,2,3].every(w=>R.lines[w].every((v,i,a)=>!(i%2)||v>=R.gradeAt(a[i-1])-1e-5)),R.pick(0,R.gradeAt(0)-1)]})()`)
   const low=-9-14.75/12-.25
   close(r[0],['front','right'].includes(md)?-2.5:low)
   close(r[1],['front','left'].includes(md)?-2.5:low)
   assert.equal(r[2],true);assert.equal(r[3],null)
  }
  await run("setMode('plan');enterFdn()")
  await page.locator('#gradeAuto').evaluate(el=>el.parentElement.open=true)
  await input('gradeCorner0',"8'")
  close(await run('siteSurface().heights[0]'),-8)
  await page.locator('#edgeAdd').click({timeout:3000})
  await input('edgeDrop0',"6'")
  close(await run('siteSurface().at(-8,0)'),-6)
  await page.locator('#edgeShape0 .sxb').click()
  await page.locator('#edgeShape0 [data-v=step]').click()
  close(await run('siteSurface().at(-8,-1)'),-8)
  assert.equal(await run('siteSurface().retaining.length'),0)
  await page.locator('#edgeRetain0 .sxb').click()
  await page.locator('#edgeRetain0 [data-v=on]').click()
  await input('edgeRun0',"10'")
  await input('edgeThickness0','12"')
  await input('edgeReveal0','6"')
  const retaining=()=>run(`(()=>{
   const w=siteSurface().retaining[0],a=w.corners[0],b=w.corners[2]
   return [Math.abs(a.x-b.x),Math.abs(a.y-b.y),w.top,w.bottom]
  })()`)
  const dims=await retaining()
  close(dims[0],10);close(dims[1],1);close(dims[3],-8.5)
  // The forward face sits half a foot along the 7 ft slope from -6 to -2.5.
  close(dims[2],-6+3.5*.5/7+.5)
  await run('undo();redo()')
  assert.deepEqual(await retaining(),dims)
  assert.ok(await run("capturePlan(0,true,()=>[.25]).g.includes('data-retaining')"))
  assert.ok(await run(`(()=>{
    build3dMain();let found=false
    R3.group.traverse(o=>{if(o.isMesh&&o.userData.tag?.retaining===0)found=true})
    return found
  })()`))
  await run('enterFdn()')
  await page.locator('#lowerEdit').click()
  assert.deepEqual(await run('[curLv,fdnView,mainLevel()]'),[0,false,1])
  await run(`M.rooms[0].slabDrop=.375;addOpening("door",0,-7,9,{dt:"garage-flush",h:7});
   sel={kind:"opening",id:M.openings[0].id};changed();changedSel()`)
  const choose=async(id,v)=>{
   await page.locator('#'+id+' .sxb').click({timeout:3000})
   await page.locator('#'+id+' [data-v='+v+']').click({timeout:3000})
  }
  await choose('landingOn','on')
  await input('padDepth',"10'")
  await choose('padSides','both')
  const first=await run('garagePads(0)[0].x')
  await run('(()=>{const b=snapshot();M.openings[0].s+=1;commit(b)})()')
  close(Math.abs(await run('garagePads(0)[0].x')-first),1)
  await run('stashActive();M=JSON.parse(snapshot());changed();setMode("3d");build3dMain()')
  assert.deepEqual(await run('garagePads(0).map(p=>[p.depth,p.retains(1),p.retains(-1),p.z-lvZ(0)])'),[[10,true,true,-.375]])
  assert.ok(await run(`(()=>{
   const y=Math.min(...garagePads(0)[0].corners.map(p=>p.y))
   const line=new DOMParser().parseFromString('<svg>'+autoDims()+'</svg>','image/svg+xml').querySelector('line')
   return Math.abs(+line.getAttribute('y1')-(toS({x:0,y}).y-28))<.1
  })()`))
  close(await run('siteSurface().at(garagePads(0)[0].x,-9)'),-9-14.75/12-.375-.04)
  assert.equal(await run('!!captureElev("rear",.25).R.grade'),true)
  assert.equal(await run('capturePlan(0,false,()=>[.25]).g.includes("data-open")'),true)
  await run("setMode('plan');switchLevel(1);fit();setTool('floorTools')")
  const drawItem=async(x,y,w,h)=>{
   const [a,b]=await run(`(()=>{const r=svg.getBoundingClientRect();return [toS({x:${x},y:${y}}),toS({x:${x+w},y:${y+h}})].map(p=>[p.x+r.left,p.y+r.top])})()`)
   await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:5});await page.mouse.up();await pause()
  }
  await drawItem(-4,-3,5,6)
  assert.equal(await run('customCuts(1).length'),1)
  assert.ok(await run(`(()=>{
   const q=customCuts(1)[0],spot=roomTagSpot({x:-8,y:-7,w:16,h:14},1)
   return spot.cx<q.x0||spot.cx>q.x1||spot.cy<q.y0||spot.cy>q.y1
  })()`))
  await input('voidWidth',"6'")
  assert.deepEqual(await run('overheadCuts(0)'),[])
  await choose('showBelow','show')
  const beforeVoid=await run('roomArea({x:-8,y:-7,w:16,h:14},{},true)')
  await choose('voidArea','deduct')
  close(beforeVoid-await run('roomArea({x:-8,y:-7,w:16,h:14},{},true)'),await run('6*(customCuts(1)[0].y1-customCuts(1)[0].y0)'))
  close(await run('customCuts(1)[0].x1-customCuts(1)[0].x0'),6)
  await run("setTool('floorTools')");await pause()
  await choose('floorTool','span')
  await drawItem(-5,4,10,0)
  await input('floorNote','Framing review')
  await run('stashActive();M=JSON.parse(snapshot());changed();build3dMain()')
  assert.equal(await run('floorItems(1)[1].note'),'Framing review')
  assert.equal(await run('capturePlan(1,false,()=>[.25]).g.includes("OPEN TO BELOW")'),true)
  await run(`addOpening('door',13,7,8,{dt:'garage-panel',h:7,landing:{depth:5}});
   M.sections=[{id:'long',a:{x:1,y:-12},b:{x:1,y:12},name:'Long section'}];changed();saveNow();window.testPid=PID;newProject(false);openProject(window.testPid)`)
  await pause()
  assert.equal(await run('curLv'),1)
  assert.equal(await run('garagePads(0)[0].depth'),10)
  assert.equal(await run('floorItems(1).length'),2)
  assert.deepEqual(await run('overheadCuts(0)'),await run('customCuts(1)'))
  assert.match(await run('capturePlan(0,false,()=>[.25]).g'),/OPEN TO ABOVE/)
  assert.doesNotMatch(await run('capturePlan(1,false,()=>[.25]).g'),/OPEN TO ABOVE/)
  assert.equal(await run('siteSurface().breaks.length'),2)
  assert.equal(await run('garagePads(1)[0].z'),-.5)
  assert.equal(await run('siteSurface().retaining.length'),1)
  assert.equal(await run("captureRoof(.25).R.tags.some(tag=>tag?.siteOnly)"),false)
  for(const [side,i] of [['rear',0],['front',1]]){
   const result=await run(`(()=>{const d=captureElev('${side}',.25),p=garagePads(${i})[0],R=d.R;
    const id=Object.keys(R.byTag).find(k=>R.tags[k]?.id===p.id)
    const u=p.x*d.rv.x+p.y*d.rv.z-d.off
    return [R.byTag[id]?.length||0,R.gradeAt(u)+d.cy-p.z]})()`)
   assert.ok(result[0]>0,side)
   close(result[1],-.04)
  }
  assert.equal(await run('captureElev("sec:long",.25).R.cut.length>0'),true)
  await run("view3.cut=false;setMode('3d');build3dMain();R3.group.updateMatrixWorld(true)")
  const slabAt=x=>run(`(()=>{const ray=new THREE.Raycaster(new THREE.Vector3(${x},.2,0),new THREE.Vector3(0,-1,0),0,1.5);return ray.intersectObject(R3.group,true).filter(h=>h.object.isMesh).length})()`)
  assert.equal(await slabAt(-1),0)
  assert.ok(await slabAt(4)>0)
  // A wall separating lower rooms sits directly in the line of sight
  // between the main-floor section camera and the tall kitchen cabinetry.
  const kitchen=await run(`(()=>{
   setMode('plan');M=blankModel();curLv=0;ensureTypes()
   const room=addRoom(-8,-10,16,20,'Kitchen')
   const cabinet=addCab({u:2,t:'fridge',x:0,y:9.7,ux:-1,uy:0,w:3,fridgeFace:'panel'})
   addRoofRect(-8,-10,8,10,'gable')
   createLower(lowerOutline([room]),9,1);M.rooms=[]
   addRoom(-8,-10,16,14,'Studio');addRoom(-8,4,16,6,'Utility')
   const wall=wallAt({x:0,y:4},.2).w
   wall.type='wt-lap';wall.t=wtThick(WT(wall.type))
   changed();switchLevel(1);ielAdd(room,1)
   const south=IELS().find(s=>s.dir==='s'),R=captureElev('sec:'+south.id,.5).R
   const visible=Object.keys(R.byTag).some(i=>R.tags[i]?.id===cabinet.id&&R.byTag[i].length)
   view3.mode='front';build3dMain();R3.group.updateMatrixWorld(true)
   const bounds=new THREE.Box3()
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.tag?.id===wall.id)bounds.expandByObject(m)})
   return [visible,bounds.max.y]
  })()`)
  assert.equal(kitchen[0],true)
  close(kitchen[1],-1)
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-7,-6,14,12,'Bath');
   M.sections=[{id:'sec',name:'Cross',a:{x:0,y:-8},b:{x:0,y:8}}];changed()`)
  const tag=()=>run(`(()=>{
   const plan=capturePlan(0,false,()=>[.25]),k=.25*DPI
   const root=new DOMParser().parseFromString('<svg>'+plan.g+'</svg>','image/svg+xml')
   const label=Array.from(root.querySelectorAll('text')).find(t=>t.textContent==='BATH')
   return [+label.getAttribute('x')/k+plan.B.x0,(+label.getAttribute('y')+1)/k+plan.B.y0]
  })()`)
  assert.ok(Math.abs((await tag())[0])>1)
  await run("M.sections=[];addFix({kind:'tub',rot:1,x:0,y:0,w:5,d:3});changed()")
  const [tx,ty]=await tag()
  assert.ok(Math.abs(tx)>2.8||Math.abs(ty)>3)
  await run('M.fix=[];changed()')
  const [cx,cy]=await tag()
  close(cx,0);close(cy,0)
  assert.deepEqual(errors,[])
  console.log('Level assembly checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
