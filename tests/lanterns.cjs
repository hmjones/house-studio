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
  page.on('console',m=>{if(/shader error|program not valid/i.test(m.text()))errors.push(m.text())})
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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-15,-8,30,16,'Living');
   sel=null;changed();fit();setTool('select');changedSel()`)
  await pause()
  // Regenerate the library strip with "node tests/lanterns.cjs --thumbs".
  // One orthographic studio view of each actual model, no additional WebGL context in the editor.
  if(process.argv.includes('--thumbs')){
   const url=await run(`(()=>{
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    const list=[...SJ_LIGHTS,...LTYPES.filter(t=>!t.collection)],cols=6,rows=Math.ceil(list.length/cols),unit=216
    renderer.setSize(unit*cols,unit*rows)
    const sc=new THREE.Scene()
    sc.add(new THREE.HemisphereLight(0xfff7ee,0xc2cfdf,1.72))
    for(const [x,y,z,i,c] of [[-3,5,3,2.7,0xffeed7],[3,2,-3,3,0xffebcf],[1,-.4,3,.83,0xe1edfc]]){
     const light=new THREE.DirectionalLight(c,i);light.position.set(x,y,z);sc.add(light)
    }
    const cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,60)
    renderer.setScissorTest(true)
    list.forEach((t,i)=>{
     const x=(i%cols)*unit,y=(rows-1-Math.floor(i/cols))*unit
     renderer.setViewport(x,y,unit,unit);renderer.setScissor(x,y,unit,unit)
     const group=new THREE.Group();sc.add(group)
     const l={...lightPlace({x:0,y:8},t.id,'m'),type:t.id,z:5,size:'m',fin:['ashley','trinity'].includes(t.collection)?'black':'copper',src:['ashley','gemini','somerset','trinity'].includes(t.collection)?'bulb':'gas'}
     light3d(l,{add:(geo,mat,x,y,z,angle)=>{const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.rotation.y=angle;group.add(mesh);return mesh}})
     const bounds=new THREE.Box3().setFromObject(group),center=bounds.getCenter(new THREE.Vector3())
     const s=bounds.getSize(new THREE.Vector3()),extent=Math.max(s.y+s.z*.081,s.x*.93+s.z*.39)*.555
     cam.left=cam.bottom=-extent;cam.right=cam.top=extent;cam.updateProjectionMatrix()
     cam.position.copy(center).add(new THREE.Vector3(4,1.05,10));cam.lookAt(center)
     renderer.render(sc,cam);sc.remove(group)
     group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
    })
    const out=renderer.domElement.toDataURL('image/webp',.946);renderer.dispose();return out
   })()`)
   assert.ok(url.startsWith('data:image/webp;base64,'))
   fs.writeFileSync('vendor/lanterns.webp',Buffer.from(url.split(',')[1],'base64'))
   console.log('Rendered fixture library')
  }
  // Verify every combination in both the live mesh and the simplified elevation.
  const coverage=await run(`(()=>{
   let sizes=0,models=0;
   const check=(test,message)=>{if(!test)throw Error(message)};
   for(const t of SJ_LIGHTS)for(const [size,row] of Object.entries(t.sizes)){
    sizes++;
    for(const src of size==='mini'?['bulb']:['gas','bulb'])for(const elev of [true,false]){
     const l={type:t.id,size,src},parts=lightMeshes(l,elev),bounds=new THREE.Box3();
     const label=[t.id,size,src,elev].join('/');
     check(!!parts.metal&&!!parts.glass===!elev,label+' frame / glass');
     check(!!parts.bulb===(src==='bulb')&&!parts.flame,label+' light source');
     for(const g of Object.values(parts)){
      for(const a of Object.values(g.attributes))check(a.array.every(Number.isFinite),label+' bad vertex');
      g.computeBoundingBox();bounds.union(g.boundingBox);g.dispose()
     }
     const s=bounds.getSize(new THREE.Vector3()),p=src==='gas'&&row.gasP||row.P;
     for(const err of [bounds.min.z*12,s.x*12-row.W,s.y*12-row.H,s.z*12-p])
      check(Math.abs(err)<1/16,label+' outside nominal dimensions by '+err+' inches');
     models++
    }
   }
   for(const t of LTYPES.filter(t=>!t.collection)){
    const l={type:t.id,size:'m',src:'gas'},dims=ltDims(l);
    check(dims.H*12===t.H&&dims.W*12===t.W&&dims.P*12===t.P&&lightMeshes(l,false).metal,t.id)
   }
   return [new Set(SJ_LIGHTS.map(t=>t.id)).size,sizes,models]
  })()`)
  assert.deepEqual(coverage,[25,124,448])
  assert.deepEqual(await run(`['gas','bulb'].map(src=>ltDims({type:'sj-somerset',size:'m',src}).P*12)`),[9.75,5])
  await run("addOpening('door',0,8,3,{dt:'ext-23div',h:8});changed()")
  const electrical=page.getByRole('tab',{name:'Electrical'})
  assert.equal(await page.locator('#tabs [data-tab=interior] + [data-tab=electrical] + [data-tab=annotate]').count(),1)
  assert.equal(await page.locator('#ribbon [data-tool=light]').count(),1)
  await electrical.click()
  await page.getByRole('button',{name:'Exterior Light',exact:true}).click()
  await pause()
  assert.equal(await run('tool'),'light')
  const click=selector=>page.locator('#insp '+selector).click()
  const choose=async(id,v)=>{await click('#'+id+' .sxb');await click('#'+id+' [data-v="'+v+'"]')}
  const cards=()=>page.locator('#insp .ltc:visible').count()
  assert.equal(await cards(),25)
  await choose('lsz','mini')
  assert.equal(await run('LTOOL.src'),'bulb')
  assert.equal(await page.locator('#insp .lt-electric').count(),1)
  await click('[data-lt=sj-birmingham]')
  assert.equal(await run('LTOOL.size'),'m')
  assert.equal(await page.locator('#lsz [data-v=mini]').count(),0)
  await click('button[data-library=basic]')
  assert.equal(await cards(),8)
  await click('[data-lt=gdome]')
  assert.equal(await run('LTOOL.type'),'gdome')
  await click('button[data-library=sj]')
  await click('[data-lt=sj-chesapeake]')
  await choose('lsrc','gas')
  await click('[data-lfin=aged]')
  const pt=await run('(()=>{const r=svg.getBoundingClientRect(),p=toS({x:2.9,y:8});return [r.left+p.x,r.top+p.y]})()')
  await page.mouse.move(...pt)
  await pause()
  assert.equal(await run('lightGhost?.snap'),true)
  await page.mouse.click(...pt)
  await pause()
  assert.equal(await run('sel.kind'),'light')
  const bottom=()=>run('LIGHTS()[0].z-ltDims(LIGHTS()[0]).H/2')
  assert.equal(await bottom(),5.5)
  await choose('lsz','l')
  assert.ok(Math.abs(await bottom()-5.5)<.00001)
  await click('#lpair')
  const lights=()=>run('LIGHTS().map(l=>[l.type,l.size,l.fin,l.src])')
  const pair=Array(2).fill(['sj-chesapeake','l','aged','gas'])
  assert.deepEqual(await lights(),pair)
  assert.ok(await run('Math.abs(LIGHTS()[0].s+LIGHTS()[1].s-2*M.openings[0].s)<.00001'))
  await run('undo()')
  assert.equal((await lights()).length,1)
  await run('redo();PID=newPID();saveNow();openProject(PID)')
  await pause()
  assert.deepEqual(await lights(),pair)
  await run("setTool('select');INK=false;LOOK='color';setMode('3d');build3dMain();render3(true)")
  const glazing=()=>run("MESHES(R3.group).filter(o=>o.visible&&o.userData.lanternGlass&&o.userData.tag?.kind==='light').map(o=>o.userData.tag.id)")
  assert.equal(new Set(await glazing()).size,2)
  await page.getByRole('tab',{name:'Openings'}).click()
  await run(`setTool('light');R3.userMoved=true;R3.controls.target.set(0,4.6,8);
   R3.persp.position.set(1,4.6,29);R3.controls.update();render3(true)`)
  await pause()
  assert.equal(await electrical.getAttribute('aria-selected'),'true')
  assert.equal(await run("document.querySelector('#app').classList.contains('m-3d')"),true)
  const wallPoint=(x,y)=>run(`(()=>{
   const w=W(M.openings[0].wallId),v=new THREE.Vector3(${x},${y},8+w.t/2).project(R3.persp);
   const r=R3.renderer.domElement.getBoundingClientRect();
   return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]
  })()`)
  await page.mouse.move(...await wallPoint(0,4))
  await pause()
  assert.equal(await run('T3.place'),null,'no fixture preview in the door')
  const onWall=await wallPoint(6,5.75)
  await page.mouse.move(...onWall)
  await pause()
  assert.equal(await run('T3.place?.l?.z'),5.75)
  await page.mouse.click(...onWall)
  await pause()
  assert.equal(await run('LIGHTS()[2]?.z'),5.75)
  await run(`setTool('select');sel={kind:'light',id:LIGHTS()[2].id};changedSel();
   R3.controls.target.set(6,5.75,8);R3.persp.position.set(6,6,27);R3.controls.update();render3(true)`)
  await pause()
  const grips=page.locator('.model-grips > g')
  const pos=()=>run('[LIGHTS()[2].s,LIGHTS()[2].z]')
  const original=await pos()
  for(const [i,dx,dy] of [[0,32,0],[1,0,-32]]){
   const b=await grips.nth(i).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(x+dx,y+dy,{steps:3})
   await page.mouse.up()
   await pause()
   const moved=await pos()
   assert.notEqual(moved[i],original[i])
   assert.equal(moved[1-i],original[1-i])
   await run("undo();sel={kind:'light',id:LIGHTS()[2].id};changedSel();render3(true)")
   await pause()
   assert.deepEqual(await pos(),original)
  }
  await run("undo();setTool('select')")
  await pause()
  assert.deepEqual(await lights(),pair)
  await run("INK=true;LOOK='line';build3dMain();render3(true)")
  assert.equal(new Set(await glazing()).size,2,'glass is restored after drawing Lines')
  await page.locator('#pb [data-k="ev:front"]').first().click()
  await page.waitForFunction(()=>window.check('!EV.busy&&!!EV.data[SV.md]&&EV.key[SV.md]===elevKey()'),null,{timeout:15000})
  assert.equal(await run("Object.values(EV.data[SV.md].byKey).filter(k=>k.tg.kind==='light'&&k.d).length"),2)
  assert.deepEqual(errors,[])
  console.log('Wall lights: 25 collections, 124 sizes, gas / electric, legacy fixtures, placement, matching, save, Color, Lines and elevation passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
