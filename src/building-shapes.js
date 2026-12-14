// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';
import {architecture} from './city-layout.js';

// The architectural family depends only on the path, so editing does not reroll a building.
export function buildFacade(file,dim,kit){
 const {cube,blob,mat,box,cream,metal,glass,lamp,colors,surface}=kit;
 const style=architecture(file),g=new THREE.Group(),color=new THREE.Color(colors[style.accent]);
 const finish={residencial:'brick',vidro:'metal',terracos:'plaster',industrial:'metal','art-deco':'stone',torres:'concrete',civico:'stone',portico:'concrete',escritorio:'plaster',armazem:'brick',pavilhao:'metal',galeria:'concrete',controle:'metal',estacao:'stone',deposito:'brick',biblioteca:'plaster'}[style.family];
 const wall=surface(finish,color,{variant:(style.seed>>>16)%3}),windowMaterial=glass,parts=[];let body;
 const base=.45,H=dim.h,W=dim.w,D=dim.d;
 cube(g,0,.25,0,W+1.1,.5,D+1.1,cream);
 function section(x,z,w,d,y,h){
  const mesh=cube(g,x,base+y+h/2,z,w,h,d,wall);body??=mesh;
  parts.push({x,z,w,d,y:base+y,h});return mesh;
 }
 if(['civico','estacao','portico'].includes(style.family)){
  section(0,-D*.12,W,D*.76,0,H*.65);section(0,-D*.12,W*.36,D*.5,H*.65,H*.35);
  const columns=style.columns||4;for(let i=0;i<columns;i++)cube(g,(i/(columns-1)-.5)*W*.8,H*.25,D*.36,.35,H*.5,.35,cream);
  cube(g,0,H*.51,D*.32,W*1.03,.4,D*.28,cream);
 }else if(['armazem','deposito'].includes(style.family)){
  section(-W*.2,0,W*.6,D,0,H*.65);section(W*.3,-D*.2,W*.4,D*.6,0,H);
  for(let i=0;i<3;i++)cube(g,-W*.42+i*W*.24,1.3,D*.51,W*.19,2,.12,metal);
 }else if(style.family==='pavilhao'){
  section(-W*.38,0,W*.24,D,0,H);section(W*.38,0,W*.24,D,0,H);section(0,-D*.38,W*.52,D*.24,0,H*.55);
  cube(g,0,H+.5,0,W+1,.32,D+1,metal);
 }else if(style.family==='galeria'||style.family==='biblioteca'){
  section(0,-D*.18,W,D*.64,0,H);section(-W*.34,D*.2,W*.32,D*.4,0,H*.5);section(W*.34,D*.2,W*.32,D*.4,0,H*.5);
  cube(g,0,H*.25,D*.14,W*.36,H*.5,.12,glass);
 }else if(style.family==='controle'){
  section(0,0,W,D,0,H*.38);section(0,-D*.12,W*.42,D*.45,H*.38,H*.62);
  cube(g,0,H+1.4,-D*.12,.12,2.4,.12,metal);blob(g,0,H+2.6,-D*.12,.3,lamp);
 }else if(style.family==='escritorio'){
  section(-W*.18,0,W*.64,D,0,H);section(W*.32,-D*.15,W*.36,D*.7,0,H*.65);
 }else if(style.family==='terracos'){
  section(0,0,W,D,0,H*.56);section(-W*.09,-D*.12,W*.72,D*.70,H*.56,H*.44);
  cube(g,0,H*.56+.55,D*.32,W+.25,.22,D*.39,cream);
  for(const x of[-W*.36,W*.36]){cube(g,x,H*.56+.85,D*.36,1,.7,.7,metal);blob(g,x,H*.56+1.45,D*.36,.55,kit.leaf);}
  cube(g,0,H*.56+1.15,D*.49,W,.65,.09,glass,false);
 }else if(style.family==='torres'){
  section(0,0,W,D,0,H*.2);section(-W*.32,0,W*.36,D*.80,H*.2,H*.80);section(W*.32,0,W*.36,D*.80,H*.2,H*.68);
  section(0,-D*.08,W*.32,D*.42,H*.64,Math.max(.8,H*.09));
 }else if(style.family==='art-deco'){
  section(0,0,W,D,0,H*.64);section(0,0,W*.8,D*.8,H*.64,H*.23);section(0,0,W*.58,D*.58,H*.87,H*.13);
  for(const x of[-W*.45,W*.45])cube(g,x,H*.34+.45,D*.51,.22,H*.68,.28,cream);
 }else section(0,0,W,D,0,H);
 // Every volume has windows on its own exposed surfaces, including the upper terraces.
 const transforms=[],dummy=new THREE.Object3D();
 for(const p of parts){
  const floors=Math.max(1,Math.round(p.h/2.4)),columns=Math.max(1,Math.floor(p.w/(style.family==='industrial'?3:1.8))),sides=Math.max(1,Math.floor(p.d/1.9));
  for(let r=0;r<floors;r++){
   const y=p.y+(r+.52)*p.h/floors,wh=Math.min(style.family==='vidro'?1.7:1.02,p.h/floors*.58),ww=style.family==='vidro'?.85:style.family==='industrial'?.78:.50;
   for(let c=0;c<columns;c++)for(const side of[-1,1]){dummy.position.set(p.x+(c+.5)*p.w/columns-p.w/2,y,p.z+side*(p.d/2+.025));dummy.scale.set(p.w/columns*ww,wh,.075);dummy.updateMatrix();transforms.push(dummy.matrix.clone());}
   for(let c=0;c<sides;c++)for(const side of[-1,1]){dummy.position.set(p.x+side*(p.w/2+.025),y,p.z+(c+.5)*p.d/sides-p.d/2);dummy.scale.set(.075,wh,p.d/sides*ww);dummy.updateMatrix();transforms.push(dummy.matrix.clone());}
   if(style.family==='residencial'&&r%2===1){const z=p.z+style.balconySide*(p.d/2+.46);cube(g,p.x,y-.65,z,p.w*.72,.15,.85,cream);cube(g,p.x,y-.20,z+style.balconySide*.4,p.w*.72,.65,.075,metal);}
  }
  if(style.family==='vidro'){for(let x=-p.w/2;x<=p.w/2+.01;x+=p.w/3)cube(g,p.x+x,p.y+p.h/2,p.z+p.d/2+.075,.09,p.h,.12,metal,false);}
  else for(let y=p.y+2.35;y<p.y+p.h;y+=2.4)cube(g,p.x,y,p.z,p.w+.12,.09,p.d+.12,cream,false);
  cube(g,p.x,p.y+p.h+.12,p.z,p.w+.28,.24,p.d+.28,cream);
 }
 const windows=new THREE.InstancedMesh(box,windowMaterial,transforms.length);transforms.forEach((m,i)=>windows.setMatrixAt(i,m));g.add(windows);
 if(style.family==='residencial'){
  const roof=new THREE.Mesh(new THREE.ConeGeometry(1,1,4).rotateY(Math.PI/4),surface('roof',0x876f65,{variant:style.seed%3}));roof.position.y=H+1.35;roof.scale.set(W*.77,2.15,D*.77);roof.castShadow=true;roof.userData.ownGeometry=true;roof.userData.ownMaterial=true;g.add(roof);
 }else if(style.family==='industrial'){
  for(let i=0;i<3;i++){const roof=new THREE.Mesh(new THREE.ConeGeometry(1,1,4).rotateY(Math.PI/4),surface('metal',0xa6aca7));roof.position.set((i-1)*W/3,H+1.10,0);roof.scale.set(W*.27,1.7,D*.73);roof.castShadow=true;roof.userData.ownGeometry=true;roof.userData.ownMaterial=true;g.add(roof);}
  for(const x of[-W*.31,W*.31])cube(g,x,H+2.3,-D*.25,.48,3.2,.48,metal);
 }else if(style.family==='vidro'){
  cube(g,0,H+.95,0,W*.65,1,D*.65,glass);cube(g,0,H+1.51,0,W*.7,.15,D*.7,metal);
  for(let i=0;i<3;i++)cube(g,(i-1)*W*.23,H+1.63,0,W*.17,.1,D*.43,glass);
 }else if(style.family==='art-deco'){
  const crown=new THREE.Mesh(new THREE.ConeGeometry(W*.22,2,4),cream);crown.position.y=H+1.55;crown.rotation.y=Math.PI/4;crown.castShadow=true;crown.userData.ownGeometry=true;g.add(crown);
  cube(g,0,H+3,0,.12,2.7,.12,metal);blob(g,0,H+4.4,0,.18,lamp);
 }else if(style.family==='terracos'){
  cube(g,-W*.09,H+.8,-D*.12,W*.43,.6,D*.44,kit.soil);for(let i=0;i<3;i++)blob(g,-W*.26+i*W*.18,H+1.35,-D*.12,.5,kit.leaf);
 }else if(style.family==='torres'){for(const x of[-W*.32,W*.32])cube(g,x,H+(x<0?.78:-H*.12+.78),0,W*.30,.4,D*.72,metal);}
 // Dependency count adds bounded roof equipment; declarations add facade fins.
 for(let i=0;i<(style.roofUnits||0);i++)cube(g,(i-2)*W*.13,H+.65,-D*.15,.55,.6,.8,metal);
 for(let i=0;i<(style.wings||0);i++)cube(g,-W/2+(i+1)*W/4,H*.34,D/2+.16,.14,H*.6,.25,cream);
 if(style.depthDetail)cube(g,0,.65,-D*.5,W,.12+.06*style.depthDetail,.18,cream);
 cube(g,0,.95,D/2+.08,1.05,1.6,.16,metal);cube(g,0,1.90,D/2+.65,2.2,.18,1.3,cream);
 const beacon=blob(g,W*.32,H+1.10,-D*.3,.35,mat(0xee6673,{emissive:0xee3349,emissiveIntensity:2}));beacon.visible=false;
 g.traverse(o=>{if(o.isMesh)o.userData.path=file.path;});body.userData.ownMaterial=true;beacon.userData.ownMaterial=true;
 return {model:g,body,wall,color,beacon,style:style.family,finish};
}
