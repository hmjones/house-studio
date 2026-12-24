// A linked roof can extend far past the upper room. Use the occupied
// length of the deck, including the space behind its knee walls, in
// both plan and section. Adjacent upper rooms share a single run.
function bearingDeckLayout(spans,rooms,below){
 const runs=[],beams=[];
 for(const span of spans){
  const {axis,edges,min,max}=span,along=axis==='x'?'y':'x';
  const intervals=[];
  for(const r of rooms){
   const center=r[axis]+(axis==='x'?r.w:r.h)/2;
   if(center<=edges[0].outside||center>=edges[1].outside)continue;
   const a=Math.max(min,r[along]),b=Math.min(max,r[along]+(along==='x'?r.w:r.h));
   if(b>a)intervals.push([a,b])
  }
  for(const [a,b] of intervals.sort((p,q)=>p[0]-q[0])){
   const last=runs.at(-1);
   if(last?.edges===edges&&a<=last.max+.001)last.max=Math.max(last.max,b);
   else runs.push({...span,along,min:a,max:b})
  }
 }
 if(below)for(const run of runs){
  for(const edge of run.edges)bearingBays(run,edge,below,beams)
 }
 return {runs,beams}
}

// Draft an LVL only where the seat crosses an open bay between two
// actual walls. Its symbol occupies the seat width and framing depth.
// This does not size the member or establish the capacity of supports.
function bearingBays({axis,along,min,max,l,h},edge,{walls,rooms,holes,wallTop},beams){
 const lo=Math.min(edge.outside,edge.inside),hi=Math.max(edge.outside,edge.inside);
 const center=(lo+hi)/2,ends=[],parallel=[];
 for(const w of walls){
  const low=k=>Math.min(w.a[k],w.b[k]),high=k=>Math.max(w.a[k],w.b[k]);
  if(low(axis)>center+w.t/2||high(axis)<center-w.t/2||low(along)>max+w.t/2||high(along)<min-w.t/2)continue;
  if(wallTop(w)<l-.001)continue;
  if(high(axis)-low(axis)<.001){
   parallel.push([low(along),high(along)])
  }else if(low(axis)<=center&&high(axis)>=center){
   const t=(center-w.a[axis])/(w.b[axis]-w.a[axis]);
   const at=w.a[along]+t*(w.b[along]-w.a[along]);
   if(at>=min-.001&&at<=max+.001)ends.push({at,w})
  }
 }
 ends.sort((a,b)=>a.at-b.at);
 for(let j=1;j<ends.length;j++){
  const start=ends[j-1],end=ends[j],a=start.at,b=end.at;
  if(b-a<=(start.w.t+end.w.t)/2)continue;
  if(parallel.some(([x,u])=>x<b-end.w.t/2&&u>a+start.w.t/2))continue;
  if(holes.some(q=>q[axis+'0']<hi&&q[axis+'1']>lo&&q[along+'0']<b&&q[along+'1']>a))continue;
  const mid=(a+b)/2;
  const room=rooms.find(r=>r[axis]<lo&&r[axis]+(axis==='x'?r.w:r.h)>hi&&
   r[along]<mid&&r[along]+(along==='x'?r.w:r.h)>mid);
  if(!room||beams.some(q=>q.axis===axis&&Math.abs(q.lo-lo)<.001&&Math.abs(q.a-a)<.001&&Math.abs(q.b-b)<.001))continue;
  const id=[edge.id,axis,edge.outside>edge.inside?1:0,start.w.id,end.w.id].join('-');
  beams.push({id,axis,along,a,b,lo,hi,l,h,room})
 }
}

const bearingBeamNote=['LOAD BEARING LVL — TO BE VERIFIED','BY STRUCTURAL ENGINEER'];
const compactBeamNote=['LOAD BEARING LVL','TO BE VERIFIED BY','STRUCTURAL ENGINEER'];

function bearingBeamPlanSVG(beams,{toS,scale,print,esc,planShows}){
 let g='';
 for(const {id,axis,along,a,b,lo,hi,room} of beams){
  if(!planShows('room',room.id))continue;
  const vertical=axis==='x',center=(lo+hi)/2;
  const {x,y}=toS({[axis]:center,[along]:(a+b)/2});
  const half=(hi-lo)*scale/2,length=(b-a)*scale/2;
  const available=2*length-scale,normal=print?12:9;
  const compact=available<normal*17,labels=compact?compactBeamNote:bearingBeamNote;
  const size=Math.min(normal,available/(compact?13:19));
  // Prefer the side away from the central tag, unless too close to a wall.
  const before=lo-room[axis],after=room[axis]+(vertical?room.w:room.h)-hi;
  let sign=before<after?-1:1;
  if(Math.min(before,after)*scale<size*(labels.length*1.18+.55)+scale/2)sign=-sign;
  const n=v=>+v.toFixed(2),dash=n(.51*scale)+' '+n(.25*scale);
  const lines=[-half,half].map(v=>'M'+n(-length)+' '+n(v)+'H'+n(length)).join('');
  g+='<g data-bearing-beam="'+esc(id)+'" pointer-events="none" transform="translate('+n(x)+' '+n(y)+') rotate('+(vertical?-90:0)+')">';
  g+='<path d="'+lines+'" stroke="#303238" stroke-width=".7" stroke-dasharray="'+dash+'" fill="none"/>';
  if(size>=5)for(const [i,label] of labels.entries()){
   const offset=sign>0?i:labels.length-1-i;
   const dy=sign*(half+size*(1.03+offset*1.18))+size*.34;
   g+='<text x="0" y="'+n(dy)+'" text-anchor="middle" font-size="'+n(size)+'" font-family="Arial,sans-serif" fill="#151618">'+label+'</text>'
  }
  g+='</g>'
 }
 return g
}
