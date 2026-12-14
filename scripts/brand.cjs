// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const fs=require('node:fs');const path=require('node:path');const rcedit=require('rcedit');
const root=path.resolve(__dirname,'..'),app=path.join(root,'app');
const file=path.join(app,'resources/app/product.json');const p=JSON.parse(fs.readFileSync(file,'utf8'));
Object.assign(p,{nameShort:'Vexflow IDE',nameLong:'Vexflow IDE',applicationName:'vexflow',dataFolderName:'.vexflow',sharedDataFolderName:'.vexflow-shared',win32MutexName:'vexflow-ide',win32DirName:'Vexflow IDE',win32NameVersion:'Vexflow IDE',win32RegValueName:'Vexflow IDE',win32ShellNameShort:'Vexflow IDE',win32AppUserModelId:'Vexflow.IDE',urlProtocol:'vexflow',linuxIconName:'vexflow',darwinBundleIdentifier:'dev.vexflow.ide',quality:'stable'});
// Keep the genuine Open VSX extension registry; disable upstream automatic binary replacement.
delete p.updateUrl;delete p.downloadUrl;
// Code OSS startup requires this metadata even with AI disabled. The shipping
// profile disables AI/chat features; no chat extension is installed.
fs.writeFileSync(file,JSON.stringify(p,null,2));
for(const asset of ['code-icon.svg','vscode-icon.svg'])fs.copyFileSync(path.join(root,'extension/assets/mark.svg'),path.join(app,'resources/app/out/media',asset));
const exe=path.join(app,'Vexflow.exe');if(!fs.existsSync(exe))fs.renameSync(path.join(app,'VSCodium.exe'),exe);
rcedit(exe,{icon:path.join(root,'vexflow.ico'),'version-string':{ProductName:'Vexflow IDE',FileDescription:'Vexflow IDE · C# Code City',CompanyName:'Vexflow',Comments:'Vexflow IDE by Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE',OriginalFilename:'Vexflow.exe'},'product-version':'0.1.0','file-version':'0.1.0'}).catch(e=>{console.error(e);process.exitCode=1;});
