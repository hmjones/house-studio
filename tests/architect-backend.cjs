// Run in Node 24. Exercise the Edge handler without a network or real credentials.
const assert=require('node:assert/strict')
let handler,role='user',calls=0
global.Deno={
 env:{get:name=>name==='SUPABASE_URL'?'https://example.test':'local-test'},
 serve:fn=>{handler=fn}
}
global.fetch=async(url,options)=>{
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'test'})
 if(url.includes('/rest/v1/user_roles?')){
  assert.equal(options.headers.authorization,'Bearer test')
  assert.match(url,/role=eq.admin&user_id=eq.test/)
  return Response.json(role==='admin'?[{role}]:[])
 }
 assert.ok(url.startsWith('https://generativelanguage.googleapis.com/'))
 assert.equal(options.headers.authorization,undefined)
 assert.equal(JSON.parse(options.body).contents.at(-1).parts[0].text,'Request')
 calls++
 return Response.json({candidates:[{content:{parts:[{text:'{"reply":"Review","ops":[]}' }]}}]})
}
require('../supabase/functions/studio-architect/index.ts')
const send=(data,authorization='Bearer test')=>handler(new Request('https://example.test',{
 method:'POST',headers:{authorization},body:JSON.stringify(data)
}))
;(async()=>{
 const prompt={messages:[{role:'user',content:'Rules'},{role:'user',content:'Request'}]}
 assert.equal((await send(prompt,'')).status,403)
 assert.equal((await send(prompt)).status,403)
 role='admin'
 assert.equal((await send({messages:[]})).status,400)
 assert.equal((await send({check:true})).status,200)
 assert.equal(calls,0)
 assert.deepEqual(await (await send(prompt)).json(),{reply:'Review',ops:[]})
 assert.equal(calls,1)
 console.log('AI Architect handler checks passed (mock auth and model)')
})()
