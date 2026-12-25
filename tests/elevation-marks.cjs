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
   oppositeRoofSide:()=> 'x1',lvZ:()=>0,eaveBearing:r=>r.id==='wing'?8:10,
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
 // A manual upper dimension outside the normal crop sets the rail, even
 // if the world origin is offset from the centre of the projection.
 const layout=await run(`(()=>{
  const R={box:{u0:-10,u1:10},byTag:{a:[0,4,4,-1]},tags:{a:{kind:'opening',id:'a'}},pick:()=>null};
  const d={R,cy:5,lo:-2,top:22,hw:13,off:3,rv:{x:1,z:0}};
  const M={enotes:[{view:'front',k:'dim',o:'v',pts:[[19,11],[19,19],[23,14]]}],
    sheets:[{no:'A9',views:[{k:'sec:z'},{k:'sec:a'}]}]};
  const ctx={drawingOptions:()=>({heightDims:true,levels:true,detailNotes:true}),esc,fmtF,M,secDir,secTag,isExtW,
   planLevels:()=>[{z:0,h:10},{z:11,h:8}],
   levelArr:(i,k)=>i===1&&k==='rooms'?[{id:'bonus'}]:i===0&&k==='openings'?[{id:'a',sill:2,h:7}]:[],
   SECS:()=>[{id:'a',name:'Section A',a:{x:1,y:5},b:{x:1,y:-5}}]};
  const doc=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const marks=exteriorElevationMarks('front',d,ctx);
  doc.innerHTML=marks.raw;
  const group=k=>doc.querySelector('[data-auto-mark="Height dimension|'+k+'|0"]');
  const ref=()=>Array.from(doc.querySelectorAll('[data-kind="Section reference"] text'),t=>t.textContent);
  const result={end:d.hw+marks.extra,rail:group('MAIN PLATE').firstElementChild.getAttribute('d'),
   duplicate:!!group('CEILING'),head:group('HEAD HT.').querySelector('g').getAttribute('transform'),ref:ref()};
  M.sheets=[];doc.innerHTML=exteriorElevationMarks('front',d,ctx).raw;
  return {...result,unplaced:ref()}
 })()`)
 assert.ok(layout.end>20)
 assert.match(layout.rail,/^M20 /)
 assert.equal(layout.duplicate,false)
 assert.match(layout.head,/translate\(11\.45 /)
 assert.deepEqual(layout.ref,['2','A9'])
 assert.deepEqual(layout.unplaced,['A'])
 // Moving a section between detail numbers changes the callout. Adding
 // an unrelated view after it doesn't require a fresh projection.
 const refs=await run(`(()=>{
  const saved=M.sheets;
  try{
   const s={no:'A9',views:[{k:'sec:a'}]};
   M.sheets=[s];
   const key=()=>sectionSheetKey('left'),old=key();
   s.views.push({k:'rear'});
   const same=old===key();
   s.views.reverse();
   const moved=key();
   s.no='A10';
   return [same,old!==moved,moved!==key()]
  }finally{M.sheets=saved}
 })()`)
 assert.deepEqual(refs,[true,true,true])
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
 const details=await run(`(()=>{
  elevLeave();M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-10,-8,20,16,'Living');
  M.fdn={type:'crawl',face:'brick',ffh:2.5};
  for(const w of M.walls)w.type='wt-lap';
  ensureTypes();addOpening('window',0,8,4,{h:5,sill:2.5,shut:'louvered'});changed();
  const o=M.openings[0],side=captureElev('right',.25);
  // Compare actual mortar elevations in model coordinates.
  const hatch=(d,x,z0,z1)=>{
   const h=d.R.lines[1],hits=[];
   for(let i=0;i<h.length;i+=4){
    const z=h[i+1]+d.cy;
    if(Math.abs(h[i+1]-h[i+3])<.001&&z>z0&&z<z1&&Math.min(h[i],h[i+2])+d.off<=x&&Math.max(h[i],h[i+2])+d.off>=x)hits.push(+z.toFixed(3))
   }
   return hits
  };
  // Looking along a shuttered wall, keep the projection of the sill
  // but omit the stack of sash, hinge and louver outlines.
  const tag=Object.keys(side.R.byTag).find(k=>side.R.tags[k].id===o.id);
  const profile=side.R.byTag[tag],xs=profile.filter((_,i)=>i%2===0);
  const depth=Math.max(...xs)-Math.min(...xs);
  const left=side.R.box.u0+side.off;
  for(const w of M.walls)w.type='wt-brick';
  o.shut='none';ensureTypes();changed();
  const front=captureElev('front',.25);
  // With the garage slab at grade its bottom is below the drawing.
  Object.assign(M.rooms[0],{floorType:'slab',slabOffset:-2.5});changed();
  const garage=captureElev('front',.25);
  return {count:profile.length/4,depth,
   edge:hatch(side,left+.12,-2.4,-.5),face:hatch(side,left+1,-2.4,-.5),
   wall:hatch(front,3,3,7),jamb:hatch(front,2.12,3,7),glass:hatch(front,0,3,7),
   lo:garage.lo,min:Math.min(...Object.values(garage.R.lines).flat().filter((_,i)=>i%2))+garage.cy,
   below:garage.R.pick(0,garage.lo-garage.cy-.1)}
 })()`)
 assert.ok(details.count>3&&details.count<40)
 assert.ok(Math.abs(details.depth-.3)<1e-5)
 assert.ok(details.face.length>=7&&details.wall.length>=16)
 assert.deepEqual(details.edge,details.face,'bond wraps the short foundation return')
 assert.deepEqual(details.jamb,details.wall,'brick reaches the jamb below the projecting header')
 assert.deepEqual(details.glass,[])
 assert.ok(Math.abs(details.lo-details.min)<1e-6)
 assert.equal(details.below,null)
 // Mix brick and lap siding, and start with an old roof footprint
 // two inches beyond the walls. Measure roof vertices and the actual
 // elevation ticks independently of the overhang fields.
 await run(`M=blankModel();curLv=0;sel=null;ensureTypes();setMode('plan');
  addRoom(-12,-8,24,16,'Living');
  for(const w of M.walls){
   w.type=w.a.y===w.b.y?'wt-brick':'wt-lap';
   w.t=wtThick(WT(w.type))
  }
  const x=12+wtThick(WT('wt-lap'))/2+2/12,y=8+wtThick(WT('wt-brick'))/2+2/12;
  const r=addRoofRect(-x,-y,x,y,'gable');
  Object.assign(r,{pitch:8,ridge:'x',tails:'ogee',rov:0});
  changed();fit();sel={kind:'roof',id:r.id};changedSel()`)
 const edgeRuns=()=>run(`(()=>{
  const r=M.roofs[0],{faces,B}=roofFaces(r);
  const spans=axis=>faces.flat().map(v=>Math.abs(v[axis]));
  // 7 1/8 inch lap and 11 1/8 inch brick assemblies.
  const frame=[12+(7.125/2-1.125)/12,8+(11.125/2-5.125)/12];
  const result=[0,1].map(i=>+((Math.max(...spans(i))-frame[i])*12).toFixed(5));
  const labels={};
  for(const md of ['front','rear','left','right']){
   const d=captureElev(md,.25),doc=document.createElement('div');
   doc.innerHTML=d.marks.raw;
   labels[md]=[...doc.querySelectorAll('[data-overhang]')].map(node=>{
    const [x0,x1]=[...node.querySelector('path').getAttribute('d').matchAll(/M([^ ]+) /g)].map(m=>+m[1]);
    const i=node.dataset.side[0]==='x'?0:1;
    if(Math.abs(Math.abs(x0+d.off)-frame[i])>.0001||Math.abs(Math.abs(x1+d.off)-Math.max(...spans(i)))>.0001)
     throw Error(md+' overhang witness lines miss the framing or roof edge');
    return node.textContent
   })
  }
  return {result,labels,peak:+B.yr.toFixed(5)}
 })()`)
 const edit=async(id,v)=>{
  const tab=page.locator('#insp .prop-tabs button',{hasText:'Details'})
  if(await tab.getAttribute('aria-pressed')!=='true')await tab.click()
  await page.locator('#'+id+' .sxb').click()
  await page.locator('#'+id+' [data-v="'+v+'"]').click()
 }
 const original=await edgeRuns()
 assert.deepEqual(original.result,[2.625,12])
 assert.deepEqual(original.labels,{front:[],rear:[],left:['1\'-0"','1\'-0"'],right:['1\'-0"','1\'-0"']})
 await edit('rov',1.5)
 await edit('rrov',.5)
 const revised=await edgeRuns()
 assert.deepEqual(revised.result,[6,18])
 assert.equal(revised.peak,original.peak)
 const rake=['0\'-6"','0\'-6"'],eave=['1\'-6"','1\'-6"']
 assert.deepEqual(revised.labels,{front:rake,rear:rake,left:eave,right:eave})
 await run('undo();undo()')
 assert.deepEqual(await edgeRuns(),original)
 // The overhang control is a reference. On a mixed hip the dimensions
 // must agree with each finished roof corner and both framing witnesses.
 await run(`(()=>{
  const r=M.roofs[0];
  Object.assign(r,{type:'hip',pitch:6,sp:{x0:8,x1:12}});
  delete r.ends;changed();sel={kind:'roof',id:r.id};changedSel()
 })()`)
 const checkHip=()=>run(`(()=>{
  const r=M.roofs[0],{B,faces}=roofFaces(r),runs=eaveRuns(r);
  if(runs.length!==4||runs.some(q=>Math.abs(q.z-runs[0].z)>1e-6))throw Error('Uneven hip');
  const result={};
  for(const md of ['front','rear','left','right']){
   const d=captureElev(md,.25),doc=document.createElement('div');
   doc.innerHTML=d.marks.raw;
   const nodes=[...doc.querySelectorAll('[data-overhang]')];
   if(nodes.length!==2)throw Error(md+' expected two overhangs, got '+nodes.length);
   for(const n of nodes){
    const s=n.dataset.side,sign=s[1]==='1'?1:-1,i=s[0]==='x'?0:1;
    const u=i?d.rv.z:d.rv.x;
    const frame=sign*(i?8+.4375/12:12+2.4375/12);
    const edge=sign*Math.max(...faces.flat().map(p=>p[i]*sign));
    const run=sign*(edge-frame);
    const [a,b]=[...n.querySelector('path').getAttribute('d').matchAll(/M([^ ]+) /g)].map(m=>(+m[1]+d.off)/u);
    if(Math.abs(a-frame)>.0001||Math.abs(b-edge)>.0001||n.textContent!==fmtF(run)||
      Math.abs(+n.dataset.run-run)>1e-6)throw Error(md+' '+s+' incorrect mixed hip dimension');
    result[s]=[run*12,eaveBearing(r,s,B)]
   }
  }
  return result
 })()`)
 const hip=await checkHip()
 assert.ok(hip.x1[0]<hip.x0[0]&&hip.x0[0]<12&&Math.abs(hip.y0[0]-12)<1e-6)
 assert.ok(Object.values(hip).every(([,z])=>Math.abs(z-hip.x1[1])<1e-6))
 await edit('hipEaveMode','equal')
 const equal=await checkHip()
 assert.ok(Object.values(equal).every(([run])=>Math.abs(run-12)<1e-6))
 assert.ok(equal.x1[1]>equal.x0[1]&&equal.x0[1]>equal.y0[1])
 await run('undo()')
 assert.deepEqual(await checkHip(),hip)
 // Dormer dimensions must reach the actual roof corners, even when
 // the front and cheeks have different layers over their framing.
 await run(`M=blankModel();curLv=0;sel=null;ensureTypes();addRoom(-17,-17,34,34,'Living');
  const host=addRoofRect(-17.297,-17.297,17.297,17.297,'gable');
  Object.assign(host,{ridge:'x',pitch:12});
  M.dormers=[{id:'testDormer',roof:host.id,x:2,y:14,w:3,h:4.5,type:'shed',pitch:4,
   tails:'ogee',swt:'wt-lap4',fwt:'wt-brick'}];changed();fit()`)
 const dormerRuns=opts=>run(`(()=>{
  const dm=Object.assign(DORS()[0],${JSON.stringify(opts)});changed();
  const g=dormerGeo(dm),vertices=g.faces.flat();
  const frame={x0:dm.x-g.W/2+1.125/12,x1:dm.x+g.W/2-1.125/12,y1:dm.y-5.125/12};
  const edge={x0:Math.min(...vertices.map(p=>p[0])),x1:Math.max(...vertices.map(p=>p[0])),y1:Math.max(...vertices.map(p=>p[1]))};
  // Project the actual low roof edge back to the inside of the studs.
  // The front is 2x6 with brick and the cheeks are 2x4 with lap siding.
  const plateAt=side=>{
   if(dm.tails==='none')return g.zt-g.th*.7*(dm.type==='shed'?1:Math.hypot(1,g.pd))-.01;
   const k=dm.type==='shed'?'y1':dm.type==='gable'?'x1':side;
   const i=k==='y1'?1:0,inside=frame[k]+(k==='x0'?1:-1)*(i?5.5:3.5)/12;
   // A hip's corner can follow the other slope past the level eave.
   const tip=g.faces.flatMap(f=>f.filter((p,j)=>{
    const q=f[(j+1)%f.length];
    return Math.abs(p[i]-edge[k])<.0001&&Math.abs(p[i]-q[i])<.0001&&Math.abs(p[2]-q[2])<.0001
   }))[0]?.[2];
   const depth=({'2x4':3.5,'2x6':5.5,'2x8':7.25}[dm.tsz]||7.25)/12;
   return tip+Math.abs(edge[k]-inside)*g.pd-TDECK-depth*Math.hypot(1,g.pd)
  };
  if(dm.tails!=='none'){
   build3dMain();R3.group.updateMatrixWorld(true);
   const k=dm.type==='gable'?'x1':'y1',plate=plateAt(k),along=k==='x1'?'x':'z';
   const inside=frame[k]-(k==='x1'?3.5:5.5)/12;
   let seated=false;
   R3.group.traverse(o=>{
    if(!o.isMesh||o.userData.tag?.dm!==dm.id||o.userData.tag.kind!=='dormer'||seated)return;
    const a=o.geometry.attributes.position,idx=o.geometry.index;
    for(let j=0;j<(idx?.count||a.count);j+=3){
     const tri=[j,j+1,j+2].map(i=>new THREE.Vector3().fromBufferAttribute(a,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld));
     if(tri.some(v=>Math.abs(v.y-plate)>.00001))continue;
     const xs=tri.map(v=>v[along]);
     if(Math.abs(Math.min(...xs)-inside)<.00001&&Math.abs(Math.max(...xs)-frame[k])<.00001){seated=true;break}
    }
   });
   if(!seated)throw Error(dm.type+' dormer missing a full horizontal seat on the plate')
  }
  const labels={};
  for(const view of ['front','rear','left','right']){
   const d=captureElev(view,.25),doc=document.createElement('div');
   doc.innerHTML=d.marks.raw;
   // Check the actual stud faces and plate, including flush dormers
   // with no overhang dimensions to anchor the dashed lines.
   const ends=[...doc.querySelectorAll('[data-bearing="testDormer"]')];
   const sides={front:'x0,x1',rear:'',left:'y1',right:'y1'};
   if(ends.map(n=>n.dataset.side).sort().join()!==sides[view])
    throw Error(dm.type+' '+view+' dormer framing ends: '+ends.map(n=>n.dataset.side));
   for(const n of ends){
    const s=n.dataset.side,profile=s==='y1',u=profile?d.rv.z:d.rv.x;
    const plate=plateAt(s);
    if(!Number.isFinite(plate)||Math.abs(+n.dataset.plate-plate)>.0001)
     throw Error(dm.type+' '+view+' dormer plate expected '+plate+', got '+n.dataset.plate);
    const paths=[...n.querySelectorAll('path[stroke-dasharray]')];
    if(paths.length!==4||n.closest('[data-auto-mark]')?.dataset.kind!=='Framing')
     throw Error('Expected editable dashed dormer framing');
    const [outer,inner]=paths.slice(0,2).map(p=>{
     const [x,z]=p.getAttribute('d').slice(1).split('V')[0].split(' ').map(Number);
     if(!(Math.abs(z+plate)<.0001))throw Error('Dormer studs miss the top plate');
     return (x+d.off)/u
    });
    const depth=(s==='x0'?-1:1)*(profile?5.5:3.5)/12;
    if(!(Math.abs(outer-frame[s])<.0001&&Math.abs(outer-inner-depth)<.0001))
     throw Error('Dormer stud lines miss the framing faces')
   }
   labels[view]=[...doc.querySelectorAll('[data-overhang="testDormer"]')].map(n=>{
    const side=n.dataset.side,u=side[0]==='x'?d.rv.x:d.rv.z;
    const [a,b]=[...n.querySelector('path').getAttribute('d').matchAll(/M([^ ]+) /g)].map(m=>(+m[1]+d.off)/u);
    if(!(Math.abs(a-frame[side])<.0001&&Math.abs(b-edge[side])<.0001))
     throw Error(view+' dormer witness lines miss framing or roof');
    return n.textContent
   })
  }
  return labels
 })()`)
 const runs=(side,front)=>({front:[side,side],rear:[],left:[front],right:[front]})
 assert.deepEqual(await dormerRuns({}),runs(`0'-4"`,`0'-9"`))
 assert.deepEqual(await dormerRuns({type:'gable',pitch:10,ovs:.5,ovf:1,tsz:'2x6'}),runs(`0'-6"`,`1'-0"`))
 assert.deepEqual(await dormerRuns({type:'hip',pitch:3,tsz:'2x4'}),runs(`0'-6"`,`1'-0"`))
 assert.deepEqual(await dormerRuns({type:'hip',pitch:10,tails:'none'}),runs(`0'-6"`,`1'-0"`))
 assert.deepEqual(await dormerRuns({ovf:0,ovs:0}),{front:[],rear:[],left:[],right:[]})
 assert.deepEqual(await run(`(()=>{
  const opts=M.viewSettings||={};
  const marks=(plateLines,overhangs)=>{
   opts.front={plateLines,overhangs};
   const svg=vpDraw('front',.25).inner;
   return [svg.includes('data-bearing="testDormer"'),svg.includes('data-overhang="testDormer"')]
  };
  Object.assign(DORS()[0],{ovf:1,ovs:.5});changed();
  return [marks(true,false),marks(false,true)]
 })()`),[[true,false],[false,true]])
 assert.deepEqual(errors,[])
 console.log('Elevation canvas, sheet and visibility checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
