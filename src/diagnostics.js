// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
export function normalizeDiagnostics(items,files){
 const paths=new Map(files.map(f=>[f.path.replaceAll('\\','/').toLowerCase(),f.path])),seen=new Set(),result=[];
 for(const item of items||[]){const file=paths.get(String(item.file||'').replaceAll('\\','/').toLowerCase());if(!file)continue;const d={...item,file,line:Math.max(1,Number(item.line)||1),column:Math.max(1,Number(item.column)||1),severity:item.severity==='warning'?'warning':'error'};const key=[file,d.line,d.column,d.severity,d.code,d.message].join('|');if(!seen.has(key)){seen.add(key);result.push(d);}}
 return result.sort((a,b)=>(a.severity==='error'?0:1)-(b.severity==='error'?0:1)||a.file.localeCompare(b.file)||a.line-b.line);
}
export function createProblems(root,trigger,open){
 let items=[],files=[];trigger.setAttribute('aria-controls',root.id);trigger.setAttribute('aria-expanded','false');
 const hide=()=>{root.classList.add('hidden');trigger.setAttribute('aria-expanded','false');};trigger.onclick=()=>{const visible=root.classList.contains('hidden');root.classList.toggle('hidden',!visible);trigger.setAttribute('aria-expanded',String(visible));if(visible)root.querySelector('button')?.focus();};
 return{hide,update(next,mapFiles){files=mapFiles;items=normalizeDiagnostics(next,files);const errors=items.filter(d=>d.severity==='error').length;trigger.textContent=`${errors} erros · ${items.length-errors} avisos`;trigger.classList.toggle('hidden',!items.length);root.replaceChildren();if(!items.length){hide();return items;}
  const close=document.createElement('button');close.textContent='Fechar problemas ×';close.onclick=()=>{hide();trigger.focus();};root.append(close);
  for(const d of items.slice(0,200)){const b=document.createElement('button');b.dataset.file=d.file;b.className='problem '+d.severity;const title=document.createElement('strong');title.textContent=`${d.severity==='error'?'Erro':'Aviso'} · ${d.code} · ${d.file}:${d.line}:${d.column}`;const message=document.createElement('span');message.textContent=d.message;const code=document.createElement('code');code.textContent=files.find(f=>f.path===d.file)?.source?.split('\n')[d.line-1]?.trim().slice(0,160)||'';b.append(title,message,code);b.onclick=()=>open(d.file,d.line,d.column);root.append(b);}return items;},get items(){return items;}};
}
