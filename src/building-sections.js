// A room mesh ends at the knee walls. Its structural floor continues
// across the roof span, but only along the part occupied by the room.
// Intersect in plan first so reversed and longitudinal cuts work too.
function sectionDeckCuts(sec,rv,levels,{floorFraming,options,stairs,stairRects,secDir}){
 const mid={x:(sec.a.x+sec.b.x)/2,y:(sec.a.y+sec.b.y)/2},v={x:rv.x,y:rv.z};
 const limit=secDir(sec).L/2,decks=[];
 function cut(q){
  let a=-limit,b=limit;
  for(const k of ['x','y']){
   const lo=q[k+'0']-mid[k],hi=q[k+'1']-mid[k];
   if(Math.abs(v[k])<1e-7){
    if(lo>0||hi<0)return null;
   }else{
    const x=lo/v[k],u=hi/v[k];
    a=Math.max(a,Math.min(x,u));b=Math.min(b,Math.max(x,u))
   }
  }
  return b-a>.001?{a,b}:null
 }
 for(let i=1;i<levels.length;i++){
  const {runs:spans,beams}=floorFraming(i,options?.bearingBeams);
  if(!spans.length)continue;
  const holes=stairs.filter(st=>st.lv===i-1).flatMap(stairRects).map(cut).filter(Boolean);
  const runs=[],plates=[],beamCuts=[];
  for(const {axis,along,lo,hi,a,b,id} of beams){
   const hit=cut({[axis+'0']:lo,[axis+'1']:hi,[along+'0']:a,[along+'1']:b});
   if(hit)beamCuts.push({...hit,id,cross:Math.abs(v[axis])>.25})
  }
  for(const {axis,along,edges,min,max,l,h} of spans){
   const span=cut({[axis+'0']:edges[0].outside,[axis+'1']:edges[1].outside,[along+'0']:min,[along+'1']:max});
   if(!span)continue;
   runs.push({...span,l,h,i,axis});
   if(Math.abs(v[axis])<1e-7)continue;
   for(const {outside,inside,z,id,pitch,depth} of edges){
    const x=(outside-mid[axis])/v[axis],u=(inside-mid[axis])/v[axis];
    if(x>=span.a-.001&&x<=span.b+.001)plates.push({x,u,z,id,depth,m:Math.sign(u-x)*pitch*Math.abs(v[axis]),rim:.125/Math.abs(v[axis])})
   }
  }
  const merged=[];
  for(const run of runs.sort((p,q)=>p.a-q.a)){
   const last=merged[merged.length-1];
   if(last&&run.a<=last.b+.001)last.b=Math.max(last.b,run.b);
   else merged.push(run)
  }
  let pieces=merged;
  for(const hole of holes)pieces=pieces.flatMap(s=>hole.a>=s.b||hole.b<=s.a?[s]:
   [{...s,b:hole.a},{...s,a:hole.b}].filter(q=>q.b-q.a>.001));
  for(const s of pieces){
   s.plates=[s.a,s.b].map(x=>plates.find(p=>Math.abs(p.x-x)<.001&&p.u>=s.a&&p.u<=s.b)).filter(Boolean);
   s.beams=beamCuts.map(q=>({...q,a:Math.max(q.a,s.a),b:Math.min(q.b,s.b)})).filter(q=>q.b-q.a>.001);
   decks.push(s)
  }
 }
 return decks
}

// Follow a cut through the underside of the roof deck to its seat. The
// roof skin stops at a valley. Only the rafter continues below the join.
function sectionRafter({x,u,z,id,m,depth},roof){
 const low=t=>z+m*(t-u),top=t=>low(t)+depth,sign=Math.sign(m);
 if(!sign||top(x)<=z)return null;
 const planes=roof.filter(s=>s.id===id&&Math.abs(s.m-m)<.001&&Math.abs(s.z-top(s.x))<.01)
  .map(s=>sign>0?[s.x,s.u]:[s.u,s.x]).filter(([,b])=>sign*(b-u)>0)
  .sort((a,b)=>sign*(a[0]-b[0]));
 if(!planes.length)return null;
 // Do not bridge a gap left for a dormer or project a different slope.
 const first=planes[0][0];
 if(sign*(first-u)>.01&&!roof.some(s=>s.id!==id&&s.x<=u&&s.u>=u&&s.z+s.m*(u-s.x)>top(u)))return null;
 let end=first;
 for(const [a,b] of planes){
  if(sign*(a-end)>.01)break;
  if(sign*(b-end)>0)end=b
 }
 return [[x,z],[u,z],[end,low(end)],[end,top(end)],[x,top(x)]]
}

// Building sections use the actual clipped meshes. Coordinates here are
// feet along the cut from its midpoint, and elevations above project zero.
function buildingSection(sec,d,ctx){
 const {curvedHead,openingBottom,wallSections,WT,dir,dimensionFrame,wallPlate,extSide,isExtW,F,footingTop,esc,fmtF,options,planLevels,levelArr,secDir,SECS,secTag,SHEETS}=ctx;
 const {R,cy,hw,rv,off,lo,top}=d,ink='#151618',blue='#2159cf',g=[],notes=[];
 const n=x=>+x.toFixed(4),pt=(x,z)=>n(x)+' '+n(-z);
 const path=(p,w=.035,color=ink,attrs='')=>`<path d="${p}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" ${attrs}/>`;
 const text=(x,z,t,size=.41,align='middle',color=ink,bold=false)=>`<text x="${n(x)}" y="${n(-z)}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${align}" fill="${color}" stroke="white" stroke-width="${bold ? .25 : .14}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
 const mark=(id,kind,svg)=>notes.push(`<g data-auto-mark="section-${esc(id)}" data-kind="${kind}">${svg}</g>`);
 const left=R.box.u0,right=R.box.u1,grade=F.type==='none'?0:-F.ffh;
 const segments=(arr,end=arr.length,simplify=false)=>{
  let s='';
  const profiles=new Map();
  for(let i=0;i<end;i+=4){
   const x=arr[i],y=arr[i+1]+cy,u=arr[i+2],v=arr[i+3]+cy;
   const axis=Math.abs(x-u)<.001?'v':Math.abs(y-v)<.001?'h':null;
   const line='M'+pt(x,y)+'L'+pt(u,v);
   if(!simplify||!axis){s+=line;continue}
   // Multiple parallel moulding edges closer than a printed line
   // collapse into dark bands. Keep both limits of each close group.
   const [a,b,t]=axis==='v'?[y,v,x]:[x,u,y];
   const key=axis+Math.round(Math.min(a,b)*4)+','+Math.round(Math.max(a,b)*4);
   if(!profiles.has(key))profiles.set(key,[]);
   profiles.get(key).push({t,line})
  }
  for(const lines of profiles.values()){
   lines.sort((a,b)=>a.t-b.t);
   for(let i=0;i<lines.length;i++){
    const start=lines[i];
    s+=start.line;
    while(i+1<lines.length&&lines[i+1].t-lines[i].t<.046&&lines[i+1].t-start.t<.22)i++;
    if(lines[i].t-start.t>.036)s+=lines[i].line
   }
  }
  return s
 };
 const loops=[],walls=new Map(),roof=[],rooms=new Map(),levels=planLevels();
 levels.forEach((l,i)=>{
  for(const r of levelArr(i,'rooms'))if(!r.porch)rooms.set(r.id,{r,i,spans:[]});
  for(const w of levelArr(i,'walls'))walls.set(w.id,{w,i})
 });
 const decks=sectionDeckCuts(sec,rv,levels,ctx);
 const cutWalls=new Map(),floors=[...decks],floorRects=[],ceilings=[],garageSpans=[],stems=[],feet=[],used=new Set();
 let outlines='',details='';
 for(const [ti,points,mi,closed] of R.cut){
  const t=R.tags[ti],kind=t?.kind;
  const p=points.map(([x,z])=>[x,z+cy]);
  const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
  const a=Math.min(...xs),b=Math.max(...xs),l=Math.min(...zs),h=Math.max(...zs);

  // Keep the habitable span for labels and knee wall dimensions. Replace
  // just the rectangular floor solids, including their internal seams.
  const matches=closed&&(kind==='room'||!kind)&&decks.filter(s=>
   Math.abs(s.l-l)<.001&&Math.abs(s.h-h)<.001&&a<s.b&&b>s.a);
  if(matches&&matches.length){
   const room=rooms.get(t?.id);
   if(room){room.spans.push({a,b,h});used.add(room.i)}
   // The upper room mesh is sampled on a 3-inch grid. Prefer the exact
   // stair and bearing cuts within half a cell. Retain only the part of
   // an adjoining floor that extends beyond the structural deck.
   let rest=[[a,b]];
   for(const s of matches)rest=rest.flatMap(([x,u])=>s.b<=x||s.a>=u?[[x,u]]:
    [[x,s.a],[s.b,u]].filter(([x,u])=>u-x>.125+.001));
   for(const [x,u] of rest){
    floorRects.push({a:x,b:u,l,h,i:matches[0].i});
    loops.push({mi,kind,outline:'M'+pt(x,l)+'H'+n(u)+'V'+n(-h)+'H'+n(x)})
   }
   continue
  }
  const outline='M'+p.map(q=>pt(...q)).join('L');
  let floorRect=false;
  if(closed&&b-a>.002&&h-l>.002)loops.push({mi,outline,kind});
  if(kind==='foundationPart'&&h-l>.2)stems.push({a,b,l,h});
  if(kind==='fdn'&&closed&&Math.abs(l-lo)<.01)feet.push({a,b,l,h});
  if(kind==='room'&&!closed&&rooms.has(t.id)&&b-a>.15&&h-l<.01){
   const room=rooms.get(t.id),lv=levels[room.i];
   if(Math.abs(h-((lv.z||0)+lv.h))<.02)ceilings.push({a,b,h,id:t.id})
  }
  if(kind==='room'&&rooms.has(t.id)&&b-a>.15&&closed&&h-l>.16){
   const room=rooms.get(t.id);
   const z=levels[room.i].z||0;
   if(h<=z+.16&&h>=z-6){
    room.spans.push({a,b,h});used.add(room.i);
    if(room.i===0&&h<-.2)garageSpans.push({a,b});
    if(h-l>.48&&(room.i||ctx.groundFloorType(room.r,F)!=='slab')){
     floorRect=p.every(([x,z])=>Math.min(x-a,b-x,z-l,h-z)<.001);
     (floorRect?floorRects:floors).push({a,b,l,h,i:room.i})
    }
   }
  }
  if(['opening','light','cab','fix'].includes(kind))details+=outline;
  else if(!floorRect)outlines+=outline;
  // A cut through a triangle vertex can also return a zero-length
  // loop. It must not raise the bottom of the adjacent wall prism.
  if(kind==='wall'&&walls.has(t.id)&&(h-l>.0001||b-a>.0001)){
   const {i,w}=walls.get(t.id);
   if(h-l>.5)used.add(i);
   if(!cutWalls.has(mi))cutWalls.set(mi,[]);
   cutWalls.get(mi).push({a,b,l,h,closed,w,i,p})
  }
  if(kind==='roof'||kind==='dormer'){
   for(let i=1;i<p.length;i++){
    let [x,z]=p[i-1],[u,v]=p[i];
    if(u<x){[x,u]=[u,x];[z,v]=[v,z]}
    if(u-x>.03)roof.push({x,z,u,v,m:(v-z)/(u-x),id:t.id})
   }
  }
 }
 // Adjacent rooms create separate meshes, but share one floor assembly.
 // Keep their individual label spans and outline the continuous cut once.
 const continuous=[];
 for(const s of floorRects.sort((p,q)=>p.i-q.i||p.a-q.a)){
  const last=continuous.at(-1);
  if(last&&last.i===s.i&&Math.abs(last.h-s.h)<.001&&Math.abs(last.l-s.l)<.001&&s.a<=last.b+.001)
   last.b=Math.max(last.b,s.b);
  else continuous.push(s)
 }
 for(const {a,b,l,h} of continuous)outlines+='M'+pt(a,l)+'H'+n(b)+'V'+n(-h)+'H'+n(a)+'Z';
 floors.push(...continuous);
 // The framed underside, measured normal to the roof, also controls the
 // knee-wall witness points and the limit of the insulation symbol.
 const rafters=[];
 for(const deck of decks)for(const seat of deck.plates){
  const profile=sectionRafter(seat,roof);
  if(!profile)continue;
  const [[x,z],[u,v]]=profile.slice(1,3).sort((a,b)=>a[0]-b[0]);
  seat.profile=profile;
  rafters.push({x,z,u,v,id:seat.id,m:seat.m,depth:seat.depth,level:deck.i})
 }
 roof.push(...rafters);
 // Thin projected outlines stay behind the cut material, including at
 // windows and trim where several coincident edges used to print black.
 g.push(path(segments(R.lines[1]),.014,'#96999c'),path(segments(R.lines[2],undefined,true),.018,'#67696b'),
  path(segments(R.lines[3],R.cutStart,true),.03,'#414346'));
 const hatch=options.sectionHatch&&options.detail!=='coarse';
 if(F.type!=='none'&&(stems.length||feet.length)){
  const supports=feet.length?feet:stems;
  const x0=Math.min(...supports.map(s=>s.a)),x1=Math.max(...supports.map(s=>s.b));
  const floor=footingTop(F),a=left-1.35,b=right+1.35;
  const ground=(x,u,z,h)=>{
   if(u<=x||h<=z)return;
   g.push(`<rect x="${x}" y="${-h}" width="${u-x}" height="${h-z}" fill="white"/>`);
   if(!hatch)return;
   let strokes='';
   for(let i=0,X=x;X+.62<=u;i++,X+=.68)for(let j=0,Z=z;Z+.62<=h;j++,Z+=.68){
    for(const v of [.08,.25,.42,.59])strokes+=(i+j)%2?'M'+pt(X+v,Z)+'v-.61':'M'+pt(X,Z+v)+'h.61'
   }
   g.push(path(strokes,.014,'#707479'))
  };
  ground(a,b,lo-1.23,floor);
  ground(a,x0,floor,grade);ground(x1,b,floor,grade);
  g.push(path('M'+pt(a,grade)+'H'+x0+'M'+pt(x1,grade)+'H'+b,.056));
 }
 // A mesh can have holes. Mask each mesh separately with even-odd fill.
 const fills=new Map();
 for(const {mi,outline,kind} of loops){
  const fill=kind==='fdn'?(hatch?'#fafafa':'#292b2e'):kind==='foundationPart'?'#ececec':'white';
  if(!fills.has(mi))fills.set(mi,{fill,d:''});
  fills.get(mi).d+=outline+'Z'
 }
 for(const {fill,d} of fills.values())g.push(`<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`);
 // Some wall solids have separate inner and outer face strips. Pair only
 // faces belonging to the same prism so door and window voids remain clear.
 for(const strips of cutWalls.values()){
  const sides=strips.filter(s=>!s.closed&&s.b-s.a<.002&&s.h-s.l>.12).sort((a,b)=>a.a-b.a);
  if(sides.length!==2)continue;
  const [a,b]=sides;
  if(b.a-a.a>2||b.a-a.a<.02||Math.abs(a.l-b.l)>.05)continue;
  g.push(`<path d="M${pt(a.a,a.l)}L${pt(a.a,a.h)}L${pt(b.a,b.h)}L${pt(b.a,b.l)}Z" fill="white" stroke="${ink}" stroke-width=".054"/>`)
 }
 // Draw framing in the plane of the cut. Only use full thickness
 // intersections, never returns, jambs or a cut running down a wall.
 const frameLines=[],insulation=[],bearings=new Map(),rims=[],knees=[],fullPlates=new Set(),deckCuts=[];
 function line(x,z,u,v){frameLines.push('M'+pt(x,z)+'L'+pt(u,v))}
 function block(x,z,u,v){
  line(x,z,u,z);line(x,v,u,v);line(x,z,u,v);line(x,v,u,z)
 }
 // Conventional looping batt symbol mapped into a section strip.
 function batt(length,depth,P){
  if(!hatch||length<.14||depth<.09)return;
  const count=Math.max(1,Math.round(length/(depth*.82))),step=length/count;
  let c='M'+P(.25*step,.5);
  for(let i=0;i<count;i++){
   const at=(t,f)=>P(Math.min(length,Math.max(0,(i+t)*step)),f);
   c+='C'+at(-.23,1.15)+' '+at(1.23,1.15)+' '+at(.75,.5)+
      'C'+at(.27,-.15)+' '+at(1.73,-.15)+' '+at(1.25,.5)
  }
  insulation.push(c)
 }
 for(const strips of cutWalls.values()){
  const {w,i}=strips[0],layer=WT(w.type);
  if(!layer?.layers?.some(l=>l.fn==='structure'))continue;
  const normal=dir(w),nx=-normal.y,ny=normal.x,dot=nx*rv.x+ny*rv.z;
  if(Math.abs(dot)<.28)continue;
  const a=Math.min(...strips.map(s=>s.a)),b=Math.max(...strips.map(s=>s.b));
  if(Math.abs((b-a)*Math.abs(dot)-w.t)>.025)continue;
  const base=levels[i].z||0,low=Math.max(base,...strips.map(s=>s.l));
  const points=strips.flatMap(s=>s.p);
  const edgeHeight=x=>{
   let height=Math.max(...points.filter(q=>Math.abs(q[0]-x)<.002).map(q=>q[1]));
   for(const r of rafters)if(i===r.level&&x>=r.x&&x<=r.u)height=Math.min(height,r.z+r.m*(x-r.x));
   return height
  };
  const high=Math.min(base+wallPlate(w,i),edgeHeight(a),edgeHeight(b));
  if(high-low<.55)continue;
  const exterior=isExtW(w),frame=dimensionFrame(w);
  if(exterior&&!i&&Math.abs(dot)>.999)bearings.set(w.id,{a,b,high});
  // A section can display multiple levels while only one floor is
  // active. Prefer the occupied side on the wall's own level.
  let side=1;
  if(exterior||Math.abs(frame.center)>.001){
   const spans=Array.from(rooms.values()).filter(room=>room.i===i).flatMap(room=>room.spans);
   const leftRoom=spans.some(s=>s.a<a&&s.b>=a-.02);
   const rightRoom=spans.some(s=>s.b>b&&s.a<=b+.02);
   side=leftRoom!==rightRoom?(leftRoom?1:-1)*Math.sign(dot):extSide(w,{x:nx,y:ny})
  }
  const project=v=>(a+b)/2+side*v/dot;
  const x=project(frame.outer),u=project(2*frame.center-frame.outer);
  // Resolve openings at this cut station on the wall's own level.
  // A sill strip ends below a window. It must not get double plates.
  const cx=(a+b)/2;
  const wx=(sec.a.x+sec.b.x)/2+cx*rv.x,wy=(sec.a.y+sec.b.y)/2+cx*rv.z;
  const station=(wx-w.a.x)*normal.x+(wy-w.a.y)*normal.y;
  const openings=levelArr(i,'openings').filter(o=>o.wallId===w.id&&Math.abs(o.s-station)<o.w/2-.001);
  const sill=openings.some(o=>o.type==='window'&&Math.abs(base+openingBottom(o)-high)<.025);
  const head=openings.some(o=>['window','door','opening'].includes(o.type)&&!curvedHead(o)&&Math.abs(base+openingBottom(o)+o.h-low)<.025);
  if(Math.abs(high-base-levels[i].h)<.01)fullPlates.add(i);
  // Dimension at the room-side face of an upper wall cut by a slope.
  // Store its real top, independent of the simplified plate symbol.
  if(i>0&&Math.abs(dot)>.999&&low<=base+.01&&!sill&&high<base+levels[i].h-.1){
   const cut=Array.from(rooms.values()).filter(room=>room.i===i).flatMap(room=>room.spans);
   const right=cut.some(s=>s.a<=b+.02&&s.b>b+2);
   const left=cut.some(s=>s.b>=a-.02&&s.a<a-2);
   const face=right?b:a,h=edgeHeight(face);
   if(left!==right&&h-base>1.9&&roof.some(r=>r.x-.025<=face&&r.u+.025>=face&&Math.abs(r.m)>.08&&Math.abs(r.z+r.m*(face-r.x)-h)<.15)){
    knees.push({id:w.id,face,sign:right?1:-1,h,base})
   }
  }
  if(options.detail==='coarse')continue;
  let bottom=low<base+.01?low+.125:low;
  const cap=high-(sill ? .125 : .25);
  if(exterior&&Math.abs(low-base)<.01)rims.push({i,x,u,base});
  line(x,low,x,high);line(u,low,u,high);
  if(bottom>low)block(x,low,u,bottom);
  if(!sill)block(x,high-.25,u,high-.125);
  block(x,high-.125,u,high);
  // A conventional section symbol only. Member sizing is not stored.
  if(head&&cap-low>.15){
   bottom=Math.min(cap,low+.58);
   const mid=(x+u)/2;
   for(const [a,b] of [[x,mid],[mid,u]])block(a,low,b,bottom);
   g.push(path('M'+pt(mid,low)+'V'+(-bottom),.024,ink,'data-opening-framing="header-symbol"'))
  }
  if(exterior){
   batt(cap-bottom,Math.abs(u-x),(s,f)=>pt(x+(u-x)*f,bottom+s));
   const scale=w.t/layer.layers.reduce((s,q)=>s+Number(q.t),0);
   let offset=w.t/2;
   for(const l of layer.layers){
    const next=offset-scale*l.t;
    if(l.fn==='finish'&&['brick','stone'].includes(layer.finish?.kind)){
     const step=layer.finish.kind==='brick'?2.625/12:.38;
     for(let z=low+step;z<high;z+=step)line(project(offset),z,project(next),z)
    }
    if(next>-.5*w.t+.005&&Math.abs(next-frame.outer)>.005)line(project(next),low,project(next),high);
    offset=next
   }
  }
 }
 const joists=options.sectionJoists&&options.detail!=='coarse'?sectionJoistLayout(sec,rv,levels,ctx):null;
 const bands=[],joistPaths=[];
 function framingBand(kind,i,a,b,l,h,insulated,room,axis){
  if(b<=a||h-l<.08)return;
  const run=joists?.(kind,i,room,axis);
  bands.push({kind,i,a,b,l,h,insulated,run})
 }
 // Align rim and sill with the framing face at true perimeter cuts.
 // An internal room boundary can split a single floor into many strips.
 for(const {a,b,l,h,plates,i,axis,beams=[]} of floors){
  // The ground floor mesh includes the finish above the floor datum.
  // The framing starts at the sill and stops under the subfloor.
  const deck=(i?h:levels[0].z||0)-.0625;
  let start=a,end=b;
  if(plates){
   deckCuts.push(`<rect data-bearing-deck="true" x="${n(a)}" y="${n(-h)}" width="${n(b-a)}" height="${n(h-l)}" fill="white" stroke="${ink}" stroke-width=".068"/>`);
   for(const seat of plates){
    const {x,u,z,rim}=seat;
    if(seat.profile)deckCuts.push(`<path data-bearing-rafter="true" d="M${seat.profile.map(p=>pt(...p)).join('L')}Z" fill="white" stroke="${ink}" stroke-width=".052" stroke-linejoin="round"/>`);
    if(z>h+.001){
     deckCuts.push(`<path data-bearing-plate="true" d="M${pt(x,h)}V${n(-z)}H${n(u)}V${n(-h)}Z" fill="white" stroke="${ink}" stroke-width=".035"/>`);
     if(options.detail!=='coarse')block(x,h,u,z)
    }
    if(options.detail==='coarse'||beams.some(q=>x>=q.a-.001&&x<=q.b+.001))continue;
    const inside=x+Math.sign(u-x)*rim;
    line(inside,l,inside,deck);block(x,l,inside,deck);
    if(x<u)start=inside;else end=inside
   }
  }
  if(options.detail!=='coarse'){
   line(a,deck,b,deck);
   for(const {x,u,base,i:rimLevel} of rims){
    if(rimLevel!==i||Math.abs(base-h)>.16)continue;
    const left=u>x,sign=left?1:-1,edge=left?a:b;
    if((edge-x)*sign<-.05||(edge-u)*sign>.05)continue;
    const z=l+(i?0:.125),inside=x+sign*.125;
    if(!i)block(x,l,u,z);
    line(x,z,x,deck);line(inside,z,inside,deck);
    block(x,z,inside,deck);
    if(left)start=Math.max(start,inside);else end=Math.min(end,inside)
   }
  }
  const bottom=i?l:l+.125;
  if(!i&&options.detail!=='coarse')line(start,bottom,end,bottom);
  const insulated=l<0||garageSpans.some(s=>plates?s.a<(a+b)/2&&s.b>(a+b)/2:s.a<=a+.03&&s.b>=b-.03);
  for(const beam of beams.sort((p,q)=>p.a-q.a)){
   framingBand('floor',i,start,beam.a,bottom,deck,insulated,null,axis);
   start=Math.max(start,beam.b)
  }
  framingBand('floor',i,start,end,bottom,deck,insulated,null,axis)
 }
 // Use the actual footing outline, keeping concrete legible at 1/4 scale.
 if(hatch){
  for(const {a,b,l,h} of stems){
   if(b-a<.35||b-a>1.25)continue;
   for(let z=l+8/12;z<h-.025;z+=8/12)line(a,z,b,z)
  }
  let aggregate='';
  for(const {a,b,l,h} of feet){
   if(b-a<.2||h-l<.2)continue;
   for(let j=1;j<(b-a)*(h-l)*10;j++){
    const x=a+.08+(b-a-.16)*(j*.618034%1),z=l+.08+(h-l-.16)*(j*.41421%1);
    aggregate+='M'+pt(x,z)+(j%4?'l.038 .018':'l.06 .02l-.024 -.06Z')
   }
  }
  if(aggregate)g.push(path(aggregate,.018,ink))
 }
 // Cut only through a ceiling actually present in the room. Exclude
 // upper floors and holes already cut for stairs. The horizontal
 // insulation layer continues over partition plates.
 const band=5.5/12;
 const cover=(x,u,h,depth)=>g.push(`<rect x="${x}" y="${-h-depth}" width="${u-x}" height="${depth}" fill="white"/>`);
 for(const {a,b,h,id} of ceilings){
  let runs=[[a,b]];
  for(const s of floors){
   if(Math.abs(s.l-h)>.02)continue;
   runs=runs.flatMap(([x,u])=>s.b<=x||s.a>=u?[[x,u]]:[[x,s.a],[s.b,u]].filter(([x,u])=>u-x>.06))
  }
  if(!hatch&&!joists)continue;
  // Subtract every interval where even a short curved eave facet
  // enters the band. A single test at the wall misses swept tails.
  for(const r of roof){
   if(r.u<=a||r.x>=b||Math.min(r.z,r.v)>h+band+.025||Math.max(r.z,r.v)<h-.03)continue;
   let x=r.x,u=r.u;
   if(Math.abs(r.m)>.0001){
    const at=z=>r.x+(z-r.z)/r.m;
    x=Math.max(x,at(r.m>0?h-.03:h+band+.025));
    u=Math.min(u,at(r.m>0?h+band+.025:h-.03))
   }
   if(x>=u)continue;
   runs=runs.flatMap(([l,v])=>v<=x||l>=u?[[l,v]]:[[l,x],[u,v]].filter(([l,v])=>v-l>.06))
  }
  for(const [x,u] of runs){
   if(u-x<.2)continue;
   cover(x,u,h,band);
   line(x,h+band,u,h+band);
   const {r,i}=rooms.get(id);
   framingBand('ceiling',i,x,u,h,h+band,true,r)
  }
 }
 // Merge adjacent strips before laying out the bays. A stair hole or a
 // change of direction breaks a run, but a partition or mesh edge does not.
 const runs=[];
 for(const strip of bands.sort((a,b)=>a.l-b.l||a.a-b.a)){
  const prev=runs.at(-1);
  if(prev&&prev.kind===strip.kind&&prev.i===strip.i&&prev.run?.axis===strip.run?.axis&&
     prev.insulated===strip.insulated&&Math.abs(prev.l-strip.l)<.001&&Math.abs(prev.h-strip.h)<.001&&strip.a<=prev.b+.001)
   prev.b=Math.max(prev.b,strip.b);
  else runs.push(strip)
 }
 for(const {a,b,l,h,kind,i,insulated,run} of runs){
  const cavity=(x,u)=>{if(insulated)batt(u-x,h-l,(s,f)=>pt(x+s,l+f*(h-l)))};
  const engineered=kind==='floor'&&!i&&Math.abs(F.fd-14.125/12)<.001;
  const ends=run?sectionJoistEnds(run,a,b,(engineered?2.5:1.5)/12):[];
  let start=a,d='';
  for(const [x,u] of ends){
   cavity(start,x);start=u;
   if(engineered){
    const lo=l+.125,hi=h-.125,mid=(x+u)/2,web=(u-x)*.075;
    d+='M'+pt(x,l)+'H'+n(u)+'V'+n(-lo)+'H'+n(mid+web)+'V'+n(-hi)+'H'+n(u)+'V'+n(-h)+'H'+n(x)+'V'+n(-hi)+'H'+n(mid-web)+'V'+n(-lo)+'H'+n(x)+'Z'
   }else{
    d+='M'+pt(x,l)+'H'+n(u)+'V'+n(-h)+'H'+n(x)+'ZM'+pt(x,l)+'L'+pt(u,h)+'M'+pt(x,h)+'L'+pt(u,l)
   }
  }
  cavity(start,b);
  if(d)joistPaths.push(`<path data-joists="${kind}" data-level="${i}" data-axis="${run.axis}" d="${d}" fill="white" stroke="${ink}" stroke-width=".019" stroke-linejoin="round"/>`)
 }
 // Follow the underside of the actual roof above knee walls. Split
 // overlapping deck and rafter facets at every change of slope.
 if(hatch)for(const {i,spans,r} of rooms.values()){
  if(!i&&r.ceil!=='vault')continue;
  const base=levels[i].z||0,cap=base+levels[i].h;
  for(const {a,b} of spans){
   const facets=roof.filter(s=>s.u>a&&s.x<b&&Math.max(s.z,s.v)>base+.5);
   // A single continuous rafter may cross many mesh triangles. Keep a
   // continuous batt there instead of restarting at each triangle edge.
   const members=facets.filter(s=>s.level===i);
   const cuts=[a,b,...facets.flatMap(s=>[s.x,s.u]).filter(x=>x>a&&x<b&&!members.some(r=>x>r.x&&x<r.u))].sort((a,b)=>a-b);
   for(let j=1;j<cuts.length;j++){
    let x=cuts[j-1],u=cuts[j],mid=(x+u)/2;
    if(u-x<.15)continue;
    const at=(s,v)=>s.z+s.m*(v-s.x);
    const s=facets.filter(s=>s.x<=mid&&s.u>=mid).sort((s,t)=>at(s,mid)-at(t,mid))[0];
    if(!s||Math.abs(s.m)<.1)continue;
    const limit=s.x+(cap-s.z)/s.m;
    if(r.ceil!=='vault'){
     if(s.m>0)u=Math.min(limit,u);else x=Math.max(limit,x)
    }
    const k=Math.hypot(1,s.m);
    const depth=s.depth??Math.min(band*k,...facets.filter(t=>t!==s&&t.x<=mid&&t.u>=mid&&Math.abs(t.m-s.m)<.01&&at(t,mid)>at(s,mid)+.08).map(t=>at(t,mid)-at(s,mid)));
    if(u>x&&depth>.08)batt((u-x)*k,depth/k,(v,f)=>{
     // Orient the loops normal to the slope, keeping the endpoints
     // inside this facet even where it meets a flat ceiling.
     const X=Math.max(x,Math.min(u,x+v/k-(f-.5)*depth*s.m/(k*k)));
     return pt(X,at(s,X)+depth*f)
    })
   }
  }
 }
 g.push(path(outlines,.068),...deckCuts);
 if(frameLines.length)g.push(path(frameLines.join(''),.018,ink,'data-framing="cut"'));
 if(insulation.length)g.push(path(insulation.join(''),.016,'#414448','data-insulation="schematic"'));
 g.push(...joistPaths,path(details,.04));
 for(const {l,h,beams,i} of decks)for(const {a,b,id,cross} of beams){
  const z=h-.0625,x=(a+b)/2;
  const outline='M'+pt(a,l)+'H'+n(b)+'V'+n(-z)+'H'+n(a)+'Z';
  const ends=cross?'M'+pt(a,l)+'L'+pt(b,z)+'M'+pt(a,z)+'L'+pt(b,l):'';
  g.push(`<path data-bearing-beam="${esc(id)}" d="${outline}" fill="white" stroke="${ink}" stroke-width=".045"/>`+(ends?path(ends,.022):''));
  // Keep the leader in the open bay and above door heads.
  let low=left,high=right;
  for(const strips of cutWalls.values())for(const q of strips){
   if(q.i!==i-1||q.h<l-1.6||q.l>l)continue;
   if(q.b<x)low=Math.max(low,q.b);
   if(q.a>x)high=Math.min(high,q.a)
  }
  const side=x-low>high-x?-1:1,tx=x+side*1.05;
  const labels=Math.max(x-low,high-x)<8.5?compactBeamNote:bearingBeamNote;
  const leader=path('M'+pt(x,l+.18)+'L'+pt(x+side*.62,l-1.1)+'H'+n(tx-side*.16),.023);
  const note=labels.map((label,j)=>text(tx,l-1-j*.47,label,.37,side>0?'start':'end')).join('');
  mark('beam-'+id,'Bearing beam',leader+note)
 }
 const rail=right+2.6,end=right+8.1,heights=[],datums=[];
 const datum=(z,label)=>datums.push({z,label});
 if(stems.length||feet.length){
  datum(footingTop(F),'T.O. FOOTING');
  if(F.type==='basement')datum(-(F.bd||9.5),'BASEMENT');
  if(F.type==='crawl'&&floors.some(f=>Math.abs(f.l+F.fd)<.01))datum(-F.fd,'T.O. CRAWL SPACE')
 }
 for(const [i,level] of levels.entries()){
  if(i&&!used.has(i)&&!decks.some(s=>s.i===i))continue;
  const z=level.z||0;
  datum(z,['FIRST FLOOR','SECOND FLOOR','THIRD FLOOR'][i]||level.name.toUpperCase());
  if(i&&!used.has(i))continue;
  const flat=ceilings.some(c=>rooms.get(c.id)?.i===i);
  const label=i?'UPPER PLATE':'MAIN PLATE';
  if(fullPlates.has(i)||!flat)datum(z+level.h,label);
  else datums.push({z:z+level.h,label,display:i?'UPPER CEILING':'MAIN CEILING'})
 }
 let last=-Infinity;
 for(const {label,z,display} of datums.sort((a,b)=>a.z-b.z)){
  if(!Number.isFinite(z)||z>top+.05||z<lo||z-last<.04)continue;
  heights.push(z);
  if(options.levels){
   const c=label==='T.O. FOOTING'?ink:blue,x=end+.32;
   const line=path('M'+pt(left-.85,z)+'H'+end,.023,'#72767a','stroke-dasharray="1.6 .3 .32 .3"');
   const symbol=`<g transform="translate(${x} ${-z})"><circle r=".32" stroke="${c}" stroke-width=".025" fill="white"/><path d="M0 0v-.32A.32 .32 0 0 1 .32 0ZM0 0v.32A.32 .32 0 0 1 -.32 0Z" fill="${c}"/></g>`;
   mark(label,'Level',line+symbol+text(end-.12,z+.13,display||label,.4,'end'))
  }
  if(options.heightDims&&Number.isFinite(last)){
   const tick=t=>'M'+pt(rail-.13,t-.13)+'l.26 -.26';
   let body=path('M'+pt(rail,last)+'V'+(-z)+'M'+pt(rail-.25,last)+'h.5M'+pt(rail-.25,z)+'h.5')+path(tick(last)+tick(z),.072);
   if(z-last>=1.55)body+=`<g transform="translate(${rail} ${-(z+last)/2}) rotate(-90)">${text(0,.15,fmtF(z-last),.39)}</g>`;
   else body+=text(rail-.22,(z+last)/2-.13,fmtF(z-last),.33,'end');
   mark('height-'+label,'Height dimension',body)
  }
  last=z
 }
 if(options.heightDims)for(const {id,face,sign,h,base} of knees){
  const x=face+sign*.95;
  const witness=z=>'M'+pt(face+sign*.08,z)+'H'+n(x+sign*.22);
  const tick=z=>'M'+pt(x-.11,z-.11)+'l.22 -.22';
  const label=`<g transform="translate(${x} ${-(base+h)/2}) rotate(-90)">${text(0,-sign*.26-.12,fmtF(h-base),.36)}</g>`;
  mark('knee-'+id,'Knee wall height',path('M'+pt(x,base-.16)+'V'+n(-h-.16)+witness(base)+witness(h),.022)+path(tick(base)+tick(h),.055)+label)
 }
 // Room cuts can be split into strips by the floor triangulation.
 if(options.sectionRooms)for(const {r,i,spans} of rooms.values()){
  const ranges=[];
  for(const s of spans.sort((a,b)=>a.a-b.a)){
   const last=ranges.at(-1);
   if(last&&last.b>=s.a-.02)last.b=Math.max(s.b,last.b);
   else ranges.push({...s})
  }
  const span=ranges.sort((a,b)=>(b.b-b.a)-(a.b-a.a))[0];
  if(!span||span.b-span.a<1.3||!r.name)continue;
  const {a,b,h}=span,name=r.name.toUpperCase(),height=(levels[i].z||0)+levels[i].h-h;
  const size=Math.min(.66,(b-a-.55)/(.73*name.length));
  const showCeiling=options.sectionCeilings&&b-a>4&&ceilings.some(c=>c.id===r.id&&c.b>a&&c.a<b);
  const ceiling=showCeiling?fmtF(levels[i].h-Math.min(0,h-(levels[i].z||0)))+' CLG':'';
  if(size<.28)continue;
  let best=Infinity,label='';
  for(const f of [.5,.46,.54,.4,.6,.33,.67]){
   const x=a+(b-a)*f,z=h+height*.5,w=Math.max(size*name.length*.35,ceiling.length*.115);
   if(x-w<a+.15||x+w>b-.15)continue;
   let score=Math.abs(f-.5)*5;
   for(let j=0;j<9;j++){
    const t=R.pick(x-w+j*w/4,z-cy);
    if(t&&t.kind!=='wall'&&t.kind!=='room')score+=.025
   }
   // A pick in a window can hit the room behind it. Check linework too.
   for(const lines of [R.lines[2],R.lines[3]]){
    for(let j=0;j<lines.length&&score<best;j+=4){
     if(Math.min(lines[j],lines[j+2])>x+w||Math.max(lines[j],lines[j+2])<x-w)continue;
     if(Math.min(lines[j+1],lines[j+3])+cy>z+.42||Math.max(lines[j+1],lines[j+3])+cy<z-(showCeiling ? .89 : .42))continue;
     score+=.18
    }
   }
   if(score<best){
    best=score;
    const mask=`<rect x="${n(x-w-.05)}" y="${n(-z-.45)}" width="${n(2*w+.1)}" height="${showCeiling?1.38:.89}" fill="white"/>`;
    label=mask+text(x,z-size*.35,name,size,'middle',ink,true);
    if(showCeiling)label+=text(x,z-.76,ceiling,.39)
   }
  }
  if(label)mark('room-'+r.id,'Room',label)
 }
 if(options.slopes&&Math.min(Math.abs(rv.x),Math.abs(rv.z))<1e-5){
  const placed=[],seen=new Set();
  for(const {x,z,u,m,id} of roof.sort((a,b)=>(b.u-b.x)-(a.u-a.x))){
   const pitch=Math.abs(m)*12,sign=Math.sign(m);
   if(u-x<2.1||pitch<.5||pitch>30||Math.abs(pitch*4-Math.round(pitch*4))>.005)continue;

   const key=id+'-'+sign;
   if(seen.has(key))continue;
   const w=Math.min(1.75,(u-x)*.6),rise=w*Math.abs(m);
   // Work down from the ridge by a common distance on both sides.
   // Reject locations obscured by another roof or a level line.
   let c,a,b;
   for(const delta of [3.5,3,4,2.5,4.5,2,5,1.5,(u-x)/2]){
    if(delta>u-x-w/2-.1)continue;
    const mid=(sign>0?u:x)-sign*delta,h=z+m*(mid-x),y=h+rise/2+.38;
    if(y>top+.55||placed.some(p=>Math.abs(p-mid)<3.4))continue;
    if(options.levels&&heights.some(z=>Math.abs(z-y-.25)<.34||Math.abs(z-y+rise/2)<.28))continue;
    if(roof.some(s=>s.x<mid&&s.u>mid&&s.z+s.m*(mid-s.x)>h+.015))continue;
    c=mid;a=c-sign*w/2;b=y;break
   }
   if(c==null)continue;
   mark('pitch-'+key,'Roof pitch',path('M'+pt(a+sign*w,b)+'H'+a+'v'+rise,.055)+text(c,b+.14,12)+text(a-sign*.2,b-rise/2-.13,n(pitch),.41,sign>0?'end':'start'));
   placed.push(c);seen.add(key)
  }
 }
 const bubbles=[];
 if(options.sectionRefs)for(const s of SECS()){
  if(s.id===sec.id||s.room||s.z1!=null)continue;
  const {n:N,t,L}=secDir(s),dir=secDir(sec),den=dir.t.x*N.x+dir.t.y*N.y;
  if(Math.abs(den)<1e-6)continue;
  const along=((s.a.x-sec.a.x)*N.x+(s.a.y-sec.a.y)*N.y)/den;
  const X=sec.a.x+along*dir.t.x,Y=sec.a.y+along*dir.t.y,q=(X-s.a.x)*t.x+(Y-s.a.y)*t.y;
  if(along<0||along>dir.L||q<0||q>L)continue;
  const x=X*rv.x+Y*rv.z-off,z=top+1.32,sign=Math.sign(N.x*rv.x+N.y*rv.z);
  bubbles.push(x);
  const sheet=SHEETS().find(sh=>sh.views?.some(v=>v.k==='sec:'+s.id));
  const number=sheet?sheet.views.findIndex(v=>v.k==='sec:'+s.id)+1:secTag(s);
  const arrow=path('M'+pt(x,z-.65)+'v1.25M'+pt(x,lo-1.44)+'v-2.1',.042)+path('M'+pt(x-.67,lo-1.44)+'h1.34',.16)+
   `<path d="M${pt(x,z+.66)}l${sign*.96} .66l${-sign*.96} .66Z" fill="${blue}"/><circle cx="${x}" cy="${-z}" r=".66" fill="white" stroke="${blue}" stroke-width=".035"/>`+
   path('M'+pt(x-.66,z)+'h1.32',.028,blue)+text(x,z+.15,number,.38,'middle',blue,true)+text(x,z-.45,sheet?.no||'–',.32,'middle',blue);
  mark('ref-'+s.id,'Section reference',arrow)
 }
 // Cross-reference only a detail actually placed on a sheet and
 // intersected along its own bearing run. Sheet order defines its number.
 if(options.sectionRefs&&bearings.size)for(const sheet of SHEETS()){
  for(const [index,view] of (sheet.views||[]).entries()){
   if(!view.k?.startsWith('ws:'))continue;
   const cut=wallSections().all.get(view.k),face=cut&&bearings.get(cut.w.id);
   if(!face||Math.abs(face.high-cut.plate)>.03)continue;
   const x=(face.a+face.b)/2,axis=cut.q.ax?'y':'x';
   const station=(sec.a[axis]+sec.b[axis])/2+x*(axis==='y'?rv.z:rv.x);
   if(Math.abs(station-cut.station)>cut.span/2+.001)continue;
   const edge=(cut.q.ax?cut.q.v*rv.x:cut.q.v*rv.z)-off;
   const left=Math.min(edge,face.a)-.44,right=Math.max(edge,face.b)+.44;
   const low=Math.min(cut.q.z,cut.plate)-.85,high=Math.max(cut.bearing,cut.q.z)+1;
   const z=top+1.32;
   const cx=[edge,x,left+.45,right-.45].find(u=>Math.abs(u)<hw-.8&&bubbles.every(b=>Math.abs(u-b)>1.8));
   if(cx==null||high>=z-.8)continue;
   const box=`<rect x="${left}" y="${-high}" width="${right-left}" height="${high-low}" rx=".42" fill="none" stroke="${ink}" stroke-width=".024" stroke-dasharray="1 .18 .12 .18"/>`;
   const callout=path('M'+pt(cx,high)+'V'+n(-z+.66),.027)+
    `<circle cx="${cx}" cy="${-z}" r=".66" fill="white" stroke="${blue}" stroke-width=".035"/>`+
    path('M'+pt(cx-.66,z)+'h1.32',.028,blue)+text(cx,z+.15,index+1,.38,'middle',blue,true)+text(cx,z-.45,sheet.no,.32,'middle',blue);
   mark('detail-'+view.k,'Wall section reference',box+callout);
   bubbles.push(cx);bearings.delete(cut.w.id)
  }
 }
 return {g:g.join(''),heights,marks:{raw:notes.join(''),extra:Math.max(0,end+1-hw)}}
}
