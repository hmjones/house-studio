function createFoundation({
 model,level,isMasonry,dir,len,RRECTS,inRoom,inRm,FDN,enterLevel,exitLevel,passagePorches,
wallFloorLayout,wallBaseRuns,isExtW,extSide,wallFrame,WT,garageDoor,dType,entryDeck,exteriorCasingWidth,
doorJambWidth,openingBottom,panelGarage,recGeo,LVL,porchStep,porchStairSize,CHIMS,fdComponents,loopArea,fdPoint,toS,N
}){
// vt is the full projection from block to finished face, including the cavity.
// Continuous masonry follows the finish and air layers of the wall above.
function foundationFacing(F,ty){
 const source=isMasonry(ty)?ty:null,face=source?.finish.kind||F.base;
 if(face!=='brick'&&face!=='stone')return {face:'parged',gap:0,vt:0};
 const leaf=(source?.layers.find(l=>l.fn==='finish')?.t||(face==='brick'?3.625:4))/12;
 const gap=source?source.layers.filter(l=>l.fn==='air').reduce((s,l)=>s+l.t/12,0):1/12;
 return {face,gap,vt:leaf+gap}
}
// Continue a neighbouring finished face across a porch edge. The deck
// and roof stay on their bearing lines, even if the veneer is proud.
function porchFoundationMeet(q,stems){
 const {w,o}=q,u=dir(w),L=len(w);
 let match=null;
 for(const s of stems){
  if(o.x*s.o.x+o.y*s.o.y<.99999)continue;
  const along=p=>(p.x-w.a.x)*u.x+(p.y-w.a.y)*u.y;
  const a=along(s.w.a),b=along(s.w.b);
  const nearStart=Math.abs(Math.max(a,b)),nearEnd=Math.abs(Math.min(a,b)-L);
  if(Math.min(nearStart,nearEnd)>s.w.t/2+.4)continue;
  const gap=(s.w.a.x-w.a.x)*o.x+(s.w.a.y-w.a.y)*o.y;
  const shift=gap+s.out+s.vt,miss=Math.min(Math.abs(gap+s.w.t/2),Math.abs(shift));
  if(miss>.4||Math.abs(shift)>.8||match&&match.miss<=miss)continue;
  match={shift,miss,s}
 }
 return match
}
// Partition each edge where contact with the house or a wrap leg changes.
// Keep endpoints on wall centerlines so joinFoundationRuns can finish the
// wall, veneer and footing separately at the adjoining foundation.
function porchFoundationEdges(r,edges,stems){
 const out=[];
 for(const [a,b,o] of edges){
  const axis=o.x?'y':'x',cross=o.x?'x':'y',v=a[cross],probe=v+o[cross]*.6;
  const marks=[a[axis],b[axis]],point=t=>({...a,[axis]:t});
  const split=t=>{if(t>a[axis]+.001&&t<b[axis]-.001)marks.push(t)};
  // Include the miter up to the finished corner. A porch aligned to the
  // outside face can extend past the centerline without exposing a return.
  const facing=stems.filter(s=>s.o.x*o.x+s.o.y*o.y<-.99999).map(s=>{
   const span=[s.w.a,s.w.b,...(s.veneerRing||s.wallRing)].map(p=>p[axis]);
   return {s,from:Math.min(...span),to:Math.max(...span)}
  });
  for(const {s} of facing){
   if(Math.abs(v-s.w.a[cross])>s.w.t/2+.75)continue;
   split(s.w.a[axis]);split(s.w.b[axis])
  }
  for(const other of model().rooms){
   if(other===r)continue;
   for(const rect of RRECTS(other)){
    if(probe<=rect[cross]||probe>=rect[cross]+(o.x?rect.w:rect.h))continue;
    split(rect[axis]);split(rect[axis]+(o.x?rect.h:rect.w))
   }
  }
  marks.sort((a,b)=>a-b);
  let count=0,last=null;
  for(let i=1;i<marks.length;i++){
   const lo=marks[i-1],hi=marks[i];
   if(hi-lo<.001)continue;
   const m=point((lo+hi)/2),x=m.x+o.x*.6,y=m.y+o.y*.6;
   const covered=inRoom(x,y)||model().rooms.some(p=>p!==r&&p.porch&&inRm(p,x,y))||facing.some(({s,from,to})=>{
    const dx=m.x-s.w.a.x,dy=m.y-s.w.a.y;
    return lo>=from-.001&&hi<=to+.001&&Math.abs(dx*s.o.x+dy*s.o.y-s.w.t/2)<.4
   });
   if(covered){last=null;continue}
   if(last)last[1]=point(hi);
   else{last=[point(lo),point(hi),o,count++];out.push(last)}
  }
 }
 return out
}
function fdnCalc(){const F=FDN();if(F.type==='none')return null;const sw=level()!==0,lv=sw?enterLevel(0):null,passages=passagePorches();
 try{const ew=model().walls.filter(isExtW);if(!ew.length)return null;const R={F,stems:[],girders:[],piers:[],pads:[],steps:[],skirts:[],gpos:[],gAlongY:true,cand:[]};
  let X0=1e9,Y0=1e9,X1=-1e9,Y1=-1e9;
  // Split at actual junctions. A rectangular room may span a recessed or
  // angled exterior face, so a closed wall perimeter takes precedence.
  const RUNS=[],floors=wallFloorLayout(0);
  for(const w0 of ew){
   const u=dir(w0),n={x:-u.y,y:u.x},sd=extSide(w0,n),L=len(w0),bases=wallBaseRuns(w0,0,floors),cuts=[0,...bases.map(q=>q.b)];
   for(const w of ew)if(w!==w0)for(const p of [w.a,w.b]){
    const dx=p.x-w0.a.x,dy=p.y-w0.a.y,s=dx*u.x+dy*u.y;
    if(s>.05&&s<L-.05&&Math.abs(dx*n.x+dy*n.y)<w0.t/2+.05)cuts.push(s)
   }
   cuts.sort((a,b)=>a-b);
   const point=s=>({x:w0.a.x+u.x*s,y:w0.a.y+u.y*s});
   for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i];if(b-a<.01)continue;
    const p=point((a+b)/2),d=w0.t/2+.38;
    const side=(f,k)=>f(p.x+k*n.x*d,p.y+k*n.y*d);
    let plus=side(enclosed,1),minus=side(enclosed,-1);
    if(!plus&&!minus){plus=side(inRoom,1);minus=side(inRoom,-1)}
    if(plus&&minus)continue;
    const rs=plus?-1:minus?1:sd;
    const {slab,base}=bases.find(q=>q.b>=(a+b)/2);
    RUNS.push({w0,slab,base,ov:{x:n.x*rs,y:n.y*rs},q0:point(a),q1:point(b),srcs:[w0],flip:rs!==sd})
   }
  }
  // 2) runs on the same line, facing the same way, with the same wall build, become one continuous foundation wall
  const along=(r,p)=>p.x*-r.ov.y+p.y*r.ov.x,line=r=>r.q0.x*r.ov.x+r.q0.y*r.ov.y;
  for(const r of RUNS)if(along(r,r.q1)<along(r,r.q0)){const t=r.q0;r.q0=r.q1;r.q1=t}
  let merged=true;while(merged){merged=false;outer:for(let i=0;i<RUNS.length;i++)for(let j=0;j<RUNS.length;j++){if(i===j)continue;const A=RUNS[i],B=RUNS[j];
   if(Math.abs(A.ov.x-B.ov.x)>.01||Math.abs(A.ov.y-B.ov.y)>.01||Math.abs(line(A)-line(B))>.02||A.w0.type!==B.w0.type||Math.abs(A.w0.t-B.w0.t)>.01||A.slab!==B.slab||A.base!==B.base)continue;
   const a0=along(A,A.q0),a1=along(A,A.q1),b0=along(B,B.q0),b1=along(B,B.q1);if(b0>a1+.06||b1<a0-.06)continue;
   if(b0<a0)A.q0=B.q0;if(b1>a1)A.q1=B.q1;A.srcs.push(...B.srcs);RUNS.splice(j,1);merged=true;break outer}}
  // Source identities keep local settings attached when the footprint moves.
  const counts=new Map();
  for(const run of RUNS){
   run.srcs=[...new Set(run.srcs)];
   const key='wall:'+run.srcs.map(w=>w.id).sort().join('+'),i=counts.get(key)||0;
   counts.set(key,i+1);run.id=key+':'+i
  }
  for(const run of RUNS){const w0=run.w0,u0=dir({a:run.q0,b:run.q1}),n={x:-u0.y,y:u0.x},sd=Math.sign(n.x*run.ov.x+n.y*run.ov.y)||1,u=u0;
   const id=run.id,edit=F.parts?.[id]||{},t=edit.t||F.st,offset=edit.offset||0;
   const w={...w0,a:run.q0,b:run.q1},L=len(w),ty=WT(w.type),mas=isMasonry(ty),fr=wallFrame(w0),facing=foundationFacing(F,ty),vt=facing.vt,
   out=(mas?w.t/2-vt:run.flip?fr.i:fr.o)+offset,
   c=out-t/2;
   // at an outside corner one wall runs through and the other butts into it, so nothing overlaps
   const own=Math.abs(u.x)>=Math.abs(u.y),cvx=(q,e)=>!inRoom(q.x+u.x*e*.6+n.x*sd*.6,q.y+u.y*e*.6+n.y*sd*.6),k0=cvx(w.a,-1),k1=cvx(w.b,1),xo=own?out:out-t,s0=k0?-xo:out-t,s1=k1?L+xo:L-out+t;
   const P=(s2,o)=>({x:w.a.x+u.x*s2+n.x*sd*o,y:w.a.y+u.y*s2+n.y*sd*o});// masonry is laid up off the footing: full brick or stone walls all the way, or a base on framed walls capped at a set height
   const {base,slab}=run,stemTop=slab||base!==0||F.type==='slab'?base:-F.fd;
   // Store the rise from the local floor so the ledge follows a lowered slab.
   const vtop=base+(mas?0:(edit.baseTop??F.baseTop)),vx=own?out+vt:out,vs0=k0?-vx:out,vs1=k1?L+vx:L-out;
   const fc=c,fwid=edit.fwid||F.fw,// footing always centered under the foundation wall; at 24" it leaves room for the veneer
   capH=F.cap==='rowlock'?4/12:F.cap==='cast'?3.5/12:0,proj=F.cap==='cast'?1.5/12:1/12;
   const cuts=[],deckCuts=[],veneerCuts=vt&&vtop+(mas?0:capH)>Math.min(0,base);for(const src of run.srcs){const su=dir(src);for(const o of model().openings)if(o.wallId===src.id&&(veneerCuts||o.rec||garageDoor(o)||passages.has(o.id))){const bot=openingBottom(o),cx=src.a.x+su.x*o.s,cy=src.a.y+su.y*o.s,os=(cx-w.a.x)*u.x+(cy-w.a.y)*u.y;const recess=recGeo(o,src,model().wallH),half=(recess?recess.W:o.w)/2;
    const shared=passages.has(o.id)||recess&&entryDeck(src,recess);
    if((garageDoor(o)&&bot<0||bot<base)&&os+half>0&&os-half<L)deckCuts.push([Math.max(s0,os-half),Math.min(s1,os+half),bot]);
    if(shared)deckCuts.push([os-half,os+half]);
    // Let raised veneer and its cap die into the outer edge of the garage casing.
    const jamb=panelGarage(o)&&!mas?.36-doorJambWidth:0;
    if(vt&&(shared||(veneerCuts||garageDoor(o))&&bot<vtop)&&os+half>0&&os-half<L)cuts.push([os-half-jamb,os+half+jamb,bot,o.type==='window',passages.has(o.id)?{shared:true,back:-src.t/2,face:src.t/2,reveal:0}:recess&&{
     shared:!!shared,
     back:recess.eb,face:src.t/2,
     reveal:Math.max(0,half-o.w/2-exteriorCasingWidth(dType(o))+doorJambWidth)
    }])}}
   R.stems.push({id,wallIds:run.srcs.map(src=>src.id),offset,slab,base,stemTop,o:run.ov,a:P(s0,c),b:P(s1,c),t,u,n,sd,w,out,mas,c,s0,s1,k0,k1,P,...facing,vtop,deckCuts,cuts,vs0,vs1,fa:P(s0,fc),fb:P(s1,fc),fwid,capH,proj,full:mas,own});
   for(const q of[w.a,w.b]){X0=Math.min(X0,q.x-(out-offset));X1=Math.max(X1,q.x+(out-offset));Y0=Math.min(Y0,q.y-(out-offset));Y1=Math.max(Y1,q.y+(out-offset))}}
  joinFoundationRuns(R.stems);
  R.box={X0,Y0,X1,Y1};
  // New supports live in fdn.drawn. Reconstruct only positions the user
  // explicitly saved or edited in older plans, never a new support layout.
  const savedSupports=Object.keys(F.parts||{}).filter(k=>/^(girder|pier):/.test(k)&&!F.parts[k].removed);
  if((F.type==='crawl'||F.type==='basement')&&(F.gpos?.length||savedSupports.length)){const gy=(X1-X0)<=(Y1-Y0);R.gAlongY=gy;const lo=gy?X0:Y0,hi=gy?X1:Y1,span=hi-lo,n=Math.max(0,Math.ceil(span/F.span)-1);
   const along=w=>{const u=dir(w);return gy?Math.abs(u.x)<.05:Math.abs(u.y)<.05},pos=w=>gy?w.a.x:w.a.y;
   for(const w of model().walls)if(!isExtW(w)&&along(w)&&len(w)>=4)R.cand.push({v:pos(w),k:1});
   for(const w of(LVL()[1]&&LVL()[1].walls)||[])if(along(w)&&len(w)>=4)R.cand.push({v:pos(w),k:2});
   let gp=Array.isArray(F.gpos)?F.gpos.slice():null;
   if(!gp){gp=[];for(let k=1;k<=n;k++){const ideal=lo+span*k/(n+1);let best=null,bd=2.5;for(const c of R.cand){const d=Math.abs(c.v-ideal)-(c.k===2?.5:0);if(d<bd){bd=d;best=c}}gp.push(best?best.v:Math.round(ideal*2)/2)}}
   R.girderKey=i=>'girder:'+(gy?'x':'y')+':'+i;
   R.autoPositions=gp.slice();
   for(let i=0;i<gp.length;i++){
    const offset=F.parts?.[R.girderKey(i)]?.offset;
    if(offset!=null)gp[i]+=offset
   }
   R.gpos=gp;const t0=gy?Y0:X0,t1=gy?Y1:X1,side=(x,y)=>inRoom(x,y)||inRoom(x+(gy?0:.2),y+(gy?.2:0))||inRoom(x-(gy?0:.2),y-(gy?.2:0)),inside=(v,t)=>{const x=gy?v:t,y=gy?t:v;return side(x+(gy?.3:0),y+(gy?0:.3))&&side(x-(gy?.3:0),y-(gy?0:.3))};// both sides inside: a girder never doubles up on a foundation wall
   gp.forEach((v,gi)=>{
    const axis=gy?'y':'x',girder=F.parts?.[R.girderKey(gi)];
    const savedPier=key=>key.startsWith('pier:'+axis+':'+gi+':');
    if(girder?.removed||!F.gpos&&!girder&&!savedSupports.some(savedPier))return;
    let a=null;const seg=[];for(let t=t0;t<=t1+.001;t+=.25){const on=inside(v,t);if(on&&a===null)a=t;if((!on||t+.25>t1+.001)&&a!==null){const b=on?t:t-.25;if(b-a>=2)seg.push([a,b]);a=null}}
    for(const [part,[a,b]] of seg.entries()){
     const P=t=>gy?{x:v,y:t}:{x:t,y:v};
     R.girders.push({gi,a:P(a),b:P(b)});
     if(F.type!=='crawl')continue;
     const m=Math.max(1,Math.ceil((b-a)/F.sp));
     for(let i=1;i<m;i++){
      const id=['pier',axis,gi,part,i].join(':'),edit=F.parts?.[id]||{},home=a+(b-a)*i/m,
       at=Math.max(a+.75,Math.min(b-.75,home+(edit.offset||0)));
      if(F.parts?.[id]&&!edit.removed)R.piers.push({...P(at),id,gi,axis,home,at,lo:a,hi:b,size:edit.size||16/12,w:edit.w||2})
     }
    }})}
  for(const r of model().rooms){if(!r.porch)continue;
   const E=[[{x:r.x,y:r.y},{x:r.x+r.w,y:r.y},{x:0,y:-1}],[{x:r.x+r.w,y:r.y},{x:r.x+r.w,y:r.y+r.h},{x:1,y:0}],[{x:r.x,y:r.y+r.h},{x:r.x+r.w,y:r.y+r.h},{x:0,y:1}],[{x:r.x,y:r.y},{x:r.x,y:r.y+r.h},{x:-1,y:0}]];
   for(const [a,b,o,part] of porchFoundationEdges(r,E,R.stems)){
    const id="skirt:"+r.id+":"+o.x+":"+o.y+(part?":"+part:""),edit=F.parts?.[id]||{},porchId=r.wrapOf||r.id;
    // Merge wrap legs on their common deck edge before offsetting the layers.
    const near=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<.05;
    const j=R.skirts.find(q=>q.porchId===porchId&&q.o.x===o.x&&q.o.y===o.y&&(near(q.w.b,a)||near(q.w.a,b)));
    if(j){if(near(j.w.b,a))j.w.b=b;else j.w.a=a;j.rooms.push(r.id)}
    else R.skirts.push({id,rooms:[r.id],fwid:edit.fwid||F.fw,porchId,w:{a,b},t:edit.t||F.st,o,...foundationFacing(F)})
   }
   {const SP=porchStep(r);if(SP&&F.ffh>.45){R.steps.push({...SP,...porchStairSize(F),rid:r.id})}}}
  for(const q of R.skirts){
   const meet=porchFoundationMeet(q,R.stems);
   q.shift=F.parts?.[q.id]?.offset??meet?.shift??0;
   q.proj=meet?.s.proj??1/12;
   const {w,o,t,vt}=q,u=dir(w),out=q.shift-vt,c=out-t/2,L=len(w);
   for(const step of R.steps)if(q.rooms.includes(step.rid)&&step.o.x===o.x&&step.o.y===o.y){
    if(step.mid<w.a[step.ax]-.01||step.mid>w.b[step.ax]+.01)continue;
    step.edge+=o[step.cross]*q.shift;
    for(const end of step.ends)if(end.back){
     end.back+=q.shift;end.limit+=q.shift
    }
   }
   const P=(s,h)=>({x:w.a.x+u.x*s+o.x*h,y:w.a.y+u.y*s+o.y*h});
   Object.assign(q,{P,u,out,c,own:Math.abs(u.x)>=Math.abs(u.y),s0:0,s1:L,vs0:0,vs1:L});
  }
  joinFoundationRuns(R.skirts,R.stems);
  for(const c of CHIMS())R.pads.push({id:"chim:"+c.id,x:c.x,y:c.y,w:(c.w||3)+2,d:(c.d||3)+2,chim:c});
  for(const p of R.pads){const edit=F.parts?.[p.id];if(edit){p.w=edit.w||p.w;p.d=edit.d||p.d}}
  fdComponents(R);
  const extraWalls=R.items.filter(q=>q.kind==='wall');
  // Count concrete only once where strips and pads meet. Skip polygon work
  // when a caller only needs support locations or wall dimensions.
  let footprint;
  R.footings=()=>footprint??=foundationUnion([...R.stems,...R.skirts,...R.pads,...R.piers,...R.items,...R.supports].map(footingRing).filter(Boolean));
  const LF=extraWalls.reduce((s,q)=>s+len(q),0)+R.stems.reduce((t,q)=>t+Math.hypot(q.b.x-q.a.x,q.b.y-q.a.y),0)+R.skirts.reduce((t,q)=>t+Math.hypot(q.b.x-q.a.x,q.b.y-q.a.y),0),hgt=(F.type==='basement'?(F.bd||9.5):F.ffh+F.frost)-F.fd*(F.type==='crawl'||F.type==='basement'?1:0)-F.fdp;
  R.stats={lf:LF,get cy(){
   const area=R.footings().reduce((sum,poly)=>sum+poly.reduce((a,ring,i)=>a+(i?-1:1)*Math.abs(loopArea(ring)),0),0);
   return area*F.fdp/27
  },block:Math.ceil(LF*Math.max(0,hgt)/.889*1.05),hgt};
  return R}finally{if(lv)exitLevel(lv)}}
// Join the actual offset faces. At a return the adjoining wall can have a
// different assembly, thickness or setback. Never assume a square end cap.
function joinFoundationRuns(runs,house=[]){
 const ends=runs.flatMap(q=>[0,1].map(i=>({q,i,p:i?q.w.b:q.w.a})));
 const map=new Map();
 for(const {q,i,p} of ends){
  let match=null,near=q.porchId ? .05 : .75;
  for(const e of ends){
   if(e.q===q||e.q.porchId!==q.porchId||(!q.porchId&&e.i===i))continue;
   const d=Math.hypot(e.p.x-p.x,e.p.y-p.y);
   if(d<near){near=d;match=e.q}
  }
  if(match)map.set(q.id+'/'+i,match)
 }
 for(const q of runs){
  const L=len(q.w),neighbors=[0,1].map(i=>map.get(q.id+'/'+i));
  // A porch return meets the finished house face. Its footing continues
  // underneath to join the house footing.
  const stops=[0,L].map((s,i)=>{
   if(neighbors[i])return s;
   const p=q.P(s,q.c);
   for(const wall of house){
    const d=q.u.x*wall.o.x+q.u.y*wall.o.y;
    if((i?-d:d)<.99)continue;
    const x=p.x-wall.w.a.x,y=p.y-wall.w.a.y,along=x*wall.u.x+y*wall.u.y;
    if(along<wall.vs0-.01||along>wall.vs1+.01)continue;
    const delta=(wall.out+wall.vt-x*wall.o.x-y*wall.o.y)/d;
    if(Math.abs(delta)<Math.min(1.5,L/2))return s+delta
   }
   return s
  });
  const face=(r,side,mode)=>{
   if(mode==='veneer')return r.out+(side===1?r.vt:r.gap);
   if(mode==='air')return r.out+(side===1?r.gap:0);
   if(mode==='cap')return r.shift+r.proj-(side===1?0:8/12);
   return r.c+side*(mode==='foot'?r.fwid:r.t)/2
  };
  const joint=(i,side,mode)=>{
   const other=neighbors[i],s=i?L:0;
   const p=q.P(s,face(q,side,mode));
   if(!other)return mode==='foot'?s:stops[i];
   const d=q.u.x*other.o.x+q.u.y*other.o.y;
   if(Math.abs(d)<.05)return s;
   const target=other.P(0,face(other,side,mode)),delta=((target.x-p.x)*other.o.x+(target.y-p.y)*other.o.y)/d;
   return Math.abs(delta)<6?s+delta:s
  };
  const ring=mode=>[[0,1],[1,1],[1,-1],[0,-1]].map(([i,side])=>q.P(joint(i,side,mode),face(q,side,mode)));
  q.wallRing=ring('wall');q.footRing=ring('foot');
  if(q.gap)q.gapRing=ring('air');
  if(q.vt)q.veneerRing=ring('veneer');
  // Square 3D runs share one butt joint at each orthogonal corner.
  const end=(i,mode)=>{
   const other=neighbors[i];
   if(!other&&q.porchId)return stops[i];
   if(other&&Math.abs(q.u.x*other.u.x+q.u.y*other.u.y)>.999)return i?L:0;
   if(!other||Math.abs(q.u.x*other.u.x+q.u.y*other.u.y)>.001)
    return mode==='veneer'?(i?q.vs1:q.vs0):(i?q.s1:q.s0);
   const through=q.own===other.own?q.id<other.id:q.own;
   return ((i===1)===through?Math.max:Math.min)(joint(i,1,mode),joint(i,-1,mode))
  };
  const a=end(0,'wall'),b=end(1,'wall');
  if(b>a+.01){q.s0=a;q.s1=b}
  q.a=q.fa=q.P(q.s0,q.c);q.b=q.fb=q.P(q.s1,q.c);
  if(q.porchId){q.cap0=end(0,'cap');q.cap1=end(1,'cap')}
  q.vsegs=[];
  if(q.vt){
   q.vs0=end(0,'veneer');q.vs1=end(1,'veneer');
   let start=q.vs0;
   for(const[left,right]of (q.cuts||[]).slice().sort((p,r)=>p[0]-r[0])){
    if(left>start)q.vsegs.push([start,Math.min(left,q.vs1)]);
    start=Math.max(start,right)
   }
   if(q.vs1>start)q.vsegs.push([start,q.vs1])
  }
 }
}
function foundationBand(q,t,offset=0){
 const u=dir(q);
 return [[q.a,1],[q.b,1],[q.b,-1],[q.a,-1]].map(([p,k])=>{
  const d=offset+k*t/2;
  return {x:p.x-u.y*d,y:p.y+u.x*d}
 })
}
function footingRing(q){
 if(q.footRing)return q.footRing;
 if(q.fwid||q.kind==='foot')return foundationBand(q,q.fwid||q.t);
 if(!q.chim&&!q.axis&&!fdPoint(q.kind))return null;
 const w=q.w/2,d=(q.d||q.w)/2;
 return [{x:q.x-w,y:q.y-d},{x:q.x+w,y:q.y-d},{x:q.x+w,y:q.y+d},{x:q.x-w,y:q.y+d}]
}
function foundationPolygon(ring){
 return [ring.map(p=>[Math.round(p.x*1e5)/1e5,Math.round(p.y*1e5)/1e5])]
}
function foundationUnion(rings){
 if(!rings.length)return [];
 const polys=rings.map(foundationPolygon);
 let merged=polys;
 try{merged=window.polygonClipping.union(...polys)}catch(err){console.warn('Foundation outline',err)}
 return merged
}
function foundationPath(rings){return foundationOutline(foundationUnion(rings))}
function foundationOutline(merged,project=toS){
 return merged.flat().map(r=>'M'+r.map(([x,y])=>{const p=project({x,y});return N(p.x)+' '+N(p.y)}).join('L')+'Z').join('')
}
function footingTop(F){return F.type==='basement'?-(F.bd||9.5)-.35:-F.ffh-.3}
function footingGeometry(polys,depth){
 const points=ring=>ring.map(([x,y])=>new THREE.Vector2(x,-y));
 const shapes=polys.map(([outer,...holes])=>{
  const shape=new THREE.Shape(points(outer));
  for(const hole of holes)shape.holes.push(new THREE.Path(points(hole)));
  return shape
 });
 const geo=new THREE.ExtrudeGeometry(shapes,{depth,bevelEnabled:false});
 return geo.rotateX(-Math.PI/2)
}
function foundationPart(fd,id){
 return fd&&[...fd.stems,...fd.skirts,...fd.piers,...fd.pads].find(q=>q.id===id)
}

return {
 foundationFacing,fdnCalc,foundationBand,footingRing,foundationPolygon,foundationUnion,
 foundationPath,foundationOutline,footingTop,footingGeometry,foundationPart
}
}
