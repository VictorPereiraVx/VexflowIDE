// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';

// Entirely local, repeatable surface recipes. R = relief, G = roughness in the
// packed data texture; the colour texture is sRGB. No downloads or asset paths.
export const SURFACES={
 brick:{tile:2.4,bump:.18},concrete:{tile:3.2,bump:.09},stone:{tile:3,bump:.13},
 plaster:{tile:2,bump:.065},metal:{tile:2.4,bump:.075,metalness:.55},roof:{tile:2,bump:.18},
 asphalt:{tile:3,bump:.12},paving:{tile:2.4,bump:.13},grass:{tile:3,bump:.13},
 soil:{tile:2.5,bump:.15},leaves:{tile:1.6,bump:.08},bark:{tile:1,bump:.16},
 wood:{tile:2,bump:.09},glass:{tile:3,bump:.008,metalness:.3,roughness:.38},
 fabric:{tile:1,bump:.035,local:true},skin:{tile:1,bump:.016,local:true},
 rubber:{tile:1,bump:.06,local:true},paint:{tile:1,bump:.01,metalness:.42,local:true}
};
const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x));
function random(x,y,seed){let n=Math.imul(x^seed,374761393)^Math.imul(y+seed,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x,y,period,seed){x*=period;y*=period;const ix=Math.floor(x),iy=Math.floor(y),fx=fract(x),fy=fract(y),sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),p=n=>(n%period+period)%period;return mix(mix(random(p(ix),p(iy),seed),random(p(ix+1),p(iy),seed),sx),mix(random(p(ix),p(iy+1),seed),random(p(ix+1),p(iy+1),seed),sx),sy);}
const seam=(v,width)=>Math.min(fract(v),1-fract(v))<width;
export function generateSurfaceData(kind,seed=1,size=256){
 if(!SURFACES[kind])throw new Error('Unknown city surface: '+kind);
 const albedo=new Uint8Array(size*size*4),packed=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,fine=random(x,y,seed),coarse=noise(u,v,8,seed),grain=noise(u,v,32,seed+19);
  let c=.84+fine*.1,h=.45+grain*.15,r=.85,tint=[1,1,1];
  if(kind==='brick'){
   const row=Math.floor(v*8),col=Math.floor(u*4+(row%2)*.5),joint=seam(v*8,.045)||seam(u*4+(row%2)*.5,.035);
   c=joint?.55:.74+random(col%4,row,seed)*.2+fine*.06;h=joint?.08:.7+grain*.13;r=joint?.97:.82;tint=[1,.97,.91];
  }else if(kind==='paving'||kind==='stone'){
   const cells=4,row=Math.floor(v*cells),offset=kind==='stone'?(row%2)*.5:0,joint=seam(u*cells+offset,.018)||seam(v*cells,.018),tile=random(Math.floor(u*cells+offset)%cells,row,seed);
   c=joint?.5:.79+tile*.12+grain*.07;h=joint?.08:.67+grain*.08;r=.81+fine*.13;
  }else if(kind==='concrete'||kind==='plaster'){
   const joint=kind==='concrete'&&(seam(u*2,.006)||seam(v*2,.006));c=joint?.62:.83+coarse*.08+fine*.08;h=joint?.1:.5+grain*.1;r=.8+fine*.18;
  }else if(kind==='metal'){
   const rib=Math.pow(.5+.5*Math.cos(u*Math.PI*32),8);c=.78+rib*.15+fine*.04;h=.25+rib*.6;r=.46+noise(u,v,64,seed)*.19;
  }else if(kind==='roof'){
   const row=Math.floor(v*8),joint=seam(v*8,.055)||seam(u*6+(row%2)*.5,.025);c=joint?.48:.78+grain*.12+fine*.05;h=joint?.1:.45+fract(v*8)*.43;r=.76;
  }else if(kind==='asphalt'){
   const stone=fine>.90?1:fine<.13?.57:.77;c=stone*.85+grain*.13;h=.3+fine*.36;r=.8+fine*.2;
  }else if(kind==='grass'||kind==='leaves'){
   const blade=noise(u*1,v,64,seed+4);c=.64+coarse*.20+blade*.16;h=.25+blade*.5;r=.83;tint=kind==='leaves'?[.9,1,.8]:[.94,1,.84];
  }else if(kind==='soil'){
   c=.68+coarse*.17+fine*.14;h=.2+grain*.4+fine*.2;r=.94;tint=[1,.92,.8];
  }else if(kind==='bark'||kind==='wood'){
   const grainline=Math.sin((u*20+noise(u,v,8,seed)*1.9)*Math.PI*2),groove=grainline>.5;
   c=(groove?.57:.84)+fine*.09;h=(groove?.15:.62)+grain*.12;r=.86;tint=[1,.95,.85];
  }else if(kind==='glass'){
   c=.82+Math.sin((u+v)*Math.PI*2)*.065+coarse*.1;h=.5;r=.5+grain*.1;tint=[.88,.96,1];
  }else if(kind==='fabric'){
   const weave=(x%4<2)===(y%4<2);c=(weave?.88:.76)+fine*.05;h=weave?.7:.3;r=.94;
  }else if(kind==='skin'){c=.90+fine*.08;h=.4+grain*.12;r=.77;
  }else if(kind==='rubber'){const groove=seam(u*12,.12);c=groove?.59:.88;h=groove?.1:.65;r=.95;
  }else if(kind==='paint'){c=.91+fine*.07;h=.45+fine*.06;r=.36+fine*.13;}
  const i=(y*size+x)*4;for(let k=0;k<3;k++)albedo[i+k]=Math.round(clamp(c*tint[k])*255);albedo[i+3]=255;
  packed[i]=Math.round(clamp(h)*255);packed[i+1]=Math.round(clamp(r)*255);packed[i+2]=0;packed[i+3]=255;
 }
 return {albedo,packed,size};
}

export function createTextureLibrary(renderer){
 const cache=new Map(),materials=new Set(),photos=new Map(),photoErrors=[],anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 function texture(data,size,color=false){const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=anisotropy;if(color)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;}
 function material(kind,color,extra={}){
  const {variant=0,projection,...options}=extra,key=kind+':'+variant,recipe=SURFACES[kind];
  if(!cache.has(key)){const data=generateSurfaceData(kind,7919+variant*101);cache.set(key,{albedo:texture(data.albedo,data.size,true),packed:texture(data.packed,data.size)});}
  const maps=cache.get(key),m=new THREE.MeshStandardMaterial({color,roughness:recipe.roughness||1,metalness:recipe.metalness||0,map:maps.albedo,bumpMap:maps.packed,bumpScale:recipe.bump,roughnessMap:maps.packed,...options});
  m.userData.surface=kind;m.userData.variant=variant;m.userData.procedural=true;m.userData.tile=recipe.tile;
  // World-sized triplanar projection avoids stretching tiles over tall buildings
  // or long roads. Small moving figures use UVs so fabric stays on their bodies.
  if(!recipe.local&&projection!=='local'){
   m.onBeforeCompile=shader=>{
    shader.uniforms.cityTile={value:m.userData.tile};shader.uniforms.cityPhoto={value:m.userData.imported?1:0};shader.uniforms.cityOffset={value:variant*.271};
    shader.vertexShader='varying vec3 vCityWorld; varying vec3 vCityNormal;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
     vec4 cityPosition=vec4(transformed,1.0);
     #ifdef USE_INSTANCING
      cityPosition=instanceMatrix*cityPosition;
     #endif
     vCityWorld=(modelMatrix*cityPosition).xyz;
     vCityNormal=inverseTransformDirection(transformedNormal,viewMatrix);`);
    shader.fragmentShader=`varying vec3 vCityWorld; varying vec3 vCityNormal; uniform float cityTile; uniform float cityPhoto; uniform float cityOffset;
     vec4 citySample(sampler2D tex){
      vec3 w=pow(abs(normalize(vCityNormal)),vec3(8.0));w/=max(dot(w,vec3(1.0)),0.0001);
      vec3 p=vCityWorld/cityTile+vec3(cityOffset,cityOffset*.5,cityOffset*.75);
      return texture2D(tex,p.zy)*w.x+texture2D(tex,p.xz)*w.y+texture2D(tex,p.xy)*w.z;
     }\n`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0),cityPhoto*.78); diffuseColor *= citySample(map);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','vec4 citySurface=citySample(roughnessMap); float roughnessFactor=roughness*citySurface.g;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','float cityHeight=citySample(bumpMap).r*bumpScale; normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(cityHeight),dFdy(cityHeight)),faceDirection);');
   };
   m.customProgramCacheKey=()=> 'vexflow-surface-triplanar-v2';
  }
  materials.add(m);m.addEventListener('dispose',()=>materials.delete(m));if(photos.has(kind))applyPhoto(m,photos.get(kind));return m;
 }
 function applyPhoto(m,photo){m.map=photo.color;m.roughnessMap=photo.roughness||m.roughnessMap;m.bumpMap=photo.height||m.bumpMap;m.userData.tile=photo.tile||m.userData.tile;m.userData.imported=true;m.bumpScale=photo.bump||.10;m.needsUpdate=true;}
 async function loadImported(baseUrl,manifest){
  const loader=new THREE.TextureLoader(),loaded=new Map();
  async function image(path,color){const key=path+':'+color;if(!loaded.has(key))loaded.set(key,loader.loadAsync(new URL(path,baseUrl).href).then(t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=anisotropy;if(color)t.colorSpace=THREE.SRGBColorSpace;return t;}));return loaded.get(key);}
  await Promise.all(Object.entries(manifest.textures||{}).filter(([kind])=>SURFACES[kind]).map(async([kind,spec])=>{
   try{const [color,roughness,height]=await Promise.all([image(spec.color,true),spec.roughness?image(spec.roughness,false):null,spec.height?image(spec.height,false):null]);const photo={color,roughness,height,tile:spec.tile,bump:spec.bump};photos.set(kind,photo);for(const m of materials)if(m.userData.surface===kind)applyPhoto(m,photo);}
   catch(e){photoErrors.push(kind+': '+e.message);}
  }));
 }
 return {material,loadImported,stats(){return {recipes:cache.size,maps:cache.size*2,resolution:256,materials:materials.size,surfaces:[...new Set([...materials].map(m=>m.userData.surface))],imported:[...photos.keys()],importErrors:[...photoErrors]};},dispose(){for(const m of [...materials])m.dispose();for(const maps of cache.values()){maps.albedo.dispose();maps.packed.dispose();}for(const photo of photos.values()){photo.color.dispose();photo.roughness?.dispose();photo.height?.dispose();}cache.clear();photos.clear();}};
}
