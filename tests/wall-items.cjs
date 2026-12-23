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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-12,-8,24,16,'Bath');sel=null;changed();fit();setTool('select');
   window.north=()=>M.walls.find(w=>w.a.y===w.b.y&&w.a.y<0);
   addFix({...fixPlace('toilet',{x:0,y:-7}),id:'wc'});
   addFix(fixPlace('tiletub',{x:-5,y:-7}));
   addFix(fixPlace('tileshower',{x:5,y:-7}));
   addFix(fixPlace('freetub',{x:0,y:3}));
   addFix(fixPlace('toilet',{x:11,y:0}));
   M.cabs=[{id:'c',u:2,t:'door',x:9,y:-8+north().t/2,ux:1,uy:0,w:2}];
   M.furn=[furnPlace('queen',{x:-9,y:-7.8},0)];
   sel={kind:'wall',id:north().id};changedSel()`)
  await pause()
  const read=()=>run('[north().a.y,...FIX().map(f=>f.y),M.cabs[0].y,M.furn[0].y]')
  const start=await read()
  const verify=async delta=>{
   const actual=await read()
   for(const [i,y] of actual.entries())assert(Math.abs(y-start[i]-([4,5].includes(i)?0:delta))<1e-6,JSON.stringify({i,start,actual,delta}))
  }
  await page.keyboard.press('ArrowUp')
  await verify(-1/12)
  await page.keyboard.press('Control+z')
  await verify(0)
  assert.equal(await run("moveLevelItems([{kind:'wall',id:north().id},{kind:'fix',id:'wc'}],0,-1,new Set())"),'')
  await verify(-1)
  await run("moveWall(north().id,1)")
  await verify((await read())[0]-start[0])
  const side=await run(`(()=>{
   const w=M.walls.find(w=>w.a.x===w.b.x&&w.a.x>0),f=FIX()[4];
   const x=w.a.x,fx=f.x;moveSeg(w.id,1);return [w.a.x-x,f.x-fx]
  })()`)
  assert(Math.abs(side[0])>.99&&Math.abs(side[0]-side[1])<1e-6)
  // Off-grid wall faces should win over rounding for placement and dragging.
  assert.equal(await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes();addRoom(-6.07,-7.11,12,14,'Bath')
   const room=M.rooms[0]
   for(const sx of [-1,1])for(const sy of [-1,1]){
    const x=room.x+(sx>0?room.w:0)-sx*edgeHalf(room,sx>0?'e':'w')
    const y=room.y+(sy>0?room.h:0)-sy*edgeHalf(room,sy>0?'s':'n')
    const rot=sx>0?1:3
    for(const [dy,keep] of [[2.2,null],[1.4,{w:4,d:3,rot}]]){
     const f=fixPlace('tileshower',{x:x-sx*1.5,y:y-sy*dy},keep,[])
     if(f.rot!==rot||Math.abs(f.x+sx*1.5-x)>1e-6||Math.abs(f.y+sy*2-y)>1e-6)return false
    }
    if(fixPlace('tileshower',{x:0,y:y-sy},{w:4,d:3,rot}).rot!==(sy>0?2:0))return false
   }
   return true
  })()`),true)
  // The lower part of this bath extends west past a short partition.
  // The shower spans the rectangle seam, but stops at the real walls.
  assert.deepEqual(await run(`(()=>{
   M=blankModel();curLv=0;ensureTypes()
   M.rooms=[{id:'bath',x:3,y:0,w:7,h:16,ext:[{x:0,y:4,w:3,h:12}]}]
   M.walls=[
    {a:{x:0,y:4},b:{x:0,y:16},t:1},
    {a:{x:3,y:0},b:{x:3,y:4},t:.5},
    {a:{x:0,y:16},b:{x:10,y:16},t:.5}
   ]
   const corner={x:2,y:13.75},preview=fixPlace('tileshower',corner,null,[])
   const drop=fixPlace('tileshower',corner),dragged=fixPlace('tileshower',corner,drop,[])
   const upper=fixPlace('tileshower',{x:3.5,y:2})
   return [preview,drop,dragged].map(f=>[f.x-f.d/2,f.y+f.w/2,f.room]).concat(upper.x-upper.d/2)
  })()`),[...Array(3).fill([.5,15.75,'bath']),3.25])
  if(process.argv[2]){
   const model=JSON.parse(fs.readFileSync(process.argv[2])).model
   await run('M='+JSON.stringify(model)+";curLv=0;sel=null;ensureTypes();changed();fit()")
   const [wall,item]=await run(`(()=>{
    const w=wallAt({x:20,y:5.5},.1).w,f=addFix(fixPlace('toilet',{x:20,y:6}));
    const y=w.a.y,fy=f.y;moveWall(w.id,1);return [w.a.y-y,f.y-fy]
   })()`)
   assert(Math.abs(wall)>.99&&Math.abs(wall-item)<1e-6,JSON.stringify({wall,item}))
  }
  assert.deepEqual(errors,[])
  console.log('Wall-backed items, nudge, undo, group moves and freestanding exclusions passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
