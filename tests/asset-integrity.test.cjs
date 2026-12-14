// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../extension/webview/assets'),manifest=JSON.parse(fs.readFileSync(path.join(root,'imported/manifest.json'),'utf8'));
test('all shipped assets match hashes and GLBs contain their own buffers and images',()=>{
 assert.ok(Object.keys(manifest.models).length>=11);assert.ok(Object.keys(manifest.textures).length>=9);
 for(const file of manifest.files){const data=fs.readFileSync(path.join(root,file.path));assert.equal(data.length,file.bytes);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),file.sha256);if(file.path.endsWith('.glb')){assert.equal(data.readUInt32LE(0),0x46546c67);assert.equal(data.readUInt32LE(8),data.length);const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());assert.ok(json.buffers.every(b=>!b.uri));assert.ok((json.images||[]).every(i=>i.bufferView!==undefined));}}
 for(const model of Object.values(manifest.models))assert.equal(model.license,'CC0-1.0');
});
