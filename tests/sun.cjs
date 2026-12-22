const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1040},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});if(!localStorage.getItem('houseStudio.v1'))localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/')
 const run=f=>page.evaluate(f=>window.check(f),f)
 await run("setMode('3d');sel=null;INK=false;LOOK='color';build3dMain()")
 await page.waitForFunction(()=>window.check('!!R3.daylight&&!R3.refine'),null,{timeout:10000})
 await run("const b=buildingBounds(),x=(b.x0+b.x1)/2,z=(b.y0+b.y1)/2;R3.controls.target.set(x,9,z);R3.persp.position.set(x-18,9,z+137);R3.persp.fov=29;R3.persp.updateProjectionMatrix();R3.controls.update()")
 await page.waitForTimeout(800)
 const btn=page.locator('#sunbtn'),sky=page.locator('.sunSky')
 await btn.click()
 const before=await run('BUILDN')
 const rect=await sky.boundingBox()
 await page.evaluate(()=>{
  const frames=[],times=[]
  const render=window.check('R3.renderer')
  const original=render.render
  render.render=function(...args){
   if(window.check('R3.sunMoving')&&!render.getRenderTarget()&&args[0]===window.check('R3.scene')){
    frames.push(performance.now());times.push(window.check('R3.sun.position.x'))
   }
   return original.apply(this,args)
  }
  window.report=()=>{render.render=original;return [frames,times]}
 })
 await page.mouse.move(rect.x+45,rect.y+32)
 await page.mouse.down()
 await page.mouse.move(rect.x+rect.width-66,rect.y+88,{steps:24})
 await page.mouse.up()
 const [frames,positions]=await page.evaluate(()=>report())
 const gaps=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b)
 console.log({frames:frames.length,median:gaps[Math.floor(gaps.length*.5)],p90:gaps[Math.floor(gaps.length*.9)],builds:await run('BUILDN')-before})
 assert.ok(new Set(positions).size>2)
 assert.equal(await run('BUILDN'),before)
 await page.getByRole('button',{name:'Golden hour'}).click()
 await page.waitForFunction(()=>window.check('M.sunPosition?.altitude===14&&!R3.refine'))
 assert.equal(await run('BUILDN'),before)
 assert.equal(await run('R3.sunMoving||!!R3.fullRatio'),false)
 if(process.env.SHOTS)await page.locator('#view').screenshot({path:'tests/out/sun.png'})
 await page.waitForFunction(()=>window.check('!saveT'))
 await page.keyboard.press('Escape')
 assert.ok(await sky.isHidden())
 await page.reload()
 await run("setMode('3d');sel=null;INK=false;LOOK='color';build3dMain()")
 await page.waitForFunction(()=>window.check('!!R3.daylight&&!R3.refine'))
 assert.equal(await run('M.sunPosition.altitude'),14)
 assert.ok(await run('Math.abs(R3.sun.position.clone().sub(R3.sun.target.position).normalize().y-Math.sin(14*Math.PI/180))<.0001'))
 await btn.click()
 for(const [name,height] of [['Morning',24],['Midday',68],['Evening',6]]){
  await page.locator('#sunPanel').getByRole('button',{name,exact:true}).click()
  await page.waitForFunction(h=>window.check('M.sunPosition.altitude')===h,height)
 }
 await page.locator('#sunPanel header button').click()
 await page.waitForFunction(()=>window.check('Math.round(M.sunPosition.altitude)===27'))
 await sky.focus()
 await page.keyboard.press('ArrowUp')
 assert.equal(await run('Math.round(M.sunPosition.altitude)'),28)
 await page.mouse.click(3,3)
 assert.ok(await sky.isHidden())
 await page.click('#inkbtn')
 await btn.waitFor({state:'hidden'})
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
