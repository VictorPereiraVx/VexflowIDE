// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
// Bounded, source-derived architectural details. No random state or execution required.
const value=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0;
export const ROLE_FAMILIES={entry:'civico',controller:'portico',service:'escritorio',model:'residencial',repository:'armazem',interface:'pavilhao',ui:'galeria',configuration:'controle',build:'estacao',resource:'deposito',infrastructure:'industrial',documentation:'biblioteca'};
export function buildingProfile(file){
 const s=file.semantics||{},types=s.types||[],m=file.metrics||{};
 const fields=types.reduce((n,t)=>n+value(t.fields),0),properties=types.reduce((n,t)=>n+value(t.properties),0),typeCount=types.length;
 const outgoing=new Set((s.dependencies||[]).map(r=>r.to)).size,incoming=new Set((s.referencedBy||[]).map(r=>r.from)).size,depth=Math.max(0,file.path.split('/').length-1);
 return {role:s.primaryRole||'code',family:ROLE_FAMILIES[s.primaryRole],fields,properties,typeCount,outgoing,incoming,depth,
  wings:Math.min(3,Math.max(0,typeCount-1)),roofUnits:Math.min(5,Math.floor(Math.sqrt(outgoing))),columns:Math.min(7,2+Math.floor(Math.sqrt(properties+fields))),
  podium:Math.min(1.8,Math.log2(1+incoming)*.25),roofStep:Math.min(3,Math.sqrt(value(m.complexity))*.16),depthDetail:depth%3};
}
export function semanticDimensions(base,file){
 const p=buildingProfile(file),size=Math.log2(1+value(file.sizeBytes)/1024),width=Math.min(14,base.w+Math.sqrt(p.fields+p.properties)*.13+p.wings*.35),depth=Math.min(14,base.d+Math.sqrt(p.typeCount)*.22+Math.sqrt(p.outgoing)*.15);
 const h=Math.min(55,base.h+p.podium+Math.min(2,size*.08));
 return {...base,w:width,d:depth,h,floors:Math.max(1,Math.floor(h/2.4)),profile:p};
}
