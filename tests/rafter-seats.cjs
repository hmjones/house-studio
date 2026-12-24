const assert=require('node:assert/strict')
const fs=require('node:fs')
globalThis.window=globalThis
require('../vendor/three.r187.min.js')
const {createRoofFraming:framing,rafterDeckRise}=Function(fs.readFileSync('src/roof-framing.js','utf8')+';return {createRoofFraming,rafterDeckRise}')()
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
  RPL:()=>10,plateOff:()=>-2,tailShared:()=>null,TDECK:.12})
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
console.log('Rafter seats passed for four orientations with default and explicit member sizes')
