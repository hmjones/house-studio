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
  await run("M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-8,-7,16,14,'Living');changed();fit();setTool('select');renderInsp()");
  const input=async(id,val)=>{await page.locator('#'+id).fill(val);await page.locator('#'+id).press('Tab');await pause()};
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,[a,b].join(' != '));
  await input('whin',"10'-1\"");await input('lvCeiling',"10'");await input('lvFraming','14 3/4"');
  close(await run('framingAbove(0)'),14.75/12);
  await run('addLevel();addLevel();switchLevel(0);renderInsp()');
  const top=await run('lvZ(2)');
  close(await run('lvZ(1)'),135.75/12);close(await run("stairCalc({lv:0}).rise"),135.75);
  await input('lvFraming','12"');close(await run('lvZ(2)'),top-2.75/12);
  await run("undo()");close(await run("lvZ(2)"),top);
  await run("redo()");close(await run("lvZ(2)"),top-2.75/12);
  await input('lvFraming','14 3/4"');
  await run("stashActive();M=JSON.parse(snapshot());changed();setMode('3d');build3dMain()");
  close(await run("RPL({onLv:2})"),top+8);
  assert.match(await page.locator('#lvFraming').inputValue(),/2 3\/4/)
  await run(`setMode('plan');M=blankModel();curLv=0;sel=null;ensureTypes()
    addRoom(-8,-7,16,14,'Living');addRoom(8,-7,10,14,'Garage')
    changed();fit();setTool('select');addLevel();switchLevel(0)
    M.enotes=[{view:'plan:0',kind:'text',x:0,y:0,text:'test'}]
    M.sheets=[{id:'test',no:'A1',name:'First',views:[{k:'lv:0'},{k:'std:notes:1'}]}]
    renderPB()`)
  await page.locator('[data-k=addlower]').first().click()
  assert.equal(await page.locator('dialog input:checked').count(),1)
  await page.locator('dialog [value=create]').click()
  assert.deepEqual(await run('[mainLevel(),lvZ(1),lvZ(2),M.rooms.length,M.rooms[0].w,fdnCalc().stems.length]'),[1,0,10,1,16,4])
  assert.deepEqual(await run('[M.enotes[0].view,...M.sheets[0].views.map(v=>v.k)]'),['plan:1','lv:1','std:notes:2'])
  await run('undo()')
  assert.equal(await run('LVL().length'),2)
  await run('redo()')
  assert.equal(await run('LVL().length'),3)
  await input('whin',"9'")
  await input('lvFraming','14 3/4"')
  close(await run('lvZ(0)'),-9-14.75/12)
  close(await run('lvZ(1)'),0)
  await run("switchLevel(1);sel={kind:'room',id:M.rooms.find(r=>r.name==='Garage').id};changedSel()")
  await input('slabDrop','6"')
  close(await run("M.rooms.find(r=>r.name==='Garage').slabDrop"),.5)
  await run('stashActive();M=JSON.parse(snapshot());changed();setMode("3d");build3dMain()')
  assert.equal(await run('cutRange().lo'),-11)
  await run("SITE().walkout='y0'")
  for(const md of ['front','rear','left','right']){
   const r=await run(`(()=>{const {R,cy}=captureElev('${md}',.25);return [R.grade[1]+cy,R.grade.at(-1)+cy,[1,2,3].every(w=>R.lines[w].every((v,i,a)=>!(i%2)||v>=R.gradeAt(a[i-1])-1e-5)),R.pick(0,R.gradeAt(0)-1)]})()`)
   const low=-9-14.75/12-.25
   close(r[0],['front','right'].includes(md)?-2.5:low)
   close(r[1],['front','left'].includes(md)?-2.5:low)
   assert.equal(r[2],true);assert.equal(r[3],null)
  }
  await run("setMode('plan');enterFdn()")
  await page.locator('#gradeAuto').evaluate(el=>el.parentElement.open=true)
  await input('gradeCorner0',"8'")
  close(await run('siteSurface().heights[0]'),-8)
  await page.locator('#lowerEdit').click()
  assert.deepEqual(await run('[curLv,fdnView,mainLevel()]'),[0,false,1])
  assert.deepEqual(errors,[])
  console.log('Level assembly checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
