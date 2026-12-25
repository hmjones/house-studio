function createDormerGeometry({
 RF,eaveRunsFB,rakeEdgesFB,tailSlab,slab,exDormer,sweptHip,dormerT,exWallType,
 elev,finishTex,paint,dormerLevel,dormerHostLevel,levelArr,lvZ,dormerReach,dormerInside,boxUV,
 TDECK,masonryDetails,RPL,lines,winParts,LVL,masonryCourses,hatch2d,dormerCeiling,dormerCeilingSides,
 m,add,tailMesh,buildTails,roofSkin,hatchProfile,addHatch,
 tag,addLines,recordRoof
}){
 // Limit the tail layout to the exposed part of the dormer, before it meets the host slope.
 function tailLayout(dm,{toW,W,E,d,zt,hP,m,faces,frame,insetF,insetS,studF,studS}){
  if(!dm.tails||dm.tails==='none')return null;
  const a=toW(-W/2,0,0),b=toW(W/2,0,0),F={...E};
  const front=d.x>0?'x1':d.x<0?'x0':d.y>0?'y1':'y0';
  const back=front[0]+(front[1]==='0'?'1':'0');
  const axis=front[0]==='x'?0:1,lateral=1-axis,side=lateral?'y':'x';
  F[front]=a[axis];
  F[back]=toW(0,Math.max(.5,(zt-.85-hP)/m),0)[axis];
  F[side+'0']=Math.min(a[lateral],b[lateral]);
  F[side+'1']=Math.max(a[lateral],b[lateral]);
  const runs=eaveRunsFB(faces,E,F);
  for(const q of runs){
   const face=q.k===front;
   q.dormerPlate={run:q.ov+(face?insetF:insetS),width:face?studF:studS,bearing:face?frame.front:frame.side}
  }
  return runs.length?{Bd:{E,F,dormer:true},runs,rakes:rakeEdgesFB(faces,E)}:null
 }

 return function drawDormer(dm,G3,preview=false){
  const{faces,E,th,toW,W,D,hP,zt,u,d,curb,pd,m:ms}=G3;
  // exposed tails on a dormer work as on any roof: the slab stops at the dormer's walls, tails and barge rafters carry the deck past them
  const DT=tailLayout(dm,G3);
  // The siding reaches the deck, above the framing that carries the rafters.
  const kR=(DT?TDECK:th*.7)*(dm.type==='shed'?1:Math.sqrt(1+pd*pd))+.01,ztw=zt-kR;
  const roofTag={kind:'dormer',id:dm.id,dm:dm.id,plate:G3.frame.front??ztw,sidePlate:G3.frame.side??ztw};
  tag(roofTag);
  const{V,L:LN,TE}=DT?tailSlab(DT.Bd,faces,DT.runs,DT.rakes,G3.frame.thickness):slab(faces,th*.7,E);
  if(DT)tailMesh(buildTails(dm,DT.Bd,faces,DT.runs,DT.rakes,G3.frame.thickness));
  if(V.length){roofSkin(V,faces,E,exDormer(dm).value,sweptHip(dm));addLines(new THREE.LineSegments((()=>{const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(LN,3));return lg})(),m.edge))}
  if(!preview)recordRoof(faces,TE);
  const P3=(t,q,h)=>{const w=toW(t,q,h);return[w[0],w[2],w[1]]},mesh=(T,mat)=>{const g4=new THREE.BufferGeometry();g4.setAttribute('position',new THREE.Float32BufferAttribute(T,3));g4.computeVertexNormals();add(g4,mat,0,0,0)};
  const DTY=dormerT(dm),tF=DTY.tF,tS=DTY.tS,frontType=exWallType(DTY.fty),sideType=exWallType(DTY.sty),
   mF=elev?m.wall:finishTex(frontType.finish,false),mS=elev?m.wall:finishTex(sideType.finish,false),
   /* inside the dormer the walls are painted drywall, like the rooms; siding only outside */mI=paint,inZ=(-u.y*d.x+u.x*d.y)>0?5:4,mFI=elev?mF:[0,1,2,3,4,5].map(i=>i===inZ?mI:mF),/* the window opening's sides, head and sill inside are drywall returns, not siding; only the wall's outer corners keep the siding */mFIo=keep=>elev?mF:[0,1,2,3,4,5].map(i=>i===inZ||(i<4&&i!==keep)?mI:mF),
   // An empty plan is a drawing datum, not a new dormer floor.
   planLv=dormerLevel(G3),floorLv=planLv>dormerHostLevel(G3)&&!levelArr(planLv,'walls').length&&!levelArr(planLv,'rooms').length?dormerHostLevel(G3):planLv,
   FZ=lvZ(floorLv),qW=dormerReach(dm,G3,levelArr(floorLv,'walls'),floorLv),qE=Math.max(tF+.3,Math.min(D,qW+.2)),qFl=Math.max(tF+.3,qW+.4),
   /* each inside face lines up with the end of the room's wall where that wall stops just short of it, so the wall turns the corner into the dormer with no notch */
   {TIN,QE}=dormerInside(dm,G3,qW,qE);/* the side walls run through the room wall's thickness, covering the ends of its opening; the floor runs on into the room's own floor *//* back to the room's wall, the way the plan shows it */
  const dbox=(s0,s1,z0,z1,mat,thk,off=0,edges=false)=>{const l=s1-s0,hh=z1-z0;if(l<.01||hh<.01)return;const c=toW((s0+s1)/2,tF/2-off,0);add(boxUV(l,hh,thk,s0,z0),mat,c[0],z0+hh/2,c[1],-Math.atan2(u.y,u.x),true,edges?'trim':false)};
  const z0w=hP+curb,z1w=z0w+dm.h,hw=dm.w/2,wo=G3.wo,wa=wo-hw,wb=wo+hw,base=G3.wall?hP-th-.02:hP-.4;/* a wall dormer's front is the house wall carried on up from its top */
  tag({kind:'dwall',id:dm.id+':f',dm:dm.id});
  const DMS=masonryDetails(dm,frontType),axisStart=dm.x*u.x+dm.y*u.y;
  const frontU=t=>DMS?(u.x+u.y)*(axisStart+t):t;
  // Above a full-height story the dormer opens into the roof space.
  // Only a floor within that space needs a floor patch and deep returns.
  const hostZ=q=>G3.bands?Math.max(...G3.bands.map(b=>b.c+b.m*q)):hP+ms*q;
  // Match the 4-foot plan cut used by dormerReach. Low knee walls
  // still have usable floor space beneath the window.
  const attic=Math.min(RPL(G3.hit.r),hP-th)>FZ+4;
  const bF=G3.wall?Math.min(base,G3.wallJoin.top):elev?base:attic?Math.min(hP-.01,hostZ(tF)-th-.01):Math.min(base,FZ);
  const ci=G3.wallJoin?.half??W/2;
  if(DMS||(G3.wall&&!elev&&ci>-wa&&ci>wb)){
   // Continue the house wall at the front and the sloping ceiling inside.
   // Keep masonry courses in building coordinates through the eave and gable.
   const quad=(pts,mat,uv=(t,q,h)=>[frontU(t),h])=>{
    const T=[],U=[];
    for(const k of[0,1,2,0,2,3,0,2,1,0,3,2]){
     const p=pts[k];T.push(...P3(...p));U.push(...uv(...p))
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(T,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
    geo.computeVertexNormals();add(geo,mat,0,0,0)
   };
   const panel=(a,b,q,lo,hi,mat)=>{
    if(b-a>.001&&hi-lo>.001)quad([[a,q,lo],[b,q,lo],[b,q,hi],[a,q,hi]],mat)
   };
   const zIn=G3.wall?Math.max(bF,hP+ms*tF-th):bF;
   for(const [a,b] of [[-W/2,wa],[wb,W/2]]){
    panel(a,Math.min(-ci,b),0,base,ztw,mF);
    panel(Math.max(a,-ci),Math.min(b,ci),0,bF,ztw,mF);
    panel(Math.max(ci,a),b,0,base,ztw,mF);
    panel(a,b,tF,zIn,ztw,mI)
   }
   if(DMS){
    for(const [lo,hi] of [[bF,z0w],[z1w,ztw]]){
     panel(wa,wb,0,lo,hi,mF);panel(wa,wb,tF,lo,hi,mI)
    }
    // Wrap the veneer from the outside edge to the sheathing, then finish
    // the return in drywall. The opening can straddle the wall below.
    const j=wa+.002,k=wb-.002;
    for(const [q0,q1,mat] of [[0,DMS.V,mF],[DMS.V,tF,mI]]){
     if(q1<=q0)continue;
     for(const t of [j,k])quad([[t,q0,z0w],[t,q1,z0w],[t,q1,z1w],[t,q0,z1w]],mat,(t,q,h)=>[q,h]);
     for(const h of [z0w+.002,z1w-.002])quad([[j,q0,h],[k,q0,h],[k,q1,h],[j,q1,h]],mat,(t,q)=>[frontU(t),q])
    }
    for(const t of [wa,wb])lines([...P3(t,0,z0w),...P3(t,0,z1w)]);
    if(elev)for(const t of [-W/2,W/2])lines([...P3(t,0,base),...P3(t,0,ztw)])
   }
  }else{
   dbox(-W/2,wa,bF,ztw,mFIo(1),tF);dbox(wb,W/2,bF,ztw,mFIo(0),tF)
  }
  if(!DMS){
   if(z0w>bF+.01)dbox(wa,wb,bF,z0w,mFIo(-1),tF);
   if(ztw>z1w+.01)dbox(wa,wb,z1w,ztw,mFIo(-1),tF)
  }
  if(!elev&&!attic){tag({kind:'dormer',id:dm.id,dm:dm.id});const fl=qFl-tF,tm=(TIN['1']-TIN['-1'])/2,c=toW(tm,tF+fl/2,0);add(new THREE.PlaneGeometry(TIN['1']+TIN['-1']+.02,fl).rotateX(-Math.PI/2),m.floor,c[0],FZ+.015,c[1],-Math.atan2(u.y,u.x),false);tag({kind:'dwall',id:dm.id+':f',dm:dm.id})}
  tag({kind:'dwin',id:dm.id,dm:dm.id});
  const headLimit=(a,b,q)=>ztw+(DMS&&dm.type==='gable'?pd*Math.max(0,W/2-Math.max(Math.abs(a),Math.abs(b))):pd*Math.min(0,q))-.02;
  winParts(wa,wb,z0w,z1w,{...dm,type:'window'},(s0,s1,z0,z1,mat,thk,off=0,...r)=>{
   const lim=headLimit(s0,s1,tF/2-off-(thk||0)/2);
   if(z1>lim){const h=z1-z0;if(h<.35){z0-=z1-lim;z1=lim}else z1=lim}
   dbox(s0,s1,z0,z1,mat,thk,off,...r)
  },tF,frontType,DMS);
  if(elev&&frontType?.finish&&!['paint','stucco'].includes(frontType.finish.kind)){const exp=(frontType.finish.exp||5)/12,lz=lvZ(Math.min((G3.hit.r.onLv)||0,LVL().length-1)),z0h=lz+Math.floor((bF-lz)/exp)*exp,ztop=dm.type==='gable'?(t=>zt-kR+pd*Math.max(0,W/2-Math.abs(t))):(()=>ztw);
   const openings=DMS?[[wa,wb,z0w,z1w]]:[[wa-.3,wb+.3,z0w-.35,z1w+.52]],HP=[];
   if(DMS)masonryCourses(wa,wb,z0w,z1w,DMS,openings,P3,HP,headLimit);
   const detailLength=HP.length;
   const hs=hatch2d(frontType.finish,-W/2,W/2,z0h,zt+pd*W/2,[[-1e3,1e3,-1e3,bF+.01],...openings],ztop,DMS?axisStart:0);
   for(let i=0;i<hs.length;i+=2)HP.push(...P3(hs[i],-.012,hs[i+1]));
   addHatch(HP,frontType.finish.kind,detailLength)
  }
  tag({kind:'dwall',id:dm.id+':f',dm:dm.id});// the window's head trim and cap stay under the roof, which falls as it runs out past the wall, instead of showing through it
  if(dm.type==='gable'){const k=kR,A=[-W/2,zt-k],B=[W/2,zt-k],C=[0,zt+pd*W/2-k];/* the gable is the front wall carried up: same siding, its courses counted from the ground like the wall below, seen from both sides */
   const T=[],U=[];for(const tri of[[A,B,C],[A,C,B]])for(const[t,h]of tri){T.push(...P3(t,0,h));U.push(frontU(t),h)}const g4=new THREE.BufferGeometry();g4.setAttribute('position',new THREE.Float32BufferAttribute(T,3));g4.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g4.computeVertexNormals();add(g4,mF,0,0,0)}// the gable stops under the roof, not at its shingles
  const ceiling=dormerCeiling(dm,G3),Dc=ceiling.end,zc=dm.type==='shed'?zt+pd*Dc:zt;
  /* each side wall: its outside face, and its inside face the wall's thickness in */
  const meshUV=(T,U,mat)=>{const g4=new THREE.BufferGeometry();g4.setAttribute('position',new THREE.Float32BufferAttribute(T,3));g4.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g4.computeVertexNormals();add(g4,mat,0,0,0)};
  /* a wall dormer's side walls are solid: from the sloped ceiling up to the dormer's ceiling, siding outside, drywall inside, closed all round, so a cutaway shows them cut like any wall rather than as loose flaps */
  // Follow the actual roof under the dormer cheeks. A single chord here
  // would leave daylight between the siding and a curved main roof.
  const breaks=[0];
  if(G3.bands)for(let i=1;i<G3.bands.length;i++){
   const a=G3.bands[i-1],b=G3.bands[i],q=(a.c-b.c)/(b.m-a.m);
   if(q>breaks[breaks.length-1]+.00001&&q<Dc-.00001)breaks.push(q)
  }
  breaks.push(Dc);
  if(elev){
   // Only the outside of each cheek carries siding. Stop at the line
   // where the dormer deck's underside meets the host roof surface.
   const strips=[],top=q=>zt-kR+(zc-zt)*q/Dc;
   for(let i=1;i<breaks.length;i++){
    const a=breaks[i-1],b=breaks[i],ha=top(a)-hostZ(a),hb=top(b)-hostZ(b);
    if(ha<=0&&hb<=0)continue;
    const end=hb<0?a+(b-a)*ha/(ha-hb):b;
    strips.push([[a,hostZ(a)],[end,hostZ(end)],[end,top(end)],[a,top(a)]])
   }
   for(const sd of [-1,1])hatchProfile(sideType.finish,strips,(q,h)=>P3(sd*(W/2+.012),q,h),-dm.x*d.x-dm.y*d.y)
  }
  const curvedCheek=(t,mat,start,offset)=>{
   const T=[],U=[],top=q=>zt-kR+(zc-zt)*q/Dc,bot=q=>Math.min(top(q),hostZ(q)-offset);
   for(let i=1;i<breaks.length;i++){
    const a=Math.max(start,breaks[i-1]),b=breaks[i];if(b<=a)continue;
    const Q=[[a,bot(a)],[b,bot(b)],[b,top(b)],[a,top(a)]];
    for(const k of [0,1,2,0,2,3,0,2,1,0,3,2]){
     const [q,h]=Q[k];T.push(...P3(t,q,h));U.push(-Math.sign(t)*q,h)
    }
   }
   meshUV(T,U,mat)
  };
  const hostThickness=RF(dm.roof)?.th||.75;
  const CHS=(G3.wall||attic)&&!elev;if(CHS){const kk=hostThickness/* the roof slab's thickness is measured plumb */+.01,bot=q=>hostZ(q)-kk,top=q=>zt-kR+(zc-zt)*q/Math.max(.01,Dc);
   for(const sd of[-1,1]){tag({kind:'dwall',id:dm.id+':s'+sd,dm:dm.id});const to=sd*W/2,ti=sd*(W/2-tS),thR=hostThickness,/* the inside face starts at the inside of the front wall: the stretch through the wall's thickness is hidden in it */Q=[[tF,bot(tF)],[Dc,Math.min(bot(Dc),top(Dc)-.01)],[Dc,top(Dc)],[tF,top(tF)]],/* outside it starts on the roof's top, inside at the sloped ceiling */QO=[[0,bot(0)+thR],[Dc,Math.min(bot(Dc)+thR,top(Dc)-.01)],[Dc,top(Dc)],[0,top(0)]];
    const face=(t,mat,flip,PQ)=>{const T=[],U=[];for(const k of(flip?[0,2,1,0,3,2]:[0,1,2,0,2,3])){const[q,h]=PQ[k];T.push(...P3(t,q,h));U.push(q*sd*-1,h)}meshUV(T,U,mat)};
    if(G3.bands){curvedCheek(to,mS,0,.01);curvedCheek(ti,mI,tF,kk)}
    else{face(to,mS,sd<0,QO);face(ti,mI,sd>0,Q)}
    /* the rim: bottom along the sloped ceiling, top under the dormer roof, and the back end */const R=[],RU=[];/* the bottom lies on the sloped ceiling and the front end inside the house wall, so only the top and back close it */for(const i of[1,2]){const[q0,h0]=Q[i],[q1,h1]=Q[(i+1)%4],[o0,g0]=QO[i],[o1,g1]=QO[(i+1)%4];const A=P3(to,o0,g0),B=P3(to,o1,g1),C=P3(ti,q1,h1),D2=P3(ti,q0,h0);for(const v of[A,B,C,A,C,D2,A,C,B,A,D2,C])R.push(...v);for(let j=0;j<12;j++)RU.push(0,0)}meshUV(R,RU,mI)}}
  for(const sd of[-1,1])for(const t0 of[sd*W/2,sd*(W/2-tS)]){if(CHS)continue;tag({kind:'dwall',id:dm.id+':s'+sd,dm:dm.id});const out=t0===sd*W/2,t=out||elev?t0:sd*(TIN[sd]-.004),qE=out?0:QE[sd];
   if(G3.bands&&(out||elev)){curvedCheek(t,mS,0,.02);continue}
   if(out||elev){const V=[[0,base],[0,zt-kR],[Dc,zc-kR],[0,base],[Dc,zc-kR],[Dc,hP+ms*Dc-.4]],T=[],U=[];/* both windings, so the face shows from either side whatever the material */for(const i of [0,1,2,3,4,5,0,2,1,3,5,4]){const[q,h]=V[i];T.push(...P3(t,q,h));U.push(q*sd*-1,h)}meshUV(T,U,mS);continue}
   /* the inside face runs from the floor up to the dormer's ceiling, back to the room's wall */
   const top=q=>zt-kR+(zc-zt)*q/Math.max(.01,Dc),bot=q=>hostZ(q)-hostThickness/* the roof slab's thickness is measured plumb */-.01,/* down to the underside of the main roof, so it meets the sloped ceiling with no gap */poly=G3.wall?(()=>{/* a wall dormer: below the sloped ceiling the house wall is the room's wall, so the returns only run down to the ceiling line, not to the floor */const bt=q=>Math.max(FZ,bot(q));/* back to where the sloped ceiling rises to meet the dormer's ceiling */let lo=tF,hi=Dc;if(bt(hi)<top(hi))return[[tF,Math.max(FZ,Math.min(bt(tF),RPL(G3.hit.r)))],[Dc,bt(Dc)],[Dc,top(Dc)],[tF,top(tF)]];for(let i=0;i<30;i++){const m=(lo+hi)/2;if(bt(m)<top(m))lo=m;else hi=m}/* at the front it comes down to the plate, where the house wall stops, so no ledge shows */return[[tF,bt(tF)],[lo,top(lo)],[tF,top(tF)]]})():[[tF,FZ],[qE,FZ],...(qE<Dc-.05?[[qE,Math.max(FZ,bot(qE))],...breaks.filter(q=>q>qE&&q<Dc).map(q=>[q,Math.max(FZ,bot(q))]),...(bot(Dc)<top(Dc)-.01?[[Dc,bot(Dc)]]:[]),[Dc,top(Dc)]]:[[qE,top(qE)]]),[tF,top(tF)]];
   const tri=THREE.ShapeUtils.triangulateShape(poly.map(p=>new THREE.Vector2(p[0],p[1])),[]),T=[],U=[];for(const c of tri)for(const k of[...c,...[c[0],c[2],c[1]]]){const[q,h]=poly[k];T.push(...P3(t,q,h));U.push(q,h)}meshUV(T,U,mI)}
  // The lining shares the opening and cheek faces. At the back of a
  // shed, differing roof thicknesses can leave a small vertical return.
  if(!elev&&(ceiling.flat||dm.type==='shed')){
   const {cut,top,host}=ceiling;
   const [left,right]=dormerCeilingSides(dm,G3,CHS,TIN);
   if(cut>tF+.01){
    tag(roofTag);
    const T=[],U=[];
    const strip=(a,b,za,zb)=>{
     for(const [t,q,h] of [[left,a,za],[right,a,za],[right,b,zb],[left,a,za],[right,b,zb],[left,b,zb]]){
      T.push(...P3(t,q,h));U.push(t,q)
     }
    };
    if(top(tF)>ztw+.001)strip(tF,tF,ztw,top(tF));
    strip(tF,cut,top(tF),top(cut));
    if(top(cut)>host(cut)+.001)strip(cut,cut,top(cut),host(cut));
    meshUV(T,U,mI)
   }
  }
  tag(roofTag);
  const E3=[];const seg=(a,b)=>E3.push(...a,...b);
  for(const sd of[-1,1]){const t=sd*W/2;seg(P3(t,-.005,hP),P3(t,-.005,ztw));for(let i=1;i<breaks.length;i++)seg(P3(t,breaks[i-1],hostZ(breaks[i-1])),P3(t,breaks[i],hostZ(breaks[i])))}
  if(dm.type!=='gable')seg(P3(-W/2,-.005,ztw),P3(W/2,-.005,ztw));// the wall's top edge is under the roof, not on top of it
  for(const[a,b]of[[[wa,z0w],[wb,z0w]],[[wb,z0w],[wb,z1w]],[[wb,z1w],[wa,z1w]],[[wa,z1w],[wa,z0w]]])seg(P3(a[0],-.005,a[1]),P3(b[0],-.005,b[1]));
  if(!preview)lines(E3)};
}
