// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const http = require('node:http');
const engine = path.resolve(__dirname, '../engine-publish/Vexflow.Engine.dll');
const project = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks></PropertyGroup></Project>';
function fixture(source) {
  const dir = fs.mkdtempSync('D:\\VexflowIDE\\qa-payload-');
  fs.writeFileSync(path.join(dir, 'Payload.csproj'), project);
  fs.writeFileSync(path.join(dir, 'Program.cs'), source);
  return dir;
}
function run(dir) {
  return new Promise((resolve, reject) => {
    const process = cp.spawn('dotnet', [engine, 'run', dir], { windowsHide: true, env: { ...global.process.env, VEXFLOW_STORAGE_PATH: 'D:\\VexflowIDE' } });
    const events = []; let pending = '', stderr = '';
    const timeout = setTimeout(() => process.stdin.write('STOP\n'), 90000);
    process.stdout.setEncoding('utf8'); process.stdout.on('data', text => {
      pending += text; let pos;
      while ((pos = pending.indexOf('\n')) >= 0) { const line = pending.slice(0, pos).trim(); pending = pending.slice(pos + 1); if (line) events.push(JSON.parse(line)); }
    });
    process.stderr.on('data', text => stderr += text);
    process.on('error', reject); process.on('close', code => { clearTimeout(timeout); resolve({ code, events, stderr }); });
  });
}
const output = result => result.events.filter(e => e.kind === 'output' && e.append).map(e => e.text).join('');
const details = result => JSON.stringify(result.events.filter(e => ['output', 'engineError', 'warning', 'complete'].includes(e.kind))) + result.stderr;
function succeeded(result) { assert.equal(result.code, 0, details(result)); assert.equal(result.events.find(e => e.kind === 'complete')?.traceMode, 'instrumented', details(result)); }
function entry(result, name) {
  const map = result.events.find(e => e.kind === 'map');
  const node = map.nodes.find(n => n.name.startsWith(name + '(')); assert.ok(node, name);
  const event = result.events.find(e => e.kind === 'enter' && e.id === node.id); assert.ok(event, name); return event;
}
function checksum(dir) { return crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'Program.cs'))).update(fs.readFileSync(path.join(dir, 'Payload.csproj'))).digest('hex'); }

test('measures real buffers, item collections and bounded DTO fields without recording values or invoking getters', async () => {
  const dir = fixture(`var worker = new Worker(new byte[262144]);
worker.Small("PRIVATE_PAYLOAD_CONTENT");
worker.Text(new string('x', 2048));
worker.Car(new byte[4096]);
worker.Truck(new byte[262144]);
worker.Array(new int[20]);
worker.Matrix(new int[4,5]);
worker.List(Enumerable.Range(0, 16).ToList());
worker.Dictionary(Enumerable.Range(0, 256).ToDictionary(n => n));
var dto = new Cargo { Items = Enumerable.Range(0,300).ToList(), Child = new Child { Buffer = new byte[4096] } };
dto.Next = dto; worker.Deliver(dto);
Console.WriteLine("GETTERS:" + Cargo.GetterCalls);
Console.WriteLine("PAYLOAD:OK");
class Worker {
  public Worker(byte[] initial) { }
  public void Small(string value) { }
  public void Text(string value) { }
  public void Car(byte[] value) { }
  public void Truck(byte[] value) { }
  public void Array(int[] value) { }
  public void Matrix(int[,] value) { }
  public void List(List<int> value) { }
  public void Dictionary(Dictionary<int,int> value) { }
  public void Deliver(Cargo value) { }
}
class Cargo {
  public static int GetterCalls;
  public List<int>? Items { get; set; }
  public Child? Child;
  public Cargo? Next;
  public string Dangerous { get { GetterCalls++; throw new Exception("GETTER MUST NOT RUN"); } }
  public override bool Equals(object? other) => throw new Exception("EQUALITY MUST NOT RUN");
  public override int GetHashCode() => throw new Exception("HASH MUST NOT RUN");
}
class Child { public byte[]? Buffer; }
`);
  const before = checksum(dir), result = await run(dir); succeeded(result);
  assert.match(output(result), /GETTERS:0/); assert.match(output(result), /PAYLOAD:OK/);
  const small = entry(result, 'Small').payload; assert.equal(small.bytes, 'PRIVATE_PAYLOAD_CONTENT'.length * 2); assert.equal(small.byteBasis, 'utf16-estimate');
  assert.equal(entry(result, 'Text').payload.bytes, 4096);
  for (const [name, bytes] of [['Car', 4096], ['Truck', 262144], ['Worker', 262144]]) {
    const payload = entry(result, name).payload; assert.equal(payload.bytes, bytes); assert.equal(payload.items, null); assert.equal(payload.byteBasis, 'exact');
  }
  for (const [name, items] of [['Array', 20], ['Matrix', 20], ['List', 16], ['Dictionary', 256]]) {
    const payload = entry(result, name).payload; assert.equal(payload.bytes, null); assert.equal(payload.items, items); assert.equal(payload.known, true);
  }
  const dto = entry(result, 'Deliver').payload;
  assert.equal(dto.basis, 'dto-fields'); assert.equal(dto.items, 300); assert.equal(dto.bytes, 4096); assert.equal(dto.partial, true); assert.equal(dto.byteBasis, 'exact');
  const telemetry = result.events.filter(e => ['enter', 'exit', 'create', 'externalEnter', 'externalExit'].includes(e.kind));
  assert.ok(!JSON.stringify(telemetry).includes('PRIVATE_PAYLOAD_CONTENT'));
  assert.ok(!JSON.stringify(telemetry.map(e => e.payload)).includes('Dangerous'));
  assert.equal(checksum(dir), before);
});

test('leaves argument evaluation, ref/out/pointer/ref-like parameters and generic calls intact', async () => {
  const dir = fixture(`using System.Runtime.CompilerServices;
var sink = new Sink(); sink.Receive(Make()); sink.Receive(Make());
byte[] value = new byte[3]; string text = "safe";
unsafe { int local = 3; Skip(&local, stackalloc int[2], out var produced, ref value, in text); Console.WriteLine("OUT:" + produced.Length); }
Generic<Span<int>>(stackalloc int[2]);
sink["index"] = new byte[4096];
Local(new byte[5000]);
Console.WriteLine("CALLS:" + Counter.Calls);
static byte[] Make() { Counter.Calls++; return new byte[4096]; }
static unsafe void Skip(int* pointer, Span<int> span, out byte[] produced, ref byte[] reference, in string text) { produced = new byte[4]; }
static void Generic<T>(T value) where T : allows ref struct { }
static void Local(byte[] value) { }
class Sink { public void Receive(byte[] value) { } public byte[] this[string key] { set { } } }
class Counter { public static int Calls; }
`);
  const result = await run(dir); succeeded(result); assert.match(output(result), /OUT:4/); assert.match(output(result), /CALLS:2/);
  assert.equal(entry(result, 'Receive').payload.bytes, 4096);
  assert.equal(entry(result, 'Local').payload.bytes, 5000);
  assert.equal(entry(result, 'Skip').payload, undefined); assert.equal(entry(result, 'Generic').payload, undefined);
  const map = result.events.find(e => e.kind === 'map');
  const setter = map.nodes.find(n => n.name === 'set this[]'); assert.ok(setter);
  const setEvent = result.events.find(e => e.kind === 'enter' && e.id === setter.id); assert.equal(setEvent.payload.bytes, 4106);
});

test('never counts arbitrary collection getters, lazy enumerators, stream properties or inherited List getters', async () => {
  const dir = fixture(`using System.Collections;
var probe = new Probe(); Visit(probe); Visit((IEnumerable<int>)probe); Visit(new DerivedList()); Visit(new StreamProbe());
Console.WriteLine("PROBES:" + Probe.Touches);
static void Visit(object value) { }
class Probe : ICollection<int> {
 public static int Touches;
 public int Count { get { Touches++; throw new Exception("Count"); } }
 public bool IsReadOnly => true;
 public IEnumerator<int> GetEnumerator() { Touches++; throw new Exception("Enumeration"); }
 IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
 public void Add(int value) => throw new Exception(); public void Clear() => throw new Exception(); public bool Contains(int value) => throw new Exception();
 public void CopyTo(int[] values,int index) => throw new Exception(); public bool Remove(int value) => throw new Exception();
}
class DerivedList : List<int> { public new int Count { get { Probe.Touches++; throw new Exception("Derived count"); } } }
class StreamProbe : MemoryStream { public override long Length { get { Probe.Touches++; throw new Exception("Stream length"); } } }
`);
  const result = await run(dir); succeeded(result); assert.match(output(result), /PROBES:0/);
  const map = result.events.find(e => e.kind === 'map'), id = map.nodes.find(n => n.name === 'Visit()').id;
  const visits = result.events.filter(e => e.kind === 'enter' && e.id === id); assert.equal(visits.length, 4);
  assert.ok(visits.every(e => e.payload?.known === false && e.payload.partial && e.payload.bytes === null && e.payload.items === null));
});

test('bounds DTO traversal and handles nullable arguments with compiler warnings treated as errors', async () => {
  const dir = fixture(`Visit(null);
var root = new Node { Buffer = new byte[4096], Next = new Node { Buffer = new byte[8192], Next = new Node { Buffer = new byte[262144] } } };
Visit(root);
Console.WriteLine("BOUNDED:OK");
static void Visit(Node? value) { }
class Node { public byte[]? Buffer; public Node? Next; }
`);
  fs.writeFileSync(path.join(dir, 'Payload.csproj'), project.replace('</PropertyGroup>', '<TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup>'));
  const result = await run(dir); succeeded(result); assert.match(output(result), /BOUNDED:OK/);
  const map = result.events.find(e => e.kind === 'map'), id = map.nodes.find(n => n.name === 'Visit()').id;
  const visits = result.events.filter(e => e.kind === 'enter' && e.id === id);
  assert.equal(visits.length, 2); assert.equal(visits[0].payload.basis, 'empty'); assert.equal(visits[0].payload.known, true);
  assert.equal(visits[1].payload.bytes, 12288); assert.equal(visits[1].payload.partial, true);
});

test('measures only successful materialized HTTP result buffers while preserving failure behavior and request privacy', async () => {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/fail')) { res.statusCode = 500; res.end('failure'); }
    else if (req.url.startsWith('/bytes')) res.end(Buffer.alloc(262144, 65));
    else res.end('HTTP-OK');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    const dir = fixture(`using var client = new System.Net.Http.HttpClient();
var bytes = await client.GetByteArrayAsync("${url}/bytes?secret=PRIVATE_URL");
var text = await client.GetStringAsync("${url}/text");
try { await client.GetStringAsync("${url}/fail"); } catch (System.Net.Http.HttpRequestException) { Console.WriteLine("FAIL:CAUGHT"); }
Console.WriteLine("HTTP:" + bytes.Length + ":" + text);
`);
    const result = await run(dir); succeeded(result); assert.match(output(result), /HTTP:262144:HTTP-OK/); assert.match(output(result), /FAIL:CAUGHT/);
    const external = result.events.filter(e => e.kind.startsWith('external'));
    assert.equal(external.filter(e => e.kind === 'externalEnter').length, 3);
    assert.ok(external.filter(e => e.kind === 'externalEnter').every(e => e.payload === undefined));
    const returned = external.find(e => e.kind === 'externalExit' && e.operation === 'GetByteArrayAsync');
    assert.equal(returned.payload.bytes, 262144); assert.equal(returned.payload.items, null); assert.equal(returned.payload.byteBasis, 'exact');
    assert.equal(external.find(e => e.kind === 'externalExit' && e.operation === 'GetStringAsync').payload.bytes, 14);
    assert.equal(external.filter(e => e.kind === 'externalException').length, 1);
    assert.ok(!JSON.stringify(external).includes('PRIVATE_URL')); assert.ok(!JSON.stringify(external).includes('HTTP-OK'));
  } finally { await new Promise(resolve => server.close(resolve)); }
});
