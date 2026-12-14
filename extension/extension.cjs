// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const fileTypes = require('./file-types.json');
const knownFile=file=>fileTypes.extensions[path.extname(file).toLowerCase()]||Object.entries(fileTypes.names).find(([name])=>name.toLowerCase()===path.basename(file).toLowerCase())?.[1];

let context, panel, map, runner, output, diagnosticCollection, activeDecoration, errorDecoration, status;
let scanning = false, rescan = false, pendingRun = false, history = [], lastTrace, paused = false;
let cancelled = false, scanTask, mapDirty = false, editorOpen = false, changingLayout = false, routingEditor = false, openingEditor = false, lastPhase, lastCompletion, consoleVisible = false;
const editTimers=new Map();let draftProcesses=new Map(),draftRevision=0,fileTimer,sourceWatcher,workspaceNotice='',discoveryNotice='';
let semanticProcess,semanticTimer,semanticRevision=0,closeTask;
const cap = 50000;
const workspaceRoot = () => vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
// A running snapshot continues to address its original files if workspace roots change.
const root = () => runner&&map?.root ? map.root : workspaceRoot();
const engine = () => vscode.workspace.getConfiguration('vexflow').get('enginePath') || path.resolve(context.extensionPath, '../../engine/Vexflow.Engine.dll');
const ignoredFolders=new Set(['.git','.vs','.vexflow','.outrider','bin','obj','node_modules']);
const pathKey=value=>{const normalized=String(value||'').replaceAll('\\','/');return process.platform==='win32'?normalized.toLowerCase():normalized;};
function relativeFile(full,base=root()){
 if(!base||!full)return;
 const relative=path.relative(path.resolve(base),path.resolve(full)).replaceAll('\\','/');
 if(path.isAbsolute(relative)||relative==='..'||relative.startsWith('../'))return;
 return relative;
}
function ignoredPath(relative){return relative.split('/').some(part=>ignoredFolders.has(part.toLowerCase()));}
function canonicalFile(relative){return map?.files.find(file=>pathKey(file.path)===pathKey(relative))?.path||relative;}
function sourceFile(uri){
 if(uri?.scheme&&uri.scheme!=='file')return;
 let file=relativeFile(uri?.fsPath);if(file===undefined||ignoredPath(file))return;
 const logical=map?.files.find(entry=>pathKey(entry.path)===pathKey(file));if(logical)return logical.path;
 if(!knownFile(file))return;
 // Resolve internal aliases to the same path used by the inventory. Preserve its casing.
 try{file=relativeFile(fs.realpathSync.native(uri.fsPath),fs.realpathSync.native(root()));}catch{}
 return file!==undefined&&knownFile(file)&&!ignoredPath(file)?canonicalFile(file):undefined;
}
function invalidateDrafts(){invalidateSemantics();draftRevision++;for(const timer of editTimers.values())clearTimeout(timer);editTimers.clear();for(const process of draftProcesses.values())process.kill();draftProcesses.clear();}
function send(message) { if(message.kind==='map'){const saved=context?.workspaceState?.get('vexflow.cityLayout.v1');if(saved?.root===message.root)message={...message,cityLayout:saved.layout};}if (panel) panel.webview.postMessage(message); }
function log(text) { output.appendLine(text); }
function analyzeDraft(doc){
 if(!root()||!panel)return;
 const file=sourceFile(doc.uri);if(file===undefined)return;const key=pathKey(file),base=root(),revision=draftRevision;
 invalidateSemantics();
 const previous=map?.files.find(f=>pathKey(f.path)===key);
 if(previous?.isText===false||previous?.sizeBytes>2*1024*1024)return;
 const current=()=>revision===draftRevision&&pathKey(base)===pathKey(root())&&!doc.isClosed&&pathKey(sourceFile(doc.uri))===key&&fs.existsSync(path.join(base,file));
 clearTimeout(editTimers.get(key));editTimers.set(key,setTimeout(()=>{
  editTimers.delete(key);if(!current())return;
  if(runner){mapDirty=true;send({kind:'pendingChanges',message:'Alterações entram na cidade ao atualizar o mapa ou executar novamente.'});return;}
  const version=doc.version,text=doc.getText();if(text.length>2*1024*1024){send({kind:'pendingChanges',message:'Arquivo grande: a cidade atualiza os metadados ao salvar.'});return;}draftProcesses.get(key)?.kill();
  const process=launch(['analyze',base,file,...(map?.files.find(f=>pathKey(f.path)===key)?.defines||[])]);draftProcesses.set(key,process);
  processLines(process.stdout,event=>{if(event.kind!=='fileUpdate'||doc.version!==version||runner||!current()||draftProcesses.get(key)!==process)return;
   if(history.length){history=[];lastTrace=undefined;send({kind:'clearTrace'});}
   event.file={...event.file,projects:previous?.projects||[],origin:previous?.origin||'filesystem',complexId:previous?.complexId,semantics:{status:'pending',roles:[],types:[],members:[],dependencies:[],referencedBy:[]}};
   if(map){map.files=map.files.filter(f=>pathKey(f.path)!==key).concat(event.file);map.nodes=map.nodes.filter(n=>pathKey(n.file)!==key).concat(event.nodes);map.diagnostics=(map.diagnostics||[]).filter(d=>pathKey(d.file)!==key).concat(event.diagnostics||[]);updateDiagnostics(map.diagnostics);}
   send({...event,draft:doc.isDirty});refreshSemantics();
  });process.stdin.end(text);process.on('close',()=>{if(draftProcesses.get(key)===process)draftProcesses.delete(key);});
 },650));
}
function invalidateSemantics(){semanticRevision++;clearTimeout(semanticTimer);semanticProcess?.kill();semanticProcess=undefined;}
function refreshSemantics(){
 invalidateSemantics();const revision=semanticRevision,base=root();
 semanticTimer=setTimeout(()=>{
  if(!map||runner||revision!==semanticRevision)return;
  const drafts={};for(const doc of vscode.workspace.textDocuments){const file=sourceFile(doc.uri);if(file&&doc.isDirty){const descriptor=map.files.find(f=>pathKey(f.path)===pathKey(file));if(descriptor?.fileType==='csharp'&&descriptor.sizeBytes<=2*1024*1024){const text=doc.getText();if(text.length<=2*1024*1024)drafts[file]=text;}}}
  const child=launch(['semantics',base]);semanticProcess=child;
  processLines(child.stdout,event=>{
   if(revision!==semanticRevision||runner||semanticProcess!==child||pathKey(base)!==pathKey(root()))return;
   if(event.kind==='semanticUpdate'){const updates=new Map(event.files.map(f=>[pathKey(f.path),f]));map={...map,files:map.files.map(f=>({...f,...updates.get(pathKey(f.path))})),complexes:event.complexes,relations:event.relations};send(event);}
   else if(event.kind==='engineError')send({kind:'semanticError',message:'Estrutura indisponível nesta revisão: '+event.message});
  });child.stdin.end(JSON.stringify({files:map.files.map(({semantics,complexId,...file})=>file),semanticProjects:map.semanticProjects||[],drafts}));child.on('close',()=>{if(semanticProcess===child)semanticProcess=undefined;});
 },450);
}
function processLines(stream, callback) {
  let pending = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => { pending += chunk; let i; while ((i=pending.indexOf('\n'))>=0) { const line=pending.slice(0,i).trim(); pending=pending.slice(i+1); if(line) { try { callback(JSON.parse(line)); } catch(e) { log(line); } } } });
  stream.on('end',()=>{ if(pending.trim())try{callback(JSON.parse(pending));}catch{log(pending);} });
}
function launch(args) {
  if(!fs.existsSync(engine())) throw new Error('Motor C# não encontrado. Reinstale a distribuição da Vexflow IDE.');
  const child = cp.spawn('dotnet',[engine(),...args],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,VEXFLOW_STORAGE_PATH:path.resolve(context.extensionPath,'../..')}});
  child.stderr.on('data',d=>log(d.toString()));
  child.on('error',e=>{ send({kind:'engineError',message:'Não foi possível iniciar .NET: '+e.message}); log(e.message); });
  return child;
}
function refresh() {
  if(runner) { mapDirty=true;send({kind:'pendingChanges',message:'Código salvo · esta execução mantém o mapa original. Execute novamente para aplicar.'});return Promise.resolve(); }
  if(scanning) { rescan=true;return scanTask; }
  scanTask=scan();return scanTask;
}
async function scan() {
  if (!root()) { send({kind:'empty'}); return; }
  clearTimeout(fileTimer);fileTimer=undefined;invalidateDrafts();const base=root(),revision=draftRevision;
  scanning=true; send({kind:'phase',phase:'index',message:'Lendo os arquivos do projeto .NET…'});
  try {
    const p=launch(['scan',base,...(!vscode.workspace.isTrusted?['--syntax-only']:[])]);
    let receivedMap=false;
    processLines(p.stdout, data => {
      if(data.kind==='map') { receivedMap=true;if(revision!==draftRevision||pathKey(base)!==pathKey(root())){rescan=true;return;}if(map){history=[];lastTrace=undefined;send({kind:'clearTrace'});}map=data;mapDirty=false;send(data);reportDiscovery(data.discovery);updateDiagnostics(data.diagnostics);for(const doc of vscode.workspace.textDocuments)if(doc.isDirty)analyzeDraft(doc); }
      else send(data);
    });
    await new Promise(resolve=>{p.once('close',resolve);p.once('error',resolve);});
    if(!receivedMap)send({kind:'engineError',message:'Não foi possível ler o projeto C#. Use Atualizar mapa para tentar novamente.'});
  } catch(e) { send({kind:'engineError',message:e.message}); }
  finally { scanning=false; if(rescan){rescan=false;await refresh();} }
}
function reportDiscovery(discovery){
 const issues=discovery?.issues||[];if(!issues.length){discoveryNotice='';return;}
 const message=`Leitura do projeto: ${issues.length} aviso(s). Alguns caminhos não puderam ser incluídos; consulte os detalhes no console.`;
 const details=issues.map(issue=>`[${issue.code}] ${issue.path}: ${issue.message}`),signature=pathKey(root())+'|'+JSON.stringify([...details].sort());
 log('[Vexflow] '+message);for(const detail of details)log(detail);
 if(signature===discoveryNotice)return;discoveryNotice=signature;
 send({kind:'warning',code:'VEXFLOW_DISCOVERY',message:message+'\n'+details.slice(0,50).join('\n')+(details.length>50?'\nOs demais avisos estão na saída completa (↗).':'')});
 vscode.window.showWarningMessage(message,'Ver detalhes').then(choice=>{if(choice==='Ver detalhes'){consoleVisible=true;send({kind:'consoleVisibility',visible:true});}});
}
function updateDiagnostics(items) {
  diagnosticCollection.clear(); const byFile=new Map();
  for(const item of items||[]) {
    const uri=vscode.Uri.file(path.join(root(),item.file)); const list=byFile.get(uri.toString())||[];
    const d=new vscode.Diagnostic(new vscode.Range(item.line-1,Math.max(0,(item.column||1)-1),item.line-1,500),item.message,item.severity==='warning'?vscode.DiagnosticSeverity.Warning:vscode.DiagnosticSeverity.Error);d.source='Vexflow · Roslyn';d.code=item.code;
    list.push(d);byFile.set(uri.toString(),list);
  }
  for(const [uri,list] of byFile)diagnosticCollection.set(vscode.Uri.parse(uri),list);
}
async function openNode(id, line, column=1) {
  if(closeTask)await closeTask;
  const n=map?.nodes.find(x=>x.id===id) || map?.files.find(x=>x.id===id);
  if(!n||!root())return;
  const file=n.file||n.path; const full=path.resolve(root(),file);
  if(relativeFile(full)===undefined)return;
  const descriptor=map?.files.find(f=>pathKey(f.path)===pathKey(file));
  openingEditor=true;
  try {
  await editingLayout();
  if(descriptor?.isText===false){await vscode.commands.executeCommand('vscode.open',vscode.Uri.file(full),{viewColumn:vscode.ViewColumn.Two,preview:false});editorState();return;}
  const doc=await vscode.workspace.openTextDocument(full);
  const editor=await vscode.window.showTextDocument(doc,{viewColumn:vscode.ViewColumn.Two,preserveFocus:false,preview:false});
  const row=Math.max(0,Math.min(doc.lineCount-1,(line||n.line||1)-1));
  editor.selection=new vscode.Selection(row,Math.max(0,column-1),row,Math.max(0,column-1));editor.revealRange(new vscode.Range(row,0,row,0),vscode.TextEditorRevealType.InCenter);
  editorState();
  } finally { openingEditor=false; }
}
function editorState() {
  const editor=vscode.window.visibleTextEditors.find(e=>e.viewColumn===vscode.ViewColumn.Two);
  const tab=vscode.window.tabGroups.all.find(g=>g.viewColumn===vscode.ViewColumn.Two)?.activeTab,uri=tab?.input?.uri||editor?.document.uri;
  send({kind:'editorState',open:editorOpen,file:uri&&root()?canonicalFile(relativeFile(uri.fsPath)||''):undefined,dirty:!!(tab?.isDirty||editor?.document.isDirty),editable:!uri||map?.files.find(f=>pathKey(f.path)===pathKey(relativeFile(uri.fsPath)))?.isText!==false});
}
async function editingLayout() {
  if(editorOpen)return;
  changingLayout=true;
  try { await vscode.commands.executeCommand('vscode.setEditorLayout',{orientation:1,groups:[{size:.63},{size:.37}]});panel?.reveal(vscode.ViewColumn.One,false);await vscode.commands.executeCommand('workbench.action.lockEditorGroup');editorOpen=true; }
  finally { changingLayout=false; }
}
async function closeCode() {
  if(closeTask)return closeTask;
  closeTask=(async()=>{changingLayout=true;
    try {
      const groups=vscode.window.tabGroups.all.filter(g=>g.viewColumn!==vscode.ViewColumn.One);
      if(groups.length&&!await vscode.window.tabGroups.close(groups,true))return;
      await vscode.commands.executeCommand('vscode.setEditorLayout',{orientation:1,groups:[{}]});editorOpen=false;panel?.reveal(vscode.ViewColumn.One,false);editorState();
    } finally { changingLayout=false; }
  })();
  try { await closeTask; } finally { closeTask=undefined; }
}
function decorate(event) {
  const n=event.kind==='exception'&&event.origin?event.origin:map?.nodes.find(x=>x.id===event.id);if(!n)return;
  for(const editor of vscode.window.visibleTextEditors) {
    if(editor.document.uri.fsPath.toLowerCase()===path.join(root(),n.file).toLowerCase()) {
      const row=Math.min(editor.document.lineCount-1,n.line-1);
      const range=new vscode.Range(row,0,row,0);
      if(event.kind==='enter')editor.setDecorations(activeDecoration,[range]);
      if(event.kind==='exception')editor.setDecorations(errorDecoration,[{range,hoverMessage: event.exceptionType+': '+event.message}]);
    }
  }
}
async function run() {
  if(runner||pendingRun)return;
  if(!vscode.workspace.isTrusted){await openTrust();return;}
  pendingRun=true;cancelled=false;
  try {
    if(!root())return vscode.window.showInformationMessage('Abra uma pasta ou um projeto C# para executar.');
    await vscode.workspace.saveAll();
    if(!panel)await openCity();
    await refresh();
    const projects=(map?.projects||[]).filter(p=>p.executable);
    if(!projects.length)return vscode.window.showWarningMessage('A pasta não contém um .csproj executável. Projetos de biblioteca aparecem no mapa; abra um aplicativo para rodar.');
    const chosen=projects.length===1?projects[0]:await vscode.window.showQuickPick(projects.map(p=>({label:p.name,description:p.path,project:p})),{placeHolder:'Qual projeto C# você quer executar?'});
    if(!chosen)return;
    history=[];paused=false;lastTrace=undefined;lastCompletion=undefined;lastPhase=undefined;output.clear();
    for(const editor of vscode.window.visibleTextEditors){editor.setDecorations(activeDecoration,[]);editor.setDecorations(errorDecoration,[]);}
    send({kind:'resetRun'});status.text='$(sync~spin) Vexflow · preparando';
    runner=launch(['run',root(),chosen.project?.path||chosen.path]);
    processLines(runner.stdout,event=>{
      if(event.kind==='map') { map=event;send(map);reportDiscovery(map.discovery);updateDiagnostics(map.diagnostics); }
      else if(['enter','exit','exception','create','input','externalEnter','externalExit','externalException'].includes(event.kind)) { if(event.sourceFile){const relative=relativeFile(event.sourceFile);const file=map?.files.find(f=>pathKey(f.path)===pathKey(relative));if(file&&event.sourceLine>0)event.origin={file:file.path,line:event.sourceLine,column:Math.max(1,event.sourceColumn||1)};}if(history.length<cap)history.push(event);if(!paused)send(event);decorate(event); }
      else { send(event); if(event.kind==='phase')lastPhase=event;if(event.kind==='complete')lastCompletion=event; if(event.tracePath)lastTrace=event.tracePath; if(event.kind==='output') { if(event.append)output.append(event.text);else log(event.text);parseBuildDiagnostic(event.text); } if(event.kind==='warning'){log('[Vexflow] '+event.message);if(event.details)log(event.details);} if(event.kind==='phase') { status.text=event.phase==='running'?(event.traceMode==='untraced'?'$(info) Vexflow · sem rastreamento':'$(pulse) Vexflow · ao vivo'):'$(sync~spin) Vexflow · compilando'; } }
    });
    const active=runner;
    active.on('close',code=>{if(runner===active)runner=null;status.text='$(globe) Vexflow · mapa';status.command='vexflow.openCity';lastCompletion={kind:'stopped',exitCode:code,cancelled,events:history.length};send(lastCompletion);if(mapDirty)send({kind:'pendingChanges',message:'Código alterado · histórico preservado. Execute novamente para usar as mudanças.'});log(cancelled?'Execução interrompida.':`Processo encerrado (${code}). ${history.length} eventos registrados.`);});
  } catch(e) { send({kind:'engineError',message:e.message});vscode.window.showErrorMessage(e.message); }
  finally { pendingRun=false; }
}
async function openTrust(){await editingLayout();await vscode.commands.executeCommand('workbench.action.focusSecondEditorGroup');await vscode.commands.executeCommand('workbench.trust.manage');editorState();}
function parseBuildDiagnostic(text) {
  const match=text.match(/\((\d+),(\d+)\):\s*(error|warning)\s+(CS\d+):\s*(.+?)\s*\[/);
  if(!match)return;
  const filePart=text.slice(0,match.index);
  // Prefer the complete suffix so Root.cs and Subfolder/Root.cs cannot exchange errors.
  const relative=map?.files.filter(f=>pathKey(filePart.trim()).endsWith('/'+pathKey(f.path))).sort((a,b)=>b.path.length-a.path.length)[0];
  if(!relative)return;
  const uri=vscode.Uri.file(path.join(root(),relative.path));const line=Number(match[1])-1;
  const d=new vscode.Diagnostic(new vscode.Range(line,Math.max(0,Number(match[2])-1),line,500),match[5],match[3]==='error'?vscode.DiagnosticSeverity.Error:vscode.DiagnosticSeverity.Warning);d.code=match[4];d.source='Vexflow · build';
  diagnosticCollection.set(uri,[...(diagnosticCollection.get(uri)||[]),d]);
  send({kind:'buildDiagnostic',file:relative.path,line:line+1,column:Number(match[2]),message:match[5],code:match[4],severity:match[3]});
}
function stop() {
  if(!runner)return;cancelled=true;const p=runner;
  try{p.stdin.write('STOP\n');}catch{}
  setTimeout(()=>{if(runner===p) { if(process.platform==='win32')cp.execFile('taskkill',['/pid',String(p.pid),'/T','/F'],{windowsHide:true},()=>{});else p.kill('SIGTERM'); }},1800);
}
async function openProject() {
  const chosen=await vscode.window.showOpenDialog({canSelectFiles:true,canSelectFolders:true,canSelectMany:false,openLabel:'Abrir na Vexflow',filters:{'Projeto C#':['csproj','sln','slnx']}});
  if(!chosen?.length)return;
  let target=chosen[0].fsPath;
  if(fs.statSync(target).isFile()) {
    const project=target;target=path.dirname(target);
    if(/\.csproj$/i.test(project))target=projectFolder(project);
  }
  await vscode.commands.executeCommand('vscode.openFolder',vscode.Uri.file(target),false);
}
function projectFolder(project){
 const folder=path.dirname(project);let parent=folder;
 while(true){try{if(fs.readdirSync(parent).some(name=>/\.slnx?$/i.test(name)))return parent;}catch{break;}const next=path.dirname(parent);if(next===parent)break;parent=next;}
 return folder;
}
function html(webview) {
  const base=path.join(context.extensionPath,'webview');const script=webview.asWebviewUri(vscode.Uri.file(path.join(base,'city.js')));
  const css=webview.asWebviewUri(vscode.Uri.file(path.join(base,'surface.css')));const nonce=crypto.randomBytes(20).toString('hex');
  const assets=webview.asWebviewUri(vscode.Uri.file(path.join(base,'assets'))).toString().replace(/\/$/,'')+'/';
  return fs.readFileSync(path.join(base,'surface.html'),'utf8').replaceAll('__CSP__',webview.cspSource).replaceAll('__NONCE__',nonce).replaceAll('__SCRIPT__',script.toString()).replaceAll('__CSS__',css.toString()).replaceAll('__ASSETS__',assets);
}
async function toggleConsole(){consoleVisible=!consoleVisible;if(!panel)await openCity();send({kind:'consoleVisibility',visible:consoleVisible});}
async function openCity() {
  if(panel){panel.reveal(vscode.ViewColumn.One,false);return;}
  await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
  await vscode.commands.executeCommand('workbench.action.unlockEditorGroup');
  panel=vscode.window.createWebviewPanel('vexflow.city','Vexflow · Mapa',{viewColumn:vscode.ViewColumn.One,preserveFocus:false},{enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[vscode.Uri.file(path.join(context.extensionPath,'webview'))]});
  panel.iconPath=vscode.Uri.file(path.join(context.extensionPath,'assets','mark.svg'));
  panel.webview.html=html(panel.webview);
  vscode.commands.executeCommand('setContext','vexflow.cityAvailable',true);
  panel.onDidDispose(()=>{panel=undefined;vscode.commands.executeCommand('setContext','vexflow.cityAvailable',false);},null,context.subscriptions);
  panel.webview.onDidReceiveMessage(async message=>{
    if(message.command==='ready') { send({kind:'workspaceTrust',trusted:vscode.workspace.isTrusted});if(map)send(map);else await refresh();if(history.length)send({kind:'history',events:history});if(runner&&lastPhase)send(lastPhase);else if(lastCompletion)send(lastCompletion);if(consoleVisible)send({kind:'consoleVisibility',visible:true});editorState(); }
    if(message.command==='cityLayout'&&message.root===root()&&message.layout?.version===1){const l=message.layout;const positions=Object.fromEntries(Object.entries(l.positions||{}).slice(0,50000).filter(([key,p])=>key.length<2048&&Array.isArray(p)&&p.length===2&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=2000)));const value={root:root(),layout:{version:1,positions,cols:Math.min(2001,Math.max(1,l.cols||1)),rows:Math.min(2001,Math.max(1,l.rows||1))}};if(JSON.stringify(context.workspaceState.get('vexflow.cityLayout.v1'))!==JSON.stringify(value))await context.workspaceState.update('vexflow.cityLayout.v1',value);}
    if(message.command==='consoleVisibility')consoleVisible=!!message.visible;
    if(message.command==='run')await run();
    if(message.command==='stop')stop();
    if(message.command==='refresh')await refresh();
    if(message.command==='open')await openNode(message.id,message.line,message.column);
    if(message.command==='openProject')await openProject();
    if(message.command==='demo')await demo();
    if(message.command==='demoGato')await demoGato();
    if(message.command==='extensions')await vscode.commands.executeCommand('workbench.view.extensions');
    if(message.command==='trust')await openTrust();
    if(message.command==='files')await vscode.commands.executeCommand('workbench.view.explorer');
    if(message.command==='settings'){await editingLayout();await vscode.commands.executeCommand('workbench.action.focusSecondEditorGroup');await vscode.commands.executeCommand('workbench.action.openSettings');editorState();}
    if(message.command==='saveCode'){const editor=vscode.window.visibleTextEditors.find(e=>e.viewColumn===vscode.ViewColumn.Two);await editor?.document.save();editorState();}
    if(message.command==='closeCode')await closeCode();
    if(message.command==='output')output.show(true);
    if(message.command==='pause'){paused=message.value;if(!paused)send({kind:'history',events:history});}
    if(message.command==='history')send({kind:'history',events:history});
    if(message.command==='input'&&runner)try{runner.stdin.write('INPUT:'+message.text+'\n');}catch{}
    if(message.command==='export') {
      const chosen=await vscode.window.showSaveDialog({defaultUri:vscode.Uri.file(path.join(root()||context.globalStorageUri.fsPath,'vexflow-trace.json')),filters:{'Vexflow trace':['json']}});
      if(chosen)await vscode.workspace.fs.writeFile(chosen,Buffer.from(JSON.stringify({version:1,map,events:history,tracePath:lastTrace},null,2)));
    }
  },null,context.subscriptions);
}
async function demo() {
  const target=vscode.Uri.file(path.resolve(context.extensionPath,'../../demo/FlowCity'));
  await vscode.commands.executeCommand('vscode.openFolder',target,false);
}
async function demoGato() {
  await vscode.commands.executeCommand('vscode.openFolder',vscode.Uri.file(path.resolve(context.extensionPath,'../../demo/GatoLive')),false);
}
function affectsMap(uri,kind='change'){
 if(uri?.scheme&&uri.scheme!=='file')return false;
 const relative=relativeFile(uri?.fsPath,workspaceRoot());if(relative===undefined||ignoredPath(relative))return false;
 if(knownFile(relative)||map?.files.some(file=>pathKey(file.path)===pathKey(relative)))return true;
 if(kind==='change')return false;
 // MSBuild may include newly created resources through None/Content globs.
 if(kind==='create'&&map?.projects?.some(project=>project.evaluation==='msbuild'))return true;
 // A directory event can represent an entire renamed, deleted or copied tree.
 try{if(fs.statSync(uri.fsPath).isDirectory())return true;}catch{}
 const prefix=pathKey(relative).replace(/\/$/,'')+'/';return !!map?.files.some(file=>pathKey(file.path).startsWith(prefix));
}
function scheduleRescan(uri,kind='change'){
 if(uri&&!affectsMap(uri,kind))return;
 invalidateDrafts();clearTimeout(fileTimer);fileTimer=setTimeout(()=>{fileTimer=undefined;refresh();},700);
}
function watchSources(){
 sourceWatcher?.dispose();sourceWatcher=undefined;if(!workspaceRoot())return;
 // Filter in code so .CS/.Cs and directory events work regardless of glob casing.
 const watcher=vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(workspaceRoot(),'**/*'));sourceWatcher=watcher;
 context.subscriptions.push(watcher,watcher.onDidCreate(uri=>scheduleRescan(uri,'create')),watcher.onDidDelete(uri=>scheduleRescan(uri,'delete')),watcher.onDidChange(uri=>{
  const descriptor=map?.files.find(f=>pathKey(f.path)===pathKey(relativeFile(uri.fsPath)));
  const openSource=descriptor?.sizeBytes<=2*1024*1024&&descriptor?.isText!==false&&vscode.workspace.textDocuments.some(doc=>pathKey(doc.uri.fsPath)===pathKey(uri.fsPath)&&sourceFile(doc.uri)!==undefined);
  if(!openSource)scheduleRescan(uri);
 }));
}
function reportWorkspaceScope(){
 const folders=vscode.workspace.workspaceFolders||[];const key=folders.map(folder=>folder.uri.fsPath).join('|');if(folders.length<2){workspaceNotice='';return;}if(key===workspaceNotice)return;workspaceNotice=key;
 const message=`O mapa Vexflow representa somente a primeira pasta deste workspace: ${folders[0].name||path.basename(folders[0].uri.fsPath)}. As outras pastas continuam no explorador; abra uma delas como projeto para mapeá-la.`;
 log('[Vexflow] '+message);vscode.window.showWarningMessage(message);
}
function activate(ctx) {
  context=ctx;output=vscode.window.createOutputChannel('Vexflow · Execução C#');diagnosticCollection=vscode.languages.createDiagnosticCollection('vexflow');
  activeDecoration=vscode.window.createTextEditorDecorationType({isWholeLine:true,backgroundColor:'#62dbbc16',overviewRulerColor:'#62dbbc',border:'1px solid #62dbbc30'});
  errorDecoration=vscode.window.createTextEditorDecorationType({isWholeLine:true,backgroundColor:'#ff657b20',overviewRulerColor:'#ff657b',border:'1px solid #ff657b40'});
  status=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left,100);status.text='$(globe) Vexflow · mapa';status.command='vexflow.openCity';
  ctx.subscriptions.push(output,diagnosticCollection,activeDecoration,errorDecoration,status);
  ctx.subscriptions.push(vscode.workspace.onDidGrantWorkspaceTrust(()=>{send({kind:'workspaceTrust',trusted:true});refresh();}));
  for(const [command,fn]of Object.entries({'vexflow.openCity':openCity,'vexflow.toggleConsole':toggleConsole,'vexflow.run':run,'vexflow.stop':stop,'vexflow.refresh':refresh,'vexflow.openProject':openProject,'vexflow.demo':demo,'vexflow.demoGato':demoGato}))ctx.subscriptions.push(vscode.commands.registerCommand(command,fn));
  ctx.subscriptions.push(vscode.workspace.onDidSaveTextDocument(doc=>{if(affectsMap(doc.uri))scheduleRescan(doc.uri);}));
  ctx.subscriptions.push(vscode.workspace.onDidChangeTextDocument(e=>{editorState();if(e.contentChanges.length)analyzeDraft(e.document);}),vscode.window.onDidChangeVisibleTextEditors(editorState));
  watchSources();reportWorkspaceScope();
  ctx.subscriptions.push(vscode.workspace.onDidCreateFiles(event=>{for(const uri of event.files)scheduleRescan(uri,'create');}),vscode.workspace.onDidDeleteFiles(event=>{for(const uri of event.files)scheduleRescan(uri,'delete');}),vscode.workspace.onDidRenameFiles(event=>{send({kind:'cityRenames',items:event.files.map(i=>({from:relativeFile(i.oldUri.fsPath),to:relativeFile(i.newUri.fsPath)})).filter(i=>i.from!==undefined&&i.to!==undefined)});for(const item of event.files){scheduleRescan(item.oldUri,'delete');scheduleRescan(item.newUri,'create');}}));
  ctx.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(()=>{invalidateDrafts();watchSources();reportWorkspaceScope();if(!runner)map=undefined;scheduleRescan();}));
  // A newly split group is briefly empty while showTextDocument resolves. Do not
  // collapse it during that transition, even when the extension host is busy.
  let layoutTimer;ctx.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(()=>{editorState();clearTimeout(layoutTimer);layoutTimer=setTimeout(()=>{if(editorOpen&&!changingLayout&&!routingEditor&&!openingEditor&&!vscode.window.tabGroups.all.some(g=>g.viewColumn!==vscode.ViewColumn.One&&g.tabs.length))closeCode();},100);}));
  ctx.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(async editor=>{
    if(!editor?.document||!map||!root())return;
    const rel=sourceFile(editor.document.uri);if(rel===undefined)return;send({kind:'selectFile',file:rel});
    // Files opened through the optional explorer also belong below the map.
    if(panel&&!changingLayout&&!routingEditor&&(!editorOpen||editor.viewColumn!==vscode.ViewColumn.Two)){
      routingEditor=true;
      try {const doc=editor.document,selection=editor.selection;await editingLayout();await vscode.window.showTextDocument(doc,{viewColumn:vscode.ViewColumn.Two,selection,preview:false});panel.reveal(vscode.ViewColumn.One,true);const clean=vscode.window.tabGroups.all.filter(g=>g.viewColumn===vscode.ViewColumn.One).flatMap(g=>g.tabs).filter(t=>!t.isDirty&&t.input?.uri?.toString()===doc.uri.toString());if(clean.length)await vscode.window.tabGroups.close(clean,true);editorState();}
      finally {routingEditor=false;}
    }
  }));
  ctx.subscriptions.push(vscode.window.onDidChangeTextEditorSelection(event=>{if(map&&root()){const file=sourceFile(event.textEditor.document.uri);if(file!==undefined)send({kind:'selectNode',file,line:event.selections[0].active.line+1});}}));
  ctx.subscriptions.push(vscode.window.registerWebviewViewProvider('vexflow.dashboard',{resolveWebviewView(view){
    view.webview.options={enableScripts:true};const nonce=crypto.randomBytes(20).toString('hex');
    view.webview.html=`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'"><style>body{padding:20px 12px;color:#cfd5e5;font-family:var(--vscode-font-family)}h1{font-size:23px;letter-spacing:-1px}b{color:#b09af8}p{font-size:12px;line-height:1.7;color:#8a9bb5}button{border:1px solid #384358;background:#252c3c;color:#d2dbec;border-radius:7px;width:100%;padding:11px;margin:5px 0;text-align:left;cursor:pointer}button:hover{border-color:#a48af4}.local{font-size:10px;color:#62c6b0;margin-top:22px}</style></head><body><h1>vex<b>flow</b><small style="font-size:10px;color:#70819c"> IDE</small></h1><p>Explore seu código.<br>Veja o caminho da execução.</p><button data-command="vexflow.openCity">◈ &nbsp; Cidade do código</button><button data-command="vexflow.run">▶ &nbsp; Executar com fluxo</button><button data-command="vexflow.openProject">＋ &nbsp; Abrir projeto C#</button><button data-command="vexflow.demo">◇ &nbsp; Projeto de demonstração</button><p>Abra Extensões para instalar pacotes do Open VSX, ou use “Instalar do VSIX…” no menu da galeria.</p><div class="local">● C# · execução local</div><script nonce="${nonce}">const api=acquireVsCodeApi();document.querySelectorAll('button').forEach(b=>b.onclick=()=>api.postMessage({command:b.dataset.command}));</script></body></html>`;
    view.webview.onDidReceiveMessage(m=>vscode.commands.executeCommand(m.command));
  }}));
  if(vscode.workspace.getConfiguration('vexflow').get('autoOpenCity'))setTimeout(async()=>{
    changingLayout=true;
    // Preserve unsaved user buffers, with the map and the native project explorer visible.
    const clean=vscode.window.tabGroups.all.flatMap(g=>g.tabs).filter(t=>!t.isDirty);
    if(clean.length)await vscode.window.tabGroups.close(clean,true);
    await vscode.commands.executeCommand('vscode.setEditorLayout',{orientation:1,groups:[{}]});editorOpen=false;
    await openCity();await vscode.commands.executeCommand('workbench.view.explorer');panel?.reveal(vscode.ViewColumn.One,false);
    await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
    changingLayout=false;
    setTimeout(()=>vscode.commands.executeCommand('workbench.action.closePanel'),1700);
  },1000);
}
function deactivate(){stop();clearTimeout(fileTimer);invalidateDrafts();sourceWatcher?.dispose();}
module.exports={activate,deactivate};
