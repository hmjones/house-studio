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
const bar=page.locator('#ai')
 await bar.locator('.aib').click({timeout:4000})
 const request=async q=>{
  await bar.locator('input').fill(q)
  await bar.locator('input').press('Enter')
  await page.waitForFunction(()=>!HSAI.AI.busy)
 }
 const design=()=>page.evaluate(()=>HSAI.snapshotForAI())
 const initial=await design()
 assert.ok(initial.walls.every(w=>Number.isFinite(w.plate)))
 if(process.argv[2]){
  const sweep=initial.roofs.find(r=>r.connection==='swept'&&r.canSweep)
  const dormer=initial.dormers.sort((a,b)=>b.windowWidth-a.windowWidth)[0]
  const entry=initial.openings.find(p=>p.passage&&p.header&&p.shutters)
  const bearing=initial.roofs.find(r=>r.bearingOffsetsIn?.some(x=>x>0))
  const local=q=>page.evaluate(q=>HSAI.localRequest(q,HSAI.snapshotForAI()),q)
  assert.match((await local('What is the bearing offset on '+bearing.name+'?')).reply,/14/)
  assert.equal((await local('Set the widest dormer window head to 7 feet')).ops[0].id,dormer.id)
  assert.equal((await local('Make the shuttered passage round')).ops[0].id,entry.id)
  assert.ok(!(await local('Space all three dormers evenly')).ops)
  await request('Which roofs are swept?')
  assert.ok((await bar.innerText()).includes(sweep.name))
  const value=sweep.sweepPercent===60?55:60
  await request('Set '+sweep.name+' sweep to '+value+'%')
  const readRoof=async id=>(await design()).roofs.find(r=>r.id===id)
  assert.deepEqual(await readRoof(sweep.id),sweep)
  await bar.locator('[data-apply]').click()
  const edited=await readRoof(sweep.id)
  assert.equal(edited.sweepPercent,value)
  assert.equal(edited.joinedTo,sweep.joinedTo)
  await bar.locator('[data-undo]').click()
  assert.deepEqual(await readRoof(sweep.id),sweep)
  const apply=ops=>page.evaluate(ops=>HSAI.apply(ops),ops)
  const actual=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):null
  if(actual){
   for(const i of [0,4,5,6])assert.deepEqual(actual[i].ops,[])
   assert.ok((await apply(actual[1].ops)).changed)
   assert.equal((await readRoof(sweep.id)).sweepPercent,60)
   await run('undo()')
  }
  const change=async ops=>{
   const out=await apply(ops)
   assert.equal(out.changed,true,JSON.stringify(out))
   return design()
  }
  const dm=await change(actual?.[2].ops||[{op:'dormer',id:dormer.id,windowHead:7}])
  assert.equal(dm.dormers.find(d=>d.id===dormer.id).windowHead,7)
  await run('undo()')
  const arch=await change(actual?.[3].ops||[{op:'trim',id:entry.id,passage:'round'}])
  const updated=arch.openings.find(o=>o.id===entry.id)
  assert.equal(updated.header,undefined)
  assert.equal(updated.shutters,entry.shutters)
  assert.equal(updated.passage,'round')
  await run('undo()')
  await change([{op:'bearing',id:bearing.id,inches:12}])
  assert.ok((await readRoof(bearing.id)).bearingOffsetsIn.every(v=>v===12))
  await run('undo()')
  const bad=await apply([{op:'bearing',id:bearing.id,inches:12},{op:'dormer',id:dormer.id,windowHead:-1}])
  assert.equal(bad.changed,false)
  assert.deepEqual(await readRoof(bearing.id),bearing)
  await request('Set '+sweep.name+' sweep to '+value+'%')
  await run("M.name='Another revision'")
  await bar.locator('[data-apply]').click()
  assert.match(await bar.innerText(),/design changed/)
  assert.deepEqual(await readRoof(sweep.id),sweep)
  console.log('Tested',initial.dormers.length,'dormers,',initial.roofs.length,'roofs, arch, bearing, joins, undo and rollback')
 }
 await request('List the dormers')
 assert.equal(await bar.locator('[data-apply]').count(),0)
 // Exercise the cross-origin popup with a simulated signed-in Studio. The
 // local page never receives the account session and no live service is used.
 const context=page.context()
 await context.route('**/*',route=>{
  const url=new URL(route.request().url())
  if(url.origin!=='https://app.archrender.ai')return route.abort()
  if(url.pathname==='/studio/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')})
  if(url.pathname==='/studio/vendor/supabase.js')return route.fulfill({contentType:'text/javascript',body:`
   const user={id:'admin'}
   window.supabase={createClient:()=>({
    auth:{getSession:async()=>({data:{session:{user}}}),onAuthStateChange:fn=>window.logout=()=>fn('SIGNED_OUT')},
    from(table){if(table!=='user_roles')throw Error(table);return this},
    select(){return this},eq(){return this},maybeSingle:async()=>({data:{role:'admin'}}),
    functions:{invoke:async (fn,{body})=>{
     if(fn!=='studio-architect')throw Error(fn)
     if(body.check)return {data:{available:true}}
     window.received=body.messages
     return {data:{reply:'Proposed',ops:[{op:'set',name:'Relay preview'}]}}
    }}
   })}`})
  if(/^\/studio\/(?:vendor|src)\/[\w.-]+$/.test(url.pathname))return route.fulfill({path:url.pathname.slice(8)})
  return route.fulfill({status:204})
 })
 const popup=page.waitForEvent('popup')
 await bar.getByText('Connect Gemini',{exact:true}).click()
 const auth=await popup
 auth.setDefaultTimeout(5000)
 await auth.getByRole('button',{name:'Connect Gemini'}).click()
 await page.waitForFunction(()=>HSAI.AI.cloud)
 assert.equal(await run("!AR.on&&!AR.sb&&!CL.on"),true)
 await request('Preview a new name')
 assert.equal(await auth.evaluate(()=>received.length),2)
 assert.ok(await auth.evaluate(()=>received[1].content.includes('dormers')))
 assert.equal(await bar.locator('[data-apply]').count(),1)
 assert.notEqual(await run('M.name'),'Relay preview')
 await bar.locator('[data-cancel]').click()
 await auth.evaluate(()=>window.logout()).catch(()=>{})
 await page.waitForFunction(()=>!HSAI.AI.cloud)
 assert.equal(await bar.locator('[data-gemini]').innerText(),'Connect Gemini')
 await context.unroute('**/*')
 console.log('Local popup, session isolation, proposal review and disconnect passed')
 // Verify hosted proposals and rejection of unknown tools without contacting any service.
 await run(`AR.on=true;AR.ok=true;AR.sb={functions:{invoke:async (_,options)=>{
   if(options.body.check)return {data:{available:true}}
   window.archPrompt=options.body.messages.at(-1).content
   return {data:{reply:"Renamed the house.",ops:[{op:archPrompt.endsWith("invalid")?"bogus":"set",name:"Preview"}]}}
 }}}`)
 await bar.locator('input').press('Escape')
 await bar.locator('.aib').click()
 await request('Rename the design')
 assert.ok(await run("archPrompt.includes('dormers')&&M.name!=='Preview'"))
 assert.match(await bar.innerText(),/Nothing applied yet/)
 assert.doesNotMatch(await bar.innerText(),/Renamed the house/)
 await bar.locator('[data-cancel]').click()
 await request('invalid')
 assert.equal(await bar.locator('[data-apply]').count(),0)
 assert.match(await bar.innerText(),/unsupported tool/)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
