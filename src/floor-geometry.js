// Draw in scene order so upper decks, stairs and porch returns retain their pick targets.
function buildLevelFloors({
 M,LI,LVL,SWP,curLv,isExtW,roofFaces,plane3,lvZ,inPoly,wallGrid,inRm,cellsToRects,EPS,
 stairsAt,drawStairs,floorDepthIn,roomFinish,floorBox,add,elev,roomSurface,m,recCuts,
 garageDoor,openingBottom,openingGeo,rectOf,fdItems,foundationBand,passagePorches,W,
 recGeo,recH,entryDeck,exDeck,porchMain,MAT,FDN,foundation,inRoom,porchDeckReturns,
 porchDeckGeometry,floorMat,porchDeckZ,roomFloor,RRECTS,entryFloorPieces,tag
}){
/* an upper floor as rectangles: the cells its walls close in (and the cells under its rooms), less the stair openings from the floor below. Each side that meets a wall runs on into it, so the floor meets the wall's face with no gap */
function upperFloorRects(LI,holes){const r0=upperFloorRects0(LI,holes,null);if(r0&&r0.length)return r0;
 /* a new level with nothing closed in yet still gets its floor: the footprint of the level below, wherever no lower roof comes down through it */
 let lw;try{lw=SWP||LI-1!==curLv?(LVL()[LI-1].walls||[]):M.walls}catch(e){lw=[]}lw=lw.filter(w=>{try{return isExtW(w)}catch(e){return true}});if(!lw.length)return r0;
 const lowF=M.roofs.filter(r=>!r.porchOf&&Math.min(r.onLv||0,LVL().length-1)<LI).flatMap(r=>{try{return roofFaces(r).faces}catch(e){return[]}}).map(f=>({f,pl:plane3(f[0],f[1],f[2])})).filter(o=>o.pl),zF=lvZ(LI);
 return upperFloorRects0(LI,holes,lw,(x,y)=>!lowF.some(o=>inPoly(o.f,x,y)&&o.pl.a*x+o.pl.b*y+o.pl.c<zF+1))}
function upperFloorRects0(LI,holes,WS,okAt){const G=wallGrid(WS||undefined);if(!G)return null;const{R,x0,y0,nx,ny,B}=G,out=new Uint8Array(nx*ny),st=[];
 for(let i=0;i<nx;i++)for(const j of[0,ny-1]){const k=i+j*nx;if(!B[k]&&!out[k]){out[k]=1;st.push(k)}}for(let j=0;j<ny;j++)for(const i of[0,nx-1]){const k=i+j*nx;if(!B[k]&&!out[k]){out[k]=1;st.push(k)}}
 while(st.length){const k=st.pop(),i=k%nx,j=(k-i)/nx;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+a,jj=j+b;if(ii<0||jj<0||ii>=nx||jj>=ny)continue;const q=ii+jj*nx;if(!B[q]&&!out[q]){out[q]=1;st.push(q)}}}
 const rooms=WS?[]:M.rooms.filter(r=>!r.porch),cells=[];
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=i+j*nx,px=x0+(i+.5)*R,py=y0+(j+.5)*R;if(holes.some(q=>px>q.x0&&px<q.x1&&py>q.y0&&py<q.y1))continue;if(okAt&&!okAt(px,py))continue;if((!B[k]&&!out[k])||rooms.some(r=>inRm(r,px,py)))cells.push(k)}
 if(!cells.length)return[];
 const rs=cellsToRects(G,cells),walls=WS||M.walls;
 /* each side that stops short of a wall runs on to that wall's centerline, so the floor meets the wall with no gap and never shows past its outside face */
 // Project eligible walls once, keeping model order for equal distances.
 for(const axis of ['x','y']){
  const across=axis==='x'?'y':'x',edges=[];
  for(const w of walls){
   if(Math.abs(w.a[axis]-w.b[axis])>=EPS)continue;
   edges.push({center:w.a[axis],reach:w.t/2+.5,
    lo:Math.min(w.a[across],w.b[across]),hi:Math.max(w.a[across],w.b[across])})
  }
  for(const q of rs)for(const sign of [-1,1]){
   const key=axis+(sign<0?'0':'1'),a=q[across+'0'],b=q[across+'1'];
   let best=null;
   for(const edge of edges){
    const d=(edge.center-q[key])*sign;
    if(d<-.05||d>edge.reach||Math.min(edge.hi,b)-Math.max(edge.lo,a)<Math.min(.5,(b-a)/2))continue;
    if(best==null||Math.abs(d)<Math.abs(best-q[key]))best=edge.center
   }
   if(best!=null&&(best-q[key])*sign>0)q[key]=best
  }
 }
 return rs
}

 // upper floors: a floor system under each room
 if(LI>0&&LVL()[LI]!==M.attic){/* the floor of an upper level: everywhere its walls close in, and under every room drawn on it, with the stairs from below left open */const holes=stairsAt(LI-1).cuts,FR=upperFloorRects(LI,holes),deck=floorDepthIn(LI)/12;
  if(FR&&FR.length)for(const q of FR){const c={x:(q.x0+q.x1)/2,y:(q.y0+q.y1)/2},rm=M.rooms.find(r=>!r.porch&&inRm(r,c.x,c.y));tag(rm?{kind:'room',id:rm.id}:null);const finish=rm&&roomFinish(rm),eg=floorBox(q.x0,q.y0,q.x1-q.x0,q.y1-q.y0,deck,finish);add(eg,(!elev&&finish&&roomSurface(rm,finish))||m.floor,c.x,-deck/2,c.y,0,true)}
  else for(const r of M.rooms){if(r.porch)continue;tag({kind:'room',id:r.id});const sh=new THREE.Shape([new THREE.Vector2(r.x,r.y),new THREE.Vector2(r.x+r.w,r.y),new THREE.Vector2(r.x+r.w,r.y+r.h),new THREE.Vector2(r.x,r.y+r.h)]);for(const q of holes){sh.holes.push(new THREE.Path([new THREE.Vector2(q.x0,q.y0),new THREE.Vector2(q.x0,q.y1),new THREE.Vector2(q.x1,q.y1),new THREE.Vector2(q.x1,q.y0)]))}const eg=new THREE.ExtrudeGeometry(sh,{depth:deck,bevelEnabled:false});eg.rotateX(Math.PI/2);add(eg,m.floor,0,0,0,0,true)}}
 drawStairs(LI);
 const floorCuts=LI===0?recCuts(true):[];
 if(LI===0)for(const o of M.openings){
  if(!garageDoor(o)||openingBottom(o)>=.12)continue;
  const g=openingGeo(o);if(!g||Math.min(Math.abs(g.u.x),Math.abs(g.u.y))>.001)continue;
  const {p0,p1,n,w}=g;
  floorCuts.push({...rectOf([p0,p1].flatMap(p=>[-w.t/2,w.t/2].map(d=>({x:p.x+n.x*d,y:p.y+n.y*d})))),threshold:openingBottom(o)})
 }
 if(LI===0&&M.fdn?.type==='basement')for(const q of fdItems())if(q.kind==='stair'){
  const points=foundationBand(q,q.t);floorCuts.push(rectOf(points))
 }
 const landings=LI===0?passagePorches():new Map(),porchFaces=[];
 for(const entry of landings.values()){
  porchFaces.push(...entry.faces);
  for(const [x0,x1,y0,y1] of [entry.rect,entry.bay])floorCuts.push({x0,x1,y0,y1})
 }
 for(const o of M.openings)if(o.rec){
  const wall=W(o.wallId),entry=recGeo(o,wall,recH()),deck=entry&&entryDeck(wall,entry);
  if(deck)landings.set(o.id,deck)
 }
 const entriesByRoom=new Map();
 for(const entry of landings.values()){
  if(!entriesByRoom.has(entry.r))entriesByRoom.set(entry.r,[]);
  entriesByRoom.get(entry.r).push(entry)
 }
 for(const r of M.rooms){if(LI>0&&!r.porch)continue;tag({kind:r.porch?'pdeck':'room',id:r.id});if(r.porch){const deck=exDeck(porchMain(r)||r).value.pattern,dk=elev?(MAT.deck1??=new THREE.MeshBasicMaterial({color:'#ffffff'})):
   // Hex material colors are already converted to linear light by Three.
   m===MAT.color?(m.deck??=new THREE.MeshStandardMaterial({color:'#bdb6aa',roughness:.95})):
   (MAT.deck0??=new THREE.MeshStandardMaterial({color:new THREE.Color('#bdb6aa').convertSRGBToLinear(),roughness:.95}));/* with a brick or stone base the rowlock border is the edge of the floor: the deck stops where it starts, so the two never share a surface */const fc=(FDN().face||'parged'),ins=fc==='brick'||fc==='stone'?7/12:0,entries=entriesByRoom.get(r)||[],op=k=>{
   if(entries.some(e=>e.side===k))return 0;
   if(LI===0&&foundation){
    const q=foundation.skirts.find(q=>q.rooms.includes(r.id)&&q.o[k[0]]===(k[1]==='0'?-1:1));
    return q?(q.vt?8/12-q.proj:0)-q.shift:0
   }
   if(!ins)return 0;
   const m2=k==='y0'?{x:r.x+r.w/2,y:r.y-.6}:k==='y1'?{x:r.x+r.w/2,y:r.y+r.h+.6}:k==='x0'?{x:r.x-.6,y:r.y+r.h/2}:{x:r.x+r.w+.6,y:r.y+r.h/2};return inRoom(m2.x,m2.y)||M.rooms.some(o=>o.porch&&o!==r&&m2.x>o.x&&m2.x<o.x+o.w&&m2.y>o.y&&m2.y<o.y+o.h)?0:ins/* against the other part of a wrap the floor runs straight on */},i0=op('x0'),i1=op('x1'),j0=op('y0'),j1=op('y1');
   if(LI===0&&foundation)porchDeckReturns(r,foundation.skirts,entries,i0,i1,j0,j1);
   add(porchDeckGeometry(r.x+i0,r.y+j0,r.w-i0-i1,r.h-j0-j1,entries),(!elev&&deck&&floorMat(deck))||dk,r.x+i0+(r.w-i0-i1)/2,porchDeckZ-.25,r.y+j0+(r.h-j0-j1)/2,0,!elev,true)}else{
   const floor=roomFloor(r,LI),mat=(!elev&&floor.finish&&roomSurface(r,floor.finish,floor.type==='slab'))||m.floor;
   // Keep the slab continuous to the threshold when it meets the garage door.
   const cuts=floorCuts.filter(c=>c.threshold==null||floor.top>c.threshold+.001);
   for(const q of RRECTS(r))for(const p of entryFloorPieces(q,cuts)){
    const geo=floorBox(p.x,p.y,p.w,p.h,floor.depth,floor.finish,r);

    add(geo,mat,p.x+p.w/2,floor.top-floor.depth/2,p.y+p.h/2,0,false)
   }
  }
 }
 tag(null);
 return {landings,porchFaces}
}
