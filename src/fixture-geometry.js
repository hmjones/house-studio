function createFixtureGeometry({
 model,MAT,boxUV,cabinetFrontBuilder,cabinetMaterial,dir,finishTex,fixFrame,isExtW,polished,showerFinish,showerSettings,showerSizes,tileMaterial,tileLooks,W
}){
// Traverse the perimeter in fixture coordinates. Each run's positive depth
// points into the shower. Plan symbols and 3D parts share the same door jamb.
function showerEnclosure(f){
 const {P}=fixFrame(f),w=f.w/2,d=f.d,runs=[],supports=[];
 const edges=[[-w,0,1,0,f.w],[w,0,0,1,d],[w,d,-1,0,f.w],[-w,d,0,-1,d]];
 edges.forEach(([x,y,u,v,length],side)=>{
  const point=(s,n=0)=>[x+s*u-n*v,y+s*v+n*u];
  const a=P(x,y),b=P(x+u,y+v),dx=b.x-a.x,dy=b.y-a.y;
  const along=p=>(p.x-a.x)*dx+(p.y-a.y)*dy;
  const outside=p=>(p.y-a.y)*dx-(p.x-a.x)*dy;
  const spans=[];
  for(const wall of model().walls){
   const h=wall.t/2;
   if(Math.abs(outside(wall.a)-h)>.055||Math.abs(outside(wall.b)-h)>.055)continue;
   // A return ending at a perpendicular wall continues to its finished face.
   const cap=p=>{
    let extra=0;
    for(const other of model().walls){
     if(other===wall||Math.abs(along(other.a)-along(other.b))>.01)continue;
     if([other.a,other.b].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<.01))extra=Math.max(extra,other.t/2)
    }
    return extra
   };
   const s=along(wall.a),t=along(wall.b);
   if(Math.max(s,t)<0||Math.min(s,t)>length)continue;
   const lo=Math.max(0,Math.min(s,t)-cap(s<t?wall.a:wall.b));
   const hi=Math.min(length,Math.max(s,t)+cap(s<t?wall.b:wall.a));
   if(hi<=lo)continue;
   let parts=[[lo,hi]];
   for(const o of model().openings||[]){
    if(o.wallId!==wall.id||o.sill>0||o.kind==='window')continue;
    const mid=s+Math.sign(t-s)*o.s;
    parts=parts.flatMap(([l,r])=>[[l,Math.min(r,mid-o.w/2)],[Math.max(l,mid+o.w/2),r]].filter(([a,b])=>b>a))
   }
   for(const [lo,hi] of parts)spans.push([lo,hi,isExtW(wall)])
  }
  const add=(a,b,solid)=>{
   if(b-a<=.001)return;
   const last=runs.at(-1);
   if(last?.side===side&&last.solid===solid)last.b=b;
   else runs.push({side,point,a,b,solid})
  };
  let start=0;
  for(const [lo,hi,exterior] of spans.sort((a,b)=>a[0]-b[0])){
   if(hi<=start)continue;
   // Keep the tile continuous across splits, but only combine plumbing
   // supports when the adjoining walls have the same exposure.
   const last=supports.at(-1);
   if(last?.side===side&&last.exterior===exterior&&lo<=start+.001)last.b=hi;
   else supports.push({side,point,a:Math.max(start,lo),b:hi,exterior});
   add(start,lo,false);add(Math.max(start,lo),hi,true);start=hi
  }
  add(start,length,false)
 });
 const swing=Math.PI/4;
 // In door coordinates the footprint must intersect the wedge between
 // the closed leaf and its open position, within one door width.
 function blocked(r,hinge,sign,width){
  const p=P(...r.point(hinge)),q=P(...r.point(hinge+sign)),out=P(...r.point(hinge,-1));
  const along=v=>(v.x-p.x)*(q.x-p.x)+(v.y-p.y)*(q.y-p.y);
  const across=v=>(v.x-p.x)*(out.x-p.x)+(v.y-p.y)*(out.y-p.y);
  const hit=(a,b,h=0)=>{
   const x=along(a),y=across(a),X=along(b),Y=across(b);
   if(Math.max(x,X)+h<.01||Math.max(y,Y)+h<.01)return false;
   const depth=Math.max(0,Math.min(y,Y)-h);
   const reach=Math.max(Math.min(x,X)-h,depth/Math.tan(swing));
   return reach<=Math.max(x,X)+h&&Math.hypot(reach,depth)<width
  };
  for(const item of model().fix||[]){
   if(item===f||item.id&&item.id===f.id)continue;
   const frame=fixFrame(item);
   if(hit(frame.P(-item.w/2,0),frame.P(item.w/2,item.d)))return true
  }
  return model().walls.some(w=>hit(w.a,w.b,w.t/2))
 }
 const options=[];
 for(const [i,r] of runs.entries()){
  const len=r.b-r.a;
  if(r.solid||len<1.5)continue;
  const prev=runs.at(i-1),next=runs[(i+1)%runs.length];
  const p=P(...r.point(r.a)),q=P(...r.point(r.b)),out=P(...r.point(r.a,-1));
  const horizontal=Math.abs(q.x-p.x)>Math.abs(q.y-p.y);
  const label=horizontal?(out.y<p.y?'Top':'Bottom'):(out.x<p.x?'Left':'Right');
  const ends=horizontal?(p.x<q.x?['Left','Right']:['Right','Left']):(p.y<q.y?['Top','Bottom']:['Bottom','Top']);
  const key=r.side+'-'+runs.slice(0,i).filter(t=>!t.solid&&t.side===r.side).length;
  const width=Math.min(2.5,len-.28);
  const make=(sign,shift=0)=>{
   const support=sign>0?prev:next;
   const inset=support.solid?.08:.18;
   const limit=Math.max(0,len-width-inset-.1),offset=Math.min(limit,Math.max(0,shift));
   const hinge=(sign>0?r.a:r.b)+sign*(inset+offset);
   const clash=blocked(r,hinge,sign,width);
   const score=(width>=2.49?20:0)+(support.solid?6:0)+(r.side===2?4:0)+Math.min(3,len)-(clash?100:0);
   return {run:r,key,label,ends,sign,swing,hinge,latch:hinge+sign*width,score,clash,offset,limit}
  };
  const a=make(1),b=make(-1);
  options.push({choice:b.score>a.score?b:a,make})
 }
 const choices=options.map(o=>o.choice);
 const manual=options.find(o=>o.choice.key===f.showerDoor?.key);
 const door=manual?manual.make(f.showerDoor.sign===-1?-1:1,f.showerDoor.offset||0):
  choices.reduce((best,d)=>!best||d.score>best.score?d:best,null);
 const plumbing=supports.filter(r=>r.b-r.a>.5)
  .sort((a,b)=>Number(a.exterior)-Number(b.exterior)||(b.b-b.a)-(a.b-a.a))[0];
 return {runs,door,choices,manual:!!manual,plumbing}

}
function fix3d(f,ctx){
 const M=model();
 const {add,m,mc}=ctx,{P,f:fd,u}=fixFrame(f),ry=-Math.atan2(u.y,u.x);
 const finish=(color,roughness,metalness=0)=>{
  if(!m||m!==MAT.color)return mc(color);
  const key='bath'+color+roughness+':'+metalness;
  if(m[key])return m[key];
  const mat=new THREE.MeshStandardMaterial({color,roughness,metalness,side:THREE.DoubleSide});
  return m[key]=metalness||color==='#bbc5c5'?mat:polished(mat,roughness)
 };
 const por=finish('#faf9f4',.135),chrome=finish('#cca36a',.27,.53),dark=mc('#645a4d'),top=finish('#f3eee4',.19);
 const box=(s0,s1,d0,d1,z0,z1,mat)=>{
  const c=P((s0+s1)/2,(d0+d1)/2);
  add(boxUV(s1-s0,z1-z0,d1-d0),mat,c.x,(z0+z1)/2,c.y,ry,true,'trim')
 };
 const put=(g,s,d,z,mat,edge=false)=>{const c=P(s,d);add(g,mat,c.x,z,c.y,ry,true,edge?'trim':false)};
 const cyl=(s,d,rs,rd,a,b,mat,edge)=>put(new THREE.CylinderGeometry(rs,rs,b-a,32).scale(1,1,rd/rs),s,d,(a+b)/2,mat,edge);
 const pipe=(points,r,mat=chrome)=>{
  const curve=new THREE.CatmullRomCurve3(points.map(([s,d,z])=>new THREE.Vector3(s,z,-d)));
  put(new THREE.TubeGeometry(curve,24,r,10,false),0,0,0,mat)
 };
 const turned=(profile,s,d,mat,stretch=1)=>{
  const g=new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),48);
  put(g.scale(1,1,stretch),s,d,0,mat)
 };
 const rounded=(p,x,y,w,h,r)=>{
  const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2;
  p.moveTo(a+r,l);p.lineTo(b-r,l);p.quadraticCurveTo(b,l,b,l+r);
  p.lineTo(b,t-r);p.quadraticCurveTo(b,t,b-r,t);p.lineTo(a+r,t);
  p.quadraticCurveTo(a,t,a,t-r);p.lineTo(a,l+r);p.quadraticCurveTo(a,l,a+r,l);p.closePath();return p
 };
 const slab=(shape,z,h,b,mat)=>put(new THREE.ExtrudeGeometry(shape,{depth:h-2*b,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:6}).rotateX(-Math.PI/2),0,0,z+b,mat,true);
 const W2=f.w/2,D=f.d;
 if(f.kind==='toilet'){
  const b=D*.25,c=D*.63,r=W2*.76,L=D*.36/r;
  // Pedestal, flared vitreous bowl and rolled lip.
  turned([[0,0],[r*.69,0],[r*.7,.045],[r*.66,.09],[r*.53,.16],[r*.49,.42],[r*.5,.56],[r*.57,.67],[r*.78,.78],[r*.91,.91],[r*.98,1.07],[r,1.24],[r,1.29],[r*.97,1.32],[r*.78,1.32],[r*.73,1.28],[r*.7,1.08],[r*.57,.92],[r*.26,.81],[0,.8]],0,c,por,L);
  const tank=(scale,z,h)=>slab(rounded(new THREE.Shape(),0,b*.57,f.w*scale,b*.86,.12),z,h,.024,por);
  tank(.86,1.24,1.18);tank(.93,2.42,.105);
  slab(rounded(new THREE.Shape(),0,b,.77*W2,b*1.3,.14),0,1.29,.02,por);
  const seat=rounded(new THREE.Shape(),0,c,r*1.95,D*.69,Math.min(r*.94,D*.3));
  seat.holes.push(rounded(new THREE.Path(),0,c,r*1.4,D*.52,Math.min(r*.64,D*.22)));
  slab(seat,1.345,.075,.014,por);
  slab(rounded(new THREE.Shape(),0,c,r*1.98,D*.69,Math.min(r*.96,D*.31)),1.436,.071,.017,por);
  for(const s of [-1,1])cyl(s*r*.5,b*1.13,.054,.054,1.28,1.42,chrome);
  cyl(0,b*.57,.094,.094,2.523,2.54,chrome);cyl(0,b*.57,.076,.076,2.54,2.548,por)
 }
 else if(f.kind==='vanity'){
  const body=cabinetMaterial(f.finish||'whiteOak',m,mc),n=f.sinks||(f.w>=5?2:1);
  const G={a:P(0,0),n:fd,u},post=Math.min(.14,f.w*.1),front=D-.035;
  const drawer=cabinetFrontBuilder({add,body,metal:chrome,S:{door:'shaker',drawerHW:'bar',rail:1.5,pairAt:48},
   boxW:(_,a,b,d,e,l,h,mat)=>box(a,b,d,e,l,h,mat)});
  for(const x of [-W2,W2-post]){
   for(const d of [.025,front-post])box(x,x+post,d,d+post,0,2.84,body);
   box(x+.015,x+post-.015,.025,front,1.03,2.84,body)
  }
  box(-W2+.03,W2-.03,.055,front-.03,.36,.445,body);
  box(-W2+post,W2-post,.04,front-.07,1.05,2.32,body);
  box(-W2+post,W2-post,front-.1,front-.07,2.32,2.84,body);
  const counter=rounded(new THREE.Shape(),0,D/2,f.w+.045,D+.055,.045);
  for(let i=0;i<n;i++){
   const width=(f.w-2*post)/n,sc=(i-(n-1)/2)*width;
   for(const [y0,y1] of [[1.058,2.03],[2.048,2.825]])drawer(G,{t:'drawer',a:sc-width/2+.012,b:sc+width/2-.012,y0,y1},front-.0625,1);
   const w=Math.min(1.55,width*.76),h=Math.min(1.1,D*.57),dc=D*.57;
   counter.holes.push(rounded(new THREE.Path(),sc,dc,w,h,.06));
   const basin=rounded(new THREE.Shape(),sc,dc,w+.095,h+.095,.09);
   basin.holes.push(rounded(new THREE.Path(),sc,dc,w+.025,h+.025,.08));
   slab(basin,2.4,.44,.006,por);
   box(sc-w/2-.025,sc+w/2+.025,dc-h/2-.025,dc+h/2+.025,2.38,2.42,por);
   cyl(sc,dc,.069,.069,2.42,2.431,chrome);
   // Keep the mirror off glazing and door openings behind the vanity.
   const radius=Math.min(.96,width*.425),back=P(sc,0);
   if(f.mirror!=='none'&&radius>.34&&!M.openings.some(o=>{
    const w=W(o.wallId);if(!w)return false;
    const axis=dir(w),x=back.x-w.a.x,y=back.y-w.a.y;
    return Math.abs(axis.x*y-axis.y*x)<w.t/2+.13&&Math.abs(axis.x*x+axis.y*y-o.s)<o.w/2+radius
   })){
    const arch=(r,lo)=>{
     const shape=new THREE.Shape();
     shape.moveTo(-r,lo);shape.lineTo(r,lo);shape.lineTo(r,5.83);
     shape.absarc(0,5.83,r,0,Math.PI,false);shape.closePath();return shape
    };
    const frame=arch(radius,3.65);
    frame.holes.push(arch(radius-.035,3.685));
    put(new THREE.ExtrudeGeometry(frame,{depth:.055,bevelEnabled:false}),sc,.08,0,chrome,true);
    const glass=finish('#bbc5c5',.18,.14);
    put(new THREE.ShapeGeometry(arch(radius-.034,3.684)),sc,.065,0,glass)
   }
   const tap=D*.155;
   turned([[.086,2.96],[.086,2.99],[.055,3.02],[.04,3.13]],sc,tap,chrome);
   pipe([[sc,tap,3.08],[sc,tap,3.47],[sc,tap+.06,3.6],[sc,tap+.2,3.66],[sc,tap+.34,3.61],[sc,tap+.41,3.48]],.033);
   for(const sign of [-1,1]){
    const x=sc+sign*Math.min(.34,width*.31);
    turned([[.073,2.96],[.073,2.99],[.045,3.02],[.026,3.12],[.04,3.17],[0,3.18]],x,tap,chrome);
    box(x-.085,x+.085,tap-.016,tap+.016,3.14,3.17,chrome)
   }
  }
  slab(counter,2.84,.12,.014,top);box(-W2,W2,0,.055,2.96,3.28,top)
 }
 else if(f.kind==='freetub'){
  // Revolve a continuous profile from the foot over the rolled rim into the bowl.
  const profile=[[0,0],[.76,0],[.8,.06],[.95,1.1],[1,1.8],[.995,1.87],[.97,1.9],[.92,1.9],[.9,1.86],[.86,1.2],[.69,.4],[.6,.29],[0,.29]];
  const bowl=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),64);
  bowl.scale(W2,1,D/2);add(bowl,por,f.x,0,f.y,ry,true,'trim');
  cyl(0,D/2,.09,.09,.29,.3,chrome);
  const tap=W2*.84,back=D*.13;
  cyl(tap,back,.11,.11,0,.06,chrome);cyl(tap,back,.045,.045,0,2.55,chrome);
  box(tap-.045,tap+.045,back,D/2,2.47,2.55,chrome);cyl(tap,D/2,.044,.044,2.37,2.55,chrome)
 }
 else if(['tub','tiletub','tubshower','tileshower','shower'].includes(f.kind)){
  const shower=f.kind==='tileshower'||f.kind==='shower',insert=f.kind==='tubshower';
  const base=shower?.16:1.55,ceiling=M.wallH||8;
  const H=f.kind==='tileshower'?ceiling:Math.min(ceiling,insert?6.75:9);
  const grout=mc(M.interior?.grout||'#a6a49d'),tile=finish(insert?'#ebe9e3':M.interior?.shower||'#ebe9e3',.2),metal=chrome;
  const pattern=showerFinish(f),wall=!insert&&f.kind!=='tub'&&Object.hasOwn(tileLooks,pattern)&&!ctx.elev?tileMaterial(f,'wallTile',pattern,showerSettings(f,'wallTile')):null;
  const pan=ctx.elev||!shower?por:tileMaterial(f,'panTile',f.panTile||M.interior?.panTile||'mosaic',showerSettings(f,'panTile'));
  if(shower){
   box(-W2,W2,0,D,0,base,pan);if(f.kind!=='tileshower')box(-W2,W2,D-.22,D,base,.34,top);
   cyl(0,D/2,.14,.14,base,base+.01,metal);
   for(let j=-2;j<=2;j++)box(-.09,.09,D/2+j*.04-.008,D/2+j*.04+.008,base+.01,base+.015,chrome)
  }else{
   // Apron, rim and recessed well with rounded corners.
   const rim=new THREE.Shape();
   rim.moveTo(-W2,0);rim.lineTo(W2,0);rim.lineTo(W2,D);rim.lineTo(-W2,D);rim.closePath();
   const cut=new THREE.Path(),a=W2-.21,b=D-.21,r=Math.min(.4,a*.7,(b-.21)*.4);
   cut.moveTo(-a+r,.21);cut.lineTo(a-r,.21);cut.quadraticCurveTo(a,.21,a,.21+r);
   cut.lineTo(a,b-r);cut.quadraticCurveTo(a,b,a-r,b);cut.lineTo(-a+r,b);
   cut.quadraticCurveTo(-a,b,-a,b-r);cut.lineTo(-a,.21+r);cut.quadraticCurveTo(-a,.21,-a+r,.21);
   rim.holes.push(cut);
   const shell=new THREE.ExtrudeGeometry(rim,{depth:base-.06,bevelThickness:.03,bevelSize:.025,bevelSegments:3});
   shell.rotateX(-Math.PI/2);const origin=P(0,0);add(shell,por,origin.x,.03,origin.y,ry,true,'trim');
   box(-W2+.05,W2-.05,.05,D-.05,0,.28,por);
   cyl(-W2+.68,D/2,.09,.09,.28,.29,chrome);
   box(-W2+.07,-W2+.58,D/2-.055,D/2+.055,1.93,2.04,chrome)
  }
  if(f.kind==='tub'){
   const x=-W2+.125,d=D/2;
   pipe([[x,d,1.55],[x,d,1.91],[x+.06,d,1.98],[x+.32,d,1.98],[x+.4,d,1.92]],.045);
   for(const sign of [-1,1])cyl(x,d+sign*.28,.06,.06,1.55,1.68,chrome);
   return
  }
  if(f.kind==='tileshower'){
   const {runs,door,plumbing}=showerEnclosure(f),topZ=Math.min(H,7);
   const glass=fix3d.showerGlass||(fix3d.showerGlass=new THREE.MeshStandardMaterial({
    color:'#b9d1d2',transparent:true,opacity:.16,roughness:.07,depthWrite:false
   }));
   const edgeGlass=fix3d.edgeGlass||(fix3d.edgeGlass=new THREE.MeshStandardMaterial({
    color:'#71918b',transparent:true,opacity:.48,roughness:.16,depthWrite:false
   }));
   const slab=(r,a,b,n0,n1,z0,z1,mat)=>{
    const [x,y]=r.point(a,n0),[X,Y]=r.point(b,n1);
    box(Math.min(x,X),Math.max(x,X),Math.min(y,Y),Math.max(y,Y),z0,z1,mat)
   };
   for(const [i,r] of runs.entries()){
    const {a,b}=r;
    if(r.solid){
     if(pattern)slab(r,a,b,0,.08,base,H,wall||tile);
     else{
      slab(r,a,b,0,.055,base,H,grout);
      const [tw,th]=showerSizes[M.interior?.tileSize]||showerSizes.medium;
      const cols=Math.max(1,Math.round((b-a)*12/tw)),rows=Math.max(1,Math.round((H-base)*12/th));
      const dx=(b-a)/cols,dz=(H-base)/rows;
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
       slab(r,a+i*dx+.006,a+(i+1)*dx-.006,.055,.08,base+j*dz+.006,base+(j+1)*dz-.006,tile)
     }
     continue
    }
    // Butt the curb into the side returns without overlapping their top faces.
    const inset=j=>(r.side%2&&!runs.at(j).solid) ? .2 : 0;
    if(b-a>inset(i-1)+inset((i+1)%runs.length))
     slab(r,a+inset(i-1),b-inset((i+1)%runs.length),0,.2,base,.34,top);
    const pane=(l,h,z=.34)=>{
     if(h-l<.025)return;
     slab(r,l,h,.085,.115,z,topZ,glass);
     // Polished edges are visible through the clear pane in color mode.
     if(ctx.elev||m!==MAT.color)return;
     slab(r,l,h,.084,.116,topZ-.014,topZ,edgeGlass);
     for(const x of [l,h])slab(r,x-.005,x+.005,.084,.116,z,topZ-.014,edgeGlass)
    };
    const lo=a+(runs.at(i-1).solid?.08:.1),hi=b-(runs[(i+1)%runs.length].solid?.08:.1);
    if(door?.run!==r){pane(lo,hi);continue}
    const {hinge,latch,sign}=door,l=Math.min(hinge,latch),h=Math.max(hinge,latch);
    pane(lo,l-.015);pane(l,h,.37);pane(h+.015,hi);
    for(const z of [1.1,topZ-.85])slab(r,hinge,hinge+sign*.17,.045,.155,z,z+.23,metal);
    const pull=latch-sign*.2;
    for(const z of [3,4])slab(r,pull-.03,pull+.03,-.07,.14,z,z+.06,metal);
    cyl(...r.point(pull,-.07),.035,.035,3,4.06,metal)
   }
   if(plumbing){
    const mid=(plumbing.a+plumbing.b)/2,z=Math.min(H-.15,6.55);
    const arm=(n,h)=>[...plumbing.point(mid,n),h];
    slab(plumbing,mid-.15,mid+.15,.08,.15,3,3.3,chrome);
    slab(plumbing,mid-.04,mid+.04,.15,.29,3.1,3.19,metal);
    const reach=Math.min(1.1,(plumbing.side%2?f.w:D)*.55);
    pipe([arm(.08,z),arm(reach-.18,z),arm(reach-.04,z-.02),arm(reach,z-.13),arm(reach,z-.21)],.029);
    const head=plumbing.point(mid,reach);
    turned([[0,z-.34],[.35,z-.34],[.35,z-.306],[.28,z-.29],[.16,z-.26],[.06,z-.2],[0,z-.2]],...head,chrome);
    cyl(...head,.31,.31,z-.347,z-.34,dark)
   }
   return
  }
  // Three-sided tub and shower inserts.
  const surround=(offset,from,to,z0,z1,mat,side,back=0)=>{
   if(side===0)box(from,to,back,offset,z0,z1,mat);
   else if(side<0)box(-W2+back,-W2+offset,from,to,z0,z1,mat);
   else box(W2-offset,W2-back,from,to,z0,z1,mat)
  };
  for(const side of [-1,0,1]){
   const backing=insert ? .09 : .055;
   const start=side ? .08 : -W2,end=side?D:W2;
   if(!insert&&pattern&&(wall||ctx.elev)){
    surround(.08,start,end,base,H,wall||tile,side);continue
   }
   surround(backing,side?backing:start,end,base,H,insert?por:grout,side);
   if(insert)continue;
   const [tw,th]=showerSizes[M.interior?.tileSize]||showerSizes.medium;
   const cols=Math.max(1,Math.round((end-start)*12/tw)),rows=Math.max(1,Math.round((H-base)*12/th));
   const dx=(end-start)/cols,dz=(H-base)/rows;
   for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=start+dx*i,z=base+dz*j;
    surround(.08,x+.006,x+dx-.006,z+.006,z+dz-.006,tile,side,backing)
   }
  }
  if(insert)for(const z of [3,4.5]){
   box(W2-.76,W2-.09,.09,.55,z,z+.09,por);
   box(-W2+.09,-W2+.65,.09,.55,z,z+.09,por)
  }
  const tap=-W2+.16,mid=D/2;
  box(tap-.09,tap+.04,mid-.15,mid+.15,3,3.3,chrome);
  box(tap,tap+.17,mid-.04,mid+.04,3.1,3.19,metal);
  if(insert||shower){
   const z=Math.min(H-.15,6.55);
   const reach=Math.min(.96,W2*.69),x=tap+reach;
   pipe([[tap-.08,mid,z],[x-.18,mid,z],[x-.04,mid,z-.02],[x,mid,z-.13],[x,mid,z-.21]],.029);
   turned([[0,z-.34],[.35,z-.34],[.35,z-.306],[.28,z-.29],[.16,z-.26],[.06,z-.2],[0,z-.2]],x,mid,chrome);
   cyl(x,mid,.31,.31,z-.347,z-.34,dark)
  }
  if(shower){
   const glass=fix3d.gl||(fix3d.gl=new THREE.MeshStandardMaterial({color:'#dbe7ea',transparent:true,opacity:.13,roughness:.1,depthWrite:false}));
   const edge=Math.min(1.25,W2-.1),y=D-.1,topZ=Math.min(H,7);
   if(W2-edge>.11)for(const sign of [-1,1]){
    const x=sign*(W2-.08),j=sign*(edge+.015);
    box(Math.min(x,j),Math.max(x,j),y-.015,y+.015,.34,topZ,glass)
   }
   box(-edge,edge,y-.015,y+.015,.37,topZ,glass);
   for(const z of [1.1,topZ-.85])box(-edge-.08,-edge+.08,y-.055,y+.055,z,z+.23,metal);
   const pull=edge-.2;
   for(const z of [3,4])box(pull-.03,pull+.03,y-.04,y+.17,z,z+.06,metal);
   cyl(pull,y+.17,.035,.035,3,4.06,metal)
  }
 }
 else if(f.kind==='fireplace'){const st=f.fp||'mantel',el=ctx.elev,H=M.wallH,trim=mc('#f2f1ec'),blk=mc('#1d1e20'),hearthM=mc(st==='modern'?'#4a4b4d':'#5d5a55'),fbW=Math.min(W2*2-1.2,st==='modern'?Math.max(3,W2*2-1.5):3.2),fbH=st==='modern'?1.3:2.6,fz=st==='modern'?1.5:.33,brk=el?mc('#fff'):finishTex({kind:'brick',color:'#8f5546'},false),stn=el?mc('#fff'):finishTex({kind:'stone',color:'#bdb5a6'},false),wood=mc('#6e4c34');
  /* the hearth in front, the firebox set back, then the surround of each style */
  const tbox=(s0,s1,d0,d1,z0,z1,mat)=>{if(mat!==brk&&mat!==stn)return box(s0,s1,d0,d1,z0,z1,mat);const c=P((s0+s1)/2,(d0+d1)/2);add(boxUV(s1-s0,z1-z0,d1-d0),mat,c.x,(z0+z1)/2,c.y,ry,true,'trim')};
  box(-W2-.25,W2+.25,D,D+1.5,0,.06,hearthM);box(-fbW/2,fbW/2,0,.1,fz,fz+fbH,blk);
  if(st==='mantel'){box(-W2,W2,0,.12,0,4.6,trim);box(-fbW/2-.5,fbW/2+.5,.12,.16,fz,fz+fbH+.5,mc('#e7e2d8'));box(-W2,-W2+.6,.12,.45,0,4.3,trim);box(W2-.6,W2,.12,.45,0,4.3,trim);box(-W2+.6,W2-.6,.12,.35,3.6,4.3,trim);box(-W2-.2,W2+.2,0,.75,4.3,4.5,trim);box(-W2-.25,W2+.25,0,.8,4.5,4.6,trim)}
  else if(st==='brick'){tbox(-W2,W2,0,D,0,5.2,brk);box(-fbW/2,fbW/2,D-.02,D+.01,fz,fz+fbH,blk);box(-W2-.2,W2+.2,0,D+.35,5.2,5.6,wood)}
  else if(st==='stone'){tbox(-W2,W2,0,D,.0,H-.01,stn);tbox(-W2,W2,D,D+1.5,0,1.5,stn);box(-fbW/2,fbW/2,D-.02,D+.01,1.5,1.5+fbH,blk);box(-W2*.75,W2*.75,0,D+.45,5.4,5.85,wood)}
  else{box(-W2,W2,0,D,0,H-.01,mc('#e9e6df'));box(-fbW/2,fbW/2,D-.02,D+.01,fz,fz+fbH,blk);box(-fbW/2-.03,fbW/2+.03,D,D+.02,fz-.03,fz+fbH+.03,mc('#2b2c2e'))}
  if(st==='mantel')box(-fbW/2,fbW/2,.1,.2,fz,fz+fbH,blk)}}

return {
 showerEnclosure,fix3d
}
}
