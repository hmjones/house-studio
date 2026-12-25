// The page and its viewports stay in paper units. Only the outer SVG camera
// changes while navigating, so zooming never recaptures a drawing.
function createSheetCanvas(el,{onZoom,onSelect,onMove,panTool}){
 const surface=el.querySelector('.shvw'),content=el.querySelector('.shvc');
 let width=0,height=0,w=0,h=0,fitScale=1,k=1,x=0,y=0,fitted=true;
 let drag=null;
 const pointers=new Map();
 function paint(){
  surface.setAttribute('viewBox',[-x/k,-y/k,w/k,h/k].join(' '));
  onZoom(k)
 }
 function fit(){
  k=fitScale;fitted=true;
  x=(w-width*k)/2;y=(h-height*k)/2;
  paint()
 }
 function resize(reset=false){
  const W=surface.clientWidth,H=surface.clientHeight;
  if(!W||!H||!width||!height)return;
  x+=(W-w)/2;y+=(H-h)/2;w=W;h=H;
  fitScale=Math.max(.01,Math.min((w-48)/width,(h-112)/height));
  if(reset||fitted)fit();else paint()
 }
 new ResizeObserver(()=>resize()).observe(surface);
 function page(svg,W,H,reset){
  content.innerHTML=svg;
  const changed=width!==W||height!==H;
  width=W;height=H;
  resize(reset||changed)
 }
 function zoom(f,cx=w/2,cy=h/2,dx=0,dy=0){
  const next=Math.max(fitScale*.5,Math.min(12,k*f));
  x=cx-(cx-x)*next/k+dx;y=cy-(cy-y)*next/k+dy;
  k=next;fitted=false;paint()
 }
 function local(e){
  const b=surface.getBoundingClientRect();
  return {x:e.clientX-b.left,y:e.clientY-b.top}
 }
 function point(cx,cy){
  const p=local({clientX:cx,clientY:cy});
  return {x:(p.x-x)/k,y:(p.y-y)/k}
 }
 surface.addEventListener('wheel',e=>{
  e.preventDefault();
  if(drag)return;
  const p=local(e),pinch=e.ctrlKey||e.metaKey;
  const unit=e.deltaMode===1?16:e.deltaMode===2?h:1;
  if(!pinch&&(e.deltaX||e.shiftKey))zoom(1,0,0,-e.deltaX*unit,-e.deltaY*unit);
  else zoom(Math.exp(-e.deltaY*unit*(pinch?.012:.0018)),p.x,p.y)
 },{passive:false});
 surface.addEventListener('contextmenu',e=>e.preventDefault());
 function cancel(){
  drag?.group?.removeAttribute('transform');
  drag=null;pointers.clear();surface.classList.remove('panning')
 }
 function pair(){
  const [a,b]=pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 surface.addEventListener('pointerdown',e=>{
  if(e.button>2||pointers.size>=2)return;
  e.preventDefault();
  surface.setPointerCapture(e.pointerId);
  const p=local(e);
  pointers.set(e.pointerId,p);
  if(pointers.size===2){
   drag?.group?.removeAttribute('transform');drag={pinch:true};surface.classList.add('panning');return
  }
  const select=e.button===0&&!panTool(),group=select?e.target.closest('[data-vp]'):null;
  if(group)onSelect(group.dataset.vp);
  drag={p,x,y,select,group};
  surface.classList.toggle('panning',!group)
 });
 surface.addEventListener('pointermove',e=>{
  if(!drag||!pointers.has(e.pointerId))return;
  const p=local(e);
  if(pointers.size===2){
   const a=pair();pointers.set(e.pointerId,p);const b=pair();
   zoom(b.d/a.d,a.x,a.y,b.x-a.x,b.y-a.y);return
  }
  pointers.set(e.pointerId,p);
  let dx=p.x-drag.p.x,dy=p.y-drag.p.y;
  if(!drag.moved&&Math.hypot(dx,dy)<3)return;
  drag.moved=true;
  if(!drag.group){
   x=drag.x+dx;y=drag.y+dy;fitted=false;paint();return
  }
  if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0}
  drag.delta=onMove(drag.group.dataset.vp,dx/k,dy/k,false);
  if(drag.delta)drag.group.setAttribute('transform','translate('+drag.delta.join(' ')+')')
 });
 surface.addEventListener('pointerup',e=>{
  if(!drag||!pointers.delete(e.pointerId))return;
  if(pointers.size){drag={p:[...pointers.values()][0],x,y};return}
  const d=drag;cancel();
  if(d.delta)onMove(d.group.dataset.vp,...d.delta,true);
  else if(d.select&&!d.moved&&!d.group)onSelect(null)
 });
 surface.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))cancel()});
 surface.addEventListener('pointercancel',cancel);
 return {page,fit,zoom,point,cancel,get busy(){return !!drag}}
}
