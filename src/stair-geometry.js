// Distances run from the first riser toward the landing. Project walls
// onto that axis so a break in the wall leaves only the exposed part guarded.
function stairRailRuns(st,f,w,walls){
 const sides=[-1,1].map(sd=>{
  const set=(sd<0?st.railL:st.railR)||'auto',spans=[];
  for(const wall of walls){
   const rel=p=>{const x=p.x-f.S.x,y=p.y-f.S.y;return {t:x*f.d.x+y*f.d.y,q:sd*(x*f.p.x+y*f.p.y)}};
   const a=rel(wall.a),b=rel(wall.b);
   if(Math.abs(a.q-b.q)>.01)continue;
   const face=(a.q+b.q-wall.t)/2;
   if(face<w/2-wall.t/2-.03||face>w/2+.25)continue;
   const lo=Math.min(a.t,b.t),hi=Math.max(a.t,b.t);
   if(hi<=0||lo>=f.run)continue;
   spans.push({a:lo<=wall.t/2?0:lo,b:hi>=f.run-wall.t/2?f.run:hi,face})
  }
  return {sd,set,spans,runs:[],enclosed:spans.length>0}
 });
 // Compare both sides over the same distances, including partial walls.
 const stops=[...new Set([0,f.run,...sides.flatMap(s=>s.spans.flatMap(r=>[r.a,r.b]))])].sort((a,b)=>a-b);
 for(let i=1;i<stops.length;i++){
  const a=stops[i-1],b=stops[i],mid=(a+b)/2;
  const faces=sides.map(s=>Math.min(...s.spans.filter(r=>r.a<=mid&&r.b>=mid).map(r=>r.face)));
  sides.forEach((side,j)=>{
   const {runs,set}=side,face=faces[j],against=Number.isFinite(face),other=sides[1-j].set;
   if(!against)side.enclosed=false;
   // An open guard supplies the handrail. Between walls prefer the right.
   const needsRail=other==='none'||(other==='auto'&&Number.isFinite(faces[1-j])&&side.sd===1);
   const kind=set!=='auto'?set:!against?'open':needsRail?'wall':'none';
   const last=runs.at(-1),offset=against?face:w/2;
   if(last&&last.kind===kind&&(kind!=='wall'||Math.abs(last.face-offset)<.01))last.b=b;
   else runs.push({a,b,kind,face:offset})
  })
 }
 return sides
}

// Project the stairwell through both faces of crossing partitions. Keep
// these cuts local to the build so moving a flight restores the old wall.
function stairWallCuts(walls,stairsAt,level,{len,dir,isExtW,clipPoly,parea}){
 const cuts=new Map(),entries=[...stairsAt(level).entries,...stairsAt(level-1).entries];
 if(!entries.length)return cuts;
 for(const w of walls){
  const length=len(w);
  if(length<1e-6||isExtW(w))continue;
  const u=dir(w),n={x:-u.y,y:u.x},half=w.t/2;
  const point=(t,q)=>[w.a.x+t*u.x+q*n.x,w.a.y+t*u.y+q*n.y,0];
  const slab=[point(0,-half),point(length,-half),point(length,half),point(0,half)];
  for(const {st,L,rects} of entries)rects.forEach((r,i)=>{
   const f=L.flights[i];
   if(f&&Math.abs(u.x*f.d.x+u.y*f.d.y)>.9999)return;
   // A landing beside a wall may touch its finish without crossing it.
   if(!f&&((Math.abs(u.x)>.9999&&(w.a.y<=r.y0||w.a.y>=r.y1))||
           (Math.abs(u.y)>.9999&&(w.a.x<=r.x0||w.a.x>=r.x1))))return;
   let poly=clipPoly(slab,-1,0,r.x0);
   poly=clipPoly(poly,1,0,-r.x1);
   poly=clipPoly(poly,0,-1,r.y0);
   poly=clipPoly(poly,0,1,-r.y1);
   if(poly.length<3||parea(poly)<.001)return;
   const ts=poly.map(([x,y])=>(x-w.a.x)*u.x+(y-w.a.y)*u.y);
   // Allow for the projecting tread ends and skirt boards.
   const a=Math.max(0,Math.min(...ts)-.11),b=Math.min(length,Math.max(...ts)+.11);
   let sill=0;
   if(st.lv===level){
    if(f){
     const t=Math.min(...poly.map(([x,y])=>(x-f.S.x)*f.d.x+(y-f.S.y)*f.d.y));
     sill=Math.max(0,(f.g0+1+t/L.tr)*L.c.r/12-.78)
    }else sill=L.landings[i-L.flights.length].z-1/12
   }
   if(!cuts.has(w.id))cuts.set(w.id,[]);
   cuts.get(w.id).push({a,b,sill,A:{x:point(a,0)[0],y:point(a,0)[1]},B:{x:point(b,0)[0],y:point(b,0)[1]}})
  })
 }
 return cuts
}

// Flights, ceiling openings and the floor above share one layout per stair.
// Discard the index with the scene so level and stair edits always take effect.
function createStairGeometry({
 M,m,MAT,elev,add,stairLayout,stairFootprint,stairGuardRuns,TREAD_FIN,cabinetOak,dir,len,stairs,tag
}){
 const levels=new Map(),arrivals=new Map();
 function stairsAt(level){
  if(!levels.has(level)){
   const entries=[],cuts=[];
   for(const st of stairs){
    if(st.lv!==level)continue;
    const L=stairLayout(st),rects=stairFootprint(L);
    entries.push({st,L,rects});
    cuts.push(...rects)
   }
   levels.set(level,{entries,cuts})
  }
  return levels.get(level)
 }
 const finishes=new Map();
 function wood(key){
  if(elev||m!==MAT.color)return m.frame;
  if(key==='paint')return m.frame;
  if(!finishes.has(key)){
   const id='stairWood_'+key;
   const material=MAT[id]??=cabinetOak().clone();
   material.color.set(({oak:'#d5a676',white:'#f6e8d8',walnut:'#845434',ebony:'#392f29'})[key]||TREAD_FIN.oak[0]);
   material.roughness=.4;
   finishes.set(key,material)
  }
  return finishes.get(key)
 }
 // Sweep a moulding section between two plumb ends. Its grain runs
 // along the rail, including the raked section between newels.
 function mould(a,b,profile,mat,edges='trim'){
  const dx=b[0]-a[0],dz=b[2]-a[2],L=Math.hypot(dx,dz);
  if(L<.001)return;
  const shape=new THREE.Shape(profile.map(([x,y])=>new THREE.Vector2(x/12,y/12)));
  const geo=new THREE.ExtrudeGeometry(shape,{depth:L,bevelEnabled:false});
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++){
   const q=p.getX(i),h=p.getY(i),t=p.getZ(i);
   uv.setXY(i,(q+h)*.5+a[0]*.23,t*.18+a[2]*.17);
   p.setXYZ(i,a[0]+(t*dx+q*dz)/L,a[1]+t*(b[1]-a[1])/L+h,a[2]+(t*dz-q*dx)/L)
  }
  geo.computeVertexNormals();add(geo,mat,0,0,0,0,true,edges)
 }
 const classic=[[-.8,-1.25],[.8,-1.25],[.8,-1.03],[.65,-.91],[.65,-.61],[.91,-.3],[1.18,-.13],[1.26,.25],[1.2,.65],[.96,.97],[.54,1.13],[-.54,1.13],[-.96,.97],[-1.2,.65],[-1.26,.25],[-1.18,-.13],[-.91,-.3],[-.65,-.61],[-.65,-.91],[-.8,-1.03]];
 const modern=[[-1,-.9],[1,-.9],[1.1,-.8],[1.1,.8],[1,.9],[-1,.9],[-1.1,.8],[-1.1,-.8]];
 function drawStairs(LI){
  const ironM=elev||m!==MAT.color?m.frame:(MAT.stairIron??=new THREE.MeshStandardMaterial({color:'#292724',metalness:.55,roughness:.36}));
  let profile,railMat,newel;
  const rail=(a,b)=>mould(a,b,profile,railMat);
  const posts=new Map();
  const box=(x,y,z,s,h,mat)=>add(new THREE.BoxGeometry(s,h,s),mat,x,z+h/2,y,0,true,'trim');
  const lathe=(x,y,z,pts,mat)=>add(new THREE.LatheGeometry(pts.map(([r,h])=>new THREE.Vector2(r,h)),16),mat,x,z,y,0,true,false);
  function post(x,y,z0,z1){
   const key=Math.round(x*1000)+','+Math.round(y*1000),prev=posts.get(key);
   posts.set(key,{x,y,z0:Math.min(z0,prev?.z0??z0),z1:Math.max(z1,prev?.z1??z1),newel,railMat})
  }
  function finishPosts(){
   for(const {x,y,z0,z1,newel,railMat} of posts.values()){
    const h=z1-z0;
    if(newel==='plain'){box(x,y,z0,.28,h,railMat);continue}
    if(newel==='turned'){
     box(x,y,z0,.31,h*.26,m.frame);
     lathe(x,y,z0,[[.155,h*.26],[.12,h*.28],[.15,h*.31],[.145,h*.34],[.088,h*.37],[.078,h*.42],[.115,h*.49],[.11,h*.53],[.07,h*.68],[.084,h*.72],[.127,h*.75],[.127,h*.77],[.105,h*.78],[.15,h*.8]],m.frame);
     box(x,y,z0+h*.8,.31,h*.2,m.frame);
     box(x,y,z1,.35,.045,railMat);
     lathe(x,y,z1,[[.1,.045],[.075,.085],[.12,.135],[.136,.2],[.117,.265],[.07,.307],[0,.325]],railMat);
     continue
    }
    box(x,y,z0,.315,h,m.frame);
    box(x,y,z0,.385,.7,m.frame);box(x,y,z0+.7,.404,.055,m.frame);
    box(x,y,z0+.755,.356,.05,m.frame);
    box(x,y,z1-.59,.347,.055,m.frame);
    box(x,y,z1,.365,.055,m.frame);box(x,y,z1+.055,.43,.075,railMat);
    box(x,y,z1+.13,.362,.035,railMat)
   }
   posts.clear()
  }
  function bal(x,y,z0,z1,sty){
   const h=z1-z0;if(h<.05)return;
   if(sty==='iron'){
    box(x,y,z0,.045,h,ironM);box(x,y,z0,.105,.044,ironM);box(x,y,z0+.044,.075,.06,ironM);
   }else if(sty==='turned'){
    box(x,y,z0,.113,h*.21,m.frame);
    lathe(x,y,z0,[[.056,.21*h],[.04,.235*h],[.061,.255*h],[.046,.28*h],[.036,.32*h],[.064,.39*h],[.06,.44*h],[.029,.68*h],[.032,.73*h],[.054,.755*h],[.04,.78*h],[.055,.8*h]],m.frame);
    box(x,y,z0+h*.8,.113,h*.2,m.frame)
   }else box(x,y,z0,.103,h,m.frame)
  }
  function setup(st){
   newel=st.newel||'box';profile=st.railProfile==='modern'?modern:classic;
   railMat=wood(!st.railFin||st.railFin==='match'?st.fin||'oak':st.railFin)
  }
  function guard(ax,ay,bx,by,z,sty,shoe=false,existing=[]){
   const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy);
   if(L<.02)return;
   const a=[ax,z+3,ay],b=[bx,z+3,by],angle=-Math.atan2(dy,dx);
   if(sty==='wall'){
    add(new THREE.BoxGeometry(L,3,.375),m.wall,(ax+bx)/2,z+1.5,(ay+by)/2,angle,true,'trim');
    beam([ax,z+3.05,ay],[bx,z+3.05,by],.46,.1,railMat);return
   }
   rail(a,b);
   if(shoe)add(new THREE.BoxGeometry(L,.12,.21),m.frame,(ax+bx)/2,z+.06,(ay+by)/2,angle,true,'trim');
   const n=Math.ceil(Math.max(0,L-.32)/.36);
   for(let i=1;i<n;i++){
    const t=(.16+i*(L-.32)/n)/L;
    bal(ax+t*dx,ay+t*dy,z+(shoe?.12:0),z+2.96,sty)
   }
   for(const [x,y] of [[ax,ay],[bx,by]]){
    if(!existing.some(p=>Math.hypot(p.x-x,p.y-y)<.18))post(x,y,z,z+3.28)
   }
  }
  const beam=(P0,P1,w,h,mat,edges='trim')=>{const dx=P1[0]-P0[0],dy=P1[1]-P0[1],dz=P1[2]-P0[2],hl=Math.hypot(dx,dz),Lg=Math.hypot(hl,dy);if(Lg<.01)return;const g=new THREE.BoxGeometry(Lg,h,w);g.rotateZ(Math.atan2(dy,hl));g.rotateY(-Math.atan2(dz,dx));g.translate((P0[0]+P1[0])/2,(P0[1]+P1[1])/2,(P0[2]+P1[2])/2);add(g,mat,0,0,0,0,true,edges)};
  /* a flat polygon in the plane of a flight (t along it, z up), given a thickness across it at offset q */
  const panel=(f,pts,q,th,mat)=>{const sh=new THREE.Shape(pts.map(([t,z])=>new THREE.Vector2(t,z)));const g=new THREE.ExtrudeGeometry(sh,{depth:th,bevelEnabled:false}),P=g.attributes.position;for(let i=0;i<P.count;i++){const t=P.getX(i),z=P.getY(i),k=q-th/2+P.getZ(i);P.setXYZ(i,f.S.x+f.d.x*t+f.p.x*k,z,f.S.y+f.d.y*t+f.p.y*k)}g.deleteAttribute('normal');g.computeVertexNormals();add(g,mat,0,0,0,0,true,'trim')};
  for(const {st,L,rects} of stairsAt(LI).entries){
   tag({kind:'stair',id:st.id});
   setup(st);
   const ends=[];
   arrivals.set(st,ends);
   const c=L.c,rr=c.r/12,tr=L.tr,w=L.w,tw=wood(st.fin||'oak'),nose=1/12,tth=1/12,sty=st.bal||'square';
   for(const f of L.flights){
    const P=(t,q,z)=>[f.S.x+f.d.x*t+f.p.x*q,z,f.S.y+f.d.y*t+f.p.y*q],ang=-Math.atan2(f.d.y,f.d.x),z0=f.g0*rr;
    const sl=rr/tr,top=(f.g0+f.k)*rr,ds=.78,sb=t=>z0+rr+t*sl-ds;
    const sides=stairRailRuns(st,f,w,M.walls);
    const left=-w/2-(sides[0].enclosed?0:.105),right=w/2+(sides[1].enclosed?0:.105);
    for(let i=1;i<=f.k;i++){
     const t=(i-1)*tr,zt=(f.g0+i)*rr,zb=zt-rr;
     const rc=P(t+.03,0,(zb+zt-tth)/2);
     add(new THREE.BoxGeometry(.06,zt-zb-tth,w),m.frame,...rc,ang,true,'trim');
     // A single eased edge across each step, including the arrival nosing.
     const back=i<f.k?tr*12:0;
     mould(P(t,left,zt),P(t,right,zt),[[-1,-.7],[-.92,-.91],[-.7,-1],[back,-1],[back,0],[-.7,0],[-.92,-.09],[-1,-.3]],tw)
    }
    const foot=Math.max(0,(z0-sb(0))/sl);
    for(const {sd,runs,enclosed} of sides){
     const closed=enclosed||sty==='wall',pts=[];
     if(closed)pts.push([-nose,z0+rr+.24],[f.run,top+.24]);
     else for(let i=0;i<f.k-1;i++){
      const z=z0+(i+1)*rr-tth;
      pts.push([i*tr,z],[(i+1)*tr,z])
     }
     pts.push([f.run,top-ds],[foot,z0]);
     if(foot>0)pts.push([closed?-nose:0,z0]);
     panel(f,pts,sd*(w/2+.04),.08,m.frame);
     for(const {a,b,kind,face} of runs){
      if(kind==='none')continue;
      const rz=t=>z0+rr+t*sl+2.86;
      if(kind==='wall'){
       const length=b-a,q=sd*(face-.235);
       rail(P(a,q,rz(a)),P(b,q,rz(b)));
       for(const t of [a,b])beam(P(t,q,rz(t)),P(t,sd*face,rz(t)),.14,.14,railMat);
       const count=Math.max(1,Math.ceil(length/4));
       for(let j=0;j<count;j++){
        const t=a+length*(j+.5)/count;
        beam(P(t,q,rz(t)-.05),P(t,sd*face,rz(t)-.29),.05,.05,ironM);
        beam(P(t,sd*(face-.035),rz(t)-.29),P(t,sd*face,rz(t)-.29),.16,.19,ironM)
       }
       continue
      }
      const q=sd*(w/2-.16),t0=a>0?a+.16:f.g0===0?.2:-.16,t1=b<f.run?b-.16:f.run+(f.g0+f.k===c.n?0:.16);
      if(t1<=t0)continue;
      if(sty==='wall'){
       panel(f,[[a,z0+a*sl],[a,rz(a)+.04],[b,rz(b)+.04],[b,z0+b*sl]],q,.375,m.wall);
       beam(P(a,q,rz(a)+.09),P(b,q,rz(b)+.09),.46,.1,railMat);continue
      }
      rail(P(t0,q,rz(t0)),P(t1,q,rz(t1)));
      const count=Math.ceil(tr/.42);
      for(let i=1;i<f.k;i++)for(let j=0;j<count;j++){
       const t=(i-1+(j+.5)/count)*tr;
       if(t<t0+.25||t>t1-.25)continue;
       const p=P(t,q,0);bal(p[0],p[2],(f.g0+i)*rr,rz(t)-.035,sty)
      }
      for(const t of [t0,t1]){
       const p=P(t,q,0);
       if(t===t1&&b===f.run&&f.g0+f.k===c.n){
        // Share a single post between the upper guard and the raked rail.
        const [x,,y]=P(t,sd*(w/2-.08),0);
        post(x,y,top,top+3.28);ends.push({x,y})
       }else post(p[0],p[2],t===t0&&a===0?z0:t===t1&&b===f.run?top:z0+rr*(1+Math.floor(t/tr)),rz(t)+.32)
      }
     }
    }
    const g=new THREE.BufferGeometry(),A=P(foot,-w/2,z0),B=P(foot,w/2,z0),C=P(f.run,w/2,sb(f.run)),D=P(f.run,-w/2,sb(f.run));
    g.setAttribute('position',new THREE.Float32BufferAttribute([...A,...B,...C,...A,...C,...D],3));g.computeVertexNormals();add(g,m.wall,0,0,0,0,true,false)
   }
   /* landings: a platform enclosed below, with a finished top, and guard rails on its open sides */
   for(const ld of L.landings){const lw=ld.x1-ld.x0,lh=ld.y1-ld.y0;add(new THREE.BoxGeometry(lw,ld.z-tth,lh),m.wall,(ld.x0+ld.x1)/2,(ld.z-tth)/2,(ld.y0+ld.y1)/2,0,true,'trim');add(new THREE.BoxGeometry(lw+.02,tth,lh+.02),tw,(ld.x0+ld.x1)/2,ld.z-tth/2,(ld.y0+ld.y1)/2,0,true,'trim');
    const fr=rects.slice(0,L.flights.length),open=(x,y)=>!fr.some(q=>x>q.x0-.02&&x<q.x1+.02&&y>q.y0-.02&&y<q.y1+.02)&&!M.walls.some(x2=>{const u=dir(x2),Lw=len(x2),s2=(x-x2.a.x)*u.x+(y-x2.a.y)*u.y;return s2>-x2.t&&s2<Lw+x2.t&&Math.abs((x-x2.a.x)*-u.y+(y-x2.a.y)*u.x)<x2.t/2+.35});
    // A return stair's two flights share this edge. Sampling the midpoint
    // alone would put a guard across both flights when the gap is wide.
    const x=ld.x0,X=ld.x1,y=ld.y0,Y=ld.y1;
    for(const [a,b,ox,oy] of [[[x,y],[X,y],0,-1],[[X,y],[X,Y],1,0],[[X,Y],[x,Y],0,1],[[x,Y],[x,y],-1,0]]){
     const d=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/d,uy=(b[1]-a[1])/d;
     const n=Math.ceil(d*12);let start=null;
     for(let i=0;i<=n;i++){
      const t=(i+.5)*d/n;
      if(i<n&&open(a[0]+ux*t+ox*.3,a[1]+uy*t+oy*.3)){
       if(start==null)start=i*d/n;
      }else if(start!=null){
       const end=i*d/n;
       if(end-start>.4){
        const p=start===0?.16:start-.16,q=i===n?d-.16:end+.16;
        guard(a[0]+ux*p-ox*.16,a[1]+uy*p-oy*.16,a[0]+ux*q-ox*.16,a[1]+uy*q-oy*.16,ld.z,sty)
       }
       start=null
      }
     }
    }
   }
   finishPosts()
  }
  for(const {st,L,rects} of stairsAt(LI-1).entries){
   tag({kind:'stair',id:st.id});setup(st);
   for(const {A,B} of stairGuardRuns(st,L,rects))guard(A.x,A.y,B.x,B.y,0,st.bal||'square',true,arrivals.get(st));
   finishPosts()
  }
  tag(null)
 }
 return {stairsAt,drawStairs}
}
