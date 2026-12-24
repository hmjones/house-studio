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
 if(!process.argv[2])await run(`(()=>{
  M=blankModel();curLv=0;sel=null;ensureTypes();
  const t=wtThick(WT('wt-brick'));
  addRoom(0,0,20,32,'Bedroom',t);
  for(const w of M.walls)w.type='wt-brick';
  addRoofRect(-t/2,-t/2,20+t/2,32+t/2,'gable');
  changed()
 })()`)
 await run("setMode('plan');switchLevel(0);fit();PBON=true;PBC.wallSections=true;pbApply()")
 await page.locator('[data-cat="wallSections"]').click({timeout:4000})
 const rows=page.locator('.pbi[data-k^="ev:ws:"]')
 page.setDefaultTimeout(5000)
 assert.ok(await rows.count())
 await rows.first().click()
 await page.locator('.evd .auto-marks text').first().waitFor()
 const k=await run('SV.md')
 const result=await run(`(()=>{
  const {typical}=wallSections()
  return [...typical.values()].map(c=>{
   const d=vpDraw(c.key,1.5),small=vpDraw(c.key,.75)
   const expected=(c.r.tsz||'2x8').toUpperCase()+' RAFTER'
   return {label:c.label,rafter:d.inner.includes(expected)&&small.inner.includes(expected),invalid:/NaN|undefined|Infinity/.test(d.inner),
    scale:[d.h/d.vb[3],small.w/small.vb[2]],foot:d.inner.includes(esc(fmtIn(c.stem.fwid*12)+' × '+fmtIn(c.F.fdp*12))),
    layers:c.ty.layers.every(l=>d.inner.includes(esc(l.mat.toUpperCase())))}
  })
 })()`)
 for(const v of result){
  assert.ok(!v.invalid&&v.rafter&&v.foot&&v.layers,JSON.stringify(v))
  assert.ok(Math.abs(v.scale[0]-144)<.001&&Math.abs(v.scale[1]-72)<.001)
 }
 // Check actual font metrics, including rotated dimension text, on
 // every typical cut at the two house detail scales.
 const clashes=await run(`(()=>{
  const bad=[],svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.style.cssText='position:fixed;visibility:hidden;left:0;top:0;width:1000px;height:1000px'
  document.body.append(svg)
  for(const c of wallSections().typical.values())for(const sc of [.75,1,1.5]){
   const {raw,box}=wallSectionDrawing(c.key,sc)
   svg.innerHTML='<g transform="scale(25)">'+raw+'</g>'
   const labels=[...svg.querySelectorAll('text')].map(n=>({t:n.textContent,b:n.getBoundingClientRect()}))
   if(!labels.length||labels.some(l=>!l.b.width||!l.b.height))throw Error('Missing label bounds')
   for(const [i,{t,b}] of labels.entries()){
    if(b.left<box.x0*25-.1||b.right>box.x1*25+.1||b.top<box.y0*25-.1||b.bottom>box.y1*25+.1)bad.push([sc,t,'outside'])
    for(const q of labels.slice(i+1)){
     if(Math.min(b.right,q.b.right)>Math.max(b.left,q.b.left)&&Math.min(b.bottom,q.b.bottom)>Math.max(b.top,q.b.top))bad.push([sc,t,q.t])
    }
   }
  }
  svg.remove()
  return bad.slice(0,12)
 })()`)
 assert.deepEqual(clashes,[])
 // Changing footing depth changes the measured section, even after caching.
 const delta=await run(`(()=>{
  const k=SV.md,old=M.fdn,before=vpDraw(k,1).h;
  M.fdn={...old,fdp:FDN().fdp+.25};
  const after=vpDraw(k,1).h;
  M.fdn=old;
  return after-before
 })()`)
 assert.ok(Math.abs(delta-24)<.001)
 await page.locator('.evd [data-auto-mark="ws-foot"] text').click()
 await page.locator('#mark-0').fill('TEST FOOTING')
 await page.locator('#mark-0').press('Enter')
 await run('newSheet()')
 await rows.first().dragTo(page.locator('.shv'))
 await page.locator('.shv [data-vp] .vphit').first().waitFor()
 assert.equal(await run('SHN(SHV.id).views[0].k'),k)
 assert.ok((await page.locator('.shv').textContent()).includes('TEST FOOTING'))
 assert.ok(await run('(()=>{const v=SHN(SHV.id).views[0],d=vpDraw(v.k,v.sc);return d.h+.7*DPI<=sheetKit().ah})()'))
 await page.locator('#vpsc').selectOption('0.75')
 assert.equal(await run('SHN(SHV.id).views[0].sc'),.75)
 assert.ok(await run("sheetSVG(SHN(SHV.id)).includes('TEST FOOTING')"))
 assert.deepEqual(errors,[])
 console.log(result.length,'wall sections checked, sheet drag, annotation, export SVG and scale passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
