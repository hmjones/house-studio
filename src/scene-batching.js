function createSceneBatching({
 kitchenPart,mergeByPart,porchSection
}){
function merge3d(R3){const G=R3.group;G.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(G.matrixWorld).invert(),bins=new Map(),lbins=new Map(),mx=new THREE.Matrix4();
 G.traverse(o=>{if(!o.visible||o.userData.merged)return;
  if(o.isMesh&&o.userData.base&&!Array.isArray(o.material)&&o.material===o.userData.base&&o.geometry&&o.geometry.attributes.position){const tg=o.userData.tag,k=[o.material.uuid,o.castShadow?1:0,o.receiveShadow?1:0,o.renderOrder,mergeByPart(tg)?tg.kind+':'+tg.id:tg&&tg.kind==='roof'?(tg.rid||tg.id):porchSection(tg)].join('|');/* each roof merges on its own, so Lines can tell two roofs apart where they meet */(bins.get(k)||bins.set(k,[]).get(k)).push(o)}
  else if(o.isLineSegments&&!o.userData.base&&o.geometry&&o.geometry.attributes.position&&!o.geometry.index){const t=o.userData.tag,k=o.material.uuid+'|'+o.renderOrder+(kitchenPart(t)?'|'+t.kind+':'+t.id:'');(lbins.get(k)||lbins.set(k,[]).get(k)).push(o)}});
 // Write transformed vertices straight into the final buffers. Keep the
 // originals available for picking and individual selection highlights.
 const v=new THREE.Vector3(),normal=new THREE.Matrix3();
 function batch(parts,names){
  const count=parts.reduce((n,{geometry:g})=>n+(g.index||g.attributes.position).count,0);
  const result=new THREE.BufferGeometry();
  for(const name of names){
   const width=parts[0].geometry.attributes[name].itemSize;
   result.setAttribute(name,new THREE.BufferAttribute(new Float32Array(count*width),width))
  }
  let offset=0;
  for(const o of parts){
   const {index,attributes}=o.geometry;
   const size=(index||attributes.position).count;
   mx.multiplyMatrices(inv,o.matrixWorld);
   if(result.attributes.normal)normal.getNormalMatrix(mx);
   for(const name of names){
    const src=attributes[name],dst=result.attributes[name];
    for(let i=0;i<size;i++){
     const j=index?index.getX(i):i;
     if(name==='uv')dst.setXY(offset+i,src.getX(j),src.getY(j));
     else{
      v.fromBufferAttribute(src,j);
      if(name==='normal')v.applyNormalMatrix(normal);else v.applyMatrix4(mx);
      dst.setXYZ(offset+i,v.x,v.y,v.z)
     }
    }
   }
   offset+=size
  }
  return result
 }
 const out=[];
 for(const list of bins.values()){if(list.length<2)continue;const names=['position','normal','uv'].filter(n=>list[0].geometry.attributes[n]);const ok=list.filter(o=>names.every(n=>o.geometry.attributes[n]&&o.geometry.attributes[n].itemSize===list[0].geometry.attributes[n].itemSize));if(ok.length<2)continue;
  const mg=batch(ok,names);
  mg.computeBoundingSphere();const me=new THREE.Mesh(mg,ok[0].material);me.castShadow=ok[0].castShadow;me.receiveShadow=ok[0].receiveShadow;me.renderOrder=ok[0].renderOrder;me.userData.merged=true;{const t0=ok[0].userData.tag;if(mergeByPart(t0)||t0?.kind==='roof')me.userData.tag=t0;else me.userData.porchSection=porchSection(t0)}out.push(me);
  for(const o of ok){o.visible=false;o.userData.hid=true}}
 for(const list of lbins.values()){if(list.length<2)continue;const mg=batch(list,['position']);
  mg.computeBoundingSphere();const ls=new THREE.LineSegments(mg,list[0].material);ls.renderOrder=list[0].renderOrder;ls.userData.merged=true;if(kitchenPart(list[0].userData.tag))ls.userData.tag=list[0].userData.tag;out.push(ls);
  for(const o of list){o.visible=false;o.userData.hid=true}}
 for(const o of out)G.add(o);
 const m=R3.m;if(m)for(const k of['sel','selRoof','selGlass','linkRoof']){const q=m[k];if(q&&q.polygonOffsetFactor!==-2){q.polygonOffset=true;q.polygonOffsetFactor=-2;q.polygonOffsetUnits=-2;q.needsUpdate=true}}}

return {
 merge3d
}
}
