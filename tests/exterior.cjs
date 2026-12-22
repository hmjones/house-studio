const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:process.env.FULL?2000:1280,height:process.env.FULL?1250:800},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace(/init3d\(\);\s+const fail/,'init3d();window.stats=()=>[BUILDN,R3.renderer.info.render.calls];\n const fail')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/?exterior')
 await page.waitForFunction(()=>window.stats?.()[0]>0,{},{timeout:10000}); await page.waitForTimeout(850)
 console.log(await page.evaluate(()=>[document.title,document.body.innerText.slice(-280),window.stats?.()]))
 const shot=async name=>{await page.waitForTimeout(500);if(process.env.SHOTS)await page.screenshot({path:'tests/out/'+name+'.png'})}
 await shot('morning')
 assert.equal(await page.locator('#exterior [role=status]').isHidden(),true)
 const pending=page.waitForEvent('download',{timeout:15000})
 await page.click('#capture')
 const png=await pending
 assert.ok(fs.statSync(await png.path()).size>20000)
 if(process.env.SHOTS&&process.argv[2])await png.saveAs('tests/out/exterior-study.png')
 const before=await page.evaluate(()=>stats()[0])
 await page.mouse.move(400,350);await page.mouse.down();await page.mouse.move(470,350,{steps:3});await page.mouse.up()
 await page.click('#front')
 assert.equal(await page.evaluate(()=>stats()[0]),before)
 if(process.argv[2])assert.ok(await page.evaluate(()=>localStorage.getItem('houseStudio.v1')===original))
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
