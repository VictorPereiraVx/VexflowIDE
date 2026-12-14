// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
export const TRAFFIC_LIMITS={carBytes:4*1024,truckBytes:256*1024,carItems:16,truckItems:256};
function quantity(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;}
export function classifyTraffic(event){
 const payload=event.payload,bytes=payload?.known?quantity(payload.bytes):null,items=payload?.known?quantity(payload.items):null;
 // Creation marks an object's identity. A constructor's enter event separately
 // describes the data passed into it, so an instance is never confused with bytes.
 if(event.kind==='create')return {type:'person',reason:'Nova instância · identidade do objeto',payload};
 let type=bytes>=TRAFFIC_LIMITS.truckBytes||items>=TRAFFIC_LIMITS.truckItems?'truck':bytes>=TRAFFIC_LIMITS.carBytes||items>=TRAFFIC_LIMITS.carItems?'car':'person';
 const measures=[];if(bytes!==null)measures.push((bytes>=1024?(bytes/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KiB':bytes+' B')+(payload.byteBasis==='exact'?' em buffers':' estimados em memória'));
 if(items!==null)measures.push(items.toLocaleString('pt-BR')+' elementos');
 if(event.kind?.startsWith('external')&&type==='person')type='car';
 let reason=measures.length?measures.join(' · ')+(payload.partial?' · medição parcial':''):event.kind?.startsWith('external')?'Chamada HTTP · volume não medido':event.kind==='input'?'Entrada recebida pelo programa':'Chamada de código · volume não medido';
 return {type,reason,payload};
}
