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
  assert.deepEqual(errors,[])
  console.log('Level assembly checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
