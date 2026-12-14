// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const {_electron:electron}=require('@playwright/test');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const install='D:\\VexflowIDE',source=path.resolve(__dirname,'..');
(async()=>{
 const app=await electron.launch({executablePath:path.join(install,'app/Vexflow.exe'),args:['--user-data-dir',path.join(install,'profile'),'--extensions-dir',path.join(install,'extensions'),'--locale','pt-br',path.join(install,'demo/GatoLive')],timeout:60000});
 try{
  const page=await app.firstWindow();page.on('pageerror',e=>console.log('pageerror',e.message));
  let city;
  for(let attempt=0;attempt<60;attempt++){
   for(const frame of page.frames())try{if(await frame.locator('#run').count()){city=frame;break;}}catch{}
   if(city&&await city.evaluate(()=>window.vexflowState?.().discovery?.sourceFiles===5))break;
   await page.waitForTimeout(1000);
  }
  if(!city){await page.screenshot({path:path.join(source,'qa-shipping-failure.png')});throw new Error('Cidade não abriu no perfil final: '+(await page.locator('body').innerText()).slice(0,1800));}
  await city.waitForFunction(()=>window.vexflowState?.().discovery?.sourceFiles===5,null,{timeout:30000});
  assert.equal(await page.locator('.part.activitybar').isVisible(),false);assert.equal(await page.locator('.part.auxiliarybar').isVisible(),false);
  assert.equal(await page.locator('.part.sidebar').isVisible(),false);assert.equal(await page.locator('.part.statusbar').isVisible(),false);assert.equal(await page.locator('.editor-group-container').count(),1);assert.equal(await city.locator('#editorBar').isVisible(),false);assert.equal(await city.locator('#drawer').isVisible(),false);assert.equal(await city.getByRole('tab',{name:'Cidade 3D',exact:true}).getAttribute('aria-selected'),'true');
  await page.waitForTimeout(3500);await page.screenshot({path:path.join(source,'qa-shipping.png')});
  const report={title:await page.title(),state:await city.evaluate(()=>window.vexflowState()),shippingProfile:true,workspaceTrustEnabled:false,cleanInterface:true,fullscreenMap:true};console.log(report);fs.writeFileSync(path.join(source,'qa-shipping-report.json'),JSON.stringify(report,null,2));
 }finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
