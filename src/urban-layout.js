// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import {BLOCK,cityLayout,streetPath,vehiclePath} from './city-layout.js';

// A smooth, bounded warp shared by streets and their travelers. The Jacobian
// remains positive: blocks cannot fold over one another as the map expands.
export function warpPoint(p){return {x:p.x+2.8*Math.sin(p.z/(BLOCK*1.7)),z:p.z+2.8*Math.sin(p.x/(BLOCK*2.3))};}
export function sampleCurve(points,step=2){const result=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/step));for(let j=0;j<n;j++)result.push(warpPoint({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n}));}result.push(warpPoint(points.at(-1)));return result;}
export function roundaboutRoute(points,bounds={w:Infinity,d:Infinity}){
 const step=BLOCK*4,split=[points[0]],radius=2.8;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],horizontal=a.z===b.z,fixed=horizontal?a.z:a.x,start=horizontal?a.x:a.z,end=horizontal?b.x:b.z;
  if(Math.abs(fixed/step-Math.round(fixed/step))<1e-6){const between=[];for(let n=Math.floor(Math.min(start,end)/step)+1;n*step<Math.max(start,end);n++)between.push(n*step);if(end<start)between.reverse();for(const value of between)split.push(horizontal?{x:value,z:fixed}:{x:fixed,z:value});}split.push(b);
 }
 const result=[split[0]];for(let i=1;i<split.length-1;i++){const a=split[i-1],p=split[i],b=split[i+1],center=p.x>=0&&p.z>=0&&p.x<=bounds.w&&p.z<=bounds.d&&Math.abs(p.x/step-Math.round(p.x/step))<1e-6&&Math.abs(p.z/step-Math.round(p.z/step))<1e-6;
  if(!center){result.push(p);continue;}const entry=Math.atan2(a.z-p.z,a.x-p.x),exit=Math.atan2(b.z-p.z,b.x-p.x);let sweep=(exit-entry+Math.PI*2)%(Math.PI*2);if(sweep<.001){result.push(p);continue;}const n=Math.ceil(sweep/.16);for(let j=0;j<=n;j++){const angle=entry+sweep*j/n;result.push({x:p.x+Math.cos(angle)*radius,z:p.z+Math.sin(angle)*radius});}
 }result.push(split.at(-1));return result;
}
export function urbanRoute(from,to,vehicle=false,bounds){
 const raw=b=>({...b,x:b.file?.ux??b.ux??b.x,z:b.file?.uz??b.uz??b.z});const a=raw(from),b=from===to?a:raw(to);
 return sampleCurve(roundaboutRoute((vehicle?vehiclePath:streetPath)(a,b),bounds));
}
function regions(lots,key){
 const groups=new Map();for(const lot of lots)for(const id of key(lot)){if(!groups.has(id))groups.set(id,[]);groups.get(id).push(lot);}
 const result=[];for(const [id,group] of groups){const rows=new Map();for(const lot of group){if(!rows.has(lot.gz))rows.set(lot.gz,[]);rows.get(lot.gz).push(lot.gx);}const rectangles=[];
  for(const [z,xs] of [...rows].sort((a,b)=>a[0]-b[0])){xs.sort((a,b)=>a-b);for(let i=0;i<xs.length;){const start=xs[i];let end=start;while(i+1<xs.length&&xs[i+1]===end+1)end=xs[++i];const previous=rectangles.find(r=>r.gx===start&&r.cols===end-start+1&&r.gz+r.rows===z);if(previous)previous.rows++;else rectangles.push({gx:start,gz:z,cols:end-start+1,rows:1});i++;}}
  rectangles.forEach((r,i)=>result.push({path:id,name:id.split('/').at(-1),x:r.gx*BLOCK,z:r.gz*BLOCK,w:r.cols*BLOCK,d:r.rows*BLOCK,depth:id.split('/').length,label:i===0}));
 }return result;
}
export function urbanLayout(files,previous,complexes=[],saved){
 const base=cityLayout(files,null,complexes),prior=previous?.positions||saved?.positions||{},positions={},occupied=new Set(),lots=[],keys=new Set(files.map(f=>f.path));
 // Retain removed lots as a bounded reserve, so undo/recreate restores a place.
 for(const [path,p] of Object.entries(prior)){if(!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isInteger(n)||n<0||n>2000)||occupied.has(p.join(':')))continue;if(!keys.has(path)&&Object.keys(positions).length>files.length+1024)continue;positions[path]=p;occupied.add(p.join(':'));}
 const first=!Object.keys(positions).length;
 for(const file of base.lots){let p=positions[file.path];if(!p){if(first)p=[file.gx+Math.floor(file.gx/4),file.gz+Math.floor(file.gz/4)];else{
   const folder=file.path.split('/').slice(0,-1).join('/'),siblings=base.lots.filter(f=>positions[f.path]&&(file.complexId&&f.complexId===file.complexId||f.path.split('/').slice(0,-1).join('/')===folder));const anchor=siblings.length?positions[siblings[0].path]:[file.gx,file.gz];let best;
   for(let radius=0;!best;radius++){const candidates=[];for(let dx=-radius;dx<=radius;dx++)for(const dz of radius?[ -radius,radius ]:[0])candidates.push([anchor[0]+dx,anchor[1]+dz]);for(let dz=-radius+1;dz<radius;dz++)for(const dx of[-radius,radius])candidates.push([anchor[0]+dx,anchor[1]+dz]);best=candidates.filter(([x,z])=>x>=0&&z>=0&&!occupied.has(x+':'+z)).sort((a,b)=>(a[0]+a[1])-(b[0]+b[1])||a[1]-b[1])[0];}p=best;
  }positions[file.path]=p;occupied.add(p.join(':'));}
  const [gx,gz]=p,ux=(gx+.5)*BLOCK,uz=(gz+.5)*BLOCK;lots.push({...file,...warpPoint({x:ux,z:uz}),ux,uz,gx,gz});
 }
 const cols=Math.max(previous?.cols||saved?.cols||1,...Object.values(positions).map(p=>p[0]+1)),rows=Math.max(previous?.rows||saved?.rows||1,...Object.values(positions).map(p=>p[1]+1));
 const districts=regions(lots,f=>{const parts=f.path.split('/').slice(0,-1);return parts.map((_,i)=>parts.slice(0,i+1).join('/'));});
 const complexRegions=regions(lots,f=>f.complexId?[f.complexId]:[]).map(r=>{const c=complexes.find(c=>c.id===r.path);return {...r,id:r.path,name:c?.name||r.path,kind:c?.kind,files:lots.filter(f=>f.complexId===r.path&&f.ux>r.x&&f.ux<r.x+r.w&&f.uz>r.z&&f.uz<r.z+r.d).map(f=>f.path)};});
 return {lots,districts,complexes:complexRegions,positions,version:1,cols,rows,w:cols*BLOCK,d:rows*BLOCK};
}
