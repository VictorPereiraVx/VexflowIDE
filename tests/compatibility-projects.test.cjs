// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const net = require('node:net');
const crypto = require('node:crypto');

const engine = path.resolve(__dirname, '../engine-publish/Vexflow.Engine.dll');
const root = fs.mkdtempSync('D:\\VexflowIDE\\qa-compat-projects-');
const sdkProject = (properties = '', items = '', sdk = 'Microsoft.NET.Sdk') => `<Project Sdk="${sdk}"><PropertyGroup><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable>${properties}</PropertyGroup>${items}</Project>`;
function fixture(name, files) {
  const dir = path.join(root, name);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content);
  }
  return { dir, digest: () => crypto.createHash('sha256').update(Object.keys(files).sort().map(name => name + '\n' + fs.readFileSync(path.join(dir, name))).join('\n')).digest('hex') };
}
function invoke(args, onEvent) {
  return new Promise((resolve, reject) => {
    const process = cp.spawn('dotnet', [engine, ...args], { windowsHide: true, env: { ...global.process.env, VEXFLOW_STORAGE_PATH: 'D:\\VexflowIDE', DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
    const events = []; let pending = '', stderr = '', timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; process.stdin.write('STOP\n'); }, 120000);
    process.stdout.setEncoding('utf8'); process.stderr.setEncoding('utf8');
    process.stdout.on('data', chunk => {
      pending += chunk; let newline;
      while ((newline = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, newline).trim(); pending = pending.slice(newline + 1);
        if (!line) continue;
        try { const event = JSON.parse(line); events.push(event); onEvent?.(event, process); }
        catch (error) { clearTimeout(timeout); process.stdin.write('STOP\n'); reject(error); }
      }
    });
    process.stderr.on('data', text => { stderr += text; });
    process.on('error', error => { clearTimeout(timeout); reject(error); });
    process.on('close', code => { clearTimeout(timeout); resolve({ events, code, stderr, timedOut }); });
  });
}
const output = result => result.events.filter(e => e.kind === 'output' && e.append).map(e => e.text).join('');
const details = result => JSON.stringify(result.events.filter(e => ['output', 'engineError', 'warning', 'complete'].includes(e.kind))) + result.stderr;
const mapOf = result => { assert.equal(result.code, 0, details(result)); return result.events.find(e => e.kind === 'map'); };
const assertSuccess = result => { assert.equal(result.timedOut, false, details(result)); assert.equal(result.code, 0, details(result)); };
function build(project) {
  return new Promise((resolve, reject) => cp.execFile('dotnet', ['build', project, '--nologo', '--configuration', 'Debug'], { windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) reject(new Error(stdout + '\n' + stderr)); else resolve(stdout);
  }));
}
async function freePort() {
  const server = net.createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}

test('renders a real Blazor SSR component and traces its C# service without rewriting Razor',async()=>{
 const port=await freePort(),f=fixture('blazor-ssr',{
  'Blazor.csproj':sdkProject('','','Microsoft.NET.Sdk.Web'),
  'Program.cs':`var builder=WebApplication.CreateBuilder(args); builder.Services.AddRazorComponents(); builder.Services.AddScoped<Greeting>(); var app=builder.Build(); app.UseAntiforgery(); app.MapRazorComponents<Blazor.App>(); app.MapGet("/stop",()=>{app.Lifetime.StopApplication();return "stopped";}); app.Lifetime.ApplicationStarted.Register(()=>Console.WriteLine("BLAZOR-READY")); app.Run("http://127.0.0.1:${port}");`,
  'App.razor':'@page "/"\n@inject Greeting Service\n<html><body><h1>@Service.RenderGreeting()</h1></body></html>',
  'Greeting.cs':'public sealed class Greeting { public string RenderGreeting() => "BLAZOR-SSR-OK"; }'
 });const digest=f.digest();let request;
 const result=await invoke(['run',f.dir],(event,process)=>{if(!request&&event.kind==='output'&&event.append&&event.text.includes('BLAZOR-READY')){request=(async()=>{try{const response=await fetch(`http://127.0.0.1:${port}/`,{signal:AbortSignal.timeout(10000)});assert.equal(response.status,200);assert.match(await response.text(),/BLAZOR-SSR-OK/);await fetch(`http://127.0.0.1:${port}/stop`);}catch(e){process.stdin.write('STOP\n');throw e;}})();request.catch(()=>{});}});
 await request;assert.ok(request,details(result));assertSuccess(result);assert.equal(f.digest(),digest);const map=result.events.find(e=>e.kind==='map');assert.ok(map.files.some(f=>f.path==='App.razor'));const method=map.nodes.find(n=>n.name==='RenderGreeting()');assert.ok(result.events.some(e=>e.kind==='enter'&&e.id===method.id));
});

test('recognizes inherited OutputType and runs the selected executable without rewriting original project files', async () => {
  const f = fixture('inherited', {
    'Directory.Build.props': '<Project><PropertyGroup><OutputType>Exe</OutputType></PropertyGroup></Project>',
    'App/App.csproj': sdkProject(),
    'App/Program.cs': 'Console.WriteLine("INHERITED-OK");'
  });
  const digest = f.digest(); const map = mapOf(await invoke(['scan', f.dir]));
  assert.equal(map.projects.find(p => p.path === 'App/App.csproj').executable, true);
  const result = await invoke(['run', f.dir]); assertSuccess(result); assert.match(output(result), /INHERITED-OK/); assert.equal(f.digest(), digest);
});

test('selects a concrete installed framework for a multi-target executable', async () => {
  const f = fixture('multi-target', {
    'Multi.csproj': sdkProject('<OutputType>Exe</OutputType>').replace('<TargetFramework>net10.0</TargetFramework>', '<TargetFrameworks>net9.0;net10.0</TargetFrameworks>'),
    'Program.cs': '#if NET10_0\nConsole.WriteLine("FRAMEWORK-10");\n#else\nConsole.WriteLine("FRAMEWORK-9");\n#endif\nConsole.WriteLine("MULTI-OK");'
  });
  const digest = f.digest(); const result = await invoke(['run', f.dir]); assertSuccess(result);
  assert.match(output(result), /MULTI-OK/); assert.match(output(result), /FRAMEWORK-(9|10)/); assert.equal(f.digest(), digest);
  const map = result.events.find(e => e.kind === 'map'); assert.ok(map?.nodes.some(n => n.name === 'Main · top-level'));
  assert.ok(result.events.some(e => e.kind === 'enter'), details(result));
});

test('instruments only the selected project reference closure, leaving an unrelated invalid project irrelevant', async () => {
  const f = fixture('reference-closure', {
    'App/App.csproj': sdkProject('<OutputType>Exe</OutputType>', '<ItemGroup><ProjectReference Include="../Library/Library.csproj" /></ItemGroup>'),
    'App/Program.cs': 'Console.WriteLine(new Shared().Message());',
    'Library/Library.csproj': sdkProject(),
    'Library/Shared.cs': 'public class Shared { public string Message() => "REFERENCE-CLOSURE-OK"; }',
    'Unrelated/Broken.csproj': '<Project><PropertyGroup>This is intentionally invalid XML',
    'Unrelated/Broken.cs': 'public class StillMapped { public int Value => 1; }'
  });
  const digest = f.digest(); const scan = mapOf(await invoke(['scan', f.dir])); assert.equal(scan.files.filter(f=>f.fileType==='csharp').length, 3);
  const result = await invoke(['run', f.dir, 'App/App.csproj']); assertSuccess(result); assert.match(output(result), /REFERENCE-CLOSURE-OK/);
  const map = result.events.find(e => e.kind === 'map');
  assert.ok(result.events.some(e => e.kind === 'enter' && map.nodes.some(n => n.id === e.id && n.name === 'Message()')));
  assert.equal(f.digest(), digest);
});

test('maps library APIs, records, interfaces, generics and nested folders without requiring an executable', async () => {
  const f = fixture('library', {
    'Library.csproj': sdkProject(),
    'Contracts/IRepository.cs': 'namespace Api; public interface IRepository<T> { T Find(int id); }',
    'Models/Item.cs': 'namespace Api; public record Item(int Id, string Name); public readonly record struct Key(int Id);',
    'Services/Repository.cs': 'namespace Api; public sealed class Repository : IRepository<Item> { public Item Find(int id) => new(id, "sample"); }'
  });
  const digest = f.digest(); await build(path.join(f.dir, 'Library.csproj'));
  const map = mapOf(await invoke(['scan', f.dir])); assert.equal(map.projects[0].executable, false); assert.equal(map.files.filter(f=>f.fileType==='csharp').length, 3);
  for (const name of ['IRepository', 'Item', 'Key', 'Repository', 'Find(int)']) assert.ok(map.nodes.some(n => n.name === name), name);
  assert.ok(map.files.every(file => !/(^|\/)(bin|obj)\//.test(file.path))); assert.equal(f.digest(), digest);
});

test('maps standalone Unity, MAUI and Blazor C# source without requiring those platforms to be installed', async () => {
  const f = fixture('platform-source', {
    'Game/Player.cs': 'using UnityEngine; public sealed class Player : MonoBehaviour { void Update() { transform.position += Vector3.forward; } }',
    'Mobile/HomePage.cs': 'using Microsoft.Maui.Controls; namespace Mobile; public class HomePage : ContentPage { public HomePage() { Content = new Button { Text = "Open" }; } }',
    'Web/Counter.razor.cs': 'using Microsoft.AspNetCore.Components; namespace Web; public partial class Counter : ComponentBase { private int count; void Increment() { count++; } }'
  });
  const digest = f.digest(); const map = mapOf(await invoke(['scan', f.dir, '--syntax-only']));
  assert.equal(map.analysis, 'syntax-only'); assert.equal(map.projects.length, 0); assert.equal(map.files.filter(f=>f.fileType==='csharp').length, 3);
  for (const name of ['Player', 'Update()', 'HomePage', 'HomePage()', 'Counter', 'Increment()']) assert.ok(map.nodes.some(n => n.name === name), name);
  assert.equal(f.digest(), digest);
});

test('maps and runs a disposable WinForms window with a real button event and traced handler', async () => {
  const f = fixture('winforms', {
    'Forms.csproj': sdkProject('<OutputType>WinExe</OutputType><UseWindowsForms>true</UseWindowsForms>').replace('net10.0</TargetFramework>', 'net10.0-windows</TargetFramework>'),
    'Program.cs': 'using System.Windows.Forms; internal static class Program { [STAThread] static void Main() { ApplicationConfiguration.Initialize(); Application.Run(new MainForm()); } }',
    'MainForm.cs': 'using System.Windows.Forms; public sealed class MainForm : Form { private readonly Button button = new(); public MainForm() { Text = "Vexflow disposable WinForms verification"; button.Text = "Verify event"; button.Click += Clicked; Controls.Add(button); } protected override void OnShown(EventArgs e) { base.OnShown(e); BeginInvoke(new Action(() => button.PerformClick())); } private void Clicked(object? sender, EventArgs e) { Console.WriteLine("WINFORMS-CLICK-OK"); BeginInvoke(new Action(Close)); } }'
  });
  const digest = f.digest(); await build(path.join(f.dir, 'Forms.csproj'));
  const map = mapOf(await invoke(['scan', f.dir])); assert.equal(map.files.filter(f=>f.fileType==='csharp').length, 2); assert.equal(map.projects[0].executable, true);
  const handler = map.nodes.find(n => n.name === 'Clicked(object?, EventArgs)'); assert.ok(handler); assert.ok(map.nodes.some(n => n.name === 'MainForm()'));
  const result = await invoke(['run', f.dir]); assertSuccess(result); assert.match(output(result), /WINFORMS-CLICK-OK/);
  assert.ok(result.events.some(e => e.kind === 'enter' && e.id === handler.id), details(result));
  assert.ok(result.events.some(e => e.kind === 'exit' && e.id === handler.id), details(result)); assert.equal(f.digest(), digest);
});

test('maps and runs a disposable WPF window with a real routed button event and traced handler', async () => {
  const f = fixture('wpf', {
    'Wpf.csproj': sdkProject('<OutputType>WinExe</OutputType><UseWPF>true</UseWPF>').replace('net10.0</TargetFramework>', 'net10.0-windows</TargetFramework>'),
    'App.xaml': '<Application x:Class="Desktop.App" xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" StartupUri="MainWindow.xaml" />',
    'App.xaml.cs': 'namespace Desktop; public partial class App : System.Windows.Application { }',
    'MainWindow.xaml': '<Window x:Class="Desktop.MainWindow" xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" Title="Vexflow disposable WPF verification" Width="320" Height="180"><Button x:Name="ActionButton" Click="Clicked">Verify event</Button></Window>',
    'MainWindow.xaml.cs': 'namespace Desktop; public partial class MainWindow : System.Windows.Window { public MainWindow() { InitializeComponent(); Loaded += Ready; } private void Ready(object sender, System.Windows.RoutedEventArgs e) { Dispatcher.BeginInvoke(new Action(() => ActionButton.RaiseEvent(new System.Windows.RoutedEventArgs(System.Windows.Controls.Button.ClickEvent)))); } private void Clicked(object sender, System.Windows.RoutedEventArgs e) { Console.WriteLine("WPF-CLICK-OK"); Dispatcher.BeginInvoke(new Action(Close)); } }'
  });
  const digest = f.digest(); await build(path.join(f.dir, 'Wpf.csproj'));
  const map = mapOf(await invoke(['scan', f.dir])); assert.equal(map.files.filter(f=>f.fileType==='csharp').length, 2); assert.equal(map.projects[0].executable, true);
  assert.ok(map.nodes.some(n => n.name === 'MainWindow()')); const handler = map.nodes.find(n => n.name.startsWith('Clicked(')); assert.ok(handler);
  const result = await invoke(['run', f.dir]); assertSuccess(result); assert.match(output(result), /WPF-CLICK-OK/);
  assert.ok(result.events.some(e => e.kind === 'enter' && e.id === handler.id), details(result));
  assert.ok(result.events.some(e => e.kind === 'exit' && e.id === handler.id), details(result)); assert.equal(f.digest(), digest);
});

test('runs an ASP.NET minimal API and records a real method invoked by an HTTP request', async () => {
  const port = await freePort();
  const f = fixture('aspnet', {
    'Api.csproj': sdkProject('', '', 'Microsoft.NET.Sdk.Web'),
    'Program.cs': `var builder = WebApplication.CreateBuilder(args);\nvar app = builder.Build();\nvar service = new Greeting();\napp.MapGet("/ping", service.Ping);\napp.MapGet("/stop", () => { app.Lifetime.StopApplication(); return "stopped"; });\napp.Lifetime.ApplicationStarted.Register(() => Console.WriteLine("SERVER-READY"));\napp.Run("http://127.0.0.1:${port}");`,
    'Greeting.cs': 'public sealed class Greeting { public string Ping() => "ASP-NET-OK"; }'
  });
  const digest = f.digest(); let request, started = false;
  const result = await invoke(['run', f.dir], (event, process) => {
    if (!started && event.kind === 'output' && event.append && event.text.includes('SERVER-READY')) {
      started = true;
      request = (async () => {
        try {
          const response = await fetch(`http://127.0.0.1:${port}/ping`, { signal: AbortSignal.timeout(10000) });
          assert.equal(response.status, 200); assert.equal(await response.text(), 'ASP-NET-OK');
          await fetch(`http://127.0.0.1:${port}/stop`, { signal: AbortSignal.timeout(10000) });
        } catch (error) { process.stdin.write('STOP\n'); throw error; }
      })();
      // Report a request rejection after process cleanup, avoiding an unhandled rejection.
      request.catch(() => {});
    }
  });
  await request; assertSuccess(result); assert.equal(started, true, details(result)); assert.equal(f.digest(), digest);
  const map = result.events.find(e => e.kind === 'map'); assert.equal(map.projects[0].executable, true);
  const method = map.nodes.find(n => n.name === 'Ping()'); assert.ok(method);
  assert.ok(result.events.some(e => e.kind === 'enter' && e.id === method.id)); assert.ok(result.events.some(e => e.kind === 'exit' && e.id === method.id));
});
