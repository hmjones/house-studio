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
  page.setDefaultTimeout(4000)
  // Both wall midpoints fall between the normal six-inch placement steps.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-8.25,-6.25,16.5,12.5,'Entry');
   addRoofRect(-8.25,-6.25,8.25,6.25,'gable');sel=null;changed();setMode('plan');fit();setTool('opening')`)
  const choose=async v=>{
   await page.locator('#passageHead .sxb').click()
   await page.locator('#passageHead [data-v="'+v+'"]').click()
   await pause()
  }
  const roof=await run('JSON.stringify(M.roofs)')
  await choose('round')
  const [x,y]=await run('(()=>{const r=svg.getBoundingClientRect(),p=toS({x:.1,y:6.25});return [p.x+r.left,p.y+r.top]})()')
  await page.mouse.move(x+90,y)
  assert.equal(await page.locator('#plan [data-opening-center]').count(),0)
  await page.mouse.move(x,y)
  assert.equal(await page.locator('#plan [data-opening-center]').count(),1)
  await page.mouse.click(x,y)
  await pause()
  assert.equal(await run('M.openings[0]?.passage'),'round')
  assert.equal(await run('M.openings[0].s'),8.25)
  assert.equal(await run(`(()=>{
   const o=M.openings[0],w=W(o.wallId)
   const preview=planOpeningAt({w,s:8.25},{...o,id:'ghost'})
   return !!preview&&!planOpeningGuide(preview)&&Math.abs(preview.s-o.s)>=o.w
  })()`),true)
  await run("setTool('select');sel={kind:'opening',id:M.openings[0].id};changedSel()")
  for(const profile of ['round','seg','ellipse','square']){
   await choose(profile)
   if(['seg','ellipse'].includes(profile)){
    await page.fill('#archRise','1')
    await page.press('#archRise','Enter')
    await pause()
   }
   const data=await run(`(()=>{
    const o=M.openings[0],g=passageGeo(o),w=W(o.wallId),u=dir(w)
    build3dMain();R3.group.updateMatrixWorld(true)
    const hit=(s,z)=>{
     const ray=new THREE.Raycaster(new THREE.Vector3(w.a.x+u.x*s,z,8),new THREE.Vector3(0,0,-1),0,4)
     return ray.intersectObjects(MESHES(R3.group),false).some(h=>h.object.userData.tag?.id===w.id||h.object.userData.tag?.id===o.id)
    }
    return [o.passage,g.rise,hit(o.s,o.h-.2),hit(g.a+.06,o.h-.1),hit(o.s,o.h+.2),JSON.stringify(M.roofs)]
   })()`)
   assert.deepEqual(data,[profile,profile==='square'?0:profile==='round'?2:1,false,profile!=='square',true,roof])
   await run("captureElev('front',1/DPI);true")
  }
  await run("undo()")
  assert.equal(await run('M.openings[0].passage'),'ellipse')
  await run(`sel=null;INK=true;LOOK='line';setMode('3d');setTool('opening');build3dMain();
   R3.userMoved=true;R3.controls.target.set(8,4,0);R3.persp.position.set(32,4,0);R3.controls.update();render3(true)`)
  await choose('seg')
  const pt=await run(`(()=>{
   const cv=R3.renderer.domElement.getBoundingClientRect(),p=new THREE.Vector3(8,4,0).project(R3.persp)
   return [cv.left+(1+p.x)*cv.width/2,cv.top+(1-p.y)*cv.height/2]
  })()`)
  await page.mouse.move(...pt)
  await pause()
  assert.equal(await page.locator('#view [data-opening-center]').count(),1)
  await page.mouse.click(...pt)
  await pause()
  assert.equal(await page.locator('#view [data-opening-center]').count(),0)
  assert.equal(await run('M.openings[1].s'),6.25)
  assert.deepEqual(await run('[M.openings.length,M.openings[1]?.passage,JSON.stringify(M.roofs)]'),[2,'seg',roof])
  assert.deepEqual(await run(`(()=>{
   const saved=JSON.parse(snapshot())
   return saved.openings.map(o=>[o.passage,passageGeo(o).rise])
  })()`),[['ellipse',1],['seg',.72]])
  // The outside landing continues through an open bay up to the actual door.
  const entry=await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();sel=null;INK=false;LOOK='color'
   addRoom(-6,0,12,5,'Entry')
   for(const w of M.walls){w.type='wt-brick';w.t=.92708333}
   addOpening('opening',0,5,6,{passage:'round'})
   addOpening('door',0,0,3)
   const before=passagePorches().size
   const p=addPorch(-3.5,5,7,4);p.roof='none'
   changed();build3dMain();R3.group.updateMatrixWorld(true)
   const meshes=MESHES(R3.group)
   const floor=y=>new THREE.Raycaster(new THREE.Vector3(0,1,y),new THREE.Vector3(0,-1,0),0,2)
    .intersectObjects(meshes,false)[0]?.point.y
   const sides=[-1,1].map(s=>{
    const hit=new THREE.Raycaster(new THREE.Vector3(0,4,2),new THREE.Vector3(s,0,0)).intersectObjects(meshes,false)[0]
    return hit?.face.materialIndex
   })
   return [before,passagePorches().size,[7,5.3,5,4.7,2,.5].map(floor),sides]
  })()`)
  assert.deepEqual(entry,[0,1,Array(6).fill(-.25),[1,1]])
  // A wall provides a selection target even when looking through the arch.
  await run("setMode('3d');sel={kind:'wall',id:M.openings[0].wallId};changedSel()")
  await page.locator('#insp [data-passage]').click()
  assert.ok(await run("sel.kind==='opening'&&sel.id===M.openings[0].id"))
  assert.equal(await page.locator('#ohdr').count(),0)
  await choose('square')
  assert.equal(await page.inputValue('#ohdr'),'none')
  for(const header of ['soldier','stone','cast','cedar','none']){
   await page.selectOption('#ohdr',header)
   const result=await run(`(()=>{
    const o=M.openings[0],w=W(o.wallId)
    build3dMain();R3.group.updateMatrixWorld(true)
    const ray=new THREE.Raycaster(new THREE.Vector3(.35,o.h+.25,7),new THREE.Vector3(0,0,-1),0,4)
    const hit=ray.intersectObjects(MESHES(R3.group),false).some(h=>h.object.userData.tag?.id===o.id)
    return [JSON.parse(snapshot()).openings[0].header,hit]
   })()`)
   assert.deepEqual(result,[header,header!=='none'])
  }
  await page.selectOption('#ohdr','cast')
  for(const shape of ['seg','ellipse','round']){
   await choose(shape)
   assert.equal(await page.locator('#ohdr').count(),0)
   assert.deepEqual(await run(`(()=>{
    const o=M.openings[0],G=passageGeo(o)
    build3dMain();R3.group.updateMatrixWorld(true)
    const ray=new THREE.Raycaster(new THREE.Vector3(.35,o.h+.25,7),new THREE.Vector3(0,0,-1),0,4)
    const hit=ray.intersectObjects(MESHES(R3.group),false).some(h=>h.object.userData.tag?.id===o.id)
    const fit=[-1,1].every(sd=>{
      const e=sd<0?G.a:G.b,width=o.w/2-1/12
      const p=shutterOutline(G,false,sd,e,width,0,false)
      return p.some(([x,y])=>Math.abs(x-e)<1e-6&&Math.abs(y-G.spring)<1e-6)&&
       p.some(([x,y])=>Math.abs(x-e-sd*width)<1e-6&&Math.abs(y-G.apex)<1e-6)
    })
    return [hit,fit,o.header]
   })()`),[false,true,'cast'])
  }
  await choose('square')
  assert.equal(await page.inputValue('#ohdr'),'cast')
  await choose('round')
  // Install both presets in a saved library, then exercise the suggestion.
  await run(`M.wallTypeVersion=1;M.wallTypes=M.wallTypes.filter(t=>!doubleBrick(t));
   sel={kind:'opening',id:M.openings[0].id};changed();changedSel()`)
  await page.locator('#porchBrick').click()
  assert.deepEqual(await run(`M.openings.map(o=>W(o.wallId).type)`),['wt-brick-both6','wt-brick'])
  const porchTypes=()=>run('passagePorches().get(M.openings[0].id).porchWalls.map(w=>w.type)')
  assert.deepEqual(await porchTypes(),Array(3).fill('wt-brick-both6'))
  assert.equal(await page.locator('#porchBrick').count(),0)
  await run("undo();sel={kind:'wall',id:M.openings[0].wallId};changedSel()")
  assert.deepEqual(await porchTypes(),Array(3).fill('wt-brick'))
  assert.equal(await run('W(sel.id).type'),'wt-brick')
  await page.selectOption('#wtype','wt-brick4')
  await page.locator('#porchBrick').click()
  assert.equal(await run('W(sel.id).type'),'wt-brick-both4')
  assert.deepEqual(await porchTypes(),['wt-brick-both4','wt-brick-both6','wt-brick-both6'])
  // Previously converted front wall, with one side still missing its inner skin.
  await run("sel={kind:'wall',id:passagePorches().get(M.openings[0].id).porchWalls[1].id};changedSel()")
  await page.selectOption('#wtype','wt-brick4')
  await run("sel={kind:'opening',id:M.openings[0].id};changedSel()")
  await page.locator('#porchBrick').click()
  assert.deepEqual(await porchTypes(),['wt-brick-both4','wt-brick-both4','wt-brick-both6'])
  await run("sel={kind:'wall',id:M.openings[0].wallId};changedSel()")
  for(const size of [4,6]){
   await page.selectOption('#wtype','wt-brick-both'+size)
   const result=await run(`(()=>{
    const w=W(sel.id),ty=WT(w.type),frame=wallFrame(w)
    const layers=wallLayersSVG(w,ty,'check',true)
    build3dMain();R3.group.updateMatrixWorld(true)
    const ray=new THREE.Raycaster(new THREE.Vector3(0,3,7),new THREE.Vector3(0,0,-1),0,4)
    const blocked=ray.intersectObjects(MESHES(R3.group),false).some(h=>h.object.userData.tag?.id===w.id)
    return [w.t*12,Math.round((frame.o+frame.i)*12*10)/10,layers.split('url(#mBrick)').length-1,blocked,
     JSON.parse(snapshot()).wallTypes.filter(t=>t.id===w.type).length]
   })()`)
   // Two long skins and the two passage returns. Joined corners stay open.
   assert.deepEqual(result,[size+9.75,size-.5,4,false,1])
  }
  const ends=await run(`(()=>{
   const t=WT('wt-brick-both6')
   addWallSeg({x:12,y:0},{x:12,y:7},wtThick(t),t.id)
   const w=M.walls.at(-1)
   sel=null;changed();build3dMain();R3.group.updateMatrixWorld(true)
   const meshes=MESHES(R3.group)
   const sample=(x,y,sign)=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,3,y),new THREE.Vector3(0,0,sign),0,2)
    const hit=ray.intersectObjects(meshes,false).find(h=>h.object.userData.tag?.id===w.id)
    return [hit?.face.materialIndex,hit?.uv.x]
   }
   const a=sample(11.85,-1,1),b=sample(12.15,-1,1),c=sample(12,8,-1)
   return [wallLayersSVG(w,t,'end',true).split('url(#mBrick)').length-1,a[0],b[0],c[0],Math.abs(a[1]-b[1])>.29]
  })()`)
  assert.deepEqual(ends,[4,1,1,1,true])
  // Passage shutters reach the crown. Never shrink a pair to fit.
  for(const [i,style] of [[0,'louvered'],[1,'board']]){
   await run("sel={kind:'opening',id:M.openings["+i+"].id};changedSel()")
   await page.locator('#osh .sxb').click()
   await page.locator('#osh [data-v="'+style+'"]').click()
   const check=await run(`(()=>{
    const o=M.openings.find(o=>o.id===sel.id),w=W(o.wallId)
    const fit=()=>shutFit(o,w).map(q=>Math.round(q.ws[0]*12))
    const width=o.w,panels=fit(),saved=JSON.parse(snapshot()).openings.find(v=>v.id===o.id)
    const plan=openingSVG(o).includes('stroke-width="2.4"')
    build3dMain();captureElev('front',1/DPI)
    o.w=7;const blocked=fit();o.w=width
    return [saved.shut,panels,blocked,plan,shutterSpan(o,w).h===o.h]
   })()`)
   assert.deepEqual(check,[style,i?[17,17]:[35,35],[],true,true])
  }
  assert.equal(await run("shutterHost(M.openings[1],{type:'wt-int4'})"),false)
  assert.deepEqual(await run(`(()=>{
   const door=M.openings[1],w=W(door.wallId)
   door.rec={ow:7,d:2,head:'square'}
   const blocked=shutFit(door,w).length
   door.rec.ow=5
   const widths=shutFit(door,w).map(q=>Math.round(q.ws[0]*12))
   changed();build3dMain()
   return [blocked,widths]
  })()`),[0,[29,29]])
  assert.deepEqual(errors,[])
  console.log('Passage placement, profiles, clear openings, elevation, roof preservation and undo passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
