// Local coordinates are measured inwards from the fascia, in feet.
// The seat is horizontal. Limit its rise on steep slopes so the heel
// doesn't consume the member. This is a drawing convention, not sizing.
function rafterSeat(run,width,bearing,slope,depth,deckTip){
 const plumb=depth*Math.hypot(1,slope);
 if(!(run>0&&width>0&&slope>0))return null;
 const seat=Math.min(width,plumb*.25/slope);
 const tip=bearing+plumb-slope*(run+seat);
 if(!Number.isFinite(tip)||tip>deckTip+.00001)return null;
 return {run,seat,bearing,tip}
}
function createRoofFraming({
 M,curLv,elev,DORS,LVL,levelArr,lvZ,roofFaceAt,roofFaces,roofUnder,subtract,tailShared,tailSplit,TDECK,
 eaveWalls,dimensionFrame,RPL,plateOff
}){
 // These bounds are shared by every roof and dormer in this build only.
 const WALLS_ALL=[],ROOMS_ALL=[];
 LVL().forEach((L,li)=>{
  const z0=lvZ(li),z1=z0+(li===curLv?M.wallH:L.h);
  for(const w of levelArr(li,'walls'))WALLS_ALL.push({w,z0,z1});
  for(const r of levelArr(li,'rooms'))if(!r.porch)ROOMS_ALL.push({r,z0})
 });

 const buildTails=(r,B,faces,runs,rakes,TH,trim=rakes)=>{const F=B.F||B.E,P=[],I=1/12;
  const bw=1.5*I,D=(r.tsz==='2x8'?7.25:r.tsz==='2x4'?3.5:5.5)*I,sp=(r.tsp||(DORS().includes(r)?16:24))*I;
  const tailCut=(m,zt0,Dv,top)=>{const k=Dv/(1+m*m);return r.tails==='plumb'?[[0,zt0-Dv]]:r.tails==='square'?[[-m*k,zt0-k]]:r.tails==='angled'?[[-Dv*.35,zt0-Dv*.45],[-Dv*1.1,top(-Dv*1.1)-Dv]]
    :r.tails==='ogee'?(()=>{const y0=zt0-Dv*.3,L=Dv*1.5,y1=top(-L)-Dv,n=elev?6:12,o=[[0,y0]];for(let i=1;i<=n;i++){const t=i/n,e=t*t*(3-2*t);o.push([-L*t,y0+(y1-y0)*e])}return o})()// an S curve, out at the top and back at the bottom
    :(()=>{const y0=zt0-Dv*.18,R=Dv*.82/(1+m),n=elev?4:9,o=[[0,y0]];for(let i=1;i<=n;i++){const t=i/n*Math.PI/2;o.push([-R*Math.sin(t),y0-R+R*Math.cos(t)])}return o})()};// a concave quarter round
  // a profile in (out, height) pushed across a width
  const prism=(prof,Wp,w0,w1)=>{const tri=THREE.ShapeUtils.triangulateShape(prof.map(p=>new THREE.Vector2(p[0],p[1])),[]);
   for(let i=0;i<prof.length;i++){const m2=prof[i],n2=prof[(i+1)%prof.length];P.push(...Wp(w0,...m2),...Wp(w1,...m2),...Wp(w1,...n2),...Wp(w0,...m2),...Wp(w1,...n2),...Wp(w0,...n2))}
   for(const c of tri)for(const w of[w0,w1])P.push(...Wp(w,...prof[c[0]]),...Wp(w,...prof[c[1]]),...Wp(w,...prof[c[2]]))};
  // barge rafters up each rake, the same size as the tails, with the same cut where they meet the eave.
  // a swept or bell-cast rake comes in as many short pieces: they are joined into one chain so the barge is one continuous member, mitred through the curve
  const chains=[];{const lo=e=>e.p[2]<e.q[2]?[e.p,e.q]:[e.q,e.p],near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.15&&Math.abs(a[2]-b[2])<.15,/* the curve's pieces can leave small gaps between them: bridge them */left=trim.map(e=>({e,L:lo(e)[0],H:lo(e)[1]}));
   left.sort((a,b)=>a.L[2]-b.L[2]);const used=new Set();
   for(const a of left){if(used.has(a))continue;used.add(a);const ch={k:a.e.k,o:a.e.o,pts:[a.L,a.H]};let grow=true;
    while(grow){grow=false;for(const b of left){if(used.has(b)||b.e.k!==a.e.k)continue;const end=ch.pts[ch.pts.length-1],st=ch.pts[0];
     if(near(b.L,end)){ch.pts.push(b.H);used.add(b);grow=true}else if(near(b.H,st)){ch.pts.unshift(b.L);used.add(b);grow=true}}}
    /* keep the chain climbing steadily: drop any point that doubles back, which tiny slivers of the curve can leave behind */
    {const P0=ch.pts[0],cl=[P0];for(const p of ch.pts.slice(1)){const q=cl[cl.length-1],dq=Math.hypot(q[0]-P0[0],q[1]-P0[1]),dp=Math.hypot(p[0]-P0[0],p[1]-P0[1]);if(dp>dq+.03&&p[2]>q[2]-1e-4)cl.push(p)}if(cl.length<2)cl.push(ch.pts[ch.pts.length-1]);ch.pts=cl}
    chains.push(ch)}}
  for(const ch of chains){const P0=ch.pts[0],PN=ch.pts[ch.pts.length-1],hx=P0[0]-PN[0],hy=P0[1]-PN[1],hl=Math.hypot(hx,hy),rov=Math.abs(B.E[ch.k]-F[ch.k]);if(hl<.05||rov<.05)continue;
   const d={x:hx/hl,y:hy/hl},ni={x:-ch.o.x,y:-ch.o.y},W=(w,o,h)=>[P0[0]+d.x*o+ni.x*w,h,P0[1]+d.y*o+ni.y*w];
   // the chain in its own plane: o runs back up the rake (negative), h is the height of the top of the rafter
   const T=ch.pts.map(p=>[-Math.hypot(p[0]-P0[0],p[1]-P0[1]),p[2]-TDECK]),n=T.length,zt0=T[0][1],oin=T[n-1][0];
   const segN=i=>{const a=T[i],b=T[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;let nx=-dz/l,nz=dx/l;if(nz<0){nx=-nx;nz=-nz}return[nx,nz]};
   const Bt=T.map((t,i)=>{const n0=segN(Math.max(0,i-1)),n1=segN(Math.min(n-2,i)),ax=n0[0]+n1[0],az=n0[1]+n1[1],al=Math.hypot(ax,az)||1,ux=ax/al,uz=az/al,k=D/Math.max(.35,ux*n1[0]+uz*n1[1]);return[t[0]-ux*k,t[1]-uz*k]});
   /* both ends are plumb cuts, as on any rafter: at the ridge the two barges meet on a vertical line */
   {const mN=(T[n-1][1]-T[n-2][1])/((T[n-2][0]-T[n-1][0])||1e-6),m00=(T[1][1]-T[0][1])/((T[0][0]-T[1][0])||1e-6);Bt[n-1]=[T[n-1][0],T[n-1][1]-D*Math.sqrt(1+mN*mN)];Bt[0]=[T[0][0],T[0][1]-D*Math.sqrt(1+m00*m00)]}
   const m0=(T[1][1]-T[0][1])/((T[0][0]-T[1][0])||1e-6),Dv0=D*Math.sqrt(1+m0*m0),atEave=runs.some(q=>Math.abs(q.z-P0[2])<.05&&Math.abs((q.ax?P0[0]:P0[1])-q.v)<.05);
   const topRev=T.slice().reverse(),botFwd=Bt.slice(1);
   /* at the eave the barge ends in the same cut as the tails; the cut is shaped on the slope where the rake meets the eave, then the bottom edge carries on up the curve */
   let prof;if(atEave){const cut=tailCut(m0,zt0,Dv0,o=>zt0-m0*o).map(c=>c.slice()),oc=Math.min(...cut.map(c=>c[0]));
    /* the cut's last point sits on the real bottom edge of the curved rafter, so the cut runs straight into the curve with no kink */
    const botAt=o=>{for(let i=0;i<n-1;i++){const a2=Bt[i],b2=Bt[i+1];if(o<=a2[0]+1e-9&&o>=b2[0]-1e-9){const t=(a2[0]-o)/((a2[0]-b2[0])||1);return a2[1]+(b2[1]-a2[1])*t}}return null};
    const last=cut[cut.length-1],bh=botAt(last[0]);if(bh!=null){const dz=bh-last[1];/* ease the correction in along the cut */cut.forEach((c,i)=>{c[1]+=dz*((i+1)/cut.length)})}
    const rest=Bt.filter(b=>b[0]<oc-.02);prof=[...topRev,[0,zt0],...cut,...(rest.length?rest:[Bt[n-1]])]}else prof=[...topRev,Bt[0],...botFwd];
   prism(prof,W,0,bw);
   const topAt=u=>{for(let i=0;i<n-1;i++){const a=T[i],b=T[i+1];if(-u<=a[0]+1e-9&&-u>=b[0]-1e-9){const t=(a[0]-(-u))/((a[0]-b[0])||1);return a[1]+(b[1]-a[1])*t}}return T[n-1][1]};
   // a frieze board at the wall line, the same paint as the rafters, closing the roof above where the outlookers die in: only over the wall, not out in the eave overhang
   /* where the rake dies into a lower roof instead of reaching an eave, the frieze carries on down under that roof, so it is never left cut off in the air */
   {const eq=runs.find(q=>Math.abs(q.z-P0[2])<.05),o0=eq?-eq.ov:0,ext=eq||B.extension||M.roofs.some(w=>w.connection&&w.join===r.id&&roofFaces(w).B.extension)?0:(()=>{/* only when another roof really runs under that end */const q=W(rov,1.2,0),ru=roofUnder(q[0],q[2],-50,M.roofs.filter(x=>x!==r));return ru!=null&&ru<P0[2]+.2&&ru>P0[2]-4?2.5:0})(),mL=(T[1][1]-T[0][1])/((T[0][0]-T[1][0])||1e-6);if(o0>oin+.1){const tp=T.filter(t=>t[0]<o0);const pts=[...(ext?[[ext,T[0][1]-mL*ext]]:[]),[o0,topAt(-o0)],...tp];const fr=[...pts,...pts.slice().reverse().map(([o,h])=>[o,h-(TH-TDECK)])];prism(fr,W,rov-.06,rov)}}
   // outlookers: on edge from inside the gable wall out to the barge, at the tail spacing, starting one bay up from the eave
   /* they sit tight under the roof deck, so in a flat elevation they read as stray ticks through the roof: 3D only */
   if(rov>.3&&!elev)for(let u=sp;u<hl-.3;u+=sp){const zt=topAt(u),Do=Math.min(D,Dv0*.85);prism([[-u-bw/2,zt],[-u+bw/2,zt],[-u+bw/2,zt-Do],[-u-bw/2,zt-Do]],W,bw,rov+(B.dormer?0:.3))}}
  /* a tail runs back into the wall it sits on and stops inside it: never past the wall's inner face into the room (where the overhang is measured to a roof edge the wall does not follow) */
  /* where an eave runs inside the house (buried under the roof it joins), its tails would hang in the rooms: leave them out there */
  const tailBuried=(q,s2)=>{
   // A swept valley carries the eave beyond the bearing footprint over
   // a lower roof. Its actual surface (tailUnder) decides clearance.
   const a=q.ax?'y':'x',k=s2<F[a+'0']?a+'0':s2>F[a+'1']?a+'1':null;
   if(k&&B.extension?.swept&&B.Ts.some(t=>t.side===k&&t.valley))return false;
   const px=q.ax?q.v:s2,py=q.ax?s2:q.v;return ROOMS_ALL.some(({r,z0})=>q.z>=z0&&px>r.x+.1&&px<r.x+r.w-.1&&py>r.y+.1&&py<r.y+r.h-.1)};
  // An overlapping footprint alone can be a porch a whole story below this eave.
  // Check the actual roof surface against the bottom of the tail at its tip.
  const UNDER=M.roofs.filter(o=>o!==r&&o.id!==r.id);
  const tailUnder=(q,s2,bottom)=>{
   const x=q.ax?q.v:s2,y=q.ax?s2:q.v;
   return UNDER.some(o=>{
    if(!B.passageCuts?.includes(o.id)&&(x<=o.x0+.05||x>=o.x1-.05||y<=o.y0+.05||y>=o.y1-.05))return false;
    const hit=roofFaceAt(x,y,o.id);
    return hit&&hit.h>=bottom-.01
   })
  };
  const tailStop=(q,s2)=>{const px=q.ax?q.v:s2,py=q.ax?s2:q.v,dx=-q.o.x,dy=-q.o.y;let best=1e9;for(const{w,z0,z1}of WALLS_ALL){if(q.z<z0||q.z>z1+4)continue;const ex=w.b.x-w.a.x,ey=w.b.y-w.a.y,den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;const qx=w.a.x-px,qy=w.a.y-py,t=(qx*ey-qy*ex)/den,u=(qx*dy-qy*dx)/den;if(u<-.02||u>1.02||t<-w.t)continue;const ang=Math.abs(den)/Math.hypot(ex,ey);best=Math.min(best,t+w.t/2/Math.max(.2,ang)-.04)}return best};
  for(const q of runs){const m=q.m,Dv=D*Math.sqrt(1+m*m),zt0=q.z-TDECK,top=o=>zt0-m*o,oin=-q.ov-.35;
   // the end cut, from the top of the tip down to the bottom edge, in (out, height)
   const cut=tailCut(m,zt0,Dv,top);
   const prof0=[[oin,top(oin)],[0,zt0],...cut,[oin,top(oin)-Dv]];
   const tri0=THREE.ShapeUtils.triangulateShape(prof0.map(p=>new THREE.Vector2(p[0],p[1])),[]);
   // The returning eave of a wrap spans the corner beyond its own floor.
   // Carry the frieze and tail spacing to the outer beam, excluding the overhang.
   const start=q.ax?F.y0:F.x0,end=q.ax?F.y1:F.x1;
   const lo=q.ca??(r.wrapL?Math.min(start,q.a+r.ov):start);
   const hi=q.cb??(r.wrapL?Math.max(end,q.b-r.ov):end);
   const ow=-q.ov,Wq=(sx,o,h)=>[(q.ax?q.v:sx)+q.o.x*o,h,(q.ax?sx:q.v)+q.o.y*o];
   let iv=[[lo,hi]];
   for(const[g0,g1]of q.gaps||[])iv=subtract(iv,g0,g1);
   for(const[a,b]of iv)if(b-a>.05)prism([[ow,top(ow)],[ow+.06,top(ow+.06)],[ow+.06,top(ow+.06)-(TH-TDECK)],[ow,top(ow)-(TH-TDECK)]],Wq,a,b);
   // Only the wall supporting this particular tail sets its seat. Use
   // the local eave tangent (including sweeps), never the ridge pitch.
   const supports=[];
   if(!B.dormer&&!r.porchOf&&M.roofs.includes(r)){
    const axis=q.k[0],along=q.ax?'y':'x',sign=q.o.x+q.o.y;
    const bearing=RPL(r)+plateOff(r,q.k);
    for(const {w} of eaveWalls(r,q.k).ws){
     const {outer,center}=dimensionFrame(w);
     const run=sign*(q.v-w.a[axis])-outer;
     const seat=rafterSeat(run,2*(outer-center),bearing,m,D,zt0);
     if(seat)supports.push({a:Math.min(w.a[along],w.b[along]),b:Math.max(w.a[along],w.b[along]),seat})
    }
   }
   const pos=[];
   // where this eave carries on from the roof it joins, that roof's last tail sits at the joint, so this one doesn't add a second beside it
   const t0=q.ca!=null?null:tailShared(r,q,lo,-1,sp),t1=q.cb!=null?null:tailShared(r,q,hi,1,sp),A=t0!=null?t0:lo+bw/2,Z=t1!=null?t1:hi-bw/2,n2=Math.max(1,Math.round((Z-A)/sp));
   for(let i=0;i<=n2;i++){if((i===0&&t0!=null)||(i===n2&&t1!=null))continue;pos.push(A+(Z-A)*i/n2)}
   const hipA=!rakes.some(e=>e.k===(q.ax?'y0':'x0')),hipB=!rakes.some(e=>e.k===(q.ax?'y1':'x1'));
   for(const s2 of pos){const Wp=(sx,o,h)=>[(q.ax?q.v:sx)+q.o.x*o,h,(q.ax?sx:q.v)+q.o.y*o],sa=s2-bw/2,sb=s2+bw/2;
    // near a hip the eave face is shallow, so the tail stops short of the hip instead of poking through the next face
    const support=supports.find(t=>t.a<=sb&&t.b>=sa)?.seat;
    if(tailBuried(q,s2)||tailUnder(q,s2,(support?.tip??zt0)-Dv)||(q.gaps&&q.gaps.some(([g0,g1])=>sb>g0+1e-6&&sa<g1-1e-6)))continue;
    const dEnd=Math.min(hipA?sa-q.a:1e9,hipB?q.b-sb:1e9);
    if(support){
     const {run,seat,bearing,tip}=support,heel=-run;
     // Jack tails end at the hip. Keep their tips aligned with the
     // common rafters even when only part of the seat is present.
     const back=Math.max(heel-seat,.04-dEnd);
     if(back>-.2)continue;
     const line=o=>tip-m*o;
     const endCut=tailCut(m,tip,Dv,line);
     // A short projection may have no room for the decorative cut.
     const end=endCut.at(-1)[0]>Math.max(heel,back)?endCut:[[0,tip-Dv]];
     const foot=back<heel?[[heel,line(heel)-Dv],[heel,bearing],[back,bearing]]:[[back,line(back)-Dv]];
     prism([[back,line(back)],[0,tip],...end,...foot],Wp,sa,sb);
     // Back the member up to the existing deck. Roof thickness is an
     // assembly dimension shared by the joined surfaces, not lumber depth.
     if(zt0-tip>.00001)prism([[back,top(back)],[0,zt0],[0,tip],[back,line(back)]],Wp,sa+.002,sb-.002);
     continue
    }
    const oi2=-Math.max(.05,Math.min(q.ov+.35,dEnd-.04,tailStop(q,s2)));if(oi2>-.2)continue;
    const prof=oi2===oin?prof0:[[oi2,top(oi2)],[0,zt0],...cut,[oi2,top(oi2)-Dv]],tri=oi2===oin?tri0:THREE.ShapeUtils.triangulateShape(prof.map(p=>new THREE.Vector2(p[0],p[1])),[]);
    for(let i=0;i<prof.length;i++){const m2=prof[i],n2=prof[(i+1)%prof.length];P.push(...Wp(sa,...m2),...Wp(sb,...m2),...Wp(sb,...n2),...Wp(sa,...m2),...Wp(sb,...n2),...Wp(sa,...n2))}
    for(const c of tri)for(const sx of[sa,sb])P.push(...Wp(sx,...prof[c[0]]),...Wp(sx,...prof[c[1]]),...Wp(sx,...prof[c[2]]))}}
  // the underside of the deck between the tails reads as painted boards, not roofing
  if(!elev)for(const f of tailSplit(r,B,faces,runs,rakes).out)for(let i=1;i+1<f.length;i++)for(const p2 of[f[0],f[i],f[i+1]])P.push(p2[0],p2[2]-TDECK-.004,p2[1]);
  return P};
 return {buildTails}
}
