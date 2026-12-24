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
  await run(`M=blankModel();curLv=0;M.wallH=10;setMode('plan');setTool('select');ensureTypes();
   addRoom(-10,-10,20,20,'House');
   {
    const host=Object.assign(addRoofRect(-10,-10,10,10,'gable'),{ridge:'x',pitch:12,tails:'ogee'});
    const wing=Object.assign(addRoofRect(-10,9.7,0,12,'shed'),{high:'y0',pitch:4,join:host.id,tails:'ogee'});
    M.dormers=[{id:'test',type:'shed',roof:host.id,x:-5,y:8.25,w:3,h:4,pitch:4}];
    sel={kind:'roof',id:wing.id};changed();changedSel();fit()
   }`)
  const select=page.locator('#roofConnection')
  assert.ok(await select.isVisible())
  const before=await run("M.roofs.map(r=>[r.id,r.join,r.pitch,roofBase(r).yr])")
  await select.selectOption('swept')
  await pause()
  const check=()=>run(`(()=>{
   const [h,r]=M.roofs,P=roofFaces(r).B.extension
   return [!!P?.swept,r.join===h.id,!!dormerGeo(DORS()[0]),
    !roofFaceAt(-4,10,h.id),!!roofFaceAt(5,10,h.id),
    Math.abs(P.height(P.L)-10.75)<1e-6,
    Math.abs((P.height(0)-P.height(.00001))/.00001-1)<.001,
    rakeEdges(r).filter(e=>e.k==='x0').length===33,
    eaveRuns(r).length===1]
  })()`)
  assert.deepEqual(await check(),Array(9).fill(true))
  // On a swept host, visible cheek courses must stop at the curved roof.
  const cheek=await run(`(()=>{
   const dm=DORS()[0],g=dormerGeo(dm),{R,off,cy,rv}=captureElev('right',.25);
   const lines=R.lines[1],rows=[];
   for(let i=0;i<lines.length;i+=4){
    const [x,y,X,Y]=lines.slice(i,i+4);
    if(Math.abs(y-Y)>.001||Math.abs(X-x)<.1||R.pick((x+X)/2,y)?.kind!=='dwall')continue;
    const z=y+cy,depth=q=>dm.y-(q+off)*rv.z;
    for(const q of [depth(x),depth(X)]){
     const low=Math.max(...g.bands.map(b=>b.c+b.m*q));
     if(q<-.01||z<low-.01||z>g.zt+g.pd*q+.01)return false
    }
    rows.push(z)
   }
   return rows.length>3
  })()`)
  assert.ok(cheek,'visible siding follows the swept host and shed roof')
  // Repeated selection queries reuse host faces, but a pitch edit must
  // invalidate them even before the next 3D rebuild.
  assert.deepEqual(await run(`(()=>{
   const dm=DORS()[0],host=M.roofs[0],pitch=host.pitch
   const first=dormerGeo(dm),original=joinedRoofFaces
   let calls=0
   try{
    joinedRoofFaces=r=>{calls++;return original(r)}
    const second=dormerGeo(dm),hits=calls
    host.pitch=pitch+1
    const edited=dormerGeo(dm)
    return [hits,second.hP===first.hP,calls>hits,edited.hP!==first.hP]
   }finally{host.pitch=pitch;joinedRoofFaces=original}
  })()`),[0,true,true,true])
  // Wall previews replace the model on each move. A point query may
  // share surfaces but must resolve the current host and bearing.
  assert.deepEqual(await run(`(()=>{
   const model=M
   try{
    drag={type:'wmove',moved:true}
    const sample=()=>{
     planBearings=new Map()
     const host=M.roofs[0],hit=roofFaceAt(5,10,host.id)
     return {faces:planHitFaces(host),current:hit.r===host,z:hit.h}
    }
    const first=sample()
    M=JSON.parse(snapshot())
    const next=sample()
    M.roofs[0].bearingOffsetIn=12
    const raised=sample()
    return [first.faces===next.faces,next.current,raised.faces!==next.faces,
     Math.abs(raised.z-next.z-1)<1e-6]
   }finally{M=model;drag=null;planBearings=null}
  })()`),[true,true,true,true])
  const breakLine=()=>run(`(()=>{
   const d=captureElev('front',1/DPI),p=roofFaces(M.roofs[1]).B.extension;
   for(const [i,q] of Object.entries(d.R.byTag)){
    if(d.R.tags[i].kind!=='roof')continue;
    for(let j=0;j<q.length;j+=4)if(Math.abs(q[j+1]+d.cy-p.top)<.001&&
     Math.abs(q[j+3]-q[j+1])<.001&&Math.abs(q[j]-q[j+2])>1)return true
   }
   return false
  })()`)
  assert.equal(await breakLine(),false,'tangent sweep has no break in elevation')
  assert.deepEqual(await run(`(()=>{
   const [host,wing]=M.roofs,trim=joinedRakeTrim(M.roofs)
   const run=eaveRuns(host).find(q=>q.k==='y1')
   const left=r=>trim.get(r).filter(e=>e.k==='x0')
   return [run.ca===run.a,run.ca===wing.x1,
    left(host).length===1,left(wing).length===34,
    left(wing).some(e=>Math.min(e.p[1],e.q[1])===0)]
  })()`),Array(5).fill(true))
  const slider=page.locator('#sweepLength')
  assert.ok(await slider.isVisible())
  // The garage rake can go flush without losing the extension or its controls.
  await run("M.roofs[0].rov=0;changed();changedSel();build3d()")
  assert.ok(await slider.isVisible())
  assert.equal(await run("roofFaces(M.roofs[1]).B.E.x0===roofFaces(M.roofs[0]).B.E.x0"),true)
  for(const value of ['1','0','same']){
   await page.locator('#insp .prop-tabs button',{hasText:'Details'}).click()
   await page.locator('#rrov .sxb').click()
   await page.locator('#rrov [data-v="'+value+'"]').click()
   await pause()
   await page.locator('#insp .prop-tabs button',{hasText:'Design'}).click()
   assert.equal(await select.inputValue(),'swept')
   assert.deepEqual(await check(),Array(9).fill(true))
   assert.equal(await run('M.roofs[1].rov'),value==='same'?null:Number(value))
  }
  await run("delete M.roofs[0].rov;changed();changedSel();build3d()")
  const start=()=>run("roofFaces(M.roofs[1]).B.extension.start")
  const head=()=>run("dormerHead(DORS()[0])")
  const initial=await head()
  assert.ok(await start()<7,'sweep should reach beyond the dormer')
  await slider.press('Home')
  await pause()
  assert.ok(await start()>9)
  assert.ok(Math.abs(await head()-initial)<1e-8)
  await slider.press('End')
  await pause()
  assert.ok(await start()<7)
  assert.deepEqual(await check(),Array(9).fill(true))
  assert.ok(await run(`(()=>{
   const r=M.roofs[1],d=DORS()[0],G=dormerGeo(d),faces=roofFaces(r).faces
   return G.hP+G.curb-roofFaceAt(d.x,d.y,r.id).h>=DORMER_MIN_CURB-1e-6 &&
    dormerHoleFaces(r,faces,false).length>faces.length
  })()`))
  await page.locator('#sweepPitch').fill('3/12')
  await page.locator('#sweepPitch').press('Enter')
  await pause()
  assert.equal(await run("roofFaces(M.roofs[1]).B.extension.end"),.25)
  // A second gable overlaps the outer corner of the swept shed.
  await run(`(()=>{
   const [,wing]=M.roofs;
   const other=Object.assign(addRoofRect(-.6,12,8,18,'gable'),{ridge:'y'});
   wing.joins2=[{id:other.id,side:'y1',leg:false}];changed();changedSel()
  })()`)
  assert.equal(await select.inputValue(),'swept')
  assert.ok(await slider.isVisible())
  assert.deepEqual(await run(`(()=>{
   const [host,wing,other]=M.roofs;
   return [roofFaces(host).B.extensionCuts.length,!!roofFaces(other).B.extensionCuts,
    !!roofFaces(wing).B.extension?.swept,!!roofFaceAt(-5,12.5,wing.id),
    !!roofFaceAt(0,12.5,wing.id),!!roofFaceAt(0,12.5,other.id)]
  })()`),[1,false,true,true,false,true])
  await select.selectOption('standard')
  await pause()
  await select.selectOption('swept')
  await pause()
  assert.ok(await slider.isVisible())
  await run("M.roofs.pop();delete M.roofs[1].joins2;changed();changedSel()")
  await select.selectOption('broken')
  await pause()
  assert.equal(await run("roofFaces(M.roofs[1]).B.extension.swept"),false)
  assert.equal(await breakLine(),true,'broken pitch keeps its crease')
  await select.selectOption('standard')
  await pause()
  assert.deepEqual(await run("M.roofs.map(r=>[r.id,r.join,r.pitch,roofBase(r).yr])"),before)
  // Moving the host end past a previously shared rake creates a return.
  // Both lower eaves must reach the walls regardless of the sweep overhang.
  for(const ov of [.5,1,2]){
   assert.deepEqual(await run(`(()=>{
    const [host,wing]=M.roofs
    host.x0=-18
    Object.assign(wing,{connection:'swept',connectionHost:host.id,ov:${ov}})
    changed()
    const [left,right]=eaveRuns(host).filter(q=>q.k==='y1').sort((a,b)=>a.a-b.a)
    return [left.b,left.cb,right.a,right.ca,
     !!roofFaceAt(wing.x0-.01,10.5,host.id),!!roofFaceAt(wing.x1+.01,10.5,host.id),
     !!roofFaceAt(wing.x0+.01,10.5,host.id)]
   })()`),[-10,-10,0,0,true,true,false])
  }
  // The host footprint projects four inches past its finished gable.
  // One wing slope shares the rake and the other runs under it to the wall.
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();
   addRoom(-10,-10,20,20,'House',wtThick(WT('wt-lap')));
   {
    const host=Object.assign(addRoofRect(-10,-10,10,10+wtThick(WT('wt-lap'))/2+4/12,'gable'),{ridge:'y',pitch:12});
    Object.assign(addRoofRect(-10,10,0,15,'gable'),{ridge:'y',join:host.id,joinSide:'y0'});
    changed()
   }`)
  for(const overhang of [.125,1,2]){
   const [wall,edge,shared,lower,trim]=await run(`(()=>{
    const [host,wing]=M.roofs
    host.rov=${overhang}
    const H=roofBase(host),wall=gablePlane(host,H,'y1')
    const {B,faces}=roofFaces(wing),skin=roofWallClip(wing,faces,B)
    const start=x=>Math.min(...skin.flat().filter(p=>Math.abs(p[0]-x)<.001).map(p=>p[1]))
    return [wall,H.E.y1,start(B.E.x0),start(B.E.x1),eaveRuns(wing).find(q=>q.k==='x1').a]
   })()`)
   assert.equal(wall,await run("M.roofs[0].y1-4/12"))
   assert.ok(Math.abs(shared-edge)<1e-6)
   assert.ok(Math.abs(lower-wall)<1e-6)
   assert.ok(Math.abs(trim-wall)<1e-6)
  }
  // A hip porch between two gables needs a continuous front plane up to
  // both valleys. Test each handedness, then shorten and detach the wing.
  for(const sign of [-1,1]){
   const result=await run(`(()=>{
    M=blankModel();curLv=0;M.wallH=10;ensureTypes();
    const sign=${sign},side=sign<0?'x0':'x1',free=oppositeRoofSide(side);
    const gable=(a,b,c,d,ridge,pitch)=>Object.assign(addRoofRect(a,b,c,d,'gable'),{ridge,pitch,ov:1,th:.75,join:null});
    const wing=gable(sign<0?-34:12,-24,sign<0?-12:34,18,'y',14);
    const host=gable(-12,-10,12,10,'x',12);
    const p=addPorch(-12,-20,24,10);p.roof='hip';p.pitch=4;
    const r=Object.assign(addRoofRect(-12,-20,12,-10,'hip'),{porchOf:p.id,ov:1,th:.75,pitch:4,join:host.id,joinSide:'y1',joins2:[{id:wing.id,side,leg:true}]});
    const plane=roofPlanes(r,roofBase(r)).map(p=>p.s);
    const y=-14,x=sign*(12+6*4/14);
    const inside=roofFaceAt(x-sign*.01,y,r.id),outside=roofFaceAt(x+sign*.01,y,wing.id);
    const checks=[plane.includes(free),!plane.includes(side),
     Math.abs(inside?.h-(RPL(r)+r.th+2))<.001,
     Math.abs(outside?.h-inside?.h)<.02,
     !roofFaceAt(x+sign*.01,y,r.id),!roofFaceAt(x-sign*.01,y,wing.id)];
    wing.y0=-16;checks.push(roofPlanes(r,roofBase(r)).some(p=>p.s===side));
    wing.y0=-24;delete r.joins2;checks.push(roofPlanes(r,roofBase(r)).some(p=>p.s===side));
    return checks
   })()`)
   assert.deepEqual(result,Array(8).fill(true))
  }
  const sweep=await run(`(()=>{
   M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   addWallSeg({x:8,y:12},{x:8,y:20},wtThick(WT('wt-lap')),'wt-lap');
   const wall=M.walls.at(-1);
   const host=Object.assign(addRoofRect(-24,-20,0,20,'gable'),{ridge:'y',pitch:14});
   const main=Object.assign(addRoofRect(0,-12,30,10,'gable'),{ridge:'x',pitch:11});
   const wing=Object.assign(addRoofRect(0,13,8,20,'shed'),{high:'x0',pitch:3,ov:1,th:.75,
    join:host.id,connection:'swept',connectionHost:host.id,joins2:[{id:main.id,side:'y0',leg:false}]});
   const ridge=roofBase(host).yr;
   return [10,9,10].map(h=>{
    wall.ht=h;changed();
    const p=roofFaces(wing).B.extension;
    return [Math.round((p.height(p.L)-wing.th)*100)/100,!!roofFaceAt(2,11.5,wing.id),roofBase(host).yr===ridge]
   })
  })()`)
  assert.deepEqual(sweep,[[10,true,true],[9,true,true],[10,true,true]])
  // Neither wall needs a saved link to the sweep. The partition ends
  // inside the valley extension, short of the shed's drawn footprint.
  const trimmed=await run(`(()=>{
   const wing=M.roofs.at(-1);
   M.walls.at(-1).ht=8;
   addWallSeg({x:-12,y:20},{x:8,y:20},wtThick(WT('wt-brick')),'wt-brick');
   const end=M.walls.at(-1);
   addWallSeg({x:7,y:4},{x:7,y:11.8},wtThick(WT('wt-int4')),'wt-int4');
   const partition=M.walls.at(-1);
   delete wing.wallLinks;changed();view3.mode='3d';build3d();
   return [end,partition].map(w=>{
    let under=0,full=false,above=false;
    R3.group.traverse(o=>{
     if(!o.isMesh||o.userData.tag?.id!==w.id)return;
     const a=o.geometry.attributes.position;
     for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getZ(i),h=a.getY(i);
      if(h<7)continue;
      const cap=roofUnder(x,y,0,[wing]);
      if(cap!=null&&cap<9.5){under++;if(h>cap+.03)above=true}
      if(cap==null&&Math.abs(h-10)<.01)full=true
     }
    });
    return [under>0,full,above]
   })
  })()`)
  assert.deepEqual(trimmed,[[true,true,false],[true,true,false]])
  // A wall under both the sweep and a separate gable must not grow
  // another exterior face across the bottom four feet of the gable.
  const owners=await run(`(()=>{
   const wall=M.walls.at(-2),host=M.roofs[0];
   R3.group.updateMatrixWorld(true);
   return [-8.1,-6.1,-4.1].map(x=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,11.25,25),new THREE.Vector3(0,0,-1));
    const hits=ray.intersectObject(R3.group,true).filter(h=>h.object.isMesh&&h.point.z>19&&h.point.z<21);
    return [hits.some(h=>h.object.userData.tag?.id===host.id+'|y1'),hits.some(h=>h.object.userData.tag?.id===wall.id)]
   })
  })()`)
  assert.deepEqual(owners,Array(3).fill([true,false]))
  // The adjacent higher shed needs its full wall and a siding return
  // where the sweep drops below the main eave.
  const joint=await run(`(()=>{
   const [,main,wing]=M.roofs;
   addWallSeg({x:7.7,y:12},{x:20,y:12},wtThick(WT('wt-lap')),'wt-lap');
   const front=M.walls.at(-1);
   const upper=Object.assign(addRoofRect(7.4,10,20,12+front.t/2,'shed'),{
    high:'y0',pitch:3,ov:1,th:.75,join:main.id,connection:'swept',connectionHost:main.id
   });
   changed();build3d();R3.group.updateMatrixWorld(true);
   const hit=(x,y,z,dx,dz,id)=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,0,dz),0,1);
    return ray.intersectObject(R3.group,true).some(h=>h.object.isMesh&&h.object.userData.tag?.id===id)
   };
   const brick=M.walls.find(w=>w.type==='wt-brick');
   return [hit(8.4,9.5,12.8,0,-1,front.id),hit(7.2,9.5,11.5,1,0,front.id),
    hit(6.8,9.35,11.5,0,-1,front.id),hit(.1,9.99,20.7,0,-1,brick.id)]
  })()`)
  assert.deepEqual(joint,[true,true,true,true])
  // The walls stop short, but the roof surfaces cross. Either pick order
  // should add a valley without replacing either primary connection.
  for(const mode of ['swept','broken'])for(const reverse of [false,true]){
   const result=await run(`(()=>{
    const [host,main,wing,upper]=M.roofs;
    upper.connection='${mode}';changed();
    const seats=()=>[wing,upper].map(r=>{
     const p=roofFaces(r).B.extension;
     return p.height(p.L)-r.th
    });
    const before=seats();
    const ok=${reverse} ? addJoin(wing,upper) : addJoin(upper,wing);
    changed();build3d();
    const checks=[ok!==false,upper.connection==='${mode}'&&wing.connection==='swept',
     upper.join===main.id,wing.join===host.id,
     wing.joins2.some(j=>j.id===main.id),roofFaces(upper).B.sweepValley==='x0',
     seats().every((h,i)=>Math.abs(h-before[i])<.001)];
    const edge=eaveRuns(upper).find(q=>q.k==='y1');
    checks.push(!!edge&&edge.ca===edge.a&&edge.a<upper.x0);
    const front=M.walls.find(w=>w.a.y===12&&w.b.y===12);
    if(!${reverse}&&upper.connection==='swept'){
     const {R,off,cy}=captureElev('front',.25),a=R.lines[1];
     const courses=x=>{
      const rows=[];
      for(let i=0;i<a.length;i+=4){
       const [u,v,U,V]=a.slice(i,i+4),z=v+cy;
       if(z>9.2&&z<9.95&&Math.abs(v-V)<.001&&(u+off-x)*(U+off-x)<0)rows.push(z)
      }
      return rows
     };
     const left=courses(6.8),right=courses(8.4);
     if(!left.length||!left.every(z=>right.some(h=>Math.abs(h-z)<.001)))return {left,right}
    }
    R3.group.updateMatrixWorld(true);
    for(const x of [6.8,7.69,7.71,8.4]){
     const ray=new THREE.Raycaster(new THREE.Vector3(x,9.5,12.8),new THREE.Vector3(0,0,-1));
     const face=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh&&h.object.userData.tag?.id===front.id);
     checks.push(Math.abs(face?.point.z-(12+front.t/2))<.001)
    }
    for(const y of [10.5,11.5,12.15]){
     let a=-8,b=7;
     for(let i=0;i<20;i++){
      const x=(a+b)/2;
      if(roofFaceAt(x,y,upper.id))b=x;else a=x
     }
     const left=roofFaceAt(a-.01,y,wing.id),right=roofFaceAt(b+.01,y,upper.id);
     checks.push(b<6&&Math.abs(left?.h-right?.h)<.03&&!roofFaceAt(b+.01,y,wing.id))
    }
    upper.joins2=upper.joins2.filter(j=>j.id!==wing.id);changed();build3d();
    checks.push(!roofFaces(upper).B.sweepValley&&!roofFaceAt(5,11.5,upper.id));
    return checks
   })()`)
   assert.deepEqual(result,Array(16).fill(true))
  }
  // A higher crossing gable folds down at the receiving roof's pitch.
  const hips=await run(`(()=>{
   const checks=[]
   for(const axis of ['x','y'])for(const sign of [-1,1]){
    M=blankModel();curLv=0;M.wallH=10;ensureTypes()
    const xy=(u,v)=>axis==='x'?[u,v]:[v,u]
    const make=(u0,u1,v0,v1,ridge,pitch)=>Object.assign(addRoofRect(...xy(u0,v0),...xy(u1,v1),'gable'),{ridge,pitch,ov:1,th:.75})
    const host=make(-10,10,-24,24,axis==='x'?'y':'x',9)
    const wing=make(sign>0?10:-26,sign>0?26:-10,-9,9,axis,12)
    wing.join=host.id;changed()
    checks.push(!eaveRuns(wing).some(q=>q.k===axis+(sign>0?'0':'1')))
    const at=(u,r=wing)=>roofFaceAt(...xy(sign*u,.1),r.id)?.h
    const near=(a,b)=>Math.abs(a-b)<.001
    checks.push(near(at(.5),18.625),near(at(1.5),19.375),near(at(3),19.65),
     at(-.2)==null,near(at(-.2,host),18.1))
    for(const pitch of [10.8,12]){
     host.pitch=pitch;changed()
     checks.push(!roofFaces(wing).B.joinHips?.length)
    }
   }
   return checks
  })()`)
  assert.deepEqual(hips,Array(32).fill(true))
  // Editing one end must leave the valley and swept shed on the other
  // side of the house intact, even when the old rake was flush.
  const endEdits=await run(`(()=>{
   M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   const garage=Object.assign(addRoofRect(-20,-20,0,20,'gable'),{ridge:'y',pitch:14});
   const main=Object.assign(addRoofRect(0,-10,40,10,'gable'),{ridge:'x',pitch:12,ov:1.5,rov:0,join:garage.id});
   const shed=Object.assign(addRoofRect(6,10,15,12,'shed'),{pitch:4,high:'y0',join:main.id,connectionHost:main.id,connection:'swept'});
   const wing=Object.assign(addRoofRect(40,-6,47,6,'hip'),{pitch:6,ends:{x0:'wall'}});
   const separate=Object.assign(addRoofRect(42,-6,46,6,'hip'),{pitch:6,ends:{x0:'wall'}});
   const edit=v=>{
    sel={kind:'roof',id:main.id};renderInsp();
    document.querySelector('#rend-x1 [data-v="'+v+'"]').click()
   };
   changed();
   const before=JSON.stringify(roofFaces(shed).faces);
   edit('hip');
   const {B}=roofFaces(main),eaves=eaveRuns(main);
   const result={
    overhang:['y0','y1','x1'].map(k=>Math.abs(B.E[k]-B.F[k])),
    equalEaves:['y0','y1','x1'].every(k=>eaves.some(e=>e.k===k&&Math.abs(e.z-eaves[0].z)<.00001)),
    preserved:main.join===garage.id&&!!roofFaces(shed).B.extension?.swept&&JSON.stringify(roofFaces(shed).faces)===before,
    valley:wing.join===main.id&&!roofBase(wing).Ts[0].atEnd&&!!roofFaceAt(39.5,0,wing.id)&&!roofFaceAt(39.5,0,main.id),
    separate:!separate.join&&separate.ends.x0==='wall'
   };
   undo();
   result.undone=RF(wing.id).ends?.x0==='wall'&&!RF(wing.id).join&&endStyle(RF(main.id),'x1')==='gable';
   redo();
   result.redone=RF(wing.id).join===main.id&&endStyle(RF(main.id),'x1')==='hip';
   edit('gable');
   result.back=roofBase(RF(wing.id)).Ts[0].atEnd&&RF(main.id).rov===0&&roofBase(RF(main.id)).E.x1<40.5;
   // Older files may already store the entire roof as a hip.
   const host=RF(main.id);host.type='hip';delete host.ends;changed();
   result.saved=!!roofFaces(RF(shed.id)).B.extension?.swept&&!roofBase(RF(wing.id)).Ts[0].atEnd;
   return result
  })()`)
  assert.deepEqual(endEdits,{overhang:[1.5,1.5,1.5],equalEaves:true,preserved:true,valley:true,
   separate:true,undone:true,redone:true,back:true,saved:true})
  // The crossing gable continues past its footprint into the host's cut.
  // The knee wall must stay under both planes as it crosses the valley.
  const knee=await run(`(()=>{
   M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   const host=Object.assign(addRoofRect(-37,-27,-16,30,'gable'),{ridge:'y',pitch:14,ov:1,th:.75,bearingOffsetIn:14});
   const wing=Object.assign(addRoofRect(-17,-14,30,15,'gable'),{ridge:'x',pitch:11,ov:1,th:.75,join:host.id});
   changed();addLevel();switchLevel(1);
   addWallSeg({x:-19,y:5.5},{x:-19,y:16.5},.375,'wt-int4');
   changed();build3dMain();R3.group.updateMatrixWorld(true);
   return withPlanRoofs(()=>{
    const roofAt=wallRoofProfile(1),z=roofUnder(-19,8,0,[wing]);
    let count=0,excess=-Infinity;
    R3.group.traverse(o=>{
     if(!o.isMesh||o.userData.tag?.id!==M.walls.at(-1).id)return;
     const a=o.geometry.attributes.position;
     for(let i=0;i<a.count;i++){
      const p=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
      const cap=roofUnder(p.x,p.z,0,[host,wing]);
      if(cap!=null){count++;excess=Math.max(excess,p.y-cap-LVZ)}
     }
    });
    return [z!=null,roofUnder(-19,8,0,[host])==null,Math.abs(roofAt(-19,8)+lvZ(1)-LVZ-z)<.001,count>0,excess<.001]
   })
  })()`)
  assert.deepEqual(knee,[true,true,true,true,true])
  // A rear shed joins the house uphill, a gable on one rake and
  // a hip porch on the other. Both valleys extend past the overhang.
  const valleys=await run(`(()=>{
   M=blankModel();curLv=0;M.wallH=10;ensureTypes();
   const host=Object.assign(addRoofRect(-1,0,48,30,'gable'),{ridge:'x',pitch:11});
   const garage=Object.assign(addRoofRect(-20,-14,0,36,'gable'),{ridge:'y',pitch:14});
   host.join=garage.id;host.joinSide='x0';
   const porch=Object.assign(addRoofRect(10,-17,34,0,'hip'),{pitch:4,join:host.id,joinSide:'y1'});
   const shed=Object.assign(addRoofRect(0,-10,10,0,'shed'),{high:'y1',pitch:3,ov:.5,join:host.id,
    joins2:[{id:garage.id,side:'x0',leg:true},{id:porch.id,side:'x1',leg:true}]});
   const roofs=[host,garage,porch,shed];
   function check(){
    changed();
    const finished=roofs.map(r=>roofFaces(r).faces),raw=roofs.map(r=>roofFacesRaw(r).faces);
    const heights=(faces,x,y)=>faces.flatMap(f=>{
     if(!inPoly(f,x,y))return [];
     const p=plane3(...f);return [p.a*x+p.b*y+p.c]
    });
    for(const y of [-8.1,-3.42,.45,2.13])for(let x=-4.03;x<21;x+=.17){
     const expected=Math.max(...raw.flatMap(fs=>heights(fs,x,y)));
     const actual=finished.map(fs=>heights(fs,x,y));
     if(Math.abs(Math.max(...actual.flat())-expected)>.001||
        (actual[3].length&&actual.flat().length!==1))return {x,y,expected,actual}
    }
    return true
   }
   const first=check();shed.joins2.reverse();shed.ov=1;
   const second=check();shed.joins2=[];
   return [first,second,roofBase(shed).E.x0,roofBase(shed).E.x1]
  })()`)
  assert.deepEqual(valleys,[true,true,-1,11])
  // A downspout should discharge onto the highest lower roof. Moving that
  // roof away should restore the full drop to grade on the next build.
  const drops=await run(`(()=>{
   const source={id:'upper',gutter:'half',z:9},lower={z:5},overhead={z:14};
   return [5,7,null].map(z=>{
    lower.z=z;
    let bottom=Infinity,calls=0;
    const {runsFor}=buildRoofEdges({
     roofs:z===null?[source,overhead]:[source,lower,overhead],
     MAT:{},sweepSteps:[],elev:true,plane3,roofOwner:r=>r.id,tag:()=>{},
     joinedRakeTrim:()=>new Map(),
     eaveRuns:()=>{calls++;return [{a:0,b:12,v:0,z:12,ov:1,o:{x:0,y:1}}]},
     roofFaces:r=>({faces:[[[0,-2,r.z],[12,-2,r.z],[12,2,r.z],[0,2,r.z]]]}),
     add:(g,mat)=>{
      g.computeBoundingBox();bottom=g.boundingBox.min.y;
      g.dispose();mat.dispose()
     }
    });
    runsFor(source);
    return [Math.round(bottom),calls]
   })
  })()`)
  assert.deepEqual(drops,[[5,1],[7,1],[0,1]])
  assert.deepEqual(errors,[])
  console.log('Joined shed transitions passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
