function buildRoofSurfaces({
 m,MAT,smoothHip,add,roofFolds,coveringMaterial,elev,roofOwner,roofFaces,roomEaveFaces,
 roofWallClip,dormerHoleFaces,runsFor,tailSlab,rakeEdges,slab,plane3,exRoof,sweptHip,passageEdge,drawGables,
 roofs,initialHeight,tag,addLines
}){
 // A finish belongs to the roof. Apply the same panel geometry to the house,
 // porch and dormers after their faces have been trimmed to the final outline.
 function roofSkin(V,faces,E,cover,curvedHip=false){
  const metal=cover.pattern==='metal',skin=coveringMaterial(m,cover,metal&&'panel');
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(V,3));geo.computeVertexNormals();
  if(curvedHip&&m===MAT.color)smoothHip(geo);
  const surface=add(geo,skin,0,0,0);
  surface.userData.roofSkin=true;
  if(metal)surface.userData.metalRoof=true;
  if(metal||curvedHip){
   const folds=roofFolds(faces,E,metal);
   if(folds)add(folds,metal?coveringMaterial(m,cover,'rib'):skin,0,0,0).userData.roofFolds=true
  }
 }
 // Keep the exact cut surfaces to temporarily close the old opening during a drag.
 const ALLF=[],ALLE=[],dormerCuts=new Map();
 let top=initialHeight;
 // One plane per valid face, shared by the drywall liner and visibility tests.
 function recordRoof(faces,edges){
  const planes=[];
  for(const f of faces){
   const pl=plane3(f[0],f[1],f[2]);
   let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   for(const [x,y,z] of f){
    top=Math.max(top,z);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y)
   }
   if(pl)planes.push({f,pl,minX,minY,maxX,maxY})
  }
  ALLF.push(...planes);
  ALLE.push(...edges);
  return planes
 }
 for(const r of roofs){
  const TAG={kind:'roof',id:roofOwner(r),rid:r.id};
  tag(TAG);
  const{B,faces:F01}=roofFaces(r),F00=roomEaveFaces(r,roofWallClip(r,F01,B)),faces=dormerHoleFaces(r,F00,elev,elev?null:(id,face)=>{
    if(!dormerCuts.has(id))dormerCuts.set(id,new Map());
    const cuts=dormerCuts.get(id);
    if(!cuts.has(r))cuts.set(r,[]);
    cuts.get(r).push(face)
   }),TR=r.tails&&r.tails!=='none'?runsFor(r):[],{V,L:LN,TE}=TR.length?(()=>{// with exposed tails the slab stops at the wall line; past it only the deck runs out over the tails
   return tailSlab(B,faces,TR,rakeEdges(r),r.th)})():slab(faces,r.th,B.E);if(!V.length)continue;
  const planes=recordRoof(faces,TE);
  const finish=exRoof(r).value;
  // Give matching continuations one Lines finish, keeping the roof IDs
  // separate for editing and keeping real valleys distinct at low pitches.
  if(B.continues){
   const parent=exRoof(B.continues).value;
   if(finish.pattern===parent.pattern&&finish.color===parent.color){
    TAG.inkRoof=B.continues.id;
    // A swept extension shares the same linework as its hipped parent.
    const parentBase=roofFaces(B.continues).B;
    if(parentBase.joinHips?.length&&parentBase.continues){
     const next=exRoof(parentBase.continues).value;
     if(next.pattern===finish.pattern&&next.color===finish.color)TAG.inkRoof=parentBase.continues.id
    }
   }
  }
  roofSkin(V,faces,B.E,finish,sweptHip(r)||B.extension?.swept);
  /* inside the house the roof's underside is a painted drywall ceiling, not roofing: a liner just under the slab, within the outside walls (the eave's soffit covers the rest) */
  if(!elev&&!r.porchOf){
   const F={...B.F},th=r.th||.75,LV=[];
   // Finish the underside of a covered passage all the way to the opposite wall.
   for(const t of B.Ts){const edge=passageEdge(r,t);if(edge)F[t.side]=t.T[edge]}
   const clip=(P,k,v,keep)=>{const o=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],ia=keep(a[k]),ib=keep(b[k]);if(ia)o.push(a);if(ia!==ib){const t=(v-a[k])/(b[k]-a[k]);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}return o};
   for(const {f,pl} of planes){if(f.inner)continue;let P=f.map(p=>[p[0],p[1]]);P=clip(P,0,F.x0,x=>x>=F.x0);if(P.length>2)P=clip(P,0,F.x1,x=>x<=F.x1);if(P.length>2)P=clip(P,1,F.y0,y=>y>=F.y0);if(P.length>2)P=clip(P,1,F.y1,y=>y<=F.y1);if(P.length<3)continue;
    const z=q=>pl.a*q[0]+pl.b*q[1]+pl.c-th-.012;let tr;try{tr=THREE.ShapeUtils.triangulateShape(P.map(q=>new THREE.Vector2(q[0],q[1])),[])}catch(e){continue}
    for(const t of tr){let[A,Bq,C]=t.map(i=>P[i]);const cr=(Bq[0]-A[0])*(C[1]-A[1])-(Bq[1]-A[1])*(C[0]-A[0]);if(cr<0)[Bq,C]=[C,Bq];for(const q of[A,Bq,C])LV.push(q[0],z(q),q[1])}}
   if(LV.length){const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(LV,3));lg.computeVertexNormals();add(lg,m.wall,0,0,0)}}
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(LN,3));addLines(new THREE.LineSegments(lg,m.edge));
  drawGables(r,B)
 }
 function finishRoofLines(){
  const inP=(f,x,y)=>{let c=false;for(let i=0,j=f.length-1;i<f.length;j=i++){const a=f[i],b=f[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
  const topAt=(x,y)=>{let best=null;for(const F of ALLF)if(x>=F.minX&&x<=F.maxX&&y>=F.minY&&y<=F.maxY&&inP(F.f,x,y)){const h=F.pl.a*x+F.pl.b*y+F.pl.c;if(!best||h>best.h+1e-6)best={h,pl:F.pl}}return best};
  const same=(p,q)=>Math.abs(p.a-q.a)<1e-3&&Math.abs(p.b-q.b)<1e-3&&Math.abs(p.c-q.c)<1e-2,LS=[],seen=new Set();
  for(const[p,q]of ALLE){const dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);if(l<1e-3)continue;const key=[p,q].map(v=>v[0].toFixed(2)+','+v[1].toFixed(2)).sort().join('|');if(seen.has(key))continue;seen.add(key);
   const nx=-dy/l*.05,ny=dx/l*.05,N=Math.max(1,Math.ceil(l/.25)),P=t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];let run=null;
   const vis=t=>{const[mx,my,mh]=P(t),A=topAt(mx+nx,my+ny),Bt=topAt(mx-nx,my-ny);if(A&&Bt&&(same(A.pl,Bt.pl)||((-A.pl.a*-Bt.pl.a+-A.pl.b*-Bt.pl.b+1)/Math.hypot(A.pl.a,A.pl.b,1)/Math.hypot(Bt.pl.a,Bt.pl.b,1)>Math.cos(10*Math.PI/180)&&Math.abs(Math.hypot(A.pl.a,A.pl.b)-Math.hypot(Bt.pl.a,Bt.pl.b))>1e-4)))return false;const T2=topAt(mx,my);return!(T2&&T2.h>mh+.05)};
   for(let i=0;i<=N;i++){const ok=i<N&&vis((i+.5)/N);if(ok&&run===null)run=i;if(!ok&&run!==null){const a=P(run/N),c=P(i/N);LS.push(a[0],a[2],a[1],c[0],c[2],c[1]);run=null}}}
  if(LS.length){const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(LS,3));addLines(new THREE.LineSegments(lg,m.edge))}
  return top
 }
 return {roofSkin,dormerCuts,recordRoof,finishRoofLines}
}
