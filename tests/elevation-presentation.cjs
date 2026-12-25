const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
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
 // This runs on a small test room or on a local .house.json export.
 await run("setMode('plan');switchLevel(0);if(!M.walls.length)addRoom(-12,-8,24,16,'Living');fit();elevOpen('front')")
 const marks=page.locator('.evd [data-elevation-marks="front"]')
 await marks.waitFor({state:'attached',timeout:60000})
 const before=await marks.innerHTML()
 await run("window.beforePrint=snapshot();window.beforeBox=JSON.stringify(EV.vb)")
 const trigger=page.locator('#presentation-view')
 const dialog=page.locator('dialog.ink-preview')
 const picture=dialog.locator('canvas')
 const download=dialog.locator('.export')
 const draw=async side=>{
  await dialog.locator('select').selectOption(side)
  await dialog.locator('canvas[aria-label^="'+side[0].toUpperCase()+side.slice(1)+'"]').waitFor()
 }
 // A small signature covers the full print including its margins and caption.
 const pixels=()=>picture.evaluate(c=>{
  const b=document.createElement('canvas');b.width=260;b.height=155
  const ctx=b.getContext('2d');ctx.imageSmoothingQuality='high'
  ctx.drawImage(c,0,0,b.width,b.height)
  return Array.from(ctx.getImageData(0,0,b.width,b.height).data.filter((_,i)=>i%4===0))
 })
 // Ignore the occasional one-level difference from browser antialiasing.
 const same=(a,b)=>a.reduce((sum,p,i)=>sum+Math.abs(p-b[i]),0)/a.length<.08
 const exportPNG=async side=>{
  const pending=page.waitForEvent('download')
  await download.click()
  const file=await pending
  assert.ok(file.suggestedFilename().toLowerCase().endsWith(side+' elevation.png'))
  const bytes=fs.readFileSync(await file.path())
  assert.equal(bytes.toString('ascii',1,4),'PNG')
  assert.equal(bytes.readUInt32BE(16),4200)
  assert.ok((await download.getAttribute('title')).includes('4200 × '+bytes.readUInt32BE(20)+' px'))
  if(process.env.ELEVATION_OUTPUT)await file.saveAs(process.env.ELEVATION_OUTPUT+'/'+side+'.png')
 }
 await trigger.click()
 await picture.waitFor()
 const front=await pixels(),fit=await picture.boundingBox()
 assert.equal(await dialog.locator('select').inputValue(),'front')
 assert.equal(await dialog.locator('[data-elevation-marks]').count(),0)
 const colors=await picture.evaluate(c=>{
  const im=c.getContext('2d').getImageData(0,0,c.width,c.height).data
  let dark=0
  for(let i=0;i<im.length;i+=64)if(im[i]<120)dark++
  return [im[0],im[2],dark]
 })
 assert.ok(colors[0]>220&&colors[0]>colors[1]&&colors[2]>100,'warm paper and ink strokes')
 await page.mouse.move(700,480)
 await page.mouse.wheel(0,-320)
 await page.waitForFunction(w=>document.querySelector('.ink-preview canvas').getBoundingClientRect().width>w,fit.width)
 await exportPNG('front')
 await dialog.locator('.fit').click()
 assert.equal((await picture.boundingBox()).width,fit.width)
 await dialog.locator('[name=landscape]').click()
 const bare=await pixels()
 assert.ok(!same(bare,front))
 await dialog.locator('[name=shadows]').click()
 const flat=await pixels()
 if(process.argv[2])assert.ok(!same(flat,bare))
 await dialog.locator('[type=text]').fill('Creek House')
 await page.waitForFunction(()=>!document.querySelector('.ink-preview .export').disabled)
 const lettering=await pixels()
 assert.ok(lettering.some((v,i)=>i>flat.length*.88&&v<flat[i]-8),'caption appears below the house')
 await dialog.locator('[type=text]').fill('')
 await dialog.locator('[name=shadows]').click()
 await dialog.locator('[name=landscape]').click()
 assert.ok(same(front,await pixels()),'toggles should reproduce the original drawing')
 for(const side of ['right','rear','left']){
  await draw(side)
  if(process.argv[2])assert.ok(!same(front,await pixels()),side+' should use its own projection')
  if(process.env.ELEVATION_OUTPUT)await exportPNG(side)
 }
 const builds=await run('BUILDN')
 await draw('front')
 assert.equal(await run('BUILDN'),builds)
 assert.ok(same(front,await pixels()))
 await page.keyboard.press('Escape')
 await dialog.waitFor({state:'detached'})
 assert.equal(await run('SV.md'),'front')
 assert.ok(await run('beforePrint===snapshot() && beforeBox===JSON.stringify(EV.vb)'))
 assert.ok(before===await marks.innerHTML())
 await run("elevOpen('roof')")
 assert.equal(await trigger.count(),0)
 await run("elevLeave()")
 assert.equal(await trigger.count(),0)
 // On a plain wall all mortar joints should be available for the ink wash,
 // while siding and working drawings keep their regular pattern strokes.
 const patterns=await run(`(()=>{
  M=blankModel();curLv=0;ensureTypes();addRoom(-10,-8,20,16,'Living');
  M.fdn={type:'none'};
  const front=type=>{
   for(const w of M.walls)w.type=type;
   ensureTypes();changed();
   const {lines}=captureElev('front',1/DPI,true);
   return [lines.brick.length,lines[1].length]
  };
  const siding=front('wt-lap'),brick=front('wt-brick');
  const drawing=captureElev('front',.25).R.lines;
  return {siding,brick,full:drawing[1].length,separate:!!drawing.brick}
 })()`)
 assert.equal(patterns.siding[0],0)
 assert.ok(patterns.siding[1]>0&&patterns.brick[0]>patterns.siding[1])
 assert.equal(patterns.separate,false)
 assert.equal(patterns.full,patterns.brick[0]+patterns.brick[1])
 // Find the dark panes in a fitted print at house scale. The light bars
 // must separate all four panes without drawing a grid on plain glass.
 const panes=async n=>{
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-40,-8,80,16,'Living');
   M.fdn={type:'none'};
   addOpening('window',0,8,5,{style:'casement',gx:${n},gy:${n},h:5,sill:2});
   changed();ElevationPresentation.present('front',md=>captureElev(md,1/DPI,true))`)
  await picture.waitFor()
  await dialog.locator('[name=landscape]').click()
  const count=await picture.evaluate(c=>{
   const w=c.width,h=c.height,px=c.getContext('2d').getImageData(0,0,w,h).data
   const cols=new Uint16Array(w),rows=new Uint16Array(h)
   for(let y=0;y<h;y++)for(let x=Math.round(.47*w);x<.53*w;x++)
    if(px[(y*w+x)*4]<125){cols[x]++;rows[y]++}
   const runs=a=>{
    let span=0,total=0
    for(const v of a){
     span=v>12?span+1:0
     if(span===6)total++ // ignore short strokes like the eave outline
    }
    return total
   }
   return [runs(cols),runs(rows)]
  })
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  return count
 }
 assert.deepEqual(await panes(2),[2,2])
 assert.deepEqual(await panes(1),[1,1])
 console.log('OK – four elevations, PNG, zoom, caption, filters, grilles, unchanged working drawing')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
