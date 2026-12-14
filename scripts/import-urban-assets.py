# Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
"""Prepare selected official CC0 downloads. Runtime uses only the local manifest."""
from pathlib import Path, PurePosixPath
import json, struct, zipfile, hashlib, shutil
root=Path(__file__).resolve().parents[1]/'extension/webview/assets'
downloads=Path('D:/VexflowIDE/asset-sources-20261014')
manifest_path=root/'imported/manifest.json'; manifest=json.loads(manifest_path.read_text(encoding='utf-8-sig'))
packs={
 'nature':('https://kenney.nl/assets/nature-kit','https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip'),
 'roads':('https://kenney.nl/assets/city-kit-roads','https://kenney.nl/media/pages/assets/city-kit-roads/74288c9459-1791628607/kenney_city-kit-roads.zip'),
 'furniture':('https://kenney.nl/assets/furniture-kit','https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip')}
models=[('treeOak','nature','tree_oak',3.4),('treePine','nature','tree_pineRoundA',4.2),('bush','nature','plant_bushDetailed',.85),('bench','furniture','bench',.9),('streetLamp','roads','light-curved',4),('stopSign','roads','road-sign-stop',2.3),('trafficLight','roads','traffic-light',3.1),('dumpster','roads','dumpster',1.3)]
for kind,pack,name,height in models:
 with zipfile.ZipFile(downloads/(pack+'.zip')) as archive:
  member=next(n for n in archive.namelist() if n.endswith('/'+name+'.glb'))
  raw=archive.read(member); jl=struct.unpack_from('<I',raw,12)[0]; data=json.loads(raw[20:20+jl]); off=20+jl; binary=bytearray(raw[off+8:off+8+struct.unpack_from('<I',raw,off)[0]])
  # Embed palettes: shipping a GLB with an external texture would break offline loading.
  for image in data.get('images',[]):
   if 'uri' not in image: continue
   uri=image.pop('uri'); content=archive.read(str(PurePosixPath(member).parent/uri)); binary.extend(b'\0'*((-len(binary))%4)); start=len(binary);binary.extend(content)
   image['bufferView']=len(data.setdefault('bufferViews',[]));image['mimeType']='image/png';data['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':len(content)})
  data['buffers'][0]['byteLength']=len(binary); binary.extend(b'\0'*((-len(binary))%4)); encoded=json.dumps(data,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4)
  result=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(binary))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(binary),0x004e4942)+binary
  target='imported/models/'+kind+'.glb';(root/target).write_bytes(result)
  manifest['models'][kind]={'url':target,'name':name,'author':'Kenney','source':packs[pack][0],'download':packs[pack][1],'license':'CC0-1.0','static':True,'height':height}
  (root/('imported/licenses/KENNEY-'+pack.upper()+'-CC0.txt')).write_bytes(archive.read('License.txt'))
for kind,name,author,tile in [('roof','roof_tiles_14','Rob Tuytel',2),('metal','metal_plate','Rob Tuytel',2),('soil','brown_mud_03','Rob Tuytel',3)]:
 spec={'source':'https://polyhaven.com/a/'+name,'author':author,'license':'CC0-1.0','resolution':1024,'tile':tile,'downloads':{}}
 for channel,suffix in [('color','diff'),('roughness','rough'),('height','disp')]:
  target=f'imported/textures/{name}_{suffix}.jpg';shutil.copyfile(downloads/(name+'_'+suffix+'.jpg'),root/target);spec[channel]=target;spec['downloads'][channel]=f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{suffix}_1k.jpg'
 manifest['textures'][kind]=spec
manifest['files']=[{'path':p.relative_to(root).as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted((root/'imported').rglob('*')) if p.is_file() and p!=manifest_path]
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(len(manifest['models']),'models;',len(manifest['textures']),'materials;',len(manifest['files']),'verified local files')
