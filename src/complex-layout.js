// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
// Group only siblings: project folder boundaries remain authoritative.
export function groupCompanions(children,getFile,complexes,makeGroup){
 const groups=new Map(),result=[];
 for(const child of children){const file=getFile(child),definition=file?.complexId&&complexes.find(c=>c.id===file.complexId);if(!definition){result.push(child);continue;}
  let group=groups.get(definition.id);if(!group){group=makeGroup(definition);groups.set(definition.id,group);result.push(group);}group.children.push(child);
 }
 for(const group of groups.values())group.children.sort((a,b)=>Number(getFile(b).path===group.complex.primaryFile)-Number(getFile(a).path===group.complex.primaryFile)||getFile(a).path.localeCompare(getFile(b).path));
 return result;
}
