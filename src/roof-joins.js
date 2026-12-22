function createRoofJoins({
 roofFacesRaw,oppositeRoofSide
}){
function plane3(p,q,r){const ux=q[0]-p[0],uy=q[1]-p[1],uh=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vh=r[2]-p[2],nx=uy*vh-uh*vy,ny=uh*vx-ux*vh,nh=ux*vy-uy*vx;if(Math.abs(nh)<1e-9)return null;const A=-nx/nh,B=-ny/nh;return{a:A,b:B,c:p[2]-A*p[0]-B*p[1]}}
function clipPoly(P,a,b,c){const o=[];for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],fp=a*p[0]+b*p[1]+c,fq=a*q[0]+b*q[1]+c;if(fp<=1e-9)o.push(p);if((fp<-1e-9&&fq>1e-9)||(fp>1e-9&&fq<-1e-9)){const t=fp/(fp-fq);o.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t])}}return o}
const parea=P=>{if(!P||P.length<3)return 0;let s=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];s+=p[0]*q[1]-q[0]*p[1]}return Math.abs(s/2)};
function trimRoofJoin(r,v){
 const {B}=v;
 // An end hip can share just one of the host's slopes. Keep its other
 // planes against the wall, and stop only the matching plane at the rake.
 if(r.type==='hip'&&B.T?.type==='gable'&&B.Ts.some(t=>t.T===B.T&&t.atEnd)&&!r.porchOf){
  const k=B.side,i=k[0]==='x'?0:1,sg=k[1]==='1'?1:-1;
  const host=roofFacesRaw(B.T),edge=host.B.E[oppositeRoofSide(k)];
  const planes=host.faces.map(f=>{
   const span=f.filter(p=>Math.abs(p[i]-edge)<.001).map(p=>p[1-i]),pl=plane3(...f);
   if(span.length>=2&&pl)return {...pl,lo:Math.min(...span),hi:Math.max(...span)}
  }).filter(Boolean);
  v.faces=v.faces.map(f=>{
   const seam=f.filter(p=>sg*(p[i]-edge)>=-1e-6);
   if(!seam.length||!planes.some(pl=>seam.every(p=>p[1-i]>=pl.lo-1e-5&&p[1-i]<=pl.hi+1e-5)&&
    f.every(([x,y,z])=>Math.abs(pl.a*x+pl.b*y+pl.c-z)<1e-5)))return f;
   B.continues=B.T;
   const out=clipPoly(f,i?0:sg,i?sg:0,-sg*edge);
   out.side=f.side;return out
  }).filter(f=>f.length>=3)
 }
 const rc=r.__rakeCut;if(!rc||r.type!=='gable')return v;
 /* the part of a slope lying in the big roof's own plane, between the wall and the rake edge, is the big roof's: leave it out so the two do not overlap */
 const top=(x,y)=>Math.min(...rc.pls.map(q=>q.a*x+q.b*y+q.c)),a=rc.k[0]==='x'?1:0,b=rc.k[0]==='y'?1:0,sg=rc.k[1]==='0'?1:-1;
 const cl=(P,g)=>{const o=[];for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],fp=g(p),fq=g(q);if(fp<=1e-9)o.push(p);if((fp<-1e-9&&fq>1e-9)||(fp>1e-9&&fq<-1e-9)){const t=fp/(fp-fq);o.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t])}}return o},
  pos=q=>a?q[0]:q[1],out=q=>sg*(rc.rake-pos(q))-.04,/* the wing's slope tucks a hair under the big roof's edge, so no crack can open along the joint */inn=q=>-out(q),soff=rc.th-.02;
 const faces=[];for(const f of v.faces){const co=f.every(q=>Math.abs(q[2]-top(q[0],q[1]))<.03);
  // Coplanar slopes share a single edge. The tuck is only for the slope
  // below the rake, where it prevents a daylight gap under the overhang.
  const shared=co&&f.every(q=>Math.abs(q[2]-top(q[0],q[1]))<1e-5);
  const o=cl(f.map(q=>[...q]),shared?q=>sg*(rc.rake-pos(q)):out);
  if(o.length>=3){
   faces.push(o);
   if(shared&&o.some(q=>Math.abs(rc.rake-pos(q))<1e-5))v.B.continues=v.B.T
  }
  if(!co){let i=cl(f.map(q=>[...q]),inn);for(const pl of rc.pls)if(i.length>=3)i=cl(i,q=>q[2]-(pl.a*q[0]+pl.b*q[1]+pl.c-soff));if(i.length>=3)faces.push(i)}}
 return{...v,faces}}

return {
 plane3,clipPoly,parea,trimRoofJoin
}
}
