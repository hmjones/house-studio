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
  await run(`M=blankModel();curLv=0;sel=null;M.wallH=10;setMode('plan');setTool('select');
   ensureTypes();
   const room=addRoom(-24,-16,33.5,25,'House',wtThick(WT('wt-lap')));
   room.seed={x:-7.25,y:-3.5};
   for(const w of M.walls)w.type='wt-lap';
   ensureTypes();
   stashActive();LVL().push({name:'Level 2',z:11,h:3,walls:[],openings:[],rooms:[],cabs:[]});
   stackLevel(1);
   const h=M.walls[0].t/2,main=addRoofRect(-24-h,-16-h,9.5+h,9+h,'gable');
   Object.assign(main,{onLv:1,tails:'square',tsz:'2x8',tsp:16,pitch:12,on:M.walls.filter(w=>w.a.y===w.b.y).map(w=>w.id)});
   changed();fit();
   const right=M.walls.find(w=>w.a.x===9.5&&w.b.x===9.5);
   const prev=snapshot();splitWall(right,11);commit(prev)`)
  assert.equal(await run(`(()=>{const b=snapshot(),w=M.walls.find(w=>w.a.x===9.5&&w.b.x===9.5&&w.a.y===-16);
   if(!moveSeg(w.id,-15))return false;commit(b);return true})()`),true)
  await pause()
  const tails=()=>run('M.roofs.slice(0,2).map(r=>[r.tails,r.tsz,r.tsp])')
  const expected=['square','2x8',16]
  assert.deepEqual(await tails(),[expected,expected])
  assert.equal(await run('M.roofs[1].join===M.roofs[0].id'),true)
  // Existing generated wings may predate tail inheritance. Keep explicit choices independent.
  await run(`for(const key of ['tails','tsz','tsp'])delete M.roofs[1][key];changed()`)
  assert.deepEqual(await tails(),[expected,expected])
  await run(`M.roofs[1].tails='none';delete M.roofs[1].tsz;delete M.roofs[1].tsp;changed()`)
  assert.equal(await run('M.roofs[1].tails'),'none')
  await run(`delete M.roofs[1].tails;M.roofs[1].joinSide='x0';changed()`)
  assert.equal(await run('M.roofs[1].tails'),undefined)
  await run(`delete M.roofs[1].joinSide;changed();M.roofs[0].tsp=24;changed()`)
  assert.deepEqual(await tails(),[['square','2x8',24],expected])

  // A narrow ground-floor wing sits under only one face of the upper
  // gable. Verify the finished eave and its bearing, not just the link.
  const wingHeights=()=>run(`(()=>{
   const [main,wing]=M.roofs,B=roofFaces(wing).B;
   const eave=r=>eaveRuns(r).find(q=>q.k==='y0').z;
   const settings=bearingSettings(wing,B);
   return [B.continues===main,+Math.abs(eave(main)-eave(wing)).toFixed(6),
    ...settings.heights.map(z=>+z.toFixed(6)),...settings.offsets]
  })()`)
  assert.deepEqual(await wingHeights(),[true,0,14,14,0,0])
  await run('M.roofs[1].bearingOffsetIn=6;changed()')
  assert.deepEqual(await wingHeights(),[false,3.5,10.5,10.5,6,6])
  await run("const r=M.roofs[1];delete r.bearingOffsetIn;setPlateHeight(r,'y0',11);changed()")
  assert.deepEqual(await wingHeights(),[false,3,11,10,12,0])
  await run("const r=M.roofs[1];setPlateHeight(r,'y0',null);r.matchPitch=false;changed()")
  assert.deepEqual(await wingHeights(),[false,4,10,10,0,0])
  await run('delete M.roofs[1].matchPitch;changed()')
  assert.deepEqual(await wingHeights(),[true,0,14,14,0,0])

  // Outside the main gable, fill only under the joined wing. Check the actual mesh too.
  assert.equal(await run('fillUnder(10,1)'),null)
  assert.equal(await run('fillUnder(10,-5)===roofUnder(10,-5,10,[M.roofs[1]])'),true)
  const wallId=await run('M.walls.find(w=>w.a.y===-5&&w.b.y===-5).id')
  await run("setMode('3d')")
  await page.waitForFunction(()=>window.check('!!R3.group && MESHES(R3.group).some(m=>m.userData.tag?.id===M.walls.at(-1).id)'))
  assert.equal(await run(`(()=>{
   R3.group.updateMatrixWorld(true);
   const meshes=MESHES(R3.group).filter(m=>m.userData.tag?.id===M.walls.at(-1).id);
   for(const x of [9.81,10,10.5,11,12])for(const z of [10.1,11,13]){
    const ray=new THREE.Raycaster(new THREE.Vector3(x,z,-1),new THREE.Vector3(0,0,-1));
    const hit=ray.intersectObjects(meshes,false)[0];
    if(!hit||Math.abs(hit.point.z-(-5+M.walls.at(-1).t/2))>.01)return false
   }
   return true
  })()`),true)

  // A shallow, unrelated bay shares the wall's x range. It must not block drag or nudge.
  await run(`setMode('plan');setTool('select');sel=null;
   addRoofRect(15,44,24,46.5,'hip');M.roofs.splice(1,0,M.roofs.pop());changed();fit()`)
  await pause()
  const [x,y,y2]=await run(`(()=>{
   const b=svg.getBoundingClientRect(),p=toS({x:17,y:-5}),q=toS({x:17,y:-3});
   return [b.left+p.x,b.top+p.y,b.top+q.y]
  })()`)
  await page.mouse.click(x,y)
  await pause()
  assert.equal(await run('sel?.id'),wallId)
  await page.mouse.down()
  await page.mouse.move(x,y2,{steps:6})
  await page.mouse.up()
  await pause()
  const position=()=>run(`W(sel.id).a.y`)
  const moved=await position()
  assert.ok(Math.abs(moved+3)<.15)
  await page.keyboard.press('ArrowDown')
  await pause()
  assert.ok(Math.abs(await position()-moved-1/12)<.0001)
  assert.equal(await run('Math.abs(M.roofs[2].y1-W(sel.id).b.y-W(sel.id).t/2)<.0001'),true)
  assert.deepEqual(await run('[M.roofs[1].y0,M.roofs[1].y1,M.roofs.length]'),[44,46.5,3])
  // A lower gable crosses a passage and runs into an extension of the main slope.
  await run(`M=blankModel();curLv=0;sel=null;M.wallH=10;setMode('plan');setTool('select');ensureTypes();
   addRoom(-24,-16,33.5,25,'House',wtThick(WT('wt-lap')));
   for(const w of M.walls)w.type='wt-lap';
   ensureTypes();stashActive();
   LVL().push({name:'Level 2',z:11,h:3,walls:[],openings:[],rooms:[],cabs:[]});stackLevel(1);
   const h=M.walls[0].t/2,main=addRoofRect(-24-h,-16-h,9.5+h,9+h,'gable');
   Object.assign(main,{onLv:1,tails:'square',tsz:'2x8',pitch:12,on:M.walls.filter(w=>w.a.y===w.b.y).map(w=>w.id)});
   const right=M.walls.find(w=>w.a.x===9.5&&w.b.x===9.5);
   LVL()[1].walls=LVL()[1].walls.filter(w=>w.on.id!==right.id);
   for(const w of LVL()[1].walls)if(w.a.y===w.b.y)w.ht=4;
   const prev=snapshot();splitWall(right,6.5);commit(prev);
   const b=snapshot(),section=M.walls.find(w=>w.a.x===9.5&&w.a.y===-9.5&&w.b.y===9);
   if(!moveSeg(section.id,-22.5))throw Error('Failed to extend the house');
   commit(b);
   const prior=M.walls.length,brick=wtThick(WT('wt-brick'));
   addRoom(10.5,16,20,28.5,'Garage',brick);
   for(const w of M.walls.slice(prior)){w.type='wt-brick';w.ht=12}
   ensureTypes();
   const g=addRoofRect(10.5-brick/2,16-brick/2,30.5+brick/2,44.5+brick/2,'gable');
   Object.assign(g,{onLv:0,pitch:14,tails:'square',tsz:'2x8'});
   addJoin(g,M.roofs[1]);changed();switchLevel(1);setMode('3d');setTool('select');build3dMain();
   INK=true;inkApply()`)
  const joint=await run(`(()=>{
   const [main,wing,g]=M.roofs;
   R3.group.updateMatrixWorld(true);
   const ms=MESHES(R3.group),hit=(x,h,y,dx,dy,dz)=>new THREE.Raycaster(new THREE.Vector3(x,h,y),new THREE.Vector3(dx,dy,dz)).intersectObjects(ms,false).filter(h=>h.object.userData.tag);
   const first=(...a)=>hit(...a)[0]?.point.z;
   const top=x=>hit(x,36,5,0,-1,0)[0]?.object.userData;
   return {
    eaves:[wing,g].map(r=>eaveRuns(r)[0].z),
    corners:[first(32.14,12.3,10,0,0,-1),first(9.65,12.3,-17,0,0,1)],
    ends:[first(21,18,12,0,0,-1),first(21,18,12,0,0,1)],
    clear:hit(35,6,12,-1,0,0).filter(h=>h.point.x>9).length,
    runs:eaveRuns(g).map(q=>[q.a,q.ca]),
    wing:[20.43,27].map(x=>!!roofFaceAt(x,4,wing.id)),
    valley:hit(20.43,36,4,0,-1,0)[0]?.object.userData.tag.id===g.id,
    lower:hit(31.5,36,9.6,0,-1,0).some(h=>h.object.userData.tag.id===g.id),
    seam:[10.4,11.3,20.5].map(x=>[top(x)?.inkId,top(x)?.tag.id]),
    ids:M.roofs.map(r=>r.id)
   }
  })()`)
  // At a one-foot overhang both 2x6 walls have a 17.5-inch run from
  // the inside of framing to the edge, regardless of siding or brick.
  const eave=(plate,slope)=>plate+.12+7.25*Math.hypot(1,slope)/12-17.5/12*slope
  assert.ok(Math.abs(joint.eaves[0]-eave(15,1))<1e-6)
  assert.ok(Math.abs(joint.eaves[1]-eave(12,14/12))<1e-6)
  assert.deepEqual(joint.corners,[9.296875,-16.296875])
  assert.equal(joint.ends[0],9.296875)
  assert.ok(Math.abs(joint.ends[1]-15.536458)<.0001)
  assert.equal(joint.clear,0)
  assert.deepEqual(joint.runs,[[9.296875,9.296875],[9.296875,9.296875]])
  assert.deepEqual(joint.wing,[false,true])
  assert.ok(joint.valley&&joint.lower)
  // Independent picking, continuous linework only on the matching surfaces.
  assert.deepEqual(joint.seam.map(pair=>pair[1]),joint.ids)
  assert.equal(joint.seam[0][0],joint.seam[1][0])
  assert.notEqual(joint.seam[1][0],joint.seam[2][0])
  await run('M.roofs[2].join=null;changed();build3dMain()')
  assert.equal(await run('!!roofFaceAt(20.43,4,M.roofs[1].id)&&!roofFaceAt(20.43,12,M.roofs[2].id)'),true)
  // The front drawing and sheet use the projected strokes rather than the 3D ink.
  await run(`INK=false;setMode('plan');sel=null;
   // Split the upper wall so the garage overhang crosses a wall joint.
   const upper=M.walls.find(w=>w.a.y===9&&w.b.y===9&&Math.max(w.a.x,w.b.x)>20);
   splitWall(upper,Math.abs(upper.a.x-15));changed();switchLevel(0);
   const [,wing,garage]=M.roofs;addJoin(garage,wing);
   const t=wtThick(WT('wt-brick'));
   for(const x of [10.5,30.5]){addWallSeg({x,y:9},{x,y:16},t,'wt-brick');M.walls.at(-1).ht=12}
   garage.y0=9.9;garage.gableTypes={y1:'wt-brick'};
   const hip=addRoofRect(15.703125,44.5-t/2,24.796875,46.796875,'hip');Object.assign(hip,{onLv:0,pitch:10,tails:'square'});
   const lightWall=M.walls.find(w=>w.a.x===10.5&&w.b.x===10.5&&Math.abs(w.b.y-w.a.y)>20);
   M.lights=[{id:'goose',wallId:lightWall.id,s:8,type:'gflat',size:'l',fin:'copper',z:7.5}];
   ensureTypes();changed();`)
  const elevation=await run(`(()=>{
   const {R,off,cy}=captureElev('front',.25);
   const segments=(a,dx=off,dy=cy)=>{
    const lines=[];
    for(let i=0;i<a.length;i+=4)lines.push([a[i]+dx,a[i+1]+dy,a[i+2]+dx,a[i+3]+dy]);
    return lines
   };
   const hatch=segments(R.lines[1]),edges=segments(R.lines[2]),outline=segments(R.lines[3]);
   // A 12' plate lands on a mortar joint, while a cut just above it crosses one.
   const brick=segments(hatch2d({kind:'brick'},0,4,10,13,[[0,2,9,12],[2,4,9,12.1]]),0,0);
   const light=segments(R.byTag[R.tags.findIndex(t=>t.id==='goose')]||[]);
   const across=(a,b,x)=>Math.min(a,b)<x&&Math.max(a,b)>x;
   const vertical=(u,v)=>([x,y,X,Y])=>Math.abs(x-u)<.001&&Math.abs(X-u)<.001&&across(y,Y,v);
   const horizontal=(u,v)=>([x,y,X,Y])=>Math.abs(y-v)<.001&&Math.abs(Y-v)<.001&&across(x,X,u);
   return {
    seam:edges.some(vertical(10.796875,21)),
    ridgeStep:outline.some(vertical(10.796875,27)),
    plateJoint:hatch.some(horizontal(14,12))&&brick.some(horizontal(1,12)),
    cutJoint:brick.some(vertical(8/3,12.15))&&!brick.some(vertical(8/3,12.05)),
    siding:hatch.some(horizontal(9.5,12.5)),
    strayStroke:hatch.some(vertical(9.796875,12.4)),
    hipRidge:edges.some(horizontal(20,roofFaces(M.roofs[3]).B.yr)),
    shade:light.some(([x,y,X,Y])=>y<7.3&&Y<7.3&&Math.abs(x-X)>.25&&Math.abs(y-Y)>.05)
   }
  })()`)
  assert.deepEqual(elevation,{
   seam:false,ridgeStep:true,plateJoint:true,cutJoint:true,siding:true,strayStroke:false,hipRidge:true,shade:true
  })
  // Move the hip ridge behind the garage face. The visible line is now
  // the flashing at the wall, not an outline of the ridge in front of it.
  assert.ok(await run(`(()=>{
   const [, ,garage,hip]=M.roofs;
   hip.y0=42;changed();
   const h=roofFaceAt(20,garage.y1,hip.id)?.h;
   if(!(h<roofFaces(hip).B.yr-.1))return false;
   const {R,off,cy}=captureElev('front',.25),a=R.lines[2];
   for(let i=0;i<a.length;i+=4){
    if((a[i]+off-20)*(a[i+2]+off-20)<0&&
       Math.abs(a[i+1]+cy-h)<.001&&Math.abs(a[i+3]+cy-h)<.001)return true
   }
   return false
  })()`))
  // A downstairs split must not shorten the original upper gable or
  // stretch the eave wall next to it when a new wing is pulled out.
  await run(`M=blankModel();curLv=0;sel=null;M.wallH=10;setMode('plan');setTool('select');ensureTypes();
   const t=wtThick(WT('wt-lap'));
   addRoom(-24,-16,33.5,25,'House',t);
   for(const w of M.walls)w.type='wt-lap';
   ensureTypes();stashActive();
   LVL().push({name:'Level 2',z:11,h:3,walls:[],openings:[],rooms:[],cabs:[]});stackLevel(1);
   const main=addRoofRect(-24-t/2,-16-t/2,9.5+t/2,9+t/2,'gable');
   Object.assign(main,{onLv:1,pitch:12});
   const left=LVL()[1].walls.find(w=>w.a.x===-24&&w.b.x===-24);
   LVL()[1].openings.push({id:'upperWin',wallId:left.id,type:'window',s:12.5,sill:2,w:3,h:6,style:'casement',side:1,shut:'board'});
   changed();
   const wall=M.walls.find(w=>w.a.x===-24&&w.b.x===-24);
   const prev=snapshot();splitWall(wall,Math.abs(wall.a.y+2));commit(prev);`)
  const upperEnd=()=>run(`(()=>{
   const walls=levelArr(1,'walls'),w=walls.find(w=>w.a.x===-24&&w.b.x===-24);
   return [w.a.y,w.b.y,walls.find(o=>o.a.y===-16&&o.b.y===-16).a.x,levelArr(1,'openings')[0].s]
  })()`)
  assert.deepEqual(await upperEnd(),[-16,9,-24,12.5])
  await run(`const b=snapshot(),part=M.walls.find(w=>w.a.x===-24&&w.b.x===-24&&Math.min(w.a.y,w.b.y)===-16);
   if(!moveSeg(part.id,10*dir(part).y))throw Error('Bump-out failed');
   commit(b);`)
  assert.deepEqual(await upperEnd(),[-16,9,-24,12.5])
  // Reproduce an older save with a hip touching the gable, the first
  // fourteen feet missing and the window offset now up against the rake.
  await run(`const roof=M.roofs[1];
   Object.assign(roof,{type:'hip',join:null,pitch:4,x1:-24+M.walls[0].t/2,ends:{x1:'wall'},wck:1});
   const l=LVL()[1],w=l.walls.find(w=>w.a.x===-24&&w.b.x===-24);
   const base=M.walls.find(w=>w.a.x===-24&&w.b.x===-24);
   w.a={...base.a};w.on={id:base.id,a:{...base.a},b:{...base.b}};l.stk=1;l.openings[0].s=8.9;
   w.topFixed=true;changed()`)
  assert.deepEqual(await upperEnd(),[-2,9,-24,8.9])
  await run(`const l=LVL()[1];delete l.walls.find(w=>w.topFixed).topFixed;l.stk=1;
   changed();setMode('3d');build3dMain()`)
  assert.deepEqual(await upperEnd(),[-16,9,-24,8.9])
  const checkGable=()=>run(`(()=>{
   const w=levelArr(1,'walls').find(w=>w.a.x===-24&&w.b.x===-24);
   const o=levelArr(1,'openings')[0],main=M.roofs[0];
   R3.group.updateMatrixWorld(true);
   const ms=MESHES(R3.group),hits=(y,z)=>new THREE.Raycaster(new THREE.Vector3(-38,z,y),new THREE.Vector3(1,0,0))
    .intersectObjects(ms,false).filter(h=>h.object.userData.tag&&h.point.x>-25&&h.point.x<-24);
   const single=[[-13,15],[3,10.5],[3,13],[8.98,12],[-1.98,15]].every(([y,z])=>{
    const h=hits(y,z);return h.length===1&&h[0].object.userData.tag.id===w.id
   });
   return single&&!gableSupport(main,roofBase(main),'x0').separate&&opFits(o,w,wallRoofProfile(1))&&
    hits(w.a.y+o.s,16)[0]?.object.userData.tag.id===o.id
  })()`)
  assert.equal(await checkGable(),true)
  // A saved opening retains its offset after a second load and its
  // elevation header does not get pulled down onto the lower roof.
  await run("M=JSON.parse(snapshot());changed();build3dMain()")
  assert.deepEqual(await upperEnd(),[-16,9,-24,8.9])
  assert.equal(await checkGable(),true)
  assert.equal(await run(`(()=>{
   const {R,off,cy}=captureElev('left',.25),a=R.lines[1];
   for(let i=0;i<a.length;i+=4){
    const x=a[i]+off,y=a[i+1]+cy,X=a[i+2]+off,Y=a[i+3]+cy;
    if(Math.min(x,X)>-9&&Math.max(x,X)<-5&&Math.max(y,Y)>18&&Math.min(y,Y)<14&&Math.abs(x-X)>1)return false
   }
   return true
  })()`),true)
  // A later save may already have tried the earlier gable repair. This
  // wing now runs past the corner, with the hip joined to a back porch.
  await run(`const l=LVL()[1],w=l.walls.find(w=>w.a.x===-24&&w.b.x===-24);
   const base=M.walls.find(w=>w.a.x===-24&&w.b.x===-24);
   w.a={...base.a};w.on={id:base.id,a:{...base.a},b:{...base.b}};l.stk=2;
   const t=base.t,b=M.roofs[1];
   for(const wall of M.walls)for(const p of [wall.a,wall.b])if(p.x===-34&&p.y===-16){
    if(wall.a.x===wall.b.x)p.y=-25.5;else p.x=-24
   }
   addWallSeg({x:-24,y:-16},{x:-24,y:-25.5},t,'wt-lap');
   addWallSeg({x:-34,y:-25.5},{x:-24,y:-25.5},t,'wt-lap');
   M.fdn={face:'brick'};
   const p=Object.assign(addPorch(-23.5,-26,31.5,9.5),{roof:'hip',pitch:4});
   syncPorches();
   const r=M.roofs.find(q=>q.porchOf===p.id);
   Object.assign(b,{y0:-25.5-t/2,join:r.id,tails:'square'});delete b.joinSide;
   Object.assign(r,{edited:true,type:'hip',pitch:4,tails:'square'});delete r.join;
   r.__sig=porchSig(r);
   sel={kind:'room',id:p.id};changed();build3dMain()`)
  assert.deepEqual(await upperEnd(),[-16,9,-24,8.9])
  assert.equal(await checkGable(),true)
  const continuous=()=>run(`(()=>{
   const b=M.roofs[1],p=M.roofs.find(r=>r.porchOf),A=roofFaces(b),B=roofFaces(p);
   const front=R=>R.faces.find(f=>f.side==='y0');
   const left=front(A),right=front(B);
   if(!left||!right||B.B.continues!==b||A.B.E.x1!==B.B.E.x0||A.B.E.y0!==B.B.E.y0)return false;
   const s=plane3(...left),runs=eaveRuns(p),eave=runs.find(q=>q.k==='y0');
   return right.every(([x,y,z])=>Math.abs(s.a*x+s.b*y+s.c-z)<.0001)&&
    !B.faces.some(f=>f.side==='x0')&&eaveRuns(b).some(q=>q.k==='y0')&&
    !!eave&&runs.some(q=>q.k==='x1'&&Math.abs(q.z-eave.z)<1e-6)
  })()`)
  assert.equal(await continuous(),true)
  const frontEave=()=>run("roofBase(M.roofs.find(r=>r.porchOf)).E.y0")
  const beforeEave=await frontEave()
  assert.equal(beforeEave,-25.5-2.4375/12-1) // 2x6 stud face, then one foot
  await page.locator('#alignTool').click()
  await page.locator('#alignFit').click()
  const porchEdges=()=>run('porchBounds(M.rooms.find(r=>r.porch))')
  const aligned={x0:-23.703125,x1:8,y0:-25.796875,y1:-16.296875}
  assert.deepEqual(await porchEdges(),aligned)
  const brickMeet=()=>run(`(()=>{
   const fd=fdnCalc(),p=M.rooms.find(r=>r.porch);
   const q=fd.skirts.find(q=>q.porchId===p.id&&q.o.y===-1);
   const wall=fd.stems.find(q=>q.o.y<-.99&&Math.abs(q.w.a.y+25.5)<.001);
   const end=wall.P(wall.vs1,wall.out+wall.vt),start=q.P(q.vs0,q.out+q.vt);
   const step=fd.steps.find(s=>s.rid===p.id);
   return Math.hypot(end.x-start.x,end.y-start.y)<.00001&&
    Math.abs(start.y-step.edge)<.00001&&q.proj===wall.proj&&
    Math.abs(q.shift-3.5/12)<.00001&&!fd.skirts.some(q=>q.porchId===p.id&&q.o.x===-1)
  })()`)
  assert.equal(await brickMeet(),true)
  assert.equal(await continuous(),true)
  assert.equal(await frontEave(),beforeEave)
  // Plan and 3D previews share these snaps, regardless of drag direction.
  for(const reverse of [true,false]){
   const edges=await run(`(()=>{
    const a={x:-24,y:-16},b={x:8,y:-25.5};
    return porchBounds(porchRectangle(${reverse?'b,a':'a,b'}))
   })()`)
   assert.deepEqual(edges,aligned)
  }
  await run('undo()')
  assert.deepEqual(await porchEdges(),{x0:-23.5,x1:8,y0:-26,y1:-16.5})
  await run('redo();stashActive();M=JSON.parse(snapshot());changed();build3dMain()')
  assert.deepEqual(await porchEdges(),aligned)
  assert.equal(await brickMeet(),true)
  assert.equal(await continuous(),true)
  assert.equal(await checkGable(),true)
  // The entire edited hip follows its host. The stationary neighbour
  // no longer shares its front eave after the porch travels a foot.
  const rearSnapshot=await run('snapshot()')
  const backContact=()=>run(`(()=>{
   const r=M.roofs.find(r=>r.porchOf),p=M.rooms.find(p=>p.id===r.porchOf);
   return [r.y1,porchBounds(p).y1,roofBase(r).wsides.includes('y1'),
    roofFaces(r).faces.some(f=>f.side==='y1')]
  })()`)
  await run(`const r=M.roofs.find(r=>r.porchOf);r.high='y1';r.edited=true;
   const walls=M.walls.filter(w=>w.a.y===-16&&w.b.y===-16).map(w=>({kind:'wall',id:w.id}));
   const why=moveItems(walls,0,-1);if(why)throw Error(why);
   changed();build3dMain()`)
  const expectedBack=[aligned.y1-1,aligned.y1-1,true,false]
  const translated={...aligned,y0:aligned.y0-1,y1:aligned.y1-1}
  assert.deepEqual(await backContact(),expectedBack)
  assert.deepEqual(await porchEdges(),translated)
  // Clear of the wall, the porch bears on its own perimeter beam.
  assert.equal(await frontEave(),translated.y0-1)
  assert.equal(await continuous(),false)
  await run("M.roofs.find(r=>r.porchOf).y1+=1;stashActive();M=JSON.parse(snapshot());changed();build3dMain()")
  assert.deepEqual(await backContact(),expectedBack)
  assert.deepEqual(await porchEdges(),translated)
  assert.equal(await frontEave(),translated.y0-1)
  assert.equal(await continuous(),false)
  await run('M='+rearSnapshot+';changed();build3dMain()')
  // A deliberate zero reveal overrides the inferred projection, without
  // resizing the porch or changing the roof. Reset restores the live fit.
  await run(`sel={kind:'foundationPart',part:'wall',id:fdnCalc().skirts.find(q=>q.o.y===-1).id};changedSel()`)
  const offset=page.locator('#fd-offset')
  assert.equal(await offset.inputValue(),`0'-3 1/2"`)
  await offset.fill('0"')
  await offset.press('Enter')
  assert.equal(await run('foundationPart(fdnCalc(),sel.id).shift'),0)
  assert.deepEqual(await porchEdges(),aligned)
  assert.equal(await frontEave(),beforeEave)
  assert.equal(await continuous(),true)
  await page.locator('#fdReset').click()
  assert.equal(await brickMeet(),true)
  await run("sel={kind:'room',id:M.rooms.find(r=>r.porch).id};changedSel()")
  // An independent change of pitch or depth must release the join.
  await run("M.roofs.find(r=>r.porchOf).pitch=5;changed();build3dMain()")
  assert.equal(await continuous(),false)
  assert.equal(await checkGable(),true)
  await run("M.roofs.find(r=>r.porchOf).pitch=4;porchEdge(M.rooms.find(r=>r.porch),'y0',-28);changed();build3dMain()")
  assert.equal(await continuous(),false)
  assert.equal(await checkGable(),true)
  await run("porchEdge(M.rooms.find(r=>r.porch),'y0',-26);delete M.roofs[1].join;changed()")
  assert.deepEqual(await porchEdges(),aligned)
  assert.equal(await continuous(),true)
  // A side tie-in is not the ridge over the porch. Recover the saved
  // pitch and carry the adjoining hip through a deeper porch corner.
  const beforeDeep=await run('snapshot()')
  await run(`const b=M.roofs[1],p=M.rooms.find(r=>r.porch),r=M.roofs.find(r=>r.porchOf);
   porchEdge(p,'y0',-28);b.y0=p.y;
   for(const w of M.walls)for(const pt of [w.a,w.b])if(pt.y===-25.5)pt.y=b.y0+w.t/2;
   Object.assign(r,{join:b.id,joinSide:'x0',high:'y1',pitch:1.5,__fit:1.5,pitchWant:4,edited:true});
   changed();build3dMain()`)
  assert.deepEqual(await run(`(()=>{const r=M.roofs.find(r=>r.porchOf),B=roofBase(r);
   return [r.pitch,B.wsides.includes('y1'),!!porchHipSeams.get(r)?.turn,
    eaveRuns(r).some(q=>q.k==='x0')]})()`),[4,true,true,false])
  await run('M='+beforeDeep+';changed()')
  await run("const p=M.rooms.find(r=>r.porch);porchEdge(p,'x0',-22);porchEdge(p,'x0',-24);changed()")
  assert.deepEqual(await porchEdges(),aligned)
  await run("setPorchSize(M.rooms.find(r=>r.porch),'w',25);changed()")
  assert.deepEqual(await porchEdges(),{...aligned,x1:aligned.x0+25})
  await run("setPorchSize(M.rooms.find(r=>r.porch),'d',9.25);changed()")
  assert.deepEqual(await porchEdges(),{...aligned,x1:aligned.x0+25,y0:aligned.y1-9.25})
  // A two-foot window bay interrupts the garage front. Neither shoulder
  // should resize the little hip or leave the opposite shoulder behind.
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();
   const room=addRoom(0,0,20,28,'Garage',wtThick(WT('wt-brick')));
   room.ext=[{x:6,y:28,w:8,h:2}];room.floorType='slab';
   const front=M.walls.find(w=>w.a.y===28&&w.b.y===28);
   M.walls=M.walls.filter(w=>w!==front);
   const pts=[[0,28],[6,28],[6,30],[14,30],[14,28],[20,28]];
   for(let i=0;i<5;i++){
    const point=([x,y])=>({x,y});
    M.walls.push({...front,id:'face'+i,a:point(pts[i]),b:point(pts[i+1])})
   }
   for(const w of M.walls)w.type='wt-brick';
   addRoofRect(0,0,20,28,'gable');
   const cap=addRoofRect(6,27.6,14,30,'hip');cap.ends={y0:'wall'};
   changed()`)
  for(const [fn,id,d,y] of [['moveSeg',0,1,29],['moveWall',4,-2,27]]){
   assert.deepEqual(await run(`(()=>{const b=snapshot();
    if(!${fn}('face${id}',${d}))return false;
    commit(b);
    return [W('face0').a.y,W('face4').b.y,W('face2').a.y,M.rooms[0].ext[0].y,
     M.rooms[0].h,M.roofs[0].y1,M.roofs[1].y0,M.roofs[1].y1,M.roofs.length]
   })()`),[y,y,y+2,y,y,y,y-.4,y+2,2])
  }
  assert.equal(await run("!!wallBay(W('face2'))"),false)
  // Curving a bay roof keeps the eaves seated on all three walls.
  await run(`const t=W('face2').t/2;
   for(const id of ['face1','face2','face3'])W(id).ht=9;
   Object.assign(M.roofs[1],{x0:6-t,x1:14+t,y1:29+t,pitch:10,ov:1,th:.75,onLv:0});
   changed()`)
  for(const curve of [0,65,100]){
   const hits=await run(`(()=>{
    const roof=M.roofs[1];roof.hipCurve=${curve};changed();build3dMain();
    R3.group.updateMatrixWorld(true);
    const walls=MESHES(R3.group).filter(m=>m.userData.tag?.kind==='wall');
    return [[4,28,1,0],[10,31,0,-1],[16,28,-1,0]].map(([x,y,dx,dy])=>{
     const ray=new THREE.Raycaster(new THREE.Vector3(x,8.95,y),new THREE.Vector3(dx,0,dy));
     return ray.intersectObjects(walls,false)[0]?.object.userData.tag.id
    })
   })()`)
   assert.deepEqual(hits,['face1','face2','face3'],'walls under hip curve '+curve)
  }
  // The outer face of a gable sits exactly on the end of a lower wing.
  await run(`M=blankModel();curLv=0;sel=null;ensureTypes();
   const host=Object.assign(addRoofRect(-16,-16,16,16,'gable'),{ridge:'x',pitch:12});
   Object.assign(addRoofRect(15.7,-8,36,8,'gable'),{ridge:'x',pitch:12,join:host.id});
   changed()`)
  assert.equal(await run('roofUnder(16,-5,0,undefined,true)'),await run('roofUnder(16,-5,0,[M.roofs[0]],true)'))
  assert.equal(await run('roofUnder(17.5,-5,0,undefined,true)'),await run('roofUnder(17.5,-5,0,[M.roofs[1]],true)'))
  // A short return under a second gable must stop under its own eave,
  // even where the taller host owns the shared gable face.
  const wing=await run(`(()=>{
   M=blankModel();curLv=0;M.wallH=10;sel=null;ensureTypes();
   const t=wtThick(WT('wt-lap')),e=t/2;
   addRoom(-17,-11,50.5,26,'House',t);
   for(const w of M.walls)w.type='wt-lap';
   for(const [x,y,u,v] of [[3.5,15,3.5,26.5],[3.5,26.5,11.5,26.5],[11.5,20,11.5,26.5],[11.5,20,23.5,20],[23.5,15,23.5,20]])
    addWallSeg({x,y},{x:u,y:v},t,'wt-lap');
   stashActive();
   const main=Object.assign(addRoofRect(-17-e,-11-e,33.5+e,15+e,'gable'),{onLv:0,pitch:10});
   const host=Object.assign(addRoofRect(3.5-e,15+e,23.5+e,20+e,'gable'),{onLv:0,pitch:12,join:main.id,ridge:'y'});
   Object.assign(addRoofRect(3.5-e,20,11.5+e,26.5+e,'gable'),{onLv:0,pitch:12,join:host.id});
   changed();INK=false;LOOK='color';setMode('3d');NOMERGE=true;
   try{build3dMain()}finally{NOMERGE=false}
   R3.group.updateMatrixWorld(true);
   const id=M.walls.find(w=>w.a.x===11.5&&w.b.x===11.5).id;
   let top=-Infinity;
   for(const m of MESHES(R3.group).filter(m=>m.userData.tag?.id===id)){
    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
     const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
     if(v.z<21)top=Math.max(top,v.y)
    }
   }
   const normals=[[10,23],[20,18]].map(([x,z])=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(x,30,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh);
    return hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray().map(n=>Math.round(n*1000))
   });
   return {top,normals}
  })()`)
  assert.ok(wing.top>=10&&wing.top<11,'return height '+wing.top)
  for(const [x,y] of wing.normals)assert.deepEqual([x,y],[707,707])
  // Three exterior walls and an unjoined hip terminating at the
  // right gable should leave the full siding face above the addition.
  const gableHits=await run(`(()=>{
   const wall=M.walls.find(w=>w.a.x===33.5&&w.b.x===33.5),t=wall.t,e=t/2;
   const start=M.walls.length;
   for(const [x,y,u,v] of [[33.5,-9,44.5,-9],[44.5,-9,44.5,9],[44.5,9,33.5,9]])
    addWallSeg({x,y},{x:u,y:v},t,'wt-lap');
   Object.assign(addRoofRect(33.5+e,-9-e,44.5+e,9+e,'hip'),{
    pitch:4,onLv:0,join:null,ends:{x0:'wall'},on:M.walls.slice(start).map(w=>w.id)
   });
   changed();NOMERGE=true;
   try{build3dMain()}finally{NOMERGE=false}
   R3.group.updateMatrixWorld(true);
   return [-3,0,5].map(z=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(50,15,z),new THREE.Vector3(-1,0,0));
    const hit=ray.intersectObject(R3.group,true).find(h=>h.object.isMesh);
    return hit?.object.userData.tag?.id===wall.id&&Math.abs(hit.point.x-33.5-e)<.01
   })
  })()`)
  assert.deepEqual(gableHits,[true,true,true])
  // A cross gable meeting the eave cuts uphill to the actual valley.
  // An attic dormer on the opposite slope must leave the room clear.
  const attic=await run(`(()=>{
   M=blankModel();curLv=0;sel=null;ensureTypes();M.wallH=10;
   addRoom(-24,-14,48,28,'Living');stashActive();
   const host=Object.assign(addRoofRect(-24,-14,24,14,'gable'),{onLv:0,pitch:12,ridge:'x'});
   Object.assign(addRoofRect(-10,14,10,20,'gable'),{onLv:0,pitch:12,ridge:'y',join:host.id});
   changed();addDormer({roof:host.id,x:0,y:-12});changed();
   NOMERGE=true;
   try{build3dMain()}finally{NOMERGE=false}
   R3.group.updateMatrixWorld(true);
   const meshes=MESHES(R3.group);
   const roof=meshes.filter(m=>m.userData.tag?.rid===host.id);
   const covered=(x,z)=>new THREE.Raycaster(new THREE.Vector3(x,30,z),new THREE.Vector3(0,-1,0)).intersectObjects(roof,false).length>0;
   const dm=DORS()[0],walls=meshes.filter(m=>m.userData.tag?.dm===dm.id&&m.userData.tag.kind==='dwall');
   return {coverage:[covered(1,10),covered(-1,10),covered(1,3),covered(15,10)],
    bottom:Math.min(...walls.map(m=>new THREE.Box3().setFromObject(m).min.y))}
  })()`)
  assert.deepEqual(attic.coverage,[false,false,true,true])
  assert.ok(attic.bottom>=10&&attic.bottom<14,'attic dormer bottom '+attic.bottom)
  // A partition under the gable leaves only the two exterior shoulders
  // available to support the wall end of the small hip roof.
  const attached=await run(`(()=>{
   M=blankModel();curLv=0;sel=null;ensureTypes();
   const t=wtThick(WT('wt-lap')),h=t/2;
   const path=[[-24,-12],[0,-12],[0,-8],[9,-8],[9,8],[0,8],[0,12],[-24,12],[-24,-12]];
   for(let i=1;i<path.length;i++){
    const [x,y]=path[i-1],[X,Y]=path[i];
    addWallSeg({x,y},{x:X,y:Y},t,'wt-lap')
   }
   addWallSeg({x:0,y:-8},{x:0,y:8},.375,'wt-int4');
   const main=Object.assign(addRoofRect(-24-h,-12-h,h,12+h,'gable'),{ridge:'x',wck:1});
   const hip=Object.assign(addRoofRect(h+10/12,-8-h,9+h,8+h,'hip'),{ends:{x0:'wall'},pitch:4,wck:1});
   changed();
   const check=()=>Math.abs(roofFaces(hip).B.E.x0-main.x1)<EPS&&Math.abs(hip.x1-hip.x0-9)<EPS;
   const repaired=check(),ids=M.walls.filter(w=>w.a.x===w.b.x&&w.a.x>=0).map(w=>({kind:'wall',id:w.id}));
   const why=moveLevelItems(ids,-1,0,new Set());
   const moved=check()&&Math.abs(main.x1-h+1)<EPS;
   delete hip.ends;hip.x0+=.5;syncWallLinks();
   return [repaired,why,moved,Math.abs(hip.x0-main.x1-.5)<EPS]
  })()`)
  assert.deepEqual(attached,[true,'',true,true])
  // Align the inside faces of lap and brick walls under a shallow swept shed.
  const shallow=await run(`(()=>{
   M=blankModel();curLv=0;sel=null;ensureTypes()
   const t=wtThick(WT('wt-lap')),b=wtThick(WT('wt-brick'))
   addWallSeg({x:0,y:2},{x:12,y:2},t,'wt-lap')
   addWallSeg({x:12,y:2-1/6},{x:24,y:2-1/6},b,'wt-brick')
   const [left,right]=M.walls
   const host=addRoofRect(-t/2,-20,24,0,'gable')
   const shed=Object.assign(addRoofRect(-t/2,0,12+t/2,2+t/2,'shed'),{
    high:'y0',join:host.id,connectionHost:host.id,connection:'swept',
    wallLinks:{y1:{ids:[left.id],offset:t/2}}
   })
   const gap=()=>right.a.y-b/2-(left.a.y-t/2)
   const ok=moveSeg(left.id,gap())
   const aligned=Math.abs(gap())<1e-8&&Math.abs(shed.y1-left.a.y-t/2)<1e-8
   const attached=shed.join===host.id&&extensionProfile(shed)?.swept
   const blocked=!moveSeg(left.id,-1.5)
   return [ok,aligned,attached,blocked]
  })()`)
  assert.deepEqual(shallow,[true,true,true,true])
  // Two flush wall faces meeting a narrower partition over a wider porch
  // wall. The centerlines are 2 inches apart and the brick end is inset.
  assert.ok(await run(`(()=>{
   const walls=[
    ['lap',-8,0,0,0,7.125],['brick',.1,2/12,12,2/12,11.125],
    ['partition',0,-6,0,2/12,6.5],['porch',0,0,0,6,15.75]
   ].map(([id,x,y,X,Y,t])=>({id,a:{x,y},b:{x:X,y:Y},t:t/12}))
   const test=(walls,i,axis)=>{
    const j=wallJoins(walls),cross=axis==='x'?'y':'x'
    const p=j.porch[i],q=j.partition[1-i]
    const near=(x,y)=>Math.abs(x-y)<1e-8
    return p.k==='butt'&&q.k==='butt'&&[p.L,p.R,q.L,q.R].every(v=>near(v[cross],-7.125/24))&&
     [j.lap[1-i],j.brick[i]].every((end,k)=>end.k==='tee'&&end.tw[0]==='porch'&&
      [end.L,end.R].every(v=>near(v[axis],(k?1:-1)*15.75/24)))
   }
   const swap=p=>({x:p.y,y:p.x})
   return test(walls,0,'x')&&test(walls.reverse().map(w=>({...w,a:swap(w.b),b:swap(w.a)})),1,'y')
  })()`))
  // A partition reaching into the brick return must stop behind the siding.
  assert.ok(await run(`(()=>{
   const wall=(id,x,y,X,Y,type)=>({id,a:{x,y},b:{x:X,y:Y},type,t:wtThick(WT(type))})
   const lap=wall('lap',0,0,12,0,'wt-lap')
   const inner=wall('inner',-.1,-9,-.1,.75,'wt-int4')
   const side=wall('side',-.1+(wtThick(WT('wt-brick'))-inner.t)/2,0,.1760416667,10,'wt-brick')
   const j=wallJoins([lap,inner,side])
   return j.inner[1].k==='tee'&&Math.abs(j.inner[1].L.y+lap.t/2)<.001&&
    Math.abs(j.lap[0].L.x-j.side[0].L.x)<.001
  })()`))
  assert.deepEqual(errors,[])
  console.log('Wall projections passed, including stacked corners, shared slopes and garage valleys.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
