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
 // Two separate gables can share a pitch. The swept return has its own
 // bearing below the main plate and a different pitch at the eave.
 const sample=await run(`(()=>{
  const shapes={a:[-15,5,-10,10],b:[-5,5,0,10],wing:[1,3,7,1],wall:[7,-5,7,3]};
  const R={box:{u0:-15,u1:7},byTag:shapes,tags:{},pick:(x,y)=>x>1&&x<7&&y>=1&&y<3?{id:'wing'}:null};
  for(const id in shapes)R.tags[id]={id,kind:id==='wall'?'wall':'roof'};
  const w={id:'wall',a:{x:5.5,y:0}},opts={heightDims:true,plateLines:true,slopes:true};
  const ctx={drawingOptions:()=>opts,esc,fmtF,M:{},planLevels:()=>[{z:0,h:10}],levelArr:()=>[],
   RF:id=>({id,type:id==='wing'?'shed':'gable',high:'x0',x1:7}),roofPlanes:()=>[{s:'x0',p:1}],
   roofFaces:r=>({B:r.id==='wing'?{E:{x1:7},extension:{active:true,swept:true,low:'x1',end:.25}}:{}}),
   oppositeRoofSide:()=> 'x1',lvZ:()=>0,RPL:()=>10,plateOff:r=>r.id==='wing'?-2:0,
   eaveWalls:r=>({ws:r.id==='wing'?[{w}]:[]}),wallPlate:()=>8,dimensionFrame:()=>({outer:.25,center:0})};
  const d={R,cy:5,lo:0,top:16,hw:22,rv:{x:1,z:0},off:0};
  const g=exteriorElevationMarks('front',d,ctx).g;
  opts.plateLines=false;
  opts.overhangs=true;
  const overhang=exteriorElevationMarks('front',d,ctx).g;
  ctx.roofFaces=()=>({B:{E:{x1:7},sides:['x1']}});
  const joined=exteriorElevationMarks('front',d,ctx).g;
  R.byTag={left:[-12,6,-6,8],right:[0,8,6,6]};
  R.tags={left:{kind:'dormer',id:'left'},right:{kind:'dormer',id:'right'}};
  ctx.DM=id=>({id});ctx.dormerGeo=()=>({pd:4/12});
  return [g,overhang,joined,exteriorElevationMarks('front',d,ctx).g]
 })()`)
 assert.match(sample[0],/data-plate="8" data-seat="8"/)
 assert.match(sample[0],/stroke-dasharray/)
 assert.match(sample[0],/>PLATE</)
 assert.match(sample[0],/3\/12 AT EAVE/)
 assert.equal((sample[0].match(/>12</g)||[]).length,4)
 assert.doesNotMatch(sample[1],/data-bearing/)
 assert.match(sample[1],/data-overhang="wing" data-side="x1" data-run="1.25"/)
 assert.doesNotMatch(sample[0]+sample[2],/data-overhang/)
 // Side views of shed dormers use mirrored rise/run symbols, like gables.
 assert.equal((sample[3].match(/>12</g)||[]).length,2)
 assert.equal((sample[3].match(/>4</g)||[]).length,2)
 assert.doesNotMatch(sample[3],/4\/12/)
 assert.match(sample[3],/text-anchor="start"[^>]*>4</)
 assert.match(sample[3],/text-anchor="end"[^>]*>4</)
 // Select a generated datum through the actual SVG hit target.
 assert.equal(await marks.locator('text').evaluateAll(ts=>ts.every(t=>!!t.closest('[data-auto-mark]'))),true)
 const datum=marks.locator('[data-kind="Level"] text').filter({hasText:'FIRST FLOOR'})
 await datum.click({timeout:4000})
 const field=page.locator('#mark-0')
 assert.equal(await field.inputValue({timeout:3000}),'FIRST FLOOR')
 await field.fill('GROUND & ENTRY')
 await field.press('Enter')
 const moved=marks.locator('text').filter({hasText:'GROUND & ENTRY'})
 const box=await moved.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x-30,y-12,{steps:4})
 await page.mouse.up()
 assert.ok(Math.abs((await moved.boundingBox()).x-box.x+30)<1)
 assert.ok(await run("vpDraw('front',.25).inner.includes('GROUND &amp; ENTRY')"))
 await page.locator('#mark-hide').click({timeout:3000})
 assert.equal(await moved.count(),0)
 await run('undo()')
 await moved.waitFor({timeout:4000})
 await moved.click({timeout:4000})
 await page.locator('#mark-hide').click({timeout:3000})
 await page.locator('#show-marks').click({timeout:3000})
 await moved.click({timeout:4000})
 await page.locator('#mark-reset').click({timeout:3000})
 assert.equal(await marks.textContent(),before)
 const check=await run(`(()=>{
  const d=captureElev('front',.25),opts=M.viewSettings||={},prev=opts.front;
  const sheet=vpDraw('front',.25);
  const tags=sheet.inner.match(/data-elevation-marks=/g).length;
  opts.front={...prev,heightDims:false,overhangs:false,plateLines:false,levels:false,finishNotes:false,slopes:false,detailNotes:false};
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
