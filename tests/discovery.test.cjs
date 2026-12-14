// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),esbuild=require('esbuild');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
const bundle=esbuild.buildSync({stdin:{contents:"export {cityLayout} from './src/city-layout.js'; export {layoutFiles} from './src/map-layout.js';",resolveDir:path.resolve(__dirname,'..')},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
const mod={exports:{}};new Function('exports','module',bundle)(mod.exports,mod);const {cityLayout,layoutFiles}=mod.exports;
const project='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><EnableDefaultCompileItems>false</EnableDefaultCompileItems></PropertyGroup><ItemGroup><Compile Include="Models/User.cs" /></ItemGroup></Project>';
function fixture(){return fs.mkdtempSync('D:\\VexflowIDE\\qa-discovery-');}
function write(root,rel,source='public class Example { public int Value => 1; }'){fs.mkdirSync(path.dirname(path.join(root,rel)),{recursive:true});fs.writeFileSync(path.join(root,rel),source);}
function scan(root,syntaxOnly=true,storage='D:\\VexflowIDE'){
 const p=cp.spawnSync('dotnet',[engine,'scan',root,...(syntaxOnly?['--syntax-only']:[])],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,VEXFLOW_STORAGE_PATH:storage}});
 assert.equal(p.status,0,p.stderr+p.stdout);const events=p.stdout.trim().split('\n').map(s=>JSON.parse(s));const map=events.find(e=>e.kind==='map');assert.ok(map,JSON.stringify(events));return map;
}
test('recursive inventory keeps deep paths, homonyms, uppercase extensions and useful folder names in both maps',()=>{
 const root=fixture(),expected=['Program.cs','Models/User.cs','Services/User.cs','Controllers/Admin/Nível 3/Usuário.CS','ProjetoB/Models/User.cs','packages/Logical.cs','TestResults/Model.cs','Properties/AssemblyInfo.cs','Resources/Generated.Designer.cs','A/B/C/D/E/F/G/H/I/J/K/L/Deep.cs'];
 expected.forEach((p,i)=>write(root,p,`namespace N${i}; public class User { public int Read() => ${i}; }`));write(root,'Main.csproj',project);write(root,'ProjetoB/Nested.CSPROJ',project);expected.push('Main.csproj','ProjetoB/Nested.CSPROJ');
 for(const folder of['bin','obj','.git','.vs','.vexflow','.outrider','node_modules'])write(root,`Nest/${folder}/NotLogical.cs`);
 const a=scan(root),b=scan(root+path.sep),evaluated=scan(root,false);assert.deepEqual(a.files.map(f=>f.path),[...expected].sort());assert.deepEqual(evaluated.files.map(f=>f.path),a.files.map(f=>f.path));assert.equal(evaluated.projects.length,2);assert.equal(a.discovery.complete,true);assert.equal(a.discovery.sourceFiles,expected.filter(p=>/\.cs$/i.test(p)).length);assert.equal(a.discovery.ignoredDirectories.length,7);
 assert.deepEqual(a.files.map(f=>f.id),b.files.map(f=>f.id));assert.deepEqual(a.nodes.map(n=>n.id),b.nodes.map(n=>n.id));assert.equal(new Set(a.files.map(f=>f.id)).size,expected.length);assert.equal(new Set(a.nodes.map(n=>n.id)).size,a.nodes.length);
 const city=cityLayout(a.files),blocks=layoutFiles(a.files);assert.deepEqual(city.lots.map(l=>l.path).sort(),[...expected].sort());assert.deepEqual(blocks.pages.map(l=>l.path).sort(),[...expected].sort());
 const folders=new Set(expected.flatMap(p=>{const parts=p.split('/');return parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));}));assert.deepEqual(new Set(city.districts.map(d=>d.path)),folders);assert.deepEqual(new Set(blocks.folders.map(d=>d.path)),folders);
 for(const lot of city.lots)for(const district of city.districts.filter(d=>lot.path.startsWith(d.path+'/')))assert.ok(lot.x>district.x&&lot.x<district.x+district.w&&lot.z>district.z&&lot.z<district.z+district.d);
 const existing=new Map(a.files.map(f=>[f.path,f.id]));write(root,'Novo/Sub/Novo.cs');const grown=scan(root);assert.equal(grown.files.length,expected.length+1);for(const f of grown.files.filter(f=>existing.has(f.path)))assert.equal(f.id,existing.get(f.path));
 fs.renameSync(path.join(root,'Services'),path.join(root,'Renomeado'));fs.unlinkSync(path.join(root,'Models/User.cs'));const edited=scan(root);assert.ok(!edited.files.some(f=>f.path.startsWith('Services/')));assert.ok(edited.files.some(f=>f.path==='Renomeado/User.cs'));assert.ok(!edited.files.some(f=>f.path==='Models/User.cs'));
});
test('internal junctions deduplicate canonical paths and cycles; external and broken links are reported',()=>{
 const root=fixture(),external=fixture();write(root,'Real/Deep/Gato.cs');write(root,'Root.cs');write(external,'External.cs');
 fs.symlinkSync(path.join(root,'Real'),path.join(root,'Alias'),'junction');fs.symlinkSync(root,path.join(root,'Real/Loop'),'junction');fs.symlinkSync(external,path.join(root,'Outside'),'junction');fs.symlinkSync(path.join(root,'MissingTarget'),path.join(root,'Broken'),'junction');
 const map=scan(root);assert.deepEqual(map.files.map(f=>f.path),['Real/Deep/Gato.cs','Root.cs']);assert.equal(map.discovery.complete,false);assert.ok(map.discovery.issues.some(i=>i.path==='Outside'&&i.code==='VEXFLOW_EXTERNAL_DIRECTORY'));assert.ok(map.discovery.issues.some(i=>i.path==='Broken'&&i.code==='VEXFLOW_DIRECTORY_LINK'));
 const aliasRoot=path.join(fixture(),'LinkedRoot');fs.symlinkSync(root,aliasRoot,'junction');const aliasMap=scan(aliasRoot);assert.deepEqual(aliasMap.files.map(f=>f.path),map.files.map(f=>f.path));assert.deepEqual(aliasMap.files.map(f=>f.id),map.files.map(f=>f.id));
});
test('Vexflow run storage is excluded from ancestor scans but an explicitly opened run can be mapped',()=>{
 const root=fixture();write(root,'Program.cs');write(root,'Storage/runs/old/workspace/Copy.cs');write(root,'Storage/Useful.cs');
 const storage=path.join(root,'Storage'),map=scan(root,true,storage);assert.deepEqual(map.files.map(f=>f.path),['Program.cs','Storage/Useful.cs']);assert.ok(map.discovery.ignoredDirectories.some(i=>i.path==='Storage/runs'));
 assert.equal(scan(path.join(storage,'runs/old/workspace'),true,storage).files[0].path,'Copy.cs');
});
test('linked C# outside the opened root produces an explicit discovery issue',()=>{
 const parent=fixture(),root=path.join(parent,'App');write(root,'Models/User.cs');write(parent,'Shared/Linked.cs');write(root,'App.csproj',project.replace('</ItemGroup>','<Compile Include="../Shared/Linked.cs" Link="Shared/Linked.cs" /></ItemGroup>'));
 const map=scan(root,false);assert.deepEqual(map.files.map(f=>f.path),['App.csproj','Models/User.cs']);assert.ok(map.discovery.issues.some(i=>i.code==='VEXFLOW_EXTERNAL_SOURCE'&&i.path==='App.csproj'));assert.equal(map.discovery.complete,false);
});
test('file symlinks retain their logical C# extension and report external or broken targets',()=>{
 const root=fixture(),external=fixture();write(root,'Source.txt','public class Linked {}');write(external,'Other.cs');
 fs.symlinkSync(path.join(root,'Source.txt'),path.join(root,'Alias.cs'),'file');fs.symlinkSync(path.join(external,'Other.cs'),path.join(root,'External.cs'),'file');fs.symlinkSync(path.join(root,'Missing.txt'),path.join(root,'Broken.cs'),'file');
 const map=scan(root);assert.deepEqual(map.files.map(f=>f.path),['Alias.cs','Source.txt']);assert.ok(map.nodes.some(n=>n.name==='Linked'));assert.ok(map.discovery.issues.some(i=>i.path==='External.cs'&&i.code==='VEXFLOW_EXTERNAL_FILE'));assert.ok(map.discovery.issues.some(i=>i.path==='Broken.cs'&&i.code==='VEXFLOW_FILE_LINK'));
});
test('a locked source is reported without losing readable sibling folders',async()=>{
 const root=fixture();write(root,'Locked.cs');write(root,'Healthy/Sub/Good.cs');const before=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'Locked.cs'))).digest('hex');
 const holder=cp.spawn('powershell',['-NoProfile','-Command',"$stream=[System.IO.File]::Open($env:VEXFLOW_LOCK_FILE,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,[System.IO.FileShare]::None);Write-Output 'LOCKED';[Console]::ReadLine() | Out-Null;$stream.Dispose()"],{windowsHide:true,env:{...process.env,VEXFLOW_LOCK_FILE:path.join(root,'Locked.cs')}});
 try{await new Promise((resolve,reject)=>{holder.stdout.on('data',s=>{if(s.toString().includes('LOCKED'))resolve();});holder.once('error',reject);holder.once('exit',code=>reject(new Error('Lock helper exited '+code)));});const map=scan(root);assert.deepEqual(map.files.map(f=>f.path),['Healthy/Sub/Good.cs']);assert.equal(map.discovery.sourceFiles,2);assert.equal(map.discovery.mappedFiles,1);assert.equal(map.discovery.complete,false);assert.ok(map.discovery.issues.some(i=>i.path==='Locked.cs'&&i.code==='VEXFLOW_FILE_READ'));}
 finally{holder.stdin.end('\n');await new Promise(r=>holder.once('close',r));}
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'Locked.cs'))).digest('hex'),before);assert.equal(scan(root).files.length,2);
});
