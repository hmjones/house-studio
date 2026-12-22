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
  page.setDefaultTimeout(4000)
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(0,0,24,16,'House');const roofTest=addRoofRect(0,0,24,16,'gable');sel={kind:'roof',id:roofTest.id};changed();renderInsp()`)
  await page.click('#editFootprint')
  await page.click('#fpNotch')
  await page.fill('#fpOffset','-1')
  await page.click('#fpMove')
  await page.click('#fpApply')
  const area=()=>run("roofFaces(M.roofs[0]).faces.reduce((s,f)=>s+parea(f),0)")
  assert.equal(await area(),442)
  assert.equal(await run("roofFaceAt(12,0)"),null)
  assert.equal(await run("JSON.parse(snapshot()).roofs[0].outline.length"),8)
  await run("undo()")
  assert.equal(await area(),468)
  await run("redo()")
  assert.equal(await area(),442)
  await run("setMode('3d');build3d();sel={kind:'roof',id:M.roofs[0].id};renderInsp()")
  await page.click('#editFootprint')
  await page.click('#fpReset')
  await page.click('#fpPoint')
  const corner=await page.locator('#footprintEditor [data-node="1"]').boundingBox()
  await page.mouse.move(corner.x+6,corner.y+6)
  await page.mouse.down()
  await page.mouse.move(corner.x+6,corner.y+46,{steps:4})
  await page.mouse.up()
  await page.click('#fpApply')
  assert.equal(await run("M.roofs[0].outline.length"),5)
  assert.ok(await area()<468)
  await page.click('#editFootprint')
  await page.click('#fpReset')
  await page.fill('#fpOffset','-20')
  await page.click('#fpMove')
  assert.ok(await page.isDisabled('#fpApply'))
  await page.click('#fpUndo')
  assert.ok(await page.isEnabled('#fpApply'))
  await page.click('#fpCancel')
  assert.equal(await run("M.roofs[0].outline.length"),5)
  for(const type of ['hip','gable','shed','flat']){
   const a=await run(`(()=>{
    const r={...M.roofs[0],type:'${type}',outline:[[0,0],[.5,0],[.5,.25],[1,.25],[1,1],[0,1]]}
    const {B,faces}=joinedRoofFaces(r),E=B.E
    const slabData=slab(faces,r.th,E)
    if(!slabData.V.every(Number.isFinite))throw Error('invalid roof mesh')
    return faces.reduce((s,f)=>s+parea(f),0)/((E.x1-E.x0)*(E.y1-E.y0))
   })()`)
   assert.ok(Math.abs(a-.875)<1e-6,type)
  }
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes();
   {
    const host=addRoofRect(0,0,30,18,'gable');
    const wing=addRoofRect(6,-12,20,0,'gable');
    Object.assign(wing,{join:host.id,ridge:'y'});
    sel={kind:'roof',id:wing.id};changed();renderInsp()
   }`)
  const tip=()=>run("Math.max(...roofFaces(M.roofs[1]).faces.flat().map(p=>p[1]))")
  const before=await tip()
  assert.ok(before>0)
  await page.click('#editFootprint')
  await page.click('#fpNotch')
  await page.click('#fpApply')
  assert.ok(Math.abs(await tip()-before)<1e-6)
  assert.equal(await run("roofFaceAt(13,-12,M.roofs[1].id)"),null)
  // A shed already joins the side gable. Its edited high edge stops
  // short of the upper slope and has a wall stop until explicitly joined.
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;M.wallH=10;ensureTypes();
   {
    stashActive();LVL().push({name:'Level 2',z:11,h:3,stk:3,walls:[],openings:[],rooms:[],cabs:[]});
    const upper=Object.assign(addRoofRect(9.5,-9.296875,32,9.296875,'gable'),{onLv:1,ridge:'x',pitch:12});
    const side=Object.assign(addRoofRect(15.7,-30,32,-9.296875,'gable'),{onLv:0,ridge:'y',join:upper.id});
    Object.assign(addRoofRect(10.75,-17.3,16.25,-9.1,'shed'),{onLv:0,pitch:8,high:'y1',ends:{y1:'wall'},
     join:side.id,outline:[[0,0],[1,0],[1,.786],[0,.786]]});
    switchLevel(1);addWallSeg({x:9.5,y:-9},{x:32,y:-9},wtThick(WT('wt-lap')),'wt-lap');
    switchLevel(0);changed()
   }`)
  const highEdge=()=>run(`(()=>{
   const [upper,side,r]=M.roofs,{B,faces}=roofFaces(r)
   return Math.max(...roofWallClip(r,faces,B).flat().map(p=>p[1]))
  })()`)
  const stop=await highEdge()
  assert.ok(stop < -11)
  await run("addJoin(M.roofs[2],M.roofs[0]);changed()")
  assert.deepEqual(await run("M.roofs[2].joins2.map(j=>j.side)"),['y1'])
  assert.ok(await run("M.roofs[2].join===M.roofs[1].id"))
  const edge=await highEdge()
  // At the seam the rising 8/12 shed and 12/12 upper roof coincide.
  assert.ok(edge > -9.296875)
  assert.ok(Math.abs((10.75+(edge+17.3)*8/12)-(14.75+edge+9.296875))<1e-6)
  await run("delete M.roofs[2].joins2;changed()")
  assert.equal(await highEdge(),stop)
  assert.deepEqual(errors,[])
  console.log('Roof footprint editing, undo, invalid outlines and roof meshes passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
