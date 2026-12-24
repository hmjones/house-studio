// One local drafting preference. Model coordinates and typed dimensions
// remain exact. Round the displacement once, from the start of the gesture.
function createMovementControl(fmtIn){
 const steps=[1/16,1/8,1/4,1/2,1,2,3,6],key='hs-movement';
 let inches=1,snap=true;
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(steps.includes(saved?.inches))inches=saved.inches;
  if(saved?.snap===false)snap=false
 }catch{}
 const label=n=>n<1?'1/'+1/n+'″':n+'″';
 const step=(value,start=0)=>{
  const d=value-start,count=Math.round(Math.abs(d)*12/inches+1e-9);
  return start+Math.sign(d)*count*inches/12
 };
 const nudge=shift=>inches*(shift?6:1)/12;
 const panel=document.getElementById('move-options'),check=panel.querySelector('input');
 const buttons=[],choices=panel.querySelector('.move-steps');
 let trigger;
 function sync(){
  for(const btn of buttons){
   btn.querySelector('span').textContent=label(inches);
   btn.setAttribute('aria-label','Movement increment, '+label(inches));
   btn.title='Movement increment · '+label(inches)+(snap?' · Exact snaps on':' · Step only')
  }
  for(const opt of choices.children)opt.setAttribute('aria-pressed',+opt.value===inches);
  check.checked=snap;
  panel.querySelector('output').textContent=fmtIn(inches*6)
 }
 function save(){
  try{localStorage.setItem(key,JSON.stringify({inches,snap}))}catch{}
  sync();panel.hidePopover();trigger?.focus({preventScroll:true})
 }
 for(const n of steps){
  const opt=document.createElement('button');
  opt.type='button';opt.value=n;opt.textContent=label(n);
  opt.onclick=()=>{inches=n;save()};
  choices.append(opt)
 }
 check.onchange=()=>{snap=check.checked;save()};
 for(const parent of ['stage','view']){
  const btn=document.createElement('button');
  btn.className='move-step';btn.type='button';
  btn.innerHTML='Move <span></span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  btn.popoverTargetElement=panel;
  btn.onclick=()=>{trigger=btn;requestAnimationFrame(position)};
  document.getElementById(parent).append(btn);buttons.push(btn)
 }
 function position(){
  if(!trigger||!panel.matches(':popover-open'))return;
  const box=trigger.getBoundingClientRect(),w=panel.offsetWidth;
  if(!box.width)return panel.hidePopover();
  const left=trigger===buttons[0]?box.right-w:box.left;
  panel.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';
  panel.style.top=Math.max(8,box.top-panel.offsetHeight-10)+'px'
 }
 panel.addEventListener('toggle',()=>{
  for(const btn of buttons)btn.setAttribute('aria-expanded',btn===trigger&&panel.matches(':popover-open'));
  position()
 });
 // Keep menu keystrokes out of the editor's selection and nudge handlers.
 window.addEventListener('keydown',e=>{
  if(!panel.matches(':popover-open'))return;
  e.stopImmediatePropagation();
  if(e.key==='Escape'){e.preventDefault();panel.hidePopover();trigger.focus({preventScroll:true})}
 },true);
 const resize=new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries)target.classList.toggle('narrow-move',contentRect.width<(target.id==='stage'?880:710));
  position()
 });
 for(const btn of buttons)resize.observe(btn.parentNode);
 sync();
 return {step,nudge,guides:e=>snap&&!e?.altKey}
}
