function createWallMoves({
 model,level,EPS,LVL,levelArr,isExtW,oppositeRoofSide,singleRoofWall,porchBounds,
W,dir,len,uid,RRECTS,endStyle,roofBase,endSides,joinedSide,addRoofRect,copyRoofTails,translateRoof,
fixFrame,FIXF,isU,cuG,wallFurniture,porchGroup,pLo,pHi,porchSig,openingGeo,clampO
}){
function syncWallLinks(){
 const levels=LVL();
 for(let i=0;i<levels.length;i++){
  const walls=levelArr(i,'walls').filter(isExtW);
  function bind(obj,box,porch){
   const links={};
   for(const k of ['x0','x1','y0','y1']){
    const a=k[0],b=a==='x'?'y':'x',v=box[k],prev=obj.wallLinks?.[k];
    const hits=[];
    for(const w of walls){
     if(Math.abs(w.b[a]-w.a[a])>EPS)continue;
     const overlap=Math.min(box[b+'1'],Math.max(w.a[b],w.b[b]))-Math.max(box[b+'0'],Math.min(w.a[b],w.b[b]));
     if(overlap<=(porch?Math.min(w.t/2,.5):.5))continue;
     const offset=v-w.a[a],kept=prev?.ids.includes(w.id)&&Math.abs(offset-prev.offset)<EPS;
     if(!kept&&Math.abs(offset)>w.t/2+(porch ? .35 : .6))continue;
     if(!kept&&Math.abs(offset)>=(box[a+'1']-box[a+'0'])/2)continue;
     hits.push({w,offset,kept,overlap,dist:Math.abs(offset-(k[1]==='1'?1:-1)*w.t/2)})
    }
    if(!hits.length)continue;
    const best=hits.sort((p,q)=>Number(!!q.kept)-Number(!!p.kept)||p.dist-q.dist||q.overlap-p.overlap)[0];
    // A split keeps the original ID on only one half. Include the new
    // collinear sections, dropping deleted or no longer overlapping ones.
    const ids=hits.filter(h=>Math.abs(h.offset-best.offset)<EPS).map(h=>h.w.id).sort();
    links[k]={ids,offset:best.offset}
   }
   if(Object.keys(links).length)obj.wallLinks=links;else delete obj.wallLinks
  }
  for(const r of model().roofs)if(!r.porchOf&&(r.onLv||0)===i){
   bind(r,r,false);
   // A pulled wing can inherit both inside faces from the original
   // corners. Repair only a matching pair of returns on an unedited hip.
   if(r.type!=='hip'||!r.join||r.edited||r.outline||r.on?.length)continue;
   const host=model().roofs.find(h=>h.id===r.join);
   if(!host)continue;
   for(const axis of ['x','y']){
    const cross=axis==='x'?'y':'x';
    const pair=[0,1].map(end=>{
     const k=cross+end,link=r.wallLinks?.[k],sign=end?1:-1;
     const w=walls.find(w=>link?.ids.includes(w.id)&&Math.abs(link.offset+sign*w.t/2)<EPS);
     if(!w||r.ends?.[k])return;
     // Both returns must run from the projecting face to the host.
     const meets=[w.a,w.b].some((p,j)=>{
      const q=j?w.a:w.b,side=axis+(p[axis]<q[axis]?'0':'1');
      return r.wallLinks[side]&&Math.abs(p[axis]+r.wallLinks[side].offset-r[side])<EPS&&
       Math.abs(q[axis]-r[oppositeRoofSide(side)])<EPS&&Math.abs(q[axis]-host[side])<=w.t/2+EPS
     });
     if(meets)return {k,link,offset:sign*w.t/2,line:w.a[cross]}
    });
    if(pair.every(Boolean))for(const {k,link,offset,line} of pair){
     r[k]=line+offset;link.offset=offset
    }
   }
  }
  // An addition can replace the wall below a gable with a partition or
  // open space. Its two return walls still meet the ends of the exterior
  // wall sections carrying the gable. Reuse that face and its movement IDs.
  for(const r of model().roofs){
   const k=singleRoofWall(r);
   if(!k||(r.onLv||0)!==i||r.outline||r.wallLinks?.[k])continue;
   const a=k[0],b=a==='x'?'y':'x',outer=oppositeRoofSide(k),sign=k[1]==='0'?1:-1;
   const corners=[0,1].map(end=>{
    const ids=r.wallLinks?.[b+end]?.ids;
    const points=walls.filter(w=>ids?.includes(w.id)).flatMap(w=>[w.a,w.b]);
    return points.sort((p,q)=>sign*(p[a]-q[a]))[0]
   });
   if(corners.some(p=>!p)||Math.abs(corners[0][a]-corners[1][a])>EPS)continue;
   for(const host of model().roofs){
    if(host===r||host.porchOf||(host.onLv||0)!==i||host.type!=='gable')continue;
    const link=host.wallLinks?.[outer];
    if(!link||sign*(r[outer]-host[outer])<1||sign*(host[outer]-host[k])<=0)continue;
    const supports=walls.filter(w=>link.ids.includes(w.id));
    // A centerline footprint can intentionally tuck a bay under the
    // gable. Only repair an edge at a confirmed exterior finish face.
    if(!supports.every(w=>Math.abs(link.offset-sign*w.t/2)<EPS))continue;
    if(!corners.every(p=>supports.some(w=>[w.a,w.b].some(q=>Math.hypot(q.x-p.x,q.y-p.y)<EPS))))continue;
    r[k]=host[outer];
    r.wallLinks[k]={ids:[...link.ids],offset:link.offset};
    break
   }
  }
  for(const p of levelArr(i,'rooms'))if(p.porch)bind(p,porchBounds(p),true)
 }
}
// Do not let a newly drawn parallel wall capture a linked edge.
function followsRun(r,k,ids,near){
 if((r.onLv||0)!==level()||!r.wallLinks?.[k])return near;
 return linkedRun(r,k,ids)
}
function linkedRun(r,k,ids){
 const link=r.wallLinks?.[k];
 return link&&link.ids.every(id=>ids.has(id))
}
// Both drag modes shorten neighboring walls. Keep their openings in world
// coordinates, then clamp them to the surviving wall spans.
function stationaryOpenings(movedIds){
 const keep=[];
 for(const o of model().openings){
  if(movedIds.has(o.wallId))continue;
  const g=openingGeo(o);
  if(g)keep.push({o,c:g.c})
 }
 return keep
}
function finishMove(movedIds,keep){
 const house=model();
 const gone=new Set(house.walls.filter(w=>!movedIds.has(w.id)&&len(w)<.3).map(w=>w.id));
 if(gone.size){
  house.walls=house.walls.filter(w=>!gone.has(w.id));
  house.openings=house.openings.filter(o=>!gone.has(o.wallId))
 }
 for(const {o,c} of keep){
  const wall=W(o.wallId);
  if(!wall)continue;
  const u=dir(wall);
  o.s=(c.x-wall.a.x)*u.x+(c.y-wall.a.y)*u.y;
  clampO(o)
 }
}

// A whole run carries overlapping rooms. A single segment carries rooms
// contained within its ends. Both respect explicit roof links before proximity.
function moveBoundaries({ax,line,lo,hi,delta,thickness,ids,segment=false,projection}){
 const [axis,along,size,width]=ax==='h'?['y','x','h','w']:['x','y','w','h'];
 const overlaps=(a,b)=>Math.min(b,hi)-Math.max(a,lo)>=.1;
 const contains=(a,b)=>a>=lo-thickness-.1&&b<=hi+thickness+.1;
 const tolerance=thickness/2+.1;
 const roomTolerance=segment?Math.max(EPS,thickness/2+.02):tolerance;
 for(const owner of model().rooms){
  if(owner.porch)continue;
  const parts=RRECTS(owner);
  let resized=false;
  for(const room of parts){
   const a=room[along],b=a+room[width];
   if(!(segment?contains:overlaps)(a,b))continue;
   if(room===projection?.bay){room[axis]+=delta;continue}
   if(Math.abs(room[axis]-line)<roomTolerance){
    room[axis]+=delta;
    room[size]-=delta
   }else if(Math.abs(room[axis]+room[size]-line)<roomTolerance)room[size]+=delta;
   else continue;
   if(room[size]<=EPS)return null
   resized=true
  }
  // The minimum applies to the room, not the strips used to describe it.
  if(resized&&
     Math.max(...parts.map(p=>p[axis]+p[size]))-Math.min(...parts.map(p=>p[axis]))<2-EPS)return null
 }
 let roofMoved=false;
 for(const roof of model().roofs){
  if(roof.porchOf)continue;
  const a=roof[along+'0'],b=roof[along+'1'];
  if(!segment&&!overlaps(a,b))continue;
  if(roof===projection?.roof){
   translateRoof(roof,axis==='x'?delta:0,axis==='y'?delta:0);
   continue
  }
  const span=()=>roof[axis+'1']-roof[axis+'0'];
  const minimum=Math.min(wallRoofMinimum(roof,axis),span());
  for(const k of [axis+'0',axis+'1']){
   const near=(!segment||contains(a,b))&&Math.abs(roof[k]-line)<=tolerance;
   if(!followsRun(roof,k,ids,near))continue;
   resizeWallRoofEdge(roof,k,delta,line,lo,hi);
   roofMoved=true
  }
  if(span()<minimum-1e-8)return null
 }
 return {roofMoved}
}

/* drag a wall: it slides perpendicular, the collinear run moves with it, and everything attached follows */
// Auto chooses an initial ridge. Resizing through a square footprint
// should not turn an existing gable and its dormers through 90 degrees.
function keepWallMoveRidge(r,width,depth){
 if(r.type!=='gable'||r.porchOf||r.join||r.ridge==='x'||r.ridge==='y')return;
 const wasX=width>=depth;
 if(wasX!==(r.x1-r.x0>=r.y1-r.y0))r.ridge=wasX?'x':'y'
}
// A joined shed can be a short extension of the host slope. Allow its
// depth to reach the roof tool's 1 ft minimum, keeping the width guard.
function wallRoofMinimum(r,axis){
 return r.type==='shed'&&r.join&&r.high?.[0]===axis?1:3
}
function resizeWallRoofEdge(r,k,delta,line,lo,hi){
 const width=r.x1-r.x0,depth=r.y1-r.y0;
 followEave(r,k,r[k],delta,line,lo,hi);
 r[k]+=delta;
 keepWallMoveRidge(r,width,depth)
}
// An eave resize carries flush dormers only on that side. An upper
// bearing wall can be drawn manually, without a stacking link.
function followEave(r,k,old,delta,line,lo,hi){
 if(!delta||r.porchOf)return;
 const axis=k[0],along=axis==='x'?'y':'x',li=r.onLv||0;
 for(const dm of model().dormers||[]){
  if(!dm.wall||dm.roof!==r.id)continue;
  const link=r.wallLinks?.[k],sign=k[1]==='1'?1:-1;
  const flush=link&&levelArr(li,'walls').some(w=>link.ids.includes(w.id)&&
   Math.abs(dm[axis]-(old-link.offset+sign*w.t/2))<.01);
  if(flush||Math.abs(dm[axis]-old)<.1)dm[axis]+=delta
 }
 if(li!==level()+1||line==null)return;
 const walls=levelArr(li,'walls'),aligned=p=>Math.abs(p[axis]-line)<.01&&p[along]>=lo-.01&&p[along]<=hi+.01;
 const hosts=walls.filter(w=>isExtW(w)&&aligned(w.a)&&aligned(w.b)&&
  Math.min(Math.max(w.a[along],w.b[along]),r[along+'1'])-Math.max(Math.min(w.a[along],w.b[along]),r[along+'0'])>.1);
 // A generated gable has no upper end wall in the plan. Its old span
 // still carries the ends of the eave walls and abutting partitions.
 const B=(r.type==='gable'||r.type==='hip')&&endStyle(r,k)==='gable'?roofBase(r):null;
 const gable=B&&endSides(B).includes(k)&&!joinedSide(B,k);
 if(!hosts.length&&!gable)return;
 const touches=p=>aligned(p)&&((gable&&p[along]>=B.F[along+'0']-.01&&p[along]<=B.F[along+'1']+.01)||
  hosts.some(w=>p[along]>=Math.min(w.a[along],w.b[along])-.01&&p[along]<=Math.max(w.a[along],w.b[along])+.01));
 // Resolve all endpoints before moving either end of a shared corner.
 const changes=walls.map(w=>({w,a:touches(w.a),b:touches(w.b)}));
 shiftUpperEnds(li,axis,delta,changes.filter(({w,a,b})=>a!==b||a&&hosts.includes(w)))
}
function shiftUpperEnds(li,axis,delta,changes){
 for(const {w,a,b} of changes){
  if(a!==b&&Math.abs(w.a[axis]-w.b[axis])<.01)continue;
  const u=dir(w);
  if(a)w.a={...w.a,[axis]:w.a[axis]+delta};
  if(b)w.b={...w.b,[axis]:w.b[axis]+delta};
  if(w.on){
   const below=levelArr(li-1,'walls').find(o=>o.id===w.on.id);
   if(below&&['a','b'].every(e=>Math.hypot(w[e].x-below[e].x,w[e].y-below[e].y)<.01)){
    w.on.a={...below.a};w.on.b={...below.b}
   }
  }
  if(a===b)continue;
  const v=dir(w);
  for(const o of [...levelArr(li,'openings'),...levelArr(li,'lights')]){
   if(o.wallId!==w.id||!Number.isFinite(o.s))continue;
   const s=o.s*(u.x*v.x+u.y*v.y)-(a?delta*v[axis]:0),h=(o.w||0)/2;
   o.s=Math.max(h,Math.min(len(w)-h,s))
  }
 }
}
// An attached bay interrupts a room edge. Its two shoulders still form one
// facade. Only group a complete rectangular return with its own abutting roof.
function wallBay(w){
 if(!w||!isExtW(w))return;
 const axis=Math.abs(w.a.y-w.b.y)<EPS?'y':Math.abs(w.a.x-w.b.x)<EPS?'x':null;
 if(!axis)return;
 const along=axis==='y'?'x':'y',size=axis==='y'?'h':'w',width=axis==='y'?'w':'h',line=w.a[axis];
 const near=(a,b)=>Math.abs(a-b)<.01;
 for(const room of model().rooms)for(const bay of room.ext||[]){
  const low=bay[along],high=low+bay[width];
  if(room.porch||low<=room[along]+EPS||high>=room[along]+room[width]-EPS)continue;
  const positive=near(line,room[axis]+room[size])&&near(line,bay[axis]);
  if(!positive&&!(near(line,room[axis])&&near(line,bay[axis]+bay[size])))continue;
  const far=line+(positive?1:-1)*bay[size];
  const edge=(a,b,c,d)=>model().walls.find(x=>isExtW(x)&&[x.a,x.b].some((p,i)=>{
   const q=i?x.a:x.b;
   return near(p[along],a)&&near(p[axis],b)&&near(q[along],c)&&near(q[axis],d)
  }));
  const left=edge(room[along],line,low,line),right=edge(high,line,room[along]+room[width],line);
  if(!left||!right||(w!==left&&w!==right))continue;
  const parts=[edge(low,line,low,far),edge(low,far,high,far),edge(high,far,high,line)];
  if(!parts.every(Boolean))continue;
  const base=axis+(positive?'0':'1'),tip=axis+(positive?'1':'0');
  const roof=model().roofs.find(r=>!r.porchOf&&(r.onLv||0)===level()&&r.ends?.[base]==='wall'&&
   Math.abs(r[base]-line)<=w.t/2+.1&&Math.abs(r[tip]-far)<=parts[1].t/2+.1&&
   Math.abs(r[along+'0']-low)<=parts[0].t/2+.1&&Math.abs(r[along+'1']-high)<=parts[2].t/2+.1);
  if(roof)return {left,right,parts,bay,roof}
 }
}
// Match against the original wall faces, before translation. The back
// midpoint owns the attachment even when a long item spans several splits.
function carryWallItems(runs,carried,li=level()){
 if(!runs.length)return;
 const move=(item,back,n)=>{
  for(const {w,x,y} of runs){
   const u=dir(w);
   if(Math.abs(n.x*u.x+n.y*u.y)>EPS)continue;
   const dx=back.x-w.a.x,dy=back.y-w.a.y,s=dx*u.x+dy*u.y;
   if(s<-EPS||s>len(w)+EPS||Math.abs(dx*n.x+dy*n.y-w.t/2)>.001)continue;
   item.x+=x;item.y+=y;carried?.add(item.id);return
  }
 };
 for(const f of levelArr(li,'fix')){
  if(f.kind==='freetub')continue;
  const {P,f:n}=fixFrame(f);move(f,P(0,0),n)
 }
 for(const c of levelArr(li,'cabs')){
  if(!isU(c)||c.free||c.grp)continue;
  move(c,c,cuG(c).n)
 }
 for(const f of levelArr(li,'furn')){
  if(!wallFurniture(f.kind))continue;
  const n=FIXF[(((f.rot||0)/90)%4+4)%4];
  if(n)move(f,{x:f.x-n.x*f.d/2,y:f.y-n.y*f.d/2},n)
 }
}
function carryWallAttachments(runs,roofs,carried){
 carryWallItems(runs,carried);
 carryPorches(runs,roofs)
}
// A porch travels as a unit even when the wall was split or more
// than one side of a wrap was selected.
function carryPorches(runs,roofs=new Set()){
 if(!runs.length)return;
 for(const main of model().rooms){
  if(!main.porch||main.wrapOf)continue;
  const group=porchGroup(main);
  let dx=0,dy=0;
  for(const {w,x,y} of runs){
   const axis=Math.abs(w.a.x-w.b.x)<EPS?'x':Math.abs(w.a.y-w.b.y)<EPS?'y':null;
   if(!axis)continue;
   const along=axis==='x'?'y':'x',lo=Math.min(w.a[along],w.b[along]),hi=Math.max(w.a[along],w.b[along]);
   const meets=r=>{
    const overlap=Math.min(hi,pHi(r,along))-Math.max(lo,pLo(r,along));
    if(overlap<=Math.min(w.t/2,.5))return false; // corner contact only
    return [pLo(r,axis),pHi(r,axis)].some((edge,i)=>{
     const link=r.wallLinks?.[axis+i];
     return link?link.ids.includes(w.id):Math.abs(edge-w.a[axis])<w.t/2+.35
    })
   };
   if(group.some(meets)){dx=x||dx;dy=y||dy}
  }
  if(!dx&&!dy)continue;
  for(const r of group){
   r.x+=dx;r.y+=dy;
   if(r.seed){r.seed.x+=dx;r.seed.y+=dy}
   if(r.wrapWall!=null)r.wrapWall+=r.wrapAt[0]==='x'?dx:dy;
   if(r.noPost)r.noPost=r.noPost.map(([x,y])=>[x+dx,y+dy]);
   for(const roof of model().roofs)if(roof.porchOf===r.id){
    if(!roofs.has(roof.id)){translateRoof(roof,dx,dy);roofs.add(roof.id)}
    roof.__sig=porchSig(roof)
   }
  }
 }
}
function moveWall(id,d,projection=wallBay(W(id))){const w=W(id);if(!w||!d)return true;const u=dir(w),n={x:-u.y,y:u.x},A0={...w.a},onLine=p=>Math.abs((p.x-A0.x)*n.x+(p.y-A0.y)*n.y)<EPS,par=x=>Math.abs(dir(x).x*u.x+dir(x).y*u.y)>.999;
 const chain=new Set(projection?[projection.left,projection.right]:[w]);let grew=true;while(grew){grew=false;for(const x of model().walls){if(chain.has(x)||!par(x)||!onLine(x.a)||!onLine(x.b))continue;if([...chain].some(c=>[c.a,c.b].some(p=>[x.a,x.b].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<EPS)))){chain.add(x);grew=true}}}
 const C=[...chain],sOf=p=>(p.x-A0.x)*u.x+(p.y-A0.y)*u.y;let lo=1e9,hi=-1e9;for(const c of C)for(const p of[c.a,c.b]){lo=Math.min(lo,sOf(p));hi=Math.max(hi,sOf(p))}
 const hits=p=>onLine(p)&&sOf(p)>=lo-EPS&&sOf(p)<=hi+EPS,sh=p=>({x:p.x+n.x*d,y:p.y+n.y*d});
 if(projection)for(const part of projection.parts)chain.add(part);
 const movedIds=new Set([...chain].map(w=>w.id));
 carryWallAttachments([...chain].map(w=>({w,x:n.x*d,y:n.y*d})));
 const keep=stationaryOpenings(movedIds);
 for(const x of model().walls){if(chain.has(x)){x.a=sh(x.a);x.b=sh(x.b);continue}for(const k of['a','b'])if(hits(x[k]))x[k]=sh(x[k])}
 finishMove(movedIds,keep);
 const ax=Math.abs(u.x)>.999?'h':Math.abs(u.y)>.999?'v':null;
 if(!ax)return true;
 const axis=ax==='h'?'y':'x',along=ax==='h'?'x':'y';
 const ext=C.flatMap(q=>[q.a[along],q.b[along]]);
 return !!moveBoundaries({ax,line:A0[axis],lo:Math.min(...ext),hi:Math.max(...ext),
  delta:n[axis]*d,thickness:Math.max(...C.map(q=>q.t)),ids:movedIds,projection})
}

// After several short pulls, the moved wall no longer starts under its host.
// Trace an exterior return to the remaining linked section of the original run.
function projectionHost(w,axis,sign){
 const along=axis==='y'?'x':'y',edge=axis+(sign>0?'1':'0');
 const lo=Math.min(w.a[along],w.b[along]),hi=Math.max(w.a[along],w.b[along]);
 if(!isExtW(w)||hi-lo<1)return;
 for(const roof of model().roofs){
  const link=roof.wallLinks?.[edge];
  if(!link||roof.porchOf||(roof.onLv||0)!==level()||roof[along+'0']>lo+EPS||roof[along+'1']<hi-EPS)continue;
  const line=roof[edge]-link.offset;
  if((w.a[axis]-line)*sign<2-EPS)continue;
  const returns=[w.a,w.b].map(p=>model().walls.find(x=>x!==w&&isExtW(x)&&[x.a,x.b].some((v,i)=>{
   const q=i?x.a:x.b;
   return Math.hypot(v.x-p.x,v.y-p.y)<EPS&&Math.abs(q[along]-p[along])<EPS&&(q[axis]-line)*sign<EPS
  })));
  if(!returns.every(Boolean))continue;
  if(!link.ids.some(id=>{const x=W(id);return x&&[x.a,x.b].some(p=>Math.abs(p[axis]-line)<EPS&&
    (Math.abs(p[along]-lo)<EPS||Math.abs(p[along]-hi)<EPS))}))continue;
  return {roof,line}
 }
}
function coverWallProjection(w,axis,sign,host,line){
 const along=axis==='y'?'x':'y',tip=w.a[axis];
 const lo=Math.min(w.a[along],w.b[along]),hi=Math.max(w.a[along],w.b[along]);
 const bounds=model().roofs.map(r=>roofBase(r).E);
 for(let i=0;i<=6;i++)for(let j=1;j<=4;j++){
  const a=lo+(hi-lo)*i/6,b=line+(tip-line)*j/4;
  if(bounds.some(E=>a>=E[along+'0']&&a<=E[along+'1']&&b>=E[axis+'0']&&b<=E[axis+'1']))continue;
  const far=tip+sign*w.t/2,a0=lo-w.t/2,a1=hi+w.t/2,b0=Math.min(line,far),b1=Math.max(line,far);
  const nr=axis==='y'?addRoofRect(a0,b0,a1,b1,'gable'):addRoofRect(b0,a0,b1,a1,'gable');
  nr.pitch=host.type==='flat'?10:host.pitch;nr.ov=host.ov;nr.th=host.th;copyRoofTails(nr,host);
  if(host.type!=='flat')nr.join=host.id;
  return nr
 }
}
/* drag one wall section: neighbours stay, 90° connector walls are added, and a bump-out gets its own roof joined to the main one */
function moveSeg(id,d){const w=W(id);if(!w||!d)return true;
 const projection=wallBay(w);if(projection)return moveWall(id,d,projection);
 const u=dir(w),n={x:-u.y,y:u.x},A0={...w.a},B0={...w.b},L0=len(w),t=w.t,sh=p=>({x:p.x+n.x*d,y:p.y+n.y*d}),at=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<EPS;
 const onLine=p=>Math.abs((p.x-A0.x)*n.x+(p.y-A0.y)*n.y)<EPS,sOf=p=>(p.x-A0.x)*u.x+(p.y-A0.y)*u.y,par=x=>Math.abs(dir(x).x*u.x+dir(x).y*u.y)>.999;
 const mid={x:(A0.x+B0.x)/2,y:(A0.y+B0.y)/2},pr={x:mid.x+n.x*Math.sign(d)*.6,y:mid.y+n.y*Math.sign(d)*.6},outward=!model().rooms.some(r=>pr.x>r.x&&pr.x<r.x+r.w&&pr.y>r.y&&pr.y<r.y+r.h);
 carryWallAttachments([{w,x:n.x*d,y:n.y*d}]);
 const movedIds=new Set([id]),keep=stationaryOpenings(movedIds),add=[];
 for(const P of[A0,B0]){const att=[];for(const x of model().walls)if(x!==w)for(const k of['a','b'])if(at(x[k],P))att.push({x,k});
  if(att.some(({x})=>par(x)&&onLine(x.a)&&onLine(x.b)))add.push({id:uid('w'),a:{...P},b:sh(P),t,type:w.type});else for(const{x,k}of att){x[k]=sh(P)}}
 for(const x of model().walls)if(x!==w)for(const k of['a','b']){const p=x[k];if(onLine(p)&&sOf(p)>EPS&&sOf(p)<L0-EPS){x[k]=sh(p)}}
 w.a=sh(A0);w.b=sh(B0);model().walls.push(...add);
 finishMove(movedIds,keep);
 const ax=Math.abs(u.x)>.999?'h':Math.abs(u.y)>.999?'v':null;if(!ax)return true;
 const c=ax==='h'?A0.y:A0.x,lo=Math.min(ax==='h'?A0.x:A0.y,ax==='h'?B0.x:B0.y),hi=Math.max(ax==='h'?A0.x:A0.y,ax==='h'?B0.x:B0.y),dd=ax==='h'?n.y*d:n.x*d;
 const moved=moveBoundaries({ax,line:c,lo,hi,delta:dd,thickness:t,ids:movedIds,segment:true});
 if(!moved)return false;
 if(!moved.roofMoved&&outward){
  const axis=ax==='h'?'y':'x',sign=Math.sign(dd),origin=projectionHost(w,axis,sign);
  if(origin)coverWallProjection(w,axis,sign,origin.roof,origin.line);
  else if(Math.abs(d)>=2){
   const near=r=>mid.x>=r.x0-t&&mid.x<=r.x1+t&&mid.y>=r.y0-t&&mid.y<=r.y1+t;
   const host=model().roofs.find(r=>!r.join&&near(r))||model().roofs.find(near);
   if(host)coverWallProjection(w,axis,sign,host,c)
  }
 }
 return true}

return {
 syncWallLinks,followsRun,linkedRun,keepWallMoveRidge,wallRoofMinimum,resizeWallRoofEdge,
 followEave,shiftUpperEnds,wallBay,carryWallItems,carryWallAttachments,carryPorches,moveWall,moveSeg
}
}
