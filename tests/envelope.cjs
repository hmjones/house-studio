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
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-20,-14,40,28,'Living');
   addRoofRect(-20,-14,20,14,'gable').pitch=15;
   addLevel();addRoom(-19,-13,38,26,'Loft');changed();fit();setTool('select');
   sel={kind:'room',id:M.rooms.at(-1).id};changedSel()`)
  await page.locator('#rceil .sxb').click({timeout:3000})
  await page.locator('#rceil [data-v=cap]').click({timeout:3000})
  await page.locator('#flatHeight').fill("8'")
  await page.locator('#flatHeight').press('Tab')
  await pause()
  const layout=()=>run(`(()=>{const c=ceilingLayout(M.rooms.at(-1),1);return [c.lines.length,c.at(0,0),c.at(0,10)]})()`)
  assert.deepEqual(await layout(),[2,8,4])
  await run("setMode('3d');build3dMain();R3.group.updateMatrixWorld(true)")
  const ray=()=>run(`new THREE.Raycaster(new THREE.Vector3(1,12,1),new THREE.Vector3(0,1,0)).intersectObject(R3.group,true).find(h=>h.object.isMesh)?.point.y`)
  assert.ok(Math.abs(await ray()-18)<.001)
  await run(`addDormer({x:-6,y:10,roof:M.roofs[0].id,pitch:6,h:3});changed();build3dMain()`)
  assert.ok(await run("addKneeWalls(M.rooms.at(-1),6)")>=3)
  const spans=()=>run(`[-6,6].map(x=>levelArr(1,'walls').some(w=>w.knee&&w.a.y>0&&
    x>Math.min(w.a.x,w.b.x)&&x<Math.max(w.a.x,w.b.x)))`)
  assert.deepEqual(await spans(),[false,true])
  assert.equal(await run('!!dormerGeo(DORS()[0])'),true)
  await run(`switchLevel(0);addPorch(-6,-22,12,8).pitch=3;syncPorches();switchLevel(1);
   M.sections=[{id:'cross',name:'Dormer section',a:{x:6,y:-17},b:{x:6,y:17}}];changed()`)
  const check=()=>run(`(()=>{
   const dm=DORS()[0],room=M.rooms.at(-1),c=ceilingLayout(room,1)
   const a=capturePlan(1,false,()=>[.25]),b=captureRoof(.25)
   const el=['front','rear','left','right','sec:cross'].map(k=>captureElev(k,.25))
   return {mark:schedule().marks[dm.id],old:c.at(-6,9),next:c.at(6,9),breaks:c.lines.length,
    slopes:b.g.match(/[^<>]{1,7}:12/g),valid:[a,b,...el].every(v=>v.g.length>100&&!/NaN|Infinity/.test(v.g)),
    plan:a.g,roof:b.g,views:el.map(v=>v.g)}
  })()`)
  const before=await check()
  await run(`(()=>{const b=snapshot();DORS()[0].x=6;switchLevel(0);M.rooms.find(r=>r.porch).pitch=4;syncPorches();switchLevel(1);commit(b)})()`)
  const after=await check()
  assert.deepEqual(await spans(),[true,false])
  assert.ok(before.valid&&after.valid)
  assert.equal(before.mark,after.mark)
  assert.equal(after.breaks,4)
  assert.equal(before.old,8)
  assert.equal(after.next,8)
  assert.ok(Math.abs(before.next-5.25)<.001&&Math.abs(after.old-5.25)<.001)
  assert.ok(before.slopes.includes('3:12'))
  assert.deepEqual([...new Set(after.slopes)].sort(),['15:12','4:12','6:12'])
  assert.notEqual(before.plan,after.plan)
  assert.notEqual(before.roof,after.roof)
  assert.notEqual(before.views[4],after.views[4])
  await run('undo()')
  assert.equal(await run('DORS()[0].x'),-6)
  assert.deepEqual(await spans(),[false,true])
  await run('redo()')
  assert.equal(await run('DORS()[0].x'),6)
  assert.deepEqual(await spans(),[true,false])
  // An opposite dormer subdivides the face. A short move must restore
  // even a narrow strip of knee wall at the old cheek.
  await run("addDormer({x:6,y:-10,roof:M.roofs[0].id,pitch:6,h:3});changed()")
  const gap=()=>run(`levelArr(1,'walls').filter(w=>w.knee&&w.a.y>0)
   .flatMap(w=>[w.a.x,w.b.x]).sort((a,b)=>a-b).slice(1,3)`)
  const left=await gap()
  assert.equal(left.length,2)
  await run("switchLevel(0);DORS()[0].x+=.75;changed()")
  const right=await gap()
  assert.equal(right.length,2)
  for(let i=0;i<2;i++)assert.ok(Math.abs(right[i]-left[i]-.75)<.00001)
  await run("DORS().pop();DORS()[0].x=6;switchLevel(1);changed()")
  await run(`M.walls.find(w=>w.knee).a.x+=.5;changed()`)
  assert.equal(await run('!!M.rooms.at(-1).kneeRun'),false)
  await run(`setMode('plan');switchLevel(0);addOpening('door',0,14,3,{rec:{d:2,head:'round',ow:5,oh:8},h:7})
    sel={kind:'opening',id:M.openings.at(-1).id};changed();changedSel()`)
  await page.locator('#entryStone .sxb').click({timeout:3000})
  await page.locator('#entryStone [data-v=limestone]').click({timeout:3000})
  assert.equal(await page.getByText('Add stoop and steps',{exact:true}).count(),0)
  await run("addPorch(-4,14,8,4).roof='none';changed()")
  await run("view3.cut=false;setMode('3d');build3dMain()")
  assert.ok(await run(`(()=>{let n=0;R3.group.traverse(m=>{if(m.isMesh&&MAT.limestone&&m.userData.base===MAT.limestone)n++});return n})()`)>4)
  assert.ok(await run("captureElev('front',.25).g.length>500"))
  const diagnostics=await run(`(()=>{
   const roof=M.roofs[0];roof.tails='square'
   const dm=DORS()[0];Object.assign(dm,{wall:true,x:-6,y:14})
   const covers=x=>eaveRuns(roof).some(q=>q.o.y===1&&q.a<x&&q.b>x)
   const previous=[covers(-6),covers(6)]
   dm.x=6;const moved=[covers(-6),covers(6)]
   M.roofs.push({...roof,id:'copy'})
   levelArr(roof.onLv,'walls').push({id:'tall',a:{x:-5,y:2},b:{x:5,y:2},ht:32,t:.5})
   return [previous,moved,reviewRoof(roof)]
  })()`)
  assert.deepEqual(diagnostics[0],[false,true])
  assert.deepEqual(diagnostics[1],[true,false])
  assert.match(diagnostics[2].join(' '),/coincident roof edge/)
  assert.match(diagnostics[2].join(' '),/wall height/)
  // The roof is carried by raised eave walls downstairs. Rendering another
  // floor must still use those walls to decide whether the window fits.
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes()
   addRoom(-8,-12,16,24,'Studio')
   for(const w of M.walls)if(w.a.x===w.b.x)w.ht=14
   Object.assign(addRoofRect(-8,-12,8,12,'gable'),{ridge:'y',pitch:12})
   addLevel();M.walls=[];addRoom(-8,-12,16,24,'Loft')
   addOpening('window',0,12,8,{h:5,sill:2})
   changed();switchLevel(0);build3dMain()`)
  const bearing=()=>run(`(()=>{
   const roof=M.roofs[0],op=levelArr(1,'openings')[0],wall=levelArr(1,'walls').find(w=>w.id===op.wallId)
   const pass=enterLevel(1)
   try{return [plateOff(roof,'x0'),plateOff(roof,'x1'),opFits(op,wall,0),BLOCKED.has(op.id)]}
   finally{exitLevel(pass)}
  })()`)
  assert.deepEqual(await bearing(),[5,5,true,false])
  await run(`M.sections=[{id:'through',name:'Through',a:{x:1,y:-19},b:{x:1,y:19}}]
    M.sheets=[{id:'a',no:'A9',views:[{id:'cut',k:'sec:through'}]}]
    changed();elevOpen('roof')`)
  const marker=page.locator('svg [data-sec="through"]:visible').last()
  await marker.waitFor({timeout:15000})
  const printed=()=>run("vpDraw('roof',.25).inner")
  assert.match(await printed(),/>A9</)
  await run("M.sheets[0].no='A17';changed()")
  assert.match(await printed(),/>A17</)
  assert.ok(await run("!captureRoof(.25,{hide:['sections']}).g.includes('data-sec')"))
  await marker.locator('circle').first().click({force:true})
  await pause()
  assert.equal(await run('SV.md'),'sec:through')
  await run('elevLeave()')
  await run('switchLevel(1);build3dMain()')
  assert.deepEqual(await bearing(),[5,5,true,false])
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-16,-12,32,24,'Studio');
    Object.assign(addRoofRect(-16,-12,16,12,'gable'),{ridge:'x',pitch:12});changed()`)
  assert.equal(await run('gvPlace({x:0,y:-12})'),null)
  assert.ok(await run(`(()=>{
    const hit=gvPlace({x:-16,y:0});if(!hit)return false
    changed();build3dMain()
    const R=captureElev('left',.25).R
    return Object.keys(R.byTag).some(i=>R.tags[i]?.id===hit.v.id&&R.byTag[i].length>0)
  })()`))
  assert.deepEqual(errors,[])
  console.log('Roof and ceiling checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
