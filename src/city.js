// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const api=typeof acquireVsCodeApi==='function'?acquireVsCodeApi():{postMessage(){}};
const $=id=>document.getElementById(id);
const post=(command,extra={})=>api.postMessage({command,...extra});
const show=(id,value)=>$(id).classList.toggle('hidden',!value);
const setText=(id,text)=>{$(id).textContent=text;};
const palette=[0x9583bd,0x6b94b5,0x69a598,0xaa83a2,0x939bc4,0xb29880];
let data, nodeById=new Map(), buildings=new Map(), filePlots=new Map(), selected, hovered;
let events=[], errorCount=0, runActive=false, frozen=false, replayTimer, mode='city', dirtyStats=false;
let eventCursor=-1, seenSequence=0, freshLines=[], timelineDirty=false, lastFailure;
const hits=new Map(), counts=new Map(), exceptionIds=new Set(), edges=new Map(), particles=[];
const allocations=new Map(), anchors=new Map(), labels=new Map(), objectMarkers=[],markerById=new Map();
const canvas=$('scene'),wrap=$('sceneWrap'),tooltip=$('tooltip');
const semanticContainer=document.createElement('div');semanticContainer.id='semanticLabels';wrap.append(semanticContainer);
const consolePreview=document.createElement('pre');consolePreview.id='consolePreview';consolePreview.textContent='';$('stdin').parentElement.before(consolePreview);
const outputButton=document.createElement('button');outputButton.textContent='⌨ Saída C#';outputButton.onclick=()=>post('output');document.querySelector('footer').append(outputButton);
const gatoDemoButton=document.createElement('button');gatoDemoButton.textContent='◇ GatoLive';gatoDemoButton.title='Abrir demonstração interativa de criação de objetos';gatoDemoButton.onclick=()=>post('demoGato');document.querySelector('footer').append(gatoDemoButton);
const demoActions=document.createElement('div');demoActions.id='demoActions';demoActions.className='hidden';$('flowPath').after(demoActions);
for(const[label,command]of [['＋ Criar gato','novo'],['Miar','miar'],['Gerar erro','erro'],['Sair','sair']]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>post('input',{text:command});demoActions.append(b);}
const zoomOut=document.createElement('button'),zoomIn=document.createElement('button');
zoomOut.id='zoomOut';zoomIn.id='zoomIn';zoomOut.className=zoomIn.className='icon';zoomOut.textContent='−';zoomIn.textContent='+';zoomOut.title='Diminuir zoom';zoomIn.title='Aumentar zoom';$('fit').before(zoomOut,zoomIn);
function zoomBy(factor){camera.zoom=Math.min(25,Math.max(.25,camera.zoom*factor));camera.updateProjectionMatrix();controls.update();}
zoomOut.onclick=()=>zoomBy(1/1.6);zoomIn.onclick=()=>zoomBy(1.6);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x101722,0);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.45;
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x101722,.005);
const camera=new THREE.OrthographicCamera(-40,40,30,-30,.1,5000);
camera.position.set(70,80,90);camera.lookAt(0,0,0);
const controls=new OrbitControls(camera,canvas);controls.enableRotate=false;controls.enableDamping=true;controls.dampingFactor=.09;
controls.zoomToCursor=true;
controls.mouseButtons.LEFT=THREE.MOUSE.PAN;controls.mouseButtons.RIGHT=THREE.MOUSE.PAN;controls.minZoom=.25;controls.maxZoom=25;controls.zoomSpeed=1.15;
controls.touches.ONE=THREE.TOUCH.PAN;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
scene.add(new THREE.HemisphereLight(0xc8c8ff,0x111728,2));
const light=new THREE.DirectionalLight(0xc2e5ff,3);light.position.set(-30,70,20);scene.add(light);
const rim=new THREE.DirectionalLight(0x8866ea,2);rim.position.set(50,20,-50);scene.add(rim);
const city=new THREE.Group(),routes=new THREE.Group(),traffic=new THREE.Group();scene.add(city,routes,traffic);
let totalBounds={x:0,y:0,w:80,h:60}, floor;
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),interactables=[];
const clock=new THREE.Clock();
const format=n=>n.toLocaleString('pt-BR');
function disposeGroup(group) {
  group.traverse(obj=>{obj.geometry?.dispose();if(obj.material){for(const material of(Array.isArray(obj.material)?obj.material:[obj.material])){material.map?.dispose();material.dispose();}}});
  group.clear();
}
function hash(str){let h=2166136261;for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);return h>>>0;}
// Ordered bisection keeps nearby source files together and uses source lines as area.
function partition(items,rect) {
  if(!items.length)return[];
  if(items.length===1)return[{item:items[0],...rect}];
  const total=items.reduce((sum,item)=>sum+Math.max(1,item.weight),0);let cut=1,subtotal=Math.max(1,items[0].weight);
  while(cut<items.length-1&&subtotal<total*.5){subtotal+=Math.max(1,items[cut].weight);cut++;}
  const ratio=subtotal/total;
  if(rect.w>=rect.h){const a=rect.w*ratio;return [...partition(items.slice(0,cut),{...rect,w:a}),...partition(items.slice(cut),{...rect,x:rect.x+a,w:rect.w-a})];}
  const a=rect.h*ratio;return[...partition(items.slice(0,cut),{...rect,h:a}),...partition(items.slice(cut),{...rect,y:rect.y+a,h:rect.h-a})];
}
function sprite(text,color='#92a5bd',size=5) {
  const c=document.createElement('canvas');c.width=512;c.height=64;const ctx=c.getContext('2d');
  ctx.font='600 23px Segoe UI';ctx.fillStyle=color;ctx.fillText(text.length>42?text.slice(0,39)+'…':text,4,43);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.SpriteMaterial({map:texture,depthTest:false,transparent:true});const s=new THREE.Sprite(material);s.scale.set(size*8,size,1);s.renderOrder=9;return s;
}
function addBuilding(node,rect,fileColor) {
  const margin=Math.min(.75,rect.w*.16,rect.h*.16),w=Math.max(.25,rect.w-margin*2),d=Math.max(.25,rect.h-margin*2);
  const height=Math.max(1.5,Math.min(12,1.6+Math.log2(Math.max(1,node.lines))*1.3));
  const x=rect.x+rect.w/2-totalBounds.w/2,z=rect.y+rect.h/2-totalBounds.h/2;
  const color=new THREE.Color(fileColor);color.offsetHSL((hash(node.id)%13-6)*.002,0,(hash(node.id)%15-7)*.003);
  const material=new THREE.MeshStandardMaterial({color,metalness:.25,roughness:.6,emissive:0x000000});
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,height,d),material);mesh.position.set(x,.3+height/2,z);mesh.userData={id:node.id};city.add(mesh);interactables.push(mesh);
  const capMat=new THREE.MeshStandardMaterial({color:color.clone().offsetHSL(0,-.12,.2),metalness:.2,roughness:.5});
  const cap=new THREE.Mesh(new THREE.BoxGeometry(w+.08,.22,d+.08),capMat);cap.position.set(x,.32+height,z);city.add(cap);
  const outline=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:0xc6bbe8,transparent:true,opacity:.16}));outline.position.copy(mesh.position);city.add(outline);
  const windows=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xc8ecfc,transparent:true,opacity:.3}),12);
  const dummy=new THREE.Object3D();let k=0;const rows=Math.min(3,Math.max(1,Math.floor(height/2.5)));
  for(let row=0;row<rows;row++)for(let col=0;col<2;col++){
    dummy.position.set(x-w*.22+col*w*.44,1.3+row*2.1,z+d/2+.01);dummy.rotation.set(0,0,0);dummy.scale.set(Math.min(.55,w*.2),.45,1);dummy.updateMatrix();windows.setMatrixAt(k++,dummy.matrix);
    dummy.position.set(x+w/2+.01,1.3+row*2.1,z-d*.22+col*d*.44);dummy.rotation.set(0,Math.PI/2,0);dummy.scale.set(Math.min(.55,d*.2),.45,1);dummy.updateMatrix();windows.setMatrixAt(k++,dummy.matrix);
  }
  windows.count=k;city.add(windows);
  buildings.set(node.id,{node,mesh,cap,outline,windows,color,height,w,d,x,z,pulse:0,active:0});
}
function layoutSymbols(nodes,rect,fileColor) {
  const children=nodes.map(n=>({...n,weight:Math.max(1,n.lines)}));
  for(const region of partition(children,rect)) {
    const n=region.item;const nested=data.nodes.filter(x=>x.parent===n.id);
    if(nested.length) {
      anchors.set(n.id,{x:region.x+region.w/2-totalBounds.w/2,z:region.y+region.h/2-totalBounds.h/2,node:n});
      const gap=Math.min(.55,region.w*.05,region.h*.05);
      layoutSymbols(nested,{x:region.x+gap,y:region.y+gap,w:Math.max(.25,region.w-gap*2),h:Math.max(.25,region.h-gap*2)},fileColor);
    }else addBuilding(n,region,fileColor);
  }
}
function buildMap(map) {
  data=map;nodeById=new Map(map.nodes.map(n=>[n.id,n]));buildings.clear();filePlots.clear();interactables.length=0;anchors.clear();labels.clear();objectMarkers.length=0;markerById.clear();$('semanticLabels').replaceChildren();
  disposeGroup(city);disposeGroup(routes);disposeGroup(traffic);edges.clear();particles.length=0;
  setText('project',map.name||'Projeto C#');setText('fileCount',format(map.files.length));setText('methodCount',format(map.nodes.filter(n=>['method','constructor','accessor'].includes(n.kind)).length));
  show('loading',false);show('empty',!map.files.length);status('Pronto para explorar');
  const total=map.files.reduce((sum,f)=>sum+f.lines,0);const area=Math.max(800,Math.min(90000,total*8));totalBounds={x:0,y:0,w:Math.sqrt(area)*1.25,h:Math.sqrt(area)/1.25};
  floor=new THREE.Mesh(new THREE.BoxGeometry(totalBounds.w+4,.18,totalBounds.h+4),new THREE.MeshStandardMaterial({color:0x202c40,metalness:.1,roughness:1}));floor.position.y=-.1;city.add(floor);
  const grid=new THREE.GridHelper(Math.max(totalBounds.w,totalBounds.h)*1.7,60,0x2c3a52,0x1b2c43);grid.position.y=-.2;city.add(grid);
  const regions=partition(map.files.map(f=>({...f,weight:f.lines})),totalBounds);
  for(const region of regions) {
    const file=region.item;const hue=palette[hash(file.path.split('/')[0])%palette.length];
    const margin=Math.min(1.1,region.w*.1,region.h*.1);const w=Math.max(.35,region.w-margin*2),d=Math.max(.35,region.h-margin*2);
    const x=region.x+region.w/2-totalBounds.w/2,z=region.y+region.h/2-totalBounds.h/2;
    const slab=new THREE.Mesh(new THREE.BoxGeometry(w,.22,d),new THREE.MeshStandardMaterial({color:hue,transparent:true,opacity:.13,roughness:.9}));slab.position.set(x,.13,z);city.add(slab);filePlots.set(file.path,slab);
    const line=new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry),new THREE.LineBasicMaterial({color:hue,transparent:true,opacity:.45}));line.position.copy(slab.position);city.add(line);
    const inner={x:region.x+margin+.5,y:region.y+margin+1,w:Math.max(.5,w-1),h:Math.max(.5,d-1.7)};
    const nodes=map.nodes.filter(n=>n.parent==='file:'+file.path);
    if(nodes.length)layoutSymbols(nodes,inner,hue);
    else addBuilding({id:file.id,name:file.name,kind:'file',file:file.path,line:1,lines:file.lines,signature:'',traceable:false},inner,hue);
    if(region.w>7&&region.h>7){const label=sprite(file.path,'#9fa7c7',Math.min(1.4,region.w/28));label.position.set(x,.55,z+d/2-.7);city.add(label);}
  }
  for(const diag of map.diagnostics||[])markFileError(diag.file,diag.message);
  for(const relation of map.edges||[]) {
    const edge=edgeFor(relation.from,relation.to);
    if(edge){edge.line.material.color.setHex(0x807da8);edge.line.material.opacity=.18;edge.structural=true;}
  }
  for(const [id,b]of buildings){
    const element=document.createElement('div');element.className='semanticLabel';const title=document.createElement('b');title.textContent=b.node.name;
    const detail=document.createElement('span');detail.textContent=b.node.kind+' · '+b.node.lines+' linhas';
    const code=document.createElement('pre');const file=map.files.find(f=>f.path===b.node.file);const source=(file?.source||'').split('\n').slice((b.node.line||1)-1,b.node.endLine||b.node.line+20).slice(0,28).join('\n');code.textContent=source;
    element.append(title,detail,code);$('semanticLabels').append(element);labels.set(id,{element,title,detail,code,source});
  }
  fit();if(mode==='blocks')switchMode('blocks');
}
function fit() {
  const width=wrap.clientWidth,height=wrap.clientHeight,aspect=width/height;
  const extent=Math.max(totalBounds.w,totalBounds.h)*.7;
  camera.left=-extent*aspect;camera.right=extent*aspect;camera.top=extent;camera.bottom=-extent;
  camera.zoom=1;const distance=Math.max(80,extent*2.2);
  if(mode==='city'){camera.up.set(0,1,0);camera.position.set(distance*.9,distance*1.15,distance*1.1);}else{camera.up.set(0,0,-1);camera.position.set(0,distance*2,.001);}
  camera.lookAt(0,0,0);controls.target.set(0,0,0);camera.updateProjectionMatrix();controls.update();
}
function switchMode(value) {
  mode=value;$('cityMode').classList.toggle('selected',value==='city');$('blocksMode').classList.toggle('selected',value==='blocks');
  for(const b of buildings.values()) {
    b.mesh.scale.y=value==='city'?1:.09;b.mesh.position.y=.3+b.height*b.mesh.scale.y/2;b.cap.position.y=.32+b.height*b.mesh.scale.y;
    b.outline.visible=value==='city';b.windows.visible=value==='city';
  }
  fit();
}
function status(text,state='') {setText('status',text);$('status').className='status '+state;const icon=document.createElement('i');$('status').prepend(icon);}
function inspect(id) {
  const n=nodeById.get(id)||data?.files.find(f=>f.id===id);if(!n)return;selected=n;
  setText('nodeKind',(n.kind||'file').toUpperCase()+(n.traceable===false?' · SEM TRACE':''));setText('nodeName',n.name);
  setText('nodePath',(n.file||n.path)+(n.line?' : '+n.line:'')+' · '+n.lines+' linhas');
  setText('signature',n.signature||'');show('signature',!!n.signature);show('nodeActions',true);setText('nodeHits',allocations.has(id)?format(allocations.get(id))+' instâncias criadas':format(hits.get(id)||0)+' chamadas');
}
function highlightPath(event,review=false) {
  const stack=event.stack?.length?event.stack:[event.id];
  if(review)for(const b of buildings.values()){b.active=0;b.pulse=0;}
  for(const id of stack){const b=buildings.get(id);if(b)b.pulse=Math.max(b.pulse,event.kind==='exception'?3:1.5);}
  const fragment=document.createDocumentFragment();
  stack.forEach((id,index)=>{if(index){const a=document.createElement('span');a.className='pathArrow';a.textContent='→';fragment.append(a);}const n=nodeById.get(id);const b=document.createElement('button');b.className='pathNode'+(event.kind==='exception'?' exception':'');b.textContent=(n?.name||id).split('(')[0];b.onclick=()=>{inspect(id);post('open',{id});};fragment.append(b);});
  $('flowPath').replaceChildren(fragment);$('flowPath').scrollLeft=$('flowPath').scrollWidth;
  if(event.kind==='exception'){show('errorDetail',true);setText('errorTitle',(event.exceptionType||'Exceção').split('.').at(-1));setText('errorMessage',event.message||'');setText('flowBadge','EXCEÇÃO');$('flowBadge').className='error';}
  else { if(review)show('errorDetail',false);setText('flowBadge',review?'HISTÓRICO':'AO VIVO');$('flowBadge').className=review?'':'live'; }
}
function edgeFor(from,to) {
  const key=from+'>'+to;if(edges.has(key))return edges.get(key);
  const a=buildings.get(from)||anchors.get(from),b=buildings.get(to)||anchors.get(to);if(!a||!b)return null;
  return connect(a,b,key);
}
function connect(a,b,key) {
  const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x,.75,a.z),new THREE.Vector3((a.x+b.x)/2,Math.min(15,3+Math.hypot(a.x-b.x,a.z-b.z)*.15),(a.z+b.z)/2),new THREE.Vector3(b.x,.75,b.z));
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(35)),new THREE.LineBasicMaterial({color:0x65dfc5,transparent:true,opacity:.35}));routes.add(line);
  const edge={curve,line,hits:0};edges.set(key,edge);return edge;
}
function animateCall(event) {
  const stack=event.stack||[];for(let i=1;i<stack.length;i++){
    const edge=edgeFor(stack[i-1],stack[i]);if(!edge)continue;
    edge.hits++;edge.structural=false;edge.line.material.opacity=.5;edge.line.material.color.setHex(event.kind==='exception'?0xff657e:0x65dfc5);
    if(particles.length<130){const particle=new THREE.Mesh(new THREE.SphereGeometry(.27,8,6),new THREE.MeshBasicMaterial({color:event.kind==='exception'?0xff718b:0x93ffe0}));traffic.add(particle);particles.push({mesh:particle,curve:edge.curve,born:performance.now(),duration:event.kind==='exception'?1700:1100});}
  }
}
function receiveTrace(event,append=true) {
  if(append){if(event.sequence<=seenSequence)return;seenSequence=event.sequence;if(events.length<50000)events.push(event);eventCursor=events.length-1;}
  const b=buildings.get(event.id);
  const instance=markerById.get(event.objectId);if(instance){instance.material.color.setHex(event.kind==='exception'?0xff6e92:0x9effe1);instance.material.emissiveIntensity=event.kind==='exit'?.4:1.8;}
  if(event.kind==='enter'){hits.set(event.id,(hits.get(event.id)||0)+1);if(b){b.active++;b.pulse=1.8;}animateCall(event);}
  if(event.kind==='create'){
    allocations.set(event.id,(allocations.get(event.id)||0)+1);animateCall(event);if(b)b.pulse=2;
    const anchor=anchors.get(event.id)||b;
    if(anchor&&(allocations.get(event.id)||0)<=24){const number=allocations.get(event.id)-1;const dot=new THREE.Mesh(new THREE.BoxGeometry(.65,.65,.65),new THREE.MeshStandardMaterial({color:0x8ff0cb,emissive:0x257653,emissiveIntensity:.7}));dot.position.set(anchor.x+Math.cos(number*2.4)*(2+number*.08),.7,anchor.z+Math.sin(number*2.4)*(2+number*.08));dot.userData={id:event.id,objectId:event.objectId};city.add(dot);interactables.push(dot);objectMarkers.push(dot);if(event.objectId)markerById.set(event.objectId,dot);
      const caller=event.stack?.at(-2),origin=buildings.get(caller)||anchors.get(caller);
      if(origin){const route=connect(origin,{x:dot.position.x,z:dot.position.z},'instance:'+event.objectId);route.line.material.opacity=.42;route.hits=1;}
    }
  }
  if(event.kind==='exit'&&b){b.active=Math.max(0,b.active-1);b.pulse=Math.max(b.pulse,.7);}
  if(event.kind==='exception'){errorCount++;exceptionIds.add(event.id);for(const id of event.stack||[])exceptionIds.add(id);if(b)b.pulse=3;animateCall(event);}
  dirtyStats=true;timelineDirty=true;
  if(event.kind==='exception'&&(!lastFailure||lastFailure.message!==event.message||(event.stack?.length||0)>(lastFailure.stack?.length||0)))lastFailure=event;
  if(event.kind==='enter'||event.kind==='create')lastFailure=undefined;
  if(!frozen){highlightPath(lastFailure||event);freshLines.unshift(event);freshLines=freshLines.slice(0,24);}
}
function updateStats() {
  if(!dirtyStats)return;dirtyStats=false;
  setText('eventCount',format(events.length));setText('errorCount',format(errorCount));$('errorCount').parentElement.classList.toggle('hasError',errorCount>0);
  if(selected)setText('nodeHits',format(hits.get(selected.id)||0)+' chamadas');
  $('scrubber').max=Math.max(0,events.length-1);if(!frozen)$('scrubber').value=events.length-1;setText('position',(events.length?eventCursor+1:0)+' / '+events.length);
}
function eventRows(items) {
  const fragment=document.createDocumentFragment();
  for(const e of items.slice(0,12)) {
    const n=nodeById.get(e.id),row=document.createElement('div');row.className='eventRow '+e.kind;
    const symbol=document.createElement('span');symbol.className='eventSymbol';symbol.textContent=e.kind==='enter'?'↘':e.kind==='exit'?'↗':e.kind==='create'?'＋':'!';
    const name=document.createElement('b');name.textContent=n?.name||e.id;
    const time=document.createElement('time');time.textContent=new Date(e.time).toLocaleTimeString('pt-BR',{hour12:false})+' · T'+e.thread;
    row.append(symbol,name,time);row.onclick=()=>{inspect(e.id);highlightPath(e,true);};fragment.append(row);
  }
  $('eventList').replaceChildren(fragment);
}
function resetTrace() {
  events=[];hits.clear();exceptionIds.clear();counts.clear();allocations.clear();errorCount=0;seenSequence=0;eventCursor=-1;frozen=false;freshLines=[];lastFailure=undefined;timelineDirty=true;dirtyStats=true;
  for(const marker of objectMarkers){city.remove(marker);marker.geometry.dispose();marker.material.dispose();const i=interactables.indexOf(marker);if(i>=0)interactables.splice(i,1);}objectMarkers.length=0;markerById.clear();
  disposeGroup(routes);disposeGroup(traffic);edges.clear();particles.length=0;
  for(const b of buildings.values()){b.pulse=0;b.active=0;}
  show('errorDetail',false);$('flowPath').innerHTML='<span class="flowEmpty">Preparando execução instrumentada…</span>';setText('flowBadge','COMPILANDO');$('flowBadge').className='';
}
function review(index) {
  if(!events.length)return;frozen=true;eventCursor=Math.min(events.length-1,Math.max(0,index));
  $('scrubber').value=eventCursor;setText('position',(eventCursor+1)+' / '+events.length);highlightPath(events[eventCursor],true);inspect(events[eventCursor].id);eventRows(events.slice(Math.max(0,eventCursor-11),eventCursor+1).reverse());
  status('Revisando eventos capturados');setText('viewscale','Histórico real · evento '+(eventCursor+1));
}
function markFileError(file,message) {
  const slab=filePlots.get(file);if(slab){slab.material.color.setHex(0xff657e);slab.material.opacity=.28;}
  for(const b of buildings.values())if(b.node.file===file)exceptionIds.add(b.node.id);
}
function receive(message) {
  if(message.kind==='clearTrace'){resetTrace();runActive=false;show('run',true);show('stop',false);show('demoActions',false);setText('flowBadge','AGUARDANDO');return;}
  if(message.kind==='pendingChanges'){setText('viewscale',message.message);return;}
  if(message.kind==='map'){buildMap(message);return;}
  if(['enter','exit','exception','create'].includes(message.kind)){receiveTrace(message);return;}
  if(message.kind==='resetRun'){resetTrace();consolePreview.textContent='';runActive=true;show('run',false);show('stop',true);show('demoActions',false);return;}
  if(message.kind==='output'){consolePreview.textContent=(consolePreview.textContent+'\n'+message.text).split('\n').slice(-3).join('\n').trim();return;}
  if(message.kind==='phase') {
    if(message.phase==='running'){show('loading',false);show('demoActions',data?.name==='GatoLive');status('Executando · fluxo ao vivo','running');setText('viewscale','Métodos em execução · dados reais');setText('flowBadge','AO VIVO');$('flowBadge').className='live';}
    else {show('loading',true);setText('loadingText',message.message);status(message.phase==='index'?'Indexando C#':'Preparando execução');}
    return;
  }
  if(message.kind==='complete'||message.kind==='stopped') {
    runActive=false;show('run',true);show('stop',false);show('loading',false);show('demoActions',false);
    for(const b of buildings.values())b.active=0;
    const failed=message.exitCode!==0&&message.exitCode!==null;
    status(message.cancelled?'Execução interrompida':failed?'Execução encerrada com erro':errorCount?'Concluído · exceções registradas':'Execução concluída',failed?'failed':'');
    setText('flowBadge',errorCount?'ERRO REGISTRADO':'CONCLUÍDO');$('flowBadge').className=errorCount?'error':'';
    setText('viewscale','Histórico disponível · '+format(events.length)+' eventos');return;
  }
  if(message.kind==='engineError') {show('loading',false);status('Não foi possível executar','failed');show('errorDetail',true);setText('errorTitle','Vexflow · projeto C#');setText('errorMessage',message.message);show('run',true);show('stop',false);return;}
  if(message.kind==='warning'){show('errorDetail',true);setText('errorTitle','Cobertura do rastreamento');setText('errorMessage',message.message);return;}
  if(message.kind==='buildDiagnostic'){markFileError(message.file,message.message);show('errorDetail',true);setText('errorTitle',message.code+' · linha '+message.line);setText('errorMessage',message.message);return;}
  if(message.kind==='empty'){show('loading',false);show('empty',true);return;}
  if(message.kind==='history') {resetTrace();for(const event of message.events||[])receiveTrace(event);dirtyStats=true;return;}
  if(message.kind==='selectFile'){const current=(message.file||'').replaceAll('\\','/');for(const [file,plot]of filePlots)plot.material.opacity=file===current? .25:.13;return;}
  if(message.kind==='selectNode'){const match=data?.nodes.filter(n=>n.file===message.file&&n.line<=message.line&&n.endLine>=message.line).sort((a,b)=>a.lines-b.lines)[0];if(match)inspect(match.id);}
}
window.addEventListener('message',e=>receive(e.data));
$('run').onclick=()=>post('run');$('stop').onclick=()=>post('stop');$('refresh').onclick=()=>post('refresh');$('openProject').onclick=$('emptyOpen').onclick=()=>post('openProject');$('demo').onclick=()=>post('demo');
$('extensions').onclick=()=>post('extensions');$('export').onclick=()=>post('export');$('fit').onclick=fit;$('cityMode').onclick=()=>switchMode('city');$('blocksMode').onclick=()=>switchMode('blocks');$('openCode').onclick=()=>selected&&post('open',{id:selected.id});
$('scrubber').oninput=()=>{clearInterval(replayTimer);review(Number($('scrubber').value));};
$('replay').onclick=()=>{
  if(!events.length)return;clearInterval(replayTimer);eventCursor=0;review(0);$('replay').textContent='Ⅱ';
  replayTimer=setInterval(()=>{if(eventCursor>=events.length-1){clearInterval(replayTimer);$('replay').textContent='▷';return;}review(++eventCursor);},220);
};
$('liveButton').onclick=()=>{clearInterval(replayTimer);frozen=false;if(events.length){eventCursor=events.length-1;highlightPath(events.at(-1));freshLines=events.slice(-24).reverse();dirtyStats=true;timelineDirty=true;}status(runActive?'Executando · fluxo ao vivo':'Últimos eventos capturados',runActive?'running':'');setText('viewscale',runActive?'Métodos em execução · dados reais':'Histórico disponível');};
function sendInput(){if(!$('stdin').value)return;post('input',{text:$('stdin').value});$('stdin').value='';}
$('sendInput').onclick=sendInput;$('stdin').onkeydown=e=>{if(e.key==='Enter')sendInput();};
let origin,dragged=false;
canvas.addEventListener('pointerdown',e=>{origin={x:e.clientX,y:e.clientY};dragged=false;});
canvas.addEventListener('pointermove',e=>{
  if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>5)dragged=true;
  const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(interactables,false)[0];hovered=hit?.object.userData.id;
  if(hovered&&!dragged){const b=buildings.get(hovered)||anchors.get(hovered);tooltip.replaceChildren();const title=document.createElement('b');title.textContent=b.node.name+(hit.object.userData.objectId?' · instância #'+hit.object.userData.objectId:'');const small=document.createElement('small');small.textContent=b.node.file+' · '+b.node.lines+' linhas · '+(allocations.has(hovered)?allocations.get(hovered)+' instâncias':(hits.get(hovered)||0)+' chamadas');tooltip.append(title,small);tooltip.style.left=Math.min(rect.width-255,Math.max(5,e.clientX-rect.left+12))+'px';tooltip.style.top=Math.max(35,Math.min(rect.height-90,e.clientY-rect.top-65))+'px';show('tooltip',true);canvas.style.cursor='pointer';}
  else{show('tooltip',false);canvas.style.cursor=dragged?'grabbing':'grab';}
});
canvas.addEventListener('pointerup',()=>{if(!dragged&&hovered){inspect(hovered);post('open',{id:hovered});}origin=null;dragged=false;});
canvas.addEventListener('pointerleave',()=>{show('tooltip',false);hovered=undefined;origin=null;});
new ResizeObserver(()=>{renderer.setSize(wrap.clientWidth,wrap.clientHeight,false);const extent=camera.top;camera.left=-extent*wrap.clientWidth/wrap.clientHeight;camera.right=-camera.left;camera.updateProjectionMatrix();}).observe(wrap);
let uiTime=0;
function semanticZoom() {
  const width=wrap.clientWidth,height=wrap.clientHeight;
  for(const[id,b]of buildings) {
    const label=labels.get(id);if(!label)continue;
    const world=new THREE.Vector3(b.x,b.cap.position.y+.2,b.z),center=world.clone().project(camera);
    const corners=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([sx,sz])=>new THREE.Vector3(b.x+sx*b.w/2,world.y,b.z+sz*b.d/2).project(camera));
    const pixelWidth=(Math.max(...corners.map(v=>v.x))-Math.min(...corners.map(v=>v.x)))*width/2;
    const x=(center.x*.5+.5)*width,y=(-center.y*.5+.5)*height;
    const visible=pixelWidth>=55&&x>=-50&&x<=width+50&&y>=35&&y<=height-50;
    label.element.style.display=visible?'block':'none';if(!visible)continue;
    const codeVisible=pixelWidth>=235,detailVisible=pixelWidth>=135;
    label.element.className='semanticLabel'+(codeVisible?' sourceVisible':'')+(exceptionIds.has(id)?' sourceError':'');
    label.element.style.left=x+'px';label.element.style.top=y+'px';label.element.style.width=Math.min(width*.88,codeVisible?pixelWidth*.82:Math.max(70,pixelWidth*.85))+'px';
    label.title.style.fontSize=pixelWidth>235?'11px':'8px';label.detail.style.display=detailVisible?'block':'none';label.code.style.display=codeVisible?'block':'none';
    label.element.style.maxHeight=Math.min(height*.73,Math.max(100,pixelWidth*.75))+'px';
  }
}
function draw() {
  requestAnimationFrame(draw);const delta=Math.min(.1,clock.getDelta()),now=performance.now();controls.update();
  for(const[id,b]of buildings){b.pulse=Math.max(0,b.pulse-delta*.8);const exception=exceptionIds.has(id),live=b.active>0||b.pulse>0;
    if(exception){b.mesh.material.color.setHex(0xbd546e);b.cap.material.color.setHex(0xff7d94);b.mesh.material.emissive.setHex(0x78203f);b.mesh.material.emissiveIntensity=.15+b.pulse*.12;}
    else if(live){b.mesh.material.color.setHex(0x439582);b.cap.material.color.setHex(0x8aead2);b.mesh.material.emissive.setHex(0x20b88d);b.mesh.material.emissiveIntensity=.2+b.pulse*.18;}
    else{b.mesh.material.color.copy(b.color);b.cap.material.color.copy(b.color).offsetHSL(0,-.12,.2);b.mesh.material.emissive.setHex(0);}
    if(id===hovered||id===selected?.id){b.mesh.material.emissive.setHex(exception?0xd75a82:0x7668b2);b.mesh.material.emissiveIntensity=.28;}
  }
  for(let i=particles.length-1;i>=0;i--){const p=particles[i],t=(now-p.born)/p.duration;if(t>=1){traffic.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();particles.splice(i,1);}else p.mesh.position.copy(p.curve.getPoint(t));}
  if(now-uiTime>100){updateStats();semanticZoom();if(timelineDirty&&!frozen){eventRows(freshLines);timelineDirty=false;}uiTime=now;}
  renderer.render(scene,camera);
}
draw();post('ready');
// Read-only state for application verification; contains no filesystem bridge.
window.vexflowState=()=>({files:data?.files.length||0,nodes:data?.nodes.length||0,buildings:buildings.size,events:events.length,errors:errorCount,allocations:[...allocations.values()].reduce((a,b)=>a+b,0),objectIds:[...markerById.keys()],running:runActive,mode,cameraZoom:camera.zoom,selected:selected?.id,edgeCount:edges.size,codeCards:[...labels.values()].filter(l=>l.element.style.display!=='none'&&l.code.style.display==='block').length});
