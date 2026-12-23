function createTileEditor({
 model,level,hasScene,LVL,exButton,snapshot,commit,roomFloor,showerFinish,showerSettings,floorTileSettings,
tileLayouts,tileSizes,tileLooks,tileRecipe,tileMaterials,tileMaterial,FLOOR_FIN,schedule3d,render3,hidden3d
}){
function tileEditor(title,field,owner,projectEdit=null){
 const project=!!projectEdit,isFloor=field==='floor',isWall=field==='wallTile',prop=field+'Design';
 const root=document.createElement('div');root.className='tile-gallery';root.dataset.tileField=field;
 const name=document.createElement('div');name.className='trim-label';name.textContent=title;root.append(name);
 const preview=document.createElement('canvas');preview.width=384;preview.height=104;root.append(preview);
 const rows=document.createElement('div');rows.className='tile-fields';root.append(rows);
 const getKey=()=>isFloor?(project?model().interior?.tile||'tile':roomFloor(owner).finish):isWall?showerFinish(owner):owner.panTile||model().interior?.panTile||'mosaic';
 let key=getKey(),custom=project?model().interior?.[prop]:owner[prop]||((isFloor?floorTileSettings(owner):showerSettings(owner,field)));
 if(!key&&isWall){
  const s=model().interior||{};
  custom={color:s.shower||'#ebe9e3',grout:s.grout||'#a6a49d',shape:s.tileSize==='square'?'square':'rectangle',size:s.tileSize==='large'?'12x24':s.tileSize==='square'?'12':'6x12'}
 }
 if(!Object.hasOwn(tileLooks,key))key=isFloor?'limestone':'pearl';
 let d=tileRecipe(key,custom),legacyBefore=null;
 const reset=exButton('Reset',()=>{
  const before=snapshot();
  if(project){
   const s=model().interior||{};delete s[prop];delete s[isFloor?'tile':field];
   if(isWall){delete s.shower;delete s.tileSize;delete s.grout}
   projectEdit(before);root.replaceWith(tileEditor(title,field,{},projectEdit))
  }else{delete owner[prop];delete owner[field];commit(before)}
 });
 if(project||owner[prop]||owner[field])name.append(reset);
 function store(){
  const obj=project?(model().interior??={}):owner;
  obj[isFloor&&project?'tile':field]=key;
  obj[prop]={...d}
 }
 function apply(){
  const before=legacyBefore||snapshot();legacyBefore=null;store();
  if(project)projectEdit(before);else commit(before)
 }
 function swatch(){
  const mat=tileMaterial(owner,field,key,d);
  const tex=mat.map,c=preview.getContext('2d'),scale=preview.width/36;
  const w=scale*12/tex.repeat.x,h=scale*12/tex.repeat.y;
  for(let x=0;x<preview.width;x+=w)for(let y=0;y<preview.height;y+=h)c.drawImage(tex.image,x,y,w,h);
  return mat
 }
 function redraw(){
  rows.replaceChildren();
  const fieldRow=(label,id,input)=>{
   const l=document.createElement('label');l.textContent=label;input.dataset.param=id;
   l.append(input);rows.append(l)
  };
  function select(label,id,options,value){
   const input=document.createElement('select');
   for(const [k,v] of Object.entries(options))input.add(new Option(v,k));
   input.value=value;
   input.onchange=()=>{
    const v=input.value;
    if(id==='look'){key=v;d=tileRecipe(key)}
    else if(id==='shape'&&v==='round')d=tileRecipe(key,{...d,shape:v,size:'1',pattern:'running'});
    else d=tileRecipe(key,{...d,[id]:v});
    redraw();apply()
   };
   fieldRow(label,id,input)
  }
  const looks=Object.fromEntries(Object.keys(tileLooks).map(k=>[k,FLOOR_FIN[k][1]]));
  select('Starting tile','look',looks,key);
  select('Shape','shape',{square:'Square',rectangle:'Rectangle',hex:'Hexagon',round:'Penny round'},d.shape);
  select('Pattern','pattern',tileLayouts[d.shape],d.pattern);
  const sizes=tileSizes[d.shape].filter(s=>!['3x8','6x9'].includes(s)||!['basket','herring'].includes(d.pattern));
  select('Size','size',Object.fromEntries(sizes.map(s=>[s,s.split('x').join('\u2033 \u00d7 ')+'\u2033'])),d.size);
  function color(label,id){
   const input=document.createElement('input');input.type='color';input.value=d[id];
   let frame;
   input.oninput=()=>{
    d[id]=input.value;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
     frame=0;if(!root.isConnected)return;
     const sample=swatch();
     // Older surrounds use separate boxes for grout and tile. Switch those
     // meshes once at the start of the drag, preserving the original for undo.
     if(isWall&&!showerFinish(owner)){
      legacyBefore=snapshot();store();schedule3d()
     }
     if(project){
      // Paint once and copy to linked surfaces. Leave the model untouched
      // until change so a color drag costs one undo step and one rebuild.
      LVL().forEach((story,i)=>{
       const current=i===level()?model():story;
       for(const item of (isFloor?current.rooms:current.fix)||[]){
        if(item[prop]||(item[field]&&!(isFloor&&item.floor==='ceramic')))continue;
        const target=tileMaterials.get(item)?.[field];
        if(!target)continue;
        const ctx=target.map.image.getContext('2d');
        ctx.resetTransform();ctx.drawImage(sample.map.image,0,0);
        target.map.repeat.copy(sample.map.repeat);target.map.needsUpdate=true;
        delete target.userData.tileSignature
       }
      })
     }
     if(hasScene()&&!hidden3d())render3(true)
    })
   };
   input.onchange=()=>{cancelAnimationFrame(frame);frame=0;d[id]=input.value;swatch();apply()};
   fieldRow(label,id,input)
  }
  color('Tile color','color');color('Grout color','grout');
  if(d.pattern==='check')color('Second tile','second');
  swatch()
 }
 redraw();return root
}

return {
 tileEditor
}
}
