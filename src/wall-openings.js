// Keep model order within each wall, including vertically stacked openings.
function groupWallOpenings(openings){
 const groups=new Map();
 for(const o of openings){
  if(!groups.has(o.wallId))groups.set(o.wallId,[]);
  groups.get(o.wallId).push(o)
 }
 return groups
}

function createWallOpenings({
 M,LI,wallsById,openingsByWall,DHO,vents,BLOCKED,ruF,len,EPS,opFits,dir,gvOps,recGeo,lvZ
}){
 const dormersByWall=groupWallOpenings(DHO);
 // A window belongs to one wall, but coincident segments can cover its glass.
 // Project the opening into each segment's local coordinates, even if reversed.
 const windowCuts=[];
 for(const o of M.openings){
  if(o.type!=='window')continue;
  const host=wallsById.get(o.wallId);
  if(!host||len(host)<EPS||(LI>0&&!opFits(o,host,ruF)))continue;
  const d=dir(host);
  windowCuts.push({o,host,d,x:host.a.x+d.x*o.s,y:host.a.y+d.y*o.s})
 }
 function sharedWindowCuts(w,u,n,L){
  const cuts=[];
  for(const {o,host,d,x,y} of windowCuts){
   if(host.id===w.id||Math.abs(d.x*n.x+d.y*n.y)>1e-7)continue;
   const dx=x-w.a.x,dy=y-w.a.y;
   if(Math.abs(dx*n.x+dy*n.y)>.0001)continue;
   const s=dx*u.x+dy*u.y,a=Math.max(0,s-o.w/2),b=Math.min(L,s+o.w/2);
   if(b-a>.0001)cuts.push({...o,s:(a+b)/2,w:b-a,cutOnly:true})
  }
  return cuts
 }

 function cutsFor(w,u,n,L,H){
  const cuts=[...sharedWindowCuts(w,u,n,L),...gvOps(w,vents)];
  for(const o of openingsByWall.get(w.id)||[]){
   if(LI>0&&!opFits(o,w,ruF)){
    BLOCKED.add(o.id);
    continue
   }
   // The recessed door sits behind a single full-height cut, including the arch.
   const R=o.type==='door'&&o.rec&&recGeo(o,w,H);
   cuts.push(R?{id:o.id,wallId:w.id,type:'rhole',s:o.s,w:R.W,h:H,sill:0,R,door:o}:o)
  }
  for(const hole of dormersByWall.get(w.id)||[]){
   const {dm,s0,s1,sill,head,masonry}=hole;
   const cut={wallId:w.id,s:(s0+s1)/2,w:s1-s0,type:'dhole'};
   if(sill!=null){
    Object.assign(cut,{id:'dw'+dm,dws:true,masonry,dm,sill,h:head-sill,head})
   }else{
    Object.assign(cut,{id:'dh'+dm,sill:-.5,h:.5+Math.max(0,Math.min(H,hole.top-lvZ(LI)))})
   }
   if(cut.h>.3)cuts.push(cut)
  }
  return cuts.sort((a,b)=>(a.s-a.w/2)-(b.s-b.w/2))
 }
 return {cutsFor,dormersByWall}
}
