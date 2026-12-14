// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';
// Reuse original geometry/materials. Instance buffers belong to this batch;
// textures and GLB templates keep their own independent lifetime.
export function batchStatic(root,excluded=[]){
 root.updateWorldMatrix(true,true);const inverse=new THREE.Matrix4().copy(root.matrixWorld).invert(),groups=new Map(),skip=new Set(excluded);
 root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||!o.visible||skip.has(o)||Array.isArray(o.material))return;const key=o.geometry.uuid+':'+o.material.uuid+':'+o.castShadow;let group=groups.get(key);if(!group)groups.set(key,group=[]);group.push(o);});
 for(const meshes of groups.values()){if(meshes.length<2)continue;const first=meshes[0],batch=new THREE.InstancedMesh(first.geometry,first.material,meshes.length);batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;batch.userData.path=first.userData.path;batch.userData.ownGeometry=meshes.some(m=>m.userData.ownGeometry);batch.userData.ownMaterial=meshes.some(m=>m.userData.ownMaterial);
  meshes.forEach((mesh,i)=>{batch.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld));mesh.removeFromParent();});batch.computeBoundingSphere();root.add(batch);
 }
}
