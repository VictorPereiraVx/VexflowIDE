// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const install=fs.readFileSync(path.join(process.env.LOCALAPPDATA,'Vexflow/install-root.txt'),'utf8').trim();
const exe=path.join(install,'app/Vexflow.exe'),cli=path.join(install,'app/resources/app/out/cli.js');
const args=[cli,'--user-data-dir',path.join(install,'profile'),'--extensions-dir',path.join(install,'extensions')];
for(const extension of [path.resolve(__dirname,'../csharp.vsix'),'ms-ceintl.vscode-language-pack-pt-BR']) {
 const result=cp.spawnSync(exe,[...args,'--install-extension',extension,'--force'],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,encoding:'utf8',timeout:300000});
 console.log(result.stdout);if(result.status!==0){console.error(result.stderr);process.exitCode=1;}
}
