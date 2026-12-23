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
  const model=process.argv[2]&&JSON.parse(fs.readFileSync(process.argv[2])).model
  await run(model?'M='+JSON.stringify(model):'M=blankModel();curLv=0;ensureTypes();addRoom(-8,-8,16,16,"Bath");M.rooms=[]')
  await run("curLv=0;sel=null;ensureTypes();changed();fit();setTool('select');changedSel()")
  await pause()
  const kinds=['tiletub','tubshower','freetub','tileshower']
  for(const kind of kinds){
   await run("setTool('bath')")
   await page.click('#fxn .sxb')
   await page.click('#fxn [data-v="'+kind+'"]')
   const [x,y]=await run('(()=>{const p=toS({x:0,y:0}),r=svg.getBoundingClientRect();return [p.x+r.left,p.y+r.top]})()')
   await page.mouse.move(x+40,y)
   await page.mouse.move(x,y)
   await page.waitForSelector('[data-bath-preview]')
   // Alignment guides belong to the preview only. Verify they aren't saved.
   const {guides,...ghost}=await run('fixGhost')
   assert.ok(Array.isArray(guides))
   assert.equal(ghost.kind,kind)
   assert.equal(await run('FIX().length'),0)
   await page.mouse.click(x,y)
   const placed=await run('FIX().map(({id,...f})=>f)')
   assert.deepEqual(placed,[ghost])
   assert.equal(await page.locator('[data-bath-preview]').count(),0)
   await run('undo()')
  }
  await run(`M=blankModel();curLv=0;ensureTypes();addRoom(-8,-8,16,16,'Bath');sel=null;changed();fit();setMode('3d');setTool('bath');fixKind='tileshower'`)
  await page.waitForTimeout(350)
  const [x,y]=await run(`(()=>{const r=R3.renderer.domElement.getBoundingClientRect(),v=new THREE.Vector3(0,0,0).project(R3.persp);return[r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]})()`)
  await page.mouse.move(x,y)
  await page.waitForSelector('[data-bath-preview]')
  const ghost=await run('fixGhost')
  assert.equal(ghost.kind,'tileshower')
  await page.mouse.click(x,y)
  assert.deepEqual(await run('FIX().map(({id,...f})=>f)'),[ghost])
  await run("sel={kind:'fix',id:FIX()[0].id};changedSel()")
  const materials=()=>page.locator('#insp .prop-tabs').getByText('Materials').click()
  await materials()
  const tile=(field,param)=>page.locator(`[data-tile-field="${field}"] [data-param="${param}"]`)
  await tile('wallTile','look').selectOption('seaGlass')
  await tile('panTile','shape').selectOption('round')
  assert.deepEqual(await run('[FIX()[0].panTileDesign.size,FIX()[0].panTileDesign.pattern]'),['1','running'])
  await tile('panTile','look').selectOption('linen')
  assert.equal(await tile('panTile','size').locator('option[value="4x12"]').textContent(),'4″ × 12″')
  await tile('wallTile','shape').selectOption('hex')
  await page.waitForFunction(()=>window.check('!t3'))
  await run("window.startBuild=BUILDN;window.tileVer=tileMaterials.get(FIX()[0]).wallTile.map.version")
  const tint=tile('wallTile','color')
  await tint.evaluate(el=>{el.value='#87a6a0';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await page.waitForFunction(()=>window.check('tileMaterials.get(FIX()[0]).wallTile.map.version>tileVer'))
  assert.equal(await run('BUILDN===startBuild'),true)
  await tint.dispatchEvent('change')
  assert.deepEqual(await run('[FIX()[0].wallTileDesign.color,FIX()[0].wallTileDesign.shape,FIX()[0].panTileDesign.shape]'),['#87a6a0','hex','rectangle'])
  const finishes=" [roomFinish(M.rooms[0]),showerFinish(FIX()[0]),FIX()[0].panTile,showerFinish({})]"
  assert.deepEqual(await run(finishes),['limestone','seaGlass','linen','pearl'])
  await run("sel={kind:'room',id:M.rooms[0].id};changedSel()")
  await materials()
  await tile('floor','look').selectOption('cabana')
  assert.deepEqual(await run(finishes),['cabana','seaGlass','linen','pearl'])
  await run('undo()')
  assert.deepEqual(await run(finishes),['limestone','seaGlass','linen','pearl'])
  for(const kind of [...kinds,'toilet','vanity','tub','shower']){
   const count=await run(`(()=>{
    let n=0;
    const f={...FIXDEF['${kind}'],kind:'${kind}',x:0,y:-7,rot:1}
    fix3d(f,{mc:()=>null,add:g=>{
     if(!g.attributes.position.array.every(Number.isFinite))throw Error('Invalid mesh')
     n++;g.dispose()
    }})
    return n
   })()`)
   assert(count>=5,kind)
  }
  const tiles=await run(`(()=>{
   const f={...FIX()[0]};delete f.wallTile;delete f.wallTileDesign;
   return ['medium','large'].map(tileSize=>{
    M.interior={tileSize,shower:'#889911',grout:'#334455'};
    let tile=0,grout=0;
    fix3d(f,{mc:c=>c,add:(g,m)=>{
     if(m===M.interior.shower)tile++;
     if(m===M.interior.grout)grout++;
     g.dispose()
    }});
    return {tile,grout}
   })
  })()`)
  assert.ok(tiles[0].tile>tiles[1].tile&&tiles[1].tile>0)
  // The test shower sits against one wall. The other sides are glass.
  assert.ok(tiles.every(t=>t.grout===1))
  assert.deepEqual(await run(`(()=>{
   const saved=M.interior,h=M.wallH;M.interior={};M.wallH=10
   try{
    return [0,1,2,3].map(rot=>{
     const edge=8-M.walls[0].t/2
     const f={kind:'tileshower',w:4,d:3,x:edge-(rot%2?1.5:2),y:edge-(rot%2?2:1.5),rot}
     const {door,runs}=showerEnclosure(f),heights=[]
     fix3d(f,{mc:c=>c,add:(g,m,x,y)=>{
      if(m===fix3d.showerGlass||m===tileMaterials.get(f).wallTile){
       g.computeBoundingBox();heights.push(Math.round((y+g.boundingBox.max.y)*12))
      }
      g.dispose()
     }})
     const jamb=runs[(runs.indexOf(door.run)-door.sign+runs.length)%runs.length]
     return [jamb.solid,heights.sort((a,b)=>a-b)]
    })
   }finally{M.interior=saved;M.wallH=h}
  })()`),Array(4).fill([true,[84,84,84,120,120]]))
  // Baseboard continues behind freestanding fixtures but stops at a built-in tub.
  const runs=await run(`(()=>{
   sel=null;setTool('select');
   return ['toilet','tub','freetub'].map(kind=>{
    const def=FIXDEF[kind];
    M.fix=[{...def,kind,id:'fixture',room:M.rooms[0].id,x:0,y:-8+.25+def.d/2,rot:0}];
    build3dMain();R3.group.updateMatrixWorld(true);
    const spans=[];
    R3.group.traverse(o=>{
     if(!o.isMesh||o.userData.merged||o.userData.tag?.kind!=='room')return;
     const {min,max}=new THREE.Box3().setFromObject(o);
     if(max.z< -7&&min.y<.1&&max.y>.15&&max.y<1)spans.push([min.x,max.x])
    });
    return spans
   })
  })()`)
  assert.equal(runs[0].length,1)
  assert.ok(runs[0][0][0]<-7&&runs[0][0][1]>7)
  assert.equal(runs[1].length,2)
  assert.deepEqual(runs[2],runs[0])
  // Tub across the top glass, short return against the right side.
  await run(`M=blankModel();curLv=0;ensureTypes();setMode('plan');setTool('select');
   addWallSeg({x:-.1875,y:-6},{x:-.1875,y:6.1875},.375,'wt-int4');
   addWallSeg({x:-.1875,y:6.1875},{x:4.1875,y:6.1875},.375,'wt-int4');
   addWallSeg({x:4.1875,y:6.1875},{x:4.1875,y:4.1875},.375,'wt-int4');
   addWallSeg({x:4.1875,y:4.1875},{x:9,y:4.1875},.375,'wt-int4');
   M.fix=[{id:'stall',kind:'tileshower',rot:3,w:6,d:4,x:2,y:3},
    {id:'tub',kind:'freetub',rot:3,w:5,d:2.5,x:1.6,y:-3}];
   sel={kind:'fix',id:'stall'};changed();fit();changedSel()`)
  const placement=()=>run(`(()=>{const {manual,door:d}=showerEnclosure(FX('stall'));
   return [manual,d.label,d.ends[d.sign===1?0:1],d.clash,d.offset]})()`)
  // Prefer the four-foot partition to the six-foot exterior wall.
  // With only exterior backing, the shower still gets its plumbing.
  assert.deepEqual(await run(`(()=>{
   const walls=M.walls,side=()=>showerEnclosure(FX('stall')).plumbing?.side
   try{
    M.walls=walls.map((w,i)=>i?w:{...w,type:'wt-brick'})
    const interior=side()
    M.walls=M.walls.slice(0,1)
    return [interior,side()]
   }finally{M.walls=walls}
  })()`),[1,0])
  assert.deepEqual(await placement(),[false,'Right','Bottom',false,0])
  // A fixture near the hinge beyond 45 degrees clears the open leaf.
  assert.deepEqual(await run(`(()=>{
   const f=FX('stall'),{door}=showerEnclosure(f)
   const obstacle={id:'test',kind:'vanity',x:5.5,y:3.7,w:.3,d:.3,rot:0}
   M.fix.push(obstacle)
   const clear=showerEnclosure(f).choices.find(d=>d.key===door.key)
   M.fix.pop()
   return [door.swing,clear.sign,clear.clash]
  })()`),[Math.PI/4,1,false])
  await page.locator('[data-shower-side] circle').click()
  assert.deepEqual(await placement(),[true,'Top','Left',true,0])
  await page.locator('#fxhinge .sxb').click()
  await page.locator('#fxhinge [aria-selected=false]').click()
  await page.locator('#fxoffset').fill('6"')
  await page.locator('#fxoffset').press('Tab')
  assert.deepEqual(await placement(),[true,'Top','Right',true,.5])
  await page.locator('#fxdoor .sxb').click()
  await page.locator('#fxdoor [data-v=auto]').click()
  assert.deepEqual(await placement(),[false,'Right','Bottom',false,0])
  await run('undo()')
  assert.deepEqual(await placement(),[true,'Top','Right',true,.5])
  assert.deepEqual(errors,[])
  console.log('Bath picker, roomless plan previews, placement, undo, 3D preview and fixture meshes passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
