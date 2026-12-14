// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
const sdk='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>';
function fixture(files){const root=fs.mkdtempSync('D:\\VexflowIDE\\qa-semantics-');for(const [name,body]of Object.entries(files)){const full=path.join(root,name);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,body);}return root;}
function invoke(root,command='scan',input,extra=[]){const run=cp.spawnSync('dotnet',[engine,command,root,...extra],{input:input&&JSON.stringify(input),encoding:'utf8',windowsHide:true,timeout:90000,maxBuffer:32*1024*1024,env:{...process.env,VEXFLOW_STORAGE_PATH:'D:\\VexflowIDE'}});assert.equal(run.status,0,run.stdout+run.stderr);return run.stdout.trim().split('\n').map(s=>JSON.parse(s)).find(e=>e.kind=== (command==='scan'?'map':'semanticUpdate'));}
const file=(map,name)=>{const f=map.files.find(f=>f.path===name);assert.ok(f,name);return f;};
const has=(map,name,role)=>file(map,name).semantics.roles.some(r=>r.kind===role);
test('roles follow declarations, framework context and registrations; misleading filenames stay neutral',()=>{
 const root=fixture({'App.csproj':sdk,'Launch.cs':'using Microsoft.Extensions.DependencyInjection;\nvar services = new object();\nservices.AddScoped<IWorker, Worker>();',
 'Types.cs':'public interface IWorker { void Run(); }\npublic class Worker : IWorker { public void Run() {} }',
 'Routes.cs':'using Microsoft.AspNetCore.Mvc; [ApiController] public class Api : ControllerBase { public string Ping() => "ok"; }',
 'InvoiceController.cs':'public class Innocent { public void Read() {} }',
 'Records.cs':'public record Item(int Id, string Name);',
 'Store.cs':'using Microsoft.EntityFrameworkCore; public class Storage { private DbContext db; public void Save() { db.SaveChanges(); } }',
 'Adapter.cs':'using System.Net.Http; public class Gateway { private HttpClient client; public string Id { get; set; } public void Work() {} }',
 'appsettings.json':'{}','Page.razor':'<p>UI</p>'});
 const map=invoke(root);assert.ok(has(map,'Launch.cs','entry'));assert.ok(has(map,'Types.cs','interface'));assert.ok(has(map,'Types.cs','service'));assert.ok(has(map,'Routes.cs','controller'));assert.equal(has(map,'InvoiceController.cs','controller'),false);assert.equal(file(map,'InvoiceController.cs').semantics.primaryRole,'code');
 assert.ok(has(map,'Records.cs','model'));assert.ok(has(map,'Store.cs','repository'));assert.ok(has(map,'Adapter.cs','infrastructure'));assert.ok(has(map,'appsettings.json','configuration'));assert.ok(has(map,'Page.razor','ui'));
 assert.equal(file(map,'Routes.cs').semantics.roles.find(r=>r.kind==='controller').confidence,'medium');assert.ok(file(map,'Types.cs').semantics.roles.find(r=>r.kind==='service').evidence.some(e=>e.includes('Launch.cs:3')));
 assert.ok(file(map,'Records.cs').semantics.members.some(m=>m.kind==='property'&&m.name==='Name'));assert.equal(file(map,'Adapter.cs').semantics.types[0].fields,1);assert.equal(file(map,'Adapter.cs').semantics.types[0].properties,1);
});
test('dependencies bind full types, methods and target lines, leaving ambiguous simple names unlinked',()=>{
 const root=fixture({'App.csproj':sdk,'A/User.cs':'namespace A; public class User { public static int Read() => 1; }','B/User.cs':'namespace B; public class User { public static int Read() => 2; }','Caller.cs':'public class Caller { public int Go() => A.User.Read(); }','Ambiguous.cs':'using A; using B; public class Ambiguous { public User Read() => null; }'});
 const map=invoke(root),edges=map.relations.filter(r=>r.from==='Caller.cs');assert.ok(edges.some(e=>e.to==='A/User.cs'&&e.kind==='call'&&e.symbol==='A.User.Read()'&&e.targetLine===1));assert.ok(!edges.some(e=>e.to==='B/User.cs'));assert.ok(!map.relations.some(e=>e.from==='Ambiguous.cs'&&e.to.endsWith('User.cs')));assert.ok(file(map,'A/User.cs').semantics.referencedBy.some(e=>e.from==='Caller.cs'));
});
test('WinForms partials/resources and XAML x:Class make explicit complexes without merging homonyms',()=>{
 const root=fixture({'App.csproj':sdk,'Forms/Form.cs':'using System.Windows.Forms; namespace Desk; public partial class FormView : Form { public void Open() {} }','Forms/Form.Designer.cs':'namespace Desk; public partial class FormView { private int button; void InitializeComponent() {} }','Forms/Form.resx':'<root />',
 'Other/Form.Designer.cs':'namespace Other; public partial class FormView { private int other; }','Other/Form.resx':'<root />','Ui/Window.xaml':'<Window xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" x:Class="Desk.Window" />','Ui/Window.xaml.cs':'namespace Desk; public partial class Window {}',
 'Ui/Wrong.xaml':'<Window xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" x:Class="Unknown.Window" />','Wrong.cs':'public class Wrong {}'});
 const map=invoke(root),forms=map.complexes.find(c=>c.kind==='winforms'),xaml=map.complexes.find(c=>c.kind==='xaml');assert.ok(forms);assert.deepEqual(forms.files,['Forms/Form.Designer.cs','Forms/Form.cs','Forms/Form.resx']);assert.equal(forms.primaryFile,'Forms/Form.cs');assert.deepEqual(xaml.files,['Ui/Window.xaml','Ui/Window.xaml.cs']);assert.equal(file(map,'Other/Form.Designer.cs').complexId,null);assert.equal(file(map,'Ui/Wrong.xaml').complexId,null);assert.ok(forms.evidence.some(e=>e.includes('partial')));assert.ok(xaml.evidence.some(e=>e.includes('x:Class')));
});
test('same qualified type in separate projects stays separate, and only explicit project references bind across projects',()=>{
 const root=fixture({'App/App.csproj':sdk.replace('</Project>','<ItemGroup><ProjectReference Include="../Library/Library.csproj" /></ItemGroup></Project>'),'App/Caller.cs':'public class Caller { public int Run() => new Shared.Duplicate().Read(); }','Library/Library.csproj':sdk,'Library/Duplicate.cs':'namespace Shared; public partial class Duplicate { public int Read() => 1; }','Other/Other.csproj':sdk,'Other/Duplicate.cs':'namespace Shared; public partial class Duplicate { public int Read() => 2; }'});
 const map=invoke(root);assert.equal(map.complexes.length,0);assert.ok(map.relations.some(r=>r.from==='App/Caller.cs'&&r.to==='Library/Duplicate.cs'));assert.ok(!map.relations.some(r=>r.from==='App/Caller.cs'&&r.to==='Other/Duplicate.cs'));
});

test('incompatible partial declarations and non-class XAML targets do not create false complexes',()=>{
 const root=fixture({'App.csproj':sdk,'Class.cs':'public partial class Conflict {}','Struct.cs':'public partial struct Conflict {}','Panel.cs':'public partial struct Panel {}','Panel.xaml':'<Window xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" x:Class="Panel" />'});
 const map=invoke(root);assert.equal(map.complexes.length,0);assert.ok(map.files.every(f=>f.complexId===null));
});
test('MSBuild dependent metadata groups unusual companion names while invalid/hostile XML stays inert',()=>{
 const root=fixture({'App.csproj':sdk.replace('</Project>','<ItemGroup><None Update="skin.xml"><DependentUpon>Widget.cs</DependentUpon></None></ItemGroup></Project>'),'Widget.cs':'class Widget {}','skin.xml':'<root />','Unsafe.xaml':'<!DOCTYPE Window [<!ENTITY x SYSTEM "file:///C:/Windows/win.ini">]><Window>&x;</Window>'});
 const map=invoke(root);assert.equal(file(map,'skin.xml').projects.find(p=>p.itemType==='None').dependentUpon,'Widget.cs');assert.ok(map.complexes.some(c=>c.files.includes('skin.xml')&&c.files.includes('Widget.cs')));assert.equal(file(map,'Unsafe.xaml').complexId,null);assert.equal(map.discovery.complete,true);
});
test('draft reclassification updates relations and partial membership across files without saving any source',()=>{
 const root=fixture({'App.csproj':sdk,'Main.cs':'public partial class Main { public int Read() => A.Value(); }','Main.Part.cs':'public partial class Main {}','A.cs':'public static class A { public static int Value() => 1; }','B.cs':'public static class B { public static int Value() => 2; }'});
 const map=invoke(root),draft='public class Changed { public int Read() => B.Value(); }';const update=invoke(root,'semantics',{files:map.files,semanticProjects:map.semanticProjects,drafts:{'Main.cs':draft}});
 assert.equal(update.complexes.length,0);assert.ok(update.relations.some(r=>r.from==='Main.cs'&&r.to==='B.cs'));assert.ok(!update.relations.some(r=>r.from==='Main.cs'&&r.to==='A.cs'));assert.equal(file(update,'Main.cs').semantics.types[0].name,'Changed');assert.match(fs.readFileSync(path.join(root,'Main.cs'),'utf8'),/partial class Main/);
});

test('indirect inheritance, aliases and global imports classify roles while invalid Main signatures and shadow types do not',()=>{
 const root=fixture({'App.csproj':sdk.replace('</Project>','<ItemGroup><Using Include="Microsoft.Extensions.DependencyInjection" /></ItemGroup></Project>'),
 'Base.cs':'using MVC = Microsoft.AspNetCore.Mvc.ControllerBase; public class Parent : MVC {}',
 'Child.cs':'public class Child : Parent {}',
 'Global.cs':'public class Setup { public void Configure() { object services=null; services.AddSingleton<Worker>(); } } public class Worker { public void Run() {} }',
 'Fake.cs':'namespace Shadow { using Microsoft.AspNetCore.Mvc; public class Controller {} public class Innocent : Controller {} }',
 'Other.cs':'namespace One { using System.Windows.Forms; } namespace Two { public class Other : Form {} }',
 'WrongEntry.cs':'using System.Threading.Tasks; public class Wrong { public static Task<string> Main() => null; } public class Generic<T> { public static void Main() {} } public class Multi { public static void Main(string[,] args) {} }'});
 const map=invoke(root);assert.ok(has(map,'Child.cs','controller'));assert.ok(has(map,'Global.cs','service'));assert.equal(has(map,'Fake.cs','controller'),false);assert.equal(has(map,'Other.cs','ui'),false);assert.equal(has(map,'WrongEntry.cs','entry'),false);
});

test('related files occupy selectable nonoverlapping lots/pages inside their original folders, with separate segments across folders',()=>{
 const esbuild=require('esbuild');const compiled=esbuild.buildSync({stdin:{contents:"export {cityLayout} from './src/city-layout.js'; export {layoutFiles} from './src/map-layout.js';",resolveDir:path.resolve(__dirname,'..')},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;const m={exports:{}};new Function('exports','module',compiled)(m.exports,m);const {cityLayout,layoutFiles}=m.exports;
 const files=['Ui/A.cs','Ui/A.Designer.cs','Ui/A.resx','Ui/Unrelated.cs','Other/A.Part.cs'].map(p=>({id:'file:'+p,path:p,name:p.split('/').at(-1),source:'class Part {}',complexId:p.includes('Unrelated')?null:'group:1',metrics:{loc:10}}));
 const groups=[{id:'group:1',name:'A',kind:'partial',primaryFile:'Ui/A.cs',files:files.filter(f=>f.complexId).map(f=>f.path)}];const city=cityLayout(files,null,groups),blocks=layoutFiles(files,1.7,groups);
 assert.equal(city.lots.length,5);assert.equal(blocks.pages.length,5);assert.equal(city.complexes.length,2);assert.equal(blocks.complexes.length,2);assert.equal(new Set(city.lots.map(l=>l.x+':'+l.z)).size,5);
 for(const complex of city.complexes)for(const name of complex.files){const lot=city.lots.find(l=>l.path===name);assert.ok(lot.x>complex.x&&lot.x<complex.x+complex.w&&lot.z>complex.z&&lot.z<complex.z+complex.d);}
 for(const file of files){const page=blocks.pages.find(p=>p.path===file.path);assert.equal(page.id,file.id);const folder=blocks.folders.find(d=>d.path===file.path.split('/')[0]);assert.ok(page.x>folder.x&&page.y>folder.y&&page.x+page.w<folder.x+folder.w);}
 const rects=blocks.pages;for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);}
});
