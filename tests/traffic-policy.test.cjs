// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),esbuild=require('esbuild'),path=require('node:path');
const code=esbuild.buildSync({entryPoints:[path.resolve(__dirname,'../src/traffic-policy.js')],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
const loaded={exports:{}};new Function('exports','module',code)(loaded.exports,loaded);const {classifyTraffic}=loaded.exports;
test('real parameter quantities choose pedestrians, cars or trucks without confusing unknowns or identities',()=>{
 const classify=p=>classifyTraffic({kind:'enter',payload:{known:true,...p}});
 assert.equal(classify({bytes:256,items:null}).type,'person');assert.equal(classify({bytes:4096,items:null}).type,'car');assert.equal(classify({bytes:262144,items:null}).type,'truck');
 assert.equal(classify({items:16,bytes:null}).type,'car');assert.equal(classify({items:256,bytes:null}).type,'truck');assert.equal(classify({items:15,bytes:null}).type,'person');
 assert.equal(classifyTraffic({kind:'enter',payload:{known:false,bytes:999999}}).type,'person');assert.equal(classifyTraffic({kind:'create',payload:{known:true,bytes:999999}}).type,'person');
 assert.equal(classifyTraffic({kind:'externalEnter'}).type,'car');assert.match(classifyTraffic({kind:'externalEnter'}).reason,/não medido/);assert.equal(classifyTraffic({kind:'externalExit',payload:{known:true,bytes:262144}}).type,'truck');
 assert.match(classify({bytes:4096,byteBasis:'utf16-estimate',partial:true}).reason,/estimados.*parcial/);assert.equal(classify({bytes:Infinity,items:-8}).type,'person');
});
