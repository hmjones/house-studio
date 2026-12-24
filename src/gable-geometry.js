function createGableGeometry({
  roofBearing,roofPlateBase,lvH,roofCustom,crossSides,sideP,plateOff,gableTop,gableQs,
  gablePlane,joinedSide,endStyle,roofClipDs,gableLevelWalls,gableWallRoles,gableSupport,
  gableConstruction,wtThick,gableEndProfile,elev,finishTex,m,raisedWalls,upperCorners,ventCuts,
  gableWindows,curLv,gableWindowWall,openingBuilders,lvZ,masonryDetails,winParts,shutParts,
  masonryCourses,levelArr,dir,LVL,isExtW,borrowedWall,opFits,wallRoofProfile,openingBottom,
  isMasonry,doubleBrick,trimGableToWalls,add,hatch2d,ventHatches,roofOwner,openingsByLevel,tag,addLines
}){
 // Share the per-level wall cuts, even when the active floor differs from the roof's.
 function openingsFor(li,wall){
  if(!openingsByLevel.has(li))openingsByLevel.set(li,groupWallOpenings(levelArr(li,'openings')));
  return openingsByLevel.get(li).get(wall.id)||[]
 }

 return function drawGables(r,B){
  if(r.type==='gable'||(r.type==='hip'&&r.ends)){const H=r.porchOf||roofBearing(r)?roofPlateBase(r):lvH(0),{F,alongX,side}=B,ends=[],lo=alongX?F.y0:F.x0,hi=alongX?F.y1:F.x1,mid=roofCustom(r)?(()=>{const[c0,c1]=crossSides(B),pa=sideP(r,c0,B),pb=sideP(r,c1,B),oa=plateOff(r,c0),ob=plateOff(r,c1);return Math.max(lo,Math.min(hi,(ob-oa+pb*hi+pa*lo)/(pa+pb)))})():r.ridgeAt!=null?Math.max(lo+.5,Math.min(hi-.5,r.ridgeAt)):(lo+hi)/2,baseUnder=q=>gableTop(r,B,q)-r.th;
   const baseStations=gableQs(r,B,false);
   // A narrower wall leaves extra roof overhang, not extra gable width.
   if(!r.onLv&&!r.porchOf)for(const k of crossSides(B)){
    const edge=gablePlane(r,B,k),i=k.endsWith('1')?baseStations.length-1:0;
    if(Math.abs(baseStations[i]-F[k])<.001&&Math.abs(edge-F[k])<.2)baseStations[i]=edge
   }
   for(const k of alongX?['x0','x1']:['y0','y1'])if(!joinedSide(B,k)&&endStyle(r,k)==='gable'){const v=gablePlane(r,B,k),ax=alongX?'x':'y',pt=ax==='x'?[v,(F.y0+F.y1)/2]:[(F.x0+F.x1)/2,v];/* an end that falls behind a wall the roof stops at is not built */if(roofClipDs(r,B).some(d=>d(pt)<-.01))continue;ends.push({ax,v,lo,hi,k})}
   const GLV=gableLevelWalls(r),GEWS=gableWallRoles(GLV).separate;
   for(const e of ends){
    const support=gableSupport(r,B,e.k,GLV,e.v),{cover,separate}=support;
    if(!separate)continue; // the walls below rise to fill this gable
    const gt2=gableConstruction(support),gth=wtThick(gt2);
    const {stations,under}=gableEndProfile(r,B,e.k,H,baseStations,baseUnder);
    // End the infill at the plate intersection. A flat bottom extending
    // beyond this point can poke through a steep roof over thick veneer.
    const qs=stations.slice();
    for(const last of [false,true]){
     if(last)qs.reverse();
     while(qs.length>1&&under(qs[0])<H){
      const a=qs.shift(),b=qs[0],za=under(a),zb=under(b);
      if(zb>H) {qs.unshift(a+(b-a)*(H-za)/(zb-za));break}
     }
     if(last)qs.reverse()
    }
    if(qs.length<2)continue;
    const gableMat=gt2.fn==='ext'&&!elev?finishTex(gt2.finish,false):m.wall;
    const sgn=e.k.endsWith('1')?1:-1,ev=e.v,eb=ev-sgn*gth,q2=e.ax==='x'?'y':'x';
    const P3=(q,z,v)=>e.ax==='x'?[v,z,q]:[q,z,v],Lq=qs[0],Hq=qs[qs.length-1];
    const touching=r.onLv||r.porchOf?[]:raisedWalls.filter(({poly,z})=>z>H+.001&&
     poly.some(p=>p[q2]>Lq+.001)&&poly.some(p=>p[q2]<Hq-.001)&&
     poly.some(p=>sgn*(ev-p[e.ax])<gth-.001)&&poly.some(p=>sgn*(ev-p[e.ax])>.001));
    // A window gives the generated gable a solid end cap. Cut it to
    // the actual miter so the eave wall alone owns the siding there.
    const cuts=touching.slice();
    if(r.onLv&&!r.porchOf)for(const corner of upperCorners){
     if(corner.li!==r.onLv||Math.abs(corner.u[q2])>.001||corner.z<=H)continue;
     if(corner.poly.some(p=>Math.abs(p[e.ax]-ev)<.001&&
       (Math.abs(p[q2]-Lq)<.001||Math.abs(p[q2]-Hq)<.001)))cuts.push(corner)
    }
    const wallHatches=[];
    for(const [i,{poly,z}] of touching.entries()){
     const edge=poly.filter(p=>Math.abs(p[e.ax]-ev)<.001).map(p=>p[q2]);
     if(edge.length<2)continue;
     const a=Math.min(...edge),b=Math.max(...edge);
     if(elev)wallHatches.push([a,b,H-.001,z]);
     // A thicker gable starts on top of the narrower wall. Keep its inside
     // face from dropping down behind the studs.
     if(poly.every(p=>sgn*(ev-p[e.ax])<gth-.001)){
      const point=(q,d)=>({[q2]:q,[e.ax]:d});
      touching[i]={z,poly:[point(a,ev),point(b,ev),point(b,eb),point(a,eb)]}
     }
    }
    const gableTag={kind:'gable',id:r.id+'|'+e.k};
    tag(gableTag);
    const ghole=[...(ventCuts.get(gableTag.id)||[])];
    const wallId='gable:'+gableTag.id;
    const windowHatches=[],joints=[];
    for(const o of gableWindows(wallId,curLv)){
     const w=gableWindowWall(wallId);if(!w)continue;
     const {u,n,sd}=w.gable.P,{box,shp}=openingBuilders(w,u,n,sd);
     const c=w.a[q2]+o.s,a=c-o.w/2,b=c+o.w/2,z=lvZ(curLv)+o.sill,top=z+o.h;
     if(z<H||top>Math.min(under(a),under(b)))continue;
     const hole=[a,b,z,top],ms=masonryDetails(o,gt2);
     if(o.style==='round')hole.round=true;
     ghole.push(hole);
     tag({kind:'opening',id:o.id});
     winParts(o.s-o.w/2,o.s+o.w/2,z,top,o,box,w.t,gt2,ms,shp);
     if(o.shut&&o.shut!=='none')shutParts(o.s-o.w/2,o.s+o.w/2,z,top,o,box,w,u,n,sd,w.t,ms);
     tag(gableTag);
     if(ms&&!hole.round){
      // Return the veneer to the frame on both jambs.
      for(const t of [o.s-o.w/2+.002,o.s+o.w/2-.002])
       box(t-.003,t+.003,z,top,gableMat,ms.V,w.t/2-ms.V/2)
     }
     if(elev){
      if(hole.round)windowHatches.push([a-.36,b+.36,z-.36,top+.36]);
      else if(!ms)windowHatches.push([a-.4,b+.4,z-.35,top+.5]);
      else masonryCourses(a,b,z,top,ms,windowHatches,(t,q,h)=>P3(t,h,ev-sgn*q),joints)
     }
    }
    // windows in the walls below that rise into this gable get a real opening through it
    for(const w2 of cover)for(const o of openingsFor(0,w2)){if(o.type!=='window'||o.sill+o.h<=H+.05)continue;const u2=dir(w2),qc=w2.a[q2]+u2[q2]*o.s;ghole.push([qc-o.w/2,qc+o.w/2,Math.max(H,o.sill),o.sill+o.h])}
    // an upper-floor wall in this gable plane is the gable there (it is trimmed to the roof), so the gable steps around it
    for(let li=1;li<LVL().length;li++)for(const w2 of levelArr(li,'walls')){if(!isExtW(w2))continue;const p=e.ax,q=p==='x'?'y':'x';if(Math.abs(w2.a[p]-e.v)>w2.t/2+.45||Math.abs(w2.b[p]-e.v)>w2.t/2+.45)continue;
     if(borrowedWall(w2,li)){const u2=dir(w2);for(const o of openingsFor(li,w2)){if(!opFits(o,w2,wallRoofProfile(li)))continue;const qc=w2.a[q]+u2[q]*o.s,zb=lvZ(li)+openingBottom(o);ghole.push([qc-o.w/2,qc+o.w/2,zb,zb+o.h])}continue}
     const a=Math.max(lo,Math.min(w2.a[q],w2.b[q])+.05),b=Math.min(hi,Math.max(w2.a[q],w2.b[q])-.05),z0=lvZ(li),z1=w2.topFixed?lvZ(li)+lvH(li):1e4;if(b-a>.5)ghole.push([a,b,z0,z1,true,true])}
    /* a ground-floor wall in this plane fills up to the floor above it or to the roof: the gable does not lie over it */
    for(const w2 of cover){if(GEWS.has(w2.id))continue;const a=Math.max(lo,Math.min(w2.a[q2],w2.b[q2])+.05),b=Math.min(hi,Math.max(w2.a[q2],w2.b[q2])-.05);if(b-a>.5)ghole.push([a,b,H,1e4,true])}
    /* walls standing in this plane are cut out of the gable as one stepped hole per run, so holes never overlap */
    {const WL=ghole.filter(h=>h[4]),cuts=[...new Set(WL.flatMap(h=>[h[0],h[1]]))].sort((x,y)=>x-y),cells=[];for(let i=0;i<cuts.length-1;i++){const a=cuts[i],b=cuts[i+1],m2=(a+b)/2,cov=WL.filter(h=>h[0]<=m2&&h[1]>=m2);if(!cov.length)continue;
      /* where a wall on an upper floor stands, its top decides how high the opening goes; otherwise the wall below fills to the roof */const up=cov.filter(h=>h[5]);cells.push([a,b,Math.min(...cov.map(h=>h[2])),up.length?Math.max(...up.map(h=>h[3])):Math.max(...cov.map(h=>h[3]))])}
     const runs2=[];for(const c of cells){const L2=runs2[runs2.length-1];if(L2&&Math.abs(L2.b-c[0])<1e-6){L2.cells.push(c);L2.b=c[1]}else runs2.push({a:c[0],b:c[1],cells:[c]})}
     const rest=ghole.filter(h=>!h[4]&&!runs2.some(r2=>h[0]>=r2.a-.05&&h[1]<=r2.b+.05));ghole.length=0;ghole.push(...rest);
     for(const r2 of runs2)ghole.push({run:r2});
     if(runs2.length===1&&runs2[0].a<=Lq+.06&&runs2[0].b>=Hq-.06&&runs2[0].cells.every(c=>c[2]<=H+.01&&c[3]>=1e3))ghole.length=0,ghole.skip=true}
    if(ghole.skip){}else if(ghole.length){const fl=e.ax==='x'?-1:1,sh=new THREE.Shape();sh.moveTo(fl*Lq,H);for(const q of qs)sh.lineTo(fl*q,Math.max(H,under(q)));sh.lineTo(fl*Hq,H);sh.closePath();
     for(const gh of ghole){const hp=new THREE.Path();if(gh.run){const r2=gh.run,a=Math.max(Lq+.02,r2.a),b=Math.min(Hq-.02,r2.b),cl2=r2.cells.map(c=>[Math.max(a,c[0]),Math.min(b,c[1]),Math.max(H+.001,c[2]),c[3]]).filter(c=>c[1]-c[0]>1e-4);if(!cl2.length)continue;
       hp.moveTo(fl*cl2[0][0],cl2[0][2]);for(const c of cl2){hp.lineTo(fl*c[0],c[2]);hp.lineTo(fl*c[1],c[2])}
       /* back along the top: the roof, or a fixed wall top where that is lower */for(let ci=cl2.length-1;ci>=0;ci--){const c=cl2[ci],N2=Math.max(4,Math.ceil((c[1]-c[0])/.5));for(let k=0;k<=N2;k++){const q=c[1]-(c[1]-c[0])*k/N2;hp.lineTo(fl*q,Math.max(c[2]+.05,Math.min(c[3],under(q)-.06)))}}hp.closePath();sh.holes.push(hp);continue}
      if(gh.round){
       const [a,b,z,top]=gh;
       hp.absarc(fl*(a+b)/2,(z+top)/2,Math.min(b-a,top-z)/2,0,2*Math.PI,true);
       sh.holes.push(hp);continue
      }
      const[h0,h1,z0,z1,wl]=gh,N2=wl?24:1,top=q=>wl?Math.min(z1,Math.max(H,under(q))-.06):z1;hp.moveTo(fl*h0,z0);hp.lineTo(fl*h1,z0);for(let k=0;k<=N2;k++){const q=h1-(h1-h0)*k/N2;hp.lineTo(fl*q,Math.max(z0+.05,top(q)))}hp.closePath();sh.holes.push(hp)}
     const g3=new THREE.ExtrudeGeometry(sh,{depth:gth,bevelEnabled:false}),zm=Math.min(ev,eb),mx=new THREE.Matrix4();
     if(e.ax==='x')mx.set(0,0,1,zm,0,1,0,0,-1,0,0,0,0,0,0,1);else mx.set(1,0,0,0,0,1,0,0,0,0,1,zm,0,0,0,1);g3.applyMatrix4(mx);g3.computeVertexNormals();
     // Extrusion uses -q on the X ends. Keep its masonry course origin on the same axis as the wall below.
     if(fl<0&&isMasonry(gt2)){
      const uv=g3.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setX(i,-uv.getX(i))
     }
     // ExtrudeGeometry groups both caps together, low coordinate first.
     // Only the outward cap gets the veneer on a single-sided assembly.
     if(!doubleBrick(gt2)){
      const [caps,sides]=g3.groups,half=caps.count/2;
      g3.clearGroups();
      g3.addGroup(caps.start,half,sgn<0?0:1);
      g3.addGroup(caps.start+half,half,sgn>0?0:1);
      g3.addGroup(sides.start,sides.count,1)
     }
     add(trimGableToWalls(g3,cuts),[gableMat,m.wall],0,0,0)}
    else{
     // Wind each gable outward. Double-sided materials still use the
     // original normal for shadow map sampling.
     const fpos=[],fuv=[],bpos=[],forward=e.ax==='x'?sgn<0:sgn>0;
     const face=(a,za,b,zb,c,zc)=>{
      fpos.push(...P3(a,za,ev),...P3(b,zb,ev),...P3(c,zc,ev));
      fuv.push(a,za,b,zb,c,zc);
      bpos.push(...P3(a,za,eb),...P3(c,zc,eb),...P3(b,zb,eb))
     };
     for(let i=1;i<qs.length;i++){
      const a=qs[forward?i-1:i],b=qs[forward?i:i-1],za=Math.max(H,under(a)),zb=Math.max(H,under(b));
      if(zb>H)face(a,H,b,H,b,zb);
      if(za>H)face(a,H,b,zb,a,za)
     }
     bpos.push(...P3(Lq,H,ev),...P3(Hq,H,ev),...P3(Hq,H,eb),...P3(Lq,H,ev),...P3(Hq,H,eb),...P3(Lq,H,eb));
     const g3=new THREE.BufferGeometry();
     g3.setAttribute('position',new THREE.Float32BufferAttribute([...bpos,...fpos],3));
     g3.setAttribute('uv',new THREE.Float32BufferAttribute([...new Array(bpos.length/3*2).fill(0),...fuv],2));
     g3.computeVertexNormals();
     g3.addGroup(0,bpos.length/3,0);g3.addGroup(bpos.length/3,fpos.length/3,1);
     add(trimGableToWalls(g3,cuts),[m.wall,gableMat],0,0,0)
    }
    if(elev&&gt2&&gt2.fn==='ext'&&gt2.finish.kind!=='paint'&&gt2.finish.kind!=='stucco'){const peak=under(mid),hs=ghole.skip?[]:hatch2d(gt2.finish,Math.min(...qs),Math.max(...qs),H,peak,ghole.map(g=>g.run?g.run.cells.map(c=>[c[0],c[1],c[2],c[3]]):[g]).flat().concat(ventHatches.get(gableTag.id)||[],windowHatches,wallHatches),q=>Math.max(H,under(q))),HP=joints;
     for(let i=0;i<hs.length;i+=2){const z=hs[i+1],o2=ev+sgn*.012;HP.push(...(e.ax==='x'?[o2,z,hs[i]]:[hs[i],z,o2]))}const hg=new THREE.BufferGeometry();hg.setAttribute('position',new THREE.Float32BufferAttribute(HP,3));addLines(new THREE.LineSegments(hg,m.hatch))}}
   tag({kind:'roof',id:roofOwner(r),rid:r.id})
  }
 }
}
