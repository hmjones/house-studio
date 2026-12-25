// One typical cut per distinct exterior bearing assembly. Keep source keys
// independent of dimensions so edits update an already placed sheet view.
function collectWallSections({fd,roofs,eaveRuns,eaveWalls,wallPlate,eaveBearing,bearingFloor,WT,exRoof,dimensionFrame,rooms,inRm,fmtF,levelHeight}){
 const all=new Map(),typical=new Map();
 if(!fd)return {all,typical};
 for(const r of roofs){
  if(r.porchOf||r.onLv)continue;
  for(const q of eaveRuns(r)){
   const axis=q.k[0],along=axis==='x'?'y':'x',sign=q.o[axis];
   for(const {w} of eaveWalls(r,q.k,0).ws){
    const ty=WT(w.type);
    if(!ty?.layers?.some(l=>l.fn==='structure'))continue;
    for(const stem of fd.stems){
     if(!stem.wallIds.includes(w.id)||stem.o[axis]*sign<.99)continue;
     const a=Math.max(q.a,...[w,stem].map(t=>Math.min(t.a[along],t.b[along])));
     const b=Math.min(q.b,...[w,stem].map(t=>Math.max(t.a[along],t.b[along])));
     if(b-a<.1)continue;
     const frame=dimensionFrame(w),ov=(q.v-w.a[axis])*sign-frame.outer;
     const p={[along]:(a+b)/2,[axis]:w.a[axis]-sign*(w.t/2+.1)};
     const room=rooms.find(t=>!t.porch&&inRm(t,p.x,p.y));
     const slab=stem.slab||fd.F.type==='slab',depth=room?.slabThickness||4/12;
     const plate=wallPlate(w,0),bearing=eaveBearing(r,q.k),cover=exRoof(r).value.pattern;
     const floor=bearingFloor(r,q.k,bearing);
     const subfloor=floor&&Math.abs(floor.l-plate)<.001?floor.h:null;
     const finish=ty.finish?.kind||ty.name;
     const ceiling=room&&room.ceil!=='vault'&&Math.abs(levelHeight-plate)<.001?(room.ceilF||'drywall'):null;
     const key='ws:'+w.id+':'+r.id+':'+q.k+':'+stem.id.split(':').pop();
     const signature=JSON.stringify([ceiling,w.type,w.t,plate,bearing,subfloor,cover,rafterSize(r),r.tails,+ov.toFixed(4),+q.m.toFixed(4),q.seatExtra||0,
      stem.t,stem.offset,stem.fwid,stem.face,stem.vtop,stem.base,slab,slab?depth:null]);
     const name=({lap:'Lap siding',bb:'Board & batten',brick:'Brick',stone:'Stone',stucco:'Stucco',shingle:'Shingle'})[finish]||ty.name;
     const location=room?.name||({x0:'Left',x1:'Right',y0:'Rear',y1:'Front'})[q.k];
     const label=name+' · '+location+' · '+(slab?'Slab':fd.F.type==='basement'?'Basement':'Framed')+' · '+fmtF(plate)+' · '+r.name;
     const cut={key,ceiling,label,w,r,q,ty,frame,ov,slab,depth,stem,F:fd.F,plate,bearing,subfloor,cover,span:b-a,station:(a+b)/2};
     if(!all.has(key)||all.get(key).span<cut.span)all.set(key,cut);
     if(!typical.has(signature)||typical.get(signature).span<cut.span)typical.set(signature,cut)
    }
   }
  }
 }
 return {all,typical}
}

// Feet in model space, positive Z up. Only the sheet viewport converts
// feet to paper inches. Annotation sizes are paper-relative.
function drawWallSection(c,scale,{esc,fmtF,fmtIn,footingTop,rafterDepth,rafterTailCut,TDECK,roofFaces,plane3}){
 const {w,r,q,ty,frame,ov,slab,depth,stem:s,F,plate,bearing,cover}=c;
 const g=[],marks=[],ends=[],notes=[],font=.115/scale,ink='#141619';
 const foot=footingTop(F),bottom=foot-F.fdp,base=s.base,grade=-F.ffh;
 const outer=-w.t/2,inner=w.t/2,stud=-frame.outer,back=frame.outer-2*frame.center;
 const edge=stud-ov,far=Math.max(back+1.3,1.65);
 const left=Math.min(-1.85,edge-.28)-2.68/scale,right=far+.42+2.57/scale;
 const sw=.012,thin=.005;
 const pt=(x,z)=>x+' '+(-z);
 const path=(d,width=sw,fill='none',attrs='')=>`<path d="${d}" stroke="${ink}" stroke-width="${width}" fill="${fill}" ${attrs}/>`;
 function line(x,z,u,v,width=thin){g.push(path('M'+pt(x,z)+'L'+pt(u,v),width))}
 function poly(points,fill='white',width=sw){
  g.push(path('M'+points.map(p=>pt(...p)).join('L')+'Z',width,fill));
  for(const p of points)ends.push(...p)
 }
 function rect(x,z,u,v,fill='white',width=sw){
  if(u>x&&v>z)poly([[x,z],[u,z],[u,v],[x,v]],fill,width)
 }
 function lumber(x,z,u,v){
  if(v<=z||u<=x)return;
  rect(x,z,u,v);line(x,z,u,v);line(x,v,u,z)
 }
 function note(id,x,z,label,inside=false){notes.push({id,x,z,label,inside})}
 // Sectioned continuations are broken at the crop, never capped as a
 // free end. Wipe only the cut edge before drawing the jog.
 function continuation(x,z,h){
  if(h-z<.2)return;
  const mid=(z+h)/2;
  g.push(path('M'+pt(x,z)+'V'+(-h),.035,'none','style="stroke:white"'));
  g.push(path('M'+pt(x,z-.065)+'V'+(-mid+.078)+'l.06 -.04l-.12 -.076l.06 -.04V'+(-h-.065),.009))
 }
 const text=(x,z,label,anchor='start')=>`<text x="${x}" y="${-z}" text-anchor="${anchor}" font-family="Arial,sans-serif" font-size="${font}" fill="${ink}" stroke="white" stroke-width="${font*.25}" paint-order="stroke">${esc(label)}</text>`;
 const mark=(id,kind,body)=>marks.push(`<g data-auto-mark="ws-${esc(id)}" data-kind="${kind}">${body}</g>`);
 function masonry(x,z,u,v,step){
  if(u<=x||v<=z)return;
  rect(x,z,u,v);
  for(let h=z;h<v-.002;h+=step){
   if(h>z)line(x,h,u,h,.008);
   const top=Math.min(h+step,v);
   for(let t=x;t<u;t+=.13)line(t,h,Math.min(u,t+top-h),Math.min(top,h+u-t),.0035)
  }
 }
 function concrete(x,z,u,v){
  rect(x,z,u,v);
  for(let i=1;i<(u-x)*(v-z)*52;i++){
   const a=x+.024+(u-x-.048)*(i*.618034%1),b=z+.024+(v-z-.048)*(i*.41421%1);
   g.push(path('M'+pt(a,b)+(i%5?'l.009 .005':'l.013 .006l-.005 -.018Z'),.004))
  }
 }
 const sx=-s.out,si=sx+s.t,fc=-s.c,fl=fc-s.fwid/2,fr=fc+s.fwid/2;
 // Conventional batt symbol in framed cavities, without assigning an R-value.
 function batt(x,z,u,v,vertical){
  const width=vertical?u-x:v-z,length=vertical?v-z:u-x;
  if(width<=.05||length<=.05)return;
  const n=Math.max(1,Math.round(length/(width*.68))),d=length/n;
  const P=(a,b)=>vertical?pt(x+width*a,z+b):pt(x+b,z+width*a);
  let curve='M'+P(.5,0);
  for(let i=0;i<n;i++){
   const a=i*d;
   curve+='C'+P(-.15,a)+' '+P(-.15,a+d*.5)+' '+P(.5,a+d*.5)+'S'+P(1.15,a+d)+' '+P(.5,a+d)
  }
  g.push(path(curve,.004))
 }
 const soil=Math.min(fl-1.15,sx-s.vt-1.4);
 // Keep the hatch on a common grid and clip its last course to
 // grade. A paper-space minimum keeps the lines separate in reduced views.
 const grid=Math.max(.29,.27/scale);
 const earth=(x0,x1,z0,z1)=>{
  for(let i=0,x=x0;x<x1;i++,x+=grid)for(let j=0,z=z0;z<z1;j++,z+=grid){
   const u=Math.min(x+grid*.93,x1),v=Math.min(z+grid*.93,z1);
   for(const f of [.13,.37,.61,.85]){
    const t=grid*f;
    if((i+j)%2){if(x+t<u)line(x+t,z,x+t,v,.003)}
    else if(z+t<v)line(x,z+t,u,z+t,.003)
   }
  }
 };
 earth(soil,fl,bottom,foot);
 earth(soil,Math.min(sx-s.vt,sx),foot,grade);
 earth(soil,fr+.26,bottom-.23,bottom);
 line(soil,grade,sx,grade,.014);
 concrete(fl,bottom,fr,foot);
 note('foot',fl+.16,(foot+bottom)/2,fmtIn(s.fwid*12)+' × '+fmtIn(F.fdp*12)+' CONT. CONCRETE FOOTING');
 // Sectioned block has face shells and bed joints. Keep the top
 // course partial when the local slab changes the stem height.
 rect(sx,foot,si,s.stemTop);
 for(let h=foot;h<s.stemTop-.005;h+=8/12){
  const z=Math.min(h+8/12,s.stemTop),shell=Math.min(.1,s.t/4);
  if(h>foot)line(sx,h,si,h,.009);
  if(z-h>.12)rect(sx+shell,h+.025,si-shell,z-.025,'white',.006)
 }
 note('stem',sx+s.t*.55,(foot+s.stemTop)/2,fmtIn(s.t*12)+' FOUNDATION BLOCK');
 if(F.type==='basement')concrete(si,-(F.bd||9.5)-.33,far,-(F.bd||9.5));
 if(slab){
  concrete(si,base-depth,far,base);continuation(far,base-depth,base);
  note('floor',far-.16,base-depth/2,fmtIn(depth*12)+' CONCRETE SLAB',true)
 }else{
  const sill=s.stemTop+.125,deck=base-.0625;
  rect(stud,s.stemTop,far,base);
  if(deck>sill+.1){
   lumber(stud,s.stemTop,back,sill);
   lumber(stud,sill,stud+.125,deck);
   rect(stud,deck,far,base,'white',.008);
   batt(stud+.125,sill,far,deck,false);
   note('mud-sill',stud+.16,sill-.0625,'SILL PLATE',true);
   note('rim',stud+.0625,(sill+deck)/2,'RIM JOIST');
   note('deck',back+.45,deck+.03,'SUBFLOOR',true)
  }
  continuation(far,s.stemTop,base);
  note('floor',back+.34,(s.stemTop+base)/2,fmtIn((base-s.stemTop)*12)+' FLOOR SYSTEM',true)
 }
 const cap=s.full?0:s.capH;
 if(s.vt){
  masonry(sx-s.vt,foot,sx-s.gap,s.vtop-cap,s.face==='stone'?.38:2.625/12);
  if(cap)rect(sx-s.vt-s.proj,s.vtop-cap,sx,s.vtop);
  note('veneer',sx-s.vt+.07,foot+(s.vtop-foot)*.68,s.face.toUpperCase()+' FOUNDATION VENEER')
 }
 // Intersect the actual deck facets at the representative station. This
 // also preserves a swept eave's changing slope in the section.
 const axis=q.ax?0:1,sign=q.o.x+q.o.y,pieces=[];
 for(const face of roofFaces(r).faces){
  const pl=plane3(...face);
  if(!pl||face.inner)continue;
  const cuts=[];
  for(let i=0;i<face.length;i++){
   const a=face[i],b=face[(i+1)%face.length],u=a[1-axis],v=b[1-axis];
   if((u>c.station)===(v>c.station))continue;
   cuts.push(edge+sign*(q.v-a[axis]-(b[axis]-a[axis])*(c.station-u)/(v-u)))
  }
  cuts.sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i+=2){
   const a=Math.max(edge,cuts[i-1]),b=Math.min(far,cuts[i]);
   if(b-a>.00001)pieces.push({a,b,m:-sign*(axis?pl.b:pl.a),z:pl.a*(axis?c.station:q.v)+pl.b*(axis?q.v:c.station)+pl.c})
  }
 }
 const facet=x=>pieces.find(p=>p.a<=x+.00001&&p.b>=x-.00001)||{m:q.m,z:q.z};
 const top=x=>{const p=facet(x);return p.z+p.m*(x-edge)};
 const raf=rafterDepth(r),low=x=>top(x)-TDECK-raf*Math.hypot(1,facet(x).m);
 const xs=[...new Set([edge,far,...pieces.flatMap(p=>[p.a,p.b])])].sort((a,b)=>a-b);
 const surface=xs.map(x=>[x,top(x)]),under=xs.map(x=>[x,top(x)-TDECK]);
 const pitchX=back+.55,pitch=facet(pitchX).m;
 if(pitch>0&&Math.abs(pitch-facet(pitchX-.72).m)<.001){
  const h=top(pitchX)+.18,u=pitchX-.72;
  mark('pitch','Roof pitch',path('M'+pt(pitchX,h)+'H'+u+'v'+(.72*pitch),.012)+
   text(pitchX-.36,h+.045,'12','middle')+text(u-.045,h-.36*pitch-font*.32,String(+(pitch*12).toFixed(2)),'end'))
 }
 const zMax=Math.max(...surface.map(p=>p[1]),plate,bearing);
 // Draw the wall layers in their assembly order, exterior at the left.
 let x=outer;
 const factor=w.t/ty.layers.reduce((n,l)=>n+Number(l.t),0);
 ty.layers.forEach((l,i)=>{
  const u=x+l.t*factor,z=base+(plate-base)*(.33+.34*(i+1)/ty.layers.length);
  const start=l.fn==='finish'&&s.vt?Math.max(base,s.vtop):base;
  const end=Math.min(x>=back-.0001?plate:Math.max(plate,bearing),top(x)-TDECK);
  if(l.fn==='structure'){
   rect(x,base,u,plate);
   lumber(x,base,u,base+.125);
   lumber(x,plate-.25,u,plate-.125);lumber(x,plate-.125,u,plate);
   batt(x,base+.125,u,plate-.25,true);
   if(bearing>plate+.001){
    const deck=c.subfloor??(bearing-.125);
    if(deck>plate){
     rect(x,plate,far,deck);
     lumber(x,plate,x+.125,deck);
     line(x+.125,deck-.0625,far,deck-.0625);
     continuation(far,plate,deck);
     if(c.subfloor!=null)note('floor-depth',back+.4,(deck+plate)/2,fmtIn((deck-plate)*12)+' FLOOR SYSTEM',true);
     note('offset',back+.4,c.subfloor==null?(deck+plate)/2:deck,fmtIn((bearing-plate)*12)+' BEARING OFFSET',true)
    }
    if(bearing>deck+.001){
     lumber(x,Math.max(deck,plate),u,bearing);
     const size=c.subfloor==null?'':fmtIn((bearing-deck)*12)+' ';
     note('bearing-plate',(x+u)/2,(Math.max(deck,plate)+bearing)/2,size+'BEARING PLATE',true)
    }
   }
  }else if(l.fn==='finish'&&['stone','brick'].includes(ty.finish.kind)){
   masonry(x,start,u,end,ty.finish.kind==='stone'?.38:2.625/12)
  }else if(l.fn==='finish'&&ty.finish.kind==='lap'){
   const step=Math.max(1,ty.finish.exp||5)/12;
   for(let h=start;h<end;h+=step)poly([[x,h],[u,h],[u,Math.min(h+step,end)],[x+(u-x)*.66,Math.min(h+step,end)]],'white',.007)
  }else if(u>x)rect(x,start,u,end,'white',.008);
  else line(x,start,x,end,.015);
  const label=(l.fn==='structure'||!l.t?'':fmtIn((u-x)*12)+' ')+(l.mat||l.fn).toUpperCase();
  note('layer-'+i,(x+u)/2,z,label,l.fn==='structure'||x>=back-.0001);
  if(l.fn==='structure')note('cavity',(x+u)/2,base+(plate-base)*.43,'CAVITY INSULATION',true);
  x=u
 });
 if(c.ceiling){
  line(inner,plate,far,plate,.014);
  line(inner,plate-.042,far,plate-.042);
  note('ceiling',far-.14,plate-.042,c.ceiling.toUpperCase()+' CEILING',true)
 }
 const tip=rafterTailCut(r,false,q.m,q.z-TDECK,raf*Math.hypot(1,q.m),o=>q.z-TDECK-q.m*o,Math.min(q.ov,ov))
  .map(([o,z])=>[edge-o,z]);
 const seatEnd=back+(q.seatExtra||0);
 const seat=tip.concat(xs.filter(x=>x>tip[tip.length-1][0]&&(x<stud||x>seatEnd)).map(x=>[x,low(x)]));
 if(edge<stud&&low(stud)<bearing&&low(seatEnd)>=bearing-.001){
  const stop=Math.min(seatEnd,stud+(bearing-low(stud))/Math.max(.001,facet(stud).m));
  seat.push([stud,low(stud)],[stud,bearing],[stop,bearing])
 }else seat.push([Math.max(edge,stud),low(Math.max(edge,stud))],[back,low(back)]);
 seat.sort((a,b)=>a[0]-b[0]);
 poly([...under,...seat.reverse()]);
 poly([...surface,...under.slice().reverse()],'#dedede',.016);
 continuation(far,low(far),top(far));
 if(c.ceiling&&bearing<=plate+.001&&low(far)>plate+.18){
  const height=Math.min(.54,low(far)-plate);
  let start=far;
  for(let i=1;i<=80;i++){
   const a=far-(far-back)*i/80;
   if(low(a)<plate+height)break;
   start=a
  }
  if(start<far-.1){
   batt(start,plate,far,plate+height,false);
   line(start,plate+height,far,plate+height);
   note('ceiling-batt',(start+far)/2,plate+height/2,'CEILING INSULATION',true)
  }
 }
 note('cover',edge+ov*.4,top(edge+ov*.4),({cedar:'CEDAR SHINGLES',asphalt:'ASPHALT SHINGLES',slate:'SLATE ROOFING',metal:'STANDING SEAM METAL'})[cover]||'ROOF COVERING');
 note('rafter',edge+ov*.6,top(edge+ov*.6)-TDECK-raf*.25,rafterSize(r).toUpperCase()+' RAFTER');
 note('plate',stud+.1,plate-.13,'DOUBLE TOP PLATE',true);
 note('sill',stud+.12,base+.06,'BOTTOM PLATE',true);
 if(ov>.05){
  const h=Math.max(top(edge),top(stud))+.33/scale;
  const extension=top(edge)+.045;
  const d=path(`M${pt(edge,extension)}V${-h-.08}M${pt(edge,h)}H${stud}M${pt(stud,h+.1)}V${-top(stud)-.045}M${pt(edge-.05,h-.05)}l.1 -.1M${pt(stud-.05,h-.05)}l.1 -.1`,.007);
  mark('overhang','Overhang',d+text((edge+stud)/2,h+font*.45,fmtF(ov),'middle'))
 }
 const levels=[[foot,'T.O. FOOTING'],[base,slab?'SLAB':'FIRST FLOOR'],[plate,'WALL PLATE']];
 if(Math.abs(bearing-plate)>.01)levels.push([bearing,'ROOF BEARING']);
 const dx=far+.24;
 // Separate interior and exterior leaders and reserve the datum labels.
 // Measure in font units so a smaller printed scale cannot clip a note.
 const measure=document.createElement('canvas').getContext('2d');
 measure.font='100px Arial';
 const width=t=>measure.measureText(t).width*font/100;
 let prev=bottom;
 for(const inside of [false,true]){
  const tx=inside?far+.43+.12/scale:left+.11/scale;
  const elbow=inside?far+.08:Math.min(-1.85,edge-.28);
  const space=(inside?right:elbow)-tx-.12/scale;
  let last=bottom-.12;
  for(const n of notes.filter(n=>n.inside===inside).sort((a,b)=>a.z-b.z)){
   const rows=[''];
   for(const word of n.label.split(' ')){
    const joined=(rows.at(-1)+' '+word).trim();
    if(rows.at(-1)&&width(joined)>space)rows.push(word);
    else rows[rows.length-1]=joined
   }
   const half=(rows.length-1)*font*.64;
   let h=Math.max(n.z,last+half+font*1.95);
   if(inside)for(const [z] of levels){
    // The datum baseline has a fixed model offset, while the text
    // height follows print scale. Reserve both for long bearing notes.
    const above=z+.065+font*1.8;
    if(h+half>z-font*.83&&h-half<above)h=above+half
   }
   last=h+half;prev=Math.max(prev,last);
   const start=inside?tx-font*.65:tx+Math.max(...rows.map(width))+font*.65;
   const run='M'+pt(start,h)+'H'+elbow+'L'+pt(n.x,n.z);
   // Break the witness locally at the crossing, keeping its origin
   // visible at the actual eave even under a tall dimension.
   let gap='';
   if(ov>.05&&(n.id==='cover'||n.id==='rafter')&&n.x>edge){
    const at=h+(n.z-h)*(edge-elbow)/(n.x-elbow);
    if(at>top(edge)+.09&&at<top(stud)+.24/scale)
     gap=path('M'+pt(edge,at-.028/scale)+'v'+(-.056/scale),.018,'none','style="stroke:white"')
   }
   const leader=gap+path(run,.005);
   const tip=`<circle cx="${n.x}" cy="${-n.z}" r=".018" fill="${ink}"/>`;
   mark(n.id,'Construction note',leader+tip+rows.map((t,j)=>text(tx,h+half-font*(.32+1.28*j),t)).join(''))
  }
 }
 for(const [z,label] of levels){
  const x=right-.16;
  const target=`<circle cx="${x}" cy="${-z}" r=".078" fill="white" stroke="#2257cb" stroke-width=".006"/><path d="M${pt(x,z)}v-.078a.078 .078 0 0 1 .078 .078Zm0 0v.078a.078 .078 0 0 1 -.078 -.078Z" fill="#2257cb"/>`;
  mark(label,'Level',path('M'+pt(inner,z)+'H'+x,.006,'none','stroke-dasharray=".34 .05 .08 .05"')+target+text(x-.14,z+.065,label,'end'))
 }
 for(const [a,b,id] of [[foot,base,'foundation'],[base,plate,'wall']]){
  if(b-a<font*5)continue;
  const mid=-(a+b)/2;
  mark(id+'-height','Height dimension',path(`M${pt(dx,a)}V${-b}M${pt(dx-.055,a-.055)}l.11 -.11M${pt(dx-.055,b-.055)}l.11 -.11`,.009)+
    `<g transform="translate(${dx} ${mid}) rotate(-90)">${text(0,.055,fmtF(b-a),'middle')}</g>`)
 }
 const hi=Math.max(zMax,prev+font,top(pitchX)+.2+font)+.28,lo=bottom-.27;
 return {g:g.join(''),raw:marks.join(''),ends,box:{x0:left,x1:right,y0:-hi,y1:-lo}}
}
