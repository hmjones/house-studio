// Look inward from each side. A change in the nearest wall is a setback.
// Splits on the same plane and walls hidden behind a projection add no ticks.
function exteriorChains(walls, openings, offset, bounds, step) {
 const result = [], tolerance = 1/8;
 for (const axis of ['x','y']) for (const sign of [-1,1]) {
  const cross = axis==='x'?'y':'x', side = cross+(sign<0?'0':'1');
  const faces = walls.filter(w=>Math.abs(w.a[cross]-w.b[cross])<.001)
   .map(w=>({w,lo:Math.min(w.a[axis],w.b[axis]),hi:Math.max(w.a[axis],w.b[axis]),z:w.a[cross]}))
   .sort((a,b)=>sign*(b.z-a.z));
  const cuts = faces.flatMap(f=>[f.lo,f.hi]).sort((a,b)=>a-b);
  const runs = [];
  for(let i=1;i<cuts.length;i++){
   const lo=cuts[i-1],hi=cuts[i],mid=(lo+hi)/2;
   if(hi-lo<tolerance)continue;
   const face=faces.find(f=>f.lo<=mid&&mid<=f.hi);
   if(!face)continue;
   const last=runs.at(-1);
   if(last&&lo-last.hi<tolerance&&Math.abs(last.z-face.z)<tolerance){
    last.hi=hi;last.walls.add(face.w);
   }else runs.push({lo,hi,z:face.z,walls:new Set([face.w])});
  }
  if(!runs.length)continue;
  const corner=(run,edge,other)=>{
   const outward=edge==='lo'?-1:1;
   const value=run[edge],near=other&&Math.abs(other[edge==='lo'?'hi':'lo']-value)<tolerance;
   const front=near&&other.z*sign>run.z*sign?other:run;
   const back=near?(front===run?other:run):null;
   const returns=walls.filter(w=>Math.abs(w.a[axis]-value)<tolerance&&Math.abs(w.b[axis]-value)<tolerance);
   const wall=returns.find(w=>Math.min(w.a[cross],w.b[cross])<=front.z+tolerance&&Math.max(w.a[cross],w.b[cross])>=front.z-tolerance);
   const at=wall?wall.a[axis]+(front===run?outward:-outward)*offset(wall):value;
   const host=[...front.walls].find(w=>Math.min(Math.abs(w.a[axis]-value),Math.abs(w.b[axis]-value))<tolerance)||[...front.walls][0];
   return {[axis]:at,[cross]:host.a[cross]+sign*offset(host),
    key:wall?.id||[...front.walls][0].id+(back&&front!==run?(edge==='lo'?'hi':'lo'):edge)};
  };
  const corners=[],details=[];
  for(const [i,run] of runs.entries()){
   const a=corner(run,'lo',runs[i-1]),b=corner(run,'hi',runs[i+1]);
   corners.push(a,b);
   const centers=[];
   for(const w of run.walls)for(const o of openings){
    if(o.wallId!==w.id)continue;
    const p=w.a[axis]+Math.sign(w.b[axis]-w.a[axis])*o.s;
    if(p>a[axis]+.04&&p<b[axis]-.04)centers.push({[axis]:p,[cross]:w.a[cross]+sign*offset(w),key:o.id,opening:true});
   }
   if(centers.length)details.push([a,...centers,b]);
  }
  let row=0;
  const chain=(kind,points)=>{
   const sorted=points.sort((a,b)=>a[axis]-b[axis]),ch=side+'-'+kind;
   let a=sorted[0];
   for(const b of sorted.slice(1)){
    if(b[axis]-a[axis]<.04)continue;
    result.push({a,b,dir:axis==='x'?'h':'v',ch,auto:true,side,kind,
     id:'auto-'+ch+'-'+a.key+'-'+b.key,at:bounds[side]+sign*(2.5+row*step)});
    a=b;
   }
  };
  for(const segment of details)chain('openings',segment);
  if(details.length)row++;
  if(runs.length>1){chain('offsets',corners);row++}
  chain('overall',[corners[0],corners.at(-1)]);
 }
 return result;
}
