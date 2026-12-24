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
  const open=async key=>{
   await page.locator('#pb [data-k="'+key+'"]').first().click()
   await pause()
   assert.equal(await run('pbCur()'),key)
   assert.equal(await page.locator('#insp .drawing-view').count(),1)
  }
  const choose=async(field,value)=>{
   await page.locator('#view-'+field+' .sxb').click()
   await page.locator('#view-'+field+' [data-v="'+value+'"]').click()
   await pause()
  }
  const dimTool=async()=>{
   await page.locator('#tabs [data-tab="annotate"]').click()
   await page.locator('#ribbon [data-tool="dim"]').click()
   await pause()
  }
  const planClick=async(x,y)=>{
   const p=await run(`(()=>{const r=svg.getBoundingClientRect(),pt=toS({x:${x},y:${y}});return [r.left+pt.x,r.top+pt.y]})()`)
   await page.mouse.click(...p)
   await pause()
  }
  // Older projects can contain global preferences, including automatic dimensions.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-12,-8,24,16,'Living');
   addOpening('window',0,8,3);addLevel();addRoom(-4,-4,8,8,'Study');
   switchLevel(0);M.autoDims=true;M.fdn={face:'brick'};changed();fit()`)
  await pause()
  assert.equal(await page.locator('[data-act="autodims"],[data-act="roomtags"],[data-act="optags"],[data-fd-button="above"],#adim').count(),0)
  await open('lv:0')
  const legacy=await run('svg.innerHTML')
  await run('delete M.autoDims;draw()')
  assert.ok(await run('svg.innerHTML')===legacy)
  await page.fill('#cut-height',"1'")
  await page.press('#cut-height','Enter')
  await page.check('#view-overhead')
  assert.equal(await page.locator('#plan [data-opening-above]').count(),1)
  assert.equal(await run('planOpeningVisible(M.openings[0])'),false)
  await open('lv:1')
  assert.equal(await run('planCut()'),4)
  await open('lv:0')
  assert.equal(await run('planCut()'),1)
  await page.uncheck('#view-overhead')
  await page.fill('#cut-height',"4'")
  await page.press('#cut-height','Enter')
  assert.equal(await run('planOpeningVisible(M.openings[0])'),true)
  await choose('overlay','1')
  assert.equal(await page.locator('#plan [data-underlay="1"]').count(),1)
  await choose('detail','medium')
  await choose('roomTag','name')
  await page.locator('#view-showTags').click()
  assert.equal(await run("drawingOptions('plan:0').showTags"),true)
  await open('lv:1')
  assert.equal(await page.locator('#view-detail .sxb').innerText(),'Fine')
  assert.equal(await page.locator('#view-showTags').isChecked(),false)
  assert.equal(await page.locator('#plan [data-underlay="0"]').count(),1)
  await choose('overlay','fdn')
  assert.equal(await page.locator('#plan [data-underlay="fdn"]').count(),1)
  await choose('detail','coarse')
  assert.equal(await page.locator('#plan .wdet').count(),0)
  await open('lv:0')
  assert.equal(await page.locator('#view-detail .sxb').innerText(),'Medium')
  assert.equal(await page.locator('#view-roomTag .sxb').innerText(),'Name only')
  assert.equal(await page.locator('#view-showTags').isChecked(),true)
  assert.equal(await page.locator('#plan [data-underlay="1"]').count(),1)
  await planClick(0,-8)
  assert.equal(await run('sel.kind'),'wall')
  await open('lv:0')
  await dimTool()
  await planClick(-12,-8);await planClick(12,-8);await planClick(0,-10)
  assert.equal(await run('DIMS().length'),1)
  const levelDim=await run('DIMS()[0].id')
  await open('fdn')
  assert.equal(await run('DIMS().length'),0)
  await choose('overlay','off')
  await dimTool()
  assert.equal(await run('pbCur()'),'fdn')
  const corners=await run("fdnCalc().stems.find(w=>w.o.y===-1).veneerRing.slice(0,2)")
  for(const p of corners)await planClick(p.x,p.y)
  await planClick(0,-10.5)
  assert.equal(await run('DIMS().length'),1)
  assert.ok(await run('DIMS()[0].a.r.fd && DIMS()[0].b.r.fd'))
  const fDim=await run('DIMS()[0].id')
  assert.notEqual(fDim,levelDim)
  await open('fdn')
  assert.equal(await page.locator('#plan [data-underlay]').count(),0)
  await planClick(0,-10.5)
  assert.equal(await run('sel.kind'),'dim')
  await page.locator('#insp #del').click()
  assert.equal(await run('DIMS().length'),0)
  await run('undo()')
  assert.equal(await run('DIMS()[0].id'),fDim)
  await open('lv:1')
  assert.equal(await run('DIMS().length'),0)
  await open('lv:0')
  assert.equal(await run('DIMS()[0].id'),levelDim)
  const print=async (li,fdn)=>run('capturePlan('+li+','+fdn+',()=>[.25]).g')
  const floor=await print(0,false),foundation=await print(0,true)
  assert.ok(floor.includes(levelDim)&&!floor.includes(fDim))
  assert.ok(foundation.includes(fDim)&&!foundation.includes(levelDim))
  assert.doesNotMatch(floor+foundation,/data-underlay/)
  await run('stashActive();M=JSON.parse(snapshot());changed()')
  assert.equal(await run('DETAIL()'),'medium')
  await open('ev:front')
  const ready=async()=>page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevationViewKey(SV.md)'),null,{timeout:12000})
  await ready()
  assert.match(await run('EV.svg.textContent'),/MAIN PLATE/)
  const fine=await run('EV.svg.innerHTML.length')
  await choose('detail','medium')
  await page.locator('#view-levels').click()
  await ready()
  assert.doesNotMatch(await run('EV.svg.textContent'),/MAIN PLATE/)
  assert.ok(await run('EV.svg.innerHTML.length')<fine)
  assert.equal(await page.locator('#view-shadows').isChecked(),false)
  await page.locator('#view-shadows').click()
  await ready()
  assert.equal(await run("EV.svg.querySelector('.elevation-shadow')?.getAttribute('href').startsWith('data:image/png')"),true)
  assert.ok(await run("vpDraw('front',.25).inner.includes('elevation-shadow')"))
  await open('ev:right')
  await ready()
  assert.equal(await page.locator('#view-shadows').isChecked(),false)
  assert.equal(await run("EV.svg.querySelector('.elevation-shadow')"),null)
  assert.equal(await page.locator('#view-levels').isChecked(),true)
  assert.equal(await page.locator('#view-detail .sxb').innerText(),'Fine')
  await open('ev:front')
  assert.equal(await page.locator('#view-shadows').isChecked(),true)
  await page.locator('#view-shadows').click()
  await ready()
  assert.equal(await run("EV.svg.querySelector('.elevation-shadow')"),null)
  assert.equal(await page.locator('#view-levels').isChecked(),false)
  assert.equal(await page.locator('#view-detail .sxb').innerText(),'Medium')
  await ready()
  // Snap a dimension to two visible elevation edges, then place it in free space.
  const before=await run("vpKey('front',.25)")
  await dimTool()
  const refs=await run(`(()=>{
   const ends=EV.data.front.ends,pts=[];
   for(let i=0;i<ends.length;i+=2)pts.push([ends[i],ends[i+1]]);
   pts.sort((a,b)=>a[0]-b[0]);
   const a=pts[0],b=pts[pts.length-1];
   return [a,b,[(a[0]+b[0])/2,Math.max(...pts.map(p=>p[1]))+1]]
  })()`)
  for(const q of refs){
   const pt=await run(`(()=>{const r=stage.getBoundingClientRect(),p=mkW2S(${JSON.stringify(q)});return [p.x+r.left,p.y+r.top]})()`)
   await page.mouse.click(...pt)
   await pause()
  }
  assert.equal(await run("ENOTES().filter(n=>n.view==='front'&&n.k==='dim').length"),1)
  assert.notEqual(await run("vpKey('front',.25)"),before)
  await open('ev:right')
  await ready()
  assert.equal(await run("mkSvg.querySelectorAll('.an').length"),0)
  await open('ev:front')
  await ready()
  assert.equal(await run("mkSvg.querySelectorAll('.an').length"),1)
  await run("addRoofRect(-12,-8,12,8,'gable');changed()")
  await open('ev:roof')
  await choose('overlay','0')
  await ready()
  assert.equal(await run("EV.svg.querySelectorAll('[data-underlay]').length"),1)
  await open('fdn')
  assert.equal(await page.locator('#plan [data-underlay]').count(),0)
  // Removing a floor keeps the exterior datum separate from navigable plans.
  await run(`pbGo('lv:0');M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   addRoom(-16,-12,32,24,'House',.6);for(const w of M.walls)w.type='wt-lap';
   stashActive();addLevel();M.wallH=3;
   addWallSeg({x:0,y:-12},{x:0,y:12},.375,'wt-int4');
   addOpening('window',-16,0,3,{sill:2,h:4});
   const roof=Object.assign(addRoofRect(-16.3,-12.3,16.3,12.3,'gable'),{onLv:1,ridge:'x',pitch:12});
   addDormer({roof:roof.id,x:0,y:roof.y0,wall:true,curb:-2});changed();renderPB()`)
  const remove=async mode=>{
   await page.locator('#pb [data-k="lv:1"]').click({button:'right'})
   await page.locator('#ctx .dz').click()
   assert.ok(await page.locator('#deleteLevel [value=keep]').isChecked())
   if(mode==='lower')await page.locator('#deleteLevel [value=lower]').check()
   await page.locator('#deleteLevel button[value='+(mode==='cancel'?'cancel':'delete')+']').click()
   await pause()
  }
  const levels=()=>run('[planLevels().length,curLv,RPL(M.roofs[0]),DORS().length]')
  await remove('cancel')
  assert.deepEqual(await levels(),[2,1,14,1])
  assert.ok(await run('dormerPieces().some(p=>p.win)'),'Level 2 cuts the dormer')
  await remove('keep')
  assert.deepEqual(await levels(),[1,0,14,1])
  assert.equal(await page.locator('#pb [data-k="lv:1"]').count(),0)
  assert.deepEqual(await run('[M.attic.walls.length,M.attic.openings.length,vpOK("lv:1")]'),[4,1,false])
  await run('undo()')
  assert.deepEqual(await run('[M.levels.length,M.levels[1].walls.length]'),[2,5])
  await run('redo();stashActive();M=JSON.parse(snapshot());changed();build3dMain()')
  assert.deepEqual(await levels(),[1,0,14,1])
  await run('addLevel()')
  assert.deepEqual(await levels(),[2,1,14,1])
  assert.equal(await run('M.walls.length'),4)
  await remove('lower')
  assert.deepEqual(await levels(),[1,0,10,1])
  assert.equal(await run('!!M.attic'),false)
  await open('lv:0')
  assert.equal(await run('dormerLevel(dormerGeo(DORS()[0]))'),0)
  assert.equal(await run('dormerPieces().length'),0)
  assert.deepEqual(await run('dormerAreas()'),{})
  assert.equal(await page.locator('#plan [data-dorm],#plan [data-dormer-above]').count(),0)
  await page.click('#plan-visibility summary')
  await page.locator('[data-category="dormersAbove"]').check()
  const above=page.locator('#plan [data-dormer-above]')
  assert.equal(await above.count(),1)
  assert.equal(await above.getAttribute('pointer-events'),'none')
  assert.ok(await above.getAttribute('stroke-dasharray'))
  assert.ok(await run('capturePlan(0,false,()=>[.25]).g.includes("data-dormer-above")'))
  await page.locator('[data-category="dormersAbove"]').uncheck()
  assert.equal(await above.count(),0)
  assert.deepEqual(await levels(),[1,0,10,1])
  assert.deepEqual(errors,[])
  // The cut is a drawing preference. The slider previews without writing to the model.
  const geometry=()=>run('JSON.stringify([M.walls,M.roofs,DORS(),dormerAreas()])')
  const original=await geometry()
  await page.check('#view-overhead')
  assert.equal(await above.count(),1)
  await page.uncheck('#view-overhead')
  const slider=page.locator('#cut-slider')
  const setCut=async h=>{
   await page.fill('#cut-height',h+"'")
   await page.press('#cut-height','Enter')
   await pause()
  }
  const top=await run('dormerHead(DORS()[0])')
  const atWindow=Math.floor(top-1)
  await slider.evaluate((el,h)=>{el.value=h*12;el.dispatchEvent(new Event('input'))},atWindow)
  assert.equal(await run("drawingOptions('plan:0').cutHeight"),4)
  assert.equal(await page.locator('#plan [data-dormer-window]').count(),1)
  await slider.evaluate(el=>el.dispatchEvent(new Event('change')))
  assert.equal(await run('planCut()'),atWindow)
  assert.ok(await run('capturePlan(0,false,()=>[.25]).g.includes("data-dormer-window")'))
  await setCut(Math.floor(top)+1)
  assert.equal(await page.locator('#plan [data-dormer-window]').count(),0)
  assert.ok(await page.locator('#plan [data-wall-below]').count())
  await choose('depth','cut')
  assert.equal(await page.locator('#plan [data-wall-below]').count(),0)
  await setCut(Math.ceil(top)+2)
  assert.equal(await page.locator('#plan [data-dorm]').count(),0)
  assert.equal(await geometry(),original)
  await run('M=JSON.parse(snapshot());changed();draw()')
  assert.equal(await run('planCut()'),Math.ceil(top)+2)
  // A roofed floor should not sprout full-height walls through its roof.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-12,32,24,'House');
   addRoofRect(-16,-12,16,12,'gable');changed();addLevel();renderPB()`)
  assert.deepEqual(await run('[curLv,M.walls.length,M.roofs[0].onLv??0]'),[1,0,0])
  const stackAction=async label=>{
   await page.locator('#pb [data-k="lv:1"]').click({button:'right'})
   await page.locator('#ctx').getByText(label,{exact:true}).click()
  }
  await stackAction('Copy exterior walls from below')
  assert.equal(await run('M.walls.length'),4)
  await stackAction('Remove copied exterior walls')
  assert.deepEqual(await run('[M.walls.length,levelArr(0,"walls").length]'),[0,4])
  await run('undo()')
  assert.equal(await run('M.walls.length'),4)
  assert.equal(await run('M.walls[0].ht=7;copiedShell(1)'),false)
  // The underside of a 12:12 roof reaches an 8 ft ceiling 8 ft
  // uphill of its plate. The cut plane must not change those lines.
  await run(`M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   addRoom(-12,-14,24,28,'Garage');
   Object.assign(addRoofRect(-12,-14,12,14,'gable'),{onLv:0,ridge:'y',pitch:12,th:.75});
   changed();addLevel();switchLevel(1);M.wallH=8;
   addRoom(-10,-12,20,24,'Bonus');changed();fit();draw()`)
  assert.deepEqual(await run(`(()=>{const rooms=M.rooms;M.rooms=[];
   try{return withPlanRoofs(ceilingBreaks)}finally{M.rooms=rooms}
  })()`),[],'Knee walls alone should not create a ceiling')
  const breaks=await run('withPlanRoofs(ceilingBreaks)')
  assert.equal(breaks.length,2)
  const x=await run('12-(lvZ(1)+8-RPL(M.roofs[0]))')
  for(const [a,b] of breaks){
   assert.ok(Math.abs(Math.abs(a.x)-x)<.001&&a.x===b.x)
   assert.equal(Math.abs(a.y-b.y),24)
  }
  assert.ok(await run("capturePlan(1,false,()=>[.25]).g.includes('data-ceiling-breaks')"))
  await run("setDrawingOption(planKey(),'cutHeight',5)")
  assert.deepEqual(await run('withPlanRoofs(ceilingBreaks)'),breaks)
  await run("setDrawingOption(planKey(),'ceilingBreaks',false);draw()")
  assert.equal(await page.locator('[data-ceiling-breaks]').count(),0)
  // The lower dormer ceiling has a separate break from the room ceiling.
  const flat=await run(`(()=>{
   const r=M.roofs[0],dm=addDormer({roof:r.id,x:-11,y:0,type:'shed',pitch:3,h:5,curb:.5,ceil:'flat'});
   dm.ceil='flat';changed();
   const g=dormerGeo(dm),c=dormerCeiling(dm,g);
   const x=dm.x+c.cut,lines=withPlanRoofs(ceilingBreaks);
   dm.ceil='roof';changed();
   const sloped=withPlanRoofs(ceilingBreaks);
   dm.ceil='flat';dm.h+=lvZ(1)+8-c.top(c.cut);changed();
   const flush=withPlanRoofs(ceilingBreaks);
   M.dormers=[];changed();
   return {x,lines,sloped,flush}
  })()`)
  const across=(lines,x)=>lines.some(([a,b])=>Math.abs(a.x-x)<.001&&Math.abs(b.x-x)<.001&&a.y*b.y<0)
  assert.ok(flat.x< -x&&across(flat.lines,flat.x)&&across(flat.lines,-x),JSON.stringify(flat))
  assert.ok(!across(flat.sloped,flat.x))
  const returns=(lines,end)=>lines.filter(([a,b])=>Math.abs(a.y-b.y)<.001&&Math.abs(b.x-end)<.001)
  assert.equal(returns(flat.lines,flat.x).length,2)
  assert.equal(returns(flat.flush,-x).length,2)
  assert.ok(!across(flat.flush,-x),'No line across a continuous flat ceiling')
  assert.equal(await run("M.rooms[0].ceil='vault';withPlanRoofs(ceilingBreaks).length"),0)
  assert.equal(await run("switchLevel(0);withPlanRoofs(ceilingBreaks).length"),0)
  console.log('View settings, sheets, elevations, level deletion, attic preservation and undo passed')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
