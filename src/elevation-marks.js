// Coordinates are horizontal projection in feet and negative world height.
// Use the same visible surfaces and the same marks on canvas and paper.
function exteriorElevationMarks(md,d,{drawingOptions,esc,fmtF,fmtIn,planLevels,levelArr,isExtW,M,RF,roofPlanes,exRoof,exWallType,WT,DM,dormerGeo,dormerCeiling,dormerLevel,lvZ,SECS,secTag,porchStep,eaveWalls,wallPlate,dimensionFrame,eaveBearing,roofFaces,oppositeRoofSide,secDir,porchPosts,ppostId}){
 const opt=drawingOptions(md),{R,cy,lo,top,hw}=d,ink='#161718',blue='#2159cf';
 const left=R.box.u0,right=R.box.u1;
 const marks=[],occupied=[],levels=[],walls=new Map(),openings=new Map();
 // Keep the original drawing available for resets and model updates.
 const counts=new Map();
 function begin(kind,source){
  const key=kind+'|'+source,i=counts.get(key)||0;
  counts.set(key,i+1);
  marks.push(`<g data-auto-mark="${esc(key+'|'+i)}" data-kind="${kind}">`)
 }
 const close=()=>marks.push('</g>');
 const path=(p,width=.045,color=ink,attrs='')=>marks.push(`<path d="${p}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`);
 const text=(x,y,s,size=.5,anchor='middle',color=ink,attrs='')=>marks.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" text-anchor="${anchor}" fill="${color}" stroke="white" stroke-width=".14" paint-order="stroke" ${attrs}>${esc(String(s))}</text>`);
 const free=(x,y,w,h)=>occupied.every(b=>Math.abs(x-b.x)>(w+b.w)/2+.22||Math.abs(y-b.y)>(h+b.h)/2+.18);
 const reserve=(x,y,w,h)=>occupied.push({x,y,w,h});
 const tick=(x,y)=>path(`M${x-.135} ${y+.135}l.27 -.27`,.075);
 function vertical(x,z0,z1,label='',from=x-.38,id=label||'foundation',witness=null){
  if(!Number.isFinite(z1-z0)||z1-z0<.05)return;
  begin('Height dimension',id);
  const y=-(z0+z1)/2;
  const past=x+(from>x?-.28:.28);
  if(witness!=null)path(`M${from} ${-z1}H${witness}`,.026,'#71747a','stroke-dasharray=".42 .22"');
  path(`M${x} ${-z0+.2}V${-z1-.2}M${from} ${-z0}H${past}M${from} ${-z1}H${past}`,.037);
  tick(x,-z0);tick(x,-z1);
  if(z1-z0<2){
   path(`M${x} ${y}h-.32l-.32 1.12v.24`,.032);
   text(x-.5,y+1.55,fmtF(z1-z0),.405,'end',ink,`transform="rotate(-90 ${x-.5} ${y+1.55})"`);
  }else{
   marks.push(`<g transform="translate(${x} ${y}) rotate(-90)">`);
   text(0,-.16,fmtF(z1-z0),.43);
   if(label)text(0,.49,label,.405);
   marks.push('</g>')
  }
  close();
 }
 planLevels().forEach((l,i)=>{
  const z=l.z||0,ws=levelArr(i,'walls');
  for(const w of ws)walls.set(w.id,w);
  for(const o of levelArr(i,'openings'))openings.set(o.id,{o,z});
  if(i&&!ws.length&&!levelArr(i,'rooms').length)return;
  const floor=['FIRST','SECOND','THIRD','FOURTH'][i];
  levels.push([z,floor?floor+' FLOOR':l.name.toUpperCase()]);
  const plate=i===0?'MAIN PLATE':ws.some(isExtW)?(i===1?'UPPER PLATE':l.name.toUpperCase()+' PLATE'):'CEILING';
  levels.push([z+(l.h||M.wallH),plate])
 });
 const datums=levels.filter(([z])=>z>=lo&&z<=top).sort((a,b)=>a[0]-b[0]).filter(([z],i,a)=>!i||z-a[i-1][0]>.02);
 // Keep the storey string on one rail. A matching hand-drawn dimension
 // stays editable and determines the rail if it is already in the margin.
 const manual=(M.enotes||[]).filter(n=>n.view===md&&n.k==='dim'&&n.o==='v'&&n.pts?.length>=3);
 const matches=(n,a,b)=>Math.abs(Math.min(n.pts[0][1],n.pts[1][1])-a)<.01&&Math.abs(Math.max(n.pts[0][1],n.pts[1][1])-b)<.01;
 const aligned=manual.find(n=>n.pts[2][0]-d.off>right+5.5&&datums.some(([z],i)=>i&&matches(n,datums[i-1][0],z)));
 const rail=opt.heightDims&&aligned?aligned.pts[2][0]-d.off:right+6.65,end=rail+1.15;
 const headRail=right+1.45;
 const extent=Math.max(hw,opt.levels?end+1.3:opt.heightDims?rail+.75:hw,...manual.map(n=>n.pts[2][0]-d.off+.75));
 for(const n of manual){
  const [a,b,c]=n.pts;
  reserve(c[0]-d.off,-(a[1]+b[1])/2,1,Math.abs(a[1]-b[1]))
 }
 for(const [i,[z,name]] of datums.entries()){
  const y=-z;
  if(opt.levels){
   begin('Level',name);
   const dy=i&&z-datums[i-1][0]<1.3?-(1.3-z+datums[i-1][0]):0;
   path(`M${left-1.75} ${y}H${rail-.8}`,.03,'#56595e','stroke-dasharray="2 .35 .38 .35"');
   path(`M${rail-.8} ${y}H${rail+.22}L${end-.38} ${y+dy}H${end}`,.032);
   text(rail-.92,y-.2,name,.445,'end');
   marks.push(`<g transform="translate(${end+.44} ${y+dy})"><circle r=".44" fill="#fff" stroke="${blue}" stroke-width=".035"/><path fill="${blue}" d="M0 0V-.44A.44 .44 0 0 1 .44 0ZM0 0V.44A.44 .44 0 0 1 -.44 0Z"/></g>`);
   close();
  }
  if(opt.heightDims&&i){
   const base=datums[i-1][0];
   if(!manual.some(n=>matches(n,base,z)))vertical(rail,base,z,'',rail-.38,name)
  }
 }
 if(opt.heightDims&&lo<-.1&&!manual.some(n=>matches(n,lo,0)))vertical(rail,lo,0,'',rail-.45);
 if(opt.heightDims||opt.levels)reserve((rail+right+2.3)/2,-(top+lo)/2,rail-right-2.3,top-lo);
 const visible=new Map();
 for(const key in R.byTag){
  const t=R.tags[key],a=R.byTag[key];
  if(!t||!a.length)continue;
  const id=t.kind+':'+t.id;
  let b=visible.get(id);
  if(!b)visible.set(id,b={t,x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,edges:[]});
  for(let i=0;i<a.length;i+=4){
   const x=a[i],y=-a[i+1]-cy,u=a[i+2],v=-a[i+3]-cy;
   b.x0=Math.min(b.x0,x,u);b.x1=Math.max(b.x1,x,u);b.y0=Math.min(b.y0,y,v);b.y1=Math.max(b.y1,y,v);
   if((t.kind==='roof'||t.kind==='dormer')&&Math.abs(x-u)>1.15&&Math.abs(y-v)>.3)b.edges.push([x,y,u,v])
  }
 }
 const spans=[...visible.values()].sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0));
 for(const b of spans)if(['light','opening','dwin','gvent','ppost','post','chim'].includes(b.t.kind))
  reserve((b.x0+b.x1)/2,(b.y0+b.y1)/2,b.x1-b.x0,b.y1-b.y0);
 const pick=(x,y)=>R.pick(x,-y-cy);
 // Check the whole label, including the space between its end points.
 const continuous=(x,y,w,h,id=pick(x,y)?.id)=>{
  for(const i of [-.5,0,.5])for(const j of [-.5,0,.5])if(pick(x+i*w,y+j*h)?.id!==id)return false;
  return true
 };
 if(opt.heightDims){
  const heads=new Map();
  for(const b of spans){
   if(b.t.kind!=='opening'||b.x1-b.x0<1)continue;
   const entry=openings.get(b.t.id);if(!entry)continue;
   const {o,z}=entry,h=(o.sill||0)+o.h;
   if(z!==0||h<3||o.style==='round'||h>datums[1]?.[0]||Math.abs(b.y0+h)>1)continue;
   const base=Math.min(0,o.sill||0),key=base+'|'+h;
   const group=heads.get(key)||{base,h,count:0,x:b.x0,end:b.x1};
   group.count++;group.x=Math.min(group.x,b.x0);group.end=Math.max(group.end,b.x1);heads.set(key,group)
  }
  const sorted=[...heads.values()].sort((a,b)=>b.count-a.count||a.x-b.x);
  const head=sorted.find(g=>g.base===0);
  const garage=sorted.find(g=>g.base<0);
  const garageRight=garage&&(!head||garage.end+garage.x>=head.end+head.x);
  for(const g of [head,garage]){
   if(!g||manual.some(n=>matches(n,g.base,g.h)))continue;
   const rightSide=!garage||(g===garage?garageRight:!garageRight);
   const sign=rightSide?1:-1,x=rightSide?headRail:left-1.32;
   const edge=rightSide?right:left,near=rightSide?g.end:g.x;
   // Carry the head line lightly back to the nearest matching opening.
   vertical(x,g.base,g.h,g===garage?'GARAGE HEAD':'HEAD HT.',edge+sign*.28,undefined,near+sign*.08);
   reserve(x,-(g.h+g.base)/2,1.15,g.h-g.base+.45)
  }
 }
 const clearLevel=y=>!opt.levels||datums.every(([z])=>Math.abs(y+z)>.68);
 const facing=({front:'y1',rear:'y0',left:'x0',right:'x1'})[md];
 const roofs=[];
 for(const b of spans){
  if(b.t.kind!=='roof')continue;
  const r=RF(b.t.id);if(!r)continue;
  const base=roofFaces(r).B,extension=base.extension;
  // A shed bears at the low eave, not on the two rake edges.
  const planes=r.type==='shed'?[{s:oppositeRoofSide(r.high||'y0'),p:extension?.active?extension.end:r.pitch/12}]:roofPlanes(r,base);
  roofs.push({b,r,base,planes,extension})
 }
 // The overhang witness and the outside stud line share a datum. In
 // profile we see the window wall end on, face on we see both cheeks.
 const axis=facing[0]==='x'?'y':'x',u=axis==='x'?d.rv.x:d.rv.z,dormerEnds=[];
 if(opt.overhangs||opt.plateLines)for(const b of spans){
  if(b.t.kind!=='dormer')continue;
  const dm=DM(b.t.dm||b.t.id),G=dm&&dormerGeo(dm);
  if(!G?.E)continue;
  const profile=G.d[axis]!==0;
  if(!profile&&G.d[facing[0]]!==(facing[1]==='1'?1:-1))continue;
  for(const dir of profile?[G.d[axis]]:[-1,1]){
   const s=axis+(dir>0?'1':'0'),sign=dir*u;
   const outer=dm[axis]*u-d.off+sign*(profile?-G.insetF:G.W/2-G.insetS);
   dormerEnds.push({b,dm,G,profile,s,sign,outer})
  }
 }
 if(opt.overhangs){
  // Only dimension edges in profile. Use an actual visible roof endpoint
  // for the witness line and the structural layer for the other end.
  const placed=[],stacks=[];
  function visibleTip(b,edge,sign,at){
   if(!Number.isFinite(edge)||Math.abs(edge-(sign>0?b.x1:b.x0))>.16)return;
   let tip=Infinity;
   for(const key in R.byTag){
    const t=R.tags[key];
    if(t?.kind!==b.t.kind||t.id!==b.t.id)continue;
    const pts=R.byTag[key];
    for(let j=0;j<pts.length;j+=2){
     const z=pts[j+1]+cy;
     if(Math.abs(pts[j]-edge)<.08&&(at==null||Math.abs(z-at)<.08))tip=Math.min(tip,z)
    }
   }
   return tip
  }
  function dimension(id,s,frame,edge,tip,sign){
   const run=(edge-frame)*sign;
   if(!Number.isFinite(run)||run<.04)return;
   const q={id,s,frame,edge,tip,sign,run};
   const group=stacks.find(([p])=>p.sign===sign&&Math.abs(p.frame-frame)<.01&&Math.abs(p.tip-tip)<1.5);
   if(group)group.push(q);else stacks.push([q])
  }
  function place({id,s,frame,edge,tip,sign,run},longest){
   // Avoid stacking identical dimensions on neighboring projections.
   if(placed.some(p=>p.id!==id&&Math.abs(p.tip-tip)<1.5&&Math.abs(p.edge-edge)<
    (Math.abs(p.run-run)<.002?6:Math.abs(p.frame-frame)<.01?0:.2)))return;
   const label=fmtF(run),width=label.length*.223+.14,mid=(frame+edge)/2;
   const anchors=width<run-.16?[mid]:[edge+sign*(width/2+.23),frame-sign*(width/2+.23)];
   let pos;
   const peer=placed.find(p=>Math.abs(tip-p.tip)<.16);
   for(const delta of [peer&&-peer.y-tip,1.8,2.4,1.15,3.1,-1.2,-1.9,3.8]){
    if(!delta)continue;
    const y=-tip-delta;
    if(y< -top-.35||!clearLevel(y-.33)||!free(mid,y,run,.22))continue;
    for(const x of anchors){
     if(Math.abs(x)+width/2>hw-.1||!free(x,y-.36,width,.58))continue;
     const crossing=run<longest-.002&&(x-edge)*sign>0;
     const score=(crossing?5:0)+Math.abs(delta)*.28+(delta<0?1.5:0)+(peer&&Math.abs(y-peer.y)<.01?-1:0)
      +(continuous(x,y-.33,width,.59)?0:3)+(clearLevel(y)?0:1.5);
     if(!pos||score<pos.score)pos={x,y,score}
    }
   }
   if(!pos)return;
   const {x,y}=pos,dir=Math.sign(y+tip);
   const a=Math.min(frame,edge,x-width/2)-.16,c=Math.max(frame,edge,x+width/2)+.16;
   begin('Overhang',id+'|'+s);
   marks.push(`<g data-overhang="${esc(id)}" data-side="${s}" data-run="${run}">`);
   path(`M${frame} ${-tip+dir*.1}V${y+dir*.21}M${edge} ${-tip+dir*.1}V${y+dir*.21}M${a} ${y}H${c}`,.04);
   tick(frame,y);tick(edge,y);text(x,y-.18,label,.41);
   marks.push('</g>');
   close();
   reserve((a+c)/2,y-.28,c-a,.85);
   for(const x of [edge,frame])reserve(x,(y-tip)/2,.08,Math.abs(y+tip));
   placed.push({id,frame,edge,tip,run,y})
  }
  for(const {b,r,base,planes} of roofs){
   if(!base.E||(r.porchOf&&!base.hipEaves))continue;
   for(const s of [axis+'0',axis+'1']){
    const eave=planes.some(p=>p.s===s);
    if(base.side===s||base.sides?.includes(s)||r.ends?.[s]==='wall'||(r.type==='shed'&&s===(r.high||'y0')))continue;
    // A flush rake still shows the thickness of the barge board. A
    // swept extension inherits that trim from its host at a shared end.
    if((eave?r.ov:r.rov??r.ov)===0||base.flushRakes?.includes(s))continue;
    const sign=(s[1]==='1'?1:-1)*u,edge=base.E[s]*u-d.off;
    const tip=visibleTip(b,edge,sign);
    if(!Number.isFinite(tip))continue;
    // A pitched hip return can have a different projection on each
    // side. Use the same support as the roof even behind a nearer wall.
    const hip=base.hipEaves?.[s];
    if(hip){
     dimension(r.id,s,hip.outside*u-d.off,edge,tip,sign);
     continue
    }
    if(r.porchOf)continue;
    const candidates=eaveWalls(r,s).ws.map(({w})=>({w,face:visible.get('wall:'+w.id)}))
     .filter(({face})=>face&&face.y1-face.y0>1&&-face.y0>tip-2)
     .sort((a,b)=>sign*((b.face.x0+b.face.x1)-(a.face.x0+a.face.x1)));
    if(!candidates.length)continue;
    const {w}=candidates[0],frame=w.a[axis]*u-d.off+sign*dimensionFrame(w).outer;
    dimension(r.id,s,frame,edge,tip,sign)
   }
  }
  for(const {b,dm,G,profile,s,sign,outer} of dormerEnds){
   if((profile?G.ovf:G.ovs)<=0)continue;
   const i=axis==='x'?0:1,edge=G.E[s]*u-d.off;
   // Match the low roof corner, excluding the tails below it and any
   // upper edge still visible behind a nearer roof.
   const corner=Math.min(...G.faces.flat().filter(p=>Math.abs(p[i]-G.E[s])<.001).map(p=>p[2]));
   const tip=visibleTip(b,edge,sign,corner);
   if(Number.isFinite(tip))dimension(dm.id,s,outer,edge,tip,sign)
  }
  // The short dimension belongs nearest the eave. Keep its label
  // inside the wall line so the longer witness can pass outside it.
  for(const group of stacks){
   group.sort((a,b)=>a.run-b.run);
   for(const q of group)place(q,group[group.length-1].run)
  }
 }
 function leader(x,y,X,Y){
  const a=Math.atan2(Y-y,X-x);
  path(`M${x} ${y}L${X} ${Y}h${Math.sign(X-x)*.35}`,.034);
  for(const side of [-.31,.31])path(`M${x} ${y}l${.32*Math.cos(a+side)} ${.32*Math.sin(a+side)}`,.057)
 }
 if(opt.plateLines){
  const dash='stroke-dasharray=".35 .16"';
  function studEnd(outer,inner,plate,bearing,bottom){
   // Start each dash at the bearing so a gap never hides the seat corner.
   for(const x of [outer,inner])path(`M${x} ${-Math.max(plate,bearing)}V${-bottom}`,.038,ink,dash);
   path(`M${outer} ${-plate+.25}H${inner}`,.046,ink,dash)
  }
  for(const {b,dm,G,profile,s,sign,outer} of dormerEnds){
   const plate=profile?b.t.plate:b.t.sidePlate,depth=profile?G.studF:G.studS,inner=outer-sign*depth;
   if(!Number.isFinite(plate)||!(depth>0))continue;
   // A foreground roof can hide one cheek or cut across part of it.
   // Keep the framing behind this dormer's fascia and wall only.
   const onDormer=(x,z)=>{
    const hit=pick(x,-z);
    return hit?.dm===dm.id&&(hit.kind==='dwall'||hit.kind==='dormer')
   };
   let drop=0;
   for(let i=1;i<=21;i++){
    const z=plate-i/10;
    if(!onDormer(outer,z)||!onDormer(inner,z))break;
    drop=i/10
   }
   if(drop<.5)continue;
   const limit=profile?2.9:Math.min(2.9,G.W/2-G.insetS);
   let run=depth;
   while(run<limit&&onDormer(outer-sign*Math.min(limit,run+.15),plate-.01))run=Math.min(limit,run+.15);
   begin('Framing',dm.id+'|'+s);
   marks.push(`<g data-bearing="${esc(dm.id)}" data-side="${s}" data-plate="${plate}" data-seat="${plate}">`);
   studEnd(outer,inner,plate,plate,plate-drop);
   path(`M${outer} ${-plate}H${outer-sign*run}`,.038,ink,dash);
   marks.push('</g>');
   close()
  }
  const seen=new Set(),runs=[];
  for(const {b,r,base,planes,extension} of roofs){
   const li=r.onLv||0,floor=lvZ(li);
   for(const {s} of planes){
    const endOn=s[0]!==facing[0];
    if(!endOn&&s!==facing)continue;
    const bearing=eaveBearing(r,s,base);
    for(const {w} of eaveWalls(r,s).ws){
     const face=visible.get('wall:'+w.id);
     if(!face||face.y1-face.y0<1||face.y0>1.5-bearing)continue;
     const plate=floor+wallPlate(w,li),key=w.id+'_'+bearing;
     if(seen.has(key))continue;
     const x=w.a.x*d.rv.x+w.a.y*d.rv.z-d.off;
     const sign=(s[1]==='1'?1:-1)*(s[0]==='x'?d.rv.x:d.rv.z);
     const outer=x+sign*dimensionFrame(w).outer;
     const a=endOn?outer:Math.max(face.x0,b.x0),c=endOn?outer:Math.min(face.x1,b.x1);
     if(endOn?(outer<b.x0-.5||outer>b.x1+.5):c-a<1)continue;
     seen.add(key);
     runs.push({w,floor,plate,bearing,endOn,sign,a,c,outer,rid:r.id,swept:!!extension?.swept})
    }
   }
  }
  // Prefer an end view of the stud pack over a label in a narrow fascia.
  runs.sort((a,b)=>Number(b.swept)-Number(a.swept)||Number(b.endOn)-Number(a.endOn));
  const dimmed=[],pending=[];
  for(const {w,floor,plate,bearing,endOn,sign,a,c,outer,rid} of runs){
   const {outer:offset,center}=dimensionFrame(w),inner=outer-sign*2*(offset-center);
   const start=endOn?outer:a,finish=endOn?outer-sign*2.9:c;
   begin('Framing',w.id+'|'+rid);
   marks.push(`<g data-bearing="${esc(w.id)}" data-plate="${plate}" data-seat="${bearing}">`);
   if(endOn)studEnd(outer,inner,plate,bearing,Math.min(plate,bearing)-2.1);
   path(`M${start} ${-bearing}H${finish}`,.038,ink,dash);
   if(Math.abs(plate-bearing)>.02)path(`M${start} ${-plate}H${finish}`,.04,ink,dash);
   marks.push('</g>');
   close();
   if(opt.heightDims){
    for(const [z,label] of [[plate,'PLATE'],[bearing,'BEARING']]){
     if(label==='BEARING'&&Math.abs(plate-bearing)<.02||datums.some(([v])=>Math.abs(v-z)<.02))continue;
     if(dimmed.some(p=>Math.abs(z-p.z)<.02&&(p.rid===rid||Math.abs(start-p.x)<6)))continue;
     const mid=-(floor+z)/2;
     const candidates=endOn?[1.7,2.45,3.3,-1.6].map(v=>outer-sign*v):[a+1.25,c-1.25,(a+c)/2];
     if(dimmed.some(p=>Math.abs(z-p.z)<.02&&Math.abs(candidates[0]-p.x)<5))continue;
     const x=candidates.find(v=>v>left+.7&&v<right-.7&&free(v,mid,1.12,z-floor-.7)&&continuous(v,mid,1.15,1.8));
     if(x!=null){
      const origin=endOn?start:Math.max(a,Math.min(c,x-.5));
      vertical(x,floor,z,label,origin,w.id+'|'+label);
      reserve(x,mid,1.05,z-floor-.5);dimmed.push({x,z,rid})
     }else{
      const cx=endOn?outer-sign*.3:(start+finish)/2;
      pending.push({cx,z,floor,label,rid})
     }
    }
   }

  }
  for(const {cx,z,floor,label,rid} of pending){
   if(dimmed.some(p=>p.rid===rid&&Math.abs(p.z-z)<.02))continue;
   const content=fmtF(z-floor)+' '+label,width=content.length*.24+.15;
   let best;
   for(const dy of [1.15,1.9,-1.25,2.75,-2.2,3.6])for(const sign of [1,-1]){
    const x=cx+sign*(1.55+width/2),y=-z+dy;
    if(!clearLevel(y)||!free(x,y,width,.65)||Math.abs(x)+width/2>hw-.1)continue;
    const score=Math.abs(dy)+(continuous(x,y,width,.65)?0:4);
    if(!best||score<best.score)best={x,y,sign,score}
   }
   const {x,y,sign}=best||{x:cx,y:-z-.44,sign:0};
   begin('Height note',rid+'|'+label);
   if(sign)leader(cx,-z,cx+sign,y);
   text(x,y+.15,content,.435);
   close();
   reserve(x,y,width,.65);
   if(sign)reserve(cx+sign*.66,(y-z)/2,1.25,Math.abs(y+z));
   dimmed.push({x:cx,z,rid})
  }
 }
 if(opt.detailNotes){
  // Place the cut marker before notes so labels avoid its head and tail.
  const {x:ux,z:uy}=d.rv;
  for(const s of SECS()){
   if(s.room)continue;
   const x=s.a.x*ux+s.a.y*uy-d.off;
   if(Math.abs(x-(s.b.x*ux+s.b.y*uy-d.off))>.01||x<left||x>right)continue;
   const y=-top-.49,{n}=secDir(s),sign=Math.sign(n.x*ux+n.y*uy)||1;
   const sheet=M.sheets?.find(sh=>sh.views?.some(v=>v.k==='sec:'+s.id));
   begin('Section reference',s.id);
   path(`M${x} ${y+.84}v2.55M${x} ${-lo+.13}v1`,.057);
   path(`M${x} ${-lo+1.1}h${sign*1.12}`,.2);
   marks.push(`<path d="M${x} ${y-.86}l${sign*1.12} .86l${-sign*1.12} .86Z" fill="${blue}"/><circle cx="${x}" cy="${y}" r=".84" stroke="${blue}" stroke-width=".035" fill="white"/>`);
   if(sheet){
    path(`M${x-.84} ${y}h1.68`,.028,blue);
    text(x,y-.135,sheet.views.findIndex(v=>v.k==='sec:'+s.id)+1,.435,'middle',blue);
    text(x,y+.525,sheet.no,.415,'middle',blue)
   }else text(x,y+.17,secTag(s),.49,'middle',blue);
   close();
   reserve(x,y,2.3,1.72);reserve(x,y+2,.14,2.9);reserve(x+sign*.54,-lo+.68,1.25,1.15)
  }
  for(const {t,x0,x1,y0,y1} of spans){
   if(t.kind!=='gvent'||!t.size)continue;
   const [w,h]=t.size;
   if(x1-x0<w-.05||y1-y0<h-.05)continue;
   const size=fmtIn(w*12)+' × '+fmtIn(h*12),width=size.length*.25+.15;
   let done=false;
   for(const offset of [0,.7,-.7,1.4,-1.4]){
    for(const side of [-1,1]){
     const x=(side<0?x0:x1)+side*(width/2+.35),y=(y0+y1)/2+offset;
     if(!clearLevel(y)||!free(x,y,width,1.12)||!continuous(x,y,width,1.1))continue;
     begin('Gable vent',t.id);
     text(x,y-.09,size,.44);text(x,y+.45,'VENT',.46);
     close();reserve(x,y,width,1.12);
     if(opt.heightDims&&Number.isFinite(t.sill)){
      const edge=side<0?x1:x0,dim=edge-side*.94,mid=-t.sill-h/2;
      if(h>=2&&free(dim,mid,1,h+.2)&&clearLevel(mid)&&continuous(dim,mid,1,h)){
       vertical(dim,t.sill,t.sill+h,'',edge-side*.12,t.id+'|vent');
       reserve(dim,mid,1,h+.2)
      }
     }
     done=true;break
    }
    if(done)break
   }
  }
 }
 if(opt.slopes){
  // Broadside pitches use a vertical bar with rise at its side and
  // run below. Fit the bar to the visible plane, even on a short dormer.
  const facePitch=(b,rise)=>{
   const width=b.x1-b.x0,height=b.y1-b.y0;
   for(const len of [3.25,2.2,1.35,.94]){
    if(height<len+.86)continue;
    for(const f of [.5,.28,.72,.16,.84,.4,.6])for(const t of [.5,.32,.68,.2,.8]){
     const x=b.x0+width*f,y=b.y0+height*t-.26;
     if(!free(x-.16,y+.24,1.64,len+.85)||!clearLevel(y)||!clearLevel(y+len/2+.35))continue;
     if(!continuous(x-.16,y+.24,1.42,len+.82,b.t.id))continue;
     begin('Roof pitch',b.t.id);
     path(`M${x} ${y-len/2}v${len}`,.055);
     text(x,y+len/2+.5,'12',.455);text(x-.18,y+.15,+rise.toFixed(2),.455,'end');
     close();
     reserve(x-.16,y+.24,1.64,len+.86);return true
    }
   }
   return false
  };
  // Use a short leader for narrow roofs without room for a pitch symbol.
  // Sample visible material so the arrow never points to a hidden plane.
  const compact=(b,rise,swept=false,edge=null)=>{
   if(!(rise>0)||b.x1-b.x0<1||b.y1-b.y0<.18)return;
   const label=+rise.toFixed(2)+'/12'+(swept?' AT EAVE':'');
   const width=label.length*.26+.3,points=[];
   const step=Math.max(.15,(b.y1-b.y0)/32);
   for(let y=b.y1-.08;y>b.y0;y-=step){
    for(let x=b.x0+.18;x<b.x1;x+=Math.max(.23,(b.x1-b.x0)/50)){
     if(edge!=null&&Math.abs(x-edge)>1.75)continue;
     if(swept&&edge==null&&y<b.y1-1.4)continue;
     if(pick(x,y)?.id!==b.t.id)continue;
     points.push({x,y,score:Math.abs(x-(edge??(b.x0+b.x1)/2))+(swept?b.y1-y:Math.abs(y-(b.y0+b.y1)/2))+(free(x,y,.1,.1)?0:8)})
    }
   }
   points.sort((a,b)=>a.score-b.score);
   // Prefer a clear patch of paper or one continuous face. An eave
   // crossing the middle of the pitch label can read as a leader.
   let best=null;
   const pitchNote=({x,y,sign,cx,cy,dx})=>{
    begin('Roof pitch',b.t.id);
    leader(x,y,x+sign*dx,cy);
    text(cx,cy+.15,label,.45);close();
    reserve(cx,cy,width+.3,.8);
    for(const f of [.2,.6,1])reserve(x+sign*dx*f,y+(cy-y)*f,dx*.42,Math.abs(cy-y)*.4)
   };
   for(const {x,y,score} of points.slice(0,60)){
    // A swept roof changes pitch. Point to the eave where it was measured.
    if(!swept&&free(x,y,width,.7)&&clearLevel(y)&&[-.5,.5].every(i=>[-.38,.38].every(j=>pick(x+i*width,y+j)?.id===b.t.id))){
     begin('Roof pitch',b.t.id);
     text(x,y+.15,label,.45);close();reserve(x,y,width,.7);return
    }
    for(const dx of [1.1,2.35,3.6])for(const dy of [-1.35,-2.15,-3,1.4,2.25,-3.9,3.2,4.1])for(const sign of [1,-1]){
     const cx=x+sign*(dx+.56+width/2),cy=y+dy;
     let cost=score*.32+Math.hypot(dx,dy);
     if(cost>=(best?.cost??Infinity)||Math.abs(cx)+width/2>hw||cy< -top-.8||cy> -lo||!clearLevel(cy)||!free(cx,cy,width+.3,.75))continue;
     if(![.25,.5,.75,1].every(f=>free(x+sign*f*dx,y+dy*f,.24,.24)))cost+=6;
     if(!continuous(cx,cy,width,.74))cost+=4;
     if(!best||cost<best.cost)best={x,y,sign,cx,cy,dx,cost}
    }
   }
   if(best)pitchNote(best)
  };

  // Both dormers and main roofs use the same rise/run on visible rake edges.
  function markSlopes(b,pitches,done=new Set()){
   for(const [x,y,u,v] of b.edges.sort((a,b)=>Math.abs(b[0]-b[2])-Math.abs(a[0]-a[2]))){
    const m=(v-y)/(u-x),rise=pitches.find(p=>Math.abs(p-Math.abs(m)*12)<.025);
    if(!rise||done.has(rise))continue;
    const sign=Math.sign(m);
    for(const w of [2.35,1.75,1.22]){
     if(w>Math.abs(x-u)+.18)continue;
     const h=w*Math.abs(m);
     for(const f of [.5,.32,.68,.2,.8]){
      if(Math.min(f,1-f)*Math.abs(x-u)<w/2-.1)continue;
      const cx=x+(u-x)*f,gy=y+(v-y)*f-h/2-.45,px=cx+sign*w/2;
      if(gy< -top-.7||!free(cx+sign*.38,gy+h/2-.24,w+1,h+.83)||!clearLevel(gy-.3)||!clearLevel(gy+h/2))continue;
      if(pick(cx,gy)?.kind==='opening')continue;
      begin('Roof pitch',b.t.id);
      path(`M${px-sign*w} ${gy}H${px}v${h}`,.055);
      text(cx,gy-.18,12,.46);
      text(px+.18*sign,gy+h/2+.15,+rise.toFixed(2),.46,sign>0?'start':'end');
      close();
      reserve(cx+sign*.38,gy+h/2-.24,w+1,h+.83);done.add(rise);break
     }
     if(done.has(rise))break
    }
   }
   return done.size
  }

  for(const {b,r,planes,extension} of roofs){
   const done=new Set(),pitches=planes.map(p=>p.p*12);
   marks.push(`<g data-roof-pitch="${esc(r.id)}">`);
   // A roof seen broadside has no sloping silhouette. Mark the
   // facing plane with a vertical run/rise symbol on its surface.
   const face=planes.find(p=>p.s===facing);
   if(face&&!extension?.swept&&r.type!=='flat'&&face.p>0){
    if(facePitch(b,face.p*12))done.add(face.p*12)
   }
   if(!extension?.swept)markSlopes(b,pitches,done);
   if(!done.size&&r.type!=='flat'){
    const swept=extension?.swept,side=extension?.low;
    const edge=swept&&side[0]!==facing[0]?r[side]*(side[0]==='x'?d.rv.x:d.rv.z)-d.off:null;
    const pitch=face?.p??(new Set(pitches).size===1?planes[0].p:null);
    if(!swept||edge!=null||side===facing)compact(b,pitch*12,swept,edge)
   }
   marks.push('</g>')
  }
  for(const b of spans){
   if(b.t.kind!=='dormer')continue;
   const dm=DM(b.t.dm||b.t.id),G=dm&&dormerGeo(dm);
   if(!G)continue;
   marks.push(`<g data-roof-pitch="${esc(dm.id)}">`);
   if(!markSlopes(b,[G.pd*12])&&!facePitch(b,G.pd*12))compact(b,G.pd*12);
   marks.push('</g>')
  }
 }
 if(opt.detailNotes){
  const noted=new Set();
  for(const b of spans){
   if(b.t.kind!=='dwin'||b.x1-b.x0<1||b.y1-b.y0<1)continue;
   const dm=DM(b.t.dm||b.t.id),G=dm&&dormerGeo(dm);
   if(!G)continue;
   const c=dormerCeiling(dm,G),z=c.top(0),height=fmtF(z-lvZ(dormerLevel(G)));
   if(!c.flat||noted.has(height))continue;
   const line=height+' DORMER',width=Math.max(3.5,line.length*.251);
   for(const dy of [1.55,2.35,3.15,-1.65,-2.6]){
    for(const sign of [1,-1]){
     const x=sign>0?b.x1:b.x0,cx=x+sign*(1.95+width/2),y=-z+dy;
     if(!clearLevel(y)||!free(cx,y,width,1.25)||Math.abs(cx)+width/2>hw||y< -top)continue;
     const target=pick(cx,y);
     if((target&&target.kind!=='roof')||!continuous(cx,y,width,1.2))continue;
     begin('Dormer ceiling',dm.id);
     leader(x,-z,x+sign*1.28,y);
     text(cx,y-.1,line,.445);text(cx,y+.44,'CEILING HT.',.445);
     close();
     reserve(cx,y,width,1.25);reserve(x+sign*.7,-z+dy/2,1.4,Math.abs(dy));
     noted.add(height);break
    }
    if(noted.has(height))break
   }
  }
  const {x:ux,z:uy}=d.rv;
  for(const room of levelArr(0,'rooms')){
   if(!room.porch||lo>=-.45)continue;
   const s=porchStep(room);
   if(!s||s.o.y*ux-s.o.x*uy<.99)continue;
   const x=s.mid*(s.ax==='x'?ux:uy)-d.off;
   if(!free(x+4,-lo+.9,6.5,.72))continue;
   begin('Steps',room.id);
   leader(x,-lo+.13,x+1.45,-lo+.88);
   text(x+2,-lo+1.02,'STEPS AS PER GRADE',.42,'start');
   close();
   reserve(x+4,-lo+.9,6.5,.72)
  }
  // Pick a visible post, with the note below grade clear of the steps.
  for(const room of levelArr(0,'rooms')){
   if(!room.porch)continue;
   const posts=porchPosts(room).map(q=>({q,b:visible.get('ppost:'+ppostId(room,q))})).filter(({b})=>b&&b.y1-b.y0>3);
   posts.sort((a,b)=>a.b.x0-b.b.x0);
   let done=false;
   for(const {b,q} of posts){
    const x=(b.x0+b.x1)/2,y=b.y1-.45;
    if(pick(x,y)?.id!==b.t.id)continue;
    const label=fmtIn(q.s*12)+' PORCH POST',width=label.length*.26;
    for(const side of [-1,1]){
     const X=x+side*1.05,Y=-lo+.85,cx=X+side*(width/2+.57);
     if(cx-width/2< -hw||cx+width/2>right||!free(cx,Y,width+.7,.8))continue;
     begin('Porch post',room.id);leader(x,y,X,Y);text(cx,Y+.15,label,.44);close();
     reserve(cx,Y,width+.7,.8);done=true;break
    }
    if(done)break
   }
  }
 }
 if(opt.finishNotes){
  const labels=new Map();
  for(const b of spans){
   const {t,x0,x1,y0,y1}=b;
   let lines;
   if(t.kind==='roof'){
    const r=RF(t.id);if(!r)continue;
    const f=exRoof(r).value;
    lines=({cedar:['CEDAR','SHINGLES'],asphalt:['ASPHALT','SHINGLES'],slate:['SLATE'],metal:['STANDING','SEAM']})[f.pattern];
   }else if(t.kind==='wall'){
    const w=walls.get(t.id);if(!w||!isExtW(w))continue;
    const f=exWallType(WT(w.type),w)?.finish;
    if(f)lines=({brick:f.pattern==='painted'?['PAINTED','BRICK']:['BRICK'],lap:['LAP','SIDING'],bb:['BOARD &','BATTEN'],stone:['STONE'],stucco:['STUCCO'],shingle:['SHINGLE','SIDING']})[f.kind]
   }
   if(!lines)continue;
   const key=lines.join(' '),prior=labels.get(key)||[];
   if(prior.length>=2||prior.length&&x1-x0<7)continue;
   const leading=.62,width=Math.max(...lines.map(l=>l.length))*.335+.16,height=lines.length*leading;
   let best=null;
   for(let x=x0+width/2;x<x1-width/2;x+=.45)for(let y=y0+height/2;y<y1-height/2;y+=.45){
    const score=Math.abs(x-(x0+x1)/2)+Math.abs(y-(y0+y1)/2);
    if(best&&score>=best.score||!clearLevel(y)||!free(x,y,width+.58,height+.34))continue;
    if(prior.some(p=>Math.abs(p-x)<Math.max(18,(right-left)*.31)))continue;
    if(!continuous(x,y,width+.45,height+.45,t.id))continue;
    best={x,y,score}
   }
   if(!best)continue;
   const {x,y}=best;
   begin('Material',t.id);
   lines.forEach((l,i)=>text(x,y+.175+(i-(lines.length-1)/2)*leading,l));
   close();
   reserve(x,y,width,height);labels.set(key,[...prior,x])
  }
 }
 const raw=`<g data-elevation-marks="${md}" pointer-events="none">${marks.join('')}</g>`;
 return {raw,g:editedElevationMarks(raw,M.elevationEdits?.[md]),extra:extent-hw}
}
// Sheet output and the interactive canvas share the same display overrides.
function editedElevationMarks(raw,edits){
 if(!edits||!Object.keys(edits).length)return raw;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.innerHTML=raw;
 for(const node of svg.querySelectorAll('[data-auto-mark]')){
  const edit=edits[node.dataset.autoMark];
  if(!edit)continue;
  if(edit.hidden){node.remove();continue}
  node.setAttribute('transform',`translate(${Number(edit.x)||0} ${Number(edit.y)||0})`);
  node.querySelectorAll('text').forEach((t,i)=>{
   if(edit.labels?.[i]!=null)t.textContent=edit.labels[i]
  });
  if(edit.line)for(const path of node.querySelectorAll('path[stroke]')){
   path.setAttribute('stroke-dasharray',edit.line==='dash'?'.35 .16':'none')
  }
 }
 return svg.innerHTML
}
