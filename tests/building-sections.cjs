const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const sectionDeckCuts=Function(fs.readFileSync('src/building-sections.js','utf8')+';return sectionDeckCuts')()
const sectionJoistEnds=Function(fs.readFileSync('src/section-joists.js','utf8')+';return sectionJoistEnds')()
// A diagonal cut projects both lumber width and center spacing. Direction
// reversals and openings cannot shift the underlying grid.
const grid={component:.5,offset:.25,spacing:12}
assert.deepEqual(sectionJoistEnds(grid,0,5,.125),[[.375,.625],[2.375,2.625],[4.375,4.625]])
assert.deepEqual(sectionJoistEnds({...grid,component:-.5},-5,-3,.125),[[-4.625,-4.375]])
assert.deepEqual(sectionJoistEnds({...grid,component:0},-5,5,.125),[])
function joistCenters(svg,kind,level=0){
 const paths=svg.matchAll(/data-joists="(\w+)" data-level="(\d+)" data-axis="[xy]" d="([^"]+)"/g)
 return [...paths].filter(q=>q[1]===kind&&+q[2]===level).flatMap(q=>
  [...q[3].matchAll(/M([-\d.]+) [-\d.]+H([-\d.]+)/g)].map(m=>(+m[1]+ +m[2])/2))
}
// A transverse cut continues behind the knees, a cut along the eave
// ends with the room, and both leave the stair opening clear.
for(const axis of ['x','y']){
 const along=axis==='x'?'y':'x'
 const p=(x,y)=>({[axis]:x,[along]:y})
 const room={...p(-5,-6),w:axis==='x'?10:12,h:axis==='x'?12:10}
 const ctx={levelArr:()=>[room],RRECTS:r=>[r],stairs:[{lv:0}],secDir:()=>({L:30}),
  sectionFloorBearings:()=>[{axis,min:-20,max:20,l:10,h:11,edges:[{outside:-8,inside:-7.5},{outside:8,inside:7.5}]}],
  stairRects:()=>[{x0:-1,y0:-1,x1:1,y1:1}]}
 const cut=(a,b)=>{
  const v={x:(b.x-a.x)/30,z:(b.y-a.y)/30}
  return sectionDeckCuts({a,b},v,[{},{}],ctx).map(s=>[s.a,s.b,s.plates.length])
 }
 assert.deepEqual(cut(p(-15,0),p(15,0)),[[-8,-1,1],[1,8,1]])
 assert.deepEqual(cut(p(15,4),p(-15,4)),[[-8,8,2]])
 assert.deepEqual(cut(p(7,-15),p(7,15)),[[-6,6,0]])
 assert.deepEqual(cut(p(-15,9),p(15,9)),[])
}
function checkDeck(svg,flip=false,inches=12.5){
 const pieces=[...svg.matchAll(/<rect data-bearing-deck="true" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)]
 assert.equal(pieces.length,1)
 const [x,y,w,h]=pieces[0].slice(1).map(Number)
 assert.ok(Math.abs(h-inches/12)<.0001&&Math.abs(-y-h-10)<.001)
 // Outside faces of the framing, excluding veneer and the roof tails.
 assert.ok(Math.abs(x-(flip?16.3125:-36.578125))<.0001&&Math.abs(w-20.265625)<.0001)
 assert.equal((svg.match(/data-bearing-rafter=/g)||[]).length,2)
 assert.equal((svg.match(/data-bearing-plate=/g)||[]).length,2)
}
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:(fs.readFileSync('index.html','utf8')).replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});if(!localStorage.getItem('houseStudio.v1'))localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/')
 const run=f=>page.evaluate(f=>window.check(f),f)
 if(!process.argv[2])await run(`(()=>{
  M=blankModel();curLv=0;sel=null;ensureTypes();
  const t=wtThick(WT('wt-brick'));
  addRoom(0,0,20,32,'Bedroom',t);
  for(const w of M.walls)w.type='wt-brick';
  addRoofRect(-t/2,-t/2,20+t/2,32+t/2,'gable');
  changed()
 })()`)
 await run("setMode('plan');switchLevel(0);fit()")
 await page.waitForTimeout(650)
 const house=!!process.argv[2]
 await run(house?
  "M.sections=[{id:'a',name:'Section A',a:{x:-42,y:12},b:{x:42,y:12}},{id:'b',name:'Section B',a:{x:1,y:-34},b:{x:1,y:29}}]":
  "M.sections=[{id:'a',name:'Section A',a:{x:-5,y:12},b:{x:25,y:12}},{id:'b',name:'Section B',a:{x:10,y:-5},b:{x:10,y:37}}]")
 await run("M.sheets=[{no:'A8',views:[{k:'sec:a'},{k:'sec:b'}]}];elevOpen('sec:a')")
 const labels=page.locator('.auto-marks [data-kind="Room"]')
 await labels.first().waitFor({timeout:20000})
 const key=await labels.first().getAttribute('data-auto-mark')
 const svg=await run("vpDraw('sec:a',.25).inner")
 assert.doesNotMatch(svg,/NaN|Infinity/)
 assert.match(svg,/FIRST FLOOR/)
 assert.match(svg,/A8/)
 if(house){
  assert.ok(svg.includes('data-framing="cut"')&&svg.includes('data-insulation="schematic"'))
  assert.ok(svg.includes('8\'-0&quot; CLG')||svg.includes('8\'-0" CLG'))
  assert.equal((svg.match(/data-kind="Knee wall height"/g)||[]).length,2)
  assert.ok(svg.includes('>UPPER CEILING<')&&!svg.includes('>UPPER PLATE<'))
  assert.ok(svg.includes('data-opening-framing="header-symbol"'))
  assert.match(svg,/GARAGE/)
  assert.match(svg,/SECOND FLOOR/)
  assert.match(svg,/T.O. FOOTING/)
  assert.match(svg,/Roof pitch/)
  checkDeck(svg)
  for(const kind of ['ceiling','floor']){
   const ends=joistCenters(svg,kind)
   assert.ok(ends.length>20&&ends[0]>-8.61,kind+' ends stay clear of garage slab and upper deck')
   assert.ok(ends.slice(1).every((x,i)=>Math.abs(x-ends[i]-16/12)<.001))
   assert.deepEqual(joistCenters(svg,kind,1),[],'cut runs along the bonus room framing')
  }
  // Change the assembly while keeping the same total roof offset.
  // The placed detail and the cut must both follow the subfloor.
  const changes=await run(`(()=>{
   const r=M.roofs.find(r=>r.floorPlates?.x0&&r.floorPlates?.x1),lv=planLevels()[1]
   const saved=r.floorPlates,{z,deckIn}=lv
   const detail=()=>Array.from(wallSections().all.values()).find(c=>c.r.id===r.id&&c.q.k==='x0')
   const before=detail(),beforeSVG=vpDraw(before.key,1).inner
   try{
    delete r.floorPlates
    r.bearingOffsetIn=14
    lv.z=z-1.5/12
    lv.deckIn=deckIn-1.5
    const after=detail(),changed=vpDraw('sec:a',.25).inner
    const updated=beforeSVG!==vpDraw(before.key,1).inner
    delete r.bearingOffsetIn
    return {changed,updated,delta:before.subfloor-after.subfloor,
     detached:sectionFloorBearings(1).some(s=>s.edges[0].id===r.id)}
   }finally{r.floorPlates=saved;delete r.bearingOffsetIn;lv.z=z;lv.deckIn=deckIn}
  })()`)
  checkDeck(changes.changed,false,11)
  assert.ok(changes.updated&&Math.abs(changes.delta-.125)<.0001&&!changes.detached)
  const linked=await run("M.sheets.push({no:'A11',views:Array.from(wallSections().all.keys(),k=>({k}))});vpDraw('sec:a',.25).inner")
  assert.ok(linked.includes('Wall section reference')&&linked.includes('>A11<'))
  await run("M.sheets.pop()")
  const b=await run("vpDraw('sec:b',.25).inner")
  assert.match(b,/LIVING ROOM/)
  assert.doesNotMatch(b,/SECOND FLOOR|data-bearing-deck|data-joists=/)
  const garage=await run(`(()=>{
   M.sections.push({id:'garage',a:{x:-27,y:-34},b:{x:-27,y:34}})
   try{return vpDraw('sec:garage',.25).inner}finally{M.sections.pop()}
  })()`)
  for(const kind of ['ceiling','floor']){
   const ends=joistCenters(garage,kind,1)
   assert.ok(ends.length>15&&ends.slice(1).every((x,i)=>Math.abs(x-ends[i]-16/12)<.001),
    'one row of '+kind+' joists across the bonus room')
  }
  assert.ok(joistCenters(garage,'floor',1).every(x=>x>6.58),'clear of the stair opening')
  const hidden=await run("M.viewSettings={...M.viewSettings,'sec:a':{heightDims:false}};vpDraw('sec:a',.25).inner")
  assert.ok(!hidden.includes('Knee wall height')&&!hidden.includes('Height dimension'))
  await run("delete M.viewSettings['sec:a']")

 }
 if(!house){
  const check=await run(`(()=>{
   const w=M.walls.find(w=>w.a.x===w.b.x)
   const o={id:'pass',wallId:w.id,type:'opening',s:Math.abs(w.a.y-12),w:4,h:7,side:1,sill:0}
   M.openings.push(o)
   const symbol=()=>vpDraw('sec:a',.25).inner.includes('data-opening-framing="header-symbol"')
   const square=symbol()
   o.passage='round'
   const arch=symbol()
   M.openings.pop()
   return {square,arch}
  })()`)
  assert.deepEqual(check,{square:true,arch:false})
 }
 await run(`M.sheets[0].no='A10';M.elevationEdits={'sec:a':{[${JSON.stringify(key)}]:{labels:['CUSTOM NAME']}}}`)
 const edited=await run("vpDraw('sec:a',.25).inner")
 assert.match(edited,/CUSTOM NAME/)
 assert.match(edited,/A10/)
 const flipped=await run("M.sections[0].flip=true;M.viewSettings={'sec:a':{levels:false,sectionRooms:false,sectionRefs:false,sectionHatch:false}};vpDraw('sec:a',.25).inner")
 assert.doesNotMatch(flipped,/NaN|Infinity|>FIRST FLOOR<|>CUSTOM NAME<|>A10<|data-insulation/)
 assert.match(flipped,/Height dimension/)
 if(house){
  checkDeck(flipped,true)
  for(const kind of ['ceiling','floor']){
   const before=joistCenters(svg,kind),after=joistCenters(flipped,kind).reverse()
   assert.ok(before.length===after.length&&before.every((x,i)=>Math.abs(x+after[i])<.001))
  }
  // Section settings affect all cuts on this level and survive undo.
  const choose=async(id,v)=>{
   await page.locator('#joists-0-'+id+' .sxb').click()
   await page.locator('#joists-0-'+id+' [data-v="'+v+'"]').click()
  }
  await choose('floor-axis','x')
  await choose('ceiling-spacing','24')
  const across=await run("vpDraw('sec:a',.25).inner")
  assert.deepEqual(joistCenters(across,'floor'),[])
  const ends=joistCenters(across,'ceiling')
  assert.ok(ends.length>10&&ends.slice(1).every((x,i)=>Math.abs(x-ends[i]-2)<.001))
  assert.ok(joistCenters(await run("vpDraw('sec:b',.25).inner"),'floor').length>15)
  await run("undo();undo()")
  assert.equal(await run("planLevels()[0].joists==null"),true)
  await page.locator('#view-sectionJoists').click()
  assert.doesNotMatch(await run("vpDraw('sec:a',.25).inner"),/data-joists=/)
 }
 assert.equal(await run('buildingCut'),false)
 assert.deepEqual(errors,[])
 console.log('Building section canvas, sheet references, level cuts, overrides and flip passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
