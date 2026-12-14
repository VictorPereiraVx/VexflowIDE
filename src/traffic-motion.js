// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
export const SPEEDS=Object.freeze({person:3.2,car:7,truck:5.5,ambient:1.4});
export function travelDuration(length,type){return Math.max(1200,Math.max(0,length)/SPEEDS[type]*1000);}
export function routePosition(route,distance){
 const d=Math.max(0,Math.min(route.length,distance));let j=1;while(j<route.lengths.length-1&&route.lengths[j]<d)j++;
 const a=route.points[j-1],b=route.points[j],u=(d-route.lengths[j-1])/(route.lengths[j]-route.lengths[j-1]||1);
 return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,angle:Math.atan2(b.x-a.x,b.z-a.z)};
}
