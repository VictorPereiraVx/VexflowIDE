// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const crypto=require('node:crypto');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
function run(args,storage='D:\\VexflowIDE'){return new Promise((resolve,reject)=>{const p=cp.spawn('dotnet',[engine,...args],{windowsHide:true,env:{...process.env,VEXFLOW_STORAGE_PATH:storage}});let buffer='',stderr='';const events=[];const timer=setTimeout(()=>{p.stdin.write('STOP\n');reject(new Error('Fixture exceeded 90 seconds'));},90000);p.stdout.setEncoding('utf8');p.stdout.on('data',s=>{buffer+=s;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);if(line)events.push(JSON.parse(line));}});p.stderr.on('data',s=>stderr+=s);p.on('error',reject);p.on('close',code=>{clearTimeout(timer);resolve({events,code,stderr});});});}
const output=r=>r.events.filter(e=>e.kind==='output'&&e.append).map(e=>e.text).join('');
const details=r=>r.events.filter(e=>e.kind==='output'||e.kind==='engineError').map(e=>e.text||e.message).join('\n');
const project='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks></PropertyGroup></Project>';
function fixture(source,xml=project){const dir=fs.mkdtempSync('D:\\VexflowIDE\\qa-language-');fs.writeFileSync(path.join(dir,'App.csproj'),xml);fs.writeFileSync(path.join(dir,'Program.cs'),source);return dir;}
function digest(dir){return crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'Program.cs'))).update(fs.readFileSync(path.join(dir,'App.csproj'))).digest('hex');}

test('preserves modern C# behavior for records, ref structs, ref returns, patterns, async aliases, callbacks and iterators',async()=>{
 const dir=fixture(`using AsyncAlias = System.Threading.Tasks.Task;
using System.Linq.Expressions;
using System.Runtime.CompilerServices;
var box = new Box<int>(4);
box.Value = 5;
ref var cell = ref box.Cell;
cell += 2;
var record = new Pet("Milo") with { Name = "Luna" };
var point = new Point(2,3);
var buffer = new Buffer(stackalloc int[2]); buffer.Set(9);
Func<int,int> callback = x => box.Add(x);
Expression<Func<Pet>> tree = () => new Pet("Expression");
Console.WriteLine(tree.Body.NodeType);
Console.WriteLine(tree.Compile()().Name);
Console.WriteLine($"{box.Value}:{callback(2)}:{record.Name}:{point.X}:{buffer.First()}");
Console.WriteLine(string.Join(",", Sequence()));
await foreach(var value in AsyncSequence()) Console.WriteLine("async:"+value);
await Delay(); await ValueDelay();
Console.WriteLine(Local(3));
Console.WriteLine(record is { Name: [ 'L', .. ] } ? "pattern" : "bad");
IFeature feature = new Feature();Console.WriteLine(feature.Read());
try { Throw(); } catch(Exception ex) when(ex.Message=="expected") { Console.WriteLine("caught"); }
Console.WriteLine("COMPAT:OK");
static int Local(int x) => x * 2;
static IEnumerable<int> Sequence() { yield return 1; yield return 2; }
static async IAsyncEnumerable<int> AsyncSequence() { await Task.Yield(); yield return 3; }
static async AsyncAlias Delay() => await Task.Delay(1);
static async ValueTask ValueDelay() => await Task.Delay(1);
static void Throw() => throw new Exception("expected");
public record Pet(string Name);
public readonly record struct Point(int X,int Y);
public ref struct Buffer(Span<int> data) { private Span<int> values=data; public void Set(int x)=>values[0]=x; public int First()=>values[0]; }
public class Box<T>(int initial) { private int value=initial; public int Value { get=>value; set=>this.value=value; } public ref int Cell=>ref value; public int Add(int x)=>value+x; }
public interface IFeature { int Read()=>42; }
public class Feature:IFeature { }
`);
 const before=digest(dir);const result=await run(['run',dir]);assert.equal(result.code,0,details(result));assert.equal(result.events.find(e=>e.kind==='complete')?.traceMode,'instrumented',details(result));
 assert.match(output(result),/New\r?\nExpression\r?\n7:9:Luna:2:9/);assert.match(output(result),/1,2/);assert.match(output(result),/async:3/);assert.match(output(result),/6\r?\npattern\r?\n42\r?\ncaught\r?\nCOMPAT:OK/);
 const map=result.events.find(e=>e.kind==='map');assert.ok(map.nodes.some(n=>n.kind==='struct'&&n.name==='Point'));assert.ok(result.events.some(e=>e.kind==='enter'&&map.nodes.find(n=>n.id===e.id)?.name==='Add(int)'));assert.ok(result.events.some(e=>e.kind==='warning'&&e.message.includes('yield')));assert.equal(digest(dir),before);
});

test('falls back to the original source when instrumentation cannot compile an older language version',async()=>{
 const xml=project.replace('<ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable>','<LangVersion>7.3</LangVersion>');
 const dir=fixture('using System; public class Program { public static void Main() { Console.WriteLine("LEGACY:OK"); } }',xml);const before=digest(dir);
 const result=await run(['run',dir]);assert.equal(result.code,0,details(result));assert.equal(result.events.find(e=>e.kind==='complete')?.traceMode,'untraced');assert.ok(result.events.some(e=>e.code==='VEXFLOW_TRACE_FALLBACK'));assert.match(output(result),/LEGACY:OK/);assert.equal(result.events.filter(e=>e.kind==='enter').length,0);assert.equal(digest(dir),before);
});

test('does not claim runtime success for invalid original source',async()=>{
 const dir=fixture('Console.WriteLine(unknownVariable);');const before=digest(dir);const result=await run(['run',dir]);assert.notEqual(result.code,0);assert.equal(result.events.find(e=>e.kind==='complete')?.reason,'build');assert.ok(result.events.some(e=>e.kind==='output'&&e.text.includes('CS0103')));assert.ok(!result.events.some(e=>e.kind==='phase'&&e.phase==='running'));assert.equal(digest(dir),before);
});

test('does not recursively copy run storage when it is inside the opened workspace',async()=>{
 const dir=fixture('Console.WriteLine("NESTED-STORAGE:OK");');const storage=path.join(dir,'LocalStorage');const prior=path.join(storage,'runs','prior');fs.mkdirSync(prior,{recursive:true});fs.writeFileSync(path.join(prior,'marker.txt'),'This previous run must not be copied');
 const before=digest(dir);const result=await run(['run',dir],storage);assert.equal(result.code,0,details(result));assert.match(output(result),/NESTED-STORAGE:OK/);const completed=result.events.find(e=>e.kind==='complete');assert.ok(completed?.isolatedWorkspace);assert.equal(fs.existsSync(path.join(completed.isolatedWorkspace,'LocalStorage','runs')),false);assert.equal(digest(dir),before);
});
