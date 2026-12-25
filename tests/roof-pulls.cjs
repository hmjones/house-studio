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
  // A split rear wall pulled out in stages must get the same roof as one drag.
  const pulls=await run(`[[1,1.5],[2.5]].map(steps=>{
   M=blankModel();curLv=0;sel=null;ensureTypes();
   const t=wtThick(WT('wt-brick'));
   addRoom(0,0,20,32,'Bedroom',t);
   for(const w of M.walls)w.type='wt-brick';
   const main=addRoofRect(-t/2,-t/2,20+t/2,32+t/2,'gable');
   main.pitch=14;
   splitWall(M.walls.find(w=>w.a.y===0&&w.b.y===0),6);
   changed();
   const w=M.walls.find(w=>w.a.y===0&&w.b.y===0&&len(w)>10);
   const counts=steps.map(step=>{
    moveSeg(w.id,-dir(w).x*step);changed();return M.roofs.length
   });
   const wing=M.roofs[1];
   if(!wing)return {counts};
   moveSeg(w.id,-dir(w).x*.5);changed();
   return {counts,linked:wing.join===main.id&&wing.wallLinks.y0.ids.includes(w.id),
    shape:[wing.x0,wing.x1,wing.y0,wing.y1,roofBase(wing).side,wing.pitch],total:M.roofs.length}
  })`)
  assert.deepEqual(pulls[0].counts,[1,2])
  assert.equal(pulls[0].linked,true)
  assert.equal(pulls[0].total,2)
  assert.deepEqual(pulls[0].shape,pulls[1].shape)
  const hip=await run(`(()=>{
   const [main,wing]=M.roofs;
   main.rov=0;wing.type='hip';
   main.bearingOffsetIn=wing.bearingOffsetIn=14;
   changed();
   const {B,faces}=roofFaces(wing),edge=roofBase(main).E.y0;
   const end=side=>Math.max(...faces.find(f=>f.side===side).map(p=>p[1]));
   const result=[B.continues===main,Math.abs(end('x1')-edge)<1e-6,end('x0')>edge];
   // A new pitch on the back should not break the shared side plane.
   // Switching to equal runs may use the offset, never overwrite it.
   wing.sp={y0:8};
   for(const equal of [false,true]){
    wing.equalOverhangs=equal;changed();
    const base=roofFaces(wing).B,runs=eaveRuns(wing);
    if(base.continues!==main||runs.length!==3||runs.some(q=>Math.abs(q.z-runs[0].z)>1e-6))
     throw Error('Split pitch hip lost join or level fascia');
    const projection=s=>Math.abs(base.E[s]-eaveFrame(wing,s).outside);
    if(Math.abs(projection('y0')-wing.ov)>1e-6||
       equal!==(Math.abs(projection('x1')-wing.ov)<1e-6))throw Error('Unexpected hip projection');
    if(wing.bearingOffsetIn!==14||bearingSettings(wing,base).offsets.some(x=>x!==14))
     throw Error('Lost base bearing offset')
   }
   // One inch of offset cannot absorb a several-inch height difference.
   // Keep both seats above the wall even when the host slope must step.
   main.bearingOffsetIn=wing.bearingOffsetIn=1;changed();
   const lowBase=roofBase(wing);
   for(const q of eaveRuns(wing))if(eaveBearing(wing,q.k,lowBase)<roofPlateBase(wing)+plateOff(wing,q.k)-1e-6)
    throw Error('Equal projection put a seat below the wall plate');
   main.bearingOffsetIn=14;
   delete wing.equalOverhangs;delete wing.sp;
   wing.bearingOffsetIn=9;changed();
   return [...result,!!roofFaces(wing).B.continues]
  })()`)
  assert.deepEqual(hip,[true,true,true,false])
  // A wide, shallow wing meets the raised main slope before forming a ridge.
  // Neither the outside plane nor the two hips may steepen to force a peak.
  for(const rotate of [false,true]){
   const slopes=await run(`(()=>{
    M=blankModel();curLv=0;sel=null;ensureTypes();
    const rect=(x,y,w,h,type)=>${rotate?'addRoofRect(y,x,y+h,x+w,type)':'addRoofRect(x,y,x+w,y+h,type)'};
    const main=rect(0,0,20,56,'gable'),wing=rect(-3,4,3.5,29,'hip');
    main.pitch=14;main.bearingOffsetIn=14;wing.pitch=6;wing.join=main.id;changed();
    return roofFaces(wing).faces.map(f=>{
     const p=plane3(...f.slice(0,3));
     return Math.hypot(p.a,p.b)*12
    })
   })()`)
   assert.ok(slopes.length>=3&&slopes.every(v=>Math.abs(v-6)<1e-6),slopes.join(', '))
   // Saved wings measured to both inside faces should recover the full
   // overhang, with the low corners tucked under the eave to the wall.
   const returns=await run(`(()=>{
    const [host,wing]=M.roofs,t=wtThick(WT('wt-brick')),h=t/2;
    const point=(x,y)=>(${rotate?'{x:y,y:x}':'{x,y}'});
    const a='${rotate?'y':'x'}',b='${rotate?'x':'y'}';
    const outer=-3+h;
    addWallSeg(point(outer,4),point(outer,33),t,'wt-brick');
    for(const y of [4,33])addWallSeg(point(outer,y),point(h,y),t,'wt-brick');
    wing[a+'1']=h;wing[b+'0']=4+h;wing[b+'1']=33-h;
    wing.edited=true;syncWallLinks();
    const kept=wing[b+'0']===4+h;
    delete wing.edited;syncWallLinks();syncWallLinks();
    const {B,faces}=roofFaces(wing);
    const ends=[0,1].map(i=>{
     const edge=B.E[b+i],sign=i?1:-1;
     const stud=h-5.125/12; // Brick, cavity and sheathing are outside the framing.
     return Math.abs(edge-[4,33][i]-sign*(stud+wing.ov))<1e-6&&
      faces.flat().some(p=>Math.abs(p[${rotate?0:1}]-edge)<1e-6&&Math.abs(p[${rotate?1:0}]-host[a+'0'])<1e-6)
    });
    return [kept,...ends]
   })()`)
   assert.deepEqual(returns,[true,true,true])
  }
  // A thinner wall must not lift one eave or move the hip line off
  // the corner. Use an older footprint drawn to a common finish offset.
  for(const thin of ['x0','y1']){
   const corners=await run(`(()=>{
    M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(0,0,18,24,'Bedroom');
    const side='${thin}',axis=side[0],limit=axis==='x'?0:24;
    for(const w of M.walls){
     w.type=w.a[axis]===limit&&w.b[axis]===limit?'wt-lap4':'wt-lap';
     w.t=wtThick(WT(w.type))
    }
    const r=addRoofRect(-.46,-.46,18.46,24.46,'hip');
    r.pitch=14;changed();
    return ['ogee','none'].flatMap(tails=>[.5,1,1.5].map(ov=>{
     Object.assign(r,{tails,ov});changed();
     const {B,faces}=roofFaces(r),runs=eaveRuns(r);
     if(runs.length!==4||runs.some(q=>Math.abs(q.z-runs[0].z)>1e-6||
        Math.abs(12*q.m-14)>1e-6||Math.abs(Math.abs(q.v-eaveFrame(r,q.k).outside)-ov)>1e-6))return false;
     for(const x of [B.E.x0,B.E.x1])for(const y of [B.E.y0,B.E.y1]){
      if(faces.filter(f=>f.some(p=>Math.hypot(p[0]-x,p[1]-y,p[2]-runs[0].z)<1e-6)).length!==2)return false
     }
     return tails==='none'||runs.every(q=>Math.abs((q.seatExtra||0)*12-(q.k===side?2:0))<1e-6)
    }))
   })()`)
   assert.deepEqual(corners,Array(6).fill(true),thin+' hip corners')
  }
  // Optional local project with a matching hip on a gable end. Keep private
  // design files outside the repository and exercise only an in-memory copy.
  if(process.argv[2]){
   const {model}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
   await page.evaluate(m=>{window.fixture=m},model)
   const moved=await run(`(()=>{
    M=window.fixture;curLv=M.curLv||0;sel=null;ensureTypes();changed();
    // Sample the finished wall and gable triangles, including the returns
    // behind valleys where the visible rafter tail run stops early.
    build3dMain();R3.group.updateMatrixWorld(true);
    const surfaces=M.roofs.flatMap(r=>roofFaces(r).faces.filter(f=>!f.inner)
     .map(f=>({f,pl:plane3(...f)}))).filter(s=>s.pl);
    let checked=0;
    R3.group.traverse(o=>{
     const tag=o.userData.tag;
     if(!o.isMesh||!['wall','gable'].includes(tag?.kind))return;
     function probe({x,y:h,z:y}){
      if(h<7)return;
      let high=-Infinity;
      for(const {f,pl} of surfaces){
       let inside=false;
       for(let i=0,j=f.length-1;i<f.length;j=i++){
        const a=f[i],b=f[j];
        if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside
       }
       if(inside)high=Math.max(high,pl.a*x+pl.b*y+pl.c)
      }
      if(!Number.isFinite(high))return;
      checked++;
      if(h>high+.001)throw Error(tag.kind+' '+tag.id+' through roof by '+(h-high)*12+' inches')
     }
     const a=o.geometry.attributes.position,idx=o.geometry.index;
     const pt=i=>new THREE.Vector3().fromBufferAttribute(a,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);
     const v=new THREE.Vector3();
     for(let i=0;i<(idx?.count||a.count);i+=3)for(let j=0;j<3;j++){
      const u=pt(i+j),w=pt(i+(j+1)%3);
      probe(u);
      if(u.y<7||w.y<7)continue;
      const n=Math.ceil(u.distanceTo(w)*5);
      for(let k=1;k<n;k++)probe(v.lerpVectors(u,w,k/n))
     }
    });
    if(!checked)throw Error('No wall samples under roof');
    // Check the finished deck, independently of how the seats are drawn.
    for(const r of M.roofs){
     if(!framedDeck(r))continue;
     const {faces,B}=roofFaces(r);
     if(!faces.length||!faces.flat(2).every(Number.isFinite))throw Error('Invalid roof '+r.name);
     if(r.connection==='swept'&&!B.extension?.active)throw Error('Lost sweep '+r.name);
     for(const q of eaveRuns(r)){
      const support=[...eaveWalls(r,q.k).ws].sort((a,b)=>b.ov-a.ov)[0];
      if(!support)continue;
      const w=support.w,{center,outer}=dimensionFrame(w);
      const inside=(q.o.x+q.o.y)*(q.v-w.a[q.k[0]])+outer-2*center;
      // On a narrow hip return the uncut slope resumes past the plate.
      // Verify that a real, horizontal seat triangle spans the plate.
      if(q.seatExtra){
       const sign=q.o.x+q.o.y,axis=q.k[0],height=eaveBearing(r,q.k,B);
       const outside=inside-2*(outer-center);
       let seated=false;
       R3.group.traverse(o=>{
        if(!o.isMesh||o.userData.tag?.rid!==r.id||seated)return;
        const a=o.geometry.attributes.position,idx=o.geometry.index;
        for(let i=0;i<(idx?.count||a.count);i+=3){
         const pts=[i,i+1,i+2].map(j=>new THREE.Vector3().fromBufferAttribute(a,idx?idx.getX(j):j).applyMatrix4(o.matrixWorld));
         if(pts.some(v=>Math.abs(v.y-height)>.00001))continue;
         const runs=pts.map(v=>sign*(q.v-(axis==='x'?v.x:v.z)));
         if(Math.abs(Math.min(...runs)-outside)<.00001&&Math.abs(Math.max(...runs)-inside-q.seatExtra)<.00001){
          seated=true;break
         }
        }
       });
       if(!seated)throw Error(r.name+' '+q.k+' missing hip seat')
      }
      const bottom=q.z-TDECK+q.m*(inside+(q.seatExtra||0))-rafterDepth(r)*Math.hypot(1,q.m);
      const gap=bottom-RPL(r)-plateOff(r,q.k);
      if(Math.abs(gap)>.0001)throw Error(r.name+' '+q.k+' seat gap in inches '+gap*12)
     }
    }
    const wing=M.roofs.find(r=>r.type==='hip'&&!r.porchOf&&roofFaces(r).B.continues===RF(r.join)&&r.join);
    if(!wing)throw Error('Expected a hip continuing the main gable slope');
    const id=wing.id,side=roofBase(wing).side,edge=oppositeRoofSide(side);
    const wall=W(wing.wallLinks[edge].ids[0]),u=dir(wall);
    const before=snapshot(),position=wing[edge],count=M.roofs.length,host=wing.join;
    const delta=edge[1]==='0'?-.5:.5;
    if(!moveSeg(wall.id,delta*(edge[0]==='y'?u.x:-u.y)))throw Error('Wall move rejected');
    commit(before);
    const follows=Math.abs(RF(id)[edge]-position-delta)<1e-6;
    const joined=M.roofs.length===count&&roofFaces(RF(id)).B.continues===RF(host);
    undo();
    return {follows,joined,restored:RF(id)[edge]===position&&RF(id).join===host}
   })()`)
   assert.deepEqual(moved,{follows:true,joined:true,restored:true})
  }
  assert.deepEqual(errors,[])
  console.log('Incremental roof pulls and hip-to-gable joins passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
