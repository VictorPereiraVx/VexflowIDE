// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),esbuild=require('esbuild');
const code=esbuild.buildSync({stdin:{contents:"export {createImportedAssets} from './src/imported-assets.js'; export {Vector3} from 'three';",resolveDir:path.resolve(__dirname,'..')},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
const loaded={exports:{}};new Function('exports','module',code)(loaded.exports,loaded);
const {createImportedAssets,Vector3}=loaded.exports;
global.ProgressEvent??=class ProgressEvent{constructor(type,values){this.type=type;Object.assign(this,values);}};
test('imported character animation stays within cached culling and picking bounds',async()=>{
 const assets=path.resolve(__dirname,'../extension/webview/assets'),manifest=JSON.parse(fs.readFileSync(path.join(assets,'imported/manifest.json')));
 const server=http.createServer((req,res)=>{if(req.url==='/imported/manifest.json'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({models:{person:manifest.models.person}}));}else if(req.url==='/'+manifest.models.person.url){res.end(fs.readFileSync(path.join(assets,manifest.models.person.url)));}else{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const library=createImportedAssets(`http://127.0.0.1:${server.address().port}/`);await library.ready;assert.deepEqual(library.stats().errors,[]);
  for(const moving of[true,false]){
   const actor=library.create('person');assert.ok(actor);const meshes=[];actor.traverse(n=>{if(n.isSkinnedMesh)meshes.push(n);});assert.equal(meshes.length,10);
   for(let frame=0;frame<80;frame++){
    actor.userData.animate(1/40,frame*.1,moving);actor.updateMatrixWorld(true);
    for(const mesh of meshes){mesh.skeleton.update();for(let i=0;i<mesh.geometry.attributes.position.count;i++){
     const point=mesh.getVertexPosition(i,new Vector3());
     assert.ok(mesh.boundingBox.containsPoint(point),`${moving?'Run':'Idle'} frame ${frame}, ${mesh.name} vertex ${i} outside box`);
     assert.ok(mesh.boundingSphere.containsPoint(point),`${mesh.name} outside sphere`);
    }}
   }
  }
 }finally{await new Promise(r=>server.close(r));}
});
