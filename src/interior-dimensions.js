// Sweep the plan in both directions. Prefer one continuous string near
// the ends of partitions over separate measurements in every room.
function interiorChains(walls,openings,tags,manual,inside,frame,exterior,obstacles){
 const rows=[];
 for(const axis of ['x','y']){
  const cross=axis==='x'?'y':'x',dir=axis==='x'?'h':'v';
  const stops=[],parallel=[],covered=new Set(),candidates=[];
  for(const w of walls){
   if(Math.abs(w.a[axis]-w.b[axis])<.001){
    const lo=Math.min(w.a[cross],w.b[cross]),hi=Math.max(w.a[cross],w.b[cross]);
    const holes=openings.filter(o=>o.wallId===w.id).map(o=>({
     at:w.a[cross]+Math.sign(w.b[cross]-w.a[cross])*o.s,r:o.w/2+.2
    }));
    stops.push({w,lo,hi,holes,z:w.a[axis],ext:exterior(w),offset:frame(w)});
   }else if(Math.abs(w.a[cross]-w.b[cross])<.001)
    parallel.push({lo:Math.min(w.a[axis],w.b[axis]),hi:Math.max(w.a[axis],w.b[axis]),at:w.a[cross],r:w.t/2+.55});
  }
  stops.sort((a,b)=>a.z-b.z);
  const point=(s,sign,at)=>({[axis]:s.z+(s.ext?sign:1)*s.offset,[cross]:at,key:s.w.id});
  const positions=new Set();
  for(const s of stops){
   for(const distance of [1,1.5,2,2.5,3]){
    positions.add(s.lo+distance);positions.add(s.hi-distance);
   }
   positions.add((s.lo+s.hi)/2);
  }
  for(const at of positions){
   const hits=stops.filter(s=>at>s.lo+.35&&at<s.hi-.35);
   let chain=null;
   for(let i=1;i<hits.length;i++){
    const left=hits[i-1],right=hits[i],lo=left.z,hi=right.z,mid=(lo+hi)/2;
    if(left.ext&&right.ext||hi-lo<1.5)continue;
    if(parallel.some(p=>p.lo<hi-.1&&p.hi>lo+.1&&Math.abs(p.at-at)<p.r))continue;
    if([left,right].some(s=>s.holes.some(h=>Math.abs(h.at-at)<h.r)))continue;
    if(!inside(axis==='x'?mid:at,axis==='x'?at:mid))continue;
    const a=point(left,-1,at),b=point(right,1,at);
    if(manual.some(d=>d.dir===dir&&(
      Math.abs(d.at-at)<1&&Math.max(d.a[axis],d.b[axis])>lo&&Math.min(d.a[axis],d.b[axis])<hi||
      Math.abs(Math.min(d.a[axis],d.b[axis])-a[axis])<.01&&Math.abs(Math.max(d.a[axis],d.b[axis])-b[axis])<.01)))continue;
    const near=tags.filter(t=>t[axis]+t[axis+'r']>lo&&t[axis]-t[axis+'r']<hi&&Math.abs(t[cross]-at)<t[cross+'r']+.45);
    if(near.length)continue;
    if(!chain||chain.last!==left||left.ext){
     chain={at,parts:[],cost:0};candidates.push(chain)
    }
    chain.last=right;
    const crowded=obstacles.some(t=>Math.abs(t[axis]-mid)<t[axis+'r']+.9&&Math.abs(t[cross]-at)<t[cross+'r']+.4);
    chain.cost+=(crowded?.85:0)+Math.abs(Math.min(at-left.lo,left.hi-at,at-right.lo,right.hi-at)-1.5)*.1;
    chain.parts.push({a,b,left,right});
   }
  }
  candidates.sort((a,b)=>b.parts.length-b.cost-(a.parts.length-a.cost));
  const used=new Set();
  for(const {at,parts} of candidates){
   if(parts.every(p=>[p.left,p.right].every(s=>s.ext||covered.has(s.w.id))))continue;
   let ch=null;
   for(const {a,b,left,right} of parts){
    const key=a.key+'-'+b.key;
    // Two collinear wall pieces can both bound the same open room.
    const repeat=rows.some(r=>r.dir===dir&&Math.abs(r.a[axis]-a[axis])<.001&&Math.abs(r.b[axis]-b[axis])<.001&&
     !parallel.some(p=>p.at>Math.min(at,r.at)&&p.at<Math.max(at,r.at)&&p.lo<right.z-.1&&p.hi>left.z+.1));
    if(used.has(key)||repeat||
       rows.some(r=>r.dir===dir&&Math.abs(at-r.at)<1.5&&a[axis]<r.b[axis]-.01&&b[axis]>r.a[axis]+.01)){
     ch=null;continue
    }
    ch??='interior-'+dir+'-'+a.key+'-'+b.key;
    rows.push({a,b,dir,ch,at,auto:true,kind:'interior',id:'auto-interior-'+dir+'-'+key});
    used.add(key);covered.add(a.key);covered.add(b.key);
   }
  }
 }
 return rows
}
