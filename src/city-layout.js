// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import {groupCompanions} from './complex-layout.js';
import {buildingProfile,semanticDimensions} from './building-profile.js';
export const BLOCK=26;
export const hash=text=>{let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
export const ARCHITECTURES=['residencial','vidro','terracos','industrial','art-deco','torres'];
export function architecture(file){const path=typeof file==='string'?file:file.path,seed=hash(path),details=typeof file==='string'?{}:buildingProfile(file);return {...details,family:details.family||ARCHITECTURES[seed%ARCHITECTURES.length],seed,accent:(seed>>>8)%6,balconySide:(seed>>>12)%2?1:-1};}
export function dimensions(metrics={},profile='evolution'){
 metrics??={};
 const loc=Math.max(0,metrics.loc||0),methods=Math.max(0,metrics.methods||0),attributes=Math.max(0,metrics.attributes||0),complexity=Math.max(1,metrics.complexity||1);
 const area=profile==='classic'?28+attributes*3:profile==='complexity'?28+loc*.15:30+methods*3+attributes*1.2;
 const height=profile==='classic'?3+Math.sqrt(methods)*3.3:profile==='complexity'?3+Math.sqrt(complexity)*2.2:3+Math.sqrt(loc)*.9;
 const width=Math.min(14,Math.sqrt(area)*1.07),depth=Math.min(14,Math.sqrt(area)/1.07);
 return {w:width,d:depth,h:Math.min(55,height),floors:Math.max(1,Math.floor(Math.min(55,height)/2.4))};
}
// Non-code files have text/byte measurements, never invented C# methods or complexity.
export function fileDimensions(file,profile='evolution'){
 if(file.metrics)return semanticDimensions(dimensions(file.metrics,profile),file);
 const size=Math.log2(1+Math.max(0,file.sizeBytes||0)/1024),side=6+Math.min(4,Math.sqrt(size));
 return {w:side,d:side*.88,h:Math.min(20,3+Math.sqrt(Math.max(0,file.lines||0))*.3+size*.18),floors:1};
}
export function cityLayout(files,previous,complexes=[]){
 const root={path:'',name:'',folders:new Map(),children:[]};
 for(const f of [...files].sort((a,b)=>a.path.localeCompare(b.path))){let parent=root;const parts=f.path.split('/');for(const name of parts.slice(0,-1)){if(!parent.folders.has(name)){const n={path:parent.path?parent.path+'/'+name:name,name,folders:new Map(),children:[]};parent.folders.set(name,n);parent.children.push(n);}parent=parent.folders.get(name);}parent.children.push({file:f,w:1,h:1});}
 function size(n){if(n.file)return;if(!n.complex)n.children=groupCompanions(n.children,c=>c.file,complexes,complex=>({complex,name:complex.name,children:[]}));for(const c of n.children)size(c);const area=n.children.reduce((sum,c)=>sum+c.w*c.h,0),target=Math.max(1,...n.children.map(c=>c.w),Math.ceil(Math.sqrt(area*1.35)));let x=0,z=0,row=0,right=0;for(const c of n.children){if(x&&x+c.w>target){x=0;z+=row;row=0;}c.lx=x;c.lz=z;x+=c.w;right=Math.max(right,x);row=Math.max(row,c.h);}n.margin=0;n.w=Math.max(1,right);n.h=Math.max(1,z+row);}
 size(root);const lots=[],districts=[],complexRegions=[];
 function place(n,x,z,depth=0){if(n.file){lots.push({...n.file,x:(x+.5)*BLOCK,z:(z+.5)*BLOCK,gx:x,gz:z,district:n.file.path.split('/').slice(0,-1).join('/')});return;}if(n.complex)complexRegions.push({id:n.complex.id,name:n.complex.name,kind:n.complex.kind,x:x*BLOCK,z:z*BLOCK,w:n.w*BLOCK,d:n.h*BLOCK,files:n.children.map(c=>c.file.path)});else if(n!==root)districts.push({path:n.path,name:n.name,x:x*BLOCK,z:z*BLOCK,w:n.w*BLOCK,d:n.h*BLOCK,depth});for(const c of n.children)place(c,x+c.lx+n.margin,z+c.lz+n.margin,depth+1);}
 place(root,0,0);const keepExtent=previous&&files.length>=previous.lots.length,cols=keepExtent?Math.max(root.w,previous.cols):root.w,rows=keepExtent?Math.max(root.h,previous.rows):root.h;return {lots,districts,complexes:complexRegions,w:cols*BLOCK,d:rows*BLOCK,cols,rows};
}
export function streetPath(from,to){
 const door=a=>({x:a.x,z:a.z+a.d/2+.8}),a=door(from),b=door(to),az=(Math.floor(from.z/BLOCK)+1)*BLOCK,bz=(Math.floor(to.z/BLOCK)+1)*BLOCK;
 if(from===to)return [a,{x:a.x,z:az},{x:a.x+5,z:az},{x:a.x+5,z:az-2.3},{x:a.x,z:az-2.3},a];
 const streetX=(Math.floor(from.x/BLOCK)+(to.x>=from.x?1:0))*BLOCK;
 const raw=[a,{x:a.x,z:az},{x:streetX,z:az},{x:streetX,z:bz},{x:b.x,z:bz},b];
 return raw.filter((p,i)=>!i||p.x!==raw[i-1].x||p.z!==raw[i-1].z);
}
export function vehiclePath(from,to){
 if(from!==to)return streetPath(from,to).slice(1,-1);
 const x=Math.floor(from.x/BLOCK)*BLOCK,z=Math.floor(from.z/BLOCK)*BLOCK;
 return [{x:from.x,z:z+BLOCK},{x:x+BLOCK,z:z+BLOCK},{x:x+BLOCK,z},{x,z},{x,z:z+BLOCK},{x:from.x,z:z+BLOCK}];
}
