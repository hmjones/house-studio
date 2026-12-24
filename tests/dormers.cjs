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
  page.setDefaultTimeout(5000)
  const run=f=>page.evaluate(f=>window.check(f),f)
  const flush=page.getByRole('checkbox',{name:'Flush with wall'})
  const width=page.getByLabel('Overall width',{exact:true})
  const setWidth=async text=>{await width.fill(text);await width.press('Enter')}
  const whole=()=>page.getByRole('button',{name:'Select whole dormer'}).click()
  const part=name=>page.locator('.part-link').filter({hasText:name}).click()
  const dormer=()=>run('DORS()[0]')
  const head=()=>run('dormerHead(DORS()[0])')
  const setHead=async text=>{await page.fill('#dhead',text);await page.press('#dhead','Enter')}
  const eaves=()=>run('eaveRuns(M.roofs[0]).filter(q=>q.o.y===1).map(q=>[q.a,q.b])')
  const select=()=>run("sel={kind:'dgroup',id:DORS()[0].id};changedSel()")
  // Roof on the upper level while the user is working from the lower level.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-17,-17,34,34,'Living');addLevel();
   LVL()[1].h=M.wallH=3;
   Object.assign(addRoofRect(-17.297,-17.297,17.297,17.297,'gable'),{onLv:1,ridge:'x',pitch:12});
   switchLevel(0);addDormer({roof:M.roofs[0].id,x:0,y:15});
   changed();fit();setMode('3d');setTool('select');sel={kind:'dormer',id:DORS()[0].id};changedSel();build3dMain()`)
  const start=await dormer(),originalHead=await head(),auto=await width.inputValue()
  const face=await run("17+levelArr(1,'walls').find(w=>w.a.y===17&&w.b.y===17).t/2")
  assert.equal(await flush.isChecked(),false)
  await flush.check()
  assert.equal((await dormer()).y,face)
  assert.equal(await head(),originalHead)
  await whole()
  assert.ok(await flush.isChecked())
  await setWidth("14'")
  const wide=await dormer()
  assert.equal(wide.dw,14)
  assert.equal(wide.w,start.w)
  assert.equal(wide.x,start.x)
  assert.equal(wide.wo,undefined)
  assert.deepEqual((await eaves()).map(([a,b])=>b<0?b:a),[-7,7])
  await run('undo()')
  assert.equal((await dormer()).dw,undefined)
  assert.equal((await dormer()).wall,true)
  await run('redo()')
  assert.deepEqual(await dormer(),wide)
  await run('PID=newPID();saveNow();openProject(PID)')
  await select()
  assert.equal(await width.inputValue(),`14'-0"`)
  assert.ok(await flush.isChecked())
  await part('Front wall')
  await flush.uncheck()
  assert.equal((await dormer()).y,start.y)
  assert.equal(await head(),originalHead)
  assert.equal((await eaves()).length,1)
  // Dragging the front or a single side must also update the inspector.
  await run(`dormerPartMove(DORS()[0].id,'f',0,2);dormerPartMove(DORS()[0].id,'s',1,1);changed()`)
  assert.equal((await dormer()).y,17)
  assert.equal(await flush.isChecked(),false)
  assert.equal(await run("dormerElevationMove(DORS()[0],{x:0,z:1},.5,0)"),null)
  assert.equal(await run("dormerElevationMove(DORS()[0],{x:0,z:1},1/12,0)?.dm.y"),17+1/12)
  await flush.check()
  assert.equal((await dormer()).y,face)
  assert.ok(await flush.isChecked())
  await whole()
  assert.equal(await width.inputValue(),`15'-0"`)
  const offset=await dormer()
  await setWidth(`12'-6 1/2"`)
  const resized=await dormer()
  assert.equal(resized.dw,12+6.5/12)
  assert.equal(resized.wo,offset.wo)
  assert.equal(resized.x,offset.x)
  await part('Roof')
  await page.locator('#dovs').fill('6"')
  await page.locator('#dovs').press('Enter')
  assert.equal(await width.inputValue(),`12'-6 1/2"`)
  // There is room for the original width and the neighbor, but not 18 feet.
  await run("addDormer({roof:M.roofs[0].id,x:11,y:15});changed()")
  const before=await run('[snapshot(),hist.length]')
  for(const bad of ['5','18','60','abc']){
   await setWidth(bad)
   assert.deepEqual(await run('[snapshot(),hist.length]'),before,bad)
  }
  await setWidth('')
  assert.equal((await dormer()).dw,undefined)
  assert.notEqual(await width.inputValue(),auto,'automatic width also accommodates an offset window')
  // A previously saved wall dormer has no remembered setback.
  await run('delete DORS()[0].setback;changed()')
  await flush.uncheck()
  assert.equal((await dormer()).y,face-1)
  // A projecting rake can pass the eave, even when there is no main overhang.
  // Use the exact wall face on each side of a rotated roof.
  await run(`M.dormers=[];addDormer({roof:M.roofs[0].id,x:15,y:0});
   Object.assign(M.roofs[0],{ridge:'y',ov:0,x0:-${face},x1:${face}});changed()`)
  await select()
  await flush.check()
  assert.equal((await dormer()).x,face)
  await flush.uncheck()
  await run('M.roofs[0].ov=.5;DORS()[0].x=-15;changed()')
  await flush.check()
  assert.equal((await dormer()).x,-face)
  assert.equal((await dormer()).y,0)
  await flush.uncheck()
  // A freestanding roof edge is not a wall to snap to.
  await run('M.roofs[0].x0=-20;changed()')
  const free=await dormer()
  await flush.click()
  assert.equal(await flush.isChecked(),false)
  assert.deepEqual(await dormer(),free)
  // A lower head can make the saved setback too long. Retain the window,
  // moving back only as far as the slope allows, including after a reload.
  await run(`M.dormers=[];Object.assign(M.roofs[0],{onLv:0,ridge:'x',pitch:12,ov:1});
   addDormer({roof:M.roofs[0].id,x:0,y:11});changed()`)
  await select()
  await flush.check()
  await setHead("7'")
  const low=await head(),atWall=await dormer()
  assert.ok(Math.abs(low-7)<.001)
  await run('saveNow();openProject(PID)')
  await select()
  await flush.uncheck()
  const back=await dormer()
  assert.ok(Math.abs(await head()-low)<1e-6,'the stored setback must not raise the head')
  assert.equal(back.h,atWall.h)
  assert.ok(back.y>11&&back.y<face)
  assert.ok(back.curb>=4/12)
  await flush.check()
  await flush.uncheck()
  assert.deepEqual(await dormer(),back)
  // Setting the head before going flush also works on a shallower slope.
  await run('M.roofs[0].pitch=8;changed()')
  await setHead("7'-6\"")
  const preset=await head()
  assert.ok(Math.abs(preset-7.5)<.01)
  await flush.check()
  assert.ok(Math.abs(await head()-preset)<1e-6)
  await flush.uncheck()
  assert.ok(Math.abs(await head()-preset)<1e-6)
  // A wall dormer can have a sill below the roof. An impossible move leaves
  // the user's height, size and undo history intact.
  await flush.check()
  await run('M.roofs[0].onLv=1;changed()')
  await setHead("7'")
  const below=await run('[snapshot(),hist.length]')
  await flush.click()
  assert.ok(await flush.isChecked())
  assert.deepEqual(await run('[snapshot(),hist.length]'),below)
  assert.match(await page.locator('#toast').innerText(),/clear the roof/i)
  // Shorten the wall independently of the roof plate. Probe the actual exterior
  // across the join, since an interior wall behind a hole can hide it in Lines.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-17,-17,34,34,'Living');addLevel();
   LVL()[1].h=M.wallH=4;
   Object.assign(addRoofRect(-17.297,-17.297,17.297,17.297,'gable'),{onLv:1,ridge:'x',pitch:14,ov:1});
   addDormer({roof:M.roofs[0].id,x:0,y:${face},wall:true});setDormerHead(DORS()[0],9+1/12);
   sel={kind:'wall',id:M.walls.find(w=>w.a.y===17&&w.b.y===17).id};changed();changedSel()`)
  const fixedHead=await head()
  await page.fill('#wht',"3'")
  await page.press('#wht','Enter')
  assert.equal(await run("M.walls.find(w=>w.id===sel.id).ht"),3)
  const checkExterior=async()=>{
   const depths=await run(`(()=>{
    build3dMain();R3.group.updateMatrixWorld(true)
    const meshes=[];R3.group.traverse(o=>{if(o.isMesh&&o.userData.tag)meshes.push(o)})
    const dm=DORS()[0],inside=dormerGeo(dm).W/2-dormerT(dm).tS
    const xs=[0,...[-1,1].flatMap(s=>[1.7,inside+.005,inside+.011].map(x=>s*x))]
    return xs.flatMap(x=>[2.9,3.1,3.5,3.9,4.1].map(h=>{
     const ray=new THREE.Raycaster(new THREE.Vector3(x,lvZ(1)+h,18),new THREE.Vector3(0,0,-1))
     return ray.intersectObjects(meshes,false)[0]?.point.z
    }))
   })()`)
   assert.ok(depths.every(z=>Math.abs(z-face)<.001),`Gap below flush dormer: ${depths}`)
   assert.equal(await head(),fixedHead)
  }
  await checkExterior()
  await run('switchLevel(0)')
  await checkExterior()

  // The garage has a 12' plate on Level 1. A copied shed dormer's head is
  // 5' above Level 2, but its 6' window cuts into the brick below that floor.
  const setupGarage=()=>run(`M=blankModel();curLv=0;M.wallH=10;ensureTypes();addLevel();switchLevel(0);
   addRoom(-10,-14,20,28,'Garage');
   for(const w of M.walls)Object.assign(w,{type:'wt-brick',ht:12});
   ensureTypes();addOpening('door',-10,-6,9,{dt:'garage-paneled',h:8,sill:-2.5});
   {
    const edge=M.walls[0].t/2;
    const r=Object.assign(addRoofRect(-10-edge,-14-edge,10+edge,14+edge,'gable'),{onLv:0,ridge:'y',pitch:12,th:.75});
    const dm=addDormer({roof:r.id,x:r.x0,y:-6,wall:true,type:'shed',pitch:6,h:6,curb:-2.75,gx:3,gy:4});
    sel={kind:'dwin',id:dm.id};changed();changedSel()
   }`)
  await setupGarage()
  const garageWindow=async expected=>{
   assert.ok(Math.abs(await head()-expected)<.001,'garage head height '+expected)
   const result=await run(`(()=>{
    build3dMain();R3.group.updateMatrixWorld(true);
    const dm=DORS()[0],g=dormerGeo(dm),sill=g.hP+g.curb;
    const hits=(dy,z)=>{
     const ray=new THREE.Raycaster(new THREE.Vector3(dm.x-2,z,dm.y+dy),new THREE.Vector3(1,0,0),0,3);
     return ray.intersectObject(R3.group,true).filter(h=>h.object.isMesh).map(h=>h.object.userData.tag?.kind)
    };
    return [hits(0,sill-.55).includes('wall'),...[-.8,0,.8].map(dy=>{
     const tags=hits(dy,sill+.65);return tags.includes('dwin')&&!tags.includes('wall')
    })]
   })()`)
   assert.deepEqual(result,[true,true,true,true],'solid below the sill, clear through all three lower panes')
  }
  await garageWindow(5)
  assert.equal(await run('curLv'),1,'the dormer window activates the floor it opens onto')
  assert.match(await page.locator('#insp .eye').innerText(),/Level 2/)
  assert.ok(await run('dormerPieces().some(p=>p.win)'))
  await run("switchLevel(0);selTag({kind:'dwin',id:DORS()[0].id})")
  assert.equal(await run('curLv'),1)
  assert.match(await page.locator('#insp .eye').innerText(),/Level 2/)
  await setHead("5'6\"")
  await garageWindow(5.5)
  assert.match(await page.locator('#dheadlevel').innerText(),/Above Level 2 .*16'-6" above Level 1/)
  await setHead("4'9\"")
  await garageWindow(4.75)
  await run('undo()')
  await garageWindow(5.5)
  assert.ok(await run("!!dormerElevationMove(DORS()[0],{x:0,z:1},0,-1/12)"),'can nudge below the upper floor')
  await select()
  await setHead("7'")
  assert.match(await page.locator('#toast').innerText(),/4\/12/)
  assert.equal((await dormer()).pitch,6,'suggesting a pitch must not change it')
  assert.ok(await head()<6.5)
  await part('Roof')
  await page.locator('#dpi .sxb').click()
  await page.locator('#dpi [data-v="4"]').click()
  await setHead("7'")
  await garageWindow(7)
  await whole()
  await part('Window')
  await page.fill('#dwh',"7'")
  await page.press('#dwh','Enter')
  assert.equal((await dormer()).h,7)
  await run('PID=newPID();saveNow();openProject(PID)')
  await garageWindow(7)

  // Saved libraries gain the thinner assembly without resizing old cheeks.
  assert.deepEqual(await run(`(()=>{
   const dm=DORS()[0],legacy={...dm};delete legacy.swt;
   M.wallTypes=WTS().filter(t=>t.id!=='wt-lap4');M.wallTypeVersion=2;
   const t=WT('wt-lap4'),d=dormerT(dm);
   return [d.fty.id,d.sty.id,d.tS*12,t.layers.find(l=>l.fn==='structure').t,
    dormerT(legacy).tS*12,dormerT({...dm,swt:'wt-brick'}).sty.id,
    t.finish!==WT('wt-lap').finish,WTS().filter(v=>v.id===t.id).length]
  })()`),['wt-lap','wt-lap4',5.125,3.5,7.125,'wt-brick',true,1])
  await select();await part('Left wall')
  assert.equal(await page.inputValue('#dwt'),'wt-lap4')
  // New and previously saved libraries get independent 2x4 and 2x6 veneer
  // types. Do not reset an edited type or re-add a type deleted by the user.
  assert.deepEqual(await run(`[wtThick(WT('wt-brick4'))*12,veneerIn(WT('wt-brick4')),
   WT('wt-brick4').layers.find(l=>l.fn==='structure').t,wtThick(WT('wt-brick'))*12]`),[9.125,4.625,3.5,11.125])
  assert.ok(await run(`(()=>{
   const old=WT('wt-brick');old.name='Custom 2x6';
   M.wallTypes=M.wallTypes.filter(t=>t.id!=='wt-brick4');delete M.wallTypeVersion;
   const t=WT('wt-brick4');t.name='Custom 2x4';
   const ok=WT('wt-brick').name==='Custom 2x6'&&WT(t.id).name==='Custom 2x4'&&
    WTS().filter(x=>x.id===t.id).length===1&&t.layers[0]!==old.layers[0];
   M.wallTypes=WTS().filter(x=>x!==t);
   const deleted=!WT(t.id);delete M.wallTypeVersion;WTS();
   return ok&&deleted
  })()`))
  await run("switchLevel(0);sel={kind:'wall',id:M.walls.find(w=>w.a.x===10&&w.b.x===10).id};changedSel()")
  await page.selectOption('#wtype','wt-brick4')
  assert.equal(await run("W(sel.id).t*12"),9.125)
  await run('undo()')
  const changeWall=async (name,type)=>{
   await select();await part(name);await page.selectOption('#dwt',type)
   assert.equal(await page.inputValue('#dwt'),type)
  }
  const windowDetails=async()=>{
   await select();await part('Window')
   await page.locator('#insp .prop-tabs button',{hasText:'Details'}).click()
  }
  const windowDepth=()=>run(`(()=>{
   build3dMain();R3.group.updateMatrixWorld(true);
   const dm=DORS()[0],g=dormerGeo(dm),sill=g.hP+g.curb;
   const at=(t,h)=>{
    const p=g.toW(t,-1,h);
    const ray=new THREE.Raycaster(new THREE.Vector3(p[0],h,p[1]),new THREE.Vector3(-g.d.x,0,-g.d.y),0,2);
    const hit=ray.intersectObject(R3.group,true).find(x=>x.object.isMesh&&x.object.userData.tag?.dm===dm.id);
    return hit&&[hit.object.userData.tag.kind,hit.distance-1]
   };
   return [at(0,sill+.65),at(dm.w/2+.14,sill+2),at(.05,sill-.2),at(.05,sill+dm.h+.2)]
  })()`)
  // The front elevation looks across this dormer's side. Changing its
  // assembly should replace the lap courses with brick and head joints.
  const cheekPattern=()=>run(`(()=>{
   const {R}=captureElev('front',.25),a=R.lines[1];
   let horizontal=0,vertical=0;
   for(let i=0;i<a.length;i+=4){
    const [x,y,X,Y]=a.slice(i,i+4);
    if(R.pick((x+X)/2,(y+Y)/2)?.kind!=='dwall')continue;
    if(Math.abs(x-X)>.1&&Math.abs(y-Y)<.001)horizontal++;
    if(Math.abs(x-X)<.001&&Math.abs(y-Y)>.1)vertical++
   }
   return [horizontal,vertical]
  })()`)
  const lap=await cheekPattern()
  assert.ok(lap[0]>3&&lap[1]===0,`lap cheek courses: ${lap}`)
  await changeWall('Left wall','wt-brick4')
  const brick=await cheekPattern()
  assert.ok(brick[0]>lap[0]&&brick[1]>3,`brick cheek joints: ${brick}`)
  await windowDetails()
  assert.equal(await page.locator('#ohdr,#osil').count(),0,'side wall alone does not change the window')
  assert.equal((await windowDepth())[1][0],'dwin','siding still has casing')
  await changeWall('Front wall','wt-brick4')
  assert.equal(await run('dormerT(DORS()[0]).tF*12'),9.125,'a thicker supporting wall must not stretch the dormer assembly')
  await windowDetails()
  assert.equal(await page.inputValue('#ohdr'),'soldier')
  assert.equal(await page.inputValue('#osil'),'rowlock')
  const [glass,jamb,sill,header]=await windowDepth()
  assert.ok(glass[0]==='dwin'&&Math.abs(glass[1]-(4.625/12+.09))<.002,'recess through the full veneer')
  assert.ok(jamb[0]==='dwall'&&Math.abs(jamb[1])<.002,'no applied casing')
  assert.ok(sill[0]==='dwin'&&sill[1]<-.1&&header[0]==='dwin')
  await garageWindow(7)
  assert.ok(await run("!!captureElev('left',1/DPI)?.g"),'brick dormer renders in elevation')
  await page.selectOption('#ohdr','stone')
  await page.selectOption('#osil','none')
  await run('saveNow();openProject(PID)')
  await windowDetails()
  assert.equal(await page.inputValue('#ohdr'),'stone')
  assert.equal(await page.inputValue('#osil'),'none')
  await changeWall('Front wall','wt-lap')
  assert.equal((await windowDepth())[1][0],'dwin')
  await run('undo()')
  assert.equal((await windowDepth())[1][0],'dwall')
  // A freestanding gable has no supporting wall to supply its thickness.
  await run(`Object.assign(DORS()[0],{x:-9,wall:false,h:4,curb:.5,type:'gable',pitch:12});
   sel=null;changed();changedSel()`)
  assert.equal(await run('dormerT(DORS()[0]).tF*12'),9.125)
  const detached=await windowDepth()
  assert.ok(Math.abs(detached[0][1]-glass[1])<.002&&detached[1][0]==='dwall')
  // The raised upstairs bearing wall was drawn by hand over Level 1.
  // Moving the back eave must not change its plate or shift the other side.
  await run(`setMode('plan');M=blankModel();curLv=0;ensureTypes();sel=null;
   {
    const t=wtThick(WT('wt-lap')),h=t/2;
    addRoom(-16,-12,32,24,'Main',t);
    for(const w of M.walls)w.type='wt-lap';
    stashActive();LVL().push({name:'Level 2',z:11,h:3,stk:3,walls:[],openings:[],rooms:[],cabs:[]});
    const r=Object.assign(addRoofRect(-16-h,-12-h,16+h,12+h,'gable'),{onLv:1,ridge:'x',pitch:12});
    switchLevel(1);
    addWallSeg({x:-16,y:-12},{x:16,y:-12},t,'wt-lap');M.walls[0].ht=4;
    addWallSeg({x:-16,y:-12},{x:-16,y:12},t,'wt-lap');
    addOpening('window',-16,0,3,{sill:2,h:4});
    switchLevel(0);
    for(const x of [-9,0,9])addDormer({roof:r.id,x,y:r.y0,wall:true,curb:-2});
    addDormer({roof:r.id,x:0,y:r.y1,wall:true});
    changed()
   }`)
  const positions=()=>run(`(()=>{
   const r=M.roofs[0],[back,end]=levelArr(1,'walls');
   return [plateOff(r,'y0'),back.a.y,end.a.y,end.a.y+levelArr(1,'openings')[0].s,
    ...DORS().map(d=>d.y)]
  })()`)
  await run(`DORS()[1].x=2;changed();pickItems([2,0,1].map(i=>({kind:'dgroup',id:DORS()[i].id})))`)
  await page.locator('#spaceDormers').click()
  assert.deepEqual(await run('DORS().map(d=>d.x)'),[-9,0,9,0])
  await run('undo()')
  assert.equal(await run('DORS()[1].x'),2)
  await run("pickItems(DORS().map(d=>({kind:'dgroup',id:d.id})))")
  await page.locator('#spaceDormers').click()
  assert.deepEqual(await run('DORS().map(d=>d.x)'),[-9,2,9,0])
  await run('sel=null;DORS()[1].x=0;changed()')
  const original=await positions()
  assert.deepEqual(original.slice(0,4),[1,-12,-12,0])
  for(const [fn,dy] of [['moveSeg',-1],['moveWall',1]]){
   await run(`{const b=snapshot(),w=M.walls.find(w=>w.a.y===-12&&w.b.y===-12);
    ${fn}(w.id,${dy}*dir(w).x);commit(b);build3dMain()}`)
   assert.deepEqual(await positions(),original.map((v,i)=>[1,2,4,5,6].includes(i)?v+dy:v))
   await run('undo()')
   assert.deepEqual(await positions(),original)
  }
  // Cursor motion, fitting and room areas should share roof intersections
  // until the model changes, including edits made in place during a drag.
  await run("pbGo('3d')")
  await page.waitForTimeout(250)
  const builds=await run('BUILDN')
  await run("pbGo('lv:0')")
  await page.waitForTimeout(250)
  assert.equal(await run('BUILDN'),builds,'hidden canvas rebuilt the scene')
  const counts=await run(`(()=>{
   const original=intersectRoofFaces,r=M.roofs[0],pitch=r.pitch;
   let calls=0;
   intersectRoofFaces=function(...args){calls++;return original(...args)};
   try{
    dormerPieces();dormerAreas();calls=0;
    for(let x=1;x<=5;x++)snap({x,y:2});
    dormerAreas();const warm=calls;
    r.pitch=pitch+1;dormerPieces();
    return [warm,calls]
   }finally{intersectRoofFaces=original;r.pitch=pitch}
  })()`)
  assert.equal(counts[0],0)
  assert.ok(counts[1]>0,'pitch edit must invalidate roof intersections')
  await run("setTool('wall');startWall({x:2,y:2});placeWall({x:8,y:2},false)")
  const added=await run('M.walls.at(-1).id')
  await run("setTool('select');pbGo('3d')")
  await page.waitForTimeout(250)
  assert.equal(await run('BUILDN'),builds+1,'one rebuild after a plan edit')
  assert.ok(await run(`MESHES(R3.group).some(m=>m.userData.tag?.id===${JSON.stringify(added)})`))
  // With no Level 2 the attic window is measured from the garage floor.
  await run(`M=blankModel();curLv=0;ensureTypes();M.wallH=10;addRoom(-17,-17,34,34,'Garage');
   Object.assign(addRoofRect(-17,-17,17,17,'gable'),{ridge:'y',pitch:14});
   addDormer({roof:M.roofs[0].id,x:14,y:0});Object.assign(DORS()[0],{type:'shed',pitch:4,h:4,curb:.5});
   changed();sel={kind:'dwin',id:DORS()[0].id};changedSel()`)
  for(const h of [18,17]){
   await setHead(h+"'")
   assert.ok(Math.abs(await head()-h)<.001,'typed attic height above Level 1')
  }
  await setHead("32'")
  assert.ok(await head()<32&&await run('!!dormerOK(DORS()[0])'),'still limited by roof geometry')
  // Width is limited by the host face and nearby dormers, not eight feet.
  await run("DORS()[0].curb=.5;changed();changedSel()")
  for(const width of [10,40]){
   await page.fill('#dww',width+"'")
   await page.press('#dww','Enter')
   assert.equal((await dormer()).w,10)
  }
  await run(`setMode('3d');setTool('select');sel={kind:'dgroup',id:DORS()[0].id};changedSel();
   build3dMain();R3.userMoved=true;R3.controls.target.set(14,15,0);
   R3.persp.position.set(49,36,0);R3.controls.update();render3(true)`)
  await page.waitForTimeout(350)
  const grip=await page.locator('.model-grips circle').first().boundingBox()
  const px=grip.x+grip.width/2,py=grip.y+grip.height/2
  await page.mouse.move(px,py)
  await page.mouse.down()
  const beforeMove=await run('BUILDN')
  await page.mouse.move(px+80,py,{steps:4})
  await page.waitForTimeout(100)
  assert.notEqual((await dormer()).y,0)
  assert.equal(await run('BUILDN'),beforeMove,'no house rebuild during drag')
  await page.mouse.up()
  await page.waitForTimeout(300)
  assert.equal(await run('BUILDN'),beforeMove+1,'rebuild the cut once on release')
  await run('undo()')
  assert.equal((await dormer()).y,0)
  // On a narrow garage, the default gable dormer only fits near the eave.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-9.5,-19,19,38,'Garage');
   Object.assign(addRoofRect(-9.5,-19,9.5,19,'gable'),{ridge:'y',pitch:14});
   changed();addLevel();setTool('dormer')`)
  // Hovering builds the detailed dormer alone and leaves the host pickable.
  await run('build3dMain()')
  assert.deepEqual(await run(`(()=>{
   const builds=BUILDN,model=snapshot(),scene=R3.group.children.slice();
   for(const y of [0,1,2]){
    DG=dormerTarget(roofFaceAt(-4,y),-4,y);previewDormer();
    if(!DG.ok||!dormerGhost?.children.some(m=>m.isMesh&&m.userData.tag?.kind==='dwin'))return false
   }
   const last=dormerGhost;DG=null;previewDormer();
   return [BUILDN-builds,snapshot()===model,scene.every((o,i)=>R3.group.children[i]===o),!last.parent]
  })()`),[0,true,true,true])
  for(const sign of [-1,1]){
   const result=await run(`(()=>{
    const x=4*${sign},y=3,hit=roofFaceAt(x,y),target=dormerTarget(hit,x,y);
    const dm=placeDormerCandidate(target);initializeDormer(dm);
    const ok=!!dormerOK(dm),other=placeDormerCandidate(target);
    const blocked=!dormerOK(other);DORS().pop();
    const shed={...dm,type:'shed',pitch:3};
    const height=dormerFinishedHeight(shed,dormerGeo(shed));
    return [ok,dm.x*${sign}>4,dm.y,blocked,flatDormer(shed),Math.round(height*12)]
   })()`)
   assert.deepEqual(result,[true,true,3,true,true,96])
  }
  // The two dormers open into the same room. Highlight their floors without
  // taking over the dormer selection targets or showing automatic knee walls.
  assert.deepEqual(await run(`(()=>{
   setMode('plan');setTool('select');
   const room={id:uid('r'),name:'Bonus',x:-6,y:-10,w:12,h:20};
   M.rooms.push(room);sel={kind:'room',id:room.id};changedSel();
   const fill=svg.querySelector('polygon[data-room="'+room.id+'"]').getAttribute('fill');
   const bays=[...svg.querySelectorAll('[data-room-dormer]')];
   const matches=bays.every(p=>p.getAttribute('fill')===fill&&p.getAttribute('pointer-events')==='none');
   const controls=!!insp.querySelector('#kwadd,#kwh');
   sel=null;draw();
   return [bays.length,matches,controls,!!svg.querySelector('[data-room-dormer]')]
  })()`),[2,true,false,false])
  // The opening should reach the finished ceiling, including the uphill
  // portion beyond the window head when following the shed roof.
  await setupGarage()
  for(const mode of ['roof','flat']){
   const result=await run(`(()=>{
    const dm=DORS()[0],r=M.roofs.find(r=>r.id===dm.roof);
    Object.assign(dm,{ceil:'${mode}',pitch:3,h:4,curb:.25,tails:''});
    changed();setMode('3d');sel=null;build3dMain();R3.group.updateMatrixWorld(true);
    const g=dormerGeo(dm),{tF,tS}=dormerT(dm),cuts=[];
    dormerHoleFaces(r,roofFaces(r).faces,false,(_,f)=>cuts.push(...f.map(([x,y])=>
     -(x-dm.x)*g.d.x-(y-dm.y)*g.d.y)));
    const depth=Math.max(...cuts),z=g.zt-g.th*.7-.01;
    const expected=dm.ceil==='flat'?(z+g.pd*tF+g.th-g.hP)/g.m:(g.zt-g.hP)/(g.m-g.pd);
    const errors=[];
    for(const q of [tF+.4,expected-.05])for(const t of [0,g.W/2-tS-.05]){
     const [x,y]=g.toW(t,q,0);
     const ray=new THREE.Raycaster(new THREE.Vector3(x,g.hP+1,y),new THREE.Vector3(0,1,0));
     const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh);
     errors.push(hit?.point.y-(z+g.pd*(dm.ceil==='flat'?tF:q)))
    }
    return {depth,expected,errors}
   })()`)
   assert.ok(Math.abs(result.depth-result.expected)<.001,mode+' opening '+JSON.stringify(result))
   assert.ok(result.errors.every(e=>Math.abs(e)<.002),mode+' ceiling '+JSON.stringify(result))
  }
  await setupGarage()
  await run('switchLevel(1)')
  // A flat ceiling takes the level height once. Its own height can change
  // without moving the window, even after changing modes and saving.
  await run("M.wallH=9;M.roofs[0].pitch=18;DORS()[0].pitch=3;sel={kind:'dgroup',id:DORS()[0].id};changedSel()")
  const headBeforeCeiling=await run('dormerHead(DORS()[0])')
  const ceilingMode=async mode=>{
   await page.locator('#dceil .sxb').click()
   await page.locator('#dceil [data-v="'+mode+'"]').click()
  }
  await ceilingMode('flat')
  assert.equal(await run('DORS()[0].ceilH'),9)
  const height=page.locator('#dceilH')
  await height.fill("8'")
  await height.blur()
  assert.equal(await run('DORS()[0].ceilH'),8)
  await height.fill("3'")
  await height.blur()
  assert.equal(await run('DORS()[0].ceilH'),8)
  await ceilingMode('roof')
  assert.equal(await height.count(),0)
  await ceilingMode('flat')
  assert.deepEqual(await run(`(()=>{
   stashActive();M=JSON.parse(snapshot());changed();
   const dm=DORS()[0],g=dormerGeo(dm),c=dormerCeiling(dm,g);
   return [lvH(1),dormerHead(dm),c.flat,c.top(c.cut)-lvZ(1)]
  })()`),[9,headBeforeCeiling,true,8])
  await setupGarage()
  await run('switchLevel(1)')
  // Continue either dormer cheek with a thinner knee wall at the plan cut.
  const knee=await run(`(()=>{
   const auto=WALLAUTO,old=curWallType;
   WALLAUTO=false;curWallType='wt-int4';
   const t=wtThick(WT(curWallType)),checks=[];
   for(const pc of dormerPieces().filter(pc=>pc.sd)){
    const a=pc.w.b,b={x:a.x+2,y:a.y},line=a.y-pc.out.y*(pc.w.t-t)/2;
    for(const reverse of [false,true]){
     drag={type:'wall',pts:[reverse?b:a],text:''};
     const wall=wallDraft(reverse?a:b);
     checks.push(Math.abs(wall.a.y-line)<1e-6&&Math.abs(wall.b.y-line)<1e-6)
    }
   }
   drag=null;
   const pc=dormerPieces().find(p=>p.sd===1),a={x:pc.w.b.x-t/2,y:pc.w.b.y},b={x:a.x+1,y:a.y};
   addWallSeg(a,b,t,curWallType);
   const w=M.walls.at(-1);
   addWallSeg(b,{x:b.x,y:b.y+2},t,curWallType);
   WALLAUTO=auto;curWallType=old;
   sel={kind:'wall',id:w.id};changed();changedSel();renderInsp();
   return {checks,line:a.y-pc.out.y*(pc.w.t-t)/2,id:w.id}
  })()`)
  assert.deepEqual(knee.checks,[true,true,true,true])
  assert.ok(await page.locator('.wall-measure').isVisible())
  assert.match(await page.locator('.wall-measure').innerText(),/3'-1".*4'-1"/)
  const cornerBefore=await run('M.walls.at(-1).a.y')
  await page.click('#alignDormer')
  assert.ok(Math.abs(await run('M.walls.at(-1).a.y')-knee.line)<1e-6)
  assert.ok(await run(`Math.abs(M.walls.find(w=>w.id==='${knee.id}').a.y-(${knee.line}))<1e-6`))
  assert.equal(await page.locator('#alignDormer').count(),0)
  await run('undo()')
  assert.equal(await run('M.walls.at(-1).a.y'),cornerBefore)
  assert.deepEqual(errors,[])
  console.log('Dormer placement, head height, masonry windows, brick wall types, eaves, part edits, undo and save passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
