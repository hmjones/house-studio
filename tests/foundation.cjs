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
  // A room rectangle spanning an angled recess must not hide exterior walls.
  await run("M="+JSON.stringify(JSON.parse(fs.readFileSync('tests/models/boxj.json','utf8')).model)+";curLv=0;ensureTypes();changed();fit();pbGo('fdn')")
  await pause()

  const joined=async count=>{
   const result=await run(`(()=>{
    const f=fdnCalc(),rings=k=>foundationPath(f.stems.map(q=>q[k])).split("M").length-1
    return [f.stems.length,rings('wallRing'),rings('footRing')]
   })()`)
   assert.deepEqual(result,[count,2,2])
  }
  await joined(8)
  assert.equal(await run("fdnCalc().stems.filter(q=>q.vt).length"),8)
  // At rest, use the same ink and finish patterns as the level plans.
  const checkPlanInk=markup=>{
   const colors=new Set(markup.match(/#[\da-f]{6}\b/gi))
   for(const color of colors){
    const rgb=color.slice(1).match(/../g).map(v=>parseInt(v,16))
    assert.ok(Math.max(...rgb)-Math.min(...rgb)<=12,'Unexpected plan color '+color)
   }
  }
  for(const [face,pattern] of [['brick','mBrick'],['stone','mStone']]){
   await run(`M.fdn.face='${face}';M.planDetail='fine';changed();draw()`)
   checkPlanInk(await run('svg.innerHTML'))
   assert.ok(await page.locator('#plan .wdet [fill="url(#'+pattern+')"]').count())
   const sheet=await run('capturePlan(0,true,()=>[.25]).g')
   checkPlanInk(sheet)
   assert.match(sheet,/fill="url\(#exth\)"/)
  }
  await run("M.planDetail='medium';draw()")
  assert.ok(await page.locator('#plan .wdet [fill="#fff"]').count())
  assert.equal(await page.locator('#plan .wdet [fill="url(#mStone)"]').count(),0)
  await run("M.planDetail='coarse';draw()")
  assert.equal(await page.locator('#plan .wdet').count(),0)
  assert.ok(await page.locator('#plan path[fill="#1d1e20"]').count())
  await run("M=blankModel();curLv=0;ensureTypes();addRoom(-18,-12,24,20,'Living');addRoom(6,-6,12,20,'Kitchen');addRoom(-6,8,12,6,'Foyer');changed();fit();pbGo('fdn')")
  await pause()

  await joined(8)
  const click=async expr=>{
   const [x,y]=await coords(expr)
   await page.mouse.click(x,y);await pause()
  }
  const coords=expr=>run(`(()=>{const r=svg.getBoundingClientRect(),f=fdnCalc(),q=f.stems[0],p=toS(${expr});return [p.x+r.left,p.y+r.top]})()`)
  const input=async(id,value)=>{
   const el=page.locator('#fd-'+id)
   await el.fill(value);await el.press('Tab');await pause()
  }
  const wall='q.P(4,q.c)'
  const original=await run("JSON.stringify(M.walls)")
  await click(wall)
  assert.equal(await run("sel.part"),'wall')
  assert.equal(await page.locator('[data-fd-grip] circle').getAttribute('fill'),'#2f55d4')
  await page.locator('[data-fd-grip]').click()
  assert.equal(await run("sel.part"),'wall')
  await input('t','10"')
  assert.equal(await run("fdnCalc().stems[0].t"),10/12)
  assert.equal(await run("fdnCalc().stems[1].t"),8/12)
  await input('offset','-2"')
  assert.equal(await run("fdnCalc().stems[0].offset"),-2/12)
  await joined(8)
  await click('q.P(4,q.c+.8)')
  assert.equal(await run('sel.part'),'foot')
  await input('fwid','30"')
  assert.equal(await run("fdnCalc().stems[0].fwid"),2.5)
  await page.locator('#fdOther').click()
  assert.equal(await run("JSON.stringify(M.walls)"),original)
  const stem=()=>run(`(()=>{
   const q=fdnCalc().stems[0],w=W(q.wallIds[0]);
   return [w.a.y,w.b.y,q.a.y,q.fa.y].map(y=>Math.round(y*12000))
  })()`)
  const initial=await stem()
  const moved=async inches=>{
   assert.deepEqual(await stem(),initial.map(v=>v-inches*1000))
   assert.equal(await run("fdnCalc().stems[0].offset"),-2/12)
  }
  await page.keyboard.press('ArrowUp');await pause()
  await moved(1)
  const dragBy=async(expr,dx,dy)=>{
   const [x,y]=await coords(expr),s=await run('view.s')
   await page.mouse.move(x,y);await page.mouse.down()
   await page.mouse.move(x+dx*s,y+dy*s,{steps:4});await page.mouse.up();await pause()
  }
  await dragBy(wall,0,-.5)
  await moved(7)
  await joined(8)
  await run("undo()")
  await moved(1)
  await run("redo();stashActive();M=JSON.parse(snapshot());changed();build3dMain()")
  await moved(7)
  await click(wall)
  assert.doesNotMatch(await run("capturePlan(0,true,()=>[.25]).g"),/data-foundation=|#7da5ff88/)
  await page.locator('#fdReset').click()
  assert.equal(await run("fdnCalc().stems[0].offset"),0)
  assert.equal(await run("fdnCalc().stems[0].fwid"),2.5)
  await joined(8)
  // Both halves of a split source wall carry a single generated stem.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');
   const top=M.walls.find(w=>w.a.y===-9&&w.b.y===-9);
   splitWall(top,16);changed();fit();pbGo('fdn');
   const q=fdnCalc().stems.find(q=>q.wallIds.length===2);
   sel={kind:'foundationPart',part:'wall',id:q.id};changedSel()`)
  await page.keyboard.press('Shift+ArrowDown');await pause()
  assert.deepEqual(await run('foundationPart(fdnCalc(),sel.id).wallIds.map(id=>W(id).a.y)'),[-8.5,-8.5])
  await joined(4)
  await run("M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');addPorch(-9,9,18,7);changed();fit();pbGo('fdn')")
  await pause()

  await joined(4)
  assert.deepEqual(await run('[fdnCalc().girders.length,fdnCalc().piers.length]'),[0,0])
  // Retain a previously positioned girder and its individually edited pier.
  await run("M.fdn={gpos:[0],parts:{'pier:x:0:0:1':{size:1.25}}};changed()")
  assert.equal(await run('fdnCalc().piers.length'),1)
  await click('f.piers[0]')
  assert.equal(await run("sel.part"),'pier')
  await input('size','14"')
  await dragBy('f.piers[0]',.5,0)
  assert.ok(await run("Math.abs(fdnCalc().piers[0].at-fdnCalc().piers[0].home-.5)<1e-6"))
  await click('({x:f.piers[0].x+.83,y:f.piers[0].y})')
  assert.equal(await run("sel.part"),'pad')
  await input('w','28"')
  assert.equal(await run('fdnCalc().piers[0].w'),28/12)
  await dragBy('({x:-12,y:f.gpos[0]})',0,1)
  assert.equal(await run('sel.kind'),'girder')
  assert.equal(await run('fdnCalc().piers[0].y'),1)
  assert.equal(await run('fdnCalc().piers[0].size'),14/12)
  await page.locator('#gauto').click()
  assert.equal(await run('fdnCalc().piers[0].y'),0)
  assert.equal(await run('fdnCalc().piers[0].size'),14/12)
  assert.equal(await run('fdnCalc().pads.length'),0)
  assert.ok(await run('fdnCalc().skirts.length>0'))
  assert.equal(await page.locator('#plan [data-pstep], #plan [data-part="post"]').count(),0)
  assert.doesNotMatch(await run('capturePlan(0,true,()=>[.25]).g'),/data-pstep|data-prpart="ppost"/)
  const level=await run('capturePlan(0,false,()=>[.25]).g')
  assert.match(level,/data-pstep/)
  assert.match(level,/data-prpart="ppost"/)
  await click('({x:0,y:-5})')
  assert.equal(await run("sel.kind"),'fdn')
  await run("M.fdn.type='basement';changed();fit()")
  assert.equal(await run('fdnCalc().piers.length'),0)
  await click(wall)
  await input('t','12"')
  await run("saveNow();window.saved=PID;newProject(false);openProject(window.saved);pbGo('fdn')")
  assert.equal(await run("fdnCalc().stems[0].t"),1)
  await run("M.fdn.type='crawl';changed()")
  assert.equal(await run("fdnCalc().piers[0].size"),14/12)
  await run("M.fdn.type='slab';changed();build3dMain()")
  await joined(4)
  assert.equal(await run('fdnCalc().piers.length'),0)
  await run("M.fdn.type='none';changed()")
  assert.equal(await page.locator('[data-foundation]').count(),0)
  await run("sample();curLv=0;ensureTypes();changed();fit();pbGo('fdn')")
  await joined(8)
  await click('f.pads.find(p=>p.chim)')
  assert.equal(await run('sel.kind'),'chim')
  await click('({x:f.pads[0].x+f.pads[0].chim.w/2+.5,y:f.pads[0].y})')
  assert.equal(await run('sel.part'),'pad')
  await input('d','72"')
  assert.equal(await run('fdnCalc().pads[0].d'),6)

  // A split strip, a crossing wall footing and an overlapping pad have
  // one outer boundary and four clear bays. No seam at the split or pad.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-12,20,24,'Living');
    M.fdn={type:'slab',drawn:[
     {kind:'foot',id:'left',a:{x:-10,y:0},b:{x:-5,y:0},t:2},
     {kind:'foot',id:'right',a:{x:-5,y:0},b:{x:10,y:0},t:2},
     {kind:'wall',id:'cross',a:{x:0,y:-12},b:{x:0,y:12},t:.67,fwid:2}
    ]};changed();fit();pbGo('fdn')`)
  const volume=await run('fdnCalc().stats.cy')
  await run("M.fdn.drawn.push({kind:'pad',id:'pad',x:4,y:0,w:2,d:2});changed();draw()")
  assert.equal(await run('fdnCalc().stats.cy'),volume)
  assert.deepEqual(await run('fdnCalc().footings().map(poly=>poly.length)'),[5])
  assert.equal(await page.locator('#plan [data-footings]').count(),1)
  assert.equal(await page.locator('#plan [data-fd-item] rect[stroke-dasharray]:not([stroke="none"])').count(),0)
  await click('({x:-7,y:0})')
  assert.equal(await run('sel.id'),'left')
  await click('({x:7,y:0})')
  assert.equal(await run('sel.id'),'right')
  // Both ends of the porch front meet their returns, including the dashed
  // footing beyond the deck. The veneer stays on the original deck edge.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-12,20,24,'Living');
   addPorch(-9,-21,18,9);M.fdn={face:'brick'};M.planDetail='fine';changed();fit();pbGo('fdn')`)
  await pause()
  const porchCorners=()=>run(`(()=>{
   const f=fdnCalc(),front=f.skirts.find(q=>q.o.y===-1),same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-6;
   return [-1,1].every((sign,i)=>{
    const side=f.skirts.find(q=>q.o.x===sign);
    return same(front.footRing[i],{x:sign*(9+side.c+side.fwid/2),y:-21-front.c-front.fwid/2})&&
     same((front.veneerRing||front.wallRing)[i],{x:sign*9,y:-21})&&
     ['wallRing','footRing','gapRing','veneerRing'].every(k=>!front[k]||
      same(front[k][i],side[k][0])&&same(front[k][3-i],side[k][3]))
   })
  })()`)
  assert.ok(await porchCorners())
  assert.equal(await run('fdnCalc().skirts.length'),3)
  // Sample visible joints below the floor, clear of the central stairs.
  // The porch rowlock sits 3 inches lower than the house rowlock.
  for(const [md,top] of [['front',0],['rear',-.25]]){
   const [courses,joints,cap]=await run(`(()=>{
    const d=captureElev('${md}',1/DPI),a=d.R.lines[1],top=${top};
    let courses=0,joints=0,cap=0;
    for(let i=0;i<a.length;i+=4){
     const x=Math.abs(a[i]+d.off),z=a[i+1]+d.cy,h=a[i+3]-a[i+1];
     if(Math.abs(h)<.001&&z<-1&&Math.abs(a[i+2]-a[i])>2)courses++;
     if(x<5||x>8||Math.abs(a[i+2]-a[i])>.001)continue;
     if(z<-1&&Math.abs(Math.abs(h)-8/36)<.01)joints++;
     if(Math.abs(Math.max(z,z+h)-top)<.01&&Math.abs(Math.abs(h)-4/12)<.01)cap++
    }
    return [courses,joints,cap]
   })()`)
   assert.ok(courses>=4&&joints>=8&&cap>=8,md+' masonry '+[courses,joints,cap])
  }
  assert.ok(await run('(()=>{const f=fdnCalc();return [...f.stems,...f.skirts].every(q=>q.gap===1/12&&q.gapRing&&q.veneerRing)})()'))
  assert.match(await run('capturePlan(0,true,()=>[.25]).g'),/fill="url\(#mBrick\)"/)
  // Measure the actual front meshes through a slice clear of the steps.
  const layers=await run(`(()=>{
   build3dMain();R3.group.updateMatrixWorld(true);
   const spans=[];
   R3.group.traverse(m=>{
    if(!m.isMesh||m.userData.merged||!m.userData.tag?.porchId)return;
    const {min,max}=new THREE.Box3().setFromObject(m);
    if(min.x<6&&max.x>6&&min.y<-1.3&&max.y>-1.3&&min.z<-19)
     spans.push([min.z,max.z].map(z=>(z+21)*12))
   });
   return spans.sort((a,b)=>a[0]-b[0])
  })()`)
  assert.equal(layers.length,2)
  const expected=[0,3.625,4.625,12.625]
  layers.flat().forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<.001))
  const section=page.locator('#insp .fd-section')
  const masonryTop=page.getByLabel('Masonry top above floor')
  await click('({x:-8.85,y:-17})')
  assert.equal(await run('sel.part'),'wall')
  assert.match(await page.locator('#insp h4').innerText(),/Porch foundation wall/)
  assert.equal(await masonryTop.count(),0)
  assert.equal(await section.locator('svg.wsec').count(),1)
  assert.match(await section.innerText(),/12 5\/8" total[\s\S]*Brick veneer\s*3 5\/8"\s*Air gap\s*1"\s*Concrete block\s*8"/)
  await input('t','10"')
  assert.match(await section.innerText(),/14 5\/8" total/)
  assert.ok(await porchCorners())
  await click(wall)
  assert.match(await section.innerText(),/12 5\/8" total/)
  // The foundation supplies the default, while a selected wall owns its override.
  const setTop=async value=>{
   await masonryTop.fill(value);await masonryTop.press('Tab');await pause()
  }
  const selectedWall=await run('sel.id')
  const checkTops=async(local,shared)=>{
   const [value,...stems]=await run('([FDN().baseTop,...fdnCalc().stems.map(q=>[q.id,q.vtop-q.base])])')
   assert.equal(value,shared)
   assert.ok(stems.length>1&&stems.some(([id])=>id===selectedWall))
   for(const [id,z] of stems)assert.equal(z,id===selectedWall?local:shared)
  }
  const follow=page.locator('#fbtop-default')
  assert.ok(await masonryTop.isVisible())
  assert.match(await page.locator('#fbtop-scope').innerText(),/Follows foundation/)
  await setTop('18"')
  assert.equal(await run('sel.id'),selectedWall)
  await checkTops(1.5,0)
  assert.ok(await follow.isVisible())
  await setTop("9'")
  await checkTops(1.5,0)
  await page.locator('#fdBack').click()
  assert.equal(await masonryTop.inputValue(),`0'-0"`)
  await setTop('12 1/2"')
  await checkTops(1.5,12.5/12)
  await click(wall)
  assert.equal(await masonryTop.inputValue(),`1'-6"`)
  // Zero is an explicit height. Only removing the override resumes following.
  await setTop('0')
  await checkTops(0,12.5/12)
  await run('undo()')
  await checkTops(1.5,12.5/12)
  await run('redo()')
  const savedWall=await run('window.HouseStudio.getProject().model')
  await page.evaluate(m=>window.HouseStudio.loadProject(m,'test-ledge'),savedWall)
  await run("pbGo('fdn');fit()")
  await pause()
  await checkTops(0,12.5/12)
  await click(wall)
  await input('t','10"')
  await follow.click()
  await checkTops(12.5/12,12.5/12)
  assert.equal(await run('FDN().parts[sel.id].t'),10/12)
  assert.equal(await follow.count(),0)
  await setTop('6"')
  await page.locator('#fdReset').click()
  await checkTops(12.5/12,12.5/12)
  assert.equal(await run('FDN().parts?.[sel.id]'),undefined)
  await page.locator('#fdBack').click()
  await setTop('0')
  await checkTops(0,0)
  await run("M.fdn.face='stone';changed();draw()")
  await click(wall)
  assert.ok(await masonryTop.isVisible())
  await click('({x:-8.85,y:-17})')
  assert.match(await section.innerText(),/Stone veneer\s*4"\s*Air gap\s*1"/)
  assert.ok(await porchCorners())
  await run("M.fdn.face='parged';changed();draw()")
  await click(wall)
  assert.match(await section.innerText(),/Parged block/)
  assert.equal(await masonryTop.count(),0)
  assert.doesNotMatch(await section.innerText(),/Air gap|veneer/)
  assert.ok(await porchCorners())
  await run(`M.fdn.face='brick';M.fdn.drawn=[{kind:'wall',id:'manual',a:{x:-8,y:-6},b:{x:-2,y:-6},t:8/12,fwid:2}];changed();draw()`)
  await click('({x:-5,y:-6.6})')
  assert.equal(await run('sel.id'),'manual')
  assert.match(await section.innerText(),/Brick veneer[\s\S]*Air gap/)
  await page.locator('#fdFlip').click()
  assert.ok(await run('fdnCalc().items[0].veneerRing.every(p=>p.y>-6)'))
  await run('undo()')
  assert.ok(await run('fdnCalc().items[0].veneerRing.every(p=>p.y<-6)'))
  // Pick both the porch and house veneer through the actual 3D canvas.
  await run("setMode('3d');setTool('select');build3dMain()")
  await pause()
  const click3=async(x,z)=>{
   await run(`R3.userMoved=true;R3.controls.target.set(${x},-1.3,${z});
    R3.persp.position.set(${x},.5,${z}-10);R3.controls.update();render3(true)`)
   await pause()
   const p=await run(`(()=>{const b=R3.renderer.domElement.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`)
   await page.mouse.click(...p);await pause()
   assert.equal(await run('sel.part'),'wall')
   assert.match(await section.innerText(),/Brick veneer[\s\S]*Air gap/)
   assert.ok(await run('MESHES(R3.group).some(m=>m.userData.tag?.id===sel.id&&m.visible&&m.material===R3.m.sel)'))
  }
  await click3(6,-21)
  assert.ok(await run('sel.porchId'))
  await page.locator('#fdPorch').click()
  assert.equal(await run('sel.kind'),'room')
  assert.ok(await run('MESHES(R3.group).some(m=>m.userData.tag?.porchId===sel.id&&m.visible&&m.material===R3.m.sel)'))
  await click3(9.65,-12)
  assert.equal(await run('!!sel.porchId'),false)
  const facing=()=>run("W(foundationPart(fdnCalc(),sel.id).wallIds[0]).a.y")
  const beforeNudge=await facing()
  await page.keyboard.press('ArrowUp');await pause()
  assert.notEqual(await facing(),beforeNudge)
  assert.equal(await run("foundationPart(fdnCalc(),sel.id).offset"),0)
  await page.keyboard.press('ArrowDown');await pause()
  assert.ok(Math.abs(await facing()-beforeNudge)<1e-6)
  assert.ok(await masonryTop.isVisible())
  await setTop("2'")
  assert.equal(await run('foundationPart(fdnCalc(),sel.id).vtop'),2)
  assert.equal(await run('FDN().baseTop'),0)
  await run("const source=foundationPart(fdnCalc(),sel.id).w;W(source.id).type='wt-brick';ensureTypes();changed()")
  assert.equal(await run('foundationPart(fdnCalc(),sel.id).full'),true)
  assert.equal(await masonryTop.count(),0)
  // The garage rises from its own slab. Even below Level 1, a raised ledge
  // must stop at a window sill, and only the edited wall gets the higher cap.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-8,20,16,'Garage');
   M.fdn={face:'brick',baseTop:.5};
   Object.assign(M.rooms[0],{floorType:'slab',slabOffset:-2.5});
   addOpening('window',0,-8,4,{sill:-1.5,h:4});
   const q=fdnCalc().stems.find(q=>q.w.id===M.openings[0].wallId);
   sel={kind:'foundationPart',id:q.id,part:'wall'};changed();changedSel()`)
  await setTop('18"')
  assert.deepEqual(await run(`(()=>{
   const fd=fdnCalc(),q=foundationPart(fd,sel.id);
   return [q.base,q.vtop,q.cuts[0]?.[2],q.vsegs.length,...fd.stems.filter(s=>s!==q).map(s=>s.vtop)]
  })()`),[-2.5,-1,-1.5,2,-2,-2,-2])
  await run("M.rooms[0].slabOffset=-2;changed()")
  assert.equal(await run('foundationPart(fdnCalc(),sel.id).vtop'),-.5)
  // The midpoint is against the house even after the porch extends
  // beyond the corner. Only the exposed part needs a return.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,0,22,12,'Living');
   addRoom(-10,-10,10,10,'Wing');addPorch(0,-16,12,16);
   M.fdn={face:'brick'};changed()`)
  const returns=depth=>run(`(()=>{
   const p=M.rooms.find(r=>r.porch);p.h=${depth};p.y=-p.h;changed();
   const fd=fdnCalc(),side=fd.skirts.filter(q=>q.o.x===-1);
   return side.map(q=>[q.w.a.y,q.w.b.y,q.cap1>q.cap0,q.vs1>q.vs0,q.footRing.length])
  })()`)
  assert.deepEqual(await returns(16),[[-16,-10,true,true,4]])
  assert.deepEqual(await returns(24),[[-24,-10,true,true,4]])
  assert.deepEqual(await returns(8),[])
  console.log('Foundation joins, wall layers, default and per-wall ledges, porch corners, selections, linked supports, drag, nudge, reset and undo passed')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
