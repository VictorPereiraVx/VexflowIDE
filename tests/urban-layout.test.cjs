// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const test=require('node:test'),assert=require('node:assert/strict');
const files=n=>Array.from({length:n},(_,i)=>({path:`Domain${Math.floor(i/8)}/File${i}.cs`}));
test('incremental urban layout preserves every existing address and survives serialization',async()=>{
 const {urbanLayout}=await import('../src/urban-layout.js');let layout=urbanLayout(files(12)),previous=new Map(layout.lots.map(l=>[l.path,[l.x,l.z]]));
 for(const count of[25,100,500]){layout=urbanLayout(files(count),layout);for(const lot of layout.lots)if(previous.has(lot.path))assert.deepEqual([lot.x,lot.z],previous.get(lot.path));assert.equal(new Set(layout.lots.map(l=>[l.gx,l.gz].join(':'))).size,count);previous=new Map(layout.lots.map(l=>[l.path,[l.x,l.z]]));}
 const restored=urbanLayout(files(500).reverse(),null,[],JSON.parse(JSON.stringify({positions:layout.positions,cols:layout.cols,rows:layout.rows})));assert.deepEqual(restored.lots.map(l=>[l.path,l.x,l.z]),layout.lots.map(l=>[l.path,l.x,l.z]));
 const removed=urbanLayout(files(100),layout),recreated=urbanLayout(files(500),removed);assert.deepEqual(recreated.positions,layout.positions);
});
test('curved streets and file lots stay separated with bounded warp and no folder mislabeling',async()=>{
 const {urbanLayout,urbanRoute,warpPoint}=await import('../src/urban-layout.js'),{BLOCK}=await import('../src/city-layout.js');const layout=urbanLayout(files(100));
 for(const a of layout.lots){for(const b of layout.lots){if(a===b)continue;assert.ok(Math.abs(a.x-b.x)>20||Math.abs(a.z-b.z)>20);}
 for(const district of layout.districts.filter(d=>a.ux>d.x&&a.ux<d.x+d.w&&a.uz>d.z&&a.uz<d.z+d.d))assert.ok(a.path.startsWith(district.path+'/'));}
 const a={...layout.lots[0],d:14},b={...layout.lots[30],d:14},route=urbanRoute(a,b,true);assert.ok(route.length>3);for(const point of route){const inverse={x:point.x,z:point.z};for(let i=0;i<8;i++){const w=warpPoint(inverse);inverse.x+=point.x-w.x;inverse.z+=point.z-w.z;}const dx=Math.abs(inverse.x/BLOCK-Math.round(inverse.x/BLOCK)),dz=Math.abs(inverse.z/BLOCK-Math.round(inverse.z/BLOCK));const cx=Math.round(inverse.x/(BLOCK*4))*BLOCK*4,cz=Math.round(inverse.z/(BLOCK*4))*BLOCK*4;assert.ok(Math.min(dx,dz)<.0001||Math.abs(Math.hypot(inverse.x-cx,inverse.z-cz)-2.8)<.1);}
});
test('renames retain reserved address and corrupt persisted positions are rejected',async()=>{const {urbanLayout}=await import('../src/urban-layout.js'),a=urbanLayout(files(4));a.positions['Renamed.cs']=a.positions['Domain0/File0.cs'];delete a.positions['Domain0/File0.cs'];const b=urbanLayout([{path:'Renamed.cs'},...files(4).slice(1)],a);assert.deepEqual([b.lots.find(l=>l.path==='Renamed.cs').x,b.lots.find(l=>l.path==='Renamed.cs').z],[a.lots[0].x,a.lots[0].z]);const c=urbanLayout([{path:'A.cs'}],null,[],{positions:{'A.cs':[-1,NaN]}});assert.ok(c.lots[0].gx>=0);});

test('roundabouts route straight crossings and turns around the central island',async()=>{const {roundaboutRoute}=await import('../src/urban-layout.js');const route=roundaboutRoute([{x:-10,z:0},{x:10,z:0}]);assert.ok(route.some(p=>Math.abs(p.z)>2));for(const p of route)assert.ok(Math.hypot(p.x,p.z)>2.7);const turn=roundaboutRoute([{x:-10,z:0},{x:0,z:0},{x:0,z:10}]);for(const p of turn)assert.ok(Math.hypot(p.x,p.z)>2.7);});
