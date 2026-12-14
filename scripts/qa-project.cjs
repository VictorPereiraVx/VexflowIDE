// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const {_electron:electron}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const source=path.resolve(__dirname,'..'),install='D:\\VexflowIDE',project=process.argv[2];
assert.ok(project,'Informe a pasta do projeto C#');
const profile=path.join(install,'qa-project-'+Date.now());fs.mkdirSync(path.join(profile,'User'),{recursive:true});
const settings=JSON.parse(fs.readFileSync(path.join(install,'profile/User/settings.json'),'utf8').replace(/^\ufeff/,''));assert.equal(settings['security.workspace.trust.enabled'],false);
fs.writeFileSync(path.join(profile,'User/settings.json'),JSON.stringify({...settings,'window.restoreWindows':'none'}));
const sources=fs.readdirSync(project).filter(n=>/\.(cs|csproj|sln)$/.test(n));
const digest=()=>sources.map(name=>({name,hash:crypto.createHash('sha256').update(fs.readFileSync(path.join(project,name))).digest('hex')}));
const before=digest();
(async()=>{
 const app=await electron.launch({executablePath:path.join(install,'app/Vexflow.exe'),args:['--user-data-dir',profile,'--extensions-dir',path.join(install,'extensions'),'--locale','pt-br','--skip-welcome','--skip-release-notes',project],timeout:60000});let page;
 try{
  page=await app.firstWindow();page.on('pageerror',e=>console.log('pageerror',e.message));await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1600,1000);});
  let surface;for(let i=0;i<60;i++){for(const f of page.frames())try{if(await f.locator('#workspace').count()){surface=f;break;}}catch{}if(surface&&await surface.evaluate(()=>typeof window.vexflowState==='function'))break;await page.waitForTimeout(1000);}
  assert.ok(surface,'O mapa deve iniciar ao abrir o projeto');await surface.waitForFunction(()=>window.vexflowState().files>0,null,{timeout:45000});
  const initial=await surface.evaluate(()=>window.vexflowState());assert.equal(initial.discovery.sourceFiles,sources.filter(n=>n.endsWith('.cs')).length);assert.equal(initial.trusted,true);assert.equal(initial.analysis,'evaluated');assert.equal(initial.editorOpen,false);assert.equal(initial.running,false);assert.equal(initial.events,0);assert.equal(await surface.locator('#browseMode').isVisible(),false);assert.equal(await surface.locator('#trustOptions').isVisible(),false);assert.ok(initial.nodes>0);
  assert.equal(initial.mode,'city');assert.equal(initial.city.buildings.length,initial.files);await surface.locator('#blocksTab').click();const program=initial.fileRects.find(p=>p.path==='Program.cs');assert.ok(program);await surface.locator('#scene').click({position:{x:program.x+program.w*.5,y:program.y+12}});await surface.waitForFunction(()=>window.vexflowState().editorOpen,null,{timeout:10000});await page.locator('.monaco-editor .view-lines').first().waitFor({state:'visible',timeout:10000});await surface.locator('#closeCode').click();await surface.waitForFunction(()=>!window.vexflowState().editorOpen);
  await surface.locator('#cityTab').click();await surface.waitForFunction(()=>window.vexflowState().mode==='city');await page.waitForTimeout(500);
  assert.deepEqual(digest(),before,'A abertura e o mapeamento devem preservar os fontes do usuário');
  const report={project:path.basename(project),files:initial.files,csharpFiles:initial.discovery.sourceFiles,nodes:initial.nodes,restrictedMode:false,mapOpened:true,bottomEditor:true,cityTab:true,sourcesUnchanged:true};console.log(report);fs.writeFileSync(path.join(source,'qa-project-report.json'),JSON.stringify(report,null,2));
 }finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
