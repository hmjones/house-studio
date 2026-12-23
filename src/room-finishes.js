function createRoomFinishes({
 STAIRS,stairRects,dormerHoleFaces,roomEaveFaces,roofFaces,plane3,clipPoly,parea,TRIM,groundFloorType,FDN,roomFloor,CABS,isU,cuCat,inRm,cuBody,cabRects,FIX,fixFrame,roomFaceRuns,MAT,finishTex,openingGeo,baseOpeningHalf,subtract,trimSweep,baseProf,crownProf,RRECTS,entryFloorPieces,cutRoofFaces
}){
function buildRoomFinishes({M,ceilingCuts,stairCuts,openingsByWall=groupWallOpenings(M.openings),LI,elev,CUT0,LVZ,H0,H,m,roomTrim,paintSpans,add,tag}){
 // Clip horizontal ceilings to the underside of the roof, preserving
 // dormer openings and stairwells. Roof faces use world elevations.
 ceilingCuts??=STAIRS().filter(s=>s.lv===LI).flatMap(stairRects);
 const lowFaces=[];
 if(!elev&&!CUT0&&M.rooms.some(r=>!r.porch&&r.ceil!=='vault')){
  for(const roof of M.roofs){
   if(roof.porchOf||(roof.onLv||0)>LI)continue;
   for(const f of dormerHoleFaces(roof,roomEaveFaces(roof,roofFaces(roof).faces),false)){
    if(f.inner)continue;
    const pl=plane3(f[0],f[1],f[2]);if(!pl)continue;
    const poly=clipPoly(f,pl.a,pl.b,pl.c-(roof.th||.75)-LVZ-H0);
    if(poly.length<3||parea(poly)<1e-7||!poly.some(p=>p[2]>LVZ))continue;
    lowFaces.push(poly.map(([x,y])=>[x,y]))
   }
  }
 }

 function trimObstacles(r){
   const blocks=[];
   for(const c of CABS()){
    if(isU(c)){
     if(cuCat(c)==='upper')continue;
     const {x,y}=cuBody(c);
     if(!inRm(r,x,y))continue
    }else if(c.room!==r.id||!['base','tall','island'].includes(c.layer))continue;
    blocks.push(...cabRects(c))
   }
   for(const f of FIX()){
    if(f.kind==='toilet'||f.kind==='freetub'||(f.room!==r.id&&!inRm(r,f.x,f.y)))continue;
    const {P}=fixFrame(f),A=P(-f.w/2,0),B=P(f.w/2,f.d+(f.kind==='fireplace'?.1:0));
    blocks.push({x0:Math.min(A.x,B.x),y0:Math.min(A.y,B.y),x1:Math.max(A.x,B.x),y1:Math.max(A.y,B.y),fp:f.kind==='fireplace'})
   }

   return blocks.map(({x0,x1,y0,y1,fp})=>({
    fp,corners:[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}]
   }))
 }

 function buildTrim(r){
  const TR=TRIM(r),blocks=trimObstacles(r),trimMat=roomTrim(r);
  const baseZ=LI===0&&groundFloorType(r,FDN())==='slab'?roomFloor(r,LI).top:0;
  const bh=TR.bh/12,ch=TR.ch/12;
  for(const run of roomFaceRuns(r,true)){
   const id=run.w?.id,color=r.accents?.[id]||r.paintColor;
   if(m===MAT.color&&id&&color){
    if(!paintSpans.has(id))paintSpans.set(id,[]);
    paintSpans.get(id).push({run,material:finishTex({kind:'paint',color},false)})
   }
   let base=[[run.a,run.b]];
   if(run.w)for(const o of openingsByWall.get(id)||[]){
    if(o.type==='window'&&o.sill>=baseZ+bh||o.rec&&o.id!==run.door?.id)continue;
    const g=openingGeo(o);
    if(!g)continue;
    const c=run.s(g.c),half=baseOpeningHalf(o,run.w,TR);
    base=subtract(base,c-half,c+half)
   }
   // Crown spans doorways and cabinets, stopping at full-height fireplaces.
   let crown=base.length?[[run.a,run.b]]:[];
   for(const cut of stairCuts?.get(id)||[]){
    const a=run.s(cut.A),b=run.s(cut.B),lo=Math.min(a,b),hi=Math.max(a,b);
    if(cut.sill<baseZ+bh)base=subtract(base,lo,hi);
    if(cut.sill<H)crown=subtract(crown,lo,hi)
   }
   for(const {corners,fp} of blocks){
    const ds=corners.map(p=>(p.x-run.A.x)*run.n.x+(p.y-run.A.y)*run.n.y);
    const touches=Math.min(...ds)<=.35&&Math.max(...ds)>=-.05;
    if(!touches&&!(fp&&r.fpCeil))continue;
    const ts=corners.map(run.s),lo=Math.min(...ts),hi=Math.max(...ts);
    if(touches)base=subtract(base,lo-.02,hi+.02);
    if(fp&&r.fpCeil)crown=subtract(crown,lo,hi)
   }
   const sweep=(segments,profile,z)=>{
    for(const [a,b] of segments){
     if(b-a<=.08)continue;
     const g=trimSweep(run.P(a),run.P(b),run.n,profile,a===run.a?run.kA:0,b===run.b?run.kB:0);
     add(g,trimMat,0,z,0,0,false,'trim')
    }
   };
   if(TR.base!=='none'&&base.length)sweep(base,baseProf(TR.base,bh,TR.bt/12),baseZ);
   if(TR.crown!=='none'&&r.ceil!=='vault'&&crown.length)sweep(crown,crownProf(TR.crown,ch,H-.005,TR.cp/12),0)
  }
 }

 function buildCeiling(r){
   const cf=r.ceilF||'drywall';
   for(const q of RRECTS(r)){
     const x0=q.x,y0=q.y,x1=q.x+q.w,y1=q.y+q.h,z=H0-.004,along=q.w>=q.h;
     const pm=cf==='beadboard'||cf==='shiplap'?finishTex({kind:'lap',color:'#f3f2ee',exp:cf==='beadboard'?3:7},false):m.wall;
     const pos=[],uv=[];
     const cuts=lowFaces.filter(ring=>!ring.every(v=>v[0]<=x0)&&!ring.every(v=>v[0]>=x1)&&!ring.every(v=>v[1]<=y0)&&!ring.every(v=>v[1]>=y1));
     for(const p of entryFloorPieces(q,ceilingCuts)){
      let faces=[[[p.x,p.y,z],[p.x+p.w,p.y,z],[p.x+p.w,p.y+p.h,z],[p.x,p.y+p.h,z]]];
      if(cuts.length){
       // Subtract the complete set before triangulation. At near-coincident
       // valleys retry on a coarser grid if the boolean cannot close a ring.
       const trim=digits=>{
        const snap=path=>path.map(loop=>loop.map(pt=>pt.map(v=>+v.toFixed(digits))));
        return cutRoofFaces(faces,cuts[0],(surface,first)=>polygonClipping.difference(snap(surface),snap(first),...cuts.slice(1).map(ring=>snap([ring]))))
       };
       try{faces=trim(6)}catch{try{faces=trim(4)}catch(err){console.warn('Ceiling cut failed',r.id,err);continue}}
      }
      for(const f of faces)for(let j=2;j<f.length;j++)for(const [x,y] of [f[0],f[j-1],f[j]]){
       pos.push(x,z,y);uv.push(along?y:x,along?x:y)
      }
     }
     if(!pos.length)continue;
     const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
     add(g,pm,0,0,0,0,false).userData.ceiling=true;
     addCeilingDetails(r,q,cf,along)
   }
 }

 function addCeilingDetails(r,q,finish,along){
  const {x,y,w,h}=q,cx=(x+(x+w))/2,cy=(y+(y+h))/2;
  const beam=(width,depth,length,mat,px,py)=>{
   add(new THREE.BoxGeometry(width,depth,length),mat,px,H-depth/2,py,0,true,'trim')
  };
  if(finish==='beams'){
   const mat=MAT.beamW||(MAT.beamW=new THREE.MeshStandardMaterial({
    color:new THREE.Color(r.beamC||'#6e4c34').convertSRGBToLinear(),roughness:.8
   }));
   const length=along?w:h,count=Math.max(1,Math.round(length/4.5));
   for(let i=1;i<count;i++){
    const t=(along?x:y)+length*i/count;
    if(along)beam(.5,.62,h,mat,t,cy);
    else beam(w,.62,.5,mat,cx,t)
   }
  }else if(finish==='coffered'){
   const grid=(start,length,place)=>{
    const n=Math.max(2,Math.round(length/4.5));
    for(let i=0;i<=n;i++){
     const size=(i===0||i===n) ? .35 : .45;
     const t=Math.min(start+length-size/2,Math.max(start+size/2,start+length*i/n));
     place(size,t)
    }
   };
   grid(x,w,(size,t)=>beam(size,.45,h,m.frame,t,cy));
   grid(y,h,(size,t)=>beam(w,.45,size,m.frame,cx,t))
  }else if(finish==='tray'){
   const width=Math.min(1.75,Math.min(w,h)/4);
   for(const t of [y+width/2,y+h-width/2])beam(w,.6,width,m.wall,cx,t);
   for(const t of [x+width/2,x+w-width/2])beam(width,.6,h-2*width,m.wall,t,cy)
  }
 }

 for(const r of M.rooms){
  if(r.porch)continue;
  tag({kind:'room',id:r.id});
  buildTrim(r);
  if(r.ceil!=='vault'&&!elev&&!CUT0)buildCeiling(r)
 }
 tag(null)
}

return {
 buildRoomFinishes
}
}
