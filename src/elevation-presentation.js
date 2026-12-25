// The illustration uses the same visible edges and depth-tested faces as the
// working elevation. Paper, landscaping and caption live only on this canvas.
const ElevationPresentation=(()=>{
 const WALL=1,GLASS=2,METAL=3,DOOR=4,SHUTTER=5,OPENING=6,STEP=7,ROOF=8;
 function finish(mesh,m,normalY){
  const mat=mesh.userData.base||mesh.material;
  // Encode projected exposure for a 5-inch shingle course with the finish.
  // Keep the fascia and the edges of roof slabs clear of shingle marks.
  if(mesh.userData.roofSkin){
   if(Math.abs(normalY)<.01)return WALL;
   if(mesh.userData.metalRoof)return METAL;
   return ROOF+Math.round(100*Math.sqrt(Math.max(0,1-normalY*normalY)))
  }
  if(mesh.userData.roofFolds)return METAL;
  if(mat===m.glass)return GLASS;
  if(mat===m.door||mesh.userData.tag?.kind==='light')return DOOR;
  if(mat===m.shutter)return SHUTTER;
  // Dormer windows have a separate tag, but their bars need the same
  // light edge against the glass as a window in a wall.
  if(mat===m.grille||mesh.userData.tag?.kind==='opening')return OPENING;
  if(mesh.userData.tag?.kind==='pstep')return STEP;
  return WALL
 }
 // Repeatable strokes. Reopening a view or changing the caption never moves a tree.
 function random(seed){
  return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}
 }
 function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c
 }
 function paper(ctx,w,h){
  const rnd=random(7703),c=canvas(256,256),p=c.getContext('2d'),im=p.createImageData(256,256);
  for(let i=0;i<im.data.length;i+=4){
   const n=115*rnd()+115*rnd()+20;
   im.data[i]=im.data[i+1]=im.data[i+2]=n;im.data[i+3]=255
  }
  p.putImageData(im,0,0);
  ctx.save();
  ctx.fillStyle='#fffdf7';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='multiply';
  for(const [size,amount] of [[14,.026],[63,.02],[256,.018],[w,.032]]){
   ctx.globalAlpha=amount;
   if(size<=256)ctx.drawImage(c,0,0,size,size,0,0,w,h);
   else {ctx.fillStyle=ctx.createPattern(c,'repeat');ctx.fillRect(0,0,w,h)}
  }
  ctx.restore()
 }
 function noise(k){
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  return (Math.imul(k^(k>>>16),0x45d9f3b)>>>0)/4294967296
 }
 function facade({surface,shade,W,H,scale},shadows){
  const c=canvas(W,H),ctx=c.getContext('2d'),im=ctx.createImageData(W,H),px=im.data;
  const rand=random(321),pitch=Math.max(9,scale*.62);
  // Broken pencil courses with individual shakes and irregular staggered joints.
  for(let y=0;y<H;y++){
   for(let x=0;x<W;x++){
    const i=y*W+x,f=surface[i];if(!f)continue;
    const grain=rand()+rand()-1,shadow=shadows?shade[i]/9:0;
    let value=255;
    if(f>=ROOF){
     const course=Math.max(4,scale*.42*(f-ROOF)/100);
     const row=Math.floor(y/course),dy=y-row*course;
     const u=x/pitch+noise(row*413),cell=Math.floor(u),key=row*3571+cell;
     const dist=u-cell-(.2+noise(key+256)*.6);
     const tone=noise(dist<0?key:key+1)-.5;
     const seam=Math.abs(dist)*pitch<.83+grain*.63;
     value=158+tone*68+grain*71+22*dy/course+12*Math.sin(x*.57+row);
     if(dy<1.45+grain*.9)value-=73;
     if(seam)value-=43
    }else if(f===METAL)value=196+grain*28;
    else if(f===GLASS)value=30+grain*15+5*Math.sin(x*.13-y*.08);
    else if(f===SHUTTER)value=222+grain*16;
    else if(f===DOOR)value=121+grain*24;
    // Let the narrow muntins read light even when the print is reduced.
    if(f===GLASS&&(surface[i-1]===OPENING||surface[i+1]===OPENING||surface[i-W]===OPENING||surface[i+W]===OPENING))value=155;
    if(shadow)value*=1-shadow*(.26+.06*grain+((x+y)%5===0?.11:0));
    const j=i*4;
    px[j]=value;px[j+1]=value-.7;px[j+2]=value-2;px[j+3]=255
   }
  }
  ctx.putImageData(im,0,0);
  return c
 }
 // Suggest brick in small groups. Sample both bed and head joints from the
 // same field in elevation feet so a patch continues across wall splits.
 function brickInk(ctx,lines,box,unit){
  if(!lines.length)return;
  function wash(x,y){
   const i=Math.floor(x),j=Math.floor(y),k=i+j*3571;
   const u=x-i,v=y-j;
   return (1-v)*((1-u)*noise(k)+u*noise(k+1))+v*((1-u)*noise(k+3571)+u*noise(k+3572))
  }
  const pens=Array.from({length:6},()=>new Path2D());
  for(let i=0;i<lines.length;i+=4){
   const x=lines[i],y=lines[i+1],dx=lines[i+2]-x,dy=lines[i+3]-y;
   // Break long bed joints into short strokes that fade with nearby head joints.
   const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)*4));
   for(let j=0;j<n;j++){
    const u=x+dx*(j+.5)/n,v=y+dy*(j+.5)/n;
    const ink=.72*wash(u/2.55,v/1.22)+.28*wash(u/.94+31,v/.51);
    if(ink<.585)continue;
    const pen=pens[Math.min(pens.length-1,Math.floor((ink-.585)*25))];
    pen.moveTo((x+dx*j/n-box.u0)*unit,(box.v1-y-dy*j/n)*unit);
    pen.lineTo((x+dx*(j+1)/n-box.u0)*unit,(box.v1-y-dy*(j+1)/n)*unit)
   }
  }
  ctx.lineWidth=.66;ctx.strokeStyle='#302825';
  pens.forEach((pen,i)=>{ctx.globalAlpha=.093*(i+1);ctx.stroke(pen)})
 }
 function trace(ctx,{lines,box},unit){
  const rnd=random(737);
  ctx.lineCap='round';ctx.lineJoin='round';
  brickInk(ctx,lines.brick,box,unit);
  for(const [weight,width,opacity] of [[1,.63,.47],[2,.84,.71],[3,1.75,.92]]){
   const a=lines[weight];
   ctx.lineWidth=width;ctx.strokeStyle='#242021';ctx.globalAlpha=opacity;
   ctx.beginPath();
   for(let i=0;i<a.length;i+=4){
    const x=(a[i]-box.u0)*unit,y=(box.v1-a[i+1])*unit;
    const X=(a[i+2]-box.u0)*unit,Y=(box.v1-a[i+3])*unit;
    const d=Math.hypot(X-x,Y-y);
    if(d<.35)continue;
    const extra=weight>1&&d>22?(rnd()**3)*3.3/d:0;
    ctx.moveTo(x+(x-X)*extra,y+(y-Y)*extra);
    const count=Math.ceil(d/26);
    for(let j=1;j<count;j++){
     const t=j/count;
     ctx.lineTo(x+(X-x)*t+(rnd()-.5)*.65,y+(Y-y)*t+(rnd()-.5)*.65)
    }
    ctx.lineTo(X+(X-x)*extra,Y+(Y-y)*extra)
   }
   ctx.stroke()
  }
  ctx.globalAlpha=1
 }
 // A few branching pen strokes and clusters of stipple leave the sky mostly open.
 function tree(ctx,x,y,height,radius,seed,ornamental=false){
  const rnd=random(seed),jitter=n=>(rnd()-.5)*n;
  ctx.save();
  ctx.translate(x,y);
  const crown=-height+radius,tilt=jitter(radius*.27),fork=crown+radius*(ornamental?.17:.27+jitter(.32));
  ctx.strokeStyle=ctx.fillStyle='#282126';
  ctx.lineCap='round';ctx.lineJoin='round';
  function stroke(points,width,alpha){
   ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.beginPath();
   for(const p of points)ctx.lineTo(...p);
   ctx.stroke()
  }
  function spray(x,y,n){
   for(let i=0;i<n;i++){
    const u=x+jitter(radius*.18),v=y+jitter(radius*.13);
    ctx.globalAlpha=.38+rnd()*.53;
    ctx.beginPath();ctx.ellipse(u,v,.61+rnd()*1.11,.51+rnd()*.65,jitter(3),0,Math.PI*2);ctx.fill();
    if(i%4===0)stroke([[u,v],[u+jitter(6),v+jitter(8)]],.66,.56)
   }
  }
  const wide=Math.min(7,height*.008),trunk=[[0,0],[tilt*.27+jitter(6),fork*.42],[tilt*.86,fork*.82],[tilt,fork]];
  for(const side of [-1,1])stroke(trunk.map(([u,v],i)=>[u+side*wide*(1-i*.19),v]),1.34,.76);
  stroke(trunk.map(([u,v])=>[u+jitter(wide),v]),.65,.39);
  stroke([[-wide*4,2],[0,-1],[wide*3,1]],1,.7);
  function bough(ax,ay,bx,by,thickness,depth){
   const l=Math.hypot(bx-ax,by-ay),nx=(by-ay)/l,ny=(ax-bx)/l;
   const bend=jitter(l*.18),mx=ax+(bx-ax)*.55+bend*nx,my=ay+(by-ay)*.55+bend*ny;
   const path=[[ax,ay],[mx,my],[bx,by]];
   stroke(path,thickness,.67);
   if(thickness>1)stroke(path.map(([u,v],i)=>[u+nx*(2-i)*1.15,v+ny*(2-i)*1.15]),.68,.61);
   if(!depth){spray(bx,by,5+Math.floor(rnd()*13));return}
   const a=Math.atan2(by-ay,bx-ax);
   for(const side of [-1,1]){
    const t=a+side*(.37+rnd()*.7),len=l*(.26+rnd()*.29);
    const u=side===1?bx:mx,v=side===1?by:my;
    bough(u,v,u+Math.cos(t)*len,v+Math.sin(t)*len,thickness*.72,depth-1)
   }
   if(rnd()>.21)spray(bx,by,12)
  }
  const count=ornamental?8:4+seed%3;
  for(let i=0;i<count;i++){
   const t=-3.04+i*2.92/(count-1)+jitter(.4),r=radius*(.67+rnd()*.28);
   const start=i===count-1?fork:fork+(ornamental?(i%2)*radius*.15:rnd()*radius*.23);
   bough(tilt,start,tilt+r*Math.cos(t),crown+r*Math.sin(t),ornamental?1:1.48,2)
  }
  for(let i=0;i<4;i++){
   const side=rnd()<.5?-1:1,v=rnd()*.35+.44;
   bough(tilt*v,fork*v,tilt*v+side*radius*.12,fork*v-radius*.13,.66,1)
  }
  if(ornamental){
   for(let i=0;i<78;i++){
    const a=i*.081;
    const p=t=>[tilt+Math.cos(t)*(radius+jitter(3)),crown+Math.sin(t)*(radius+jitter(3))];
    if(rnd()>.22)stroke([p(a),p(a+.08)],.74,.49);
    if(rnd()>.46)spray(...p(a),7)
   }
  }
  ctx.restore()
 }
 function shrub(ctx,x,y,r,rand){
  ctx.save();ctx.translate(x,y);ctx.scale(r/30,r/30);
  const path=new Path2D();
  path.moveTo(-27,0);
  for(let i=0;i<=48;i++){
   const t=-3.64+i*4.14/48,k=27+rand()*4;
   path.lineTo(Math.cos(t)*k,Math.sin(t)*k*1.24-14)
  }
  path.closePath();
  const wash=ctx.createLinearGradient(-22,-46,9,-3);
  wash.addColorStop(0,'#bbb5a9');wash.addColorStop(.48,'#615d58');wash.addColorStop(1,'#241f21');
  ctx.fillStyle=wash;ctx.fill(path);ctx.lineWidth=2;ctx.strokeStyle='#272223';ctx.stroke(path);
  ctx.clip(path);
  for(let i=0;i<480;i++){
   const u=rand()*63-32,v=-rand()*54;
   ctx.strokeStyle=u+v<-39&&rand()>.48?'#fcf7ef':'#181514';
   ctx.globalAlpha=.22+rand()*.67;ctx.lineWidth=.45+rand()*1.8;
   ctx.beginPath();ctx.moveTo(u,v);ctx.quadraticCurveTo(u+rand()*8,v-4,u+rand()*9,v-rand()*13);ctx.stroke()
  }
  ctx.restore()
 }
 function garden(ctx,w,h,{W,H,surface},seed){
  const rnd=random(seed);
  const r=Math.min(34,h*.066,w*.025);
  // Leave access to doors and steps. Place small groups below opaque wall
  // runs, testing the full footprint near grade before planting each one.
  function clear(x){
   for(let u=x-r*1.25;u<x+r*1.25;u+=2){
    if(u<0||u>=w)continue;
    for(let v=.17;v<2.14;v+=.27){
     const f=surface[Math.floor(H*(1-v*r/h))*W+Math.floor(u/w*W)];
     if(f===GLASS||f===DOOR||f===STEP||!f||v<.91&&f===OPENING)return false
    }
   }
   return true
  }
  for(const [anchor,sign,n] of [[0,1,4],[.32,-1,3],[.698,1,3],[1,-1,4]]){
   const start=w*anchor;
   for(let i=0;i<n;i++){
    const x=start+sign*r*(i*1.35-.24);
    if(clear(x))shrub(ctx,x,1+rnd()*3,r*(.66+rnd()*.48),rnd)
   }
  }
 }
 function illustrate(data,landscape,shadows){
  const {box,ink}=data;
  const width=2100,u=box.u1-box.u0,v=box.v1-box.v0;
  const unit=Math.min(1690/u,1420/v),w=u*unit,h=v*unit;
  const height=Math.round(Math.max(landscape?1200:880,h*(landscape?1.47:1.22)+190));
  const x=(width-w)/2,base=Math.round(landscape?height-180:(height+h)/2-27);
  const out=canvas(width*2,height*2),ctx=out.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);
  ctx.save();ctx.scale(2,2);
  ctx.save();
  ctx.translate(x,base);
  if(landscape){
   ctx.save();
   ctx.beginPath();ctx.rect(-x+78,-base+69,width-156,base-68);ctx.clip();
   const r=Math.min(w*.24,(base-h)*.67);
   tree(ctx,w*.113,0,base+r*.42,r*1.13,275);
   tree(ctx,w*.646,0,base+r*.1,r*.91,421);
   ctx.restore()
  }
  ctx.save();
  ctx.translate(0,-h);
  ctx.drawImage(facade(ink,shadows),0,0,ink.W*unit/ink.scale,ink.H*unit/ink.scale);
  trace(ctx,data,unit);
  ctx.restore();
  const rand=random(735);
  ctx.strokeStyle='#302924';ctx.lineCap='round';
  for(let i=0;i<165;i++){
   const px=rand()*(w+190)-95,dy=rand()**3*6;
   ctx.globalAlpha=rand()*.42;ctx.lineWidth=.45+rand()*.86;
   ctx.beginPath();ctx.moveTo(px,dy);ctx.lineTo(px+rand()*88,dy+rand()-.49);ctx.stroke()
  }
  ctx.globalAlpha=.9;ctx.lineWidth=1.43;
  ctx.beginPath();ctx.moveTo(-18,0);ctx.lineTo(w+19,0);ctx.stroke();ctx.globalAlpha=1;
  if(landscape){
   garden(ctx,w,h,ink,121);
   const r=Math.min(h*.28,135,w*.13);
   tree(ctx,w-r*.4,31,r*3.56,r*1.14,567,true);
   tree(ctx,-39,14,r*2.41,r*.8,345,true)
  }
  ctx.restore();
  ctx.restore();
  ctx.globalCompositeOperation='multiply';paper(ctx,out.width,out.height);
  // Keep a clean strip of the print. Typesetting a new caption doesn't have
  // to redraw the building, sample its material map or rerun the projection.
  const baseline=Math.round(2*(base+Math.min(110,(height-base)*.66)));
  const strip=canvas(out.width,96);
  strip.getContext('2d').drawImage(out,0,60-baseline);
  function letter(text){
   ctx.globalCompositeOperation='source-over';ctx.drawImage(strip,0,baseline-60);
   ctx.font='46px Georgia, serif';ctx.letterSpacing='12px';ctx.textAlign='center';
   ctx.fillStyle='#38312d';ctx.fillText(text.trim().toUpperCase(),out.width/2,baseline,out.width*.8)
  }
  return {out,letter}
 }
 function present(start,capture,save){
  const d=document.createElement('dialog');
  d.className='ink-preview';d.setAttribute('aria-label','Elevation presentation');
  const icon=path=>'<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  d.innerHTML=`<header>
   <strong>Pen &amp; ink</strong>
   <select aria-label="Elevation">
    <option value="front">Front elevation</option><option value="right">Right elevation</option>
    <option value="rear">Rear elevation</option><option value="left">Left elevation</option>
   </select>
   <label class="view-toggle">Landscape<input name="landscape" type="checkbox" role="switch" checked></label>
   <label class="view-toggle">Shadows<input name="shadows" type="checkbox" role="switch" checked></label>
   <input type="text" aria-label="Caption" maxlength="80" placeholder="Add caption">
   <button class="btn fit" title="Fit drawing" aria-label="Fit drawing">${icon('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')}</button>
   <button class="btn dark export" disabled>${icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')}Export PNG</button>
   <button class="btn icon close" title="Close" aria-label="Close">${icon('M5 5l14 14M19 5 5 19')}</button>
  </header><div class="ink-stage"><span role="status"></span></div>`;
  document.body.append(d);
  const find=s=>d.querySelector(s),preview=find('.ink-stage'),status=find('[role=status]'),side=find('select');
  const landscape=find('[name=landscape]'),shadows=find('[name=shadows]'),caption=find('[type=text]'),download=find('.export');
  const cache=new Map();
  let sheet,letter,pan,zoom,dx,dy,timer,refine,renderWidth,saving=false;
  const screen=canvas(1,1);
  // Downsample before display so thin ink lines don't vanish on low-DPI
  // screens. Pan and wheel gestures move the existing bitmap immediately.
  function sample(){
   if(!sheet)return;
   const ratio=Math.min(1,screen.getBoundingClientRect().width*devicePixelRatio/sheet.width);
   screen.width=Math.max(1,Math.round(sheet.width*ratio));
   screen.height=Math.max(1,Math.round(sheet.height*ratio));
   // Some GPUs use only four source pixels per sample. Halve in stages
   // before the final resize to keep the fine mortar joints continuous.
   let source=sheet;
   while(source.width>screen.width*2){
    const half=canvas(Math.round(source.width/2),Math.round(source.height/2));
    half.getContext('2d').drawImage(source,0,0,half.width,half.height);
    source=half
   }
   const ctx=screen.getContext('2d');
   ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,screen.width,screen.height)
  }
  function position(){
   if(!sheet)return;
   const fit=Math.max(.01,Math.min((preview.clientWidth-32)/sheet.width,(preview.clientHeight-32)/sheet.height));
   const w=sheet.width*fit*zoom,h=sheet.height*fit*zoom;
   const limit=(n,max)=>Math.max(-max,Math.min(n,max));
   dx=limit(dx,w*.5);dy=limit(dy,h*.5);
   if(renderWidth!==w){
    renderWidth=w;
    clearTimeout(refine);refine=setTimeout(sample,115)
   }
   Object.assign(screen.style,{width:w+'px',height:h+'px',transform:'translate('+dx+'px,'+dy+'px)'})
  }
  function fit(){zoom=1;dx=dy=0;position()}
  function paint(reset){
   const data=cache.get(side.value);
   if(!data)return;
   ({out:sheet,letter}=illustrate(data,landscape.checked,shadows.checked));
   letter(caption.value);
   screen.setAttribute('role','img');
   screen.setAttribute('aria-label',side.selectedOptions[0].text+' in pen and ink');
   preview.append(screen);
   if(reset)fit();else position();
   clearTimeout(refine);sample();
   status.textContent='';
   download.disabled=saving;download.title='Export full drawing · '+sheet.width+' × '+sheet.height+' px'
  }
  function load(){
   clearTimeout(timer);clearTimeout(refine);
   screen.remove();letter=sheet=null;download.disabled=true;
   status.textContent='Drawing '+side.selectedOptions[0].text.toLowerCase()+'…';
   timer=setTimeout(()=>{
    try{
     const key=side.value;
     if(!cache.has(key)){
      const data=capture(key);
      if(!data?.ink){status.textContent='Draw walls to preview this elevation.';return}
      cache.set(key,data)
     }
     paint(true)
    }catch(error){console.error(error);status.textContent='Could not draw this elevation.'}
   },35)
  }
  side.value=start;side.onchange=load;
  landscape.onchange=()=>paint(true);shadows.onchange=()=>paint(false);
  caption.oninput=()=>{if(sheet){letter(caption.value);sample()}};
  download.onclick=async()=>{
   if(!sheet||saving)return;
   const key=side.value;
   saving=download.disabled=true;
   try{
    const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
    if(!blob)throw Error('PNG encoding failed');
    await save(key,blob)
   }catch(error){console.error(error);status.textContent='Could not save the PNG.'}
   finally{saving=false;download.disabled=!sheet}
  };
  preview.onwheel=e=>{
   e.preventDefault();if(!sheet)return;
   const r=preview.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
   const next=Math.max(.5,Math.min(6,zoom*Math.exp(-e.deltaY*.0018)));
   dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;zoom=next;position()
  };
  preview.onpointerdown=e=>{
   if(!sheet)return;
   preview.setPointerCapture(e.pointerId);pan={x:e.clientX-dx,y:e.clientY-dy}
  };
  preview.onpointermove=e=>{if(pan){dx=e.clientX-pan.x;dy=e.clientY-pan.y;position()}};
  preview.onlostpointercapture=()=>{pan=null};
  preview.ondblclick=find('.fit').onclick=fit;
  find('.close').onclick=()=>d.close();
  const ro=new ResizeObserver(position);
  ro.observe(preview);
  d.onkeydown=e=>e.stopPropagation();
  d.onclose=()=>{
   clearTimeout(timer);clearTimeout(refine);ro.disconnect();cache.clear();
   sheet=letter=null;d.remove()
  };
  d.showModal();load()
 }
 return {finish,present}
})();
