// Directions are in plan coordinates, shared by all cuts through a level.
// These are drafting defaults, not a structural span or sizing calculation.
function joistSettings(level,kind){
 const p=level.joists?.[kind];
 return {axis:['x','y'].includes(p?.axis)?p.axis:'auto',
  spacing:[12,16,19.2,24].includes(p?.spacing)?p.spacing:16}
}

function sectionJoistLayout(sec,rv,levels,{levelArr,groundFloorType,F,fdnCalc,roofs,roofBase}){
 const mid={x:(sec.a.x+sec.b.x)/2,y:(sec.a.y+sec.b.y)/2};
 const foundation=fdnCalc();
 const roofRuns=roofs.filter(r=>!r.porchOf&&r.type!=='flat').map(r=>({
  r,axis:r.type==='shed'?(r.high||'y0')[0]:roofBase({...r}).alongX?'y':'x'
 }));
 const layout=levels.map((lv,i)=>{
  const rooms=levelArr(i,'rooms').filter(r=>!r.porch&&(i||groundFloorType(r,F)!=='slab'));
  const x=Math.min(...rooms.map(r=>r.x)),y=Math.min(...rooms.map(r=>r.y));
  const w=Math.max(...rooms.map(r=>r.x+r.w))-x,h=Math.max(...rooms.map(r=>r.y+r.h))-y;
  const floor=!i&&foundation?.girders.length?(foundation.gAlongY?'x':'y'):w<h?'x':'y';
  return {floor,x:rooms.length?x:0,y:rooms.length?y:0}
 });
 function ceilingAxis(room,i){
  // Follow the roof covering the most room area, even when the room
  // itself is a narrow hall or perpendicular to the rest of the house.
  let best=0,axis=layout[i].floor;
  for(const {r,axis:run} of roofRuns){
   const level=r.onLv||0;
   if(level>i||level<i-1)continue;
   const dx=Math.min(r.x1,room.x+room.w)-Math.max(r.x0,room.x);
   const dy=Math.min(r.y1,room.y+room.h)-Math.max(r.y0,room.y);
   if(dx>0&&dy>0&&dx*dy>best){best=dx*dy;axis=run}
  }
  return axis
 }
 return (kind,i,room,bearingAxis)=>{
  const pref=joistSettings(levels[i],kind);
  const axis=pref.axis!=='auto'?pref.axis:kind==='ceiling'?ceilingAxis(room,i):bearingAxis||layout[i].floor;
  const cross=axis==='x'?'y':'x';
  return {axis,spacing:pref.spacing,offset:layout[i][cross]-mid[cross],component:cross==='x'?rv.x:rv.z}
 }
}

// Project a fixed plan grid onto the actual cut. Neither a reversed
// sight line nor a split at a partition should restart the spacing.
function sectionJoistEnds({component,offset,spacing},a,b,width){
 if(Math.abs(component)<1e-6)return [];
 const pitch=spacing/12,half=width/(2*Math.abs(component)),out=[];
 const origin=offset/component,step=pitch/Math.abs(component);
 for(let k=Math.ceil((a+half-origin)/step);k<=(b-half-origin)/step;k++){
  const x=origin+k*step;
  out.push([x-half,x+half])
 }
 return out
}
