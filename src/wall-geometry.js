// At a miter the eave cuts only the projecting corner of the return.
// Split both the face and the top at the deck intersection before
// folding the clipped part of the top onto the underside of the deck.
// Moving just the end vertex would taper the entire wall below its gable.
function trimDeckCorner(vertices,uv,{axis,sign,v,outer,atFrame,m,a,b,max},base){
 const k=axis==='x'?0:2;
 const depth=i=>{
  const out=sign*(vertices[i+k]-v)-outer,along=vertices[i+2-k];
  const limit=atFrame-m*out,d=vertices[i+1]-limit;
  if(d>0&&(out<=0||out>max||along<a-.001||along>b+.001||limit<=base))return 0;
  return Math.abs(d)<1e-9?0:d
 };
 const result=[],tex=[];
 let copied=0;
 const copyTo=end=>{
  for(let j=copied;j<end;j++)result.push(vertices[j]);
  if(uv)for(let j=copied/3*2;j<end/3*2;j++)tex.push(uv[j])
 };
 const emit=poly=>{
  for(let j=2;j<poly.length;j++)for(const p of [poly[0],poly[j-1],poly[j]]){
   result.push(p[0],p[1],p[2]);
   if(uv)tex.push(p[3],p[4])
  }
 };
 for(let i=0;i<vertices.length;i+=9){
  const a0=depth(i),a1=depth(i+3),a2=depth(i+6);
  if(a0<=0&&a1<=0&&a2<=0)continue;
  copyTo(i);copied=i+9;
  const d=[a0,a1,a2];
  const tri=[i,i+3,i+6].map(j=>{
   const p=vertices.slice(j,j+3);
   if(uv)p.push(uv[j/3*2],uv[j/3*2+1]);
   return p
  });
  const below=[],above=[];
  for(let j=0;j<3;j++){
   const l=(j+1)%3,p=tri[j],q=tri[l];
   if(d[j]<=0)below.push(p);
   if(d[j]>=0)above.push([p[0],p[1]-d[j],p[2],p[3],p[4]]);
   if(d[j]*d[l]<0){
    const t=d[j]/(d[j]-d[l]),hit=p.map((x,h)=>x+t*(q[h]-x));
    below.push(hit);above.push(hit)
   }
  }
  emit(below);
  // The clipped part of a vertical face projects to a line.
  const [p,q,r]=tri;
  if(Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))>1e-10)emit(above)
 }
 if(!copied)return {vertices,uv};
 copyTo(vertices.length);
 return {vertices:result,uv:tex}
}

function createWallPrism({deckCaps,
   M,eNow,ATT,VLT,upOn,attNow,passageWalls,ruF,clipPoly,finishU,finishV,len,inRm,
   vNow,sweepReturns,wdCap,wallRoof,WDE,wdAt,m,paintSpans,wallsById,paint,add,state
}){
function paintedWallGroups(vertices,spans,base){
 const groups=new Map([[base,[]]]);
 const emit=(material,poly)=>{
  if(!groups.has(material))groups.set(material,[]);
  const out=groups.get(material);
  for(let i=2;i<poly.length;i++)for(const [x,z,y] of [poly[0],poly[i-1],poly[i]])out.push(x,y,z)
 };
 for(let i=0;i<vertices.length;i+=9){
  let parts=[[0,3,6].map(j=>[vertices[i+j],vertices[i+j+2],vertices[i+j+1]])];
  for(const {run,material} of spans){
   if(!parts.length)break;
   const {A,u,n,a,b}=run;
   if(!parts[0].every(([x,z])=>Math.abs((x-A.x)*n.x+(z-A.y)*n.y)<.001))continue;
   const lo=A.x*u.x+A.y*u.y+a,hi=lo+b-a,next=[];
   for(const poly of parts){
    const t=poly.map(([x,z])=>x*u.x+z*u.y),l=Math.min(...t),h=Math.max(...t);
    if(l>=hi||h<=lo){next.push(poly);continue}
    if(l<lo)next.push(clipPoly(poly,u.x,u.y,-lo));
    if(h>hi)next.push(clipPoly(poly,-u.x,-u.y,hi));
    emit(material,clipPoly(clipPoly(poly,-u.x,-u.y,lo),u.x,u.y,-hi))
   }
   parts=next.filter(p=>p.length>=3)
  }
  for(const p of parts)emit(base,p)
 }
 return [...groups].filter(([,v])=>v.length)
}

 function clipWall(arr,H){
   const out=[];
   // A long cap triangle can bridge a valley even when both ends
   // are below the roof. Split where the span crosses a lower slope.
   const capAt=(x,y,h,wi)=>{
    const wc=wdCap(x,y,wi),ru=wc===undefined?wallRoof(x,y):null;
    return Math.min(h,wc!==undefined?wc:ru!=null?ru-.02:H)
   };
   function capTriangle(a,b,c,h,depth=0){
    const v=[a,b,c];
    if(depth<10&&h>H+.01)for(let j=0;j<3;j++){
     const p=v[j],q=v[(j+1)%3],r=v[(j+2)%3];
     if(Math.hypot(p[0]-q[0],p[2]-q[2])<.5||Math.max(p[1],q[1])<=H)continue;
     const x=(p[0]+q[0])/2,y=(p[2]+q[2])/2,z=capAt(x,y,h);
     if(z>=(p[1]+q[1])/2-.1)continue;
     const mid=[x,z,y];
     capTriangle(p,mid,r,h,depth+1);capTriangle(mid,q,r,h,depth+1);return
    }
    out.push(...a,...b,...c)
   }
   // Vertical quads have two triangles. Caps can end in a single triangle.
   for(let i=0;i<arr.length;i+=18){
    const end=Math.min(i+18,arr.length);
    const span=axis=>{
     let lo=Infinity,hi=-Infinity;
     for(let j=i+axis;j<end;j+=3){
      lo=Math.min(lo,arr[j]);hi=Math.max(hi,arr[j])
     }
     return hi-lo
    };
    const vertical=end-i===18&&span(1)>.01&&(span(0)>.01||span(2)>.01);
    if(!vertical){
     const point=j=>[arr[j],capAt(arr[j],arr[j+2],arr[j+1]),arr[j+2]];
     for(let j=i;j<end;j+=9)capTriangle(point(j),point(j+3),point(j+6),arr[j+1]);
     continue
    }
    const x0=arr[i],z0=arr[i+2],dx=arr[i+3]-x0,dz=arr[i+5]-z0;
    const ya=arr[i+1],yb=arr[i+7],L=Math.hypot(dx,dz),N=Math.max(1,Math.ceil(L/.5));
    const breaks=Array.from({length:N+1},(_,k)=>k/N);
    if(L>.01)for(const [px,py] of WDE){
     const f=((px-x0)*dx+(py-z0)*dz)/(L*L),off=Math.abs((px-x0)*dz-(py-z0)*dx)/L;
     if(f>0&&f<1&&off<2)breaks.push(f)
    }
    breaks.sort((a,b)=>a-b);
    for(let k=0;k<breaks.length-1;k++){
     const f0=breaks[k],f1=breaks[k+1];
     if(f1-f0<1e-6)continue;
     const ax=x0+dx*f0,az=z0+dz*f0,bx=x0+dx*f1,bz=z0+dz*f1,
     /* Both ends of a segment use its midpoint to choose the side of the cut.
        Adjacent segments can then step vertically at the exact same position. */
     wi=wdAt((ax+bx)/2,(az+bz)/2);
     const ta=capAt(ax,az,yb,wi),tb=capAt(bx,bz,yb,wi);
     if(ta<=ya&&tb<=ya)continue;
     out.push(ax,ya,az,bx,ya,bz,bx,tb,bz,ax,ya,az,bx,tb,bz,ax,ta,az)
    }
   }
   return out
 }

 // Read the current wall at emission time. A single wall can have several
 // pieces with different finishes, for example at a garage floor step.
 return function prism(poly,z0,z1,mat,stopAt=Infinity,lockPlate){
  const {fixedTop,GHOSTW,TAG,H,topOffset,WF,CLIP,gableWalls}=state();
  if(lockPlate===undefined)lockPlate=fixedTop;
  if(GHOSTW||poly.length<3)return;
  if(eNow()&&!ATT.has(TAG.id)&&!VLT.has(TAG.id)){
   if(z1>=H-1e-6&&!upOn(poly)&&!gableWalls.separate.has(TAG.id))z1=H+4
  }else if(!lockPlate&&attNow()&&z1>=M.wallH+topOffset-1e-6){
   const w=wallsById.get(TAG.id);
   if(w&&(passageWalls.has(w.id)||ruF((w.a.x+w.b.x)/2,(w.a.y+w.b.y)/2)!=null))z1=M.wallH+40
  }
  // The piece below a window must still stop at the sill.
  z1=Math.min(z1,stopAt);
  if(z1-z0<.01)return;
  let V=[],X=[];
  let UV=[];
  const k=poly.length;
  const quad=(a,b)=>[a.x,z0,a.y,b.x,z0,b.y,b.x,z1,b.y,a.x,z0,a.y,b.x,z1,b.y,a.x,z1,a.y];
  const dOf=p=>WF?WF.xs*((p.x-WF.w.a.x)*WF.n.x+(p.y-WF.w.a.y)*WF.n.y):0,MV=WF&&WF.cutD!=null;
  const fan=(pl,z,arr,uv)=>{for(let i=1;i<pl.length-1;i++)for(const p of[pl[0],pl[i],pl[i+1]]){arr.push(p.x,z,p.y);if(uv)uv.push((p.x-WF.w.a.x)*WF.u.x+(p.y-WF.w.a.y)*WF.u.y,dOf(p))}};
  if(MV){const P3=poly.map(p=>[p.x,p.y,0]),ax=-WF.xs*WF.n.x,ay=-WF.xs*WF.n.y,c0=WF.xs*(WF.n.x*WF.w.a.x+WF.n.y*WF.w.a.y)+WF.cutD;
   const xy=p=>({x:p[0],y:p[1]}),out=clipPoly(P3,ax,ay,c0).map(xy);
   let core=clipPoly(P3,-ax,-ay,-c0);
   if(WF.reverseD!=null){
    const c1=c0-WF.cutD+WF.reverseD,back=clipPoly(core,-ax,-ay,-c1).map(xy);
    if(back.length>=3)for(const z of [z0,z1])fan(back,z,X,UV);
    core=clipPoly(core,ax,ay,c1)
   }
   const inn=core.map(xy);
   for(const z of[z0,z1]){if(inn.length>=3)fan(inn,z,V);if(out.length>=3)fan(out,z,X,UV)}}
  else for(let i=1;i<k-1;i++)for(const z of[z0,z1])V.push(poly[0].x,z,poly[0].y,poly[i].x,z,poly[i].y,poly[i+1].x,z,poly[i+1].y);
  const sideD=p=>WF?(p.x-WF.w.a.x)*WF.n.x+(p.y-WF.w.a.y)*WF.n.y:0,onA=p=>WF&&Math.abs(sideD(p)-WF.xs*WF.w.t/2)<1e-3,onB=p=>WF&&WF.runsB&&WF.runsB.length&&Math.abs(sideD(p)+WF.xs*WF.w.t/2)<1e-3,us=p=>(p.x-WF.w.a.x)*WF.u.x+(p.y-WF.w.a.y)*WF.u.y;
  for(let i=0;i<k;i++){const p=poly[i],q=poly[(i+1)%k],F=quad(p,q);
   if((onA(p)&&onA(q))||(onB(p)&&onB(q))){const RN=onA(p)?WF.runs:WF.runsB,a=us(p),b=us(q),lo=Math.min(a,b),hi=Math.max(a,b),P=t=>{const f=(t-a)/((b-a)||1);return{x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f}};let cuts=[lo,hi];for(const[r0,r1]of RN)for(const c of[r0,r1])if(c>lo&&c<hi)cuts.push(c);cuts=[...new Set(cuts)].sort((x,y)=>x-y);if(a>b)cuts.reverse();
    for(let i=0;i<cuts.length-1;i++){const c0=cuts[i],c1=cuts[i+1],mid=(c0+c1)/2,p2=P(c0),q2=P(c1),F2=quad(p2,q2);if(RN.some(([r0,r1])=>mid>r0&&mid<r1)){X.push(...F2);const l=finishU(c0),r=finishU(c1),bot=finishV(z0),top=finishV(z1);UV.push(l,bot,r,bot,r,top,l,bot,r,top,l,top)}else V.push(...F2)}}
   else if(WF?.reverseD!=null&&Math.abs(us(p)-us(q))<.001&&(us(p)<-.001||us(p)>len(WF.w)+.001)&&
    M.rooms.some(r=>!r.porch&&inRm(r,(p.x+q.x)/2,(p.y+q.y)/2))){
    // The end of a porch pier can form part of an adjacent interior wall.
    V.push(...F)
   }
   else if(WF?.returns?.some(e=>Math.abs(us(p)-e.s)<.0001&&Math.abs(us(q)-e.s)<.0001)){
    const a=dOf(p),b=dOf(q),bot=finishV(z0),top=finishV(z1);
    X.push(...F);UV.push(a,bot,b,bot,b,top,a,bot,b,top,a,top)
   }
   else if(MV&&(WF.reverseD!=null||Math.max(dOf(p),dOf(q))>WF.cutD+1e-4&&Math.min(dOf(p),dOf(q))<WF.w.t/2-1e-4)){// a reveal through the wall: split at the back of the veneer
    const dp=dOf(p),dq=dOf(q),L2=(t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
    const breaks=[0,1];
    for(const depth of [WF.cutD,WF.reverseD])if(depth!=null&&(dp-depth)*(dq-depth)<0)breaks.push((depth-dp)/(dq-dp));
    breaks.sort((a,b)=>a-b);
    const segs=breaks.slice(1).map((t,i)=>[breaks[i],t]);
    for(const[t0,t1]of segs){const A=L2(t0),B=L2(t1),F2=quad(A,B),dm=(dOf(A)+dOf(B))/2;if(dm>WF.cutD||WF.reverseD!=null&&dm<WF.reverseD){X.push(...F2);const a2=dOf(A),b2=dOf(B);UV.push(a2,z0,b2,z0,b2,z1,a2,z0,b2,z1,a2,z1)}else V.push(...F2)}}
   else V.push(...F)}
  // A full-height partition can span levels and reach a lowered deck
  // even when its base is on the ground floor.
  const tallPartition=TAG?.kind==='wall'&&!WF&&z1>M.wallH+.01&&wallsById.get(TAG.id)?.ht>M.wallH;
  if(!lockPlate&&(CLIP||vNow()||tallPartition||sweepReturns.has(TAG?.id))){
   V=clipWall(V,H);
   if(X.length){
    X=clipWall(X,H);
    UV.length=0;
    let end=false;
   for(let i=0;i<X.length;i+=3){
    const p={x:X[i],y:X[i+2]},s=us(p);
    if(WF.returns&&i%9===0)end=WF.returns.some(e=>Math.abs(s-e.s)<.0001&&
     Math.abs(us({x:X[i+3],y:X[i+5]})-e.s)<.0001&&Math.abs(us({x:X[i+6],y:X[i+8]})-e.s)<.0001);
    UV.push(end?dOf(p):finishU(s),finishV(X[i+1]))
   }}}
  const caps=!lockPlate&&deckCaps?.get(TAG?.id);
  if(caps)for(const cap of caps){
   if(z1<=cap.atFrame-cap.m*cap.max)continue;
   V=trimDeckCorner(V,null,cap,z0).vertices;
   ({vertices:X,uv:UV}=trimDeckCorner(X,UV,cap,z0))
  }
  const spans=mat===m.wall&&paintSpans.get(TAG?.id);
  const painted=spans&&V.length;
  const groups=painted?paintedWallGroups(V,spans,paint):[[mat===m.wall?paint:mat,V]];
  if(X.length)groups.push([WF.mat,X]);
  const size=groups.reduce((n,[,vertices])=>n+vertices.length,0);
  const positions=new Float32Array(size),uv=new Float32Array(size/3*2);
  const geometry=new THREE.BufferGeometry();
  const multi=painted||groups.length>1;
  let offset=0;
  groups.forEach(([,vertices],index)=>{
   if(multi)geometry.addGroup(offset/3,vertices.length/3,index);
   positions.set(vertices,offset);
   if(vertices===X)uv.set(UV,offset/3*2);
   offset+=vertices.length
  });
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  add(geometry,multi?groups.map(([material])=>material):groups[0][0],0,0,0)
 }
}
