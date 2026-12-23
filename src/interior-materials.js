function createInteriorMaterials({
 FLOOR_FIN,polished
}){
const tileLayouts={
 square:{stack:'Grid',running:'Running bond',diamond:'Diagonal',check:'Checkerboard'},
 rectangle:{stack:'Stacked',vertical:'Vertical stack',running:'Running bond',herring:'Herringbone',basket:'Basketweave',check:'Checkerboard'},
 round:{running:'Staggered',stack:'Grid'},
 hex:{stack:'Honeycomb',check:'Alternating rows'}
};
const tileSizes={round:['0.75','1','1.5','2'],square:['2','4','6','8','12','24'],rectangle:['2x6','3x6','3x8','4x12','6x9','6x12','12x24'],hex:['2','4','6','8']};
const tileLooks={
 limestone:['rectangle','6x9','running'],pearl:['square','4','stack'],mosaic:['square','2','stack'],
 seaGlass:['square','4','stack'],linen:['rectangle','3x8','running'],cabana:['square','12','check'],
 tile:['rectangle','12x24','stack'],marble:['square','12','stack'],checker:['square','12','check'],slate:['rectangle','12x24','stack']
};
function tileRecipe(key,overrides){
 const [shape,size,pattern]=tileLooks[key]||tileLooks.pearl;
 const d={shape,size,pattern,color:FLOOR_FIN[key]?.[0]||'#f1eadc',second:key==='checker'?'#2b2c2e':'#9c8975',
  grout:key==='limestone'?'#dfd7ca':key==='seaGlass'?'#d1d3c9':'#c2b9ac',...overrides};
 if(!Object.hasOwn(tileSizes,d.shape))d.shape=shape;
 if(!tileSizes[d.shape].includes(d.size))d.size=d.shape==='round'?'1':d.shape==='rectangle'?'4x12':'4';
 if(!Object.hasOwn(tileLayouts[d.shape],d.pattern))d.pattern='stack';
 if(['3x8','6x9'].includes(d.size)&&['herring','basket'].includes(d.pattern))d.size=d.size==='6x9'?'6x12':'3x6';
 return d
}
// The repeat is an integral number of pattern units, measured in inches.
// Wrap edge pieces with the same seeded shading on both sides of the seam.
// A repeatable mineral texture shared by all stone colors. Wrapping the
// noise at each scale keeps the edges of the repeating canvas continuous.
let stone;
function limestoneGrain(){
 if(stone)return stone;
 stone=document.createElement('canvas');stone.width=stone.height=768;
 const ctx=stone.getContext('2d'),img=ctx.createImageData(768,768);
 let seed=931;
 const random=()=>((seed=seed*16807%2147483647)/2147483647)-.5;
 const noise=new Float32Array(768*768);
 for(const n of [12,24,48,96,192,384,768]){
  const grid=Float32Array.from({length:n*n},random);
  for(let y=0;y<768;y++){
   const v=y*n/768,j=Math.floor(v),fy=v-j,r0=j*n,r1=((j+1)%n)*n;
   for(let x=0;x<768;x++){
    const u=x*n/768,i=Math.floor(u),fx=u-i,k=(i+1)%n;
    noise[y*768+x]+=(grid[r0+i]*(1-fx)+grid[r0+k]*fx)*(1-fy)+(grid[r1+i]*(1-fx)+grid[r1+k]*fx)*fy
   }
  }
 }
 for(let i=0;i<noise.length;i++){
  const v=128+noise[i]*23+(random()<-.484?-53:0);
  img.data.set([v,v,v,255],4*i)
 }
 ctx.putImageData(img,0,0);
 return stone
}
function paintTile(cv,d,limestone){
 const [a,b=a]=d.size.split('x').map(Number),pat=d.pattern,hex=d.shape==='hex',round=d.shape==='round';
 const w=pat==='vertical'?a:b,h=pat==='vertical'?b:a;
 const interlock=pat==='herring'||pat==='basket',diag=pat==='diamond';
 const step=hex||(round&&pat==='running')?a*Math.sqrt(3)/2:diag?a/Math.SQRT2:h;
 const pitch=diag?step:w;
 const unit=round?9:24;
 const nx=2*Math.max(1,Math.round(unit/pitch)),ny=interlock?nx:2*Math.max(1,Math.round(unit/step));
 const W=pitch*nx,H=step*ny;
 const c=cv.getContext('2d');c.setTransform(cv.width/W,0,0,cv.height/H,0,0);
 c.fillStyle=d.grout;c.fillRect(0,0,W,H);
 let seed=17;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 function piece(x,y,l,t,alt=false){
  const state=seed;
  for(const dx of x+l>W+.0001?[0,-W]:[0])for(const dy of y+t>H+.0001?[0,-H]:[0]){
   seed=state;
   c.save();c.translate(x+dx+l/2,y+dy+t/2);c.beginPath();
   if(round)c.arc(0,0,(a-.09)/2,0,2*Math.PI);
   else if(hex||diag){
    const sides=hex?6:4,r=hex?(a-.125)/Math.sqrt(3):(a-.125)/Math.SQRT2;
    for(let i=0;i<sides;i++)c.lineTo(Math.sin(i*2*Math.PI/sides)*r,Math.cos(i*2*Math.PI/sides)*r);
    c.closePath()
   }else if(limestone){
    const x=l/2-.115,y=t/2-.115;
    // Chip the perimeter gently, leaving softened corners.
    for(const [a,b,u,v] of [[-x,-y,x,-y],[x,-y,x,y],[x,y,-x,y],[-x,y,-x,-y]]){
     const len=Math.hypot(u-a,v-b),n=Math.ceil(len*3);
     for(let j=0;j<=n;j++){
      const k=.18/len+(1-.36/len)*j/n;
      c.lineTo(a+(u-a)*k+(rnd()-.5)*.108,b+(v-b)*k+(rnd()-.5)*.108)
     }
    }
    c.closePath()
   }else c.rect(-l/2+.0625,-t/2+.0625,l-.125,t-.125);
   c.fillStyle=alt?d.second:d.color;c.fill();c.clip();
   c.fillStyle='rgba(61,46,26,'+rnd()*.082+')';c.fillRect(-l/2,-t/2,l,t);
   if(limestone){
    const tint=rnd();
    c.fillStyle=tint<.5?'rgba(40,32,26,'+(.5-tint)*.55+')':'rgba(255,250,242,'+(tint-.5)*.42+')';
    c.fillRect(-l/2,-t/2,l,t)
   }
   for(let i=0;i<(round?0:7);i++){
    const x=(rnd()-.5)*l,y=(rnd()-.5)*t,r=.6+rnd()*Math.min(l,t)*.75,g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,i%3?'rgba(255,255,255,.12)':'rgba(80,62,49,.045)');g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
   }
   c.strokeStyle='rgba(255,255,255,.36)';c.lineWidth=round?.035:limestone?.15:.09;c.stroke();c.restore()
  }
 }
 if(pat==='herring'){
  const ratio=b/a,n=nx*ratio;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const s=(i+j)%(2*ratio);
   if(s===0)piece(i*a,j*a,b,a);
   if(s===ratio)piece(i*a,j*a,a,b)
  }
 }else for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  if(pat==='basket'){
   for(let k=0;k<b;k+=a)if((i+j)%2)piece(i*b+k,j*b,a,b);else piece(i*b,j*b+k,b,a)
  }else if(diag){if((i+j)%2===0)piece(i*pitch,j*step,pitch*2,step*2)}
  else piece((i+((hex||pat==='running')&&j%2?.5:0))*w,j*step,w,hex?2*a/Math.sqrt(3):h,pat==='check'&&!!((hex?j:i+j)%2))
 }
 if(limestone){
  c.save();c.resetTransform();c.globalCompositeOperation='overlay';
  c.drawImage(limestoneGrain(),0,0,cv.width,cv.height);c.restore()
 }
 return [W,H]
}
const tileMaterials=new WeakMap();
function tileMaterial(owner,field,key,design){
 let slots=tileMaterials.get(owner);
 if(!slots)tileMaterials.set(owner,slots={});
 const d=tileRecipe(key,design),sig=key+JSON.stringify(d);
 let mat=slots[field];
 if(mat?.userData.tileSignature===sig)return mat;
 if(!mat){
  const cv=document.createElement('canvas');cv.width=cv.height=768;
  const tex=new THREE.CanvasTexture(cv);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;tex.colorSpace=THREE.SRGBColorSpace;
  mat=slots[field]=polished(new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.006,side:THREE.DoubleSide}),.2)
 }
 const [w,h]=paintTile(mat.map.image,d,key==='limestone');
 mat.roughness=key==='limestone'||key==='slate'?.43:['mosaic','cabana'].includes(key)?.31:.18;
 mat.map.repeat.set(12/w,12/h);mat.map.needsUpdate=true;mat.userData.tileSignature=sig;
 return mat
}
// Wrap each board's grain and staggered end joint together across the tile.
function oakBoards(c,W,H,rnd,cabinet=false){
 const image=c.createImageData(W,H),data=image.data,pw=64;
 for(let x=0;x<W;x+=pw){
  let start=Math.floor(rnd()*H),remaining=H;
  for(let count=cabinet?1:2+(rnd()<.45?1:0);count;count--){
   const len=count===1?remaining:Math.round(remaining/count+(rnd()-.5)*210);
   const shade=(rnd()-.5)*17,tint=(rnd()-.5)*6,phase=rnd()*6.28,kx=12+rnd()*40,ky=len*rnd(),knot=rnd()<.32;
   const crown=rnd()<.55,center=rnd()*pw,drift=rnd()*10-5;
   for(let j=0;j<len;j++){
    const row=((start+j)%H)*W+x,v=j/len,dy=(j-ky)*.46;
    const wave=drift*v+2*Math.sin(j*.011+phase)+.43*Math.sin(j*.049+phase);
    for(let i=0;i<pw;i++){
     const dx=i-kx,r2=dx*dx+dy*dy,u=i+wave+(knot?dx*55/(r2+16):0);
     const ring=crown?Math.sqrt((u-center)**2+18+v*470):u;
     const band=Math.sin(1.24*ring+.8*Math.sin(.67*u+phase)+.15*Math.sin(j*.07));
     const grain=band*3-24*Math.max(0,band-.62)+2*Math.sin(2.9*u+phase)+3*Math.sin(.26*ring);
     const figure=cabinet?grain*1.85+5*Math.sin(.43*ring+phase):grain;
     const tone=shade+figure+(rnd()-.5)*11-(knot?58/(1+r2*.12):0)-(cabinet?0:i===0||j===0?23:i===1||j===1?-6:0);
     const a=4*(row+i);
     data[a]=222+tone;data[a+1]=204+tone+tint*.45;data[a+2]=186+tone+tint;data[a+3]=255
    }
   }
   start+=len;remaining-=len
  }
 }
 c.putImageData(image,0,0)
}

return {
 tileLayouts,tileSizes,tileLooks,tileRecipe,tileMaterials,tileMaterial,oakBoards
}
}
