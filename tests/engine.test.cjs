// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const cp=require('node:child_process');const crypto=require('node:crypto');
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
function exec(args,onEvent,environment={}){return new Promise((resolve,reject)=>{const p=cp.spawn('dotnet',[engine,...args],{windowsHide:true,env:{...process.env,VEXFLOW_STORAGE_PATH:'D:\\VexflowIDE',...environment}});let buffer='',stderr='';const events=[];p.stdout.setEncoding('utf8');p.stdout.on('data',s=>{buffer+=s;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);if(line){const e=JSON.parse(line);events.push(e);onEvent?.(e,p);}}});p.stderr.on('data',s=>stderr+=s);p.on('error',reject);p.on('close',code=>resolve({events,code,stderr}));});}
const runtimeOutput=result=>result.events.filter(e=>e.kind==='output'&&e.append).map(e=>e.text).join('');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'vexflow-qa-'));
const project='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><DefineConstants>$(DefineConstants);VEXFLOW_TEST</DefineConstants></PropertyGroup></Project>';
fs.writeFileSync(path.join(fixture,'Test.csproj'),project);
fs.writeFileSync(path.join(fixture,'Program.cs'),`var gato = new Gato();
Gato outro = new();
gato.Miar();
try { gato.Falhar(); } catch (InvalidOperationException) { Console.WriteLine("caught"); }
await gato.DormirAsync();
Console.WriteLine(gato.Numero + ":" + gato.Somar(2));
Console.WriteLine(string.Join(",", gato.Iterador()));
#if VEXFLOW_TEST
gato.Condicional();
#endif
Console.WriteLine("RESULT:ok");
`);
fs.writeFileSync(path.join(fixture,'Gato.cs'),`public class Gato
{
    public Gato() { }
    public int Numero => 7;
    public int Somar(int n) => n + Numero;
    public void Miar() => Console.WriteLine("miau");
    public void Falhar() { throw new InvalidOperationException("erro do gato"); }
    public async Task DormirAsync() { await Task.Delay(50); Acordar(); }
    private void Acordar() { Console.WriteLine("awake"); }
    public IEnumerable<int> Iterador() { yield return 1; yield return 2; }
#if VEXFLOW_TEST
    public void Condicional() { Console.WriteLine("defined"); }
#endif
}
`);
const checksum=()=>crypto.createHash('sha256').update(fs.readFileSync(path.join(fixture,'Program.cs'))).update(fs.readFileSync(path.join(fixture,'Gato.cs'))).update(fs.readFileSync(path.join(fixture,'Test.csproj'))).digest('hex');
test('observes HTTP departure, return and failure without replacing the task or logging request data',async()=>{
 const server=require('node:http').createServer((req,res)=>{res.statusCode=req.url.startsWith('/fail')?500:200;res.end('LOCAL-OK');});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const dir=fs.mkdtempSync('D:\\VexflowIDE\\qa-http-');fs.writeFileSync(path.join(dir,'Http.csproj'),project);
 const url='http://127.0.0.1:'+server.address().port;fs.writeFileSync(path.join(dir,'Program.cs'),`using System.Net.Http;\nusing var client=new HttpClient();\nConsole.WriteLine(await client.GetStringAsync("${url}/ok?secret=DO_NOT_CAPTURE"));\ntry { await client.GetStringAsync("${url}/fail"); } catch(HttpRequestException) { Console.WriteLine("HTTP-CAUGHT"); }`);
 const run=await exec(['run',dir]);assert.equal(run.code,0,run.events.filter(e=>e.kind==='output').map(e=>e.text).join('\n'));const calls=run.events.filter(e=>e.kind.startsWith('external'));assert.equal(calls.filter(e=>e.kind==='externalEnter').length,2);assert.equal(calls.filter(e=>e.kind==='externalExit').length,1);assert.equal(calls.filter(e=>e.kind==='externalException').length,1);assert.ok(calls.every(e=>e.service==='System.Net.Http.HttpClient'&&e.operation==='GetStringAsync'));assert.ok(!JSON.stringify(calls).includes('DO_NOT_CAPTURE'));assert.ok(runtimeOutput(run).includes('LOCAL-OK'));assert.ok(runtimeOutput(run).includes('HTTP-CAUGHT'));const map=run.events.find(e=>e.kind==='map');assert.ok(calls.every(e=>map.nodes.some(n=>n.id===e.id)));
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('syntax-only indexing reads the source without evaluating the project build configuration',async()=>{
 const before=checksum();const scan=await exec(['scan',fixture,'--syntax-only']);assert.equal(scan.code,0,scan.stderr);const map=scan.events.find(e=>e.kind==='map');assert.equal(map.analysis,'syntax-only');assert.equal(map.files.filter(f=>f.fileType==='csharp').length,2);assert.ok(map.nodes.some(n=>n.name==='Miar()'));assert.ok(!map.nodes.some(n=>n.name==='Condicional()'));assert.equal(checksum(),before);
});
test('maps actual C# symbols and captures real creation, async calls and exception paths without changing sources',async()=>{
 const before=checksum();const scan=await exec(['scan',fixture]);assert.equal(scan.code,0,scan.stderr);const map=scan.events.find(e=>e.kind==='map');assert.ok(map);assert.equal(map.files.filter(f=>f.fileType==='csharp').length,2);assert.ok(map.nodes.some(n=>n.name==='Condicional()'));assert.ok(map.edges.some(e=>e.kind==='instantiates'));assert.ok(map.files.every(f=>typeof f.source==='string'));
 const run=await exec(['run',fixture]);assert.equal(run.code,0,run.events.filter(e=>e.kind==='output').map(e=>e.text).join('\n'));
 const captured=run.events.find(e=>e.kind==='map');assert.ok(captured);assert.equal(captured.root,fixture);assert.equal(captured.name,path.basename(fixture));assert.deepEqual(captured.files.map(f=>f.source),map.files.map(f=>f.source));
 const trace=run.events.filter(e=>['enter','exit','exception','create'].includes(e.kind));const ids=new Set(map.nodes.map(n=>n.id));assert.ok(trace.length>20);assert.ok(trace.every(e=>ids.has(e.id)),JSON.stringify(trace.filter(e=>!ids.has(e.id))));
 const created=trace.filter(e=>e.kind==='create');assert.equal(created.length,2);assert.ok(created.every(e=>e.objectId>0));assert.notEqual(created[0].objectId,created[1].objectId);
 const meow=trace.find(e=>e.kind==='enter'&&map.nodes.find(n=>n.id===e.id)?.name==='Miar()');assert.equal(meow.objectId,created[0].objectId);
 const failure=trace.find(e=>e.kind==='exception'&&e.message==='erro do gato');assert.ok(failure);assert.equal(path.resolve(failure.sourceFile),path.join(fixture,'Gato.cs'));assert.equal(failure.sourceLine,7);assert.ok(failure.sourceColumn>0);assert.equal(failure.objectId,created[0].objectId);assert.ok(failure.stack.length>=2);assert.equal(map.nodes.find(n=>n.id===failure.id).name,'Falhar()');
 assert.ok(runtimeOutput(run).includes('RESULT:ok'));assert.ok(runtimeOutput(run).includes('7:9'));assert.ok(runtimeOutput(run).includes('defined'));assert.ok(run.events.some(e=>e.kind==='warning'&&e.message.includes('yield')));
 assert.equal(checksum(),before);assert.equal(fs.existsSync(path.join(fixture,'VexflowTraceRuntime.g.cs')),false);
});
test('queues early input until the actual C# application starts',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vexflow-input-'));fs.writeFileSync(path.join(dir,'Input.csproj'),project);fs.writeFileSync(path.join(dir,'Program.cs'),'Console.WriteLine("INPUT:" + Console.ReadLine());');
 const result=await exec(['run',dir],(e,p)=>{if(e.kind==='phase'&&e.phase==='prepare')p.stdin.write('INPUT:teste-cidade\n');});assert.equal(result.code,0);assert.ok(runtimeOutput(result).includes('INPUT:teste-cidade'));
});
test('stops the real C# child process and completes promptly',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vexflow-stop-'));fs.writeFileSync(path.join(dir,'Stop.csproj'),project);fs.writeFileSync(path.join(dir,'Program.cs'),'await Task.Delay(60000);');
 let stoppedAt;const result=await exec(['run',dir],(e,p)=>{if(e.kind==='phase'&&e.phase==='running')setTimeout(()=>{stoppedAt=Date.now();p.stdin.write('STOP\n');},200);});assert.ok(stoppedAt);assert.ok(Date.now()-stoppedAt<5000,'The child must exit within five seconds after STOP, independent of build duration');assert.ok(result.events.some(e=>e.kind==='complete'));assert.notEqual(result.code,0);
});
test('tracks calls across projects with the same object identity and caller path',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vexflow-solution-'));const app=path.join(dir,'App'),lib=path.join(dir,'Cats');fs.mkdirSync(app);fs.mkdirSync(lib);
 fs.writeFileSync(path.join(lib,'Cats.csproj'),project.replace('<OutputType>Exe</OutputType>',''));
 fs.writeFileSync(path.join(lib,'Gato.cs'),'public class Gato { public Gato() {} public async Task MiarAsync() { await Task.Delay(20); Console.WriteLine("miau-lib"); } public void Falhar() { throw new InvalidOperationException("erro-lib"); } }');
 fs.writeFileSync(path.join(app,'App.csproj'),project.replace('</Project>','<ItemGroup><ProjectReference Include="../Cats/Cats.csproj" /></ItemGroup></Project>'));
 fs.writeFileSync(path.join(app,'Program.cs'),'var gato = new Gato(); await gato.MiarAsync(); try { gato.Falhar(); } catch (InvalidOperationException) { Console.WriteLine("caught-lib"); }');
 const scanned=await exec(['scan',dir]);const map=scanned.events.find(e=>e.kind==='map');assert.ok(map);
 const run=await exec(['run',dir,'App/App.csproj']);assert.equal(run.code,0,run.events.filter(e=>e.kind==='output').map(e=>e.text).join('\n'));
 const trace=run.events.filter(e=>['enter','exit','create','exception'].includes(e.kind));assert.ok(trace.every(e=>map.nodes.some(n=>n.id===e.id)));
 const created=trace.find(e=>e.kind==='create');assert.ok(created?.objectId>0);
 const meow=trace.find(e=>e.kind==='enter'&&map.nodes.find(n=>n.id===e.id)?.name==='MiarAsync()');assert.equal(meow.objectId,created.objectId);assert.ok(meow.stack.length>=2);
 const fail=trace.find(e=>e.kind==='exception'&&e.message==='erro-lib');assert.equal(fail.objectId,created.objectId);assert.equal(map.nodes.find(n=>n.id===fail.stack[0]).file,'App/Program.cs');assert.ok(runtimeOutput(run).includes('caught-lib'));
});

test('streams prompts before input and records each consumed line, including empty input, with implicit usings',async()=>{
 const dir=fs.mkdtempSync('D:\\VexflowIDE\\qa-console-');fs.writeFileSync(path.join(dir,'Console.csproj'),project);
 fs.writeFileSync(path.join(dir,'Program.cs'),'for(int i=0;i<4;i++){Console.Write("Digite: ");var line=Console.ReadLine();Console.WriteLine("Recebido:"+line);}');
 const lines=['primeiro','','TERCEIRO_PRIVADO','fim'];let sent=0,timeout;
 const result=await exec(['run',dir],(e,p)=>{if(e.kind==='phase'&&e.phase==='running')timeout=setTimeout(()=>p.stdin.write('STOP\n'),12000);if(e.kind==='output'&&e.append&&e.text.includes('Digite: ')&&sent<lines.length)p.stdin.write('INPUT:'+lines[sent++]+'\n');});clearTimeout(timeout);
 assert.equal(result.code,0,JSON.stringify(result.events.filter(e=>e.kind==='engineError')));assert.equal(sent,4);assert.ok(runtimeOutput(result).includes('Recebido:TERCEIRO_PRIVADO'));
 const inputs=result.events.filter(e=>e.kind==='input');assert.equal(inputs.length,4);assert.ok(!JSON.stringify(inputs).includes('PRIVADO'));const map=result.events.find(e=>e.kind==='map');assert.ok(inputs.every(e=>map.nodes.some(n=>n.id===e.id)));
});

test('normalizes forward-slash run storage before indexing the instrumented project',async()=>{const dir=fs.mkdtempSync('D:/VexflowIDE/qa-path-normalize-');fs.writeFileSync(dir+'/App.csproj',project);fs.writeFileSync(dir+'/Program.cs','Console.WriteLine("NORMALIZED-PATH-OK");');const result=await exec(['run',dir],null,{VEXFLOW_STORAGE_PATH:'D:/VexflowIDE'});assert.equal(result.code,0,JSON.stringify(result.events));assert.match(runtimeOutput(result),/NORMALIZED-PATH-OK/);});
