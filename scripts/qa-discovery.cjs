// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const {_electron:electron}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=path.resolve(__dirname,'..'),install='D:\\VexflowIDE',profile=path.join(install,'qa-nested-'+Date.now()),fixture=path.join(profile,'Projeto Árvore');
fs.mkdirSync(path.join(profile,'User'),{recursive:true});
const settings=JSON.parse(fs.readFileSync(path.join(install,'profile/User/settings.json'),'utf8').replace(/^\ufeff/,''));fs.writeFileSync(path.join(profile,'User/settings.json'),JSON.stringify({...settings,'window.restoreWindows':'none'}));
function write(rel,code){const p=path.join(fixture,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,code||'namespace Extra; public class Extra {}');}
const expected=['Program.cs','Models/User.cs','Services/User.cs','Controllers/Admin/Usuário.CS','Módulos/Autenticação/Interno/Deep.cs','ProjetoB/Models/User.cs','packages/Logical.cs','TestResults/Model.cs'];
expected.forEach((p,i)=>write(p,`namespace Papel${i}; public class Marker${i} { public int Ler() => ${i}; }`));
write('Tree.csproj','<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>');
expected.push('Tree.csproj');write('Nested/obj/Generated.cs');write('Nested/bin/Generated.cs');
(async()=>{
 const app=await electron.launch({executablePath:path.join(install,'app/Vexflow.exe'),args:['--user-data-dir',profile,'--extensions-dir',path.join(install,'extensions'),'--locale','pt-br','--skip-welcome','--skip-release-notes',fixture],timeout:60000});let page;
 try{
  page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1600,1000);});let surface;
  for(let i=0;i<60;i++){for(const f of page.frames())try{if(await f.locator('#workspace').count()){surface=f;break;}}catch{}if(surface&&await surface.evaluate(()=>typeof window.vexflowState==='function'))break;await page.waitForTimeout(1000);}
  assert.ok(surface);const state=()=>surface.evaluate(()=>window.vexflowState());
  const awaitPaths=async paths=>{await surface.waitForFunction(wanted=>{const s=window.vexflowState();return JSON.stringify(s.fileRects.map(f=>f.path).sort())===JSON.stringify([...wanted].sort())&&s.city?.buildings.length===wanted.length;},paths,{timeout:45000});};
  await awaitPaths(expected);let s=await state();assert.equal(s.discovery.complete,true);assert.deepEqual(s.city.buildings.map(b=>b.path).sort(),[...expected].sort());assert.equal(new Set(s.fileRects.map(f=>f.id)).size,expected.length);assert.ok(s.folderRects.some(f=>f.path==='Módulos/Autenticação/Interno'));assert.ok(s.folderRects.some(f=>f.path==='Controllers/Admin'));console.log('Nested inventory and 3D/2D identity verified');
  const ids=Object.fromEntries(s.fileRects.map(f=>[f.path,f.id]));
  for(const [file,marker]of[['Models/User.cs','Marker1'],['Services/User.cs','Marker2']]){
   await surface.locator('#menuToggle').click();await surface.locator('#searchToggle').click();await surface.locator('#searchInput').fill(file);await surface.locator('#searchResults').getByRole('button',{name:file,exact:true}).click();await surface.waitForFunction(()=>window.vexflowState().editorOpen);await page.locator('.monaco-editor .view-lines').first().filter({hasText:marker}).waitFor({timeout:20000});assert.equal(await surface.locator('#editorName').textContent(),file);
   await surface.locator('#closeCode').click();await surface.waitForFunction(()=>!window.vexflowState().editorOpen);
  }
  write('Novo/Filho/Novo.CS','namespace Novo; public class Novo {}');expected.push('Novo/Filho/Novo.CS');await awaitPaths(expected);
  fs.renameSync(path.join(fixture,'Services'),path.join(fixture,'Serviços Renomeados'));expected[expected.indexOf('Services/User.cs')]='Serviços Renomeados/User.cs';await awaitPaths(expected);
  // Removing the deepest file and its containing folders must remove both maps' regions.
  fs.unlinkSync(path.join(fixture,'Módulos/Autenticação/Interno/Deep.cs'));fs.rmdirSync(path.join(fixture,'Módulos/Autenticação/Interno'));fs.rmdirSync(path.join(fixture,'Módulos/Autenticação'));fs.rmdirSync(path.join(fixture,'Módulos'));expected.splice(expected.indexOf('Módulos/Autenticação/Interno/Deep.cs'),1);await awaitPaths(expected);
  s=await state();for(const f of s.fileRects)if(ids[f.path])assert.equal(f.id,ids[f.path]);assert.ok(!s.folderRects.some(f=>f.path.startsWith('Módulos')));
  console.log('Homonymous sources, uppercase creation, folder rename and removal verified');
  await surface.locator('#blocksTab').click();assert.equal((await state()).mode,'blocks');await surface.locator('#cityTab').click();await surface.locator('#fit').click();await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows()){w.show();w.focus();}});await page.bringToFront();await page.waitForTimeout(1000);await page.screenshot({path:path.join(source,'qa-discovery.png'),timeout:60000});assert.deepEqual(errors,[]);
  const report={files:s.files,deepFolders:true,homonymsOpenCorrectSource:true,uppercaseCsWatcher:true,folderRename:true,folderDeletion:true,stableFileIds:true,cityAndBlocksAgree:true,ignoredGeneratedFiles:true,errors};fs.writeFileSync(path.join(source,'qa-discovery-report.json'),JSON.stringify(report,null,2));console.log('RECURSIVE DISCOVERY DESKTOP QA PASSED',report);
 }catch(e){if(page)await page.screenshot({path:path.join(source,'qa-discovery-failure.png'),timeout:10000}).catch(()=>{});throw e;}finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
