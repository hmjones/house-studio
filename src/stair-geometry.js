// Flights, ceiling openings and the floor above share one layout per stair.
// Discard the index with the scene so level and stair edits always take effect.
function createStairGeometry({
 M,m,MAT,elev,add,stairLayout,stairFootprint,stairSide,stairGuardRuns,TREAD_FIN,dir,len,stairs,tag
}){
 const levels=new Map();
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
 function drawStairs(LI){
  /* stairs: treads with a nosing, painted risers and stringers, a drywall soffit under each flight, landings, newels, handrails and balusters; on the floor above, a guard rail round the open edges of the hole */
  const smat=c=>elev?m.frame:(MAT['st'+c]||(MAT['st'+c]=new THREE.MeshStandardMaterial({color:new THREE.Color(c).convertSRGBToLinear(),roughness:.55,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}))),ironM=elev?m.edge&&m.frame:smat('#25272a');
  const beam=(P0,P1,w,h,mat,edges='trim')=>{const dx=P1[0]-P0[0],dy=P1[1]-P0[1],dz=P1[2]-P0[2],hl=Math.hypot(dx,dz),Lg=Math.hypot(hl,dy);if(Lg<.01)return;const g=new THREE.BoxGeometry(Lg,h,w);g.rotateZ(Math.atan2(dy,hl));g.rotateY(-Math.atan2(dz,dx));g.translate((P0[0]+P1[0])/2,(P0[1]+P1[1])/2,(P0[2]+P1[2])/2);add(g,mat,0,0,0,0,true,edges)};
  const post=(x,y,z0,z1,s,mat,turned)=>{if(z1-z0<.05)return;if(!turned){add(new THREE.BoxGeometry(s,z1-z0,s),mat,x,(z0+z1)/2,y,0,true,'trim');add(new THREE.BoxGeometry(s+.08,.1,s+.08),mat,x,z1+.05,y,0,true,'trim');return}
   const H=z1-z0,r=s/2,pr=[[0,0],[r,0],[r,.18*H],[r*.7,.22*H],[r*.82,.3*H],[r*.55,.42*H],[r*.5,.62*H],[r*.72,.72*H],[r*.6,.8*H],[r,.84*H],[r,H],[0,H]];add(new THREE.LatheGeometry(pr.map(([a,b])=>new THREE.Vector2(Math.max(.001,a),b)),20),mat,x,z0,y,0,true,false);add(new THREE.SphereGeometry(r*.9,16,10),mat,x,z1+r*.5,y,0,true,false)};
  const bal=(x,y,z0,z1,sty,ang)=>{const h=z1-z0;if(h<.05)return;if(sty==='iron'){add(new THREE.CylinderGeometry(.03,.03,h,8),ironM,x,z0+h/2,y,0,true,false);return}
   if(sty==='turned'){const r=.07,pr=[[0,0],[r,0],[r,.2*h],[r*.55,.26*h],[r*.75,.45*h],[r*.42,.62*h],[r*.55,.72*h],[r,.78*h],[r,h],[0,h]];add(new THREE.LatheGeometry(pr.map(([a,b])=>new THREE.Vector2(Math.max(.001,a),b)),10),m.frame,x,z0,y,0,true,false);return}
   add(new THREE.BoxGeometry(.105,h,.105),m.frame,x,z0+h/2,y,ang||0,true,false)};
  /* a flat polygon in the plane of a flight (t along it, z up), given a thickness across it at offset q */
  const panel=(f,pts,q,th,mat)=>{const sh=new THREE.Shape(pts.map(([t,z])=>new THREE.Vector2(t,z)));const g=new THREE.ExtrudeGeometry(sh,{depth:th,bevelEnabled:false}).toNonIndexed(),P=g.attributes.position;for(let i=0;i<P.count;i++){const t=P.getX(i),z=P.getY(i),k=q-th/2+P.getZ(i);P.setXYZ(i,f.S.x+f.d.x*t+f.p.x*k,z,f.S.y+f.d.y*t+f.p.y*k)}g.deleteAttribute('normal');g.computeVertexNormals();add(g,mat,0,0,0,0,true,'trim')};
  for(const {st,L,rects} of stairsAt(LI).entries){
   tag({kind:'stair',id:st.id});
   const c=L.c,rr=c.r/12,tr=L.tr,w=L.w,tw=smat((TREAD_FIN[st.fin||'oak']||TREAD_FIN.oak)[0]),nose=1.25/12,tth=1/12,sty=st.bal||'square',tn=st.newel==='turned';
   for(const f of L.flights){const P=(t,q,z)=>[f.S.x+f.d.x*t+f.p.x*q,z,f.S.y+f.d.y*t+f.p.y*q],ang=-Math.atan2(f.d.y,f.d.x),z0=f.g0*rr;
    for(let i=1;i<=f.k;i++){const t=(i-1)*tr,zt=(f.g0+i)*rr,zb=(f.g0+i-1)*rr;
     /* riser i, then tread i on top of it (the last riser lands on the landing or the floor above) */
     const rc=P(t+.03,0,(zb+zt-tth)/2);add(new THREE.BoxGeometry(.06,Math.max(.02,zt-zb-tth),w-.02),m.frame,rc[0],rc[1],rc[2],ang,true,'trim');
     if(i<f.k){const tc=P(t+tr/2-nose/2,0,zt-tth/2);add(new THREE.BoxGeometry(tr+nose,tth,w),tw,tc[0],tc[1],tc[2],ang,true,'trim')}}
    /* stringers both sides and the soffit underneath, all following the slope */
    const sl=rr/tr,top=(f.g0+f.k)*rr,ds=.78,sb=t=>z0+rr+t*sl-ds;
    for(const sd of[-1,1]){const q=sd*(w/2+.04),T1=f.run;const pts=[[-nose,z0],[-nose,z0+rr+.25],[T1,top+.25],[T1,top-ds-.1],[Math.max(0,(z0-sb(0))/sl),z0]];if(sb(0)>=z0)pts.splice(4,1,[0,sb(0)]);panel(f,pts,q,.08,m.frame)}
    if(sb(0)<z0){const t0=(z0-sb(0))/sl,g=new THREE.BufferGeometry(),A=P(t0,-w/2,z0),B=P(t0,w/2,z0),C=P(f.run,w/2,sb(f.run)),D=P(f.run,-w/2,sb(f.run));g.setAttribute('position',new THREE.Float32BufferAttribute([...A,...B,...C,...A,...C,...D],3));g.computeVertexNormals();add(g,m.wall,0,0,0,0,true,false)}
    /* railings */
    for(const sd of[-1,1]){const kind=stairSide(st,f,sd,w);if(kind==='none')continue;const q=sd*(w/2-.12),rz=t=>z0+rr+t*sl+2.83;
     if(kind==='wall'){const q2=sd*(w/2-.22);beam(P(-.3,q2,rz(-.3)),P(f.run+.3,q2,rz(f.run+.3)),.125,.125,tw,false);continue}
     const t0=.18,t1=f.run,first=f.g0===0;
     if(sty==='wall'){panel(f,[[0,z0],[0,z0+rr+2.9],[t1,z0+rr+2.9+t1*sl],[t1,top]],q,.375,m.wall);beam(P(0,q,z0+rr+2.95),P(t1,q,z0+rr+2.95+t1*sl),.46,.1,tw);continue}
     beam(P(t0,q,rz(t0)),P(t1,q,rz(t1)),.21,.21,tw);
     for(let i=1;i<f.k;i++)for(const fr of[.25,.75]){const t=(i-1)*tr+tr*fr;if(t<t0+.1)continue;const p=P(t,q,0);bal(p[0],p[2],(f.g0+i)*rr,rz(t)-.1,sty,ang)}
     if(first){const p=P(t0,q,0);post(p[0],p[2],z0,rz(t0)+.6,.29,tw===m.frame?m.frame:m.frame,tn)}
     const pe=P(t1,q,0);post(pe[0],pe[2],top,top+3.2,.29,m.frame,tn)}}
   /* landings: a platform enclosed below, with a finished top, and guard rails on its open sides */
   for(const ld of L.landings){const lw=ld.x1-ld.x0,lh=ld.y1-ld.y0;add(new THREE.BoxGeometry(lw,ld.z-tth,lh),m.wall,(ld.x0+ld.x1)/2,(ld.z-tth)/2,(ld.y0+ld.y1)/2,0,true,'trim');add(new THREE.BoxGeometry(lw+.02,tth,lh+.02),tw,(ld.x0+ld.x1)/2,ld.z-tth/2,(ld.y0+ld.y1)/2,0,true,'trim');
    const fr=rects.slice(0,L.flights.length),open=(x,y)=>!fr.some(q=>x>q.x0-.02&&x<q.x1+.02&&y>q.y0-.02&&y<q.y1+.02)&&!M.walls.some(x2=>{const u=dir(x2),Lw=len(x2),s2=(x-x2.a.x)*u.x+(y-x2.a.y)*u.y;return s2>-x2.t&&s2<Lw+x2.t&&Math.abs((x-x2.a.x)*-u.y+(y-x2.a.y)*u.x)<x2.t/2+.35});
    for(const[a,b,o]of[[{x:ld.x0,y:ld.y0},{x:ld.x1,y:ld.y0},[0,-1]],[{x:ld.x1,y:ld.y0},{x:ld.x1,y:ld.y1},[1,0]],[{x:ld.x1,y:ld.y1},{x:ld.x0,y:ld.y1},[0,1]],[{x:ld.x0,y:ld.y1},{x:ld.x0,y:ld.y0},[-1,0]]]){const Lg=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/Lg,uy=(b.y-a.y)/Lg,mx=(a.x+b.x)/2+o[0]*.3,my=(a.y+b.y)/2+o[1]*.3;if(!open(mx,my))continue;
     const ax=a.x-o[0]*.12,ay=a.y-o[1]*.12,bx=b.x-o[0]*.12,by=b.y-o[1]*.12;if(sty==='wall'){add(new THREE.BoxGeometry(Lg,3,.375),m.wall,(ax+bx)/2,ld.z+1.5,(ay+by)/2,-Math.atan2(uy,ux),true,'trim');beam([ax,ld.z+3.05,ay],[bx,ld.z+3.05,by],.46,.1,tw);continue}
     beam([ax,ld.z+3,ay],[bx,ld.z+3,by],.21,.21,tw);const nb=Math.max(1,Math.round(Lg/.33));for(let i=1;i<nb;i++){const t=i*Lg/nb;bal(ax+ux*t,ay+uy*t,ld.z,ld.z+2.9,sty,-Math.atan2(uy,ux))}post(ax,ay,ld.z,ld.z+3.2,.29,m.frame,tn);post(bx,by,ld.z,ld.z+3.2,.29,m.frame,tn)}}}
  /* on the floor above: a guard round the hole */
  for(const {st,L,rects} of stairsAt(LI-1).entries){
   tag({kind:'stair',id:st.id});
   const tw=smat((TREAD_FIN[st.fin||'oak']||TREAD_FIN.oak)[0]),sty=st.bal||'square',tn=st.newel==='turned';
   for(const r of stairGuardRuns(st,L,rects)){const Lg=Math.hypot(r.B.x-r.A.x,r.B.y-r.A.y),ux=(r.B.x-r.A.x)/Lg,uy=(r.B.y-r.A.y)/Lg,ang=-Math.atan2(uy,ux);
    if(sty==='wall'){add(new THREE.BoxGeometry(Lg,3,.375),m.wall,(r.A.x+r.B.x)/2,1.5,(r.A.y+r.B.y)/2,ang,true,'trim');beam([r.A.x,3.05,r.A.y],[r.B.x,3.05,r.B.y],.46,.1,tw);continue}
    beam([r.A.x,3,r.A.y],[r.B.x,3,r.B.y],.21,.21,tw);add(new THREE.BoxGeometry(Lg,.12,.21),m.frame,(r.A.x+r.B.x)/2,.06,(r.A.y+r.B.y)/2,ang,true,'trim');
    const nb=Math.max(1,Math.round(Lg/.33));for(let i=1;i<nb;i++){const t=i*Lg/nb;bal(r.A.x+ux*t,r.A.y+uy*t,.12,2.9,sty,ang)}post(r.A.x,r.A.y,0,3.2,.29,m.frame,tn);post(r.B.x,r.B.y,0,3.2,.29,m.frame,tn)}}
  tag(null)
 }
 return {stairsAt,drawStairs}
}
