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
  const model=process.argv[2]&&JSON.parse(fs.readFileSync(process.argv[2])).model
  await run(model?'M='+JSON.stringify(model):'M=blankModel();curLv=0;ensureTypes();addRoom(-8,-8,16,16,"Bath");M.rooms=[]')
  await run("curLv=0;sel=null;ensureTypes();changed();fit();setTool('select');changedSel()")
  await pause()
  // Place the tub in clear space, then dimension it with the real plan tool.
  await run(`addFix({kind:'tiletub',id:'bath',w:5,d:2.5,rot:0,x:0,y:0});changed();setTool('dim')`)
  await pause()
  const click=async(x,y)=>{
   const pt=await run(`(()=>{const r=svg.getBoundingClientRect(),q=toS({x:${x},y:${y}});return [r.left+q.x,r.top+q.y]})()`)
   await page.mouse.click(...pt)
  }
  await click(-2.5,0)
  await click(2.5,0)
  await click(0,3)
  const read=()=>run(`(()=>{dimSync();const d=DIMS().at(-1);return [d.a.r?.id,d.b.r?.id,dimGeo(d).v,d.a.x,d.b.x]})()`)
  assert.deepEqual(await read(),['bath','bath',5,-2.5,2.5])
  await run("Object.assign(FX('bath'),{x:1,w:6});M=JSON.parse(JSON.stringify(M));changed()")
  assert.deepEqual(await read(),['bath','bath',6,-2,4])
  assert.equal(await run("snapDim({x:1,y:0}).p.r.edge"),-1)
  assert.equal(await run("snapDim({x:2.4,y:1.25},.1).p.r.id"),'bath')
  await run("planSession().temp.add(planRef('fix','bath'))")
  assert.equal(await run("snapDim({x:1,y:0}).hit"),false)
  await run("planSession().temp.clear();FX('bath').rot=1")
  assert.deepEqual(await run("dimRefPt(DIMS().at(-1).a.r)"),{x:1,y:-3})
  await run("M=blankModel();curLv=0;ensureTypes();addRoom(-8,-8,16,16,'Bath');changed();fit();setTool('dim')")
  await pause()
  await run("addFix({kind:'freetub',id:'t',w:5,d:2.5,rot:0,x:0,y:0});draw()")
  // An unreferenced move should preserve the structural drawing and
  // produce the same fixture geometry as a complete plan refresh.
  assert.deepEqual(await run(`(()=>{
   const layer=svg.querySelector('#floor-items'),before=layer.innerHTML;
   FX('t').x=1;drawMovingItems();
   const moved=layer.innerHTML,kept=layer.isConnected;
   draw();
   const same=moved===svg.querySelector('#floor-items').innerHTML;
   FX('t').x=0;draw();
   return [kept,before!==moved,same]
  })()`),[true,true,true])
  await click(-7.81,0)
  await click(-2.5,0)
  await click(-4,3)
  assert(await run("!!DIMS().at(-1).a.r.w&&DIMS().at(-1).b.r.id==='t'"))
  await run("FX('t').x=1;drawMovingItems()")
  assert.equal(await run("DIMS().at(-1).b.x"),-1.5)
  await run("FX('t').x=0;drawMovingItems()")
  await run("M.cabs=[{id:'c',u:2,t:'door',x:3,y:4,ux:1,uy:0,w:2}];M.furn=[{id:'f',kind:'queen',x:-3,y:4,rot:0,w:3,d:4}]")
  assert.equal(await run("snapDim({x:2,y:4}).p.r.item"),'cab')
  assert.equal(await run("snapDim({x:-3,y:4}).p.r.item"),'furn')
  // A window bay splits the original wall twice, then moves the middle piece.
  assert.deepEqual(await run(`(()=>{
    M=blankModel();curLv=0;ensureTypes()
    addWallSeg({x:0,y:0},{x:24,y:0},.5,'wt-lap')
    const w=M.walls[0],d={id:'sample',dir:'v',at:19,a:{x:20,y:-12,r:0},b:{x:20,y:-.25,r:{w:w.id,s:20,off:-.25}}}
    M.dims=[d]
    const mid=splitWall(w,7),right=splitWall(mid,6)
    const kept=d.b.r.w===right.id&&d.b.r.s===7
    mid.a.y=mid.b.y=2
    // Older projects saved the original station clamped to the first piece.
    d.b.r={w:w.id,s:20,off:-.25};d.b.x=7.25
    dimSync()
    return [kept,d.b.r.w===right.id,d.b.x,dimGeo(d).v]
  })()`),[true,true,20,11.75])
  // An existing offset at the opposite end of a kitchen dimension must
  // survive a small move, even where thicker and thinner walls meet.
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();setTool('select');
   M.rooms=[{id:'kitchen',name:'Kitchen',x:0,y:-5,w:124/12,h:20}];
   addWallSeg({x:0,y:0},{x:0,y:15},6.5/12,'wt-int6');
   addWallSeg({x:124/12,y:-5},{x:124/12,y:15},6.5/12,'wt-int6');
   addWallSeg({x:-9/192,y:-5},{x:-9/192,y:0},7.125/12,'wt-lap');
   M.dims=[{id:'width',dir:'h',at:10,
    a:{x:0,y:3,r:{w:M.walls[0].id,s:3,off:0}},
    b:{x:124/12,y:3,r:{w:M.walls[1].id,s:8,off:0}}}];
   changed();fit()`)
  const width=()=>page.locator('[data-dim="width"] text').textContent()
  assert.equal(await width(),`10'-4"`)
  for(const [inches,expected] of [[.25,`10'-4 1/4"`],[-.5,`10'-3 1/2"`],[1/16,`10'-4 1/16"`]]){
   const preview=await run(`(()=>{
    const before=snapshot();
    if(!moveSeg(M.walls[1].id,-(${inches})/12))return;
    draw();
    const text=svg.querySelector('[data-dim="width"] text').textContent;
    commit(before);return text
   })()`)
   assert.equal(preview,expected)
   assert.equal(await width(),expected)
   assert.equal(await run('M.walls[0].a.x'),0)
   assert.ok(await run(`capturePlan(0,false,()=>[.25,'']).g.includes(${JSON.stringify(expected.replace('-', ' - '))})`))
   if(inches===.25){
    assert.match(await page.locator('.rlab[data-room="kitchen"] [data-sz]').textContent(),/^9'-9 3\/4"/)
    await run("sel={kind:'dim',id:'width'};changedSel()")
    assert.ok((await page.locator('#insp .sub').textContent()).startsWith(expected))
   }
   await run('undo()')
   assert.equal(await width(),`10'-4"`)
  }
  // The short return is just left of the wall. Moving right should
  // never snap back past the starting point to meet that return.
  const [x,y]=await run(`(()=>{
   sel={kind:'wall',id:M.walls[0].id};changedSel();
   const rect=svg.getBoundingClientRect();
   Object.assign(view,{s:54,tx:rect.width/2,ty:rect.height/2-54});draw();
   return [rect.left+view.tx,rect.top+view.ty+54]
  })()`)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+6,y)
  assert.ok(await run("drag?.type==='wmove'&&M.walls[0].a.x>0"))
  await page.mouse.move(x-1,y)
  assert.equal(await width(),`10'-4 1/4"`)
  await page.mouse.up()
  assert.equal(await width(),`10'-4 1/4"`)
  await run('undo()')
  // New connections still make a flush face. Fractional wall lengths
  // must also round-trip through the editable field.
  await run(`M.walls.pop();{const before=snapshot();
   addWallSeg({x:0,y:-5},{x:0,y:0},7.125/12,'wt-lap');commit(before)}
   sel={kind:'wall',id:M.walls[1].id};changedSel()`)
  assert.ok(await run("Math.abs(M.walls[0].a.x-5/192)<EPS"))
  await page.fill('#wlen',`19'-0 9/16"`)
  await page.press('#wlen','Tab')
  assert.equal(await page.inputValue('#wlen'),`19'-0 9/16"`)
  assert.ok(await run('Math.abs(len(M.walls[1])-(19+9/192))<EPS'))
  assert.deepEqual(errors,[])
  console.log('Fixture dimensions, resize, visibility, rotation, wall clearance, cabinets and furniture passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
