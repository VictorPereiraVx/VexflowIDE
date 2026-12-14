// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';

// The manifest and all downloaded assets ship inside the desktop extension.
// Runtime loading never contacts the original asset hosts.
export function createImportedAssets(baseUrl,{surface}={}){
 const templates=new Map(),errors=[],loader=new GLTFLoader();let manifest=null,finished=false;
 const url=relative=>new URL(relative,baseUrl).href;
 const ready=(async()=>{
  if(!baseUrl)throw new Error('Pasta local de modelos não configurada.');
  const response=await fetch(url('imported/manifest.json'));if(!response.ok)throw new Error('Manifesto local indisponível: '+response.status);manifest=await response.json();
  await Promise.all(Object.entries(manifest.models||{}).map(async([kind,spec])=>{
   try{
    const gltf=await loader.loadAsync(url(spec.url));
    const replacements=new Map();
    gltf.scene.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;const materials=Array.isArray(node.material)?node.material:[node.material];for(const m of materials){if(m.map)m.map.anisotropy=4;
      if((kind==='person'||spec.static)&&surface&&!replacements.has(m)&&!m.map){const recipe=spec.static?(kind.startsWith('tree')||kind==='bush'?(m.color.g>m.color.r*1.1?'leaves':'bark'):kind==='bench'?'wood':'metal'):/skin/i.test(m.name)?'skin':/hair|eyebrow/i.test(m.name)?'bark':/eye/i.test(m.name)?null:'fabric';if(recipe){const textured=surface(recipe,m.color,{projection:'local',side:m.side,vertexColors:m.vertexColors});textured.name=m.name;replacements.set(m,textured);}}
     }node.material=Array.isArray(node.material)?materials.map(m=>replacements.get(m)||m):replacements.get(node.material)||node.material;}});
    templates.set(kind,{...gltf,spec});
   }catch(e){errors.push(kind+': '+e.message);}
  }));
 })().catch(e=>errors.push(e.message)).finally(()=>finished=true);
 function create(kind){
  const template=templates.get(kind);if(!template)return null;
  const actor=new THREE.Group(),visual=cloneSkeleton(template.scene),oriented=new THREE.Group();oriented.add(visual);oriented.rotation.y=template.spec.rotationY||0;actor.add(oriented);actor.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(oriented),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  const scale=template.spec.static?template.spec.height/size.y:kind==='person'?1.72/size.y:(kind==='truck'?4.6:2.85)/Math.max(size.x,size.z);
  oriented.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);oriented.scale.setScalar(scale);
  if(template.spec.static){actor.userData.imported=true;actor.userData.prop=kind;return actor;}
  // Running moves limbs outside the rest pose. Cache a conservative animation
  // envelope after normalization so culling and picking include those limbs,
  // without recomputing thousands of skinned vertices on every frame.
  if(kind==='person'){
   actor.updateMatrixWorld(true);
   const envelope=new THREE.Box3().setFromObject(oriented).expandByScalar(.9);
   visual.traverse(node=>{if(node.isSkinnedMesh){
    node.boundingBox=envelope.clone().applyMatrix4(new THREE.Matrix4().copy(node.matrixWorld).invert());
    node.boundingSphere=node.boundingBox.getBoundingSphere(new THREE.Sphere());
   }});
  }
  actor.userData.actorType=kind;actor.userData.transport=kind==='person'?'person':'vehicle';actor.userData.imported=true;actor.userData.source=template.spec.url;actor.userData.wheels=[];actor.userData.stride=0;
  visual.traverse(node=>{if(/wheel/i.test(node.name)&&node.isMesh)actor.userData.wheels.push(node);});
  const mixer=kind==='person'&&template.animations.length?new THREE.AnimationMixer(visual):null;
  const moving=template.animations.find(c=>c.name===(template.spec.animations?.run||'Run'))||template.animations.find(c=>/running|run|walk/i.test(c.name)),idle=template.animations.find(c=>c.name===(template.spec.animations?.idle||'Idle_Neutral'))||template.animations.find(c=>/idle/i.test(c.name));const walking=template.animations.find(c=>/^walk/i.test(c.name));let action,activeClip,poseBone;
  visual.traverse(node=>{if(node.isBone&&/UpperArm.*L/i.test(node.name))poseBone=node;});
  actor.userData.animate=(dt,distance,movingNow=true,speed=3.2)=>{
   if(mixer){const selected=movingNow?(speed<2&&walking?walking:(moving||template.animations[0])):idle;if(selected!==activeClip){action?.stop();activeClip=selected;action=selected?mixer.clipAction(selected):null;action?.reset().play();}mixer.timeScale=movingNow?Math.max(.4,Math.min(1.5,speed/(selected===walking?1.4:3.2))):1;mixer.update(dt);actor.userData.stride=poseBone?.rotation.x||0;actor.userData.pose=poseBone?.quaternion.toArray();}
   if(kind!=='person')for(const wheel of actor.userData.wheels)wheel.rotation.x=distance/.31;
  };
  actor.userData.animate(0,0,false);return actor;
 }
 return {ready,create,has:kind=>templates.has(kind),get manifest(){return manifest;},stats(){return {finished,models:[...templates.keys()],errors:[...errors],details:[...templates].map(([kind,t])=>{let meshes=0,textured=0;t.scene.traverse(n=>{if(n.isMesh){meshes++;if((Array.isArray(n.material)?n.material:[n.material]).some(m=>m.map))textured++;}});return {kind,meshes,textured};}),clips:templates.get('person')?.animations.map(c=>c.name)||[]};}};
}
