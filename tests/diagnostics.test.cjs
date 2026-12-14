// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
test('draft diagnostics keep severity, coordinates and clear without modifying source',()=>{
 const dir=fs.mkdtempSync('D:/VexflowIDE/qa-diagnostics-unit-');fs.writeFileSync(dir+'/A.cs','// original');
 function analyze(text){const r=cp.spawnSync('dotnet',[engine,'analyze',dir,'A.cs'],{input:text,encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.trim()).diagnostics;}
 const warning=analyze('#warning revisar\nclass A {}');assert.equal(warning[0].severity,'warning');assert.equal(warning[0].line,1);assert.ok(warning[0].column>=1);
 const errors=analyze('class A {\n void Run() { int x = ; }\n}');assert.ok(errors.some(d=>d.severity==='error'&&d.line===2&&d.column>1));assert.deepEqual(analyze('class A {}'),[]);assert.equal(fs.readFileSync(dir+'/A.cs','utf8'),'// original');
});
test('diagnostics match complete paths, deduplicate and never choose a homonym',async()=>{
 const {normalizeDiagnostics}=await import('../src/diagnostics.js'),files=[{path:'A/Shared.cs'},{path:'B/Shared.cs'}],error={file:'a\\shared.cs',line:3,column:5,code:'CS1',message:'test'};
 const result=normalizeDiagnostics([error,error,{...error,file:'Shared.cs'},{...error,file:'B/Shared.cs',severity:'warning'}],files);assert.equal(result.length,2);assert.equal(result[0].file,'A/Shared.cs');assert.equal(result[1].severity,'warning');assert.equal(result[0].column,5);
});
