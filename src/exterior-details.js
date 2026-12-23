function createExteriorDetails({
 porchRuns,porchHouseSide,roofUnder,exFrame,porchMain,mmatC,beamGeo,bracketLayout,drawPorchBracket,finishTex,porchCeilingMaterial,isExtW,WT,exWallType,roofFaces,plane3,MAT,porchPosts,ppostId,POSTS,porchRails,porchHasColumns,postRoofUnder,colStyleOf,colBuild,CHIMS,chimTop,exChimney,chimShapeOf,chimAt
}){
// The same planes are sampled along both side walls. Keep this cache local
// to the porch so edits to nearby roofs always rebuild the intersections.
function roofSampler(roofs){
 let surfaces;
 return ({x,y})=>{
  if(!surfaces){
   surfaces=[];
   for(const roof of roofs)for(const face of roofFaces(roof).faces){
    if(face.length<3)continue;
    const plane=plane3(face[0],face[1],face[2]);
    if(plane)surfaces.push({face,plane,depth:(roof.th||.75)+.1})
   }
  }
  let oz=null,oth=.75;
  for(const {face,plane,depth} of surfaces){
   let inside=false;
   for(let i=0,j=face.length-1;i<face.length;j=i++){
    const a=face[i],b=face[j];
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside
   }
   if(!inside)continue;
   const z=plane.a*x+plane.b*y+plane.c;
   if(oz==null||z>oz){oz=z;oth=depth}
  }
  return {oz,oth}
 }
}

function buildPorches({M,LI,m,elev,add,tag}){
 // columns: base, shaft and cap, from the floor up to the roof underside
 // porches: a header around the open sides at the plate (or under a lower roof), on columns
 const porches=M.rooms.filter(r=>r.porch);
 const colsAt=[];
 for(const rm of porches){
  if(rm.roof==='none')continue;
  tag({kind:'pbeam',id:rm.id});const sz=rm.colS||.67,br=rm.support==='brackets',steel=br&&rm.brStyle==='steel',bd=steel?.19:br?.5:1;
  // one beam per porch: every open side at the same height (the lowest the roofs allow), built as a single piece so the corners carry no seams
  // the beam carries the porch's own roof; another roof that merely sails over a corner does not pull it down
  const runs=porchRuns(rm),mine=M.roofs.filter(q=>q.porchOf===rm.id),hs=porchHouseSide(rm);let t=mine.length?rm.roofHeight:null;
  // it rises to meet the roof's underside wherever that is lowest along the open sides (the eave), skipping the last bit against the house;
  // a roof far overhead (or none at all) is not what it carries, so then it stays at the plate
  if(t==null)for(const run of runs)for(let i=0;i<=24;i++){const p=run.P(run.a+(run.b-run.a)*i/24);if(hs&&(hs==='y0'?p.y-rm.y:hs==='y1'?rm.y+rm.h-p.y:hs==='x0'?p.x-rm.x:rm.x+rm.w-p.x)<2)continue;const ru=roofUnder(p.x,p.y,0,mine.length?mine:null);if(ru!=null&&ru>bd+1&&ru<=M.wallH+2.5)t=t==null?ru:Math.min(t,ru)}
  if(t==null)t=M.wallH;
  const rects=runs.map(run=>{const A=run.P(run.a),B2=run.P(run.b),hor=Math.abs(run.uy)<.5,ext=sz/2;return hor?[Math.min(A.x,B2.x)-(run.a<.01?0:ext),Math.max(A.x,B2.x)+(run.b>run.L-.01?0:ext),A.y-sz/2,A.y+sz/2]:[A.x-sz/2,A.x+sz/2,Math.min(A.y,B2.y)-(run.a<.01?0:ext),Math.max(A.y,B2.y)+(run.b>run.L-.01?0:ext)]});
  const finish=br?exFrame(porchMain(rm)||rm).value:null;
  const beamMat=!finish||finish.pattern==='paint'?m.extTrim:mmatC(elev,finish.color);
  {
   const bg=beamGeo(rects,bd);if(bg)add(bg,beamMat,0,t-bd,0,0,true,'trim');
   if(br)tag({kind:'pbracket',id:rm.id});if(br)for(const q of bracketLayout(rm,hs))drawPorchBracket(q,t-bd,beamMat,add)
  }
  /* a flat beadboard ceiling at the top of the beam closes the porch overhead, hiding the roof framing and any eave that runs in above it */
  {tag({kind:'pceil',id:rm.id});const alongX=!hs||hs[0]==='y',cm=elev?m.wall:finishTex({kind:'lap',color:'#f3f1ec',exp:3.5},false),g=new THREE.BufferGeometry(),x0=rm.x,x1=rm.x+rm.w,y0=rm.y,y1=rm.y+rm.h,z=t-.02;
   g.setAttribute('position',new THREE.Float32BufferAttribute([x0,z,y0,x1,z,y0,x1,z,y1,x0,z,y0,x1,z,y1,x0,z,y1],3));const uv=(x,y)=>alongX?[x,y]:[y,x];g.setAttribute('uv',new THREE.Float32BufferAttribute([...uv(x0,y0),...uv(x1,y0),...uv(x1,y1),...uv(x0,y0),...uv(x1,y1),...uv(x0,y1)],2));g.computeVertexNormals();add(g,porchCeilingMaterial(m,cm,g,rm,runs,z),0,0,0,0,false,false)}
  /* a shed porch roof climbs toward the house: above the side beams, siding closes the triangle up to the roof */
  if(rm.roof==='shed'&&mine.length&&hs){const ew=M.walls.find(w=>isExtW(w)),ty=ew&&WT(ew.type),fmat=elev?m.wall:ty&&ty.finish?finishTex(exWallType(ty,ew).finish,false):m.wall,th=Math.min(sz,.45);
   const sampleRoof=roofSampler(M.roofs.filter(q=>!mine.includes(q)&&q.type!=='flat'));
   for(const run of runs){if((run.k[0]==='y')===(hs[0]==='y'))continue;const P=[],U=[],N3=60;const ux=run.ux,uy=run.uy,nx=-uy,ny=ux;
    const pt=(s2,z,o)=>{const q=run.P(s2);return[q.x+nx*o,z,q.y+ny*o]};let prev=null;
    /* past the house wall it carries on up the slope of the house roof until the porch roof meets it, closing the whole gap between the two roofs */
    const pA=run.P(run.a),pB=run.P(run.b),dh=p2=>hs==='y0'?p2.y-rm.y:hs==='y1'?rm.y+rm.h-p2.y:hs==='x0'?p2.x-rm.x:rm.x+rm.w-p2.x,houseAtA=dh(pA)<dh(pB),EX=16,sA=houseAtA?run.a-EX:run.a,sB=houseAtA?run.b:run.b+EX,NN=Math.round(N3*(sB-sA)/(run.b-run.a||1));
    const PV=[null,null],SS=[];for(let i=0;i<=NN;i++)SS.push(sA+(sB-sA)*i/NN);/* a sample right at the house wall's face, so the siding meets it */const sF=houseAtA?run.a-dh(pA):run.b+dh(pB),inw=houseAtA?.03:-.03;SS.push(sF);SS.sort((x,y)=>x-y);
    for(const sv of SS){const s2=sv,qe=run.P(s2===sF?s2+inw:s2),q=run.P(s2),beyond=dh(qe)<-.01,/* only past the house wall's line: up to it the wall stands on the beam as before */ru=roofUnder(qe.x,qe.y,0,mine),top=ru==null?(beyond?null:t):Math.max(beyond?-1e9:t,ru-.05);if(top==null){PV[0]=PV[1]=null;continue}const base=beyond?-1e9:t;
     /* a house roof under the porch roof here: past the wall the porch wall stands on it; over the porch, its eave is open below, so siding closes from the beam up to the soffit as well as from the roof up */
     const {oz,oth}=sampleRoof(qe);
     const bands=[null,null];if(beyond){const lo=Math.min(top,Math.max(base,oz==null?base:oz));if(!(lo<-1e8||top<=lo+.02))bands[1]=[lo,top]}
     else if(oz==null||oz<=base+.02)bands[0]=[base,top];else{const sb=Math.min(top,oz-oth);if(sb>base+.02)bands[0]=[base,sb];if(oz<top-.02)bands[1]=[oz,top]}
     for(let k=0;k<2;k++){const bd2=bands[k];if(!bd2){PV[k]=null;continue}const cur={s2,lo:bd2[0],top:bd2[1]},prev=PV[k];
      if(prev&&(prev.top>prev.lo+.02||cur.top>cur.lo+.02))for(const o of[-th/2,th/2]){const a=pt(prev.s2,prev.lo,o),b=pt(cur.s2,cur.lo,o),c=pt(cur.s2,cur.top,o),d=pt(prev.s2,prev.top,o);P.push(...a,...b,...c,...a,...c,...d);U.push(prev.s2,prev.lo,cur.s2,cur.lo,cur.s2,cur.top,prev.s2,prev.lo,cur.s2,cur.top,prev.s2,prev.top)}
      PV[k]=cur}}
    if(P.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();const mm=fmat.side===THREE.DoubleSide?fmat:(MAT['ds'+fmat.uuid]||(MAT['ds'+fmat.uuid]=Object.assign(fmat.clone(),{side:THREE.DoubleSide})));add(g,mm,0,0,0,0,true,false)}}}
  // Match each post to every supporting run, sharing the lower beam at corners.
  const posts=porchPosts(rm);
  for(const run of runs){
   const A=run.P(run.a);
   for(const q of posts){
    if(Math.abs((q.x-A.x)*-run.uy+(q.y-A.y)*run.ux)>=.05)continue;
    const existing=colsAt.find(c=>Math.hypot(c.x-q.x,c.y-q.y)<.05);
    if(existing)existing.top=Math.min(existing.top,t-bd);
    else colsAt.push({...q,top:t-bd,tag:{kind:'ppost',id:ppostId(rm,q)}})
   }
  }
 }
 if(LI===0)for(const q of POSTS())colsAt.push({...q,top:null,tag:{kind:'post',id:q.id}});
 // porch railings: a top rail at 36", a bottom rail, and square balusters about 4" apart, all in the trim color
 for(const rm of porches){const rs=porchRails(rm);if(!rs.length)continue;tag({kind:'prail',id:rm.id});const fl=-.25,P=[],N2=[];
  const box=(cx,cy,cz,sx,sy,sz,ang)=>{const g=new THREE.BoxGeometry(sx,sy,sz).toNonIndexed();g.rotateY(ang);g.translate(cx,cy,cz);P.push(...g.attributes.position.array);N2.push(...g.attributes.normal.array)};
  if(!porchHasColumns(rm)){
   const ends=[];
   for(const {A,B} of rs)for(const p of [A,B])if(!ends.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<.05)){
    box(p.x,fl+1.55,p.y,.25,3.1,.25,0);ends.push(p)
   }
  }
  for(const{A,B}of rs){const L=Math.hypot(B.x-A.x,B.y-A.y),ux=(B.x-A.x)/L,uy=(B.y-A.y)/L,ang=-Math.atan2(uy,ux),mx=(A.x+B.x)/2,my=(A.y+B.y)/2;
   if(rm.rail==='x'){/* farmhouse X panels: a top and bottom rail, a 4x4 post every 3'-6" or so, and a crossed pair of 2x4s filling each panel */
    const pt=.29,zb=.3,bh=.25,zt=3,th=.25,o0=zb+bh,o1=zt-th,np=Math.max(1,Math.round(L/3.5)),pw=(L-(np-1)*pt)/np,ph=o1-o0,dl=Math.hypot(pw,ph),tl=Math.atan2(ph,pw);
    add(new THREE.BoxGeometry(L,th,.29),m.extTrim,mx,fl+zt-th/2,my,ang,true,'trim');add(new THREE.BoxGeometry(L,bh,.29),m.extTrim,mx,fl+zb+bh/2,my,ang,true,'trim');
    for(let i=1;i<np;i++){const t=i*(pw+pt)-pt/2,px=A.x+ux*t,py=A.y+uy*t;add(new THREE.BoxGeometry(pt,zt+.2,pt),m.extTrim,px,fl+(zt+.2)/2,py,ang,true,'trim');add(new THREE.BoxGeometry(pt+.08,.08,pt+.08),m.extTrim,px,fl+zt+.24,py,ang,true,'trim')}
    for(let i=0;i<np;i++){const t=i*(pw+pt)+pw/2,cx=A.x+ux*t,cy=A.y+uy*t;for(const sg of[1,-1]){const g=new THREE.BoxGeometry(dl,.29,.125).toNonIndexed();g.rotateZ(sg*tl);g.rotateY(ang);g.translate(cx,fl+o0+ph/2,cy);P.push(...g.attributes.position.array);N2.push(...g.attributes.normal.array)}}
    continue}
   if(rm.rail==='board'){// wide horizontal boards, evenly spaced and open, the coastal way
    for(let i=0;i<4;i++){const z0=.35+i*(3-.35-.45)/3;add(new THREE.BoxGeometry(L,.45,i===3?.14:.09),m.extTrim,mx,fl+z0+.225,my,ang,true,'trim')}continue}// four even boards, the top one a little thicker to stand as the rail
   add(new THREE.BoxGeometry(L,.21,.29),m.extTrim,mx,fl+3-.105,my,ang,true,'trim');add(new THREE.BoxGeometry(L,.15,.22),m.extTrim,mx,fl+.42,my,ang,true,'trim');
   const n=Math.max(1,Math.round(L/.36)),sp=L/n;for(let i=1;i<n;i++){const t=i*sp;box(A.x+ux*t,fl+.495+(3-.21-.495)/2,A.y+uy*t,.125,3-.21-.495,.125,ang)}}
  if(P.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N2,3));add(g,m.extTrim,0,0,0,0,true,false)}}
 tag(null);
 for(const q of colsAt){tag(q.tag);const fl=porches.some(r=>q.x>=r.x-.01&&q.x<=r.x+r.w+.01&&q.y>=r.y-.01&&q.y<=r.y+r.h+.01)?-.25:0,ru=postRoofUnder(q.x,q.y,0),top=q.top??(ru!=null?ru:M.wallH),sz=q.s||.67;
  if(top-fl<1)continue;const capH=q.top==null?.4:0,sty=colStyleOf(q);colBuild(q,fl,top,sz,capH,sty,{add,m,elev})}
}

function buildChimneys({LI,m,elev,add,tag}){
 // chimneys: masonry box with uv in feet, a cap, and two flue pots
 for(const c of LI===0?CHIMS():[]){tag({kind:'chim',id:c.id});const top=chimTop(c),fin=exChimney(c).value,mat=elev?m.wall:finishTex(fin,false);
  // one solid from the four face outlines: cut at every height any face turns, each slice a straight-sided block
  const SH=chimShapeOf(c,top),zs=[...new Set([SH.L,SH.R,SH.F,SH.B].flatMap(P=>P.map(p=>+p[1].toFixed(4))))].sort((a,b)=>a-b),V=[],UV=[];
  const rect=z=>({x0:c.x-chimAt(SH.L,z),x1:c.x+chimAt(SH.R,z),y0:c.y-chimAt(SH.F,z),y1:c.y+chimAt(SH.B,z),z});
  const quad=(a,b,q,d,ax)=>{for(const p of[a,b,q,a,q,d]){V.push(p[0],p[2],p[1]);UV.push(ax==='x'?p[1]:p[0],p[2])}};
  for(let i=0;i+1<zs.length;i++){const A=rect(zs[i]),B=rect(zs[i+1]);if(B.z-A.z<.005)continue;
   quad([A.x0,A.y1,A.z],[A.x1,A.y1,A.z],[B.x1,B.y1,B.z],[B.x0,B.y1,B.z],'y');quad([A.x1,A.y0,A.z],[A.x0,A.y0,A.z],[B.x0,B.y0,B.z],[B.x1,B.y0,B.z],'y');
   quad([A.x1,A.y1,A.z],[A.x1,A.y0,A.z],[B.x1,B.y0,B.z],[B.x1,B.y1,B.z],'x');quad([A.x0,A.y0,A.z],[A.x0,A.y1,A.z],[B.x0,B.y1,B.z],[B.x0,B.y0,B.z],'x');
   if(i===0)quad([A.x0,A.y0,A.z],[A.x1,A.y0,A.z],[A.x1,A.y1,A.z],[A.x0,A.y1,A.z],'z');if(i+2===zs.length)quad([B.x0,B.y1,B.z],[B.x1,B.y1,B.z],[B.x1,B.y0,B.z],[B.x0,B.y0,B.z],'z')}
  {const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(V,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.computeVertexNormals();add(g,mat,0,0,0,0,true,true)}
  const TR=rect(top),tw=TR.x1-TR.x0,cd2=TR.y1-TR.y0,tcx=(TR.x0+TR.x1)/2,tcy=(TR.y0+TR.y1)/2;
  const cap=c.cap||'crown',CM=mmatC(elev);let ct=top;
  if(cap==='crown'||cap==='cap'){add(new THREE.BoxGeometry(tw+.4,.35,cd2+.4),CM,tcx,top+.175,tcy,0,true,'trim');ct=top+.35}
  else if(cap==='corbel'){add(new THREE.BoxGeometry(tw+.22,.25,cd2+.22),mat,tcx,top-.375,tcy,0,true,true);add(new THREE.BoxGeometry(tw+.44,.25,cd2+.44),mat,tcx,top-.125,tcy,0,true,true);add(new THREE.BoxGeometry(tw+.44,.06,cd2+.44),CM,tcx,top+.03,tcy,0,true,'trim');ct=top+.06}
  else if(cap==='corbel3'){// a projecting band two feet down, then three courses stepping out at the top
   add(new THREE.BoxGeometry(tw+.14,.25,cd2+.14),mat,tcx,top-1.9,tcy,0,true,true);[.1,.2,.3].forEach((g,i)=>add(new THREE.BoxGeometry(tw+g,.22,cd2+g),mat,tcx,top-.55+.22*i,tcy,0,true,true));ct=top+.11}
  else if(cap==='shroud'){// a brick band course just below the top, then the metal shroud: a collar, a thin vent slot, a skirt and a low hipped lid
   const DM=mmatC(elev,'#2b2d30'),W=tw,D=cd2;
   add(new THREE.BoxGeometry(W+.12,.34,D+.12),mat,tcx,top-.83,tcy,0,true,true);add(new THREE.BoxGeometry(W+.08,.14,D+.08),mat,tcx,top-.59,tcy,0,true,true);
   add(new THREE.BoxGeometry(W+.1,.46,D+.1),DM,tcx,top+.23,tcy,0,true,'trim');
   add(new THREE.BoxGeometry(W-.08,.22,D-.08),DM,tcx,top+.57,tcy,0,true,'trim');
   add(new THREE.BoxGeometry(W+.14,.2,D+.14),DM,tcx,top+.78,tcy,0,true,'trim');
   {const k=.8,g=new THREE.CylinderGeometry(k/Math.SQRT2,1/Math.SQRT2,.72,4,1);g.rotateY(Math.PI/4);g.scale(W+.24,1,D+.24);add(g,DM,tcx,top+.88+.36,tcy,0,true,'trim')}
   add(new THREE.BoxGeometry((W+.24)*.8,.05,(D+.24)*.8),DM,tcx,top+1.625,tcy,0,true,'trim');ct=top+1.65}
  const n=cap==='shroud'?0:c.pots??2;for(let i=0;i<n;i++){const o=n===1?0:(i/(n-1)-.5)*Math.min(tw-.8,1.2*(n-1));add(new THREE.CylinderGeometry(.3,.34,.9,16),mmatC(elev,'#b07a5c'),tcx+o,ct+.45,tcy,0,true,'trim')}
  if(cap==='cap'){const ch=ct+(n?1.1:.9),cw=tw+.3,cdd=cd2+.3;add(new THREE.BoxGeometry(cw,.06,cdd),mmatC(elev,'#3a3d42'),tcx,ch,tcy,0,true,'trim');for(const sx of[-1,1])for(const sz of[-1,1])add(new THREE.BoxGeometry(.05,ch-ct,.05),mmatC(elev,'#3a3d42'),tcx+sx*(cw/2-.08),ct+(ch-ct)/2,tcy+sz*(cdd/2-.08),0,true,'trim')}}tag(null);
}

return {
 buildPorches,buildChimneys
}
}
