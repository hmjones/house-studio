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
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-16,-9,32,18,'Living');
    addOpening('door',0,9,3,{rec:{d:2,head:'round'}})
    sel={kind:'opening',id:M.openings[0].id};changed();fit();setTool('select');changedSel()`)
  assert.equal(await page.getByText('Add stoop and steps',{exact:true}).count(),0)
  await run(`(()=>{const p=addPorch(-10,9,20,7);
   Object.assign(p,{roof:'shed',rail:'wood',colStyle:'round',colMax:7});
   sel={kind:'room',id:p.id};changed();changedSel()})()`)
  const roof=async style=>{
   await page.locator('#insp [aria-label="Roof shape"] [data-shape="'+style+'"]').click()
   await pause()
  }
  const inspect=()=>run(`(()=>{
   const p=M.rooms.find(r=>r.porch),s=porchStep(p)
   const plan=capturePlan(0,false,()=>[.25]).g
   build3dMain()
   const tags=new Set()
   R3.group.traverse(m=>{if(m.isMesh&&m.userData.tag)tags.add(m.userData.tag.kind)})
   return {roof:p.roof,posts:porchPosts(p).length,style:p.colStyle,step:[s.mid,s.w],
    beam:plan.includes('data-prpart="pbeam"'),column:plan.includes('data-prpart="ppost"'),
    pads:fdnCalc().pads.filter(a=>a.post).length,rails:porchRails(p).length,
    cover:M.roofs.some(r=>r.porchOf===p.id),tags:[...tags]}
  })()`)
  const before=await inspect()
  assert.ok(await run(`(()=>{
    const p=M.rooms.find(r=>r.porch),s=porchStep(p),depth=porchStepRun().dep
    const outer=Math.max(...stepOutline(s,depth,true).map(q=>q.y))
    const lines=new DOMParser().parseFromString('<svg>'+autoDims()+'</svg>','image/svg+xml').querySelectorAll('line')
    return outer>p.y+p.h&&planBox().y1>=outer+6.5&&[...lines].some(l=>Math.abs(+l.getAttribute('y1')-toS({x:0,y:outer}).y-28)<.1)
  })()`))
  assert.ok(before.posts&&before.beam&&before.column&&before.cover&&before.tags.includes('pbeam'))
  await roof('none')
  const open=await inspect()
  assert.equal(open.roof,'none')
  assert.ok(!open.cover&&!open.posts&&!open.beam&&!open.column&&!open.pads)
  assert.deepEqual(open.step,before.step)
  assert.ok(open.rails)
  for(const k of ['pbeam','pceil','ppost','pbracket'])assert.ok(!open.tags.includes(k),k)
  for(const k of ['pdeck','prail','pstep'])assert.ok(open.tags.includes(k),k)
  assert.equal(await page.locator('#insp [data-porch-part=pbeam], #insp #psupport').count(),0)
  await run('undo()')
  assert.equal((await inspect()).posts,before.posts)
  await run('redo()')
  assert.equal((await inspect()).posts,0)
  await run("sel={kind:'room',id:M.rooms.find(r=>r.porch).id};changedSel()")
  await roof('gable')
  const back=await inspect()
  assert.equal(back.posts,before.posts)
  assert.equal(back.style,'round')
  assert.ok(back.beam&&back.tags.includes('pbeam'))
  assert.deepEqual(errors,[])
  console.log('Porch roof, column, beam, railing and stair checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
