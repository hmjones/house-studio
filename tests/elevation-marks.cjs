const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-700));errors.push(m.text())}})
 await page.route('**/*',r=>{
  const p=new URL(r.request().url()).pathname
  if(p==='/')return r.fulfill({contentType:'text/html',body:(fs.readFileSync('index.html','utf8')).replace('init3d();init3dTools();','window.check=f=>eval(f);init3d();init3dTools();')})
  if(/^\/((?:vendor|src)\/[\w.-]+|exterior\.(css|mjs))$/.test(p))return r.fulfill({path:'.'+p,contentType:p.endsWith('mjs')?'text/javascript':undefined})
  return r.fulfill({status:204})
 })
 if(process.argv[2]){
  const model=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).model
  await page.addInitScript(m=>{window.original=JSON.stringify({current:'demo',projects:{demo:{data:JSON.stringify(m)}}});if(!localStorage.getItem('houseStudio.v1'))localStorage.setItem('houseStudio.v1',original)},model)
 }
 await page.goto('http://localhost:5173/')
 const run=f=>page.evaluate(f=>window.check(f),f)
 await run("setMode('plan');switchLevel(0);if(!M.walls.length)addRoom(-12,-8,24,16,'Living');fit();elevOpen('front')")
 const marks=page.locator('.evd [data-elevation-marks="front"]')
 await marks.waitFor({state:'attached',timeout:60000})
 const before=await marks.textContent()
 assert.ok(before.includes('FIRST FLOOR')&&before.includes('MAIN PLATE'))
 assert.doesNotMatch(before,/NaN|undefined|Infinity/)
 const check=await run(`(()=>{
  const d=captureElev('front',.25),opts=M.viewSettings||={},prev=opts.front;
  const sheet=vpDraw('front',.25);
  const tags=sheet.inner.match(/data-elevation-marks=/g).length;
  opts.front={...prev,heightDims:false,levels:false,finishNotes:false,slopes:false,detailNotes:false};
  const hidden=vpDraw('front',.25);
  if(prev)opts.front=prev;else delete opts.front;
  return {tags,same:sheet.inner.includes(d.marks.g),width:sheet.w>=d.w,
    hidden:hidden.inner.includes('data-elevation-marks="front" pointer-events="none"></g>'),
    invalid:/NaN|undefined|Infinity/.test(sheet.inner.replace(/href="data:[^"]*"/g,''))}
 })()`)
 assert.deepEqual(check,{tags:1,same:true,width:true,hidden:true,invalid:false})
 assert.deepEqual(errors,[])
 console.log('Elevation canvas, sheet and visibility checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
