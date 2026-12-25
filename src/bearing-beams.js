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

// Find the longest clear stretch beside the beam. Project the part of each
// section cut within the note's strip, including cuts at an angle.
function beamNoteSpan(a,b,axis,along,edge,side,sections,subtract){
 let gaps=[[a,b]];
 for(const {a:p,b:q} of sections){
  const delta=q[axis]-p[axis],offset=edge-p[axis];
  let lo=0,hi=1;
  if(delta){
   const t=offset/delta,u=(offset+side)/delta;
   lo=Math.max(0,Math.min(t,u));hi=Math.min(1,Math.max(t,u));
   if(lo>hi)continue
  }else if(offset*(offset+side)>0)continue;
  const at=t=>p[along]+t*(q[along]-p[along]);
  const l=at(lo),r=at(hi);
  gaps=subtract(gaps,Math.min(l,r),Math.max(l,r))
 }
 return gaps.sort(([l,r],[x,y])=>(y-x)-(r-l))[0]||[a,a]
}

function beamNoteText(labels,size,sign,half,spacing){
 return labels.map((label,i)=>{
  const row=sign>0?i:labels.length-1-i;
  const y=sign*(half+size*(1.03+row*spacing))+size*.34;
  return '<text x="0" y="'+(+y.toFixed(2))+'" text-anchor="middle" font-size="'+(+size.toFixed(2))+'" font-family="Arial,sans-serif" fill="#151618">'+label+'</text>'
 }).join('')
}

// Zoom the whole note about the beam edge. Holding each baseline separately
// lets the space between rows collapse while the letters stay the same size.
function zoomBeamNotes(root,k){
 for(const g of root.querySelectorAll('[data-beam-note]')){
  const run=+g.dataset.run*k,space=+g.dataset.space*k;
  // Bounds of the two- and three-line Arial blocks in em, including
  // clearance from the dashed edge. No SVG layout reads during zoom.
  const full=Math.min(run/19.5,space/2.8),compact=Math.min(run/13,space/4.1);
  const labels=full<9&&compact>full?compactBeamNote:bearingBeamNote;
  const size=Math.min(labels===compactBeamNote?compact:full,Math.max(9,Math.min(11,9*k)));
  g.style.display=size<7?'none':'';
  if(size<7)continue;
  if(g.childElementCount!==labels.length)g.innerHTML=beamNoteText(labels,10,+g.dataset.beamNote,0,1.35);
  g.style.setProperty('--ik',(size/(10*k)).toFixed(5))
 }
}

function bearingBeamPlanSVG(beams,{toS,scale,print,esc,planShows,sections,subtract}){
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
  if(print){
   if(size>=5)g+=beamNoteText(labels,size,sign,half,1.18)
  }else{
   // Keep the note in a strip alongside the beam with 9" clear of walls.
   const clear=Math.min(5,Math.max(0,(sign>0?after:before)-.75));
   const [l,r]=beamNoteSpan(a,b,axis,along,sign>0?hi:lo,sign*clear,sections,subtract);
   const shift=(vertical?-1:1)*(l+r-a-b)*scale/2;
   g+='<g transform="translate('+n(shift)+' '+n(sign*half)+')"><g class="ks" data-beam-note="'+sign+'" data-run="'+n((r-l-1.5)*scale)+'" data-space="'+n(clear*scale)+'"></g></g>'
  }
  g+='</g>'
 }
 return g
}
