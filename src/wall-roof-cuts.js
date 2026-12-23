// Build once per level. Wall objects and sampled profiles belong to this render only.
function createWallRoofCuts({
  M,LI,sweepSteps,wallRoofProfile,roofClipDs,plateOff,oppositeRoofSide,roofFaces,wallEave,RPL,
  exWallType,WT,roofBase,endSides,crossSides,eaveWalls,roofBearing,roofFacesRaw,plane3,sweptHip,
  projectionInfill,roofUnder,wallPlate,lvZ,gableTop
}){
 const profile=wallRoofProfile(LI);
 const carried=new Map(),passageWalls=new Map(),eaveReturns=new Map();
 const sweepReturns=new Map(),higherEaves=new Map(),eaves=new Map();
 function append(map,id,roof){
  if(!map.has(id))map.set(id,[]);
  map.get(id).push(roof)
 }
 // Close the upper wall beneath the connecting gable. Sample the roof at
 // the wall only, so neither the room nor the wall extends across the gap.
 if(LI>0)for(const r of M.roofs){
  if(!r.join||r.porchOf||r.type!=='gable'||(r.onLv||0)>=LI)continue;
  for(const d of roofClipDs(r))if(d.passageWall){
   append(passageWalls,d.passageWall,r)
  }
 }
 for(const r of M.roofs){
  if((r.onLv||0)!==LI)continue;
  // A lowered sweep can cross a return or an interior partition even
  // without a wall link. Include the valley beyond the drawn footprint.
  // Only the final roof faces decide where to cut the wall.
  if(r.connection==='swept'&&plateOff(r,oppositeRoofSide(r.high||'y0'))<-.001){
   const {B,faces}=roofFaces(r);
   if(B.extension?.swept){
    const pts=faces.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    for(const w of M.walls){
     const {a,b,t,id}=w;
     if(w.topFixed||Math.max(a.x,b.x)+t<x0||Math.min(a.x,b.x)-t>x1||
        Math.max(a.y,b.y)+t<y0||Math.min(a.y,b.y)-t>y1)continue;
     // A higher eave still needs its supporting wall above the lower roof.
     if(!eaves.has(w))eaves.set(w,wallEave(w));
     const eave=eaves.get(w);
     const p=B.extension,k=eave?.k;
     const join=eave&&eave.r.type==='shed'&&[p.a,p.b].includes(k)&&
      B.Ts.find(t=>t.valley&&t.side===oppositeRoofSide(k)&&t.T.id===eave.r.join);
     if(join&&RPL(eave.r)+plateOff(eave.r,k)>RPL(r)+plateOff(r,p.low)+.01){
      higherEaves.set(id,[eave.r]);
      const axis=p.low[0],corner=Math.min(p.sg*a[axis],p.sg*b[axis])*p.sg;
      if(Math.abs(corner-eave.r[p.high])<t+.01)
       sweepSteps.push({r,p,k,w,host:join.T,upper:eave.r,finish:exWallType(WT(w.type),w).finish})
     }
     append(sweepReturns,id,r)
    }
   }
  }
  // A lower gable's side wall can end on the centerline of a taller
  // wall, just beyond its own roof footprint. Keep that short return
  // under the lower slope even when the wall has no height override.
  if((r.type==='gable'||r.type==='hip')&&r.join&&!r.porchOf){
   const B=roofBase(r),k=B.side;
   // At a gable end the host owns the seam, but the perpendicular
   // return still stops at the underside of its own roof. Sample just
   // inside the wing so a raised matching eave keeps its actual height.
   const seam=r.__atEnd&&B.T&&(B.T.onLv||0)===LI;
   if((seam||(r.type==='gable'&&!r.__atEnd&&(B.T?.onLv||0)>LI))&&endSides(B).includes(k)){
    const ax=k[0],sign=k[1]==='1'?1:-1;
    for(const s of crossSides(B))for(const {w} of eaveWalls(r,s).ws){
     const d=[w.a,w.b].map(p=>sign*(p[ax]-r[k]));
     if(Math.min(...d)<0&&Math.abs(Math.max(...d))<=w.t+.01)
      eaveReturns.set(w.id,{r,B,seam})
    }
   }
  }
  const b=roofBearing(r);
  if(!b)continue;
  const raw=b.back?roofFacesRaw(r):null;
  // Each curved hip slope is convex. Its highest band plane at a point
  // gives the surface there. Only then take the lowest of the slopes.
  const groups=new Map(),curved=raw&&sweptHip(r);
  for(const face of raw?.faces||[]){
   const plane=plane3(face[0],face[1],face[2]);if(!plane)continue;
   const key=curved&&face.side||face;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(plane)
  }
  const slopes=[...groups.values()];
  for(const id of b.walls)carried.set(id,{r,slopes})
 }
 // A miter on a return extends a few inches inside the house. Sample
 // its own roof there, so the corner cannot jump up to the main roof.
 // A short roof's side overhang also touches the main wall just past
 // each mitre. Keep that roof out of both shoulders' clipping profiles.
 const infills=[...projectionInfill(LI)],shoulders=new Map();
 for(const {roof,flanks} of infills)if(roof)for(const w of flanks){
  if(!shoulders.has(w.id))shoulders.set(w.id,new Set());
  shoulders.get(w.id).add(roof)
 }
 for(const [id,excluded] of shoulders)shoulders.set(id,wallRoofProfile(LI,excluded));

 // A missing wall requests the general profile for this level.
 function heightAt(w,x,y,min,inF){
  const roofs=passageWalls.get(w?.id);
  if(roofs&&!w.topFixed){
   const z=roofUnder(x,y,wallPlate(w,LI),roofs);
   if(z!=null)return z
  }
  const support=carried.get(w?.id);
  if(support?.slopes.length){
   const {r:wing,slopes}=support;
   const px=Math.min(wing.x1-.001,Math.max(wing.x0+.001,x));
   const py=Math.min(wing.y1-.001,Math.max(wing.y0+.001,y));
   let top=Infinity;
   for(const slope of slopes){
    let height=-Infinity;
    for(const p of slope)height=Math.max(height,p.a*px+p.b*py+p.c);
    top=Math.min(top,height)
   }
   const z=top-(wing.th||0)-lvZ(LI);
   if(Number.isFinite(z))return z
  }
  const z=(shoulders.get(w?.id)||profile)(x,y,min,inF),end=eaveReturns.get(w?.id);
  if(end){
   const {r,B}=end,q=B.alongX?y:x;
   if(end.seam){
    const k=B.side,sg=k[1]==='0'?1:-1,v=B.E[k];
    if(((B.alongX?x:y)-v)*sg>.001)return z;
    const at=v+sg*.002;
    const cap=roofUnder(B.alongX?at:x,B.alongX?y:at,0,[r]);
    return cap==null?z:Math.min(z??Infinity,cap)
   }
   const cap=gableTop(r,B,q)-(r.th||0)-lvZ(LI);
   return Math.min(z??Infinity,cap)
  }
  return z
 }
 return {carried,passageWalls,eaveReturns,sweepReturns,higherEaves,infills,heightAt}
}
