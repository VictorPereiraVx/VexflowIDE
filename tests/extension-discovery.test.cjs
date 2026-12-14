// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
const extension=fs.readFileSync(path.join(__dirname,'../extension/extension.cjs'),'utf8');
function harness(){
 const files=new Map(),directories=new Map(),aliases=new Map(),timers=new Map(),children=[],messages=[],logs=[],notices=[],events={},watchers=[];let nextTimer=1;
 const key=p=>path.win32.normalize(p).toLowerCase(),base='D:\\Fixture';directories.set(key(base),[]);files.set(key('D:\\Engine.dll'),'');
 const fakeFs={...fs,existsSync:p=>files.has(key(p))||directories.has(key(p)),statSync:p=>{if(directories.has(key(p)))return{isDirectory:()=>true};if(files.has(key(p)))return{isDirectory:()=>false};throw Error('ENOENT');},readdirSync:p=>{if(!directories.has(key(p)))throw Error('ENOENT');return directories.get(key(p));},realpathSync:{native:p=>aliases.get(key(p))||p}};
 const disposable=()=>({dispose(){}}),on=name=>callback=>{events[name]=callback;return disposable();};
 const vscode={
  ViewColumn:{One:1,Two:2},Uri:{file:p=>({scheme:'file',fsPath:p,toString:()=>p}),parse:p=>({scheme:'file',fsPath:p,toString:()=>p})},RelativePattern:class{constructor(base,pattern){this.base=base;this.pattern=pattern;}},
  Range:class{constructor(...values){this.values=values;}},Diagnostic:class{constructor(range,message,severity){Object.assign(this,{range,message,severity});}},DiagnosticSeverity:{Error:0,Warning:1},StatusBarAlignment:{Left:1},
  workspace:{workspaceFolders:[{name:'Fixture',uri:{fsPath:base}}],textDocuments:[],isTrusted:true,getConfiguration:()=>({get:name=>name==='enginePath'?'D:\\Engine.dll':false}),
   createFileSystemWatcher:pattern=>{const handlers={},watcher={pattern,handlers,onDidCreate:cb=>(handlers.create=cb,disposable()),onDidDelete:cb=>(handlers.delete=cb,disposable()),onDidChange:cb=>(handlers.change=cb,disposable()),dispose(){this.disposed=true;}};watchers.push(watcher);return watcher;},
   onDidGrantWorkspaceTrust:on('trust'),onDidSaveTextDocument:on('save'),onDidChangeTextDocument:on('documentChange'),onDidCreateFiles:on('createFiles'),onDidDeleteFiles:on('deleteFiles'),onDidRenameFiles:on('renameFiles'),onDidChangeWorkspaceFolders:on('workspaceFolders')},
  window:{createOutputChannel:()=>({appendLine:t=>logs.push(t),append:t=>logs.push(t),dispose(){}}),createTextEditorDecorationType:disposable,createStatusBarItem:disposable,onDidChangeVisibleTextEditors:on('visibleEditors'),onDidChangeActiveTextEditor:on('activeEditor'),onDidChangeTextEditorSelection:on('selection'),registerWebviewViewProvider:disposable,tabGroups:{all:[],onDidChangeTabs:on('tabs')},visibleTextEditors:[],showWarningMessage:(...args)=>(notices.push(args),Promise.resolve('Ver detalhes'))},
  languages:{createDiagnosticCollection:()=>({clear(){},set(){},get(){return[];}})},commands:{registerCommand:disposable,executeCommand:async()=>{}}
 };
 const childProcess={spawn:(command,args)=>{const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin={end:t=>{child.input=t;}};child.kill=()=>{child.killed=true;};Object.assign(child,{command,args});children.push(child);return child;}};
 const ctx={subscriptions:[],extensionPath:'D:\\Install\\extensions\\vexflow'};
 const sandbox={require:name=>name==='./file-types.json'?require('../extension/file-types.json'):name==='vscode'?vscode:name==='node:fs'?fakeFs:name==='node:path'?path.win32:name==='node:child_process'?childProcess:require(name),module:{exports:{}},exports:{},process:{platform:'win32',env:{}},Buffer,console,
  setTimeout:(fn,delay)=>{const id=nextTimer++;timers.set(id,{fn,delay});return id;},clearTimeout:id=>timers.delete(id)};
 vm.createContext(sandbox);vm.runInContext(extension+`\nmodule.exports.audit={sourceFile,relativeFile,canonicalFile,affectsMap,scheduleRescan,watchSources,analyzeDraft,invalidateDrafts,refreshSemantics,scan,parseBuildDiagnostic,projectFolder,reportDiscovery,reportWorkspaceScope,setMap:value=>map=value,getMap:()=>map,setPanel:value=>panel=value,setContext:value=>context=value};`,sandbox);
 const api=sandbox.module.exports.audit;sandbox.module.exports.activate(ctx);api.setPanel({webview:{postMessage:value=>messages.push(value)}});
 const uri=relative=>vscode.Uri.file(path.win32.join(base,relative)),add=relative=>files.set(key(uri(relative).fsPath),''),setMap=paths=>api.setMap({root:base,files:paths.map(p=>({id:'file:'+p,path:p,defines:['TEST']})),nodes:[],diagnostics:[]});
 const flush=delay=>{const selected=[...timers.entries()].filter(([,timer])=>timer.delay===delay);for(const[id,timer]of selected){timers.delete(id);timer.fn();}};
 return {api,base,files,directories,aliases,key,uri,add,setMap,flush,timers,children,messages,logs,notices,events,watchers,vscode};
}
const update=file=>({kind:'fileUpdate',file:{id:'file:'+file,path:file},nodes:[{id:file+'-node',file}]});
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Windows source paths preserve inventory casing and unify internal aliases without admitting outside roots',()=>{
 const h=harness();h.setMap(['Dominio/Gato.CS']);h.add('Dominio/Gato.CS');
 assert.equal(h.api.sourceFile(h.uri('dominio/gato.cs')),'Dominio/Gato.CS');
 h.aliases.set(h.key(h.uri('Atalho/Gato.cs').fsPath),h.uri('Dominio/Gato.CS').fsPath);assert.equal(h.api.sourceFile(h.uri('Atalho/Gato.cs')),'Dominio/Gato.CS');
 h.aliases.set(h.key(h.uri('Externo/Gato.cs').fsPath),'E:\\Outro\\Gato.cs');assert.equal(h.api.sourceFile(h.uri('Externo/Gato.cs')),undefined);
 h.setMap(['Dominio/Gato.CS','ArquivoAlias.cs']);h.aliases.set(h.key(h.uri('ArquivoAlias.cs').fsPath),h.uri('Source.txt').fsPath);assert.equal(h.api.sourceFile(h.uri('arquivoalias.cs')),'ArquivoAlias.cs');
 assert.equal(h.api.relativeFile('D:\\FixtureVizinha\\Gato.cs'),undefined);assert.equal(h.api.relativeFile('E:\\Fixture\\Gato.cs'),undefined);assert.equal(h.api.sourceFile({scheme:'untitled',fsPath:'D:\\Fixture\\Gato.cs'}),undefined);
});
test('source watcher covers case variants, project context, copied/deleted folders and exact generated-folder filters',()=>{
 const h=harness();h.setMap(['Antiga/Pasta/Gato.cs']);h.directories.set(h.key(h.uri('Nova.Pasta').fsPath),[]);
 for(const p of['A.CS','A.cS','Programa.CSPROJ','Pasta/SOLUCAO.SLNX','Pasta/Directory.Build.props','NuGet.Config','global.json','packages/Fonte.cs','TestResults/Resultado.Cs','binario/Algo.cs','objeto/Algo.cs','README.md','Ui/Main.xaml','Pages/Home.razor','image.png','A.json','A.resx','A.settings'])assert.equal(h.api.affectsMap(h.uri(p)),true,p);
 for(const p of['bin/A.cs','obj/A.cs','node_modules/A.cs','.git/A.cs','.vs/A.cs','.vexflow/A.cs','.outrider/A.cs','opaque.unknown'])assert.equal(h.api.affectsMap(h.uri(p)),false,p);
 assert.equal(h.api.affectsMap(h.uri('Nova.Pasta'),'create'),true);assert.equal(h.api.affectsMap(h.uri('Antiga'),'delete'),true);
 assert.equal(h.watchers[0].pattern.base,h.base);assert.equal(h.watchers[0].pattern.pattern,'**/*');h.watchers[0].handlers.create(h.uri('Pasta/NOVO.CS'));h.flush(700);assert.equal(h.children.at(-1).args[1],'scan');
});
test('native folder rename/delete/create events and saved MSBuild context trigger a full rescan',()=>{
 for(const operation of['renameFiles','deleteFiles','createFiles','save']){
  const h=harness();h.setMap(['Antiga/Gato.cs']);h.directories.set(h.key(h.uri('Nova').fsPath),[]);
  if(operation==='renameFiles')h.events[operation]({files:[{oldUri:h.uri('Antiga'),newUri:h.uri('Nova')}]});
  else if(operation==='save')h.events.save({uri:h.uri('Directory.Build.props'),languageId:'xml'});
  else h.events[operation]({files:[h.uri(operation==='deleteFiles'?'Antiga':'Nova')]});
  assert.equal([...h.timers.values()].filter(t=>t.delay===700).length,1,operation);h.flush(700);assert.equal(h.children.at(-1).args[1],'scan',operation);
 }
});
test('drafts use canonical casing and cannot resurrect a deleted or renamed file after invalidation',()=>{
 const h=harness();h.setMap(['Dominio/Gato.CS']);h.add('Dominio/Gato.CS');
 const doc={uri:h.uri('dominio/gato.cs'),languageId:'csharp',version:2,isClosed:false,isDirty:true,getText:()=> 'class Gato {}'};
 h.api.analyzeDraft(doc);h.flush(650);const first=h.children.at(-1);assert.equal(first.args[3],'Dominio/Gato.CS');assert.equal(first.args[4],'TEST');first.stdout.write(JSON.stringify(update('Dominio/Gato.CS'))+'\n');assert.equal(h.api.getMap().files.length,1);assert.equal(h.messages.at(-1).file.path,'Dominio/Gato.CS');
 h.api.analyzeDraft(doc);h.flush(650);const late=h.children.at(-1);h.api.invalidateDrafts();h.setMap(['Renomeada/Gato.CS']);const count=h.messages.length;late.stdout.write(JSON.stringify(update('Dominio/Gato.CS'))+'\n');assert.equal(late.killed,true);assert.equal(h.messages.length,count);assert.equal(h.api.getMap().files[0].path,'Renomeada/Gato.CS');
 h.api.analyzeDraft(doc);h.flush(650);const removed=h.children.at(-1);h.files.delete(h.key(doc.uri.fsPath));removed.stdout.write(JSON.stringify(update('dominio/gato.cs'))+'\n');assert.equal(h.messages.length,count);
});
test('a stale scan snapshot is discarded and a fresh scan follows structural changes',async()=>{
 const h=harness();h.setMap(['Inicial.cs']);const pending=h.api.scan(),first=h.children.at(-1);h.api.invalidateDrafts();
 first.stdout.write(JSON.stringify({kind:'map',root:h.base,files:[{path:'Excluido.cs'}],nodes:[],diagnostics:[]})+'\n');first.emit('close',0);await tick();assert.equal(h.api.getMap().files[0].path,'Inicial.cs');assert.equal(h.children.length,2);
 const latest=h.children.at(-1);latest.stdout.write(JSON.stringify({kind:'map',root:h.base,files:[{path:'Atual.cs'}],nodes:[],diagnostics:[]})+'\n');latest.emit('close',0);await pending;assert.equal(h.api.getMap().files[0].path,'Atual.cs');
});
test('deep uppercase project/solution discovery and homonymous diagnostic paths retain exact identity',()=>{
 const h=harness();const project='D:\\Raiz\\A\\B\\C\\D\\E\\F\\G\\Projeto.CSPROJ';let dir=path.win32.dirname(project);while(dir!=='D:\\'){h.directories.set(h.key(dir),dir==='D:\\Raiz'?['SISTEMA.SLNX']:[]);dir=path.win32.dirname(dir);}assert.equal(h.api.projectFolder(project),'D:\\Raiz');
 h.setMap(['Gato.cs','Dominio/Gato.cs']);h.api.parseBuildDiagnostic('D:\\Copia\\DOMINIO\\GATO.CS(3,1): error CS1002: ; expected [D:\\Copia\\App.csproj]');assert.equal(h.messages.at(-1).file,'Dominio/Gato.cs');
 h.api.parseBuildDiagnostic('D:\\Copia (teste)\\Dominio\\Gato.cs(3,1): error CS1002: ; expected [D:\\Copia (teste)\\App.csproj]');assert.equal(h.messages.at(-1).file,'Dominio/Gato.cs');
});
test('discovery issues surface once per signature and open the existing console for details',async()=>{
 const h=harness(),discovery={complete:false,issues:[{path:'Externo',code:'VEXFLOW_EXTERNAL_DIRECTORY',message:'Fora da raiz'}]};
 h.api.reportDiscovery(discovery);h.api.reportDiscovery(discovery);await tick();assert.equal(h.notices.length,1);assert.equal(h.notices[0][1],'Ver detalhes');assert.ok(h.messages.some(m=>m.kind==='warning'&&m.message.includes('Externo')));assert.ok(h.messages.some(m=>m.kind==='consoleVisibility'&&m.visible));
 h.api.reportDiscovery({issues:[]});h.api.reportDiscovery(discovery);assert.equal(h.notices.length,2);
});
test('multi-root workspaces explicitly identify the supported first root without closing documents',()=>{
 const h=harness();h.vscode.workspace.workspaceFolders.push({name:'Outra',uri:{fsPath:'E:\\Outra'}});h.api.reportWorkspaceScope();h.api.reportWorkspaceScope();assert.equal(h.notices.length,1);assert.match(h.notices[0][0],/somente a primeira pasta.*Fixture/);assert.equal(h.children.length,0);
});

test('non-C# drafts retain membership, observe unknown declared resources and skip binary/large bodies',()=>{
 const h=harness();h.add('Settings.json');h.api.setMap({files:[{path:'Settings.json',isText:true,projects:[{project:'A.csproj',itemType:'Content'}],origin:'filesystem+msbuild'},{path:'Data/custom.payload',isText:true},{path:'image.png',isText:false},{path:'Large.json',isText:true,sizeBytes:3*1024*1024}],nodes:[]});
 assert.equal(h.api.affectsMap(h.uri('Data/custom.payload')),true);
 h.api.analyzeDraft({uri:h.uri('Settings.json'),languageId:'json',version:1,isDirty:true,getText:()=>'{"x":2}'});h.flush(650);const child=h.children.at(-1);assert.equal(child.input,'{"x":2}');child.stdout.write(JSON.stringify({kind:'fileUpdate',file:{path:'Settings.json',source:'{"x":2}'},nodes:[]})+'\n');assert.equal(h.messages.at(-1).file.projects[0].itemType,'Content');assert.equal(h.messages.at(-1).file.origin,'filesystem+msbuild');
 for(const name of['image.png','Large.json'])h.api.analyzeDraft({uri:h.uri(name),getText:()=>{throw Error('Must not read binary or oversized document');}});
 h.flush(650);assert.equal(h.children.length,1);
});


test('new unknown resources reevaluate MSBuild globs and open large files still react to disk changes',()=>{
 const h=harness();h.api.setMap({projects:[{evaluation:'msbuild'}],files:[{path:'Large.json',isText:true,sizeBytes:3*1024*1024}],nodes:[]});
 assert.equal(h.api.affectsMap(h.uri('Data/new.payload'),'create'),true);assert.equal(h.api.affectsMap(h.uri('Data/new.payload'),'change'),false);assert.equal(h.api.affectsMap(h.uri('obj/new.payload'),'create'),false);
 h.vscode.workspace.textDocuments.push({uri:h.uri('Large.json')});h.watchers[0].handlers.change(h.uri('Large.json'));h.flush(700);assert.equal(h.children.at(-1).args[1],'scan');
});


test('semantic refresh carries dirty sources and discards stale relationships after another edit or structural change',()=>{
 const h=harness();h.add('A.cs');h.add('B.cs');h.api.setMap({files:[{path:'A.cs',fileType:'csharp',isText:true,sizeBytes:30,defines:[]},{path:'B.cs',fileType:'csharp',isText:true,sizeBytes:30}],nodes:[],semanticProjects:[{path:'App.csproj',compile:['A.cs','B.cs'],references:[],usings:[]}]});
 const doc={uri:h.uri('A.cs'),isDirty:true,isClosed:false,version:1,getText:()=> 'class A { B value; }'};h.vscode.workspace.textDocuments.push(doc);
 h.api.refreshSemantics();h.flush(450);const first=h.children.at(-1);assert.equal(first.args[1],'semantics');assert.equal(JSON.parse(first.input).drafts['A.cs'],'class A { B value; }');
 first.stdout.write(JSON.stringify({kind:'semanticUpdate',files:[{path:'A.cs',complexId:'c1'},{path:'B.cs',complexId:'c1'}],complexes:[{id:'c1'}],relations:[]})+'\n');assert.equal(h.api.getMap().files[1].complexId,'c1');
 h.api.refreshSemantics();h.flush(450);const stale=h.children.at(-1);h.api.analyzeDraft(doc);const count=h.messages.length;
 stale.stdout.write(JSON.stringify({kind:'semanticUpdate',files:[{path:'B.cs',complexId:'wrong'}],complexes:[],relations:[]})+'\n');assert.equal(stale.killed,true);assert.equal(h.messages.length,count);assert.equal(h.api.getMap().files[1].complexId,'c1');
 h.api.invalidateDrafts();h.flush(450);assert.equal(h.children.length,2);
});
