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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');
    addOpening('door',0,9,3,{rec:{d:2,head:'round'}})
    sel={kind:'opening',id:M.openings[0].id};changed();fit();setTool('select');changedSel()`)
  assert.equal(await page.getByText('Add stoop and steps',{exact:true}).count(),0)
  await run(`(()=>{const p=addPorch(-10,9,20,7);
   Object.assign(p,{roof:'shed',rail:'wood',colStyle:'round',colMax:7});
   sel={kind:'room',id:p.id};changed();changedSel()})()`)
  const roof=async style=>{
   await page.locator('#insp [aria-label="Roof shape"] [data-shape="'+style+'"]').click()
   await pause()
  }
  const height=async value=>{
   await page.fill('#porch-height',value)
   await page.press('#porch-height','Enter')
   await pause()
  }
  const chooseProfile=async name=>{
   await page.locator('[data-hip-profile="'+name+'"]').click();await pause()
  }
  const inspect=()=>run(`(()=>{
   const p=M.rooms.find(r=>r.porch),s=porchStep(p)
   const plan=capturePlan(0,false,()=>[.25]).g
   build3dMain()
   const tags=new Set()
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.tag)tags.add(m.userData.tag.kind)})
   return {roof:p.roof,posts:porchPosts(p).length,style:p.colStyle,step:[s.mid,s.w],
    beam:plan.includes('data-prpart="pbeam"'),column:plan.includes('data-prpart="ppost"'),
    pads:fdnCalc().pads.filter(a=>a.post).length,rails:porchRails(p).length,
    cover:M.roofs.some(r=>r.porchOf===p.id),tags:[...tags]}
  })()`)
  const before=await inspect()
  assert.ok(before.posts&&before.beam&&before.column&&before.cover&&before.tags.includes('pbeam'))
  // Exercise both directions of a porch resize with a recessed door,
  // including widths where the regular layout puts a post at its center.
  const rows=await run(`(()=>{
   const p=M.rooms.find(r=>r.porch),o=M.openings[0],w=W(o.wallId);
   const saved={x:p.x,w:p.w},rows=[];
   for(const width of [10,16,22,12,20]){
    p.x=-width/2;p.w=width;
    const posts=porchPosts(p),front=posts.filter(q=>q.y>15).map(q=>q.x).sort((a,b)=>a-b);
    rows.push({flush:posts.filter(q=>Math.abs(q.y-q.s/2-(9+w.t/2))<1e-6).length,
     clear:posts.every(q=>Math.abs(q.x)-q.s/2>=recGeo(o,w).W/2),
     spaced:front.length>=2&&front.every((x,i)=>!i||x-front[i-1]<=p.colMax+.001)})
   }
   Object.assign(p,saved);return rows
  })()`)
  for(const row of rows)assert.deepEqual(row,{flush:2,clear:true,spaced:true})
  // A full-width entry should stay open across a one-sided resize.
  const entry=await run(`(()=>{
   const p=M.rooms.find(r=>r.porch),saved={...p},o=M.openings[0],rec=o.rec;
   delete o.rec;
   Object.assign(p,{x:-5,w:10,colMax:8,colS:10/12,st:{full:true}});
   const front=()=>porchPosts(p).filter(q=>q.y>15).map(q=>q.x).sort((a,b)=>a-b);
   const compact=front();
   porchEdge(p,'x1',7,false);
   const wide=front();
   porchEdge(p,'x1',5,false);
   p.noPost=[[0,p.y+p.h-p.colS/2]];
   porchEdge(p,'x1',7,false);
   const manual=front();
   porchEdge(p,'x1',5,false);
   delete p.noPost;delete p.st;Object.assign(p,saved);o.rec=rec;
   return {compact,wide,manual}
  })()`)
  assert.equal(entry.compact.length,2)
  assert.equal(entry.wide.length,4)
  assert.ok(entry.wide.every(x=>Math.abs(x)-5/12>=2.5))
  assert.equal(entry.manual.length,2)
  await roof('none')
  const open=await inspect()
  assert.equal(open.roof,'none')
  assert.equal(await page.locator('#porch-height').count(),0)
  assert.ok(!open.cover&&!open.posts&&!open.beam&&!open.column&&!open.pads)
  assert.ok(open.step.every((v,i)=>Math.abs(v-before.step[i])<1e-9))
  assert.ok(open.rails)
  for(const k of ['pbeam','pceil','ppost','pbracket'])assert.ok(!open.tags.includes(k),k)
  for(const k of ['pdeck','prail','pstep'])assert.ok(open.tags.includes(k),k)
  assert.equal(await page.locator('#insp [data-porch-part=pbeam], #insp #psupport').count(),0)
  await run('undo()')
  assert.equal((await inspect()).posts,before.posts)
  await run('redo()')
  assert.equal((await inspect()).posts,0)
  await run("sel={kind:'room',id:M.rooms.find(r=>r.porch).id};changedSel()")
  await roof('gable')
  const back=await inspect()
  assert.equal(back.posts,before.posts)
  assert.equal(back.style,'round')
  assert.ok(back.beam&&back.tags.includes('pbeam'))

  // Widen a shed porch past the end of a stacked gable wall with a window.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-9,-14,18,28,'Living');addLevel();
   addOpening('window',0,14,3,{sill:2.5,h:5});
   Object.assign(addRoofRect(-9.297,-14.297,9.297,14.297,'gable'),{onLv:1,ridge:'y',pitch:10});
   switchLevel(0);window.porch=addPorch(-7,14,14,8);
   Object.assign(porch,{roof:'shed',pitch:4});sel={kind:'room',id:porch.id};
   INK=true;changed();fit();setMode('3d');setTool('select');changedSel();build3dMain()`)
  await pause()
  await run(`R3.userMoved=true;R3.controls.target.set(0,9,9);
   R3.persp.position.set(43,29,88);R3.controls.update();render3(true)`)
  const checkWall=async()=>{
   const state=await run(`(()=>{
    const win=levelArr(1,'openings')[0],wall=levelArr(1,'walls').find(w=>w.id===win.wallId)
    R3.group.updateMatrixWorld(true)
    const ray=new THREE.Raycaster(new THREE.Vector3(4,14,24),new THREE.Vector3(0,0,-1))
    const face=ray.intersectObject(R3.group,true).some(h=>h.object.isMesh&&
     h.object.userData.tag?.id===wall.id&&Math.abs(h.point.z-(14+wall.t/2))<.01)
    return {face,blocked:BLOCKED.has(win.id)}
   })()`)
   assert.deepEqual(state,{face:true,blocked:false})
  }
  const point=(x,z,y=-.25)=>run(`(()=>{
   const v=new THREE.Vector3(${x},${y},${z}).project(R3.persp)
   const r=R3.renderer.domElement.getBoundingClientRect()
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  const dragEdge=async(from,to)=>{
   await page.mouse.move(...await point(...from));await page.mouse.down()
   await page.mouse.move(...await point(...to),{steps:3});await pause()
  }
  // Cast through the center of the live label to check where it sits at grade.
  const dimension=()=>run(`(()=>{
   const svg=document.querySelector('.model-grips'),labels=svg.querySelectorAll('text')
   const box=labels[0].parentNode.querySelector('rect').getBoundingClientRect(),v=svg.getBoundingClientRect()
   const ray=new THREE.Raycaster()
   ray.setFromCamera({x:(box.left+box.right-2*v.left)/v.width-1,y:1-(box.top+box.bottom-2*v.top)/v.height},R3.persp)
   const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),FDN().ffh),new THREE.Vector3())
   return {labels:[...labels].map(t=>t.textContent),x:p.x,z:p.z}
  })()`)
  await checkWall()
  await dragEdge([7,18],[13,18])
  assert.equal(await run('porch.w'),20)
  await checkWall()
  const width=await dimension()
  assert.deepEqual(width.labels,[await run('fmt(porch.w)')])
  const lastStep=await run('(()=>{const s=fdnCalc().steps[0];return s.edge+(s.n-1)*s.tr})()')
  assert.ok(width.z>lastStep&&width.x>-7&&width.x<13)
  await page.mouse.up();await pause()
  assert.equal(await page.locator('.model-grips text').count(),0)
  await checkWall()
  await dragEdge([3,22],[3,24])
  const depth=await dimension()
  assert.deepEqual(depth.labels,[await run('fmt(10)')])
  assert.ok(depth.x>13&&depth.z>14&&depth.z<24)
  await page.mouse.up();await pause()

  // Pull a ten-foot-deep porch around the corner, then reverse the same
  // drag and re-grab the return. The length is independent of the depth.
  await run(`porch.rail='wood';porchEdge(porch,'x1',21);changed();build3dMain();
   R3.controls.target.set(8,6,16);R3.persp.position.set(53,28,46);R3.controls.update();render3(true)`)
  await pause()
  const [x,z]=await run('wrapGrips(porch).map(g=>[g.u,g.n])[0]')
  const wrapLength=()=>run('porchWings(porch)[0]?.h??0')
  const toLength=async length=>{
   await page.mouse.move(...await point(x,z-length));await pause()
   assert.equal(await wrapLength(),length)
  }
  await dragEdge([x,z],[x,z-2])
  assert.equal(await wrapLength(),2)
  assert.equal(await page.locator('.model-grips circle[r="11"]').count(),1)
  assert.deepEqual((await dimension()).labels,[await run('fmt(2)')])
  for(const length of [5,11,4,2,1.75])await toLength(length)
  await page.mouse.up();await pause()
  await checkWall()
  await dragEdge([x,z-1.75],[x,z-.75])
  assert.equal(await wrapLength(),.75)
  await page.mouse.up();await pause()
  assert.deepEqual(await run(`(()=>{
   const group=porchGroup(porch),edge=porch.x+porch.w-porch.colS/2
   const posts=group.flatMap(r=>porchPosts(r)).filter(p=>Math.abs(p.x-edge)<.01)
   const rails=group.flatMap(r=>porchRails(r)).filter(q=>q.run.k==='x1')
   return [posts.length,rails.length]
  })()`),[3,2])
  const field=page.locator('#insp [data-wlen]')
  await field.fill('2\' 5"');await field.press('Enter');await pause()
  assert.ok(Math.abs(await wrapLength()-29/12)<.001)
  await roof('hip')
  assert.equal(await wrapLength(),10)
  // The hip at the end and the two slopes meeting above the house corner
  // meet at the same height with a consistent pitch.
  const heights=await run(`(()=>{
   const b=porchWings(porch)[0],roof=M.roofs.find(r=>r.porchOf===b.id)
   return roofFacesRaw(roof).faces.map(f=>f.find(p=>
    Math.hypot(p[0]-b.wrapWall,p[1]-porch.y)<.001)?.[2])
  })()`)
  assert.equal(heights.length,3)
  assert.ok(heights.every(Number.isFinite)&&Math.max(...heights)-Math.min(...heights)<.001)
  await height("8' 6")
  await chooseProfile('Curved')
  const wrap=await run(`M.roofs.filter(r=>r.porchOf).map(r=>{
   const {faces,B}=roofFacesRaw(r)
   return [RPL(r),r.hipCurve,B.yr,faces.length,planRoofFaces(r).faces.length]
  })`)
  assert.equal(wrap.length,2)
  assert.ok(wrap.every(([z,k,peak,n,plan])=>z===8.5&&k===78&&peak===wrap[0][2]&&n>plan))
  await chooseProfile('Straight')
  await page.locator('#porch-height-reset').click()
  assert.ok(await run("M.roofs.filter(r=>r.porchOf).every(r=>!r.hipCurve&&RPL(r)===M.wallH)"))
  const minimum=page.locator('#insp .note').filter({hasText:'Minimum wrap'})
  assert.equal(await page.locator('#ppi').inputValue(),'8/12')
  assert.ok((await minimum.textContent()).includes(await run('fmt(10)')))
  assert.ok(await run(`M.roofs.filter(q=>q.porchOf).every(q=>shedPlanes(q).every(
   f=>Math.abs(Math.hypot(f.a,f.b)*12-8)<.001))`))
  await field.fill('2');await field.press('Enter');await pause()
  assert.equal(await wrapLength(),10)
  assert.equal(await field.inputValue(),await run('fmt(10)'))
  await dragEdge([x,z-10],[x,z-4])
  assert.equal(await wrapLength(),10)
  await toLength(12);await toLength(10)
  await page.mouse.up();await pause()
  await run("setPorchSize(porch,'d',11);changed();setMode('plan');fit();changedSel()")
  await pause()
  assert.equal(await wrapLength(),11)
  const planDrag=async(selector,delta)=>{
   const b=await page.locator(selector).boundingBox(),s=await run('view.s')
   const u=b.x+b.width/2,v=b.y+b.height/2
   await page.mouse.move(u,v);await page.mouse.down()
   await page.mouse.move(u,v+delta*s,{steps:4});await page.mouse.up();await pause()
  }
  const endGrip='[data-pedge="y0"]'
  await planDrag(endGrip,8)
  assert.equal(await wrapLength(),11)
  await planDrag(endGrip,11)
  assert.equal(await wrapLength(),0)
  assert.ok(Math.abs(await run("porch.x+porch.w-wrapPlan(porch,'x1').uc"))<.001)
  await run("porchEdge(porch,'x1',22);changed();fit();changedSel()")
  await planDrag('[data-pwrap="x1"]',-2.5)
  assert.equal(await wrapLength(),11)
  await roof('shed')
  assert.equal(await minimum.count(),0)
  await planDrag(endGrip,11-1.25)
  assert.equal(await wrapLength(),1.25)
  await roof('flat')
  assert.equal(await wrapLength(),1.25)
  await roof('none')
  await planDrag(endGrip,-1.25)
  assert.equal(await wrapLength(),2.5)
  await field.fill('0');await field.press('Enter');await pause()
  assert.equal(await wrapLength(),0)
  await run('undo();window.porch=M.rooms.find(q=>q.porch&&!q.wrapOf)')
  assert.equal(await wrapLength(),2.5)
  await run('redo();window.porch=M.rooms.find(q=>q.porch&&!q.wrapOf)')
  assert.equal(await wrapLength(),0)
  // A short side wall can take a shed return but can't fit the full hip.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-15,-4,30,8,'Living');
   window.porch=addPorch(-12,4,24,10);porch.roof='hip';changed()`)
  assert.equal(await run("wrapDragTo(porch,'x0',2)"),false)
  await run(`porch.roof='shed';wrapDragTo(porch,'x0',2);
   sel={kind:'room',id:porch.id};changed();changedSel()`)
  await roof('hip')
  assert.equal(await run('porch.roof'),'shed')
  assert.equal(await wrapLength(),2)
  await run("setPorchSize(porch,'d',6);changed()")
  await roof('hip')
  assert.equal(await wrapLength(),6)
  await run("setPorchSize(porch,'d',10);changed()")
  assert.equal(await wrapLength(),await run('porch.h'))
  assert.ok(await wrapLength()<9)
  // A three-sided porch hip. Pitches and sweep must survive refitting the porch.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-14,-10,28,20,'Living');addLevel();switchLevel(0);
   window.porch=addPorch(-4.5,10,9,4);Object.assign(porch,{roof:'hip',pitch:6});
   sel={kind:'room',id:porch.id};changed();fit();setMode('3d');setTool('select');changedSel();
   window.hip=()=>M.roofs.find(r=>r.porchOf===porch.id);
   exRoof(hip()).set(exteriorOptions('roof').find(f=>f.name==='Standing seam copper'));
   changed();build3dMain();R3.userMoved=true;R3.controls.target.set(0,8,12);
   R3.persp.position.set(7,14,35);R3.controls.update();render3(true)`)
  assert.ok(await page.isChecked('#hipLink'))
  const straight=await run('roofFaces(hip()).B.yr')
  await chooseProfile('Curved')
  await page.locator('#hipLink').uncheck()
  await page.fill('#hipSidePitch','9/12')
  await page.locator('#hipSidePitch').press('Enter')
  await pause()
  const checkHip=async()=>{
   const data=await run(`(()=>{
    const r=hip(),{B,faces}=roofFaces(r),{E}=B,base=RPL(r)+r.th,mid=(B.F.y1+E.y0)/2
    const edges=new Map(),key=p=>p.map(v=>Math.round(v*1e5)).join(',')
    for(const f of faces)for(let i=0;i<f.length;i++){
     const a=f[i],b=f[(i+1)%f.length]
     if(Object.keys(E).some(s=>[a,b].every(q=>Math.abs(q[s[0]==='x'?0:1]-E[s])<1e-6)))continue
     const k=[key(a),key(b)].sort().join('|');edges.set(k,(edges.get(k)||0)+1)
    }
    return {pitches:roofPlanes(r,B).map(q=>[q.s,12*q.p]).sort(),top:B.yr,
     eaves:eaveRuns(r).map(q=>q.z),area:faces.reduce((s,f)=>s+parea(f),0),
     footprint:(E.x1-E.x0)*(E.y1-E.y0),joined:[...edges.values()].every(n=>n===2),
     curved:faces.some(f=>f.side==='y1'&&f.some(q=>Math.abs(q[1]-mid)<1e-5&&q[2]<(B.yr+base)/2-.1))}
   })()`)
   assert.deepEqual(data.pitches,[['x0',9],['x1',9],['y1',6]])
   assert.equal(data.eaves.length,3)
   assert.equal(new Set(data.eaves).size,1)
   assert.ok(Math.abs(data.area-data.footprint)<1e-6&&data.joined&&data.curved)
   return data
  }
  assert.equal((await checkHip()).top,straight)
  // A curved porch hip uses the same projection options as a house hip.
  for(const mode of ['equal','level']){
   await page.locator('#hipEaveMode .sxb').click()
   await page.locator('#hipEaveMode [data-v="'+mode+'"]').click()
   await pause()
   const ratio=await run('(()=>{const r=hip(),{E,F}=roofBase(r);return (E.x1-F.x1)/r.ov})()')
   assert.ok(Math.abs(ratio-(mode==='equal'?1:6/9))<1e-6)
   await checkHip()
  }
  await run("sel={kind:'roof',id:hip().id};changedSel()")
  await pause()
  assert.equal(await page.inputValue('#hipSidePitch'),'9/12')
  await page.locator('#hipCurve').press('Home')
  await page.locator('#hipCurve').press('End')
  await pause()
  assert.equal(await run('hip().hipCurve'),100)
  const grip=await page.locator('.model-grips circle').first().boundingBox()
  const gx=grip.x+grip.width/2,gy=grip.y+grip.height/2
  await page.mouse.move(gx,gy);await page.mouse.down()
  await page.mouse.move(gx,gy-45,{steps:4});await pause()
  assert.equal(await page.inputValue('#hipCurve'),'70')
  await page.mouse.up();await pause()
  await run('undo()')
  assert.equal(await run('hip().hipCurve'),100)
  await run('redo();M=JSON.parse(snapshot());window.porch=M.rooms.find(r=>r.porch);setPorchSize(porch,"w",11);changed();build3dMain()')
  assert.equal(await run('hip().hipCurve'),70)
  assert.equal(await run('hip().x1-hip().x0'),11)
  await checkHip()
  assert.ok(await run('(()=>{let n=0;R3.group.traverse(m=>{if(m.userData.roofFolds)n++});return n===1})()'))
  const labels=await run('captureRoof(.25).g.match(/>[0-9]+:12</g)')
  assert.deepEqual(labels.sort(),['>6:12<','>9:12<','>9:12<'])
  await run("sel={kind:'room',id:porch.id};changedSel()")
  await page.locator('#hipLink').check()
  await chooseProfile('Straight')
  assert.ok(await run('!sweptHip(hip())&&hip().hipSidePitch==null&&roofFaces(hip()).faces.length===3'))
  // The beam, posts, ceiling and gable infill follow the roof even well
  // above the level's default plate. The deck and house walls stay put.
  await roof('gable')
  await height("12' 6")
  const bounds=await run(`(()=>{
   NOMERGE=true;try{build3dMain()}finally{NOMERGE=false}
   const out={}
   R3.group.traverse(m=>{
    const k=m.userData.tag?.kind
    if(!m.isMesh||!['pbeam','pceil','ppost','pdeck','gable'].includes(k))return
    const b=new THREE.Box3().setFromObject(m),a=out[k]??=[Infinity,-Infinity]
    a[0]=Math.min(a[0],b.min.y);a[1]=Math.max(a[1],b.max.y)
   })
   return Object.fromEntries(Object.entries(out).map(([k,a])=>[k,a.map(n=>+n.toFixed(3))]))
  })()`)
  assert.deepEqual(bounds.pbeam,[11.5,12.5])
  assert.equal(bounds.ppost[1],bounds.pbeam[0])
  assert.equal(bounds.gable[0],12.5)
  assert.equal(bounds.pceil[1],12.48)
  assert.equal(bounds.pdeck[1],-.25)
  await run("sel={kind:'roof',id:hip().id};changedSel()")
  assert.equal(await page.inputValue('#porch-height'),await run('fmt(12.5)'))
  await roof('flat')
  assert.equal(await run("roofFaces(hip()).faces[0][0][2]-hip().th"),12.5)
  await height("8' 3")
  assert.equal(await run("RPL(hip())"),8.25)
  await run("undo()")
  assert.equal(await run("RPL(hip())"),12.5)
  await run("redo();M=JSON.parse(snapshot());sel={kind:'roof',id:hip().id};changed();changedSel()")
  assert.equal(await run("RPL(hip())"),8.25)
  await page.locator('#porch-height-reset').click()
  assert.ok(await run("M.wallH=10;changed();RPL(hip())===10"))
  // A house hip and a dormer hip can curve independently. The dormer
  // still meets the house when the main slope is no longer a single plane.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-20,-14,40,28,'Living');
   window.hr=Object.assign(addRoofRect(-20,-14,20,14,'hip'),{pitch:12});
   addDormer({roof:hr.id,x:0,y:12,type:'hip',pitch:12});
   window.dm=DORS()[0];dm.type='hip';
   sel={kind:'dormer',id:dm.id};changed();fit();changedSel();build3dMain()`)
  const peak=await run('roofFaces(hr).B.yr')
  const cap=await run('Math.max(...dormerGeo(dm).faces.flat().map(p=>p[2]))')
  await chooseProfile('Curved')
  assert.ok(await run("dormerGeo(dm).faces.length>50&&!sweptHip(hr)"))
  await run("sel={kind:'roof',id:hr.id};changedSel()")
  assert.equal(await page.locator('#hipLink').count(),0)
  await chooseProfile('Curved')
  await page.locator('#hipCurve').press('End');await pause()
  assert.equal(await run('roofFaces(hr).B.yr'),peak)
  assert.ok(await run(`(()=>{
   const {faces,B}=roofFaces(hr),G=dormerGeo(dm)
   return hr.hipCurve===100&&dm.hipCurve===78&&G?.bands.length>10
    &&new Set(faces.map(roofFaceSide)).size===4&&planRoofFaces(hr).faces.length===4
    &&eaveRuns(hr).length===4&&faces.length>90
    &&Math.abs(faces.reduce((n,f)=>n+parea(f),0)-(B.E.x1-B.E.x0)*(B.E.y1-B.E.y0))<.001
    &&G.faces.flat().every(([x,y,z])=>roofFaceAt(x,y,hr.id).h<=z+.0001)
  })()`))
  assert.equal(await page.locator('.model-grips g:has(> circle)').count(),1)
  const pitches=await run('build3dMain();captureRoof(.25).g.match(/>[0-9]+:12</g)')
  assert.deepEqual(pitches,Array(7).fill('>12:12<'))
  await chooseProfile('Straight')
  assert.ok(await run('roofFaces(hr).faces.length===4&&sweptHip(dm)'))
  assert.ok(Math.abs(await run('Math.max(...dormerGeo(dm).faces.flat().map(p=>p[2]))')-cap)<1e-6)
  // A swept porch intersecting a swept house cuts just the overlapping
  // strip under the porch, without fragmenting the unaffected slopes.
  const join=await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();addRoom(-14,-10,28,20,'Living')
   const main=Object.assign(addRoofRect(-14,-10,14,10,'hip'),{pitch:10,hipCurve:78})
   const p=Object.assign(addPorch(-5,10,10,5),{roof:'hip',pitch:5,roofHeight:M.wallH})
   syncPorches()
   const r=M.roofs.find(q=>q.porchOf===p.id)
   r.hipCurve=78;syncPorches()
   const {faces}=roofFaces(main)
   return [r.join===main.id,faces.length,faces.reduce((n,f)=>n+parea(f),0)]
  })()`)
  // The plain 6-inch walls are drawn on center. One foot beyond their
  // outer face puts the eaves 15 inches from the centerlines.
  const reach=1+3/12
  assert.ok(join[0]&&join[1]<200&&Math.abs(join[2]-((28+2*reach)*(20+2*reach)-10*reach))<.001)
  // An older porch can have a shed default and a separately edited hip
  // roof. Refreshing while upstairs must keep the original roof object.
  const roofState=`(()=>{
   const p=levelArr(0,'rooms').find(x=>x.porch),r=M.roofs.find(q=>q.porchOf===p.id)
   return [r?.id,r?.type,r?.pitch,r?.hipSidePitch,r?.hipCurve,r?.ov,r?.tails,p.roofHeight]
  })()`
  const originalId=await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();addRoom(-14,-10,28,20,'Living')
   const p=Object.assign(addPorch(-4.5,10,9,4.5),{roof:'shed',pitch:4,roofHeight:8.5})
   syncPorches()
   const r=M.roofs.find(q=>q.porchOf===p.id)
   Object.assign(r,{edited:true,type:'hip',hipCurve:42,hipSidePitch:8,ov:1.5,tails:'square'})
   r.__sig=porchSig(r)
   addLevel();saveNow();return r.id
  })()`)
  const expected=[originalId,'hip',4,8,42,1.5,'square',8.5]
  assert.deepEqual(await run(roofState),expected)
  await page.reload()
  assert.equal(await run('curLv'),1)
  await run('build3dMain();switchLevel(0)')
  assert.deepEqual(await run(roofState),expected)
  // Refresh from the ground floor before the 500 ms local save fires.
  await run(`sel={kind:'roof',id:M.roofs.find(q=>q.porchOf).id};changedSel();saveNow();
   const slider=document.querySelector('#hipCurve');slider.value=61
   slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new Event('change'))`)
  await page.reload()
  assert.equal(await run('curLv'),0)
  expected[4]=61
  assert.deepEqual(await run(roofState),expected)
  // Carry the assembly without stretching the deck or a hand-edited roof.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');
   const deck=addPorch(-10,9,20,7);
   Object.assign(deck,{roof:'hip',noPost:[[0,15.66]],st:{side:'front',off:2,w:4}});
   addPorch(-4,-14,8,5).roof='none';sel=null;changed();setMode('plan');fit();
   const cap=M.roofs.find(r=>r.porchOf===deck.id);cap.y1+=.25;cap.edited=true;changed()`)
  const positions=()=>run(`(()=>{
   const p=M.rooms.find(r=>r.porch),cap=M.roofs.find(r=>r.porchOf===p.id);
   return [p.y,p.h,porchStep(p).edge,p.noPost[0][1],cap.y0,cap.y1,M.rooms.at(-1).y]
  })()`)
  const initial=await positions()
  const wall='M.walls.find(w=>w.a.y===w.b.y&&w.a.y>0)'
  for(const fn of ['moveSeg','moveWall','moveItems']){
   await run(`const w=${wall},b=snapshot();
    if(${fn==='moveItems'?"moveItems([{kind:'wall',id:w.id},{kind:'roof',id:M.roofs.find(r=>r.porchOf).id}],0,2)":'!'+fn+'(w.id,2*dir(w).x)'})throw Error('Wall move failed');
    commit(b)`)
   assert.deepEqual(await positions(),initial.map((v,i)=>i===1||i===6?v:v+2),fn)
   await run('undo()')
   assert.deepEqual(await positions(),initial)
  }
  await run(`sel={kind:'wall',id:${wall}.id};changedSel()`)
  await page.keyboard.press('ArrowDown')
  await pause()
  const nudged=await positions()
  assert.ok(nudged[0]>initial[0])
  assert.equal(nudged[1],initial[1])
  assert.ok(Math.abs(nudged[5]-initial[5]-nudged[0]+initial[0])<1e-6)
  await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();addRoom(-12,-9,24,18,'Entry')
   addOpening('door',0,9,3)
   const p=addPorch(-4,9,8,3.5)
   Object.assign(p,{roof:'shed',support:'brackets'})
   sel={kind:'pbracket',id:p.id};changed();changedSel();fit()
  })()`)
  for(const style of await run('bracketStyles.map(([id])=>id)')){
   await page.selectOption('#pbrstyle',style)
   await pause()
   const result=await run(`(()=>{
    const p=M.rooms.find(r=>r.porch),layout=bracketLayout(p)
    build3dMain()
    let meshes=0
    R3.group.traverse(o=>{
     if(o.isMesh&&o.userData.tag?.kind==='pbracket'&&o.geometry.attributes.position.array.every(Number.isFinite))meshes++
    })
    return [p.brStyle,layout.length,layout.every(q=>Math.abs(q.at(0).x)>1.5+q.size/2),
     layout[0].size*12,bracketLayout({...p,brSize:5/12})[0].size*12,
     porchPosts(p).length,exFrame(p).value.pattern,exFrame(p).value.color===exProject('trim').value.color,meshes]
   })()`)
   const widths={curve:6,arch:8,twin:9,cove:9,molded:10,classic:7,timber:7,steel:2.5}
   assert.deepEqual(result,[style,2,true,widths[style],5,0,'paint',true,({twin:8,molded:10,classic:18,steel:8})[style]||6])
  }
  assert.equal(await run("exFrame({...M.rooms.find(r=>r.porch),brFinish:'olive'}).value.pattern"),'olive')
  // Check real meshes after changing the roof adjoining a shed porch.
  const details=await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();sel=null;
   addRoom(-16,-9,32,18,'Living');
   const host=addRoofRect(-16,-9,16,9,'gable');
   const p=addPorch(-10,9,20,7);
   Object.assign(p,{roof:'shed',support:'columns'});
   CHIMS().push({id:'stack',x:12,y:0,w:4,d:3,shd:'two',cap:'shroud'});
   return [5,9,5].map(pitch=>{
    host.pitch=pitch;
    changed();build3dMain();
    const tags=new Set();
    R3.group.traverse(o=>{
     const tag=o.userData.tag;
     if(!o.isMesh||!tag||![p.id,'stack'].includes(tag.id))return;
     if(!o.geometry.attributes.position.array.every(Number.isFinite))throw Error(tag.kind);
     tags.add(tag.kind)
    });
    return ['pbeam','pceil','chim'].every(k=>tags.has(k))
   })
  })()`)
  assert.deepEqual(details,[true,true,true])
  assert.deepEqual(errors,[])
  console.log('Porch reload, heights, house and dormer hip curves, supports, stairs, upper wall, 3D dimensions and wrap minimums passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
