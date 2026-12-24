// Coordinates are horizontal projection in feet and negative world height.
// Use the same visible surfaces and the same marks on canvas and paper.
function exteriorElevationMarks(md,d,{drawingOptions,esc,fmtF,planLevels,levelArr,isExtW,M,RF,roofPlanes,exRoof,exWallType,WT,DM,dormerGeo,dormerCeiling,dormerLevel,lvZ,SECS,secTag,porchStep,eaveWalls,wallPlate,dimensionFrame,RPL,plateOff,roofFaces,oppositeRoofSide}){
 const opt=drawingOptions(md),{R,cy,lo,top,hw}=d,ink='#161718',blue='#2159cf';
 const left=R.box.u0,right=R.box.u1,rail=right+2.3,end=rail+4.6;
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
 const text=(x,y,s,size=.46,anchor='middle',color=ink,attrs='')=>marks.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" text-anchor="${anchor}" fill="${color}" stroke="white" stroke-width=".13" paint-order="stroke" ${attrs}>${esc(String(s))}</text>`);
 const free=(x,y,w,h)=>occupied.every(b=>Math.abs(x-b.x)>(w+b.w)/2+.22||Math.abs(y-b.y)>(h+b.h)/2+.18);
 const reserve=(x,y,w,h)=>occupied.push({x,y,w,h});
 const tick=(x,y)=>path(`M${x-.16} ${y+.16}l.32 -.32`,.09);
 function vertical(x,z0,z1,label='',from=x-.38,id=label||'foundation'){
  if(!Number.isFinite(z1-z0)||z1-z0<.05)return;
  begin('Height dimension',id);
  const y=-(z0+z1)/2;
  path(`M${x} ${-z0+.24}V${-z1-.24}M${from} ${-z0}H${x+.32}M${from} ${-z1}H${x+.32}`);
  tick(x,-z0);tick(x,-z1);
  if(z1-z0<2){
   path(`M${x} ${y}h-.42l-.35 .36h-.28`);
   text(x-1.12,y+.48,fmtF(z1-z0),.41,'end');
  }else{
   marks.push(`<g transform="translate(${x} ${y}) rotate(-90)">`);
   text(0,-.17,fmtF(z1-z0),.44);
   if(label)text(0,.49,label,.4);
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
 for(const [i,[z,name]] of datums.entries()){
  const y=-z;
  if(opt.levels){
   begin('Level',name);
   path(`M${left-1.2} ${y}H${end}`,.035,'#45484b','stroke-dasharray="2 .32 .4 .32"');
   const dy=i&&z-datums[i-1][0]<1.5?-.52:datums[i+1]?.[0]-z<1.5?.52:0;
   path(`M${end-3.85} ${y}l.6 ${dy}h3.25`,.04);
   text(end-.18,y+dy-.15,name,.42,'end');
   marks.push(`<g transform="translate(${end+.38} ${y+dy})"><circle r=".38" fill="#fff" stroke="${blue}" stroke-width=".035"/><path fill="${blue}" d="M0 0V-.38A.38 .38 0 0 1 .38 0ZM0 0V.38A.38 .38 0 0 1 -.38 0Z"/></g>`);
   close();
  }
  if(opt.heightDims&&i){
   const base=datums[i-1][0];
   const manual=(M.enotes||[]).some(n=>n.view===md&&n.k==='dim'&&n.o==='v'&&
    Math.abs(Math.min(n.pts[0][1],n.pts[1][1])-base)<.01&&Math.abs(Math.max(n.pts[0][1],n.pts[1][1])-z)<.01);
   if(!manual)vertical(rail,base,z,'',rail-.38,name)
  }
 }
 if(opt.heightDims&&lo<-.1)vertical(rail,lo,0,'',right+.2);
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
 for(const b of spans)if(['light','opening','dwin'].includes(b.t.kind))
  reserve((b.x0+b.x1)/2,(b.y0+b.y1)/2,b.x1-b.x0,b.y1-b.y0);
 if(opt.heightDims){
  const heads=new Map();
  for(const b of spans){
   if(b.t.kind!=='opening'||b.x1-b.x0<1)continue;
   const entry=openings.get(b.t.id);if(!entry)continue;
   const {o,z}=entry,h=(o.sill||0)+o.h;
   if(z!==0||h<3||h>datums[1]?.[0]||Math.abs(b.y0+h)>.85)continue;
   const base=Math.min(0,o.sill||0),key=base+'|'+h;
   const group=heads.get(key)||{base,h,count:0,x:b.x0};
   group.count++;group.x=Math.min(group.x,b.x0);heads.set(key,group)
  }
  const sorted=[...heads.values()].sort((a,b)=>b.count-a.count||a.x-b.x);
  const head=sorted[0];
  if(head){
   const x=Math.min(head.x,...spans.filter(b=>b.t.kind==='wall').map(b=>b.x0));
   vertical(Math.max(left-1,x-2),head.base,head.h,head.base<0?'GARAGE HEAD':'HEAD HT.',x-.2)
  }
  const garage=sorted.find(g=>g.base<0);
  if(garage&&garage!==head){
   const x=Math.max(...spans.filter(b=>b.t.kind==='wall'||b.t.kind==='opening').map(b=>b.x1));
   vertical(Math.min(x+2,right+.75),garage.base,garage.h,'GARAGE HEAD',x+.2)
  }
 }
 const clearLevel=y=>!opt.levels||datums.every(([z])=>Math.abs(y+z)>.68);
 const pick=(x,y)=>R.pick(x,-y-cy);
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
 if(opt.overhangs){
  // Only dimension edges in profile. Use an actual visible roof endpoint
  // for the witness line and the structural layer for the other end.
  const placed=[];
  for(const {b,r,base,planes} of roofs){
   if(!base.E||r.porchOf)continue;
   const axis=facing[0]==='x'?'y':'x',u=axis==='x'?d.rv.x:d.rv.z;
   for(const s of [axis+'0',axis+'1']){
    const eave=planes.some(p=>p.s===s);
    if(base.side===s||base.sides?.includes(s)||r.ends?.[s]==='wall'||s===r.high||(!eave&&r.rov===0))continue;
    const sign=(s[1]==='1'?1:-1)*u,edge=base.E[s]*u-d.off;
    if(!Number.isFinite(edge)||Math.abs(edge-(sign>0?b.x1:b.x0))>.16)continue;
    let tip=Infinity;
    for(const key in R.byTag){
     if(R.tags[key]?.id!==r.id)continue;
     const pts=R.byTag[key];
     for(let j=0;j<pts.length;j+=2)if(Math.abs(pts[j]-edge)<.08)tip=Math.min(tip,pts[j+1]+cy)
    }
    if(!Number.isFinite(tip))continue;
    const candidates=eaveWalls(r,s).ws.map(({w})=>({w,face:visible.get('wall:'+w.id)}))
     .filter(({face})=>face&&face.y1-face.y0>1&&-face.y0>tip-2)
     .sort((a,b)=>sign*((b.face.x0+b.face.x1)-(a.face.x0+a.face.x1)));
    if(!candidates.length)continue;
    const {w}=candidates[0],frame=w.a[axis]*u-d.off+sign*dimensionFrame(w).outer;
    const run=(edge-frame)*sign;
    if(!Number.isFinite(run)||run<.04)continue;
    // Avoid stacking identical dimensions on neighboring projections.
    if(placed.some(p=>Math.abs(p.tip-tip)<1.5&&Math.abs(p.edge-edge)<
     (Math.abs(p.run-run)<.002?6:.2)))continue;
    const label=fmtF(run),width=label.length*.25+.18,mid=(frame+edge)/2;
    const anchors=width<run-.18?[mid]:[edge+sign*(width/2+.27),frame-sign*(width/2+.27)];
    let pos;
    for(const delta of [1.65,2.15,1.2,2.75,3.3,-1.35]){
     const y=-tip-delta;
     if(y< -top-.35||!clearLevel(y-.35)||!free(mid,y,run,.22))continue;
     const x=anchors.find(x=>Math.abs(x)+width/2<hw-.1&&free(x,y-.36,width,.58));
     if(x==null)continue;
     pos={x,y};break
    }
    if(!pos)continue;
    const {x,y}=pos,dir=Math.sign(y+tip);
    const a=Math.min(frame,edge,x-width/2)-.16,c=Math.max(frame,edge,x+width/2)+.16;
    begin('Overhang',r.id+'|'+s);
    marks.push(`<g data-overhang="${esc(r.id)}" data-side="${s}" data-run="${run}">`);
    path(`M${frame} ${-tip+dir*.1}V${y+dir*.21}M${edge} ${-tip+dir*.1}V${y+dir*.21}M${a} ${y}H${c}`,.04);
    tick(frame,y);tick(edge,y);text(x,y-.18,label,.44);
    marks.push('</g>');
    close();
    reserve((a+c)/2,y-.28,c-a,.8);placed.push({edge,tip,run})
   }
  }
 }
 if(opt.plateLines){
  const seen=new Set(),runs=[];
  for(const {b,r,planes,extension} of roofs){
   const li=r.onLv||0,floor=lvZ(li);
   for(const {s} of planes){
    const endOn=s[0]!==facing[0];
    if(!endOn&&s!==facing)continue;
    const bearing=RPL(r)+plateOff(r,s);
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
   const dash='stroke-dasharray=".35 .16"';
   const {outer:offset,center}=dimensionFrame(w),inner=outer-sign*2*(offset-center);
   const start=endOn?outer:a,finish=endOn?outer-sign*2.9:c;
   begin('Framing',w.id+'|'+rid);
   marks.push(`<g data-bearing="${esc(w.id)}" data-plate="${plate}" data-seat="${bearing}">`);
   if(endOn){
    const bottom=Math.min(plate,bearing)-2.1;
    for(const x of [outer,inner])path(`M${x} ${-bottom}V${-Math.max(plate,bearing)}`,.052,ink,dash);
    path(`M${outer} ${-plate+.25}H${inner}`,.046,ink,dash);
   }
   path(`M${start} ${-bearing}H${finish}`,.052,ink,dash);
   if(Math.abs(plate-bearing)>.02)path(`M${start} ${-plate}H${finish}`,.04,ink,dash);
   marks.push('</g>');
   close();
   if(opt.heightDims){
    for(const [z,label] of [[plate,'PLATE'],[bearing,'BEARING']]){
     if(label==='BEARING'&&Math.abs(plate-bearing)<.02||datums.some(([v])=>Math.abs(v-z)<.02))continue;
     if(dimmed.some(p=>Math.abs(z-p.z)<.02&&(p.rid===rid||Math.abs(start-p.x)<6)))continue;
     const mid=-(floor+z)/2;
     const candidates=endOn?[1.45,2.25,-1.35,3.25].map(v=>outer-sign*v):[a+.9,c-.9,(a+c)/2];
     if(dimmed.some(p=>Math.abs(z-p.z)<.02&&Math.abs(candidates[0]-p.x)<5))continue;
     const x=candidates.find(v=>free(v,mid,1.05,z-floor-.5));
     if(x!=null){
      vertical(x,floor,z,label,start,w.id+'|'+label);
      reserve(x,mid,1.05,z-floor-.5);dimmed.push({x,z,rid})
     }else{
      const cx=(start+finish)/2;
      pending.push({cx,z,floor,label,rid})
     }
    }
   }

  }
  for(const {cx,z,floor,label,rid} of pending){
   if(dimmed.some(p=>p.rid===rid&&Math.abs(p.z-z)<.02))continue;
   begin('Height note',rid+'|'+label);
   text(cx,-z-.2,fmtF(z-floor)+' '+label,.42);
   close();
   reserve(cx,-z-.4,3.8,.6);dimmed.push({x:cx,z,rid})
  }
 }
  const leader=(x,y,X,Y)=>{
   const a=Math.atan2(Y-y,X-x);
   path(`M${x} ${y}L${X} ${Y}h${Math.sign(X-x)*.35}`);
   for(const side of [-.34,.34])path(`M${x} ${y}l${.32*Math.cos(a+side)} ${.32*Math.sin(a+side)}`,.07)
  };
 if(opt.slopes){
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
     if(pick(x,y)?.id!==b.t.id||!free(x,y,.1,.1))continue;
     points.push({x,y,score:Math.abs(x-(edge??(b.x0+b.x1)/2))+(swept?b.y1-y:Math.abs(y-(b.y0+b.y1)/2))})
    }
   }
   points.sort((a,b)=>a.score-b.score);
   // Prefer a clear patch of paper or one continuous face. An eave
   // crossing the middle of the pitch label can read as a leader.
   let fallback=null;
   const pitchNote=({x,y,sign,cx,cy})=>{
    begin('Roof pitch',b.t.id);
    leader(x,y,x+sign*1.05,cy);
    text(cx,cy+.15,label,.45);close();
    reserve(cx,cy,width,.7);reserve(x+sign*.6,(cy+y)/2,1,Math.abs(cy-y))
   };
   for(const {x,y} of points.slice(0,60)){
    // A swept roof changes pitch. Point to the eave where it was measured.
    if(!swept&&free(x,y,width,.7)&&clearLevel(y)&&[-.5,.5].every(i=>[-.38,.38].every(j=>pick(x+i*width,y+j)?.id===b.t.id))){
     begin('Roof pitch',b.t.id);
     text(x,y+.15,label,.45);close();reserve(x,y,width,.7);return
    }
    for(const dy of [-1.35,-2.15,-3,1.4,2.25])for(const sign of [1,-1]){
     const cx=x+sign*(1.6+width/2),cy=y+dy;
     if(Math.hypot(cx-x,dy)>6||Math.abs(cx)+width/2>hw||cy< -top-.8||!clearLevel(cy)||!free(cx,cy,width,.7)||!free(x+sign*.55,y+dy/2,.7,.55))continue;
     const surface=pick(cx,cy)?.id;
     const candidate={x,y,sign,cx,cy};
     if([-.5,0,.5].every(i=>[-.37,.37].every(j=>pick(cx+i*width,cy+j)?.id===surface)))return pitchNote(candidate);
     fallback??=candidate
    }
   }
   if(fallback)pitchNote(fallback)
  };

  // Both dormers and main roofs use the same rise/run on visible rake edges.
  function markSlopes(b,pitches,done=new Set()){
   for(const [x,y,u,v] of b.edges.sort((a,b)=>Math.abs(b[0]-b[2])-Math.abs(a[0]-a[2]))){
    const m=(v-y)/(u-x),rise=pitches.find(p=>Math.abs(p-Math.abs(m)*12)<.025);
    if(!rise||done.has(rise))continue;
    const sign=Math.sign(m),w=1.85,h=w*Math.abs(m);
    for(const f of [.5,.32,.68]){
     const cx=x+(u-x)*f,gy=y+(v-y)*f-h/2-.45,px=cx+sign*w/2;
     if(gy< -top-.7||!free(cx,gy+h/2,w+1.6,h+1.1)||!clearLevel(gy-.2))continue;
     if(pick(cx,gy)?.kind==='opening')continue;
     begin('Roof pitch',b.t.id);
     path(`M${px-sign*w} ${gy}H${px}v${h}`,.067);
     text(cx,gy-.16,12,.44);
     text(px+.18*sign,gy+h/2+.15,+rise.toFixed(2),.44,sign>0?'start':'end');
     close();
     reserve(cx,gy+h/2,w+1.6,h+1.1);done.add(rise);break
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
    const rise=face.p*12;
    for(const f of [.25,.75,.4,.6,.5,.18,.82]){
     const x=b.x0+(b.x1-b.x0)*f,y=(b.y0+b.y1)/2;
     if(!free(x,y,1.7,4.4)||!clearLevel(y+1.95)||!clearLevel(y))continue;
     if(![-.7,0,.7].every(i=>[-2,-1,0,1,2].every(j=>pick(x+i,y+j)?.id===r.id)))continue;
     begin('Roof pitch',r.id);
     path(`M${x} ${y-1.6}v3.2`,.07);
     text(x,y+2.08,'12');text(x-.18,y+.14,+rise.toFixed(2),.44,'end');
     close();
     reserve(x,y,1.7,4.4);done.add(rise);break
    }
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
   if(!markSlopes(b,[G.pd*12]))compact(b,G.pd*12);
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
   for(const sign of [1,-1]){
    const x=sign>0?b.x1:b.x0,cx=x+sign*4.1,y=-z+1.55;
    if(!clearLevel(y)||!free(cx,y,4.8,1.25)||Math.abs(cx)+2.5>hw)continue;
    const target=pick(cx,y);
    if(target&&target.kind!=='roof')continue;
    begin('Dormer ceiling',dm.id);
    leader(x,-z,x+sign*1.28,y);
    text(cx,y-.1,height+' DORMER',.43);text(cx,y+.42,'CEILING HT.',.43);
    close();
    reserve(cx,y,4.8,1.25);noted.add(height);break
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
  for(const s of SECS()){
   if(s.room)continue;
   const x=s.a.x*ux+s.a.y*uy-d.off;
   if(Math.abs(x-(s.b.x*ux+s.b.y*uy-d.off))>.01||x<left||x>right)continue;
   const y=-top-.48;
   begin('Section reference',s.id);
   path(`M${x} ${y+.72}v2.5M${x} ${-lo-1.25}V${-lo}`,.065);
   marks.push(`<circle cx="${x}" cy="${y}" r=".72" stroke="${blue}" stroke-width=".045" fill="white"/>`);
   text(x,y+.16,secTag(s),.48,'middle',blue)
   close();
  }
 }
 if(opt.finishNotes){
  const labels=new Set();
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
   if(!lines||labels.has(lines.join(' ')))continue;
   const width=Math.max(...lines.map(l=>l.length))*.295+.18,height=lines.length*.52;
   let best=null;
   for(let x=x0+width/2;x<x1-width/2;x+=.45)for(let y=y0+height/2;y<y1-height/2;y+=.45){
    const score=Math.abs(x-(x0+x1)/2)+Math.abs(y-(y0+y1)/2);
    if(best&&score>=best.score||!clearLevel(y)||!free(x,y,width,height))continue;
    if(![-.5,0,.5].every(i=>[-.5,0,.5].every(j=>pick(x+i*(width+.38),y+j*(height+.36))?.id===t.id)))continue;
    best={x,y,score}
   }
   if(!best)continue;
   const {x,y}=best;
   begin('Material',t.id);
   lines.forEach((l,i)=>text(x,y+.16+(i-(lines.length-1)/2)*.52,l));
   close();
   reserve(x,y,width,height);labels.add(lines.join(' '))
  }
 }
 const raw=`<g data-elevation-marks="${md}" pointer-events="none">${marks.join('')}</g>`;
 return {raw,g:editedElevationMarks(raw,M.elevationEdits?.[md]),extra:Math.max(0,(opt.levels?end+1:opt.heightDims?rail+1:hw)-hw)}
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
