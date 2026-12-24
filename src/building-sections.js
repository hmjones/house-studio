// Building sections use the actual clipped meshes. Coordinates here are
// feet along the cut from its midpoint, and elevations above project zero.
function buildingSection(sec,d,{F,footingTop,esc,fmtF,options,planLevels,levelArr,secDir,SECS,secTag,SHEETS}){
 const {R,cy,hw,rv,off,lo,top}=d,ink='#151618',blue='#2159cf',g=[],notes=[];
 const n=x=>+x.toFixed(4),pt=(x,z)=>n(x)+' '+n(-z);
 const path=(p,w=.035,color=ink,attrs='')=>`<path d="${p}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" ${attrs}/>`;
 const text=(x,z,t,size=.41,align='middle',color=ink,bold=false)=>`<text x="${n(x)}" y="${n(-z)}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${align}" fill="${color}" stroke="white" stroke-width="${bold ? .25 : .14}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
 const mark=(id,kind,svg)=>notes.push(`<g data-auto-mark="section-${esc(id)}" data-kind="${kind}">${svg}</g>`);
 const left=R.box.u0,right=R.box.u1,grade=F.type==='none'?0:-F.ffh;
 const segments=(arr,end=arr.length)=>{
  let s='';
  for(let i=0;i<end;i+=4)s+='M'+pt(arr[i],arr[i+1]+cy)+'L'+pt(arr[i+2],arr[i+3]+cy);
  return s
 };
 const loops=[],walls=new Map(),roof=[],rooms=new Map(),levels=planLevels();
 levels.forEach((l,i)=>{
  for(const r of levelArr(i,'rooms'))if(!r.porch)rooms.set(r.id,{r,i,spans:[]});
  for(const w of levelArr(i,'walls'))walls.set(w.id,{w,i})
 });
 const cutWalls=new Map(),floors=[],stems=[],feet=[],used=new Set();
 let outlines='',details='';
 for(const [ti,points,mi,closed] of R.cut){
  const t=R.tags[ti],kind=t?.kind;
  const p=points.map(([x,z])=>[x,z+cy]);
  const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
  const a=Math.min(...xs),b=Math.max(...xs),l=Math.min(...zs),h=Math.max(...zs);

  const outline='M'+p.map(q=>pt(...q)).join('L');
  if(['opening','light','cab','fix'].includes(kind))details+=outline;
  else outlines+=outline;
  if(closed&&b-a>.002&&h-l>.002)loops.push({mi,outline,kind});
  if(kind==='foundationPart'&&h-l>.2)stems.push({a,b,l,h});
  if(kind==='fdn'&&closed&&Math.abs(l-lo)<.01)feet.push({a,b,l,h});
  if(kind==='room'&&rooms.has(t.id)&&b-a>.15&&closed&&h-l>.16){
   const room=rooms.get(t.id);
   const z=levels[room.i].z||0;
   if(h<=z+.16&&h>=z-6){
    room.spans.push({a,b,h});used.add(room.i);
    if(h-l>.48&&b-a>1)floors.push({a,b,l,h})
   }
  }
  if(kind==='wall'&&walls.has(t.id)){
   const {i}=walls.get(t.id);
   if(h-l>.5)used.add(i);
   if(!cutWalls.has(mi))cutWalls.set(mi,[]);
   cutWalls.get(mi).push({a,b,l,h,closed})
  }
  if(kind==='roof'||kind==='dormer'){
   for(let i=1;i<p.length;i++){
    let [x,z]=p[i-1],[u,v]=p[i];
    if(u<x){[x,u]=[u,x];[z,v]=[v,z]}
    if(u-x>.03)roof.push({x,z,u,v,m:(v-z)/(u-x),id:t.id})
   }
  }
 }
 // Thin projected outlines stay behind the cut material, including at
 // windows and trim where several coincident edges used to print black.
 g.push(path(segments(R.lines[1]),.014,'#96999c'),path(segments(R.lines[2]),.024,'#505357'),
  path(segments(R.lines[3],R.cutStart),.039,'#313339'));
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
  const fill=kind==='fdn'?'#292b2e':kind==='foundationPart'?'#ececec':'white';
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
 if(hatch){
  let batts='';
  for(const {a,b,l,h} of floors){
   const mid=(l+h)/2,count=Math.max(1,Math.round((b-a)/(h-l)*1.45)),step=(b-a)/count;
   batts+='M'+pt(a,mid);
   for(let i=0;i<count;i++){
    const x=a+i*step;
    batts+='C'+pt(x,h+.12*(h-l))+' '+pt(x+step/2,h+.12*(h-l))+' '+pt(x+step/2,mid)+'S'+pt(x+step,l-.12*(h-l))+' '+pt(x+step,mid)
   }
  }
  g.push(path(batts,.016,'#4c4e52'))
 }
 g.push(path(outlines,.068),path(details,.04));
 const rail=right+1.32,end=right+6.45,heights=[],datums=[];
 const datum=(z,label)=>datums.push({z,label});
 if(stems.length||feet.length){
  datum(footingTop(F),'T.O. FOOTING');
  if(F.type==='basement')datum(-(F.bd||9.5),'BASEMENT');
  if(F.type==='crawl'&&floors.some(f=>Math.abs(f.l+F.fd)<.01))datum(-F.fd,'T.O. CRAWL SPACE')
 }
 for(const [i,level] of levels.entries()){
  if(i&&!used.has(i))continue;
  const z=level.z||0;
  datum(z,['FIRST FLOOR','SECOND FLOOR','THIRD FLOOR'][i]||level.name.toUpperCase());
  datum(z+level.h,i?'UPPER PLATE':'MAIN PLATE')
 }
 let last=-Infinity;
 for(const {label,z} of datums.sort((a,b)=>a.z-b.z)){
  if(!Number.isFinite(z)||z>top+.05||z<lo||z-last<.04)continue;
  heights.push(z);
  if(options.levels){
   const c=label==='T.O. FOOTING'?ink:blue,x=end+.32;
   const line=path('M'+pt(left-.85,z)+'H'+end,.023,'#72767a','stroke-dasharray="1.6 .3 .32 .3"');
   const symbol=`<g transform="translate(${x} ${-z})"><circle r=".32" stroke="${c}" stroke-width=".025" fill="white"/><path d="M0 0v-.32A.32 .32 0 0 1 .32 0ZM0 0v.32A.32 .32 0 0 1 -.32 0Z" fill="${c}"/></g>`;
   mark(label,'Level',line+symbol+text(end-.12,z+.13,label,.36,'end'))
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
  const size=Math.min(.63,(b-a-.32)/(.7*name.length));
  if(size<.28)continue;
  let best=Infinity,label='';
  for(const y of [.53,.38,.68,.25])for(const f of [.5,.4,.6,.3,.7,.2,.8]){
   const x=a+(b-a)*f,z=h+height*y,w=size*name.length*.34;
   if(x-w<a||x+w>b)continue;
   let score=Math.abs(y-.53)+Math.abs(f-.5);
   for(let j=0;j<9;j++){
    const t=R.pick(x-w+j*w/4,z-cy);
    if(t&&t.kind!=='wall'&&t.kind!=='room')score+=.15
   }
   // A pick in a window can hit the room behind it. Check linework too.
   for(const lines of [R.lines[2],R.lines[3]]){
    for(let j=0;j<lines.length&&score<best;j+=4){
     if(Math.min(lines[j],lines[j+2])>x+w||Math.max(lines[j],lines[j+2])<x-w)continue;
     if(Math.min(lines[j+1],lines[j+3])+cy>z+.42||Math.max(lines[j+1],lines[j+3])+cy<z-.42)continue;
     score+=1.5
    }
   }
   if(score<best){best=score;label=text(x,z-size*.35,name,size,'middle',ink,true)}
  }
  if(label)mark('room-'+r.id,'Room',label)
 }
 if(options.slopes&&Math.min(Math.abs(rv.x),Math.abs(rv.z))<1e-5){
  const placed=[],seen=new Set();
  for(const {x,z,u,m,id} of roof.sort((a,b)=>(b.u-b.x)-(a.u-a.x))){
   const pitch=Math.abs(m)*12,sign=Math.sign(m),c=(x+u)/2,h=z+m*(c-x);
   if(u-x<2.8||pitch<.5||pitch>30||Math.abs(pitch*4-Math.round(pitch*4))>.005)continue;
   if(roof.some(s=>s.x<c&&s.u>c&&s.z+s.m*(c-s.x)>h+.015))continue;
   const key=id+'-'+sign;
   if(seen.has(key)||placed.some(p=>Math.abs(p-c)<3.4))continue;
   const w=1.75,rise=w*Math.abs(m),a=c-sign*w/2;
   let b=h+rise/2+.38;
   if(options.levels&&heights.some(z=>Math.abs(z-b)<.34))b+=.48;
   if(b>top+1.3)continue;
   mark('pitch-'+key,'Roof pitch',path('M'+pt(a+sign*w,b)+'H'+a+'v'+rise,.055)+text(c,b+.14,12)+text(a-sign*.2,b-rise/2-.13,n(pitch),.41,sign>0?'end':'start'));
   placed.push(c);seen.add(key)
  }
 }
 if(options.sectionRefs)for(const s of SECS()){
  if(s.id===sec.id||s.room||s.z1!=null)continue;
  const {n:N,t,L}=secDir(s),dir=secDir(sec),den=dir.t.x*N.x+dir.t.y*N.y;
  if(Math.abs(den)<1e-6)continue;
  const along=((s.a.x-sec.a.x)*N.x+(s.a.y-sec.a.y)*N.y)/den;
  const X=sec.a.x+along*dir.t.x,Y=sec.a.y+along*dir.t.y,q=(X-s.a.x)*t.x+(Y-s.a.y)*t.y;
  if(along<0||along>dir.L||q<0||q>L)continue;
  const x=X*rv.x+Y*rv.z-off,z=top+1.32,sign=Math.sign(N.x*rv.x+N.y*rv.z);
  const sheet=SHEETS().find(sh=>sh.views?.some(v=>v.k==='sec:'+s.id));
  const number=sheet?sheet.views.findIndex(v=>v.k==='sec:'+s.id)+1:secTag(s);
  const arrow=path('M'+pt(x,z-.65)+'v1.25M'+pt(x,lo-1.44)+'v-2.1',.042)+path('M'+pt(x-.67,lo-1.44)+'h1.34',.16)+
   `<path d="M${pt(x,z+.66)}l${sign*.96} .66l${-sign*.96} .66Z" fill="${blue}"/><circle cx="${x}" cy="${-z}" r=".66" fill="white" stroke="${blue}" stroke-width=".035"/>`+
   path('M'+pt(x-.66,z)+'h1.32',.028,blue)+text(x,z+.15,number,.38,'middle',blue,true)+text(x,z-.45,sheet?.no||'–',.32,'middle',blue);
  mark('ref-'+s.id,'Section reference',arrow)
 }
 return {g:g.join(''),heights,marks:{raw:notes.join(''),extra:Math.max(0,end+1-hw)}}
}
