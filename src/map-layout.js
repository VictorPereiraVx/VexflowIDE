// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import {groupCompanions} from './complex-layout.js';
// Natural source pages packed in stable shelves. Files are the primary units.
import {previewLines} from './file-presentation.js';
export const PAGE=424, PAD=16, HEADER=42, LINE=15, FONT=11;
export function layoutFiles(files,aspect=1.7,complexes=[]){
 const root={kind:'folder',name:'',children:[],folders:new Map()};
 for(const source of [...files].sort((a,b)=>a.path.localeCompare(b.path))){
  const parts=source.path.split('/');let parent=root;
  for(const name of parts.slice(0,-1)){
   if(!parent.folders.has(name)){const folder={kind:'folder',name,children:[],folders:new Map()};parent.folders.set(name,folder);parent.children.push(folder);}
   parent=parent.folders.get(name);
  }
  const lines=previewLines(source);
  const columns=Math.max(1,Math.ceil(Math.sqrt(lines.length/100)-.35)),rows=Math.ceil(lines.length/columns);
  parent.children.push({...source,kind:'file',name:source.name||parts.at(-1),sourceLines:lines,columns,rows,w:PAGE*columns+PAD*2,h:HEADER+rows*LINE+PAD});
 }
 function size(folder,isRoot=false){
  if(folder.kind!=='complex')folder.children=groupCompanions(folder.children,c=>c.kind==='file'?c:null,complexes,complex=>({kind:'complex',name:complex.name,complex,children:[]}));
  folder.children.sort((a,b)=>(({folder:0,complex:1,file:2}[a.kind])-({folder:0,complex:1,file:2}[b.kind]))||a.name.localeCompare(b.name));
  for(const child of folder.children)if(child.kind!=='file')size(child);
  const gap=18,margin=isRoot?0:18,header=isRoot?0:32;
  const area=folder.children.reduce((sum,c)=>sum+(c.w+gap)*(c.h+gap),0);
  const target=Math.max(1,...folder.children.map(c=>c.w),Math.sqrt(area*(isRoot?aspect:1.4)));
  let x=margin,y=header+margin,row=0,right=0;
  for(const child of folder.children){
   if(x>margin&&x+child.w>target+margin){x=margin;y+=row+gap;row=0;}
   child.localX=x;child.localY=y;x+=child.w+gap;row=Math.max(row,child.h);right=Math.max(right,x-gap);
  }
  folder.w=Math.max(1,right+margin);folder.h=Math.max(1,y+row+margin);
 }
 size(root,true);
 const pages=[],folders=[],complexRegions=[];
 function place(node,x,y,path=''){
  node.x=x;node.y=y;if(node.kind==='file'){pages.push(node);return;}
  if(node.kind==='complex')complexRegions.push({id:node.complex.id,name:node.name,kind:node.complex.kind,x,y,w:node.w,h:node.h,files:node.children.map(c=>c.path)});else if(node!==root)folders.push({...node,path:path?path+'/'+node.name:node.name});
  const next=node===root?'':node.kind==='complex'?path:path?path+'/'+node.name:node.name;
  for(const child of node.children)place(child,x+child.localX,y+child.localY,next);
 }
 place(root,0,0);return {pages,folders,complexes:complexRegions,bounds:{x:0,y:0,w:root.w,h:root.h}};
}
export function sourcePoint(page,line=1){
 const index=Math.min(page.sourceLines.length-1,Math.max(0,line-1)),column=Math.floor(index/page.rows),row=index%page.rows;
 return {x:page.x+PAD+column*PAGE+22,y:page.y+HEADER+row*LINE+LINE/2};
}
export function sourceRegions(page,start,end){
 const first=Math.max(0,start-1),last=Math.min(page.sourceLines.length-1,end-1),regions=[];if(last<first)return regions;
 for(let column=Math.floor(first/page.rows);column<=Math.floor(last/page.rows);column++){
  const a=Math.max(first,column*page.rows)-column*page.rows,b=Math.min(last,(column+1)*page.rows-1)-column*page.rows;
  regions.push({x:page.x+PAD+column*PAGE,y:page.y+HEADER+a*LINE,w:PAGE-8,h:(b-a+1)*LINE});
 }return regions;
}
