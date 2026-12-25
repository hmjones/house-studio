const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const sectionDeckCuts=Function(fs.readFileSync('src/building-sections.js','utf8')+';return sectionDeckCuts')()
const bearingDeckLayout=Function(fs.readFileSync('src/bearing-beams.js','utf8')+';return bearingDeckLayout')()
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
 const span={axis,min:-20,max:20,l:10,h:11,edges:[{outside:-8,inside:-7.5},{outside:8,inside:7.5}]}
 const ctx={stairs:[{lv:0}],secDir:()=>({L:30}),floorFraming:()=>bearingDeckLayout([span],[room]),
  stairRects:()=>[{x0:-1,y0:-1,x1:1,y1:1}]}
 const cut=(a,b)=>{
  const v={x:(b.x-a.x)/30,z:(b.y-a.y)/30}
  return sectionDeckCuts({a,b},v,[{},{}],ctx).map(s=>[s.a,s.b,s.plates.length])
 }
 assert.deepEqual(cut(p(-15,0),p(15,0)),[[-8,-1,1],[1,8,1]])
 assert.deepEqual(cut(p(15,4),p(-15,4)),[[-8,8,2]])
 assert.deepEqual(cut(p(7,-15),p(7,15)),[[-6,6,0]])
 assert.deepEqual(cut(p(-15,9),p(15,9)),[])
 // The same overhead bay is shared by two upper rooms, under the
 // positive eave only. Wall orientation and section direction can flip.
 const wall=(id,a,b)=>({id,a,b,t:.5})
 const below={rooms:[{...p(-8,-6),w:axis==='x'?20:12,h:axis==='x'?12:20}],wallTop:w=>w.h??10,
  walls:[wall('back',p(-8,-6),p(12,-6)),wall('front',p(12,6),p(-8,6)),wall('left',p(-8,-6),p(-8,6))],holes:[]}
 const upper=[-6,0].map(y=>({...p(-5,y),w:axis==='x'?10:6,h:axis==='x'?6:10}))
 const layout=(patch={})=>bearingDeckLayout([span],upper,{...below,...patch})
 assert.equal(layout().runs.length,1)
 assert.deepEqual(layout().beams.map(q=>[q.lo,q.hi,q.a,q.b]),[[7.5,8,-6,6]])
 const bearing=wall('right',p(7.75,6),p(7.75,-6))
 assert.equal(layout({walls:[...below.walls,bearing]}).beams.length,0)
 assert.equal(layout({walls:[...below.walls,{...bearing,h:8}]}).beams.length,1)
 assert.equal(layout({walls:below.walls.slice(1)}).beams.length,0)
 assert.equal(layout({holes:[{[axis+'0']:7,[axis+'1']:9,[along+'0']:-1,[along+'1']:2}]}).beams.length,0)
 ctx.floorFraming=()=>layout()
 const hits=(a,b)=>sectionDeckCuts({a,b},{x:(b.x-a.x)/30,z:(b.y-a.y)/30},[{},{}],ctx)
  .flatMap(s=>s.beams.map(q=>[q.a,q.b,q.cross]))
 assert.deepEqual(hits(p(15,2),p(-15,2)),[[-8,-7.5,true]])
 assert.deepEqual(hits(p(7.75,-15),p(7.75,15)),[[-6,6,false]])
 assert.deepEqual(hits(p(7,-15),p(7,15)),[])
 assert.deepEqual(hits(p(-12,-9),p(12,9)),[[9.375,10,true]])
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
 const beamKey=await run("svg.querySelector('[data-bearing-beam]')?.dataset.bearingBeam")
 // The plan's fast zoom must hold the rows together, clear of the dashed
 // edge and the section cut. Exercise both rotations and both label sides.
 const rows=await run(`(()=>{
  const root=svg.querySelector('#panwrap'),saved=view.s;
  const test=document.createElementNS(svg.namespaceURI,'g');
  root.appendChild(test);
  try{
   for(const axis of ['x','y'])for(const side of [-1,1]){
    const along=axis==='x'?'y':'x',pt=(x,y)=>({[axis]:x,[along]:y});
    const room={...pt(side>0?-20:-8,0),w:28,h:28};
    const beam={id:'test',room,axis,along,a:0,b:24,lo:-.25,hi:.25};
    test.innerHTML+=bearingBeamPlanSVG([beam],{toS:p=>({x:p.x*S_REF,y:p.y*S_REF}),
     scale:S_REF,esc,planShows:()=>true,sections:[{a:pt(-20,7),b:pt(20,7)}],subtract})
   }
   holdPlanLabels(test);
   return [18,11,7,4,27].map(s=>{
    view.s=s;viewFast();
    return [...test.children].map((g,index)=>{
     const inverse=g.getScreenCTM().inverse();
     const boxes=[...g.querySelectorAll('text')].filter(t=>t.getClientRects().length).map(t=>{
      const b=t.getBBox(),m=inverse.multiply(t.getScreenCTM());
      return {l:m.a*b.x+m.e,r:m.a*(b.x+b.width)+m.e,t:m.d*b.y+m.f,b:m.d*(b.y+b.height)+m.f}
     });
     // Measured from midspan, the cut at 7' is +5' after rotating a
     // vertical beam to read bottom-up, and -5' on a horizontal beam.
     return boxes.every((box,i)=>(index%2?box.t>.25*S_REF:box.b<-.25*S_REF)&&
      (index<2?box.r<5*S_REF:box.l>-5*S_REF)&&(!i||box.t>=boxes[i-1].b))?boxes.length:-1
    })
   })
  }finally{test.remove();view.s=saved;viewFast()}
 })()`)
 assert.deepEqual(rows,[2,3,3,0,2].map(n=>Array(4).fill(n)))
 if(house){
  assert.ok(beamKey)
  const plan=await run("vpDraw('lv:0',.25).inner")
  assert.equal((plan.match(/data-bearing-beam=/g)||[]).length,1)
  assert.match(plan,/data-bearing-beam="[^"]+"[^>]*rotate\(-90\)[^>]*><path d="M[^"]+M[^"]+"[^>]*stroke-dasharray/)
  assert.match(plan,/LOAD BEARING LVL — TO BE VERIFIED<\/text><text[^>]*>BY STRUCTURAL ENGINEER/)
  assert.match(plan,/>GARAGE<\/text><text[^>]*>12' - 6" CLG/)
  for(const key of ['lv:1','el:0','fdn'])assert.doesNotMatch(await run("vpDraw('"+key+"',.25).inner"),/data-bearing-beam=/)
  const checks=await run(`(()=>{
   const {room,a,b,lo,hi}=floorFraming(1,true).beams[0]
   const saved=M.viewSettings
   const visible=opt=>{
    M.viewSettings={...saved,'plan:0':opt}
    return vpDraw('lv:0',.25).inner.includes('data-bearing-beam')
   }
   try{return [room.name,a,b,lo,hi,visible({bearingBeams:false}),visible({cutHeight:12})]}
   finally{M.viewSettings=saved}
  })()`)
  assert.deepEqual(checks.map(v=>typeof v==='number'?+v.toFixed(4):v),['GARAGE',5.5,29.1274,-16.7708,-16.3125,false,false])
  // A full-height wall underneath replaces the suggested LVL. Removing
  // that support restores the same annotation without touching the roof.
  const supported=await run(`(()=>{
   const {a,b,lo,hi}=floorFraming(1,true).beams[0],x=(lo+hi)/2
   const w={id:'test-support',type:'wt-int6',t:6.5/12,a:{x,y:a},b:{x,y:b}}
   M.walls.push(w)
   try{return floorFraming(1,true).beams.length}
   finally{M.walls.pop()}
  })()`)
  assert.equal(supported,0)
  assert.equal(await run("floorFraming(1,true).beams[0].id"),beamKey)
  await page.locator('#view-bearingBeams').uncheck()
  assert.equal(await run("svg.querySelectorAll('[data-bearing-beam]').length"),0)
  await page.locator('#view-bearingBeams').check()
  assert.equal(await run("svg.querySelectorAll('[data-bearing-beam]').length"),1)
 }else assert.equal(beamKey,undefined)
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
  assert.match(svg,/>GARAGE<\/text><text[^>]*>12'-6(?:"|&quot;) CLG/)
  assert.match(svg,/SECOND FLOOR/)
  assert.match(svg,/T.O. FOOTING/)
  assert.match(svg,/Roof pitch/)
  checkDeck(svg)
  assert.equal((svg.match(/data-bearing-beam=/g)||[]).length,1)
  assert.ok(svg.includes('data-bearing-beam="'+beamKey+'" d="M-16.7708 -10H-16.3125V-10.9792'))
  assert.ok(svg.includes('data-auto-mark="section-beam-'+beamKey+'" data-kind="Bearing beam"'))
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
  assert.match(changes.changed,/data-bearing-beam="[^"]+" d="M-16.7708 -10H-16.3125V-10.8542/)
  assert.ok(changes.updated&&Math.abs(changes.delta-.125)<.0001&&!changes.detached)
  const linked=await run("M.sheets.push({no:'A11',views:Array.from(wallSections().all.keys(),k=>({k}))});vpDraw('sec:a',.25).inner")
  assert.ok(linked.includes('Wall section reference')&&linked.includes('>A11<'))
  await run("M.sheets.pop()")
  const b=await run("vpDraw('sec:b',.25).inner")
  assert.match(b,/LIVING ROOM/)
  assert.doesNotMatch(b,/SECOND FLOOR|data-bearing-deck|data-bearing-beam|data-joists=/)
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
  const hidden=await run("M.viewSettings={...M.viewSettings,'sec:a':{heightDims:false,bearingBeams:false}};vpDraw('sec:a',.25).inner")
  assert.doesNotMatch(hidden,/data-bearing-beam|LOAD BEARING LVL/)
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
  assert.ok(flipped.includes('data-bearing-beam="'+beamKey+'" d="M16.3125 -10H16.7708V-10.9792'))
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
 console.log('Building sections, bearing beams, sheet references, level cuts, overrides and flip passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
