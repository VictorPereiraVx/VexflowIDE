// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
import * as THREE from 'three';
export function codeCard(file,startLine=1){
 const lines=(file.source||'').replaceAll('\r','').split('\n'),start=Math.max(0,Math.min(lines.length-1,startLine-1)),shown=lines.slice(start,start+22);
 const c=document.createElement('canvas');c.width=1000;c.height=70+shown.length*28;const ctx=c.getContext('2d');ctx.fillStyle='#101d19f5';ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle='#97c5a6';ctx.lineWidth=3;ctx.strokeRect(2,2,c.width-4,c.height-4);ctx.fillStyle='#e5c789';ctx.font='600 25px Segoe UI';ctx.fillText(file.name||file.path,24,36);ctx.font='21px Consolas';
 shown.forEach((line,i)=>{ctx.fillStyle='#809c87';ctx.fillText(String(start+i+1).padStart(4),16,72+i*28);ctx.fillStyle='#d1dfd4';ctx.fillText(line.replaceAll('\t','  ').slice(0,70),96,72+i*28);});
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,transparent:true}));sprite.scale.set(19,19*c.height/c.width,1);sprite.renderOrder=30;sprite.userData.owned=true;sprite.userData.path=file.path;sprite.userData.code={start,count:shown.length,height:c.height};return sprite;
}
export function codeLine(uv,card){return card.start+1+Math.max(0,Math.min(card.count-1,Math.floor(((1-uv.y)*card.height-52)/28)));}
