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
  // Optional local export exercises the real plan without storing customer data.
  const model=process.argv[2]&&JSON.parse(fs.readFileSync(process.argv[2])).model
  await run(model?'M='+JSON.stringify(model):`M=blankModel();ensureTypes();
    M.walls=[{id:'left',a:{x:-14,y:0},b:{x:0,y:0},type:'wt-int4',t:.375},
             {id:'right',a:{x:0,y:0},b:{x:4.375,y:0},type:'wt-int4',t:.375}];
    M.openings=[{id:'door',type:'door',wallId:'right',dt:'int-p2',w:2.667,h:6.667,sill:0,side:1,hinge:1,s:1.9335}]`)
  await run(`curLv=0;sel=null;ensureTypes();changed();fit();setTool('select');changedSel();
    window.door=()=>M.openings.find(o=>o.dt==='int-p2');
    window.measureDoor=()=>{const o=door(),w=W(o.wallId);return [w.a.x+o.s*dir(w).x,o.w,o.hinge,o.side,M.walls.length]}`)
  await pause()
  const initial=await run('measureDoor()')
  const id=await run('door().id')
  const target=page.locator('[data-open="'+id+'"]').first()
  await target.click({force:true})
  assert.equal(await run('sel?.id'),id)
  await page.keyboard.press('ArrowLeft')
  const moved=await run('measureDoor()')
  assert(Math.abs(initial[0]-moved[0]-1/12)<1e-6,JSON.stringify({initial,moved}))
  assert.deepEqual(moved.slice(1),[...initial.slice(1,4),initial[4]-1])
  await run('undo()')
  assert.deepEqual(await run('measureDoor()'),initial)
  await pause()
  await target.click({force:true})
  const rect=await target.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2
  const scale=await run('view.s')
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-4*scale,y,{steps:8})
  await page.mouse.up()
  const dragged=await run('measureDoor()')
  assert(Math.abs(initial[0]-dragged[0]-4)<.4,JSON.stringify({initial,dragged}))
  assert.deepEqual(dragged.slice(1),moved.slice(1))
  await run('undo()')
  assert.deepEqual(await run('measureDoor()'),initial)
  await run(`{const o=door(),w=W(o.wallId);M.walls.push({...w,id:'tee',a:{...w.a},b:{x:w.a.x,y:w.a.y-5}});slideOpening(o,w,o.s-2)}`)
  assert.equal((await run('measureDoor()'))[0],initial[0])
  if(!model){
   await run(`M.walls.pop();W('left').type='wt-int6';slideOpening(door(),W('right'),-2)`)
   assert.deepEqual(await run('measureDoor()'),initial)
   await run(`{
    const left=W('left');left.type='wt-int4';[left.a,left.b]=[left.b,left.a];
    M.openings.push({...door(),id:'other',wallId:left.id,dt:'int-p1',s:6});
    slideOpening(door(),W('right'),-9)
   }`)
   const [x,otherX,side,hinge]=await run(`(()=>{
    const other=M.openings[1];return [measureDoor()[0],W(other.wallId).a.x+other.s,other.side,other.hinge]
   })()`)
   assert.deepEqual([otherX,side,hinge],[-6,-1,0])
   assert(Math.abs(x-otherX-2.667)<1e-6)
  }
  assert.deepEqual(errors,[])
  console.log('Door nudge, drag, undo and junction stop passed',initial,moved,dragged)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
