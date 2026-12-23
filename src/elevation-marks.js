// Coordinates are horizontal projection in feet and negative world height.
// Use the same visible surfaces and the same marks on canvas and paper.
function exteriorElevationMarks(md,d,{drawingOptions,esc,fmtF,planLevels,levelArr,isExtW,M,RF,roofPlanes,roofBase,exRoof,exWallType,WT,DM,dormerGeo,dormerCeiling,dormerLevel,lvZ,SECS,secTag,porchStep}){
 const opt=drawingOptions(md),{R,cy,lo,top,hw}=d,ink='#161718',blue='#2159cf';
 const left=R.box.u0,right=R.box.u1,rail=right+2.3,end=rail+4.6;
 const marks=[],occupied=[],levels=[],walls=new Map(),openings=new Map();
 const path=(p,width=.045,color=ink,attrs='')=>marks.push(`<path d="${p}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`);
 const text=(x,y,s,size=.46,anchor='middle',color=ink,attrs='')=>marks.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" text-anchor="${anchor}" fill="${color}" stroke="white" stroke-width=".13" paint-order="stroke" ${attrs}>${esc(String(s))}</text>`);
 const free=(x,y,w,h)=>occupied.every(b=>Math.abs(x-b.x)>(w+b.w)/2+.22||Math.abs(y-b.y)>(h+b.h)/2+.18);
 const reserve=(x,y,w,h)=>occupied.push({x,y,w,h});
 const tick=(x,y)=>path(`M${x-.16} ${y+.16}l.32 -.32`,.09);
 function vertical(x,z0,z1,label='',from=x-.38){
  if(!Number.isFinite(z1-z0)||z1-z0<.05)return;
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
   path(`M${left-1.2} ${y}H${end}`,.035,'#45484b','stroke-dasharray="2 .32 .4 .32"');
   const dy=i&&z-datums[i-1][0]<1.5?-.52:datums[i+1]?.[0]-z<1.5?.52:0;
   path(`M${end-3.85} ${y}l.6 ${dy}h3.25`,.04);
   text(end-.18,y+dy-.15,name,.42,'end');
   marks.push(`<g transform="translate(${end+.38} ${y+dy})"><circle r=".38" fill="#fff" stroke="${blue}" stroke-width=".035"/><path fill="${blue}" d="M0 0V-.38A.38 .38 0 0 1 .38 0ZM0 0V.38A.38 .38 0 0 1 -.38 0Z"/></g>`);
  }
  if(opt.heightDims&&i){
   const base=datums[i-1][0];
   const manual=(M.enotes||[]).some(n=>n.view===md&&n.k==='dim'&&n.o==='v'&&
    Math.abs(Math.min(n.pts[0][1],n.pts[1][1])-base)<.01&&Math.abs(Math.max(n.pts[0][1],n.pts[1][1])-z)<.01);
   if(!manual)vertical(rail,base,z)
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
   if(t.kind==='roof'&&Math.abs(x-u)>1.6&&Math.abs(y-v)>.3)b.edges.push([x,y,u,v])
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
 if(opt.slopes){
  const done=new Set();
  for(const b of spans){
   if(b.t.kind!=='roof')continue;
   const r=RF(b.t.id);if(!r)continue;
   const base=roofBase(r),planes=roofPlanes(r,base),pitches=planes.map(p=>p.p*12);
   // A roof seen broadside has no sloping silhouette. Mark the
   // facing plane with a vertical run/rise symbol on its surface.
   const facing=({front:'y1',rear:'y0',left:'x0',right:'x1'})[md];
   const face=planes.find(p=>p.s===facing);
   if(face&&r.type==='gable'&&base.alongX===(facing[0]==='y')&&!done.has(face.p*12)){
    const rise=face.p*12;
    for(const f of [.25,.75,.4,.6,.5,.18,.82]){
     const x=b.x0+(b.x1-b.x0)*f,y=(b.y0+b.y1)/2;
     if(!free(x,y,1.7,4.4)||!clearLevel(y+1.95)||!clearLevel(y))continue;
     if(![-.7,0,.7].every(i=>[-2,-1,0,1,2].every(j=>pick(x+i,y+j)?.id===r.id)))continue;
     path(`M${x} ${y-1.6}v3.2`,.07);
     text(x,y+2.08,'12');text(x-.18,y+.14,+rise.toFixed(2),.44,'end');
     reserve(x,y,1.7,4.4);done.add(rise);break
    }
   }
   for(const [x,y,u,v] of b.edges.sort((a,b)=>Math.abs(b[0]-b[2])-Math.abs(a[0]-a[2]))){
    const m=(v-y)/(u-x),rise=pitches.find(p=>Math.abs(p-Math.abs(m)*12)<.025);
    if(!rise||done.has(rise))continue;
    const sign=Math.sign(m),w=1.85,h=w*Math.abs(m);
    let placed=false;
    for(const f of [.5,.32,.68]){
     const cx=x+(u-x)*f,gy=y+(v-y)*f-h/2-.45,px=cx+sign*w/2;
     if(gy< -top-.7||!free(cx,gy+h/2,w+1.6,h+1.1)||!clearLevel(gy-.2))continue;
     if(pick(cx,gy)?.kind==='opening')continue;
     path(`M${px-sign*w} ${gy}H${px}v${h}`,.067);
     text(cx,gy-.16,12,.44);
     text(px+.18*sign,gy+h/2+.15,+rise.toFixed(2),.44,sign>0?'start':'end');
     reserve(cx,gy+h/2,w+1.6,h+1.1);done.add(rise);placed=true;break
    }
    if(placed)break
   }
  }
 }
 if(opt.detailNotes){
  const leader=(x,y,X,Y)=>{
   const a=Math.atan2(Y-y,X-x);
   path(`M${x} ${y}L${X} ${Y}h${Math.sign(X-x)*.35}`);
   for(const side of [-.34,.34])path(`M${x} ${y}l${.32*Math.cos(a+side)} ${.32*Math.sin(a+side)}`,.07)
  };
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
    leader(x,-z,x+sign*1.28,y);
    text(cx,y-.1,height+' DORMER',.43);text(cx,y+.42,'CEILING HT.',.43);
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
   leader(x,-lo+.13,x+1.45,-lo+.88);
   text(x+2,-lo+1.02,'STEPS AS PER GRADE',.42,'start');
   reserve(x+4,-lo+.9,6.5,.72)
  }
  for(const s of SECS()){
   if(s.room)continue;
   const x=s.a.x*ux+s.a.y*uy-d.off;
   if(Math.abs(x-(s.b.x*ux+s.b.y*uy-d.off))>.01||x<left||x>right)continue;
   const y=-top-.48;
   path(`M${x} ${y+.72}v2.5M${x} ${-lo-1.25}v2h1`,.065);
   marks.push(`<circle cx="${x}" cy="${y}" r=".72" stroke="${blue}" stroke-width=".045" fill="white"/>`);
   text(x,y+.16,secTag(s),.48,'middle',blue)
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
   lines.forEach((l,i)=>text(x,y+.16+(i-(lines.length-1)/2)*.52,l));
   reserve(x,y,width,height);labels.add(lines.join(' '))
  }
 }
 return {g:`<g data-elevation-marks="${md}" pointer-events="none">${marks.join('')}</g>`,extra:Math.max(0,(opt.levels?end+1:opt.heightDims?rail+1:hw)-hw)}
}
