// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),esbuild=require('esbuild');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
const project='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup><ItemGroup><Content Include="Data/custom.payload" /><None Remove="Data/custom.payload" /></ItemGroup></Project>';
function fixture(){return fs.mkdtempSync('D:\\VexflowIDE\\qa-formats-');}
function write(root,rel,value){const full=path.join(root,rel);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,value);}
function invoke(args,input){const r=cp.spawnSync('dotnet',[engine,...args],{input,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:16*1024*1024,env:{...process.env,VEXFLOW_STORAGE_PATH:'D:\\VexflowIDE'}});assert.equal(r.status,0,r.stderr+r.stdout);return r.stdout.trim().split('\n').map(s=>JSON.parse(s));}
function scan(root,syntax=false){return invoke(['scan',root,...(syntax?['--syntax-only']:[])]).find(e=>e.kind==='map');}
const samples={
 'Program.cs':['csharp','public class Program { public int Run() => 2; }'],
 'Forms/Form.Designer.cs':['csharp','public partial class Form { void InitializeComponent() {} }'],
 'App.csproj':['project',project], 'App.sln':['solution','Microsoft Visual Studio Solution File, Format Version 12.00'],
 'App.slnx':['solution-xml','<Solution><Project Path="App.csproj" /></Solution>'],
 'appsettings.JSON':['json','{"mode":"test"}'], 'with-comments.jsonc':['jsonc','{ // comment\n"mode":1 }'],
 'App.config':['config','<configuration />'], 'data.xml':['xml','<items />'],
 'Properties/Settings.settings':['settings','<SettingsFile />'], 'Properties/Resources.resx':['resource-xml','<root />'],
 'Ui/Main.xaml':['xaml','<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" />'],
 'Pages/Counter.razor':['razor','<h1>Counter</h1>\n@code { private int count = 0; }'],
 'Views/Index.cshtml':['cshtml','@page\n<h1>Index</h1>'],
 'Directory.Build.props':['build','<Project />'], 'Directory.Build.targets':['build','<Project />'],
 '.editorconfig':['editorconfig','root = true\n[*]\nindent_size = 4'],
 'wwwroot/site.css':['style','body { color: red; }'], 'wwwroot/app.js':['script','window.ready=true;'],
 'Assets/logo.svg':['svg','<svg xmlns="http://www.w3.org/2000/svg" />'],
 'Assets/picture.png':['image',Buffer.from([137,80,78,71,0,1])], 'Assets/font.ttf':['font',Buffer.from([0,1,2,3])],
 'Assets/strings.resources':['resource-binary',Buffer.from([0,42,0,87])], 'Lib/external.dll':['library',Buffer.from('MZ-BINARY-NEVER-INTERPRET')],
 'README.md':['documentation','# Mixed project'], 'Data/custom.payload':['declared','declarado no MSBuild']
};
test('mixed .NET inventory retains exact types, MSBuild membership and C# symbols without interpreting UI/resources as C#',()=>{
 const root=fixture();for(const [file,[type,value]]of Object.entries(samples))write(root,file,value);
 const map=scan(root);assert.equal(map.files.length,Object.keys(samples).length);assert.equal(map.discovery.relevantFiles,map.files.length);assert.equal(map.discovery.sourceFiles,2);assert.equal(map.discovery.complete,true);
 for(const [file,[type,value]]of Object.entries(samples)){
  const f=map.files.find(f=>f.path===file);assert.ok(f,file);assert.equal(f.fileType,type,file);assert.equal(f.id,'file:'+file);assert.equal(f.sizeBytes,Buffer.byteLength(value));assert.ok(f.displayType);assert.ok(f.category);
  if(type!=='csharp'){assert.equal(f.metrics,null,file);assert.ok(!map.nodes.some(n=>n.file===file),file);assert.ok(!map.diagnostics.some(n=>n.file===file),file);}
  if(Buffer.isBuffer(value)){assert.equal(f.isText,false);assert.equal(f.source,'');assert.equal(f.previewStatus,'binary');assert.equal(f.lines,null);}
 }
 const custom=map.files.find(f=>f.path==='Data/custom.payload');assert.deepEqual(custom.projects,[{project:'App.csproj',itemType:'Content'}]);assert.equal(custom.origin,'filesystem+msbuild');
 assert.ok(map.files.find(f=>f.path==='Program.cs').projects.some(p=>p.itemType==='Compile'));assert.ok(map.nodes.some(n=>n.name==='Run()'));
 assert.equal(map.files.find(f=>f.path==='Forms/Form.Designer.cs').generated,true);
 const syntax=scan(root,true);assert.ok(!syntax.files.some(f=>f.path==='Data/custom.payload'));assert.ok(syntax.files.every(f=>f.origin==='filesystem'));assert.ok(syntax.files.some(f=>f.fileType==='razor'));
});
test('large, binary and BOM-encoded files use bounded previews and no invented method metrics',()=>{
 const root=fixture();write(root,'Large.json','{"long":"'+'a'.repeat(3*1024*1024)+'"}');write(root,'Huge.cs','// '+'x'.repeat(3*1024*1024)+'\nclass Skipped {}');
 write(root,'Utf16.json',Buffer.concat([Buffer.from([255,254]),Buffer.from('{"olá":true}','utf16le')]));write(root,'Utf16.cs',Buffer.concat([Buffer.from([255,254]),Buffer.from('class Café {}','utf16le')]));
 write(root,'Binary.txt',Buffer.from([0,1,2,255,0,9]));write(root,'BadEncoding.json',Buffer.from([123,255,125]));write(root,'Empty.txt','');write(root,'Big.resources',Buffer.alloc(8*1024*1024,65));
 const map=scan(root,true);assert.equal(map.files.length,8);assert.equal(map.discovery.complete,true);
 for(const file of['Large.json','Huge.cs']){const f=map.files.find(f=>f.path===file);assert.equal(f.previewStatus,'truncated');assert.ok(f.source.length<=65536);assert.equal(f.lines,null);assert.equal(f.metrics,null);assert.ok(f.notice);}
 assert.ok(!map.nodes.some(n=>n.name==='Skipped'));assert.ok(map.nodes.some(n=>n.name==='Café'));
 for(const file of['Utf16.json','Utf16.cs'])assert.equal(map.files.find(f=>f.path===file).textEncoding,'utf-16');
 assert.equal(map.files.find(f=>f.path==='Utf16.json').source,'{"olá":true}');
 for(const file of['Binary.txt','BadEncoding.json','Big.resources']){const f=map.files.find(f=>f.path===file);assert.equal(f.isText,false);assert.equal(f.source,'');}
 assert.equal(map.files.find(f=>f.path==='Empty.txt').previewStatus,'complete');
});
test('non-C# drafts update previews without parsing syntax, touching disk or inventing symbols',()=>{
 const root=fixture();write(root,'appsettings.json','{"before":1}');const update=invoke(['analyze',root,'appsettings.json'],'{"after":2}')[0];
 assert.equal(update.kind,'fileUpdate');assert.equal(update.file.fileType,'json');assert.equal(update.file.source,'{"after":2}');assert.deepEqual(update.nodes,[]);assert.equal(update.file.metrics,null);assert.equal(fs.readFileSync(path.join(root,'appsettings.json'),'utf8'),'{"before":1}');
});
test('missing SDK/workload still maps MAUI, Blazor, XAML and resources as a static city',()=>{
 const root=fixture();write(root,'Unavailable.csproj','<Project Sdk="Vexflow.Deliberately.Missing/0.0.0"><PropertyGroup><TargetFramework>net10.0-android</TargetFramework><UseMaui>true</UseMaui></PropertyGroup></Project>');
 for(const file of['App.xaml','Views/Index.cshtml','Pages/Home.razor','Resources/App.resx'])write(root,file,'<Content />');write(root,'App.xaml.cs','partial class App {}');
 // Syntax-only deliberately does not resolve missing SDKs or download workloads.
 const map=scan(root,true);assert.equal(map.files.length,6);assert.equal(map.projects[0].evaluation,'syntax');assert.equal(map.projects[0].executable,false);assert.equal(map.diagnostics.length,0);
});
test('both layouts preserve mixed file identity and text/binary summaries have finite basic dimensions',()=>{
 const bundled=esbuild.buildSync({stdin:{contents:"export {cityLayout,fileDimensions} from './src/city-layout.js'; export {layoutFiles} from './src/map-layout.js'; export {fileSummary,previewLines} from './src/file-presentation.js';",resolveDir:path.resolve(__dirname,'..')},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
 const m={exports:{}};new Function('exports','module',bundled)(m.exports,m);const {cityLayout,layoutFiles,fileSummary,previewLines,fileDimensions}=m.exports;
 const files=[{id:'file:a.json',path:'a.json',name:'a.json',fileType:'json',displayType:'Configuração JSON',isText:true,sizeBytes:1024,lines:4,source:'{}',metrics:null},{id:'file:Images/a.png',path:'Images/a.png',name:'a.png',fileType:'image',displayType:'Recurso de imagem',isText:false,sizeBytes:100,metrics:null}];
 assert.deepEqual(cityLayout(files).lots.map(l=>l.path).sort(),files.map(f=>f.path).sort());assert.deepEqual(layoutFiles(files).pages.map(l=>l.path).sort(),files.map(f=>f.path).sort());
 for(const f of files){assert.doesNotMatch(fileSummary(f),/métodos|complexidade/);assert.ok(previewLines(f).length>0);const d=fileDimensions(f);assert.ok(Object.values(d).every(Number.isFinite),JSON.stringify(d));}
});
