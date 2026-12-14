// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),esbuild=require('esbuild');
const bundled=esbuild.buildSync({entryPoints:[path.resolve(__dirname,'../src/city-layout.js')],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
const loaded={exports:{}};new Function('exports','module',bundled)(loaded.exports,loaded);
const {dimensions,cityLayout,streetPath,BLOCK,architecture,ARCHITECTURES}=loaded.exports;
const engine=path.resolve(__dirname,'../engine-publish/Vexflow.Engine.dll');
test('city layout preserves folder containment, nonoverlapping lots, and positions while metrics grow',()=>{
 const files=['Program.cs','Domain/Cats/Gato.cs','Domain/Cats/Vet.cs','Domain/Factory.cs','App/Flow.cs'].map(p=>({path:p,metrics:{loc:10}}));
 const a=cityLayout(files),b=cityLayout(files.map(f=>({...f,metrics:{loc:1000,methods:100}})));
 assert.deepEqual(a.lots.map(l=>[l.path,l.x,l.z]),b.lots.map(l=>[l.path,l.x,l.z]));assert.equal(new Set(a.lots.map(l=>l.x+':'+l.z)).size,5);
 for(const lot of a.lots)for(const folder of a.districts.filter(d=>lot.path.startsWith(d.path+'/')))assert.ok(lot.x>folder.x&&lot.x<folder.x+folder.w&&lot.z>folder.z&&lot.z<folder.z+folder.d);
 for(const profile of ['evolution','classic','complexity']){const small=dimensions({loc:10,methods:2,attributes:1,complexity:3},profile),large=dimensions({loc:100,methods:12,attributes:10,complexity:20},profile);assert.ok(large.h>small.h&&large.w>small.w);assert.ok(large.w<BLOCK-4&&large.d<BLOCK-4);}
 const route=streetPath({...a.lots[0],d:6},{...a.lots[3],d:6});for(let i=1;i<route.length;i++){assert.ok(route[i].x===route[i-1].x||route[i].z===route[i-1].z);if(i>1&&i<route.length-1)assert.ok(route[i].x%BLOCK===0&&route[i-1].x%BLOCK===0||route[i].z%BLOCK===0&&route[i-1].z%BLOCK===0);}
});
test('draft metrics count syntax, exclude blank/comment lines, honor defines and never write the draft',()=>{
 const dir=fs.mkdtempSync('D:\\VexflowIDE\\qa-metrics-'),file=path.join(dir,'Gato.cs');fs.writeFileSync(file,'// unchanged');
 const code=['// comment','public class Gato','{',' public int x, y;',' public string Nome { get; set; }',' public Gato() {}',' public void Miar() { if(x>0 && y>0) x++; }','#if CATS',' public void Dormir() {}','#endif','}','',''].join('\n');
 const result=cp.spawnSync('dotnet',[engine,'analyze',dir,'Gato.cs','CATS'],{input:code,encoding:'utf8',windowsHide:true});assert.equal(result.status,0,result.stderr);
 const update=JSON.parse(result.stdout.trim());assert.equal(update.kind,'fileUpdate');assert.deepEqual(update.file.metrics,{loc:8,physicalLines:13,methods:3,attributes:3,types:1,complexity:5});assert.equal(update.file.source,code);assert.equal(fs.readFileSync(file,'utf8'),'// unchanged');assert.ok(update.nodes.some(n=>n.name==='Dormir()'));
});

test('new files expand the terrain, keep lots distinct, and generate repeatable architectural variety',()=>{
 const make=n=>Array.from({length:n},(_,i)=>({path:`Bairro${Math.floor(i/8)}/Arquivo${i}.cs`,metrics:{loc:100,methods:8,attributes:3}}));
 let previous=0;for(const n of[1,8,24,64,128]){const files=make(n),layout=cityLayout(files);assert.equal(layout.lots.length,n);assert.ok(layout.w*layout.d>previous);previous=layout.w*layout.d;assert.equal(new Set(layout.lots.map(l=>l.x+':'+l.z)).size,n);assert.ok(layout.lots.every(l=>l.x>0&&l.x<layout.w&&l.z>0&&l.z<layout.d));}
 const styles=make(128).map(f=>architecture(f.path));assert.equal(new Set(styles.map(s=>s.family)).size,ARCHITECTURES.length);assert.ok(new Set(styles.map(s=>s.family)).size<styles.length);assert.deepEqual(architecture('Pasta/Arquivo.cs'),architecture('Pasta/Arquivo.cs'));
 const lot={x:11,z:11,d:7};const route=streetPath(lot,lot);assert.deepEqual(route[0],route.at(-1));assert.ok(route.length>3);assert.ok(route.every(p=>p.z>lot.z+lot.d/2));
});
