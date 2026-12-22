// Run with node tests/cabinets.cjs. Exercise the app's geometry helpers without WebGL.
const assert = require('node:assert/strict')
const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8')
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a)
  assert.ok(a >= 0 && b > a, start)
  return html.slice(a, b)
}
const model = {cabStyle: {hw: 'knob'}}
const {cuStyle, cuHardware, cabTiles, cuProfile} = Function('M', 'CGRP',
  section('const CABSTY=', 'function cuMetal(') +
  section('const cuUpperSplit=', 'function cabMods(') +
  section('function cuProfile(', 'function cuCrowns(') +
  'return {cuStyle,cuHardware,cabTiles,cuProfile}'
)(model, () => ({island: {hw: 'bar'}}))

assert.equal(cuStyle({grp:'island'}).doorHW, 'bar')
assert.equal(cuStyle({}).finish,'white')
assert.equal(cuStyle({grp:'island'}).finish,'whiteOak')
model.cabFinish='sage'
assert.equal(cuStyle({}).finish,'sage')
assert.equal(cuStyle({grp:'island'}).finish,'whiteOak')
model.interior={island:'kitchen'}
assert.equal(cuStyle({grp:'island'}).finish,'sage')
assert.equal(cuStyle({grp:'island',details:{finish:'ink'}}).finish,'ink')
assert.equal(cuStyle({}).drawerHW, 'knob')
model.cabStyle.drawerHW = 'pull'
const style = cuStyle({})
const drawer = {t:'drawer', a:0, b:2.5, y0:0, y1:1}
for (const drawerHW of ['pull','knob','bar']) {
  const s = {...style, drawerHW}
  for (const inches of [12,18,24,27,30,33,36,42]) {
    const w = inches/12
    const handles = cuHardware({...drawer,b:w},s,1)
    assert.deepEqual(handles.map(h=>h.x), inches<30?[w/2]:[w/4,w*.75])
    assert.ok(handles.every(h=>h.z===.5 && !h.vertical && (h.length===0)===(drawerHW==='knob')))
  }
}
assert.equal(cuHardware({...drawer,b:2.2,nominal:2.5},style,1).length,2)
assert.equal(cuHardware(drawer,cuStyle({details:{pairAt:36}}),1).length,1)
assert.equal(cuHardware({...drawer,t:'false'},style,1).length,0)
assert.equal(cuHardware(drawer,{...style,drawerHW:'none'},1).length,0)
assert.equal(cuHardware({...drawer,tall:1},style,1).length,1)
const [left,right] = cabTiles('cab',0,2.5,0,3,'upper').map(f=>cuHardware(f,style,-1)[0])
assert.ok(left.x>1 && right.x<1.5 && left.x<right.x && left.z<.5)
assert.equal(left.length,0)
assert.equal(cabTiles('glass',0,2.5,0,4,'upper').length,4)
for (const [kind,n] of [['two',2],['drawers',3],['four',4]])
  assert.equal(cabTiles(kind,0,2,0,3,'base').length,n)
for (const [kind,height] of [['crown',3.5],['cove',3.5],['step',3]]) {
  const profile = cuProfile(kind)
  assert.equal(profile.at(-1)[1],height)
  assert.ok(profile.flat().every(Number.isFinite))
}
assert.deepEqual(cuProfile('none'),[])
console.log('Cabinet checks passed')
