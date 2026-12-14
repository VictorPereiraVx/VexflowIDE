// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const {_electron:electron}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=path.resolve(__dirname,'..'),install='D:\\VexflowIDE',profile=path.join(install,'qa-surface'),fixture=path.join(install,'qa-surface-project',String(Date.now()),'GatoLive');
fs.mkdirSync(path.join(profile,'User'),{recursive:true});fs.mkdirSync(fixture,{recursive:true});
for(const name of fs.readdirSync(path.join(install,'demo/GatoLive')))if(/\.(cs|csproj)$/.test(name)){
 const folder=name==='Cidade.cs'?'Aplicacao/Fluxos':['Gato.cs','Veterinario.cs'].includes(name)?'Dominio/Animais':name==='FabricaDeGatos.cs'?'Dominio/Fabricas':'';
 fs.mkdirSync(path.join(fixture,folder),{recursive:true});fs.copyFileSync(path.join(install,'demo/GatoLive',name),path.join(fixture,folder,name));
}
const settings=JSON.parse(fs.readFileSync(path.join(install,'profile/User/settings.json'),'utf8').replace(/^\ufeff/,''));
fs.writeFileSync(path.join(profile,'User/settings.json'),JSON.stringify({...settings,'security.workspace.trust.enabled':false,'window.restoreWindows':'none'}));
const shot=name=>path.join(source,'qa-surface-'+name+'.png');
(async()=>{
 const app=await electron.launch({executablePath:path.join(install,'app/Vexflow.exe'),args:['--user-data-dir',profile,'--extensions-dir',path.join(install,'extensions'),'--locale','pt-br','--skip-welcome','--skip-release-notes','--disable-workspace-trust',fixture],timeout:60000});
 let page;
 try{
  page=await app.firstWindow();page.on('pageerror',e=>console.log('pageerror',e.message));
  await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1600,1000);});
  let surface;
  for(let i=0;i<50;i++){for(const f of page.frames())try{if(await f.locator('#workspace').count()){surface=f;break;}}catch{}if(surface&&await surface.evaluate(()=>typeof window.vexflowState==='function'))break;await page.waitForTimeout(1000);}
  assert.ok(surface,'Mapa deve iniciar sozinho');await surface.waitForFunction(()=>window.vexflowState().discovery?.sourceFiles===5,null,{timeout:45000});await page.waitForTimeout(2500);
  assert.equal(await page.locator('.part.activitybar').isVisible(),false);assert.equal(await page.locator('.part.sidebar').isVisible(),false);assert.equal(await page.locator('.part.auxiliarybar').isVisible(),false);assert.equal(await page.locator('.part.statusbar').isVisible(),false);
  assert.equal(await surface.locator('#drawer').isVisible(),false);assert.equal(await surface.locator('#editorBar').isVisible(),false);assert.equal((await surface.evaluate(()=>window.vexflowState())).mode,'city');await surface.locator('#blocksTab').click();assert.equal(await page.locator('.editor-group-container').count(),1);
  const hierarchy=await surface.evaluate(()=>window.vexflowState());assert.equal(hierarchy.folderRects.length,5);
  for(const file of hierarchy.fileRects){const parent=file.path.split('/').slice(0,-1).join('/');if(!parent)continue;const folder=hierarchy.folderRects.find(f=>f.path===parent);assert.ok(folder);assert.ok(file.x>=folder.x&&file.y>=folder.y&&file.x+file.w<=folder.x+folder.w+.1&&file.y+file.h<=folder.y+folder.h+.1);}
  await page.screenshot({path:shot('map')});console.log('Fullscreen startup passed');
  let state=await surface.evaluate(()=>window.vexflowState()),p=state.fileRects.find(p=>p.path==='Program.cs');
  await surface.locator('#scene').click({position:{x:p.x+p.w*.5,y:p.y+15}});await surface.waitForFunction(()=>window.vexflowState().editorOpen,null,{timeout:10000});
  const input=page.locator('.monaco-editor .view-lines').first();await input.waitFor({state:'visible',timeout:15000});
  const mapBox=await surface.locator('#scene').boundingBox(),editBox=await page.locator('.monaco-editor').first().boundingBox();assert.ok(editBox.y>=mapBox.y+mapBox.height,'Código deve abrir abaixo do mapa');
  await input.click({position:{x:220,y:12}});await page.keyboard.press('Control+End');await page.keyboard.press('End');await page.keyboard.type('\n// Vexflow surface QA edit\n');await page.keyboard.press('Control+s');
  await surface.waitForFunction(()=>!document.getElementById('dirtyMark').textContent,null,{timeout:10000});assert.ok(fs.readFileSync(path.join(fixture,'Program.cs'),'utf8').includes('// Vexflow surface QA edit'));
  await page.waitForTimeout(1800);await page.screenshot({path:shot('editor')});
  await surface.locator('#closeCode').click();await surface.waitForFunction(()=>!window.vexflowState().editorOpen,null,{timeout:10000});assert.equal(await page.locator('.editor-group-container').count(),1);console.log('File click, bottom C# editor, save and close passed');
  await surface.locator('#fit').click();const initialZoom=(await surface.evaluate(()=>window.vexflowState())).zoom;await surface.locator('#zoomIn').click();for(let i=0;i<5;i++){if((await surface.evaluate(()=>window.vexflowState())).codeCards>0)break;await surface.locator('#zoomIn').click();await page.waitForTimeout(150);}assert.ok((await surface.evaluate(()=>window.vexflowState())).zoom>initialZoom);
  await surface.waitForFunction(()=>window.vexflowState().codeCards>0,null,{timeout:10000});await page.screenshot({path:shot('zoom')});
  await surface.locator('#fit').click();await surface.locator('#cityTab').click();await surface.waitForFunction(()=>window.vexflowState().mode==='city');await page.waitForTimeout(1200);await page.screenshot({path:shot('city')});
  await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1400,900);});await page.waitForTimeout(300);await surface.getByRole('tab',{name:'Mapa',exact:true}).click();assert.ok(await surface.evaluate(()=>document.getElementById('scene').width>1000));
  await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1600,1000);});await page.waitForTimeout(300);console.log('Semantic zoom, separate file city tab and resize passed');
  await surface.locator('#run').click();await surface.waitForFunction(()=>window.vexflowState().running&&window.vexflowState().events>0,null,{timeout:60000});assert.equal(await surface.locator('#drawer').isVisible(),true);
  await surface.locator('#menuToggle').click();await surface.locator('#drawerToggle').click();const initial=await surface.evaluate(()=>window.vexflowState());
  await surface.getByRole('button',{name:'Criar gato',exact:true}).click();await surface.locator('#consolePreview').filter({hasText:'Gato #1 chegou'}).waitFor({timeout:30000});
  await surface.getByRole('button',{name:'Criar gato',exact:true}).click();await surface.locator('#consolePreview').filter({hasText:'Gato #2 chegou'}).waitFor({timeout:30000});
  await surface.waitForFunction(min=>window.vexflowState().allocations>=min,initial.allocations+4,{timeout:30000});state=await surface.evaluate(()=>window.vexflowState());assert.ok(state.objectIds.length>=initial.objectIds.length+4);assert.equal(new Set(state.objectIds).size,state.objectIds.length);
  await surface.getByRole('button',{name:'Miar',exact:true}).click();await surface.locator('#consolePreview').filter({hasText:'Gato #2: miau!'}).waitFor({timeout:30000});await surface.locator('#closeDrawer').click();await page.screenshot({path:shot('live')});
  await surface.locator('#menuToggle').click();await surface.locator('#drawerToggle').click();await surface.getByRole('button',{name:'Gerar erro',exact:true}).click();await surface.waitForFunction(()=>window.vexflowState().errors>0,null,{timeout:30000});await page.waitForTimeout(600);
  state=await surface.evaluate(()=>window.vexflowState());assert.ok(state.lastFailure.stack.length>=4);assert.equal(state.errorOrigin.file,'Dominio/Animais/Veterinario.cs');assert.ok((await surface.locator('#flowPath').innerText()).includes('Examinar'));assert.ok(state.failedFiles.includes('Dominio/Animais/Veterinario.cs'));assert.ok(state.edges>0);await page.screenshot({path:shot('error')});
  await surface.getByRole('button',{name:'Sair',exact:true}).click();await surface.waitForFunction(()=>!window.vexflowState().running,null,{timeout:15000});console.log('Real allocations, async calls, object identity and error path passed');
  await surface.locator('#closeDrawer').click();await surface.locator('#menuToggle').click();await surface.locator('[data-command="extensions"]').click();await page.locator('.part.sidebar').waitFor({state:'visible',timeout:10000});assert.ok(await surface.locator('#scene').isVisible());
  fs.writeFileSync(path.join(source,'qa-surface-report.json'),JSON.stringify({title:await page.title(),fullscreenStartup:true,bottomEditableCode:true,semanticZoom:true,openVsxAccess:true,state},null,2));
 }catch(e){if(page){await page.screenshot({path:shot('failure')});console.log((await page.locator('body').innerText()).slice(0,5000));}throw e;}
 finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
