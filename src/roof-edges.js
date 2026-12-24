// Sample the highest surface below a point. Rebuild the planes with each porch or roof pass.
function createRoofSampler(roofs,roofFaces,plane3){
 let surfaces;
 return ({x,y},limit=Infinity,exclude=null)=>{
  if(!surfaces){
   surfaces=[];
   for(const roof of roofs)for(const face of roofFaces(roof).faces){
    if(face.length<3)continue;
    const plane=plane3(face[0],face[1],face[2]);
    if(plane)surfaces.push({roof,face,plane,depth:(roof.th||.75)+.1})
   }
  }
  let oz=null,oth=.75;
  for(const {roof,face,plane,depth} of surfaces){
   if(roof===exclude)continue;
   let inside=false;
   for(let i=0,j=face.length-1;i<face.length;j=i++){
    const a=face[i],b=face[j];
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside
   }
   if(!inside)continue;
   const z=plane.a*x+plane.b*y+plane.c;
   if(z<limit&&(oz==null||z>oz)){oz=z;oth=depth}
  }
  return {height:oz,depth:oth}
 }
}

function buildRoofEdges({
  m,elev,add,foundation,sweepSteps,MAT,eaveRuns,roofOwner,roofFaces,rakeProud,chopEnd,
  chopPoly,chopShape,coveringMaterial,exRoof,buildTails,joinedRakeTrim,dormerHoleFaces,
  roomEaveFaces,rakeEdges,plane3,roofFaceAt,finishTex,hatchProfile,roofs,tag
}){
 // Keep each run list for this scene only. Framing, gutters and deck cuts
 // must all see the same clipped eaves.
 const cache=new Map();
 function runsFor(r){
  if(!cache.has(r))cache.set(r,eaveRuns(r));
  return cache.get(r)
 }
 // where a gable has no rake overhang, the boxed eave ends in a shaped end panel (a pork chop) or a bird box
 for(const r of roofs){if(r.type!=='gable'||!r.eend||r.eend==='none'||(r.tails&&r.tails!=='none')||(r.rov==null?r.ov:r.rov)>.05)continue;const runs=runsFor(r);if(!runs.length)continue;tag({kind:'roof',id:roofOwner(r),rid:r.id});const{B}=roofFaces(r),F=B.F||B.E,th=r.th||.75,PT=[],PR=[];
  const pr=(A,prof,Wp,w0,w1)=>{const tri=THREE.ShapeUtils.triangulateShape(prof.map(p=>new THREE.Vector2(p[0],p[1])),[]);for(let i=0;i<prof.length;i++){const m2=prof[i],n2=prof[(i+1)%prof.length];A.push(...Wp(w0,...m2),...Wp(w1,...m2),...Wp(w1,...n2),...Wp(w0,...m2),...Wp(w1,...n2),...Wp(w0,...n2))}for(const c of tri)for(const w of[w0,w1])A.push(...Wp(w,...prof[c[0]]),...Wp(w,...prof[c[1]]),...Wp(w,...prof[c[2]]))};
  for(const q of runs){if(q.ov<.2)continue;const m=q.m,zE=q.z,zs=zE-th,ov=q.ov,Wp=(s2,o,h)=>[(q.ax?q.v:s2)+q.o.x*o,h,(q.ax?s2:q.v)+q.o.y*o];
   // the eave box gets a level soffit, so its end reads as the classic chop
   pr(PT,[[-ov,zE+m*ov-th],[0,zs],[-ov,zs]],Wp,q.a,q.b);
   if(r.eend==='bird')for(const[k,dir]of[[(q.ax?'y':'x')+'0',-1],[(q.ax?'y':'x')+'1',1]]){if(Math.abs(B.E[k]-F[k])>.5||Math.abs((dir<0?q.a:q.b)-B.E[k])>.05)continue;const s0=F[k]+dir*rakeProud(r,F,k);// against the finished face, brick included
    // a small box that wraps the corner onto the gable wall, capped with its own little roof sloping away from the wall
    const P2=ov*.8,Lr=ov+.9,cm=.5,Wb=(o,t,h)=>Wp(s0+dir*t,o,h);
    pr(PT,[[0,zs],[P2,zs],[P2,zE],[0,zE+P2*cm]],(o,t,h)=>Wb(o,t,h),-Lr,0);
    pr(PR,[[-.04,zE+P2*cm+.02],[P2+.06,zE-.04],[P2+.06,zE+.04],[-.04,zE+P2*cm+.1]],(o,t,h)=>Wb(o,t,h),-Lr-.04,.06)}
   // boxed eave end: a wide rake board runs down the gable and flares into a flat panel that closes the end of the eave box, with a quarter-round lower edge
   // boxed eave end: a wide rake board down the gable, and a flat panel under it, shaped in the editor, closing the end of the eave box
   if(r.eend==='chop')for(const[k,dir]of[[(q.ax?'y':'x')+'0',-1],[(q.ax?'y':'x')+'1',1]]){const C=chopEnd(r,q,B,F,k,dir);if(!C)continue;const s0=C.s0,rk=C.rk;
    pr(PT,[...rk.map(([a,h])=>[a,h-.02]),...rk.slice().reverse().map(([a,h])=>[a,h-.02-C.BW])],Wp,s0+dir*.06,s0-dir/12);
    pr(PT,chopPoly(C,chopShape(r,C)),Wp,s0+dir*.06,s0-dir/12);
    pr(PT,[[-ov,zE+m*ov-th],[0,zs],[-ov,zs]],Wp,s0+dir*.06,s0-dir/12);// the panel always closes the end of the eave box, even where the drawn shape is narrower
}}
  const mk=(A,mt)=>{if(!A.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(A,3));g.computeVertexNormals();add(g,mt,0,0,0,0,true,false)};
  mk(PT,m.extTrim);mk(PR,coveringMaterial(m,exRoof(r).value));tag(null)}
 // exposed rafter tails under the eaves
 const tailMat=()=>m===MAT.color?m.extTrim:MAT['tailD'+(elev?1:0)]||(MAT['tailD'+(elev?1:0)]=elev?new THREE.MeshBasicMaterial({color:'#ffffff',side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:new THREE.Color('#e9e4d8').convertSRGBToLinear(),roughness:.85,side:THREE.DoubleSide}));
 const rakeTrim=joinedRakeTrim(roofs);
 const tailMesh=P=>{if(!P.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.computeVertexNormals();add(g,tailMat(),0,0,0,0,true,false)};
 for(const r of roofs){if(!r.tails||r.tails==='none')continue;const runs=runsFor(r);if(!runs.length)continue;tag({kind:'roof',id:roofOwner(r),rid:r.id});const{B,faces:F0}=roofFaces(r),faces=dormerHoleFaces(r,roomEaveFaces(r,F0),elev);tailMesh(buildTails(r,B,faces,runs,rakeEdges(r),r.th||.75,rakeTrim.get(r)));tag(null)}
 const sampleRoof=createRoofSampler(roofs,roofFaces,plane3);
 // gutters and downspouts
 {const zg=foundation?-foundation.F.ffh:0;
  for(const r of roofs){if(!r.gutter||r.gutter==='none')continue;const runs=runsFor(r);if(!runs.length)continue;tag({kind:'roof',id:roofOwner(r),rid:r.id});
   const half=r.gutter==='half',col=r.guc||'#f3f1ec',key='gut'+col+(elev?1:0),mat=MAT[key]||(MAT[key]=elev?new THREE.MeshBasicMaterial({color:'#ffffff',side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:new THREE.Color(col).convertSRGBToLinear(),roughness:.45,metalness:half&&col==='#b8734a'?.35:.15,side:THREE.DoubleSide}));
   const I=1/12,P=[];// one geometry per roof
   // the profile across the gutter: o out from the fascia, h down from the top
   const prof=half?(()=>{const n=elev?6:14,R=3*I,c=3.1*I,pts=[];for(let i=0;i<=n;i++){const t=Math.PI+Math.PI*i/n;pts.push([c+R*Math.cos(t),R*Math.sin(t)])}pts.push([6.35*I,.05*I],[6.4*I,.25*I],[6.2*I,.35*I]);pts.unshift([.1*I,.25*I]);return pts})()
    :[[0,.15*I],[0,-4.5*I],[3.4*I,-4.5*I],[3.9*I,-4.3*I],[4.2*I,-3.6*I],[4.4*I,-2.9*I],[4.9*I,-2.5*I],[5*I,-1.6*I],[5*I,-.5*I],[5.4*I,-.3*I],[5.4*I,.05*I]].map(([o,h])=>[o,h]);
   const t=.03*I*8,inner=prof.map((p,i)=>{const a=prof[Math.max(0,i-1)],b=prof[Math.min(prof.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;return[p[0]-dy/L*t,p[1]+dx/L*t]}),loop=[...prof,...inner.reverse()];
   const W=Math.max(...prof.map(p=>p[0])),dep=-Math.min(...prof.map(p=>p[1])),caps=THREE.ShapeUtils.triangulateShape(loop.map(p=>new THREE.Vector2(p[0],p[1])),[]);
   const ends=runs.map(q=>[q.ax?{x:q.v,y:q.a}:{x:q.a,y:q.v},q.ax?{x:q.v,y:q.b}:{x:q.b,y:q.v}]);
   runs.forEach((q,ri)=>{const zt=q.z-.05,dirv=q.ax?{x:0,y:1}:{x:1,y:0};let a=q.a,b=q.b;
    // where two runs meet at an outside corner, each carries on past the corner so they lap
    const meets=pt=>runs.some((q2,j)=>j!==ri&&Math.abs(q2.z-q.z)<.05&&ends[j].some(e=>Math.hypot(e.x-pt.x,e.y-pt.y)<.05));
    const pa=q.ax?{x:q.v,y:a}:{x:a,y:q.v},pb=q.ax?{x:q.v,y:b}:{x:b,y:q.v},ma=meets(pa),mb=meets(pb);if(ma)a-=W;if(mb)b+=W;
    const Wp=(s2,o,h)=>{const x=(q.ax?q.v:s2)+q.o.x*o,y=(q.ax?s2:q.v)+q.o.y*o;return[x,zt+h,y]};
    for(let i=0;i<loop.length;i++){const m2=loop[i],n2=loop[(i+1)%loop.length];P.push(...Wp(a,...m2),...Wp(b,...m2),...Wp(b,...n2),...Wp(a,...m2),...Wp(b,...n2),...Wp(a,...n2))}
    for(const c of caps)for(const s2 of[a,b])P.push(...Wp(s2,...loop[c[0]]),...Wp(s2,...loop[c[1]]),...Wp(s2,...loop[c[2]]));
    // downspouts: near the ends of the run, landing on the wall just past the corner; one on a short run, both ends on a long one
    const L=q.b-q.a,inset=Math.min(L/2,q.ov+.45),cand=[];const addAt=(s2,end)=>{if(end==='a'&&ma&&ri>runs.findIndex((q2,j)=>j!==ri&&ends[j].some(e=>Math.hypot(e.x-pa.x,e.y-pa.y)<.05)))return;if(end==='b'&&mb&&ri>runs.findIndex((q2,j)=>j!==ri&&ends[j].some(e=>Math.hypot(e.x-pb.x,e.y-pb.y)<.05)))return;cand.push(s2)};
    if(L>30){addAt(q.a+inset,'a');addAt(q.b-inset,'b')}else if(L>4)addAt(ma&&!mb?q.b-inset:q.a+inset,ma&&!mb?'b':'a');
    const sr=half?1.5*I:0,sw=2*I,sd=3*I;
    const seg=(A,B)=>{const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],Lg=Math.hypot(dx,dy,dz);if(Lg<.01)return;const g=half&&!elev?new THREE.CylinderGeometry(sr,sr,Lg+(half?sr*.6:.02),12,1,true):new THREE.BoxGeometry(half?sr*2:(q.ax?sd:sw),Lg+.02,half?sr*2:(q.ax?sw:sd));const gg=g.index?g.toNonIndexed():g;
     const qn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/Lg,dy/Lg,dz/Lg));gg.applyQuaternion(qn);gg.translate((A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2);P.push(...gg.attributes.position.array)};
    for(const s2 of cand){const oc=W*.5,zo=zt-dep,top=Wp(s2,oc,-dep),x0=top[0],y0=top[2];
     // a lower roof under the outlet takes the water; otherwise the spout tucks back to the wall and runs to grade
     const below=sampleRoof({x:x0,y:y0},zo-.4,r).height;
     const pts=[[top[0],zo+.05,top[2]],[top[0],zo-.35,top[2]]];
     if(below!=null){const h=below+.25;pts.push([top[0],h,top[2]]);const k=Wp(s2,oc+.45,below+.08-zt);pts.push([k[0],below+.08,k[2]])}
     else{const ow=-q.ov+(half?sr:sd/2)+.06,run=oc-ow,z1=zo-.35-run;if(run>.15){const w1=Wp(s2,ow,0);pts.push([w1[0],z1,w1[2]])}const w2=Wp(s2,Math.min(ow,oc),0);pts.push([w2[0],zg+.75,w2[2]]);const k=Wp(s2,Math.min(ow,oc)+.55,0);pts.push([k[0],zg+.22,k[2]])}
     for(let i=0;i+1<pts.length;i++)seg(pts[i],pts[i+1]);
     if(half&&!elev)for(let i=1;i+1<pts.length;i++){const g=new THREE.SphereGeometry(sr,10,6).toNonIndexed();g.translate(...pts[i]);P.push(...g.attributes.position.array)}}});
   if(P.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.computeVertexNormals();add(g,mat,0,0,0,0,true,false)}}
  tag(null)}
 closeSweepReturns();
 return {tailMesh,runsFor}

 function closeSweepReturns(){
 // Below the valley, the lower sweep stops at the host eave. Close
 // that exposed edge and turn the siding back to the taller wall.
 if(roofs.length)for(const {r,p,k,w,corner,front,host,upper,finish} of sweepSteps){
  if(corner==null)continue;
  const sign=k[1]==='1'?1:-1;
  const joined=roofFaces(upper).B.sweepValley===p.high;
  const edge=joined?front:roofFaces(host).B.E[k];
  if(!joined&&sign*(front-edge)<=0)continue;
  const V=[],uv=[],pt=(u,v)=>p.i?[v,u]:[u,v];
  const panel=(side,a,b)=>{
   const sample=q=>{
    const [x,y]=side?pt(corner,q):pt(q,edge);
    const low=roofFaceAt(...pt(side?corner:q,side?q:edge+sign*.002),r.id);
    const high=roofFaceAt(x,y,upper.id)||(!side&&roofFaceAt(...pt(q,edge-sign*.002),host.id));
    if(!low||!high)return null;
    return {x,y,q,base:low.h-.025,top:Math.max(low.h-.025,high.h-.04)}
   };
   const n=Math.ceil(Math.abs(b-a)*6),strips=[];
   let prev=sample(a);
   for(let i=1;i<=n;i++){
    const next=sample(a+(b-a)*i/n);
    if(prev&&next&&(prev.top>prev.base||next.top>next.base)){
     if(elev)strips.push([[prev.q,prev.base],[next.q,next.base],[next.q,next.top],[prev.q,prev.top]]);
     const forward=(p.i?-1:1)*(side?p.sg:sign)*(b-a)>0;
     const [l,h]=forward?[prev,next]:[next,prev];
     for(const [v,z] of [[l,l.base],[h,h.base],[h,h.top],[l,l.base],[h,h.top],[l,l.top]]){
      V.push(v.x,z,v.y);uv.push(v.q,z)
     }
    }
    prev=next
   }
   if(elev)hatchProfile(finish,strips,(q,z)=>{
    const [x,y]=side?pt(corner+p.sg*.012,q):pt(q,edge+sign*.012);
    return [x,z,y]
   })
  };
  panel(false,p.start,corner);if(!joined)panel(true,edge,front);
  if(!V.length)continue;
  tag({kind:'wall',id:w.id});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(V,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  add(g,elev?m.wall:finishTex(finish,false),0,0,0)
 }
 }
}
