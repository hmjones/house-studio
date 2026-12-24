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
  await run(`M=blankModel();curLv=0;sel=null;M.wallH=10;setMode('plan');setTool('select');ensureTypes();
   addRoom(-12,-8,24,16,'House',wtThick(WT('wt-lap')));
   for(const w of M.walls)w.type='wt-lap';
   addOpening('window',-6,8,3,{h:4,sill:2});
   addOpening('window',3.125,-8,3,{h:4,sill:2});
   addOpening('window',8,8,3,{h:3,sill:4});
   ensureTypes();sel={kind:'opening',id:M.openings[0].id};changed();fit()`)
  await pause()
  const pick=i=>run("sel={kind:'opening',id:M.openings["+i+"].id};changedSel()")
  const position=()=>run('alignmentRefs().find(t=>t.id===M.openings[0].id&&t.kind==="opening").v')
  const point=(i,kind='opening')=>run(`(()=>{
   const t=alignmentRefs().find(t=>t.id===M.openings[${i}].id&&t.kind==='${kind}');
   const r=alignSurface().getBoundingClientRect(),[a,b]=alignmentLine(t).map(p=>alignmentProject(p,r));
   return [r.left+(a.x+b.x)/2,r.top+(a.y+b.y)/2]
  })()`)
  const align=()=>page.locator('#alignTool').click()
  const label=()=>page.locator('.align-label').textContent()
  const target=await point(1)
  await align()
  await page.mouse.move(...target)
  assert.match(await label(),/Window center/)
  assert.equal(await position(),-6)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.align-layer').count(),0)
  assert.equal(await position(),-6)
  await align()
  await page.mouse.click(...target)
  assert.equal(await position(),3.125)
  await run('undo()')
  assert.equal(await position(),-6)
  await pick(0)
  const from=await point(0),to=[target[0]+2,from[1]]
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to,{steps:4})
  assert.match(await label(),/Window center/)
  await page.mouse.up()
  assert.equal(await page.locator('.align-layer').count(),0)
  assert.equal(await position(),3.125)
  await run('undo()')
  await run("setMode('3d');INK=true;build3dMain();R3.userMoved=true;R3.controls.target.set(0,4.6,8);R3.persp.position.set(0,6,36);R3.controls.update();render3(true)")
  await pause()
  await pick(0)
  await align()
  const head=await point(2,'head')
  await page.mouse.move(...head)
  assert.match(await label(),/Window head/)
  await page.mouse.click(...head)
  assert.equal(await run('M.openings[0].sill'),3)
  await run("setMode('plan');elevOpen('front')")
  await page.waitForFunction(()=>window.check("!!EV.data[SV.md]?.rv&&!EV.busy"),null,{timeout:10000})
  await pick(0)
  await align()
  const sill=await point(2,'sill')
  await page.mouse.move(...sill)
  assert.match(await label(),/Window sill/)
  await page.mouse.click(...sill)
  assert.equal(await run('M.openings[0].sill'),4)
  // Roof align uses the eave, with the overhang preserved.
  await run(`elevLeave();setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes();
   const a=addRoofRect(-16,-10,-4,5,'gable'),b=addRoofRect(2,-7,14,5,'gable');
   a.ov=1;b.ov=1.5;
   sel={kind:'roof',id:a.id};changed();fit()`)
  await pause()
  const reference=(id,kind,cond)=>run(`(()=>{
   const t=alignmentRefs().find(t=>t.id===${id}&&t.kind==='${kind}'&&${cond});
   const r=alignSurface().getBoundingClientRect(),[a,b]=alignmentLine(t).map(p=>alignmentProject(p,r));
   return [r.left+(a.x+b.x)/2,r.top+(a.y+b.y)/2]
  })()`)
  const eave=await reference('M.roofs[1].id','roof',"t.k==='y0'")
  await align()
  await page.mouse.move(...eave)
  assert.match(await label(),/Roof edge/)
  await page.mouse.click(...eave)
  assert.deepEqual(await run("M.roofs.map(r=>[r.ov,roofBase(r).E.y0])"),[[1,-8.5],[1.5,-8.5]])
  // Parallel walls can align their faces even at different thicknesses.
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();
   addWallSeg({x:-16,y:1},{x:-4,y:1},.5,'wt-lap');
   addWallSeg({x:2,y:4},{x:14,y:4},.75,'wt-lap');
   sel={kind:'wall',id:M.walls[0].id};changed();fit()`)
  await pause()
  const face=await reference('M.walls[1].id','wall','t.sign===1')
  await align()
  await page.mouse.move(...face)
  assert.match(await label(),/Wall face/)
  await page.mouse.click(...face)
  assert.equal(await run("M.walls[0].a.y+M.walls[0].t/2===M.walls[1].a.y+M.walls[1].t/2"),true)
  await run("undo();POSTS().push({id:'p1',x:-3,y:-2,s:.5});sel={kind:'post',id:'p1'};changed();fit()")
  await pause()
  const center=await reference('M.walls[1].id','center','true')
  await align()
  await page.mouse.move(...center)
  assert.match(await label(),/Wall center/)
  await page.mouse.click(...center)
  assert.equal(await run("PS('p1').y"),4)
  // This is a one-time edit. Altering the target later does not move the post.
  await run("M.walls[1].a.y=M.walls[1].b.y=5;changed()")
  assert.equal(await run("PS('p1').y"),4)
  // The pantry return has 5/8" more finish on its outside. Matching its
  // assembly center leaves the kitchen studs 5/16" out of line.
  for(const [ax,side,reverse] of [['x',1,false],['x',-1,true],['y',1,true],['y',-1,false]]){
   await run(`M=blankModel();curLv=0;sel=null;ensureTypes();{
    const ax='${ax}',along=alignOther(ax),side=${side};
    const pt=t=>({[ax]:0,[along]:t});
    M.rooms=[{id:'room',name:'Room',...pt(-8),[ax]:side>0?-12:0,w:ax==='x'?12:16,h:ax==='y'?12:16}];
    addWallSeg(pt(0),pt(8),6.5/12,'wt-int6');
    addWallSeg(pt(${reverse?-8:0}),pt(${reverse?0:-8}),7.125/12,'wt-lap');
    sel={kind:'wall',id:M.walls[0].id};changed();fit()
   }`)
   const position=()=>run(`M.walls.map(w=>[w.a.${ax},w.b.${ax}].map(v=>Math.round(v*192)))`)
   const aligned=[[-side*5,-side*5],[0,0]]
   assert.equal(await page.locator('#alignFraming').textContent(),'Align framing · 5/16"')
   await page.click('#alignFraming')
   assert.deepEqual(await position(),aligned)
   assert.equal(await page.locator('#alignFraming').count(),0)
   await run('undo()')
   assert.deepEqual(await position(),[[0,0],[0,0]])
   await run("sel={kind:'wall',id:M.walls[0].id};changedSel()")
   const [x,y]=await reference('M.walls[0].id','center','true')
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(x-(ax==='x'?side*6:0),y-(ax==='y'?side*6:0))
   assert.match(await label(),/Framing center/)
   await page.mouse.up()
   assert.deepEqual(await position(),aligned)
   // Both framing faces coincide while the assembly centers differ.
   assert.equal(await run(`(()=>{
    const refs=alignmentRefs(alignmentSource(sel));
    return [-1,1].every(sign=>{
     const face=w=>refs.find(t=>t.id===w.id&&t.kind==='frame'&&t.sign===sign).v;
     return Math.abs(face(M.walls[0])-face(M.walls[1]))<EPS
    })
   })()`),true)
  }
  // Relative increments preserve the original 5/16" offset. An exact
  // alignment can still override the increment when snapping is enabled.
  const menu=()=>page.locator('#stage .move-step').click()
  const pickStep=async inches=>{
   await menu()
   await page.locator('.move-steps button[value="'+inches+'"]').click()
  }
  const toggleSnaps=async()=>{
   await menu()
   await page.locator('#move-options input').click()
  }
  const wallY=()=>run('Math.round(M.walls[0].a.y*192)')
  const dragWall=async (scale,inches)=>{
   await run(`{const r=svg.getBoundingClientRect();Object.assign(view,{s:${scale},tx:r.width/2,ty:r.height/2});draw()}`)
   const [x,y]=await reference('M.walls[0].id','center','true')
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(x,y+scale*inches/12)
   await page.mouse.up()
  }
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();
   addWallSeg({x:-3,y:5/192},{x:3,y:5/192},6.5/12,'wt-int6');
   addWallSeg({x:-8,y:0},{x:-4,y:0},6.5/12,'wt-int6');
   sel={kind:'wall',id:M.walls[0].id};changed();fit()`)
  assert.equal(await page.locator('#stage .move-step span').textContent(),'1″')
  await toggleSnaps()
  assert.equal(await wallY(),5)
  await dragWall(48,2.25)
  assert.equal(await wallY(),5+32)
  await dragWall(120,-2.25)
  assert.equal(await wallY(),5)
  await pickStep(.5)
  await dragWall(120,-.6)
  assert.equal(await wallY(),5-8)
  await pickStep(1/16)
  await page.keyboard.press('ArrowUp')
  assert.equal(await wallY(),5-8-1)
  await page.keyboard.press('Shift+ArrowDown')
  assert.equal(await wallY(),5-8-1+6)
  await run('undo()')
  assert.equal(await wallY(),5-8-1)
  await page.reload()
  assert.deepEqual(await page.locator('.move-step span').allTextContents(),['1/16″','1/16″'])
  await menu()
  assert.equal(await page.locator('#move-options input').isChecked(),false)
  await page.keyboard.press('Escape')
  assert.deepEqual(errors,[])
  console.log('Alignment passed in plan, 3D and elevation, including preview, cancel, drag and undo.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
