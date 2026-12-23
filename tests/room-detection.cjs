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
  const load=async model=>{
   await run("M="+(model?JSON.stringify(model):"blankModel()")+";curLv=0;sel=null;ensureTypes();changed();fit();setTool('select');changedSel()")
   await pause()
  }
  if(process.argv[2]){
   await load(JSON.parse(fs.readFileSync(process.argv[2])).model)
   const before=await run('snapshot()')
   await run("runAct('detect')")
   await pause()
   const uses=()=>run("M.rooms.filter(r=>r.roomUse).map(r=>r.roomUse).sort()")
   const expected=['Closet','Closet','Closet','Closet','Closet','Hall','Hall']
   assert.deepEqual(await uses(),expected)
   assert(await run("FIX().every(f=>!roomAtPt(f)?.roomUse)"))
   assert.equal(await page.locator('.rlab[data-closet] [data-sz]').count(),0)
   await run("sel=null;changedSel();fit();draw()")
   await pause()
   await page.locator('#plan').first().screenshot({path:'tests/out/rooms.png'})
   await run("runAct('detect')")
   assert.deepEqual(await uses(),expected)
   await page.keyboard.press('Control+z')
   assert.deepEqual(await run("M.rooms.map(r=>r.name)"),JSON.parse(before).rooms.map(r=>r.name))
   await run("M.rooms=M.rooms.filter(r=>r.porch);runAct('detect')")
   assert.deepEqual(await uses(),expected)
  }
  await load()
  await run(`addRoom(0,0,10,3);M.rooms=[];
   window.entry=(i,type='door')=>{const w=M.walls[i];M.openings.push({id:uid('o'),wallId:w.id,s:len(w)/2,type,w:2,h:7,sill:0,side:1,hinge:0})};
   entry(0);changed();fit();runAct('detect')`)
  assert.equal(await run('M.rooms[0].name'),'Closet')
  const choose=async(id,v)=>{
   await page.click('#'+id+' .sxb')
   await page.click('#'+id+' [data-v="'+v+'"]')
  }
  await choose('rtagdetail','view')
  assert.equal(await page.locator('.rlab [data-sz]').count(),1)
  await choose('ruse','Room')
  await run("M=JSON.parse(JSON.stringify(M));changed();runAct('detect')")
  assert.equal(await run('M.rooms[0].roomUse'),'Room')
  await run("M.rooms=[];entry(2);changed();runAct('detect')")
  assert.equal(await run("M.rooms[0].name"),'Hall')
  await page.fill('#rname','Gallery')
  await page.press('#rname','Tab')
  await run("runAct('detect')")
  assert.equal(await run('M.rooms[0].name'),'Gallery')
  await run("M.rooms=[];M.openings[1].type='window';changed();runAct('detect')")
  assert.equal(await run("M.rooms[0].name"),'Room 1')
  // A thicker wall on the last three feet shifts the centerline while
  // keeping the bedroom's finished face flush.
  await load()
  await run(`M.rooms=[{id:'bed',name:'Bedroom',x:0,y:0,w:13+2.25/12,h:13,
   ext:[{x:-1/12,y:-3,w:13+3.25/12,h:3}]}];
   addWallSeg({x:0,y:0},{x:0,y:13},4.5/12,'wt-int4');
   addWallSeg({x:-1/12,y:-3},{x:-1/12,y:0},6.5/12,'wt-int6');
   sel={kind:'room',id:'bed'};fit();changedSel()`)
  const label=()=>page.locator('.rlab[data-room="bed"] [data-sz]').textContent()
  assert.equal(await label(),"13' × 16'")
  assert.equal(await page.locator('#insp .sub').textContent(),`13'-0" × 16'-0" inside`)
  await run("setDrawingOption(planKey(),'roomTag','area');draw()")
  assert.equal(await label(),'208 sq ft')
  await run("setDrawingOption(planKey(),'roomTag','size');M.rooms[0].ext[0].w-=2;changedSel()")
  assert.equal(await label(),'202 sq ft')
  assert.equal(await page.locator('#insp .sub').textContent(),'202 sq ft')
  // Upper room bounded by a generated gable and a gap between knee
  // walls at a dormer. Neither should require a room separator.
  await load()
  await run(`M.wallH=10;addRoom(-12,-14,24,28,'Garage');
   {const r=Object.assign(addRoofRect(-12,-14,12,14,'gable'),{onLv:0,ridge:'y',pitch:12,th:.75});
    addDormer({roof:r.id,x:-11,y:0,type:'shed',pitch:3,h:5,curb:.5,dw:6})}
   changed();addLevel();switchLevel(1);M.wallH=8;M.walls=[];
   {const dm=DORS()[0],g=dormerGeo(dm),y=gablePlanPieces().find(pc=>pc.w.a.y>10).w.a.y;
    const edge=(g.W-dormerT(dm).tS)/2;
    for(const [x1,y1,x2,y2] of [[-7,-10,7,-10],[7,-10,7,y],[-7,-10,-7,-edge],[-7,edge,-7,y]]){
     addWallSeg({x:x1,y:y1},{x:x2,y:y2},.375,'wt-int4')
    }}
   changed();fit();roomClick({x:-9,y:0})`)
  assert.deepEqual(await run('[M.rooms.length,M.walls.length,SEPS().length,M.rooms[0]?.w]'),[1,4,0,14])
  assert.ok(await run('dormerAreas()[M.rooms[0].id]>0'))
  await run("undo();setDrawingOption(planKey(),'cutHeight',7);runAct('detect')")
  assert.deepEqual(await run('[M.rooms.length,M.walls.length,SEPS().length]'),[1,4,0])
  assert.equal(await run("detectRooms({x:0,y:0})"),'has')
  assert.equal(await run("M.rooms=[];M.walls.pop();changed();detectRooms({x:0,y:0})"),null)
  // The top wall sets the side strip's edge. Its lower neighbor has no
  // wall there and must meet the strip instead of leaving a 3-inch slot.
  assert.deepEqual(await run(`(()=>{
   const G={R:.25,nx:24,x0:0,y0:0,boundaries:[{a:{x:1.75,y:0},b:{x:1.75,y:2},t:.375}]}
   const cells=[]
   for(let y=0;y<24;y++)for(let x=y<8?8:0;x<(y<16?20:16);x++)cells.push(y*G.nx+x)
   const pieces=roomsForCells(G,cells)
   return [pieces.find(p=>p.x0===0).x1,pieces.find(p=>p.y0===4).x0]
  })()`),[1.75,1.75])
  // A shifted grid can round the free edge away from a thick wall,
  // leaving a six-inch gap even though the flooded cells touch.
  assert.deepEqual(await run(`(()=>{
   const G={R:.25,nx:24,x0:.39,y0:0,boundaries:[{a:{x:2,y:0},b:{x:2,y:2},t:.5}]}
   const cells=[]
   for(let y=0;y<24;y++)for(let x=y<8?8:0;x<(y<16?20:16);x++)cells.push(y*G.nx+x)
   const pieces=roomsForCells(G,cells)
   return [pieces.find(p=>p.x0===.5).x1,pieces.find(p=>p.y0===4).x0]
  })()`),[2,2])
  // A short closet return trims only a strip of the adjoining bath.
  await load()
  assert.deepEqual(await run(`(()=>{
   M.rooms=[{id:'bath',x:0,y:0,w:9,h:8,ext:[{x:0,y:8,w:2.05,h:2}]}]
   addWallSeg({x:2.05,y:8},{x:2.05,y:10},.375,'wt-int4')
   const moved=moveSeg(M.walls[0].id,1/12)
   const tag=roomTagRect({x:5,y:8,w:4,h:14,ext:[{x:0,y:10,w:5,h:12}]})
   M.rooms=[{id:'small',x:0,y:8,w:2.05,h:2}]
   M.walls=[];addWallSeg({x:2.05,y:8},{x:2.05,y:10},.375,'wt-int4')
   return [moved,tag,moveSeg(M.walls[0].id,1/12)]
  })()`),[true,{x:0,y:10,w:9,h:12},false])
  assert.deepEqual(errors,[])
  console.log('Room detection, label settings, overrides and repeated detection passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
