function createInspectorLayout({
 model,refreshHighlight,insp,esc,fmt,LVL,RF,DM,PORCH_PARTS,porchSection,selectedDormerLevel,segHTML,bindSeg,porchGroup,porchSig,porchStep,porchWings,exDeck,porchMain,porchHeightControl,hipControls,interiorPaintFields,exteriorPages,sxClose
}){
function pairFields(){const rows=[...insp.querySelectorAll(':scope > .f')];let i=0;
 const short=r=>{const inp=r.querySelector('input[type=text]');return inp&&inp.id!=='ohead'&&r.children.length===2&&!r.querySelector('.seg,.sx,textarea,select')&&(r.querySelector('label').textContent.length<=18)};
 while(i<rows.length-1){const a=rows[i],b=rows[i+1];if(short(a)&&short(b)&&a.nextElementSibling===b){const w=document.createElement('div');w.className='f2';a.before(w);w.append(a,b);i+=2}else i++}}
// the panel holds settings, not instructions: how-to phrases in the subtitle and explanatory notes are left out (warnings stay)
function tidyInsp(){const how=/\b(drag|click|select|type|press|hold|edit|pick|use|move|delete|shift|double)\b/i;
 insp.querySelectorAll('.sub').forEach(el=>{const parts=el.innerHTML.split(' · ').filter(t=>!how.test(t.replace(/<[^>]+>/g,'')));if(parts.length)el.innerHTML=parts.join(' · ');else el.remove()});
 insp.querySelectorAll('p.note').forEach(el=>{const st=el.getAttribute('style')||'';if(!/color/.test(st))el.remove()})}
// Orthographic roof thumbnails share a footprint, camera and fascia depth.
function roofGlyph(shape){
 const point=(x,y,h=0)=>[4+36*x+20*y,21+8*x-11*y-h];
 const high=shape==='shed'?8:0,A=point(0,0,high),B=point(1,0),C=point(1,1),D=point(0,1,high);
 const F=point(.5,0,12),R=point(.5,1,12),L=point(.23,.5,11),H=point(.77,.5,11);
 const face=(pts,tone=0)=>`<polygon points="${pts.join(' ')}" fill="currentColor" fill-opacity="${tone}"/>`;
 const fascia=(p,q)=>face([p,q,[q[0],q[1]+3],[p[0],p[1]+3]],.1);
 if(shape==='none')return '<path d="M15 33 49 7"/><rect x="10" y="10" width="44" height="20" rx="1" stroke-dasharray="4 4"/>';
 if(shape==='house')return '<path d="M6 19 25 5 44 19M11 16V34H39V16M39 19H54V34H39M22 34V22H30V34"/>';
 const front=shape==='gable'?[A,F,B]:[A,B];
 let art=face([...front,point(1,0,-8),point(0,0,-8)],.02)+face([B,C,point(1,1,-8),point(1,0,-8)],.08)+fascia(B,C);
 if(shape==='gable')art+=face([F,R,C,B],.12)+fascia(A,F)+fascia(F,B);
 else if(shape==='hip')art+=face([A,L,H,B],.04)+face([B,H,C],.14)+fascia(A,B);
 else art+=face([A,B,C,D],.04)+fascia(A,B);
 return art
}
function propIcon(k){
 const paths={straight:'M8 4H56V18H8Z M19 18V36H45V18 M19 24H45 M19 30H45',wrap:'M8 4H56V18H8Z M21 18V24H43V18 M15 18V30H49V18 M9 18V36H55V18',return:'M18 4H46V18H18Z M13 4V24H51V4 M8 4V30H56V4 M3 4V36H61V4',pdeck:'M2 10 12 5 22 10 12 15Z M2 14 12 19 22 14',pstep:'M3 20h18V4h-6v5h-5v5H5v6',pbeam:'M3 6H21V11H3Z M5 11V20M19 11V20',pbracket:'M4 20V4H20V7H7V20Z M7 18Q8 9 18 7',pceil:'M3 18V6H21V18M3 9H21M12 9V13M9 15Q12 11 15 15Z',prail:'M3 19V5M21 19V5M3 8H21M3 16H21M9 8V16M15 8V16',roof:'M2 16 8 7H16L22 16Z M2 18H22 M8 7 12 16 16 7'};
 return `<svg aria-hidden="true" viewBox="0 0 ${k[0]==='p'||k==='roof'?'24 24':'64 40'}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${paths[k]?'<path d="'+paths[k]+'"/>':roofGlyph(k)}</svg>`
}
function propSection(label){
 const el=document.createElement('div');el.className='sec';el.textContent=label;return el
}
// Retain the original controls and change handlers, including validation and history.
function shapeOptions(src){
 if(!src)return;
 const native=src.tagName==='SELECT',steps=src.id==='pst';
 const options=native?[...src.options]:[...src.querySelectorAll('[data-v]')];
 const grid=document.createElement('div'),row=src.closest('.f');
 grid.className='choices'+(options.length===4?' four':'');
 const title=steps?'Step layout':'Roof shape';
 grid.setAttribute('role','group');grid.setAttribute('aria-label',title);
 for(const opt of options){
  const key=native?opt.value:opt.dataset.v,btn=document.createElement('button');
  btn.type='button';btn.title=opt.textContent;btn.dataset.shape=key;
  btn.setAttribute('aria-pressed',native?opt.selected:opt.getAttribute('aria-selected'));
  btn.innerHTML=propIcon(key)+esc(({house:'House',none:'None',return:'Wrap'})[key]||opt.textContent);
  btn.onclick=()=>{
   if(btn.getAttribute('aria-pressed')==='true')return;
   if(native){src.value=key;src.dispatchEvent(new Event('change',{bubbles:true}))}else opt.click()
  };
  grid.append(btn)
 }
 row.classList.add('visual-source');row.before(propSection(title),grid)
}
let propKey='',propPage='Design';

const sectionLabels={
 cab:'Cabinets',cabgrp:'Cabinets',fix:'Bath',dwin:'Window',
 fdn:'Foundation',foundationPart:'Foundation',girder:'Foundation',
 lot:'Site',drive:'Site',gvent:'Opening',ppost:'Porch',furn:'Furniture',
 vp:'View on sheet',sheet:'Sheet',note:'Text',dim:'Dimension',stair:'Stairs',
 sep:'Rooms',gable:'Gable wall',post:'Column',chim:'Chimney'
};

function sectionLabel(sel,tool,fdnView){
 if(!sel){
  if(tool==='select'||tool==='pan')return 'Project';
  return document.querySelector('#ribbon .tool[data-tool="'+tool+'"]')
   ?.closest('.pane')?.querySelector('.dtitle')?.textContent||'Project'
 }
 const {kind,id}=sel;
 if(kind==='wall'&&fdnView)return 'Level 1 · Wall above';
 if(PORCH_PARTS[kind]||(kind==='room'&&model().rooms.find(r=>r.id===id)?.porch))return 'Porch';
 if(sectionLabels[kind])return sectionLabels[kind];
 const opening=kind==='opening'&&model().openings.find(o=>o.id===id);
 if(opening?.type==='opening')return 'Open passage';
 const name=opening?.type||kind;
 return name[0].toUpperCase()+name.slice(1)
}

function layoutInspector({sel,tool,fdnView,typeEdit,curLv}){
 tidyInsp();
 pairFields();
 const h=insp.querySelector('h4');
 if(h&&!insp.querySelector('.eye')){
  const eye=document.createElement('div');
  eye.className='eye';
  eye.textContent=sectionLabel(sel,tool,fdnView);
  h.before(eye)
 }
 if(!sel||!h||typeEdit){propKey='';return}
 const key=sel.kind+'|'+sel.id;
 if(key!==propKey){propKey=key;propPage='Design'}
 const k=sel.kind,find=s=>insp.querySelector(s),part=PORCH_PARTS[k];
 const pr=model().rooms.find(r=>r.porch&&r.id===(k==='roof'?RF(sel.id)?.porchOf:porchSection(sel)));
 const whole=k==='room'&&pr;
 if((whole&&!find('[data-porch-part]'))||(part&&!pr))return;
 const eye=find('.eye'),parent=find('#pwhole,#ppor,#roofPorch,#dsall,#dsdall,#dwall2');
 if(eye&&(pr||parent||['dgroup','wall','opening','room','roof'].includes(k))){
  eye.textContent=LVL()[selectedDormerLevel(sel)??curLv]?.name||'';
  if(parent){
   const link=document.createElement('button');link.type='button';link.textContent=pr?.name||'Dormer';
   link.onclick=()=>parent.click();eye.append(' › ',link)
  }else if(!whole)eye.append(' › ',({dgroup:'Dormer',room:'Room',roof:'Roof',wall:'Wall',opening:'Opening'})[k]||'')
 }
 const materials=document.createElement('div'),details=document.createElement('div');
 const move=(selector,target)=>{for(const el of insp.querySelectorAll(selector)){const row=el.closest('.f2,.acts')||el.closest('.f')||el;target.append(row)}};
 if(whole||part){
  const deck=find('[data-controls="pdeck"]'),cover=find('[data-controls="pceil"]'),support=find('[data-controls~="pbeam"]'),steps=find('[data-controls="pstep"]');
  if(deck){
   if(whole)move('#rname',details);
   deck.prepend(propSection('Dimensions'))
  }
  if(cover){
   shapeOptions(find('#proof'));
   const roof=model().roofs.find(q=>q.porchOf===pr.id),pitch=find('#ppi')?.closest('.f');
   if(pitch&&roof){
    const pair=document.createElement('div');pair.className='f2';pitch.before(pair);pair.append(pitch);
    pair.insertAdjacentHTML('beforeend','<div class="f"><label>Overhang</label>'+segHTML('porchOv',[0,.5,1,1.5,2].map(v=>[v,v?fmt(v):'None']),roof.ov)+'</div>');
    bindSeg('porchOv',v=>{
     const ids=new Set(porchGroup(pr).map(p=>p.id));
     for(const q of model().roofs)if(ids.has(q.porchOf)){q.ov=+v;q.__sig=porchSig(q)}
    })
   }
  }
  if(support&&pr.roof==='none')support.remove();
  else if(support){
   support.prepend(propSection('Supports'));
   if(whole)details.append(support)
  }
  if(whole){
   const rail=find('[data-controls="prail"]');rail.prepend(propSection('Railing'));details.append(rail);
   const links=find('[data-porch-part]').parentElement;
   links.className='parts-list';links.removeAttribute('style');
   const val={roof:model().roofs.find(q=>q.porchOf===pr.id)?.type,pstep:porchStep(pr)?.ends.some(e=>e.back)?'Wrap':({none:'None',wrap:'Flared'})[pr.st?.type]||'Straight',prail:rail.querySelector('#prail .sxb span')?.textContent,pbeam:pr.support==='brackets'?'Wall brackets':'Columns',pbracket:support.querySelector('#pbrstyle')?.selectedOptions[0]?.textContent,pdeck:exDeck(porchMain(pr)||pr).value.name,pceil:'Beadboard'};
   if(porchWings(pr).length&&pr.roof==='hip')val.roof='hip';
   for(const id of ['roof','pstep','pdeck','pbeam','pbracket','prail','pceil']){
    const b=links.querySelector('[data-porch-part="'+id+'"]');if(!b)continue;
    const value=val[id]||'';
    b.innerHTML=propIcon(id)+esc(id==='pbeam'?'Supports':b.textContent)+'<span>'+esc(value.charAt(0).toUpperCase()+value.slice(1))+'</span>';links.append(b)
   }
   cover.after(propSection('Porch parts'),links);
   details.append(steps);move('#del',details)
  }
  if(steps){
   steps.querySelector('.eyeb')?.remove();shapeOptions(steps.querySelector('#pst'));
   const dims=steps.querySelector('.f2');if(dims)dims.before(propSection('Dimensions'))
  }
 }else if(k==='roof'||k==='dormer'){
  shapeOptions(find('#rt,#dty'));
  move('#rgt',materials);
  if(k==='roof'){
   const build=[...insp.children].find(el=>el.matches('.sec')&&el.textContent!=='Roof shape');
   for(let el=build;el;){const next=el.nextElementSibling;details.append(el);el=next}
  }else move('#dtl,#dtz,#dtp',details)
 }else if(k==='room'){
  const start=[...insp.children].find(el=>el.matches('.eyeb')&&el.textContent==='Finishes');
  for(let el=start;el;){const next=el.nextElementSibling;materials.append(el);if(el.querySelector('#room-trim'))break;el=next}
  move('#rmeas',details)
 }else if((k==='opening'||k==='dwin')&&!find('#passageHead')){
  move('#osa,#oux,#ouy,#ogx,#ogy,#dsa,#dux,#dgx,#dgy,#ohdr,#osil,.masonry-note,[id^=ouh],[id^=ougy]',details)
 }else if(k==='wall')move('#wthru,.wall-thru-note,#weave,#wgab',details);
 else if(k==='cabgrp'){
  move('.island-mats',materials);move('.island-build,#cgun',details)
 }else if(k==='cab'){
  if(find('#hoodFinish')){materials.append(propSection('Range hood'));move('#hoodFinish',materials)}
  move('.cu-materials',materials);move('.cu-details',details)
 }
 else if(k==='stair')move('.eyeb,#stprofile,#strailfin,#stbal,#stnw,#strl,#strr',details);
 if(whole||k==='roof'||k==='pceil'){
  const roof=k==='roof'?RF(sel.id):model().roofs.find(q=>q.porchOf===pr.id);
  if(pr&&roof)porchHeightControl(pr,find('#proof,#rt'));
  hipControls(roof,pr,find('#ppi,#rpi'))
 }
 if(k==='dormer')hipControls(DM(sel.id),null,find('#dpi'));
 if(k==='fix')move('.tile-gallery,#fxfinish',materials);
 interiorPaintFields(materials,k);
 exteriorPages(materials,k,pr,whole);
 if(!materials.children.length&&!details.children.length)return;
 mountTabs(h,materials,details)
}

function mountTabs(h,materials,details){
 const tabs=document.createElement('div'),design=document.createElement('div');
 tabs.className='prop-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Properties');
 const sub=h.nextElementSibling?.matches('.sub')?h.nextElementSibling:h;
 while(sub.nextElementSibling)design.append(sub.nextElementSibling);
 insp.append(tabs);
 const pages=[['Design',design],['Materials',materials],['Details',details]].filter(([,el])=>el.children.length);
 const show=name=>{
  propPage=name;
  sxClose();
  pages.forEach(([label,page],idx)=>{
   page.hidden=label!==name;
   tabs.children[idx].setAttribute('aria-pressed',label===name)
  })
 };
 for(const [name,page] of pages){
  page.className='prop-page';const btn=document.createElement('button');btn.type='button';btn.textContent=name;
  btn.onclick=()=>{show(name);insp.scrollTop=0;refreshHighlight()};tabs.append(btn);insp.append(page)
 }
 show(pages.some(([name])=>name===propPage)?propPage:'Design')
}

const showingMaterials=()=>propPage==='Materials';
const resetInspectorPage=()=>{propPage='Design'};

return {
 layoutInspector,propSection,showingMaterials,resetInspectorPage
}
}
