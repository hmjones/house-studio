function createOpeningGeometry({
  M,m,elev,add,exPreview,exPreviewCleanup,MAT,mmat,mmatC,shadeHex,mortarColor,
  W,isExtW,TRIM,MILLWORK,openingRoom,openingTrim,openingBottom,casingSet,masonryHead,masonrySill,
  doorJambWidth,garageFinish,garageInset,garageLayout,dType,leafLayout,doorCasingInset,exteriorCasingWidth,DSTY,
  clipPoly,parea,shutterInset,passageGeo,recGeo,recH,unitHs,shutFit,shutterOutline,shutOne,
  unitsOf,lites,windowFrameCenter,frameHalfDepth,jambStock,windowCasingInset,windowInterior
}){
 const garageParts=(a,b,h,box,shp,T,o,MS)=>{
  const trim=m.extTrim,J=doorJambWidth,W=b-a-2*J,H=h-J-.025,face=T/2,depth=.15;
  // Give shallow recesses their own surface in Lines, even when all the paint matches.
  const finish=garageFinish(o).value;
  const painted=(part,shade=1)=>{
   const key='garage|'+part+'|'+(m===MAT.color?finish.color:'');
   if(!m[key]){
    const mat=m[key]=trim.clone();mat.userData.fk='garage|'+part;
    if(m===MAT.color){
     mat.color.set(finish.color).multiplyScalar(shade);
     if(exPreview?.value?.custom)exPreviewCleanup.push(()=>{mat.dispose();delete m[key]})
    }
   }
   return m[key]
  };
  const facePaint=painted('face'),panelPaint=painted('panel',.91),band=m===MAT.color?trim:painted('band');
  // Masonry returns into the opening. Keep the jamb and the door behind it.
  const inset=garageInset(T,MS?.ty),center=face-inset-depth/2;
  const jamb=MS?T-inset:T,offset=MS?-inset/2:0;
  box(a,a+J,0,h,trim,jamb,offset,true);box(b-J,b,0,h,trim,jamb,offset,true);
  box(a+J,b-J,h-J,h,trim,jamb,offset,true);
  if(MS)masonryHead(a,b,h,box,face,MS);
  else{
   for(const x of [a+J-.36,b-J])box(x,x+.36,0,h-J,trim,.085,face+.0425,true);
   let z=h-J;
   for(const [ear,rise,projection,paint] of [[.46,.29,.11,band],[.52,.24,.16,trim],[.56,.055,.205,band],[.6,.055,.265,trim]]){
    box(a-ear,b+ear,z,z+rise,paint,projection,face+projection/2,true);z+=rise
   }
  }
  const rect=(x0,x1,z0,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>new THREE.Vector2(x,z+.025+openingBottom(o)));
  const frames=[],parts=garageLayout(W,H),gap=.005;
  for(const p of parts){
   const frame=new THREE.Shape(rect(p.x0+gap,p.x1-gap,p.z0+gap,p.z1-gap));
   for(const hole of p.holes){
    frame.holes.push(new THREE.Path(rect(...hole)));
    const [x0,x1,z0,z1]=hole;
    box(a+J+x0,a+J+x1,z0+.025,z1+.025,p.glass?m.glass:panelPaint,p.glass?.025:.062,center)
   }
   frames.push(frame)
  }
  shp(frames,a+J,facePaint,depth,center,true);
  // Keep the fine meeting joints closed behind the face.
  const seam=mmatC(elev,'#655f55');
  for(const p of parts)if(!p.glass&&p.x0>0)box(a+J+p.x0-.012,a+J+p.x0+.012,.025,h-J,seam,.02,center);
  box(a+J,b-J,H*.735+.013,H*.735+.037,seam,.02,center);
  box(a+J,b-J,0,.03,seam,depth,center)
 };

 const doorParts=(a,b,top,o,box,T,xs,MS)=>{const t=dType(o),outside=t.cat==='Exterior'||(!o.dt&&W(o.wallId)&&isExtW(W(o.wallId))),F=outside?m.extTrim:m.frame,D=m.entry&&outside?m.entry:m.door,G=m.glass,th=.146,J=doorJambWidth,HE=.375,CT=.083,sd=o.side||1;
  const LO=(o.lgx||o.lgy)?{gx:o.lgx,gy:o.lgy}:null,leaf=(s0,s1,z0,z1,sty,off,dth=th)=>{const L=leafLayout(sty,s1-s0,z1-z0,sty==='sidelite'?null:LO),X=x=>s0+x,Z=z=>z0+z;
   if(!L.panel.length&&!L.glass.length&&!L.board.length){box(s0,s1,z0,z1,D,dth,off,true);return}
   for(const f of L.frame)box(X(f[0]),X(f[1]),Z(f[2]),Z(f[3]),D,f[4]==='r'?dth+.04:dth,off,true);
   for(const p of L.panel){box(X(p[0]),X(p[1]),Z(p[2]),Z(p[3]),D,dth*.45,off,true);if(sty==='p6'){const i=.11;box(X(p[0]+i),X(p[1]-i),Z(p[2]+i),Z(p[3]-i),D,dth*.75,off,true)}}
   for(const g of L.glass){const[x0,x1,z0g,z1g,gx,gy]=g;box(X(x0),X(x1),Z(z0g),Z(z1g),G,.02,off);
    for(let i=1;i<gx;i++){const c=X(x0+(x1-x0)*i/gx);box(c-.03,c+.03,Z(z0g),Z(z1g),D,dth*.6,off,true)}for(let j=1;j<gy;j++){const c=Z(z0g+(z1g-z0g)*j/gy);box(X(x0),X(x1),c-.03,c+.03,D,dth*.6,off,true)}}
   if(L.board.length){box(s0,s1,z0,z1,D,dth*.5,off);for(const bd of L.board)box(X(bd[0])+.01,X(bd[1])-.01,Z(bd[2]),Z(bd[3]),D,dth,off,true)}
   if(L.shelf)box(X(L.shelf[0]),X(L.shelf[1]),Z(L.shelf[2]),Z(L.shelf[3]),D,dth+.12,off,true)};
  const fr=!MS,inset=doorCasingInset(MS),s0=a+inset,s1=b-inset,z0=.03,z1=top-inset,off=MS?(T/2-MS.V-.15):0;
  if(fr){
   const jamb=(mat,depth,offset)=>{
    box(a,a+J,0,top,mat,depth,offset,true);box(b-J,b,0,top,mat,depth,offset,true);box(a,b,top-J,top,mat,depth,offset,true)
   };
   const sideTrim=k=>{const mat=openingTrim(o,k);return mat===m.frame?F:mat};
   const back=sideTrim(-1),front=outside?F:sideTrim(1);
   if(front===back)jamb(front,T,0);
   else{jamb(back,T/2,-T/4);jamb(front,T/2,T/4)}
  }
  // casing: legs up to the head, the head across both with a small ear, inner edges flush with the door so each edge reads as one line
  {const cas=(o2,cw)=>{box(s0-cw,s0,0,z1,F,CT,o2,true);box(s1,s1+cw,0,z1,F,CT,o2,true);box(s0-cw-.04,s1+cw+.04,z1,z1+HE,F,CT+.03,o2+Math.sign(o2)*.015,true)};// the head stands a little proud of the legs, so the joint reads
   const wi=W(o.wallId),ext=wi&&isExtW(wi);for(const k of[1,-1]){if(t.fam==='garage'&&k===-1)continue;if(MS&&k===1)continue;const inside=k===-1||!ext;if(inside&&t.fam!=='garage'){const TR=TRIM(openingRoom(o,k)),ct=TR.ct/12;casingSet(box,openingTrim(o,k),s0,s1,0,z1,k*(T+ct)/2,TR.casing,TR.cw/12,ct);continue}cas(k*(T/2+CT/2),exteriorCasingWidth(t))}}
  const W2=s1-s0,mid=(s0+s1)/2;let zt=z1;
  if(t.tr){zt=z1-t.tr;box(s0,s1,zt-.06,zt,F,T*.9,off,true);box(s0,s1,zt,z1,G,.02,off);const n=Math.max(2,Math.round(W2/1.2));for(let i=1;i<n;i++){const c=s0+W2*i/n;box(c-.03,c+.03,zt,z1,F,.08,off,true)}zt-=.06}
  switch(t.fam){
   case'double':leaf(s0,mid-.004,z0,zt,t.sty,off);leaf(mid+.004,s1,z0,zt,t.sty,off);break;
   case'bifold':{const n=W2>=3.3?4:2,pw=W2/n;for(let i=0;i<n;i++)leaf(s0+pw*i+.004,s0+pw*(i+1)-.004,z0,zt,t.sty,off,.1);break}
   case'bypass':{const lw=W2/2+.06;leaf(s0,s0+lw,z0,zt,t.sty,off+.07,.1);leaf(s1-lw,s1,z0,zt,t.sty,off-.07,.1);break}
   case'slider':{const lw=W2/2+.08;box(s0,s1,z0,z0+.12,F,T*.8,off,true);leaf(s0,s0+lw,z0+.12,zt,'fulllite'===t.sty?'slider':t.sty,off+.07,.14);leaf(s1-lw,s1,z0+.12,zt,'fulllite'===t.sty?'slider':t.sty,off-.07,.14);break}
   case'entry':{const sl=Math.min(t.sl||1.17,W2/3),mu=.1;leaf(s0,s0+sl,z0,zt,'sidelite',off);box(s0+sl,s0+sl+mu,z0,zt,F,T*.9,off,true);leaf(s0+sl+mu,s1-sl-mu,z0,zt,t.sty,off);box(s1-sl-mu,s1-sl,z0,zt,F,T*.9,off,true);leaf(s1-sl,s1,z0,zt,'sidelite',off);break}
   case'barn':{const ob=sd*xs*(T/2+.15);leaf(a-.17,b+.17,.02,top+.1,t.sty,ob);box(a-.35,b+o.w+.35,top+.17,top+.3,F,.05,ob+sd*xs*.02,true);break}
   case'garage':{const og=T/2-.3,n=4,sh=(zt-z0)/n,S=(DSTY[t.sty]||{}).garage;
    for(let i=0;i<n;i++){const q0=z0+sh*i+.01,q1=z0+sh*(i+1)-.01;box(s0,s1,q0,q1,D,.14,og,true);
     if(S==='panel'){const c=Math.max(2,Math.round(W2/2.2)),cw=W2/c;for(let j=0;j<c;j++)box(s0+cw*j+.25,s0+cw*(j+1)-.25,q0+.25,q1-.25,D,.18,og,true)}
     if(S==='carriage'&&i===n-1){const c=Math.max(4,Math.round(W2/1.1));box(s0+.3,s1-.3,q0+.2,q1-.2,G,.16,og);for(let j=1;j<c;j++){const x=s0+W2*j/c;box(x-.03,x+.03,q0+.2,q1-.2,D,.2,og,true)}}}
    if(S==='carriage'){const c=Math.max(6,Math.round(W2/.6));for(let j=1;j<c;j++){const x=s0+W2*j/c;box(x-.015,x+.015,z0,z0+sh*(n-1),D,.16,og,true)}box(mid-.04,mid+.04,z0,zt,D,.17,og,true)}break}
   default:leaf(s0,s1,z0,zt,t.sty,off)}};
 // functional shutters: each the height of the window and half its width, so closed they would cover it; a narrow window gets one, its full width
 const shutterThickness=.09,shutterOffset=MS=>MS ? .065 : .14;
 const shutParts=(a,b,z0,z1,o,box,w,u,n,xs,T,MS)=>{const th=shutterThickness,E=T/2,off=E+shutterOffset(MS),P=[],NN=[],PB=[],NB=[],
   legacy=o.shc&&!M.exteriorMaterials?.shutters&&exPreview?.key!=='project:shutters',
   mat=legacy?mmatC(elev,o.shc):m.shutter,HW=mmatC(elev,'#1c1d1f');// on siding the shutter sits on the casing, on masonry against the brick
  if(box.endView){
   // Windows already include the shutter in their projected jamb.
   if(o.type!=='window'&&shutFit(o,w).length){
    const depth=off-E+th/2;
    box(a,b,z0,z1,mat,depth,E+depth/2)
   }
   return
  }
  const push=(x0,x1,y0,y1,zc,dz,rx=0)=>{const g=new THREE.BoxGeometry(x1-x0,y1-y0,dz).toNonIndexed();if(rx)g.rotateX(rx);g.translate((x0+x1)/2,(y0+y1)/2,zc);P.push(...g.attributes.position.array);NN.push(...g.attributes.normal.array)};
  const zc=off*xs,tr=.25,br=.33,mr=.2,back=off-th/2;
  const panel=(x0,x1,z0,z1)=>{if(o.shut==='board'){// vertical boards about 7" wide with a groove between, battens across the back
    const SW=x1-x0,H=z1-z0,nb=Math.max(2,Math.round(SW/.6)),g=elev?.03:0,bw=(SW-g*(nb-1))/nb;if(elev)push(x0+.01,x1-.01,z0+.01,z1-.01,zc-xs*th*.3,.02);
    for(let i=0;i<nb;i++){const b0=x0+i*(bw+g);push(b0,b0+bw,z0,z1,zc,th*.6)}
    // in 3D the joints read as dark grooves laid on the face
    if(!elev)for(let i=1;i<nb;i++){const c=x0+i*bw,n0=P.length;push(c-.012,c+.012,z0,z1,zc+xs*(th*.3+.002),.004);PB.push(...P.splice(n0));NB.push(...NN.splice(n0))}
    const bt=Math.min(.45,H*.18);for(const zz of[z0+bt,z1-bt])push(x0+.08,x1-.08,zz-.25,zz+.25,zc-xs*th*.65,.08);// battens out of sight behind
    return[z1-bt,z0+bt]}
   const SW=x1-x0,H=z1-z0,st=Math.min(.17,SW*.16),t2=Math.min(tr,H*.2),b2=Math.min(br,H*.25),mids=H>3.4?[z0+b2+(H-b2-t2)*(o.type==='window'?.5:.3)]:[];
   push(x0,x0+st,z0,z1,zc,th);push(x1-st,x1,z0,z1,zc,th);push(x0+st,x1-st,z1-t2,z1,zc,th);push(x0+st,x1-st,z0,z0+b2,zc,th);for(const m2 of mids)push(x0+st,x1-st,m2-mr/2,m2+mr/2,zc,th);
   // louvers: slats tipped down and out, about 1-1/2" apart
   const bands=[];let lo=z0+b2;for(const m2 of mids){bands.push([lo,m2-mr/2]);lo=m2+mr/2}bands.push([lo,z1-t2]);
   for(const[q0,q1]of bands){if(elev)push(x0+st,x1-st,q0,q1,zc-xs*th*.3,.02);// in drawings the louver field reads solid, so the wall behind never shows through
    const n2=Math.max(2,Math.round((q1-q0)/(elev?.25:.125))),sp=(q1-q0)/n2;for(let i=0;i<n2;i++){const yc=q0+sp*(i+.5);if(elev)push(x0+st,x1-st,yc-.012,yc+.012,zc,th*.7);else push(x0+st,x1-st,yc-.06,yc+.06,zc-th*.15*xs,.018,-xs*.6)}}// drawings show a louver every 3" as a single line
   return[z1-t2/2,...mids,z0+b2/2]};
  const curvedPanel=(poly,x0,x1,z0,z1,hingeTop)=>{
   const SW=x1-x0,H=hingeTop-z0,st=Math.min(.17,SW*.16);
   const strip=(p,l,r)=>clipPoly(clipPoly(p,-1,0,l),1,0,-r);
   const band=(p,d,t)=>clipPoly(clipPoly(p,0,-1,d),0,1,-t);
   const vec=p=>p.map(([x,y])=>new THREE.Vector2(x,y));
   const solid=(p,z,depth,hole=null,groove=false)=>{
    if(parea(p)<1e-7)return;
    const shape=new THREE.Shape(vec(p));
    if(hole)shape.holes.push(new THREE.Path(vec(hole)));
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
    g.translate(0,0,z-depth/2);
    (groove?PB:P).push(...g.attributes.position.array);
    (groove?NB:NN).push(...g.attributes.normal.array)
   };
   if(o.shut==='board'){
    const nb=Math.max(2,Math.round(SW/.6)),bw=SW/nb,bt=Math.min(.45,H*.18);
    if(elev){
     solid(poly,zc-xs*th*.3,.02);
     for(let i=0;i<nb;i++)solid(strip(poly,x0+i*bw+(i?.015:0),x0+(i+1)*bw-(i+1<nb?.015:0)),zc,th*.6)
    }else{
     solid(poly,zc,th*.6);
     for(let i=1;i<nb;i++){const c=x0+i*bw;solid(strip(poly,c-.012,c+.012),zc+xs*(th*.3+.002),.004,null,true)}
    }
    for(const z of round?[G.spring-.25*R,G.spring+.25*R]:[z0+bt,hingeTop-bt])solid(band(strip(poly,x0+.08,x1-.08),z-.25,z+.25),zc-xs*th*.65,.08);
    return [hingeTop-bt,z0+bt]
   }
   const inside=shutterInset(poly,st),mid=z0+H*(o.type==='window'?.5:.3);
   solid(poly,zc,th,inside.length>=3?inside:null);
   if(elev)solid(inside,zc-xs*th*.3,.02);
   if(H>3.4)solid(band(inside,mid-mr/2,mid+mr/2),zc,th);
   const sp=elev?.25:.125;
   for(let y=z0+st+sp/2;y<z1-st;y+=sp){
    if(H>3.4&&Math.abs(y-mid)<mr/2)continue;
    const row=band(inside,y-.012,y+.012);
    if(!row.length)continue;
    const xx=row.map(p=>p[0]),l=Math.min(...xx),r=Math.max(...xx);
    if(r-l<.01)continue;
    if(elev)push(l,r,y-.012,y+.012,zc,th*.7);
    else push(l,r,y-.06,y+.06,zc-th*.15*xs,.018,-xs*.6)
   }
   return [hingeTop-st*.7,z0+st*.7]
  };
  const round=o.type==='window'&&o.style==='round',R=Math.min(b-a,z1-z0)/2;
  const G=round?{a,b,c:(a+b)/2,spring:(z0+z1)/2,rise:R,head:'round'}:
   o.type==='opening'?passageGeo(o):o.rec&&recGeo(o,w,recH());
  // one shutter per stacked unit, meeting at the transom bar
  const HS=o.type==='window'&&!round?unitHs(o).slice().reverse():[z1-z0],hsc=(z1-z0)/HS.reduce((p2,q)=>p2+q,0),ZB=[z0];for(const h2 of HS)ZB.push(ZB[ZB.length-1]+h2*hsc);const gp=ZB.length>2?.03:0;
  for(const q of shutFit(o,w)){const sd=q.sd,e=sd<0?a:b,W2=q.ws[0],x0=sd<0?e-W2:e,x1=x0+W2;
   for(let j=0;j+1<ZB.length;j++){const q0=ZB[j]+(j?gp:0),q1=ZB[j+1]-(j+2<ZB.length?gp:0),H=q1-q0;
    const rails=G?.rise?curvedPanel(shutterOutline(G,shutOne({w:b-a}),sd,e,W2,q0,round),x0,x1,q0,q1,G.spring):panel(x0,x1,q0,q1);
    if(round)rails.splice(0,rails.length,G.spring+.25*R,G.spring-.25*R);
    // strap hinges on the back face, so only the knuckle and pintle show at the window edge
    const sl=G?.rise&&o.shut==='louvered'?Math.min(.16,W2*.15):Math.min(.95,W2*.42);for(const hz of[rails[0],rails[rails.length-1]]){const s0=sd<0?e-sl:e,s1=sd<0?e:e+sl;box(s0,s1,hz-.05,hz+.05,HW,.02,back-.012,false);const pa=sd<0?e:e-.04;box(pa,pa+.04,hz-.06,hz+.06,HW,off+th/2-E,E+(off+th/2-E)/2,false)}
    // an S-shaped shutter dog on the wall at the free edge holds it open
    const fx=sd<0?x0-.14:x1+.05,dog=round?G.spring-.09:q0+H*.25;box(fx,fx+.09,dog,dog+.18,HW,.04,E+.04,false)}}
  const mk=(A,B,mt)=>{if(!A.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(A,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(B,3));add(g,mt,w.a.x,0,w.a.y,-Math.atan2(u.y,u.x),true,false)};mk(P,NN,mat);mk(PB,NB,legacy?mmatC(elev,'#'+new THREE.Color(o.shc).multiplyScalar(.55).getHexString()):m.shutterGroove)};

 const winParts=(a,b,z0,z1,o,box,T,ty,MS=null,SH=null,FWD=false)=>{const st=o.style||'dh',{ux,uy}=unitsOf(o),LT0=lites(o),{gx,gy}=LT0,FR=.17,SW=.15,BR=.21,MB=.07,CW=.29,E=T/2,fo=windowFrameCenter(E,ty),ed=true,F=o.wallId&&W(o.wallId)&&!isExtW(W(o.wallId))?m.frame:m.extTrim;
  const grille=m.grille||F;
  // Keep projections and heights identical in the end and face views.
  const sidingTrim=(projection=0)=>{
   if(projection)box(a-CW,b+CW,z0,z1,F,projection,E+projection/2);
   else{
    box(a-CW,a,z0,z1,F,.09,E+.045,ed);
    box(b,b+CW,z0,z1,F,.09,E+.045,ed)
   }
   box(a-CW-.06,b+CW+.06,z1,z1+.42,F,.12,E+.06,ed);
   box(a-CW-.12,b+CW+.12,z1+.42,z1+.5,F,.2,E+.1,ed);
   const inset=projection?0:T*.5;
   box(a-CW-.1,b+CW+.1,z0-.16,z0,F,inset+.3,E+.15-inset/2,ed);
   box(a-CW,b+CW,z0-.34,z0-.16,F,.07,E+.035,ed)
  };
  // A perpendicular elevation sees only the projecting profile. A solid
  // return keeps the siding behind it and avoids stacked sash, hinge and
  // shutter edges. Oblique views and sections retain the full assembly.
  if(box.endView){
   const strip=(bottom,top,depth)=>{
    if(depth>0)box(a,b,bottom,top,F,depth,E+depth/2)
   };
   if(st==='round'){
    const mid=(z0+z1)/2,r=Math.min(b-a,z1-z0)/2+.36;
    strip(mid-r,mid+r,MS ? .03 : .14);
    return
   }
   const shutters=shutFit(o,box.endView);
   const depth=shutters.length?shutterOffset(MS)+shutterThickness/2:MS?0:.09;
   if(MS){
    strip(z0,z1,depth);
    if(MS.sill!=='none')strip(z0-(MS.sill==='rowlock'?.35:.3),z0,.13);
    if(MS.hdr!=='soldier')masonryHead(a,b,z1,box,E,MS)
   }else sidingTrim(depth);
   return
  }
  /* a round window: frame, sash and casing as rings; the wall fills the corners of its square hole, so the hole reads round */
  if(st==='round'&&SH){if(FWD){const b0=box,s0=SH,P=T*.5+.3;box=(p,q,r,t,mt,th,off=0,e)=>b0(p,q,r,t,mt,th,off+P,e);SH=(S,c,mt,th,off=0,e)=>s0(S,c,mt,th,off+P,e)}const cx=(a+b)/2,cz=(z0+z1)/2,R=Math.min(b-a,z1-z0)/2,ring=(r0,r1)=>{const S=new THREE.Shape();S.absarc(0,cz,r1,0,Math.PI*2,false);if(r0>0){const h=new THREE.Path();h.absarc(0,cz,r0,0,Math.PI*2,true);S.holes.push(h)}return S};
   if(!FWD&&SH.face){const C=[[a,z0],[b,z0],[b,z1],[a,z1]],Hh=[];for(let i=0;i<64;i++){const t=-i/64*Math.PI*2;Hh.push([cx+Math.cos(t)*R,cz+Math.sin(t)*R])}SH.face(C,Hh,1);SH.face(C,Hh,-1)}
   if(!FWD){
    const depth=E+fo-frameHalfDepth;
    if(depth>.001)SH(ring(R-jambStock,R),cx,openingTrim(o),depth,-E+depth/2,ed);
    const outer=E-fo-frameHalfDepth;
    if(!MS&&outer>.001)SH(ring(R-.02,R),cx,F,outer,E-outer/2)
   }
   SH(ring(R-FR,R),cx,F,2*frameHalfDepth,fo,ed);const ri=R-FR-SW;SH(ring(ri,R-FR),cx,F,.14,fo,ed);SH(ring(0,ri+.02),cx,m.glass,.02,fo);
   const GX=Math.max(1,Math.min(6,o.gx??2)),GY=Math.max(1,Math.min(6,o.gy??2));
   for(let i=1;i<GX;i++){const x=cx-ri+2*ri*i/GX,hc=Math.sqrt(Math.max(0,ri*ri-(x-cx)**2));box(x-MB/2,x+MB/2,cz-hc,cz+hc,grille,.09,fo,ed);box(x-MB/4,x+MB/4,cz-hc,cz+hc,grille,.15,fo,ed)}
   for(let j=1;j<GY;j++){const z=cz-ri+2*ri*j/GY,hc=Math.sqrt(Math.max(0,ri*ri-(z-cz)**2));box(cx-hc,cx+hc,z-MB/2,z+MB/2,grille,.09,fo,ed);box(cx-hc,cx+hc,z-MB/4,z+MB/4,grille,.15,fo,ed)}
   if(MS){
    // A radial course returns to the recessed frame. Batch the voussoirs
    // by shade so a larger window doesn't need a draw call per joint.
    const f=MS.ty.finish,mc=mortarColor(f),outer=R+.36,mid=(R+outer)/2;
    const count=4*Math.max(3,Math.round(2*Math.PI*mid/(f.kind==='stone'?.55:2.625/12)/4));
    const step=2*Math.PI/count,gap=.012/mid,groups=[[],[],[],[]];
    SH(ring(R+.006,outer),cx,mmat('mortar'+mc,mc),MS.V+.012,E-MS.V/2+.006);
    for(let i=0;i<count;i++){
     const a=i*step+gap,b=(i+1)*step-gap,pts=[];
     for(const r of [outer,R])for(let j=0;j<=3;j++){
      const t=r===outer?a+(b-a)*j/3:b-(b-a)*j/3;
      pts.push(new THREE.Vector2(r*Math.cos(t),cz+r*Math.sin(t)))
     }
     groups[i%4].push(new THREE.Shape(pts))
    }
    groups.forEach((shapes,i)=>{
     const k=(f.pattern==='painted'?[1,.99,1.01,1]:[1,.96,1.03,.98])[i];
     SH(shapes,cx,mmat('rs'+f.color+k,shadeHex(f.color,k)),MS.V+.03,E-MS.V/2+.015,ed)
    })
   }else{SH(ring(R,R+CW),cx,F,.09,E+.045,ed);SH(ring(R+CW,R+CW+.07),cx,F,.14,E+.07,ed)}
   {const TR=TRIM(openingRoom(o)),cw=TR.cw/12,ct=TR.ct/12,rad=R-windowCasingInset;if(MILLWORK[TR.casing]&&box.profile){
    const circle=r=>Array.from({length:81},(_,i)=>[cx+r*Math.sin(i*Math.PI/40),cz+r*Math.cos(i*Math.PI/40)]);
    box.profile(TR.casing,openingTrim(o),-1,ct,-E,circle(rad),circle(rad+cw),true)
   }else if(TR.casing!=='none')SH(ring(rad,rad+cw),cx,openingTrim(o),ct,-E-ct/2,ed)}
   return}
  const uw=(b-a)/ux,uh=(z1-z0)/uy;
  const sash=(s0,s1,q0,q1,off,bot,GY=gy,GX=gx)=>{box(s0,s1,q0+(bot||SW)*.5,q1-SW*.5,m.glass,.02,off);
   box(s0,s1,q0,q0+(bot||SW),F,.14,off,ed);box(s0,s1,q1-SW,q1,F,.14,off,ed);box(s0,s0+SW,q0+(bot||SW),q1-SW,F,.14,off,ed);box(s1-SW,s1,q0+(bot||SW),q1-SW,F,.14,off,ed);
   const i0=s0+SW,i1=s1-SW,j0=q0+(bot||SW),j1=q1-SW,bd=.03;
   box(i0,i1,j0,j0+bd,F,.17,off,ed);box(i0,i1,j1-bd,j1,F,.17,off,ed);box(i0,i0+bd,j0,j1,F,.17,off,ed);box(i1-bd,i1,j0,j1,F,.17,off,ed);
   for(let i=1;i<(GY?GX:1);i++){const c=i0+(i1-i0)*i/GX;box(c-MB/2,c+MB/2,j0,j1,grille,.09,off,ed);box(c-MB/4,c+MB/4,j0,j1,grille,.15,off,ed)}
   for(let j=1;j<GY;j++){const c=j0+(j1-j0)*j/GY;box(i0,i1,c-MB/2,c+MB/2,grille,.09,off,ed);box(i0,i1,c-MB/4,c+MB/4,grille,.15,off,ed)}};
  const HS=unitHs(o).slice().reverse(),hsc=(z1-z0)/HS.reduce((p,q)=>p+q,0),ZB=[z0];for(const h2 of HS)ZB.push(ZB[ZB.length-1]+h2*hsc);
  for(let ui=0;ui<ux;ui++)for(let uj=0;uj<uy;uj++){const ua=a+uw*ui,ub=ua+uw,uz0=ZB[uj],uz1=ZB[uj+1];const ug=uy>1&&Array.isArray(o.ugy)?o.ugy[uy-1-uj]:null,LT=uy>1?lites({...o,uy:1,uhs:null,h:HS[uj],w:uw*ux,gx:o.gx??LT0.gx,gy:ug??o.gy}):LT0,gx=LT.gx,gy=LT.gy;
   box(ua,ub,uz0,uz0+FR,F,2*frameHalfDepth,fo,ed);box(ua,ub,uz1-FR,uz1,F,2*frameHalfDepth,fo,ed);box(ua,ua+FR,uz0+FR,uz1-FR,F,2*frameHalfDepth,fo,ed);box(ub-FR,ub,uz0+FR,uz1-FR,F,2*frameHalfDepth,fo,ed);
   const A=ua+FR,B=ub-FR,Z0=uz0+FR,Z1=uz1-FR,sb=.035;
   box(A,B,Z1-sb,Z1,F,.08,fo-.08,ed);box(A,A+sb,Z0,Z1,F,.08,fo-.08,ed);box(B-sb,B,Z0,Z1,F,.08,fo-.08,ed);
   if(st==='dh'){const zm=(Z0+Z1)/2;sash(A,B,zm-.03,Z1,fo+.05,SW,LT.top,gx);sash(A,B,Z0,zm+.03,fo-.06,BR,LT.bot,gx)}
   else{const k=Math.max(1,Math.min(4,o.sashes|0||1));for(let i=0;i<k;i++)sash(A+(B-A)*i/k,A+(B-A)*(i+1)/k,Z0,Z1,fo,BR,gy,gx)}}
  /* jamb extensions: the frame sits a little behind the face of the wall, so the jambs and head are carried out to the casing and no wall shows between them */
  if(!MS){const jf=fo+frameHalfDepth,jt=E-jf;if(jt>.004){box(a,a+FR,z0,z1,F,jt,jf+jt/2,ed);box(b-FR,b,z0,z1,F,jt,jf+jt/2,ed);box(a,b,z1-FR,z1,F,jt,jf+jt/2,ed)}}
  // exterior trim: casing on siding walls, masonry sill and header on veneer walls
  if(MS){masonryHead(a,b,z1,box,E,MS);masonrySill(a,b,z0,box,E,MS,fo)}else sidingTrim();
  // interior trim
  windowInterior(box,openingTrim(o),a,b,z0,z1,E,fo,TRIM(openingRoom(o)))};
 return {garageParts,doorParts,shutParts,winParts}
}
