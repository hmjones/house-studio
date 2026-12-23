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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-34,-9,16,18,'Main');addRoom(-10,-14,20,28,'Garage');
   M.rooms[1].ext=[{x:-4,y:14,w:8,h:2}];
   addOpening('door',-10,-6,9,{dt:'garage-paneled',h:8,sill:-2.5});
   addOpening('door',-10,6,9,{dt:'garage-paneled',h:8,sill:-2.5});
   addOpening('door',-34,0,8,{dt:'garage-paneled',h:8,sill:-3});
   sel=null;changed();fit();setTool('select');changedSel()`)
  await pause()
  const select=async(id,v)=>{
   await page.locator('#'+id+' .sxb').click()
   await page.locator('#'+id+' [data-v="'+v+'"]').click()
  }
  const edit=async(id,s)=>{
   const field=page.locator('#'+id)
   await field.fill(s)
   await field.press('Tab')
   await pause()
  }
  const garage=()=>run('roomFloor(M.rooms[1])')
  assert.equal((await garage()).type,'framed')
  await page.locator('#tabs [data-tab="interior"]').click()
  await page.locator('#ribbon [data-label="Flooring"]').click()
  await page.locator('#ctx').getByRole('menuitem',{name:'Garage'}).click()
  assert.equal(await page.locator('#rname').inputValue(),'Garage')
  await select('rfloorType','slab')
  assert.deepEqual(await garage(),{type:'slab',depth:4/12,top:-2.5,finish:'concrete',doors:2,mixed:false})
  assert.deepEqual(await run(`[FDN().type,roomFloor(M.rooms[0]).type,fdItems().length,fdnCalc().piers.length,fdnCalc().girders.length]`),['crawl','framed',0,0,0])
  assert.equal(await run("fdnCalc().stems.filter(q=>q.slab).length"),4)
  await edit('rslabThickness','5 1/2"')
  await edit('rslabOffset',"-1' 6\"")
  assert.equal((await garage()).top,-1.5)
  assert.equal((await garage()).depth,5.5/12)
  await run('undo()')
  assert.equal((await garage()).top,-2.5)
  await run('redo()')
  assert.equal((await garage()).top,-1.5)
  const saved=await run('window.HouseStudio.getProject().model')
  await page.evaluate(m=>window.HouseStudio.loadProject(m,'test-floors'),saved)
  await pause()
  assert.equal((await garage()).top,-1.5)
  await run("enterFdn();fit()")
  const label=page.locator('[data-room-slab]')
  assert.match(await label.textContent(),/5 1\/2" CONCRETE SLAB/)
  await label.locator('text').first().click()
  await page.locator('#rslabAuto').click()
  assert.equal((await garage()).top,-2.5)
  await run("M.openings[1].sill=-2;changed()")
  assert.equal((await garage()).mixed,true)
  assert.equal((await garage()).top,-2.5)
  await run("M.openings[0].sill=-2;changed()")
  assert.equal((await garage()).top,-2)
  await run("sel=null;LOOK='color';INK=false;setMode('3d');build3dMain()")
  await pause()
  const bounds=await run(`(()=>{
   const r=M.rooms[1];R3.group.updateMatrixWorld(true)
   return MESHES(R3.group).filter(m=>m.userData.tag?.id===r.id&&m.userData.base===floorMat('concrete',true,true)).map(m=>{
    m.geometry.computeBoundingBox()
    const b=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)
    return [b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z].map(v=>+v.toFixed(4))
   })
  })()`)
  assert.deepEqual(bounds,[[-10,-2.4583,-14,10,-2,14],[-4,-2.4583,14,4,-2,16]])
  assert.deepEqual(await run("[floorMat('concrete',true,true).polygonOffset,floorMat('concrete',true).polygonOffset]"),[false,true])
  // The garage follows both thresholds. House framing and hosted doors stay put.
  const at=(x,y,z,dx,dz)=>run(`(()=>{
   R3.group.updateMatrixWorld(true)
   const ray=new THREE.Raycaster(new THREE.Vector3(${x},${y},${z}),new THREE.Vector3(${dx},0,${dz}))
   return ray.intersectObjects(MESHES(R3.group),false).find(h=>['wall','opening','foundationPart'].includes(h.object.userData.tag?.kind))?.object.userData.tag.kind
  })()`)
  assert.equal(await at(0,-1,0,1,0),'wall')
  assert.equal(await at(0,-1,6,-1,0),'opening')
  assert.equal(await at(-26,-1,0,1,0),'foundationPart')
  assert.deepEqual(await run('fdnCalc().stems.filter(q=>q.slab).map(q=>q.stemTop)'),[-2,-2,-2,-2])
  await run("pickItems(M.walls.slice(4).map(w=>({kind:'wall',id:w.id})))")
  await edit('wbaseOffset','8"')
  await run('build3dMain()')
  assert.equal(await run("M.walls.filter(w=>w.baseOffset===8/12).length"),4)
  assert.equal(await at(0,-1.65,0,1,0),'foundationPart')
  assert.equal(await at(0,-1,0,1,0),'wall')
  assert.equal(await at(0,-1.65,6,-1,0),'opening')
  await select('wtop','fixed')
  await edit('wtopOffset','-6"')
  assert.equal(await run("M.walls.slice(4).every(w=>w.topFixed&&wallHeight(w)===M.wallH-.5)"),true)
  const plate=await run("build3dMain();M.wallH")
  assert.equal(await at(0,plate-.6,0,1,0),'wall')
  assert.equal(await at(0,plate-.4,0,1,0),undefined)
  await run("sel={kind:'wall',id:M.walls[4].id};changedSel()")
  await select('wbase','custom')
  assert.equal(await page.locator('#wbaseElevation').inputValue(),"-1'-4\"")
  await edit('wbaseElevation',"-1' 6\"")
  await run("M.rooms[1].slabOffset=-1.75;changed()")
  const stem=()=>run('fdnCalc().stems.find(q=>q.w.id===M.walls[4].id).stemTop')
  assert.equal(await stem(),-1.5)
  await select('wbase','level')
  assert.equal(await stem(),0)
  await select('wbase','floor')
  assert.equal(await stem(),-1.75)
  await run("undo()")
  assert.equal(await stem(),0)
  const updated=await run('window.HouseStudio.getProject().model')
  await page.evaluate(m=>window.HouseStudio.loadProject(m,'test-bases'),updated)
  await pause()
  assert.equal(await stem(),0)
  assert.deepEqual(await run('[M.walls[5].baseOffset,M.walls[4].topOffset,M.openings[0].sill]'),[8/12,-.5,-2])
  await run("sel={kind:'room',id:M.rooms[1].id};changedSel()")
  await page.locator('#insp .prop-tabs').getByText('Materials').click()
  await select('rflr','tile')
  assert.equal((await garage()).finish,'tile')
  assert.equal((await garage()).top,-1.75)
  await page.locator('#tabs [data-tab="interior"]').click()
  await page.locator('#ribbon [data-label="Flooring"]').click()
  assert.equal(await page.locator('#rname').inputValue(),'Garage')
  await select('rfloorType','framed')
  assert.equal(await page.locator('#rslabOffset').count(),0)
  assert.equal((await garage()).finish,'tile')
  assert.equal(await run('fdnCalc().stems.some(q=>q.slab)'),false)
  await page.locator('#insp .prop-tabs').getByText('Design').click()
  await select('roomFinish','ceramic')
  await run("sel=null;INK=false;LOOK='color';setMode('3d');openFinishes()")
  await page.locator('.ex-tabs').getByText('Interior').click()
  await page.selectOption('#int-floor','hardwood')
  await page.selectOption('#int-hardwood','walnut')
  await page.selectOption('dialog [data-tile-field="floor"] [data-param="look"]','slate')
  await page.fill('#int-paint','#eeccaa')
  const wallTile=page.locator('dialog [data-tile-field="wallTile"]')
  await wallTile.locator('[data-param="color"]').fill('#446688')
  await wallTile.locator('[data-param="shape"]').selectOption('rectangle')
  await wallTile.locator('[data-param="size"]').selectOption('12x24')
  await page.waitForFunction(()=>window.check(`MESHES(R3.group).some(o=>{
   const paint=finishTex({kind:'paint',color:'#eeccaa'},false);
   return [o.userData.base].flat().includes(paint)
  })`))
  assert.equal(await page.locator('dialog .ex-apply').count(),0)
  assert.deepEqual(await run("[roomFinish({}),roomFinish({},true),roomFinish({floor:'white'}),M.interior.paint,M.interior.wallTileDesign.color,M.interior.wallTileDesign.size]"),['walnut','concrete','white','#eeccaa','#446688','12x24'])
  await page.click('[aria-label="Close materials"]')
  assert.equal((await garage()).finish,'slate')
  await run('undo()')
  assert.equal((await garage()).finish,'tile')
  // One unbroken exterior wall spans two floor types. A partition between
  // the two rooms keeps the higher bearing, with a closed transition below.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-8,20,16,'Main');
   M.rooms[0].w=10;M.rooms.push({id:'annex',name:'Annex',x:0,y:-8,w:10,h:16,floorType:'slab',slabOffset:-2});
   addWallSeg({x:0,y:-8},{x:0,y:8},.5);sel=null;changed();build3dMain()`)
  assert.deepEqual(await run("wallBaseRuns(M.walls[0],0,wallFloorLayout(0)).map(q=>[q.a,q.b,q.base])"),[[0,10,0],[10,20,-2]])
  assert.deepEqual(await run("wallBaseRuns(M.walls.at(-1),0,wallFloorLayout(0)).map(q=>[q.lower,q.base])"),[[-2,0]])
  assert.equal(await at(-5,-1.5,0,0,-1),'foundationPart')
  assert.equal(await at(5,-1.5,0,0,-1),'wall')
  assert.equal(await at(5,-1.5,0,-1,0),'wall')
  // A wall ending just outside a garage corner is closer to the flood
  // grid than the thick door wall, but it does not bound the room.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(0,0,20,28,'Annex',.927);
   addWallSeg({x:17/12,y:-7},{x:17/12,y:0},.594,'wt-lap');
   addWallSeg({x:17/12,y:.276},{x:20,y:.276},.375,'wt-int4');
   addOpening('door',0,8,9,{dt:'garage-paneled',h:8,sill:-2.5});
   addOpening('door',0,20,9,{dt:'garage-paneled',h:8,sill:-2.5});
   Object.assign(M.rooms[0],{floorType:'slab',seed:{x:10,y:14},fit:'old',x:17/12,w:20-17/12});
   sel=null;changed()`)
  const threshold=()=>run("(()=>{const r=M.rooms[0],f=roomFloor(r);return [r.x,f.doors,f.top]})()")
  assert.deepEqual(await threshold(),[0,2,-2.5])
  await run("M.rooms[0].slabOffset=-2;refitRooms()")
  assert.deepEqual(await threshold(),[0,2,-2])
  await run("delete M.rooms[0].slabOffset;changed()")
  const reopened=await run('window.HouseStudio.getProject().model')
  await page.evaluate(m=>window.HouseStudio.loadProject(m,'corner-slab'),reopened)
  assert.deepEqual(await threshold(),[0,2,-2.5])
  // The slab starts inside the return's miter. Both directions must carry
  // the lowered base to the corner without swallowing a real floor change.
  for(const reverse of [false,true]){
   assert.deepEqual(await run(`(()=>{
    const w=M.walls.find(w=>w.a.x===0&&w.b.x===0),r={x:0,y:.276,w:20,h:27.724};
    return wallBaseRuns(${reverse?'{...w,a:w.b,b:w.a}':'w'},0,[{r,slab:true,z:-2.5}])
     .map(q=>[q.a,q.b,q.base])
   })()`),[[0,28,-2.5]])
  }
  // Adjoining rooms and cut pieces use one plank grid, even across plan zero.
  assert.ok(await run(`['white','oak','walnut','gray'].every(k=>{
    if(floorMat(k,true)!==floorMat(k,false)||floorMat(k,true,true).map!==floorMat(k,false).map)return false;
    return [[-8,-4,6,13],[-2,-4,15,6],[-2,2,4,7]].every(([x,y,w,h])=>{
      const g=floorBox(x,y,w,h,.5,k),{uv,position:p}=g.attributes;
      for(let i=8;i<12;i++){
        if(uv.getX(i)!==x+w/2+p.getX(i)||uv.getY(i)!==-(y+h/2+p.getZ(i)))return false
      }
      return true
    })
  })`))
  // Outside dimensions 21 + 7.125" by 11 + 7.125". Split at x=10,
  // counting the partition and the unlabeled space on the left.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(0,0,10,11,'Main');
   addRoom(10,0,11,11,'Garage');M.rooms.shift();
   for(const w of M.walls)w.type='wt-lap';ensureTypes();
   addLevel();M.rooms=[];M.walls=[];addRoom(0,0,8,9,'Bedroom');
   for(const w of M.walls)w.type='wt-lap';ensureTypes();
   M.rooms.push({id:'deck',name:'Deck',porch:true,x:8,y:0,w:4,h:5});sel=null;renderInsp()`)
  const totals=()=>run('houseAreas().totals')
  // The deck starts at the outside face. Full wall thickness is 7.125".
  const t=7.125/12
  const expected={heated:Math.round((10+t/2)*(11+t))+Math.round((8+t)*(9+t)),
   garage:Math.round((11+t/2)*(11+t)),porch:Math.round((4-t/2)*5)}
  expected.total=expected.heated+expected.garage+expected.porch
  assert.deepEqual(await totals(),expected)
  assert.equal(await page.locator('.area-summary tbody tr').count(),2)
  await run('switchLevel(0)')
  assert.deepEqual(await totals(),expected)
  assert.deepEqual(await run('areaSchedule().unc'),[['LEVEL 1 GARAGE',expected.garage],['LEVEL 2 PORCHES',expected.porch]])
  await run("sel={kind:'room',id:M.rooms[0].id};renderInsp()")
  await select('rarea','heated')
  assert.deepEqual(await totals(),{...expected,heated:expected.heated+expected.garage,garage:0})
  // The ceiling, upper deck and guard must share one stair layout per build.
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-10,-12,20,24,'Main');
   addLevel();addRoom(-10,-12,20,24,'Upper');
   M.stairs=[{id:'test',lv:0,x:0,y:8,w:3.5,dir:'n'}];changed();setMode('3d')`)
  // A stair passing through stacked partitions clears both walls, leaves
  // the wall beneath the treads, and follows the stair when repositioned.
  assert.deepEqual(await run(`(()=>{
   const st=STAIRS()[0],layout=()=>stairLayout(st);
   const at=i=>{const L=layout();return {entries:i===0?[{st,L,rects:stairFootprint(L)}]:[]}};
   const wall={id:'cross',a:{x:8,y:-3},b:{x:-8,y:-3},t:.375,type:'wt-int4'};
   const side={...wall,id:'side',a:{x:1.8,y:10},b:{x:1.8,y:-10}};
   const outside={...wall,id:'outside',type:'wt-brick'};
   const cuts=i=>stairWallCuts([wall,side,outside],at,i,{len,dir,isExtW,clipPoly,parea});
   const lower=cuts(0),upper=cuts(1),cut=lower.get('cross')[0];
   const prior=st.x;st.x=5;
   const moved=cuts(1).get('cross')[0];
   st.x=prior;
   return [lower.size,upper.size,cut.sill>0,cut.a<8&&cut.b>8,upper.get('cross')[0].sill,moved.b<8]
  })()`),[1,1,true,true,0,true])
  for(const shape of ['straight','L','U']){
   const plan=await run(`(()=>{
    const st={...STAIRS()[0],shape:'${shape}',split:4},L=stairLayout(st);
    const level=curLv,saved=cutPreview;
    function sample(h){
     cutPreview=h;
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.innerHTML=stairPlanSVG(st);
     return {breaks:[...svg.querySelectorAll('[data-stair-break]')].map(p=>p.getAttribute('d')),
      overhead:svg.querySelectorAll('[data-stair-overhead][stroke-dasharray]').length,
      arrow:svg.querySelector('text')?.textContent}
    }
    try{
     curLv=0;
     const low=sample(2),high=sample(4),full=sample(L.c.rise/12);
     curLv=1;
     return {low,high,full,above:sample(4)}
    }finally{curLv=level;cutPreview=saved}
   })()`)
   assert.equal(plan.low.overhead,shape==='straight'?1:3)
   assert.equal(plan.high.overhead,1)
   assert.equal(plan.high.arrow,'UP')
   assert.equal(plan.low.breaks.length,1)
   assert.equal(plan.high.breaks.length,1)
   assert.notDeepEqual(plan.low.breaks,plan.high.breaks)
   assert.deepEqual(plan.full,{breaks:[],overhead:0,arrow:'UP'})
   assert.deepEqual(plan.above,{breaks:[],overhead:0,arrow:'DN'})
   const result=await run(`(()=>{
    const st=STAIRS()[0],original=stairLayout;
    st.shape='${shape}';
    let calls=0;
    try{
     stairLayout=s=>{calls++;return original(s)};
     build3dMain()
    }finally{stairLayout=original}
    const meshes=MESHES(R3.group).filter(o=>o.userData.tag?.kind==='stair');
    return [calls,meshes.length>0]
   })()`)
   assert.deepEqual(result,[1,true],shape+' stair layout')
   if(shape==='straight')continue
   await run("sel={kind:'stair',id:'test'};changedSel()")
   const panel=page.locator('#insp')
   await panel.getByRole('button',{name:'Design',exact:true}).click()
   const count=()=>run('stairLayout(ST("test")).n1')
   const initial=await count()
   await panel.locator('#stMore').click()
   assert.equal(await count(),initial+1)
   await panel.locator('#stLess').click()
   assert.equal(await count(),initial)
   await panel.locator('#stsp').fill('2')
   await panel.locator('#stsp').press('Tab')
   assert.equal(await count(),2)
   assert(await panel.locator('#stLess').isDisabled())
   await panel.locator('#stMore').click()
   assert.equal(await count(),3)
   await panel.getByRole('button',{name:'Details',exact:true}).click()
   await panel.locator('#stprofile').selectOption('modern')
   await panel.locator('#strailfin').selectOption('ebony')
   await panel.locator('#stbal').selectOption('iron')
   assert.deepEqual(await run("(()=>{const st=ST('test');return [st.railProfile,st.railFin,st.bal]})()"),['modern','ebony','iron'])
   await run("delete ST('test').split;build3dMain()")
  }
  assert.deepEqual(await run(`(()=>{
   const f=stairLayout({lv:0,x:0,y:0,w:3.5,dir:'e'}).flights[0]
   const wall=(y,a=0,b=f.run)=>({a:{x:a,y},b:{x:b,y},t:.5})
   const cross={a:{x:3,y:-4},b:{x:3,y:4},t:.5}
   const check=(walls,st={})=>stairRailRuns(st,f,3.5,walls).map(s=>s.runs.map(r=>r.kind).join('/'))
   return [check([cross]),check([wall(-2)]),check([wall(-2),wall(2)]),
    check([wall(2,0,4),wall(2,4)]),check([wall(-2,2,5)]),
    check([wall(2),wall(-2)],{railL:'wall'}),check([wall(-3)]),
    check([wall(2),wall(-2,2,5)]),check([wall(-2)],{railL:'wall'})]
  })()`),[['open','open'],['none','open'],['none','wall'],['open','none'],
   ['open/none/open','open'],['wall','none'],['open','open'],
   ['open/none/open','none/wall/none'],['wall','open']])
  await run("fdnView=false;setMode('plan');switchLevel(0);M.stairs=[];sel=null;TOPT.stair.shape='L';fit();draw()")
  await pause()
  await run("setTool('stair')")
  await pause()
  const [x,y,step]=await run("(()=>{const r=svg.getBoundingClientRect(),p=toS({x:-4,y:6});return [r.left+p.x,r.top+p.y,view.s*10/12]})()")
  await page.mouse.move(x,y)
  assert.equal(await page.locator('[data-stair="preview"]').count(),1)
  await page.mouse.down()
  await page.mouse.move(x,y-90)
  await page.mouse.up()
  assert.equal(await run("STAIRS()[0].dir"),'n')
  const grip=await page.locator('[data-landing]').boundingBox()
  const initial=await run('stairLayout(STAIRS()[0]).n1')
  await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2)
  await page.mouse.down()
  await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2-step)
  await page.mouse.up()
  assert.equal(await run('STAIRS()[0].split'),initial+1)
  assert.deepEqual(errors,[])
  console.log('Room floors, wall offsets, shared transitions, garage thresholds, finishes and persistence passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
