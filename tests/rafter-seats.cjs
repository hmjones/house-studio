const assert=require('node:assert/strict')
const fs=require('node:fs')
globalThis.window=globalThis
require('../vendor/three.r187.min.js')
const {createRoofFraming:framing,rafterDeckRise,rafterTailCut}=Function(fs.readFileSync('src/roof-framing.js','utf8')+';return {createRoofFraming,rafterDeckRise,rafterTailCut}')()
const trimDeckCorner=Function(fs.readFileSync('src/wall-geometry.js','utf8')+';return trimDeckCorner')()
const close=(a,b)=>Math.abs(a-b)<1e-7

// Swept garage eave, including the 5 1/8 inches outside the stud pack.
// Inspect the actual triangulated member, on both sides of each axis.
for(const k of ['x0','x1','y0','y1'])for(const tsz of [undefined,'2x4','2x6','2x8']){
 const ax=k[0]==='x',sign=k[1]==='1'?1:-1
 const wall={a:{x:0,y:0},b:ax?{x:0,y:12}:{x:12,y:0}}
 const r=tsz?{tsz,tails:'ogee'}:{tails:'ogee'},m=7/36,v=sign*1.4635416666666667
 const depth=({'2x4':3.5,'2x6':5.5,'2x8':7.25})[tsz||'2x8']/12
 const seat=5.5/12
 const q={a:0,b:12,k,ax,v,m,ov:1,z:8+rafterDeckRise(depth,m,(17.125+5.5)/12,.12),o:ax?{x:sign,y:0}:{x:0,y:sign}}
 const {buildTails}=framing({M:{roofs:[r]},LVL:()=>[],elev:true,DORS:()=>[],
  eaveWalls:()=>({ws:[{w:wall}]}),dimensionFrame:()=>({outer:.4375/12,center:-2.3125/12}),
  eaveBearing:()=>8,tailShared:()=>null,TDECK:.12})
 const vertices=buildTails(r,{F:{x0:0,x1:12,y0:0,y1:12}},[],[q],[],.75)
 assert.ok(vertices.length&&vertices.every(Number.isFinite))
 const face=17.125/12,inside=face+5.5/12
 const has=(run,h)=>vertices.some((z,i)=>i%3===1&&close(h,z)&&
  close(run,sign*(v-vertices[i+(ax?-1:1)])))
 assert.ok(has(face,8)&&has(face+seat,8),'horizontal bearing')
 assert.ok(has(face,8-m*seat),'heel')
 assert.ok(vertices.every((z,i)=>i%3!==1||z<=q.z-.12+m*sign*(v-vertices[i+(ax?-1:1)])+1e-7),'no backing above the rafters')
 assert.ok(has(inside,8),'full garage plate')
 assert.ok(has(0,8+depth*Math.hypot(1,m)-m*(face+seat)),'tail height')
}
// A 14:12 roof has a natural ogee length greater than its 12" overhang.
// Check the actual tips of common and jack rafters, including a shorter bay.
for(const ov of [.5,1,1.5])for(const elev of [true,false]){
 const m=14/12,depth=7.25/12,plumb=depth*Math.hypot(1,m),r={tails:'ogee'}
 const wall={a:{x:0,y:0},b:{x:10,y:0}},run=ov+1.125/12,seat=5.5/12
 const z=10+rafterDeckRise(depth,m,run+seat,.12),tip=z-.12
 const q={a:-ov,b:10+ov,k:'y0',ax:false,v:-run,m,ov,z,o:{x:0,y:-1}}
 const {buildTails}=framing({M:{roofs:[r]},LVL:()=>[],elev,DORS:()=>[],
  eaveWalls:()=>({ws:[{w:wall}]}),dimensionFrame:()=>({outer:0,center:-seat/2}),
  eaveBearing:()=>10,tailShared:()=>null,tailSplit:()=>({out:[]}),TDECK:.12})
 const vertices=buildTails(r,{F:{x0:0,x1:10,y0:0,y1:8}},[],[q],[],.75)
 const tips=new Set()
 for(let i=0;i<vertices.length;i+=3){
  const x=vertices[i],h=vertices[i+1],y=vertices[i+2]
  if(close(y,-run)&&h<tip-1e-6){
   assert.ok(close(h,tip-.3*plumb),'ogee tip retained even at hip')
   tips.add(x)
  }
 }
 assert.ok(tips.has(0)&&tips.has(10)&&tips.size>4)
 // Jack rafters and frieze ends must stay under both adjoining hips,
 // including a shallow return that cuts across most of the jack.
 const B={F:{x0:0,x1:10,y0:0,y1:8},E:{x0:q.a,x1:q.b},
  hipEaves:{y0:{p:m},x0:{p:6/12},x1:{p:8/12}}}
 const mixed=buildTails(r,B,[],[q],[],.75)
 assert.ok(mixed.length>0)
 for(let i=0;i<mixed.length;i+=3){
  const x=mixed[i],h=mixed[i+1],y=mixed[i+2]
  const rise=Math.min((x-q.a)*6/12,(q.b-x)*8/12,(y-q.v)*m)
  assert.ok(h<=tip+rise+1e-6,'framing passes through the hip')
 }
 // A porch can cut away either end of an eave well before the hip.
 // The frieze stops at that cut, level and clear of the windows below.
 for(const cut of [{a:5},{b:5},{a:3,b:7}]){
  const span={...q,...cut},v=buildTails(r,B,[],[span],[],.75)
  const ends=new Set()
  for(let i=0;i<v.length;i+=3){
   const x=v[i],h=v[i+1],y=v[i+2]
   assert.ok(h>=tip-plumb-1e-6,'roof trim drops below the eave at a porch cut')
   assert.ok(x>=span.a-1e-6&&x<=span.b+1e-6,'frieze crosses a cut in the eave')
   if(close(y,q.v+ov)&&close(h,tip+m*ov))ends.add(x)
  }
  for(const x of Object.values(cut))assert.ok(ends.has(x),'frieze reaches the cut without a false hip')
 }
 const top=o=>tip-m*o
 for(const tails of ['ogee','angled','square','plumb','round']){
  const cut=rafterTailCut({tails},elev,m,tip,plumb,top,ov)
  assert.ok(cut.every(([x,h])=>x<=0&&x>-ov&&h<=top(x)&&h>=top(x)-plumb-1e-7))
  const [x,h]=cut.at(-1)
  assert.ok(close(h,top(x)-plumb),'end rejoins full-depth underside')
 }
}

// A shed dormer sits inside the footprint of a room on the floor below.
// Its eave should only lose tails where the host slope actually reaches it.
for(const elev of [true,false]){
 const roof={id:'host',x0:-5,x1:10,y0:-5,y1:10},dm={id:'d',tails:'ogee'}
 const room={x:-2,y:-2,w:8,h:8},F={x0:0,x1:4,y0:0,y1:5}
 const q={a:-1/3,b:4+1/3,k:'y0',ax:false,v:-.75,m:4/12,ov:.75,z:18,o:{x:0,y:-1}}
 const {buildTails}=framing({M:{roofs:[roof],wallH:10},curLv:0,elev,DORS:()=>[dm],
  LVL:()=>[{}],lvZ:()=>0,levelArr:(_,k)=>k==='rooms'?[room]:[],
  roofFaceAt:x=>({h:x>3?18:12}),tailShared:()=>null,tailSplit:()=>({out:[]}),TDECK:.12})
 const tips=dormer=>{
  const v=buildTails(dm,{F,dormer},[],[q],[],.525),edges=new Set()
  for(let i=0;i<v.length;i+=3)if(close(v[i+2],q.v)&&v[i+1]<q.z-.12-1e-6)edges.add(v[i])
  return edges.size/2
 }
 assert.equal(tips(true),3,'three visible tails and one buried in the host roof')
 assert.equal(tips(false),0,'ordinary eaves inside the room stay hidden')
}

// The deck trims only the last inch of a long veneer return. Both the
// wall and its cap must break at that point and keep the brick UVs.
for(const axis of ['x','y'])for(const sign of [-1,1]){
 const cap={axis,sign,v:0,outer:0,atFrame:10.25,m:1,a:0,b:1,max:.5}
 const point=(x,h,z)=>axis==='x'?[sign*x,h,z]:[z,h,sign*x]
 const lo=point(-4,10,0),hi=point(.375,10,0),hit=point(.25,10,0)
 const face=[lo,hi,point(.375,0,0),lo,point(.375,0,0),point(-4,0,0)]
 const uv=face.flatMap(p=>[sign*p[axis==='x'?0:2],p[1]])
 const result=trimDeckCorner(face.flat(),uv,cap,0)
 const has=(v,p)=>v.some((_,i)=>i%3===0&&p.every((n,j)=>close(v[i+j],n)))
 assert.ok(has(result.vertices,hit)&&has(result.vertices,lo))
 assert.equal(result.uv.length,result.vertices.length/3*2)
 for(let i=0;i<result.vertices.length;i+=3){
  const x=sign*result.vertices[i+(axis==='x'?0:2)],h=result.vertices[i+1]
  assert.ok(h<=Math.min(10,10.25-x)+1e-7)
  assert.ok(close(result.uv[i/3*2],x)&&close(result.uv[i/3*2+1],h))
 }
 const top=trimDeckCorner([...lo,...hi,...point(.375,10,.3)],null,cap,0)
 assert.ok(has(top.vertices,hit)&&has(top.vertices,point(.375,9.875,0)))
}
console.log('Rafter seats, short decorative tails and mitered gable returns passed')
