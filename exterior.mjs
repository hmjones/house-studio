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
 varying vec3 gardenPos;
 float treeRand(vec2 q){vec3 a=fract(q.xyx*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
 float canopyNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 h=vec4(treeRand(i),treeRand(i+vec2(1.,0.)),treeRand(i+vec2(0.,1.)),treeRand(i+1.));
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
 }
 float underTrees(){
  vec2 p= gardenPos.xz-gardenPos.y*vec2(1.55,1.25);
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
 const uniforms={dayOn:{value:true},skyReady:{value:!!sky},shadeAtlas:{value:atlas.depthTexture},rays:{value:directions},skyMatrix:{value:transforms}};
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
 uniform bool dayOn,skyReady;
 uniform sampler2D shadeAtlas;
 uniform mat4 skyMatrix[9];
 uniform vec3 rays[9];
 float skyAccess(vec3 n){
  if(!skyReady)return 1.;
  float blocked=0.,weight=0.;
  for(int j=0;j<9;j++){
   float w=max(0.,dot(n,rays[j]));
   weight+=w;
   vec3 a=(skyMatrix[j]*vec4(gardenPos+n*.12,1.)).xyz*.5+.5;
   if(w>.0&&min(a.x,a.y)>.002&&max(a.x,a.y)<.998){
    vec2 uv=(vec2(float(j%3),float(j/3))+a.xy)/3.;
    float shade=0.;
    for(int k=0;k<4;k++){
     vec2 offset=(vec2(float(k%2),float(k/2))-.5)*.00054;
     float delta=a.z-texture2D(shadeAtlas,uv+offset).r;
     shade+=smoothstep(.0004,.0025,delta);
    }
    blocked+=w*shade*.25;;
   }
  }
  return 1.-.82*blocked/max(.8,weight);
 }
`;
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
  shader.vertexShader='varying vec3 gardenPos;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\ngardenPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=canopy+occlusion+shader.fragmentShader.replace('#include <lights_fragment_end>',
   `#include <lights_fragment_end>
    if(dayOn){
     vec3 wn=inverseTransformDirection(normal,viewMatrix);
     float canopyLight=${ground?'1.-.26*(1.-underTrees())*(1.-smoothstep(85.,190.,distance(gardenPos,cameraPosition)))':'underTrees()'};
     reflectedLight.directDiffuse*=canopyLight;
     reflectedLight.directSpecular*=canopyLight;
     float access=skyAccess(wn);
     // Approximate warm reflected light from sunlit ground on sheltered faces.
     vec3 bounce=vec3(.21,.137,.074)*(1.-access)*(1.-max(wn.y,0.));
     reflectedLight.indirectDiffuse*=vec3(access)+bounce;
    }`).replace('#include <opaque_fragment>',`
    if(dayOn){vec3 n=inverseTransformDirection(normal,viewMatrix);${relief}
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
  hemi.color.setRGB(.48,.666,1);hemi.groundColor.setRGB(.77,.65,.44);hemi.intensity=1.62;
  renderer.toneMappingExposure=.94;R3.shDirty=true;
}
function glazing(R3,surface,noise,uniforms){
  surface(R3.m.glass,'glazing',noise+panorama,'',`
   vec3 eye=normalize(hsP-cameraPosition);
   vec3 ray=reflect(eye,normalize(hsN));
   ray.y+=.003*(fb(hsP.xz*2.+hsP.y)-.5);
   vec3 reflection=viewOfPark(normalize(ray),.85);
   float rim=pow(1.-min(1.,abs(dot(eye,normalize(hsN)))),3.);
   outgoingLight=reflection*(.165+.57*rim)+vec3(.008,.013,.017)+vec3(.028,.015,.006)*fb(hsP.xz*.62+hsP.y*.08);
  `,uniforms);
  R3.m.glass.needsUpdate=true;

}
// Only the glass samples the panorama in the editor. Keep its own ground and sky.
export async function editorDaylight(R3,surface,noise){
 const T=window.THREE,loader=new T.TextureLoader();
 const [map,field]=await Promise.all(['meadow','evening'].map(name=>loader.loadAsync('./vendor/'+name+'.webp')));
 map.wrapS=field.wrapS=T.RepeatWrapping;
 const bake=skyVisibility(T,R3.renderer,R3.scene,null);
 const focus=new T.Vector3();
 let generation=-1,size,glass;
 return {
  prepare(bounds,top,build){
   if(!bounds)return;
   if(glass!==R3.m.glass){
    glazing(R3,surface,noise,{grove:{value:map},skyLight:{value:field}});
    glass=R3.m.glass
   }
   const {x0,x1,y0,y1}=bounds,base=R3.ground.position.y;
   size=Math.max(12,Math.hypot(x1-x0,y1-y0,top-base));
   focus.set((x0+x1)/2,(top+base)/2,(y0+y1)/2);
   daylight(R3,focus,size);
   if(generation===build)return;
   generation=build;bake.uniforms.skyReady.value=false;
   dapple(R3.ground.material,bake,true);
   R3.group.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.userData.base||o.material))if(m&&m!==glass)dapple(m,bake)
   })
  },
  enable(on){bake.uniforms.dayOn.value=on},
  refine(build){
   if(build!==generation||bake.uniforms.skyReady.value)return false;
   bake.bake(focus,size*1.04);bake.uniforms.skyReady.value=true;
   return true
  }
 }
}
