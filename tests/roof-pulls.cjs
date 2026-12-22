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
   wing.bearingOffsetIn=9;changed();
   return [...result,!!roofFaces(wing).B.continues]
  })()`)
  assert.deepEqual(hip,[true,true,true,false])
  // Optional local project with a matching hip on a gable end. Keep private
  // design files outside the repository and exercise only an in-memory copy.
  if(process.argv[2]){
   const {model}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
   await page.evaluate(m=>{window.fixture=m},model)
   const moved=await run(`(()=>{
    M=window.fixture;curLv=M.curLv||0;sel=null;ensureTypes();changed();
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
