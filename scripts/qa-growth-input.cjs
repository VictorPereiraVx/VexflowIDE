// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const {_electron:electron}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=path.resolve(__dirname,'..'),install='D:\\VexflowIDE',profile=path.join(install,'qa-growth-'+Date.now()),fixture=path.join(profile,'CidadeProcedural');
fs.mkdirSync(path.join(profile,'User'),{recursive:true});fs.mkdirSync(fixture,{recursive:true});
const settings=JSON.parse(fs.readFileSync(path.join(install,'profile/User/settings.json'),'utf8').replace(/^\ufeff/,''));fs.writeFileSync(path.join(profile,'User/settings.json'),JSON.stringify({...settings,'window.restoreWindows':'none'}));
fs.writeFileSync(path.join(fixture,'CidadeProcedural.csproj'),'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings></PropertyGroup></Project>');
fs.writeFileSync(path.join(fixture,'Program.cs'),'Console.Write("Digite um comando: ");\nwhile(true)\n{\n    var entrada=Console.ReadLine();\n    if(entrada is null or "sair") break;\n    Console.WriteLine("RECEBIDO["+entrada+"]");\n    Console.Write("Digite um comando: ");\n}\n');
const shot=name=>path.join(source,'qa-growth-'+name+'.png');
(async()=>{
 const app=await electron.launch({executablePath:path.join(install,'app/Vexflow.exe'),args:['--user-data-dir',profile,'--extensions-dir',path.join(install,'extensions'),'--locale','pt-br','--skip-welcome','--skip-release-notes',fixture],timeout:60000});let page;
 try{
  page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.setSize(1600,1000);});let surface;
  for(let i=0;i<60;i++){for(const f of page.frames())try{if(await f.locator('#workspace').count()){surface=f;break;}}catch{}if(surface&&await surface.evaluate(()=>typeof window.vexflowState==='function'))break;await page.waitForTimeout(1000);}
  assert.ok(surface);await surface.waitForFunction(()=>window.vexflowState().discovery?.sourceFiles===1,null,{timeout:45000});await page.waitForTimeout(1100);const state=()=>surface.evaluate(()=>window.vexflowState());const initial=await state();await page.screenshot({path:shot('one')});
  let created=0,lastArea=initial.city.bounds.width*initial.city.bounds.depth;const stages=[];
  for(const count of[5,18,42]){
   for(let i=created;i<count;i++){const dir=path.join(fixture,'Bairro'+Math.floor(i/7));fs.mkdirSync(dir,{recursive:true});const lines=Array.from({length:18+(i%5)*8},(_,j)=>'    public int Metodo'+j+'() => '+j+';').join('\n');fs.writeFileSync(path.join(dir,'Edificio'+i+'.cs'),'public class Edificio'+i+'\n{\n'+lines+'\n}');}created=count;
   await surface.waitForFunction(n=>window.vexflowState().discovery?.sourceFiles===n,count+1,{timeout:30000});await page.waitForTimeout(1400);const s=await state(),area=s.city.bounds.width*s.city.bounds.depth;assert.ok(area>lastArea);lastArea=area;assert.equal(s.city.buildings.length,count+2);stages.push({files:count+2,area,districts:s.city.districts});
  }
  let s=await state();assert.equal(new Set(s.city.buildings.map(b=>b.architecture)).size,6);await surface.locator('#fit').click();await page.waitForTimeout(400);await page.screenshot({path:shot('expanded')});console.log('Expansion and 6 architectural families verified',stages);
  const priorStyles=new Map(s.city.buildings.map(b=>[b.path,b.architecture]));await surface.locator('#metricProfile').selectOption('classic');assert.ok((await state()).city.buildings.every(b=>priorStyles.get(b.path)===b.architecture));await surface.locator('#metricProfile').selectOption('evolution');
  // Shrink this disposable fixture back to one file. This also isolates input from cross-file calls.
  for(let i=0;i<created;i++)fs.unlinkSync(path.join(fixture,'Bairro'+Math.floor(i/7),'Edificio'+i+'.cs'));
  await surface.waitForFunction(()=>window.vexflowState().discovery?.sourceFiles===1,null,{timeout:30000});await surface.locator('#fit').click();await surface.locator('#run').click();
  await surface.waitForFunction(()=>window.vexflowState().running&&window.vexflowState().consoleOpen,null,{timeout:60000});await surface.locator('#consolePreview').filter({hasText:'Digite um comando: '}).waitFor({timeout:15000});
  const consoleBox=await surface.locator('#drawer').boundingBox(),mapBox=await surface.locator('#cityScene').boundingBox();assert.ok(consoleBox.y>=mapBox.y+mapBox.height-1);assert.equal(await surface.locator('#stdin').isEnabled(),true);
  await surface.waitForFunction(()=>window.vexflowState().city.walkers===0,null,{timeout:15000});const rounds=[];
  for(const text of['primeiro','','mais uma vez']){
   const before=await state();await surface.locator('#stdin').fill(text);await surface.locator('#stdin').press('Enter');await surface.waitForFunction(n=>window.vexflowState().inputs===n,before.inputs+1,{timeout:10000});
   await surface.locator('#consolePreview').filter({hasText:'RECEBIDO['+text+']'}).waitFor();s=await state();assert.ok(s.city.walkersSpawned>before.city.walkersSpawned);
   const a=s.city.walkerSamples.find(w=>w.kind==='input');assert.ok(a);await page.waitForTimeout(260);const b=(await state()).city.walkerSamples.find(w=>w.sequence===a.sequence);assert.ok(b);assert.ok(Math.hypot(b.x-a.x,b.z-a.z)>.15);assert.notEqual(b.stride,a.stride);
   await page.screenshot({path:shot('input-'+rounds.length)});rounds.push({textLength:text.length,inputs:s.inputs,walkers:s.city.walkersSpawned,moved:true});
   await surface.waitForFunction(()=>window.vexflowState().city.walkers===0,null,{timeout:15000});const idle=(await state()).city.walkersSpawned;await page.waitForTimeout(350);assert.equal((await state()).city.walkersSpawned,idle);
  }
  await surface.locator('#stdin').fill('sair');await surface.locator('#sendInput').click();await surface.waitForFunction(()=>!window.vexflowState().running,null,{timeout:15000});assert.equal((await state()).inputs,4);assert.equal(await surface.locator('#stdin').isEnabled(),false);
  await surface.locator('#run').click();await surface.waitForFunction(()=>window.vexflowState().running&&window.vexflowState().events>0,null,{timeout:60000});await surface.locator('#stop').click();await surface.waitForFunction(()=>!window.vexflowState().running,null,{timeout:12000});assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(source,'qa-growth-report.json'),JSON.stringify({stages,architecturalFamilies:6,automaticBottomConsole:true,promptBeforeNewline:true,singleFileInputAnimation:true,rounds,noInventedActivityWhileWaiting:true,restartAndStop:true},null,2));console.log('GROWTH AND REPEATED INPUT QA PASSED');
 }catch(e){if(page)await page.screenshot({path:shot('failure')});throw e;}finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
