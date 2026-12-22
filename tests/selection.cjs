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
  // A detached garage has its own roof, garage door and two wall dormers.
  // Its upper windows may open into a different level from its roof bearing.
  await run(`elevLeave();setMode('plan');M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   addRoom(-40,-10,16,20,'Living');addLevel();switchLevel(0);
   addRoom(-10,-14,20,28,'Garage');
   for(const w of M.walls.slice(4))Object.assign(w,{type:'wt-brick',ht:12});
   ensureTypes();addOpening('door',-10,-6,9,{dt:'garage-paneled',h:8,sill:-2.5});
   {
    const edge=M.walls[4].t/2;
    const r=Object.assign(addRoofRect(-10-edge,-14-edge,10+edge,14+edge,'gable'),{onLv:0,ridge:'y',ridgeAt:0,pitch:12,th:.75});
    for(const y of [-6,6])addDormer({roof:r.id,x:r.x0,y,wall:true,type:'shed',pitch:6,h:6,curb:-2.75,gx:3,gy:4});
   }
   sel=null;changed();setTool('select');fit();changedSel()`)
  const garageState=()=>run(`[levelArr(0,'walls')[4].a.x,M.roofs[0].x0,M.roofs[0].x1,M.roofs[0].ridgeAt,...DORS().map(d=>d.x)]`)
  const start=await garageState()
  assert.equal(start.length,6)
  const translated=dx=>start.map(x=>x+dx)
  await run("pickItems(M.walls.slice(4).map(w=>({kind:'wall',id:w.id})))")
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await garageState(),translated(.5))
  await page.keyboard.press('Control+z')
  assert.deepEqual(await garageState(),start)
  // The saved floor plan survives 3D clicks and edits on the other floor.
  await run(`switchLevel(1);setMode('3d');setTool('select');build3dMain();
   R3.userMoved=true;R3.controls.target.set(0,8,0);R3.persp.position.set(0,20,72);
   R3.controls.update();render3(true);sel=null;changedSel()`)
  await pause()
  assert.equal(await page.locator('#whin').count(),0)
  const bounds=await run('screenItems("3d").filter(a=>a.tag.kind==="wall"&&levelArr(0,"walls").slice(4).some(w=>w.id===a.tag.id))')
  assert.equal(bounds.length,4,'the occluded rear wall participates in a window selection')
  await run(`sel={kind:'opening',id:levelArr(0,'openings')[0].id};changedSel()`)
  assert.deepEqual(await run('[curLv,projectModel().curLv,projectModel().walls.length]'),[0,1,4])
  await page.locator('#selectBuilding').click()
  assert.deepEqual(await run(`[sel.ids.length,groupHas({kind:'opening',id:M.openings[0].id}),...DORS().map(d=>groupHas({kind:'dwin',id:d.id}))]`),[4,true,true,true])
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await garageState(),translated(.5))
  assert.equal(await run("levelArr(0,'walls')[0].a.x"),-40)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await garageState(),start)
  await pause()
  const box=await run(`screenItems('3d').filter(a=>a.tag.kind!=='wall'||levelArr(0,'walls').slice(4).some(w=>w.id===a.tag.id))`)
  const edge=(k,fn)=>fn(...box.map(a=>a[k]))
  await dragBox([edge('x0',Math.min)-4,edge('y0',Math.min)-4],[edge('x1',Math.max)+4,edge('y1',Math.max)+4],true)
  assert.deepEqual(await run('[sel?.ids?.length,sel?.items?.filter(t=>t.kind==="roof").length]'),[4,1])
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await garageState(),translated(.5),'roof, ridge and dormers move exactly once')
  await page.keyboard.press('Control+z')
  await run("sel={kind:'wall',id:levelArr(0,'walls')[4].id};changedSel();document.querySelector('#wht').value=\"13'\";document.querySelector('#wht').dispatchEvent(new Event('change'));saveNow()")
  assert.deepEqual(await run(`(()=>{const p=JSON.parse(loadStore().projects[PID].data);return [p.curLv,p.walls.length,p.levels[0].walls[4].ht]})()`),[1,4,13])
  await run("setMode('plan')")
  assert.equal(await run('curLv'),1)
  await run("undo();setMode('3d');sel=null;changedSel();setTool('cab')")
  await pause()
  assert.equal(await run('curLv'),0,'a new cabinet defaults to the ground floor regardless of the last plan')
  await page.locator('#placementFloor .sxb').click()
  await page.locator('#placementFloor [data-v="1"]').click()
  assert.equal(await run('curLv'),1)
  await run("setTool('select');changedSel()")
  await page.locator('#cutbtn').click()
  await page.locator('#cbt [data-floor="1"]').click()
  assert.equal(await run('view3.cutH-lvZ(1)'),4)
  await page.locator('#cutbtn').click()
  // Move walls from two levels once and preserve the links to the level below.
  await run(`pickItems([0,1].flatMap(i=>levelArr(i,'walls').slice(0,4).map(w=>({kind:'wall',id:w.id}))))`)
  await page.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await run(`[levelArr(0,'walls')[0].a.x,levelArr(1,'walls')[0].a.x,levelArr(1,'walls').every(w=>!!w.on)]`),[-39.5,-39.5,true])
  assert.deepEqual(await garageState(),start)
  await page.keyboard.press('Control+z')
  assert.equal(await run("levelArr(1,'walls')[0].a.x"),-40)
  // Two lower segments carry one unlinked upper wall with a raised plate.
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes();
   addRoom(-16,-10,32,20,'House',.6);
   for(const w of M.walls)w.type='wt-lap';
   splitWall(M.walls[0],16);stashActive();
   LVL().push({name:'Level 2',z:11,h:3,walls:[],openings:[],rooms:[],cabs:[],stk:4});
   switchLevel(1);addWallSeg({x:-16,y:-10},{x:16,y:-10},.6,'wt-lap');M.walls[0].ht=4;
   switchLevel(0);
   const roof=Object.assign(addRoofRect(-16.3,-10.3,16.3,10.3,'gable'),{onLv:1,ridge:'x'});
   M.dormers=[-10,0,10].map(x=>({id:uid('m'),roof:roof.id,x,y:-10.3,wall:true,type:'shed',pitch:6,w:3,h:5}));
   changed();pickItems(M.walls.filter(w=>w.a.y===-10&&w.b.y===-10).map(w=>({kind:'wall',id:w.id})))`)
  const rear=()=>run(`(()=>{const r=M.roofs[0];return [levelArr(1,'walls')[0].a.y,r.y0,r.y1,
   gableTop(r,roofBase(r),r.y0)-r.th,...M.dormers.map(d=>d.y)].map(n=>+n.toFixed(4))})()`)
  const initialRear=await rear()
  for(let i=0;i<2;i++)await page.keyboard.press('Shift+ArrowUp')
  assert.deepEqual(await rear(),[-11,-11.3,10.3,15,-11.3,-11.3,-11.3])
  for(let i=0;i<2;i++)await page.keyboard.press('Control+z')
  assert.deepEqual(await rear(),initialRear)
  // Crossing a square footprint must not rotate the roof over the dormers.
  await run("M.roofs[0].ridge='auto';changed()")
  for(const method of ['group','whole']){
   await run(`{const before=snapshot(),walls=M.walls.filter(w=>w.a.y===-10&&w.b.y===-10);
    if('${method}'==='group'){const why=moveItems(walls.map(w=>({kind:'wall',id:w.id})),0,-13);if(why)throw Error(why)}
    else if(!moveWall(walls[0].id,-13))throw Error('Wall move failed');
    commit(before)}`)
   assert.deepEqual(await rear(),[-23,-23.3,10.3,15,-23.3,-23.3,-23.3])
   assert.equal(await run('roofBase(M.roofs[0]).alongX'),true)
   await run('undo()')
   assert.equal(await run('M.roofs[0].ridge'),'auto')
  }
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-10,-9,20,18,'Room 4',.6);
   for(const w of M.walls)w.type='wt-lap';
   Object.assign(addRoofRect(-10.3,-9.3,10.3,9.3,'gable'),{onLv:0,ridge:'auto'});changed();
   moveSeg(M.walls[0].id,tdimFind(M.walls[0])[0].clear-20);changed();sel={kind:'roof',id:M.roofs[0].id};renderInsp()`)
  assert.equal(await run("Math.round(tdimFind(M.walls[0])[0].clear*100)"),2000)
  assert.equal(await run("roofBase(M.roofs[0]).alongX"),true)
  assert.ok(await page.locator('#rr').isVisible())
  // Use actual pointer releases, including quick successive corners.
  await run("M=blankModel();curLv=0;sel=null;ensureTypes();changed();setTool('wall');view={tx:360,ty:300,s:20};draw()")
  const clickAt=async(x,y)=>page.mouse.click(...await point(x,y))
  const wallLengths=()=>run("M.walls.map(w=>+len(w).toFixed(6))")
  await clickAt(-8,-6)
  await page.mouse.move(...await point(4,-6))
  assert.deepEqual(await wallLengths(),[])
  assert.ok(await run("svg.querySelector('#ovl').textContent.includes('12')"))
  await clickAt(4,-6)
  await clickAt(4,4)
  assert.deepEqual(await wallLengths(),[12,10])
  await page.mouse.move(...await point(-4,4))
  await page.keyboard.type("7' 6 1/2\"")
  await page.keyboard.press('Enter')
  assert.deepEqual(await wallLengths(),[12,10,7.541667])
  await page.keyboard.press('Escape')
  assert.equal(await run('tool'), 'wall')
  await page.keyboard.press('Escape')
  assert.equal(await run('tool'), 'select')
  await page.keyboard.press('Control+z')
  assert.deepEqual(await wallLengths(),[12,10])
  await run("setTool('wall')")
  await clickAt(4.1,4.1)
  await page.mouse.dblclick(...await point(-8,4))
  assert.deepEqual(await wallLengths(),[12,10,12])
  assert.equal(await run('drag===null'),true)
  await dragBox(await point(-8,4),await point(-8,-6))
  assert.deepEqual(await wallLengths(),[12,10,12,10])
  await run("setTool('wall')")
  await clickAt(-8,7)
  await page.keyboard.down('Shift')
  await page.mouse.move(...await point(-1,9))
  await page.keyboard.up('Shift')
  await page.keyboard.type('60"')
  await page.keyboard.press('Enter')
  assert.equal(await run("M.walls.at(-1).b.y"),7)
  assert.equal(await run("M.walls.at(-1).b.x"),-3)
  await clickAt(-3,10)
  await clickAt(-8,10)
  await clickAt(-8,7)
  assert.equal(await run("drag===null"),true)
  assert.deepEqual((await wallLengths()).slice(-4),[5,3,5,3])
  // Continue a thinner partition from an exterior return. Both directions,
  // mirrored corners and rotated plans should give the same finished face.
  for(const [mirror,rotate,reverse] of [[1,false,false],[-1,false,true],[1,true,true],[-1,true,false]]){
   const xy=(x,y)=>rotate?[y,x*mirror]:[x*mirror,y]
   const shell=[[-10,-5],[10,-5],[10,10],[0,10],[0,4.5],[-10,4.5],[-10,-5]].map(p=>xy(...p))
   await run(`M=blankModel();curLv=0;sel=null;ensureTypes();WALLAUTO=true;
    {const pts=${JSON.stringify(shell)};
     for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[x1,y1]=pts[i]
      addWallSeg({x,y},{x:x1,y:y1},wtThick(WT('wt-lap')),'wt-lap')
     }}
    changed();setTool('wall');view={tx:350,ty:300,s:42};draw()`)
   const start=xy(0,reverse?4.5:-5),end=xy(0,reverse?-5:4.5)
   await clickAt(...start)
   await page.mouse.move(...await point(...end))
   const preview=await run("wallDraft(cursor)")
   await clickAt(...end)
   await page.keyboard.press('Escape')
   const [wall,outer,joins]=await run("(()=>{const w=M.walls.at(-1);return [w,M.walls[3],wallJoins(M.walls)[w.id].map(j=>j.k)]})()")
   const axis=rotate?'y':'x'
   assert.equal(wall.type,'wt-int4')
   assert.equal(wall.a[axis],wall.b[axis])
   assert.equal(preview.a[axis],wall.a[axis])
   assert.equal(preview.b[axis],wall.b[axis])
   assert.equal(wall.a[axis]*mirror+wall.t/2,outer.t/2)
   assert.deepEqual(joins,['tee','tee'])
   assert.equal(outer.a[axis],0)
  }
  // A plumbing wall continuing a 2x4 puts the additional two inches
  // toward the perpendicular branch, leaving the other face unbroken.
  for(const [mirror,rotate,reverse] of [[1,false,false],[-1,false,true],[1,true,true],[-1,true,false]]){
   const xy=(x,y)=>rotate?[y,x*mirror]:[x*mirror,y]
   await run(`M=blankModel();curLv=0;sel=null;ensureTypes();WALLAUTO=false;curWallType='wt-int6';
    for(const [x,y] of ${JSON.stringify([xy(0,5),xy(6,0)])})
     addWallSeg({x:0,y:0},{x,y},wtThick(WT('wt-int4')),'wt-int4')
    changed();setTool('wall');view={tx:350,ty:300,s:42};draw()`)
   const start=xy(0,reverse?-5:0),end=xy(0,reverse?0:-5)
   await clickAt(...start)
   await page.mouse.move(...await point(...end))
   const preview=await run("wallDraft(cursor)")
   await clickAt(...end)
   await page.keyboard.press('Escape')
   const [base,wall,shape]=await run("[M.walls[0],M.walls[2],wallShape(M.walls[2])]")
   const axis=rotate?'y':'x'
   assert.equal(wall.type,'wt-int6')
   assert.equal(wall.a[axis],wall.b[axis])
   assert.equal(preview.a[axis],wall.a[axis])
   assert.equal(preview.b[axis],wall.b[axis])
   assert.equal(base.a[axis],0)
   assert.equal(wall.a[axis]*mirror-wall.t/2,-base.t/2)
   assert.equal(Math.min(...shape.map(p=>mirror*p[axis])),-base.t/2)
  }
  await run("WALLAUTO=true;curWallType='wt-lap'")
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();setTool('select');changed();setMode('3d');build3dMain();
   R3.userMoved=true;R3.controls.target.set(0,3,0);R3.persp.position.set(14,22,30);R3.controls.update();render3(true);setTool('wall')`)
  await pause()
  const floorPt=(x,y)=>run(`(()=>{const b=R3.renderer.domElement.getBoundingClientRect(),v=new THREE.Vector3(${x},lvZ(curLv),${y}).project(R3.persp);
    return [b.left+(1+v.x)*b.width/2,b.top+(1-v.y)*b.height/2]})()`)
  assert.ok(await run("whole3D()&&tool==='wall'"))
  assert.equal(await page.locator('#wmode').count(),0)
  await page.mouse.click(...await floorPt(-7,0))
  await page.mouse.move(...await floorPt(5,0))
  await pause()
  assert.deepEqual(await wallLengths(),[])
  assert.equal(await page.locator('[data-wall-preview] polygon').count(),3)
  assert.equal(await page.locator('[data-wall-dimension] text').textContent(),await run('fmtF(12)'))
  await page.mouse.click(...await floorPt(5,0))
  await page.mouse.move(...await floorPt(5,7))
  await page.keyboard.type("8' 6\"")
  await page.keyboard.press('Enter')
  assert.deepEqual(await wallLengths(),[12,8.5])
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[data-wall-preview]').count(),0)
  await dragBox(await floorPt(-7,0),await floorPt(-7,7))
  assert.deepEqual(await wallLengths(),[12,8.5,7])
  await page.keyboard.press('Escape')
  assert.ok(await run("tool==='select'&&R3.controls.enabled&&whole3D()"))
  // Two offset fronts move together. The smaller gable spans the part
  // of the wider gable's end that has no wall beneath it.
  await run(`setMode('plan');M=blankModel();curLv=0;ensureTypes();
   for(const [a,b] of [[[0,8.5],[12,8.5]],[[12,5],[24,5]],[[12,5],[12,8.5]],[[0,0],[0,8.5]],[[24,0],[24,5]]])
    addWallSeg({x:a[0],y:a[1]},{x:b[0],y:b[1]},.6,'wt-lap');
   const main=addRoofRect(-.3,-20,24.3,.3,'gable');
   const mid=Object.assign(addRoofRect(-.3,.3,24.3,5.3,'gable'),{ridge:'y',join:main.id});
   Object.assign(addRoofRect(-.3,5,12.3,8.8,'gable'),{ridge:'y',join:mid.id});
   addPorch(1,8.5,10,3.5).roof='hip';changed()`)
  const stepped=()=>run("M.roofs.map(r=>[r.y0,r.y1].map(n=>+n.toFixed(3)))")
  const originalSteps=await stepped()
  const shiftFront=d=>run(`const b=snapshot(),why=moveItems(M.walls.slice(0,2).map(w=>({kind:'wall',id:w.id})),0,${d});
   if(why)M=JSON.parse(b);else commit(b);why`)
  assert.equal(await shiftFront(-3),'')
  assert.deepEqual(await stepped(),[[-20,.3],[.3,2.3],[2,5.8],[5.5,9]])
  await run('undo()')
  assert.deepEqual(await stepped(),originalSteps)
  assert.match(await shiftFront(-4.5),/too small/)
  // Older drawings can have both roof ends a few inches forward of
  // the brick shoulder. Keep the rake offset, including on a later move.
  await run(`for(const w of M.walls){w.type='wt-brick';w.t=wtThick(WT(w.type))}
   const rear=M.roofs[1],small=M.roofs[2];
   rear.y1=5+M.walls[1].t/2+4/12;small.y0=5.5;changed()`)
  const finish=()=>run(`(()=>{
   const r=M.roofs[1],B=roofBase(r),k='y1',v=gablePlane(r,B,k);
   return [gableConstruction(gableSupport(r,B,k)).id,Math.round((r.y1-v)*12),
    Math.abs(v-M.walls[1].a.y-M.walls[1].t/2)<.001,M.roofs[2].y0]
  })()`)
  assert.deepEqual(await finish(),['wt-brick',4,true,5.5])
  assert.equal(await shiftFront(-1),'')
  assert.deepEqual(await finish(),['wt-brick',4,true,4.5])
  await run("M.roofs[1].gableTypes={y1:'wt-lap'};changed()")
  assert.deepEqual(await finish(),['wt-lap',4,true,4.5])
  // Keep the original host even if another wall gets closer to the
  // roof and porch edges. Split IDs follow their own overlapping ranges.
  await run(`M=blankModel();curLv=0;ensureTypes();
    addWallSeg({x:-10,y:10},{x:10,y:10},wtThick(WT('wt-brick')),'wt-brick');
    Object.assign(addRoofRect(-10,-9,10,10.8,'gable'),{onLv:0,ridge:'y'});
    addPorch(1,10.5,7,4).roof='hip';changed()`)
  const host=await run('M.walls[0].id')
  const supports=()=>run(`[M.roofs[0].wallLinks.y1.ids,M.rooms.find(r=>r.porch).wallLinks.y0.ids]`)
  assert.deepEqual(await supports(),[[host],[host]])
  await run(`addWallSeg({x:-10,y:10.5},{x:10,y:10.5},wtThick(WT('wt-lap')),'wt-lap');
    changed();stashActive();M=JSON.parse(snapshot());changed()`)
  assert.deepEqual(await supports(),[[host],[host]])
  assert.equal(await run("gableHost({roofId:M.roofs[0].id,end:'y1'},0).gableType.id"),'wt-brick')
  assert.deepEqual(await run("eaveWalls(M.roofs[0],'y1').ws.map(s=>s.w.id)"),[host])
  await run('moveSeg(M.walls[1].id,1);changed()')
  const positions=()=>run('[M.roofs[0].y1,M.rooms.find(r=>r.porch).y]')
  assert.deepEqual(await positions(),[10.8,10.5])
  const second=await run('const second=splitWall(M.walls[0],10);changed();second.id')
  assert.deepEqual(await supports(),[[host,second].sort(),[second]])
  await run('const before=snapshot();moveWall(M.walls[0].id,-2);commit(before)')
  assert.deepEqual(await positions(),[8.8,8.5])
  await run('undo()')
  assert.deepEqual(await positions(),[10.8,10.5])
  await run('M.walls=M.walls.filter(w=>w.id!=='+JSON.stringify(second)+');changed()')
  assert.deepEqual(await run('M.roofs[0].wallLinks.y1.ids'),[host])
  assert.ok(!await run("M.rooms.find(r=>r.porch).wallLinks?.y0"))
  assert.deepEqual(errors,[])
  console.log('Multi-select, box direction, mixed moves, wall joins, undo, 3D orbit and elevation nudges passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
