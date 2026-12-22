// Exterior light study. The editor supplies the same geometry and surface shaders.
// Environment: Meadow by Sergej Majboroda, CC0, https://polyhaven.com/a/meadow
// Sky: Evening Field by Sergej Majboroda, CC0, https://polyhaven.com/a/evening_field
const panorama=`
 uniform sampler2D grove,skyLight;
 vec3 viewOfPark(vec3 r,float blur){
  float angle=atan(r.x,-r.z)*.15915494;
  vec2 skyUV=vec2(fract(angle+.94),.5+asin(clamp(r.y,-1.,1.))*.31831);
  vec3 skyRGB=textureLod(skyLight,skyUV,blur*.5).rgb;
  vec3 ambient=pow(skyRGB,vec3(2.5))*vec3(.72,1.03,1.46);
  float window=1.-smoothstep(.08,.20,abs(angle));


  r=normalize(vec3(r.x,r.y*2.7,r.z));

  vec2 uv=vec2(fract(3.*angle+.782),.5+asin(clamp(r.y,-1.,1.))*.31831);
  vec3 rgb=textureLod(grove,uv,blur).rgb;
  vec3 light=pow(rgb,vec3(2.2));
  float grey=dot(light,vec3(.25,.6,.15));
  vec3 foliage=mix(light,vec3(grey),.34)*vec3(.92,.86,.75)+vec3(.012,.019,.025);
  float farTrees=1.-smoothstep(.29,.65,grey);
  return mix(ambient,foliage,mix(1.,farTrees,window));
 }
`;
// Project the same broken sunlight across the walls, roof and lawn.
const canopy=`
 uniform vec2 sunDrift;
 varying vec3 gardenPos;
 float treeRand(vec2 q){vec3 a=fract(q.xyx*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
 float canopyNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 h=vec4(treeRand(i),treeRand(i+vec2(1.,0.)),treeRand(i+vec2(0.,1.)),treeRand(i+1.));
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
 }
 float underTrees(){
  vec2 p= gardenPos.xz-gardenPos.y*sunDrift;
  float n=canopyNoise(p*.07)*.58+canopyNoise(p*.22)*.26+canopyNoise(p*.57)*.11+canopyNoise(p*1.2)*.05;
  float tree=smoothstep(26.,55.,length(p*vec2(.8,1.)));
  return mix(1.,.07,smoothstep(.52,.68,n+.20*tree));
 }
`;
// Bake visibility to the sky once per model. A depth atlas keeps occlusion
// under the eaves, behind columns and at foundations stable as the camera orbits.
function skyVisibility(T,renderer,scene,sky){
 const cell=sky&&renderer.capabilities.maxTextureSize>=3072?1024:512,n=cell*3;
 const atlas=new T.WebGLRenderTarget(n,n,{depthTexture:new T.DepthTexture(n,n)});
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide});
 const transforms=Array.from({length:9},()=>new T.Matrix4());
 const directions=transforms.map((_,i)=>{
  const y=(i+.55)/9,r=Math.sqrt(1-y*y),a=i*2.39996;
  return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
 });
 const uniforms={refined:{value:!!sky},sunDrift:{value:new T.Vector2(1.55,1.25)},dayOn:{value:true},skyReady:{value:!!sky},shadeAtlas:{value:atlas.depthTexture},rays:{value:directions},skyMatrix:{value:transforms}};
 uniforms.inside={value:false};
 uniforms.roomCenter={value:new T.Vector3()};
 uniforms.roomWindows={value:[new T.Vector4(),new T.Vector4(),new T.Vector4()]};
 function bake(center,size){
  const camera=new T.OrthographicCamera(-size/2,size/2,size/2,-size/2,.1,2*size);
  const prev=renderer.getRenderTarget(),old=scene.overrideMaterial,shadows=renderer.shadowMap.enabled;
  try{
   scene.overrideMaterial=depth;if(sky)sky.visible=false;renderer.shadowMap.enabled=false;
   atlas.scissorTest=true;
   directions.forEach((d,i)=>{
    camera.position.copy(center).addScaledVector(d,size);
    camera.lookAt(center);camera.updateMatrixWorld();
    transforms[i].multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    atlas.viewport.set(i%3*cell,Math.floor(i/3)*cell,cell,cell);
    atlas.scissor.copy(atlas.viewport);
    renderer.setRenderTarget(atlas);renderer.render(scene,camera)
   })
  }finally{
   renderer.setRenderTarget(prev);scene.overrideMaterial=old;if(sky)sky.visible=true;renderer.shadowMap.enabled=shadows
  }
 }
 return {uniforms,bake}
}
const occlusion=`
 uniform bool inside;
 uniform vec3 roomCenter;
 uniform vec4 roomWindows[3];
 // Broad sources approximate diffuse light from the window openings.
 // A soft ceiling bounce keeps faces turned away from the windows legible.
 vec3 roomLight(vec3 pos,vec3 n){
  vec3 delta=roomCenter-pos;
  float bounce=clamp(dot(n,delta)/sqrt(dot(delta,delta)+9.),0.,1.);
  vec3 light=vec3(.96,.94,.91)*(.88+.62*bounce);
  for(int i=0;i<3;i++){
   vec4 win=roomWindows[i];
   vec3 d=win.xyz-pos;
   float d2=dot(d,d);
   float incidence=max(0.,dot(n,d)*inversesqrt(d2+2.));
   light+=vec3(.91,.96,1.)*win.w*(.27+1.65*incidence)/(1.+.034*d2);
  }
  return light;
 }
 uniform bool dayOn,skyReady,refined;
 uniform sampler2D shadeAtlas;
 uniform mat4 skyMatrix[9];
 uniform vec3 rays[9];
 float skyAccess(vec3 n){
  if(!skyReady)return 1.;
  float blocked=0.,weight=0.;
  vec3 tangent=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 side=cross(n,tangent);
  // Keep each tap on the receiver plane so spreading the shade does not
  // introduce self-shadowing at grazing angles.
  int samples=refined?12:3;
  for(int j=0;j<9;j++){
   float w=max(0.,dot(n,rays[j]));
   weight+=w;
   vec3 a=(skyMatrix[j]*vec4(gardenPos+n*.12,1.)).xyz*.5+.5;
   if(w>.0&&min(a.x,a.y)>.002&&max(a.x,a.y)<.998){
    vec2 uv=(vec2(float(j%3),float(j/3))+a.xy)/3.;
    vec3 tx=(skyMatrix[j]*vec4(tangent,0.)).xyz*.5;
    vec3 ty=(skyMatrix[j]*vec4(side,0.)).xyz*.5;
    vec2 turn=vec2(rays[j].x,rays[j].z);
    float shade=0.;
    for(int k=0;k<samples;k++){
     float radius=(float(k)+.5)/float(samples);
     vec3 d=(tx*turn.x+ty*turn.y)*radius*1.25;
     // Do not sample the next view across an atlas boundary.
     vec2 tap=clamp(a.xy+d.xy,vec2(.001),vec2(.999));
     float delta=a.z+d.z-texture2D(shadeAtlas,uv+(tap-a.xy)/3.).r;
     shade+=smoothstep(.0004,.003,delta);
     turn=mat2(-.737369,-.67549,.67549,-.737369)*turn;
    }
    blocked+=w*shade/float(samples);
   }
  }
  return 1.-.77*blocked/max(.8,weight);
 }
`;
// One linear texture per finish. RG encodes the tangent slope, B the
// roughness, A the small-scale occlusion inside joints. Build once on upload.
const details=new WeakMap();
function finishDetail(source,kind){
 if(details.has(source))return details.get(source);
 const T=window.THREE,cv=source.image,w=cv.width,h=cv.height;
 const pixels=cv.getContext('2d').getImageData(0,0,w,h).data;
 const height=new Float32Array(w*h),data=new Uint8Array(w*h*4);
 const brick=kind==='brick'||kind==='rowlock',row=kind==='rowlock';
 const wood=kind==='lap'||kind==='bb',roof=kind==='roof';
 const bw=w/(row?12:8),bh=h/(row?1:12);
 const clamp=v=>Math.min(1,Math.max(0,v));
 for(let y=0;y<h;y++){
  const offset=Math.floor((y+.5)/bh)%2*bw*.5;
  const dy=row?100:bh*.5-Math.abs((y+.5)%bh-bh*.5);
  for(let x=0;x<w;x++){
   const i=y*w+x,j=4*i;
   const value=(pixels[j]+2*pixels[j+1]+pixels[j+2])/1020;
   let depth=value,rough=.86,ao=1;
   if(brick){
    // Same running bond and 0.34-inch joint as finishTex, independent of paint.
    const dx=bw*.5-Math.abs((x+.5+offset)%bw-bw*.5);
    const edge=clamp((Math.min(dx,dy)-1.55)/3.35);
    depth=1.75*edge*edge*(3-2*edge)+value*.64;
    rough=.96-.13*edge;ao=.83+.17*edge
   }else if(wood){
    depth=value*1.8;rough=.6
   }else{
    depth=value*(roof?3.5:2.4);rough=roof?.76:.87
   }
   height[i]=depth;
   data[j+2]=255*clamp(rough+.18*(.55-value));
   data[j+3]=255*ao
  }
 }
 for(let y=0;y<h;y++){
  const prev=((y+h-1)%h)*w,next=((y+1)%h)*w;
  for(let x=0;x<w;x++){
   const i=y*w+x,j=4*i;
   const dx=height[x===0?i+w-1:i-1]-height[x===w-1?i-w+1:i+1];
   const dy=height[next+x]-height[prev+x];
   const scale=127/Math.sqrt(4+dx*dx+dy*dy);
   data[j]=Math.round(128+dx*scale);data[j+1]=Math.round(128+dy*scale)
  }
 }
 const tex=new T.DataTexture(data,w,h);
 tex.flipY=true;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=tex.needsUpdate=true;
 source.addEventListener('dispose',()=>{tex.dispose();details.delete(source)});
 details.set(source,tex);return tex
}
function detailShader(shader,kind,map){
 const roof=!!shader.uniforms.shakes;
 const source=roof?shader.uniforms.shakes.value:map;
 if(!source?.image?.getContext||(!roof&&!['brick','rowlock','stone','lap','bb','shingle'].includes(kind)))return;
 shader.uniforms.finishDetail={value:finishDetail(source,roof?'roof':kind)};
 shader.fragmentShader='uniform sampler2D finishDetail;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
  #include <normal_fragment_maps>
  vec2 detailUV=${roof?'course/vec2(11.,8.67)':'vMapUv'};
  vec4 finishTexel=texture2D(finishDetail,detailUV);
  // Use the real surface gradients, including mirrored UVs and swept roofs.
  vec3 dxP=dFdx(-vViewPosition),dyP=dFdy(-vViewPosition);
  vec2 dxUV=dFdx(detailUV),dyUV=dFdy(detailUV);
  vec3 tx=cross(dyP,normal),ty=cross(normal,dxP);
  vec3 tangent=tx*dxUV.x+ty*dyUV.x,bitangent=tx*dxUV.y+ty*dyUV.y;
  if(dayOn${roof?'&&face.y>.08':''}){
   vec2 slope=finishTexel.rg*2.-vec2(256./255.);
   normal=normalize(normal+faceDirection*(slope.x*tangent*inversesqrt(max(1e-18,dot(tangent,tangent)))+
    slope.y*bitangent*inversesqrt(max(1e-18,dot(bitangent,bitangent)))));
   roughnessFactor=finishTexel.b;
   diffuseColor.rgb*=finishTexel.a;
  }`)
}
function dapple(m,bake,ground=false){
 if(bake.coated?.has(m)||!m.isMeshStandardMaterial)return;
 const original=m.onBeforeCompile,key=m.customProgramCacheKey();
 const kind=m.userData.fk?.split('|')[1];
 const relief=kind==='brick'||kind==='stone'||kind==='rowlock'?`
   vec2 p=vec2(abs(n.z)>abs(n.x)?gardenPos.x:gardenPos.z,gardenPos.y);
   float grain=canopyNoise(p*7.)*.58+canopyNoise(p*47.)*.42;
   float variation=canopyNoise(p*1.7);
   outgoingLight*=1.+.19*(grain-.5)+.09*(variation-.5);
 `:kind==='lap'||kind==='bb'?`
   vec2 p=vec2(abs(n.z)>abs(n.x)?gardenPos.x:gardenPos.z,gardenPos.y);
   outgoingLight*=1.+.08*(canopyNoise(p*vec2(1.4,54.))-.5);
 `:m.userData.covering?`
   outgoingLight*=1.+.16*(canopyNoise(gardenPos.xz*.83)-.5)+.10*(canopyNoise(gardenPos.xz*22.)-.5);
 `:'';
 m.onBeforeCompile=function(shader,renderer){
  original.call(this,shader,renderer);Object.assign(shader.uniforms,bake.uniforms);
  detailShader(shader,kind,m.map);
  shader.vertexShader='varying vec3 gardenPos;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\ngardenPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=canopy+occlusion+shader.fragmentShader.replace('#include <lights_fragment_end>',
   `#include <lights_fragment_end>
    if(dayOn){
     vec3 wn=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
     float canopyLight=${ground?'1.-.26*(1.-underTrees())*(1.-smoothstep(85.,190.,distance(gardenPos,cameraPosition)))':'underTrees()'};
     reflectedLight.directDiffuse*=canopyLight;
     reflectedLight.directSpecular*=canopyLight;
     float access=skyAccess(wn);
     // Warm ground reflection on walls, softer neutral fill from adjacent
     // surfaces on sheltered steps and floors. Compress the individual sky
     // samples in deep shade without lifting fully exposed surfaces.
     float up=max(wn.y,0.);
     vec3 wallFill=vec3(.165,.15,.14)*(1.-access);
     #if NUM_DIR_LIGHTS > 0
      // Approximate diffuse return from sunlit ground. Keep the sky neutral.
      vec3 sunDir=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
      float returnLight=max(0.,dot(wn,sunDir))*max(0.,sunDir.y);
      wallFill+=directionalLights[0].color*.048*returnLight*(1.-access);
     #endif
     vec3 floorFill=vec3(.47)*pow(1.-access,2.);
     vec3 skyFill=vec3(access)+mix(wallFill,floorFill,up);
     if(inside)skyFill=mix(skyFill,roomLight(gardenPos,wn),1.-smoothstep(22.,45.,distance(cameraPosition,gardenPos)));
     reflectedLight.indirectDiffuse*=skyFill;
    }`).replace('#include <opaque_fragment>',`
    if(dayOn){vec3 n=inverseTransformDirection(nonPerturbedNormal,viewMatrix);${relief}
     ${ground?'outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.68);':''}
    }
    #include <opaque_fragment>`);

 };
 m.customProgramCacheKey=()=>key+'-garden-'+(ground?'ground':kind||'plain');(bake.coated??=new WeakSet()).add(m);m.needsUpdate=true
}
export async function start({lab,R3,noise,surface,render,settle,initial,load}){
 const T=window.THREE,{scene,renderer,ground,sun,hemi,persp:camera,controls}=R3;
 document.title='Exterior study · ArchRender';
 lab.insertAdjacentHTML('beforeend',`<nav><label>Open house<input type="file" accept=".json" hidden></label><button id="front">Reset view</button><button id="capture">Save image ↓</button></nav><div role="status">Preparing light study…</div>`);
 const el=s=>lab.querySelector(s),notice=el('[role=status]');
 const map=await new T.TextureLoader().loadAsync('./vendor/meadow.webp');
 map.wrapS=T.RepeatWrapping;
 const field=await new T.TextureLoader().loadAsync('./vendor/evening.webp');
 field.wrapS=T.RepeatWrapping;
 const uniforms={grove:{value:map},skyLight:{value:field}};
 // A soft footprint adds the near-ground shadow missed by sparse sky sampling.
 const mask=document.createElement('canvas');mask.width=mask.height=1024;
 const contact=new T.CanvasTexture(mask);contact.flipY=false;
 const extent=new T.Vector3();
 function foundation(walls,b,size){
  const ctx=mask.getContext('2d'),scale=mask.width/size;
  extent.set(b.x0-5,b.y0-5,size);
  ctx.setTransform(scale,0,0,scale,-extent.x*scale,-extent.y*scale);
  ctx.clearRect(extent.x,extent.y,size,size);ctx.lineCap='round';
  ctx.beginPath();
  for(const {a,b} of walls){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
  for(const [w,blur,opacity] of [[2,1.2,.42],[1.25,.29,.63]]){
   ctx.filter='blur('+blur*scale+'px)';ctx.lineWidth=w;ctx.strokeStyle='rgba(0,0,0,'+opacity+')';ctx.stroke()
  }
  contact.needsUpdate=true
 }
 const sky=new T.Mesh(new T.SphereGeometry(840,40,24),new T.ShaderMaterial({
  uniforms,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
  fragmentShader:panorama+`
   varying vec3 dir;
   void main(){
    vec3 r=normalize(dir);r.y=r.y*1.42+.005;
    vec3 c=viewOfPark(normalize(r),1.28);
    gl_FragColor=vec4(c*.99+vec3(.009,.014,.022),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 }));
 sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
 surface(ground.material,'lawn',noise+panorama+'uniform sampler2D contactMap;uniform vec3 extent;',`
  vec2 pt=hsP.xz;
  float field=fb(pt*.13)*.55+fb(pt*1.2)*.31+.14*no(pt*22.);
  float blade=no(pt*vec2(62.,18.));
  diffuseColor.rgb=mix(vec3(.05,.082,.025),vec3(.185,.226,.076),smoothstep(.12,.92,field))*(.83+.34*blade);
 `,`
  outgoingLight*=1.-texture2D(contactMap,(hsP.xz-extent.xy)/extent.z).a;
  vec3 r=normalize(hsP-cameraPosition);
  float reach=length(hsP-cameraPosition);
  r.y=r.y*1.42+.005;
  vec3 park=viewOfPark(normalize(r),1.12);
  outgoingLight=mix(outgoingLight,park*.99+vec3(.009,.014,.022),smoothstep(119.,185.,reach));
 `,{...uniforms,contactMap:{value:contact},extent:{value:extent}});
 const bake=skyVisibility(T,renderer,scene,sky);
 dapple(ground.material,bake);
 let lamps=[],active,focus,width,depth,height;
 function pose(){
  const dist=Math.max((width+2)/(camera.aspect*1.76),height*.81)/Math.tan(.25)+depth*.5;
  camera.fov=28.65;camera.updateProjectionMatrix();
  controls.target.copy(focus);camera.position.set(focus.x+dist*-.143,ground.position.y+7.2,focus.z+dist);
  controls.update();render(true)
 }
 function open(model){
  if(!model?.walls||!model?.rooms||!model?.roofs||!(model.walls.length||model.levels?.some(l=>l.walls?.length)))throw Error('Choose a house with walls.');
  const info=load(model),b=info.bounds;
  active=model;
  width=b.x1-b.x0;depth=b.y1-b.y0;height=Math.max(8,info.top-ground.position.y);
  const size=Math.hypot(width,depth,height);
  foundation(model.walls,b,Math.max(width,depth)+10);
  focus=new T.Vector3((b.x0+b.x1)/2,ground.position.y+height*.39,(b.y0+b.y1)/2);
  controls.minDistance=3;controls.maxDistance=size*5;controls.maxPolarAngle=Math.PI*.525;
  daylight(R3,focus,size);
  for(const l of lamps){scene.remove(l);l.dispose()}
  lamps=info.lamps.slice(0,6).map(p=>{const l=new T.PointLight(0xffb262,3.7,10,2);l.position.set(...p);scene.add(l);return l});
  glazing(R3,surface,noise,uniforms);
  R3.group.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(m!==R3.m.glass)dapple(m,bake)});
  bake.bake(focus,size*1.04);
  pose();notice.hidden=true
 }
 el('#front').onclick=pose;
 el('input').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;e.target.value='';
  try{const data=JSON.parse(await f.text());open(data.model||data)}
  catch(err){console.error(err);if(active)open(active);notice.textContent='Choose a House Studio .house.json file.';notice.hidden=false}
 };
 el('#capture').onclick=()=>{
  render(false);settle();
  renderer.domElement.toBlob(blob=>{
   if(!blob)return;
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Exterior.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
 };
 try{open(initial())}catch(err){console.error(err);notice.textContent='Open a saved house to begin.'}
}
function daylight(R3,focus,size){
  const {sun,hemi,renderer}=R3;
  const sc=sun.shadow.camera,span=size*.545;
  Object.assign(sc,{left:-span,right:span,bottom:-span,top:span,near:.1,far:size*4});sc.updateProjectionMatrix();
  sun.shadow.bias=-.00012;sun.shadow.normalBias=.028;sun.shadow.radius=2.8;
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(new window.THREE.Vector3(1.55,1,1.25).normalize(),size*2);
  sun.color.setRGB(1,.713,.41);sun.intensity=6.2;
  // Keep the sky neutral on shaded horizontal faces. Sunlight supplies warmth.
  hemi.color.setRGB(.70,.70,.70);hemi.groundColor.setRGB(.71,.66,.60);hemi.intensity=1.62;
  renderer.toneMappingExposure=.94;R3.shDirty=true;
}
function glazing(R3,surface,noise,uniforms){
 // A finite tree line gives neighboring windows different views of the same
 // landscape. Project from world position so reflections span divided lights.
 R3.m.glass.transparent=true;
 surface(R3.m.glass,'garden-glass',noise+`
  uniform sampler2D grove,skyLight;
  uniform bool inside;
  uniform vec3 gardenCenter,gradePoint;
 `,'',`
  vec3 eye=normalize(hsP-cameraPosition),pane=normalize(hsN);
  float incidence=clamp(abs(dot(eye,pane)),0.,1.);
  vec3 ray=inside?eye:reflect(eye,pane);
  vec2 pos=hsP.xz-gardenCenter.xz;
  float h=hsP.y-gradePoint.y;
  vec3 parkRay=normalize(ray+vec3(pos.x,h+2.,pos.y)/62.);
  parkRay.y+=.0014*(fb(hsP.xz*.9+hsP.y*.6)-.5);
  float angle=atan(parkRay.x,-parkRay.z)*.15915494;
  vec2 uv=vec2(fract(3.*angle+.22),.5+asin(clamp(parkRay.y,-1.,1.))*.86);
  vec3 trees=pow(textureLod(grove,uv,.78).rgb,vec3(2.2));
  float luma=dot(trees,vec3(.24,.66,.10));
  float skyMask=max(smoothstep(.42,.78,trees.b),smoothstep(.39,.58,parkRay.y));
  vec3 leaves=mix(trees,vec3(luma),.64)*vec3(.74,.91,.92);
  leaves*=.42+.58*smoothstep(-.02,.12,parkRay.y);
  vec3 sky=mix(vec3(.86,.91,1.),vec3(.31,.52,.82),smoothstep(.04,.86,parkRay.y));
  vec2 skyUV=vec2(fract(angle+.94),.55+.32*max(parkRay.y,0.));
  vec3 clouds=textureLod(skyLight,skyUV,1.2).rgb;
  sky*=.54+.56*clouds*clouds;
  vec3 env=mix(leaves,sky,skyMask);
  #if NUM_DIR_LIGHTS > 0
   vec3 sunRay=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
   float facing=max(0.,dot(ray,sunRay));
   vec3 tint=directionalLights[0].color/6.2;
   env*=mix(vec3(.88,.96,1.),tint,.38);
   env+=tint*(.22*pow(facing,12.)+2.4*pow(facing,480.))*(.12+.88*skyMask);
  #endif
  float fresnel=.22+.62*pow(1.-incidence,4.);
  vec3 room=vec3(.013,.020,.025)+vec3(.015,.010,.005)*fb(hsP.xz*.52+hsP.y*.06);
  env+=vec3(.045,.056,.070)*smoothstep(-.08,.28,parkRay.y);
  diffuseColor.a=1.-.16*incidence*incidence;
  outgoingLight=room*(1.-fresnel)+env*fresnel;
  if(inside){outgoingLight=env*2.8+vec3(.12,.145,.17);diffuseColor.a=.92;}
 `,{inside:{value:false},...uniforms,gardenCenter:{value:R3.sun.target.position},gradePoint:{value:R3.ground.position}});
 R3.m.glass.needsUpdate=true
}
// Only the glass samples the panorama in the editor. Keep its own ground and sky.
export async function editorDaylight(R3,surface,noise,editor){
 const T=window.THREE,loader=new T.TextureLoader();
 const [map,field]=await Promise.all(['meadow','evening'].map(name=>loader.loadAsync('./vendor/'+name+'.webp')));
 map.wrapS=field.wrapS=T.RepeatWrapping;
 const bake=skyVisibility(T,R3.renderer,R3.scene,null);
 const focus=new T.Vector3();
 let generation=-1,size,glass;
 const panel=sunPanel(editor,R3,(az,alt)=>{
  const a=az*Math.PI/180,h=alt*Math.PI/180;
  const {sun,hemi}=R3;
  const warm=Math.min(1,alt/26.6),high=Math.max(0,(alt-26.6)/55);
  const x=Math.sin(a),z=Math.cos(a),run=Math.cos(h)*size*2;
  sun.position.set(focus.x+x*run,focus.y+Math.sin(h)*size*2,focus.z+z*run);
  sun.color.setRGB(1,.37+.343*warm+.21*high,.13+.28*warm+.41*high);
  sun.intensity=2.7+3.5*warm-1.15*high;
  hemi.intensity=1.08+.54*warm+.22*high;
  R3.renderer.toneMappingExposure=.94+.08*(1-warm)-.06*high;
  bake.uniforms.sunDrift.value.set(x,z).multiplyScalar(1/Math.tan(h));
  R3.shDirty=true
 });
 return {
  prepare(bounds,top,build){
   if(!bounds)return;
   if(glass!==R3.m.glass){
    glazing(R3,surface,noise,{grove:{value:map},skyLight:{value:field},inside:bake.uniforms.inside});
    glass=R3.m.glass
   }
   const {x0,x1,y0,y1}=bounds,base=R3.ground.position.y;
   size=Math.max(12,Math.hypot(x1-x0,y1-y0,top-base));
   focus.set((x0+x1)/2,(top+base)/2,(y0+y1)/2);
   daylight(R3,focus,size);panel.sync();
   if(generation===build)return;
   generation=build;bake.uniforms.skyReady.value=false;
   dapple(R3.ground.material,bake,true);
   R3.group.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.userData.base||o.material))if(m&&m!==glass)dapple(m,bake)
   })
  },
  enable(on,moving,zone){
   const u=bake.uniforms;
   u.refined.value=!moving;u.dayOn.value=on;panel.visible(on);
   u.inside.value=!!zone;
   if(!zone)return;
   u.roomCenter.value.set(zone.x,zone.top-1.5,zone.y);
   u.roomWindows.value.forEach((v,i)=>{
    const w=zone.windows[i];
    if(w)v.set(w.x,w.z,w.y,Math.min(1.65,Math.sqrt(w.size/22)));
    else v.set(0,0,0,0)
   })
  },
  refine(build){
   const needsDetail=!bake.uniforms.refined.value;
   bake.uniforms.refined.value=true;
   if(build!==generation||bake.uniforms.skyReady.value)return needsDetail;
   bake.bake(focus,size*1.04);bake.uniforms.skyReady.value=true;
   return true
  }
 }
}
function sunPanel(editor,R3,light){
 const presets=[['Morning',-59,24],['Midday',12,68],['Golden hour',56,14],['Evening',83,6]];
 const initial=[Math.atan2(1.55,1.25)*180/Math.PI,Math.atan2(1,Math.hypot(1.55,1.25))*180/Math.PI];
 const color=document.querySelector('#lookbtn');
 const button=document.createElement('button');
 button.id='sunbtn';button.title='Sun position';button.hidden=true;
 button.setAttribute('aria-label',button.title);button.setAttribute('aria-expanded','false');
 button.setAttribute('aria-controls','sunPanel');
 button.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></svg>';
 color.after(button);
 const box=document.createElement('section');
 box.id='sunPanel';box.hidden=true;box.setAttribute('aria-label','Sun position');
 box.innerHTML=`<header>Sun position<button title="Restore default sunlight">Reset</button></header>
  <div class="sunSky" tabindex="0" role="group" aria-label="Drag or use arrow keys to change sun direction and height">
   <svg viewBox="0 0 300 140" preserveAspectRatio="none" width="100%" height="100%">
    <path d="M0 111H300 M75 108v6m75-6v6m75-6v6" stroke="#fff" opacity=".7"/>
    <path class="arc" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="3 4"/>
    <g fill="currentColor" text-anchor="middle" font-size="10"><text x="19" y="130">Back</text><text x="83" y="130">Left</text><text x="150" y="130">Front</text><text x="217" y="130">Right</text><text x="281" y="130">Back</text></g>
   </svg><i></i>
  </div>
  <div class="sunValues"><span></span><span></span></div>
  <footer>${presets.map(([name])=>'<button>'+name+'</button>').join('')}</footer>`;
 color.closest('.mh').append(box);
 const sky=box.querySelector('.sunSky'),arc=sky.querySelector('.arc'),values=box.querySelectorAll('span'),choices=[...box.querySelectorAll('footer button')];
 let az,alt,frame=0,drag=null,owner;
 const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
 function paint(){
  light(az,alt);
  const x=16+(az+180)*268/360,y=101-(alt-4)*85/78;
  sky.style.setProperty('--sx',x/3+'%');sky.style.setProperty('--sy',y/1.4+'%');
  sky.style.setProperty('--warm',clamp(1-alt/55,0,1));
  arc.setAttribute('d','M'+(x-170)+' 111 Q'+x+' '+(2*y-111)+' '+(x+170)+' 111');
  values[0].textContent='Direction '+Math.round((az+360)%360)%360+'°';
  values[1].textContent='Height '+Math.round(alt)+'°';
  choices.forEach((b,i)=>b.setAttribute('aria-pressed',az===presets[i][1]&&alt===presets[i][2]))
 }
 function sync(){
  owner=editor.model();
  const p=owner.sunPosition;
  [az,alt]=Number.isFinite(p?.azimuth)&&Number.isFinite(p?.altitude)?[clamp(p.azimuth,-180,180),clamp(p.altitude,4,82)]:initial;
  paint()
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;drag=null;R3.sunMoving=false
 }
 function valid(){return owner===editor.model()&&editor.live()}
 function finish(){
  stop();
  if(!valid())return;
  owner.sunPosition={azimuth:az,altitude:alt};
  paint();editor.render(true);editor.save()
 }
 function open(on){
  box.hidden=!on;button.setAttribute('aria-expanded',String(on));
  if(on){sync();sky.focus({preventScroll:true})}
 }
 button.onclick=()=>open(box.hidden);
 document.addEventListener('pointerdown',e=>{
  if(!box.hidden&&!box.contains(e.target)&&!button.contains(e.target))open(false)
 },true);
 box.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'){open(false);button.focus()}
 });
 sky.onkeydown=e=>{
  const step=e.shiftKey?10:1;
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();stop();
  az=clamp(az+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0),-180,180);
  alt=clamp(alt+(e.key==='ArrowDown'?-step:e.key==='ArrowUp'?step:0),4,82);finish()
 };
 function preview(){
  frame=0;if(!valid()){stop();return}
  R3.sunMoving=true;paint();editor.render(true)
 }
 function move(e){
  if(e.pointerId!==drag)return;
  const r=sky.getBoundingClientRect();
  az=clamp(((e.clientX-r.left)/r.width*300-16)*360/268-180,-180,180);
  alt=clamp(4+(101-(e.clientY-r.top)/r.height*140)*78/85,4,82);
  if(!frame)frame=requestAnimationFrame(preview)
 }
 sky.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  stop();drag=e.pointerId;sky.setPointerCapture(drag);move(e)
 };
 sky.onpointermove=move;
 sky.onpointerup=e=>{if(e.pointerId===drag){move(e);finish()}};
 sky.onlostpointercapture=e=>{if(e.pointerId===drag)finish()};
 function animate(a,h){
  stop();
  const from=az,start=alt,delta=((a-from+540)%360)-180,t0=performance.now();
  function tick(now){
   if(!valid()){stop();return}
   const t=clamp((now-t0)/460,0,1),k=t*t*(3-2*t);
   if(t===1){az=a;alt=h;finish();return}
   az=(from+delta*k+540)%360-180;alt=start+(h-start)*k;
   preview();frame=requestAnimationFrame(tick)
  }
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){az=a;alt=h;finish()}
  else frame=requestAnimationFrame(tick)
 }
 choices.forEach((b,i)=>b.onclick=()=>animate(presets[i][1],presets[i][2]));
 box.querySelector('header button').onclick=()=>animate(...initial);
 return {sync,visible(on){
  button.hidden=!on;
  if(!on){stop();open(false)}
 }}
}
