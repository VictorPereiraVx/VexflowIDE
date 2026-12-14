// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
export function formatBytes(bytes=0){return bytes<1024?bytes+' B':bytes<1024*1024?(bytes/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KiB':(bytes/1024/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MiB';}
export function fileSummary(file){
 const lines=[file.displayType||'Código C#'];
 if(Number.isFinite(file.sizeBytes))lines.push(formatBytes(file.sizeBytes)+' no disco');
 if(file.metrics)lines.push(`${file.metrics.loc} linhas de código · ${file.metrics.methods} métodos`,`${file.metrics.attributes} atributos · complexidade ${file.metrics.complexity}`);
 else if(file.isText!==false)lines.push(file.lines==null?'Texto com prévia limitada':`${file.lines} linhas de texto`);
 if(file.generated)lines.push('Arquivo de designer');
 if(file.semantics?.status==='pending')lines.push('Reavaliando estrutura…');
 else for(const role of file.semantics?.roles||[])if(role.kind!=='code')lines.push(role.label+(role.confidence==='low'?' · indício':role.confidence==='medium'?' · provável':''));
 if(file.complexId)lines.push('Parte de um conjunto · consulte Estrutura no editor');
 if(file.projects?.length)lines.push(file.projects.map(p=>`${p.project} · ${p.itemType}`).slice(0,3).join('\n'));
 if(file.notice)lines.push(file.notice);
 lines.push(file.isText===false?'Recurso binário · clique para abrir no visualizador':'Clique para editar o arquivo');
 return lines.join('\n');
}
export function previewLines(file){
 if(file.isText===false)return [file.displayType||'Recurso',formatBytes(file.sizeBytes),'',file.notice||'Conteúdo binário: não é analisado como código.','','Clique para abrir no visualizador do editor.'];
 return (file.source||'').replaceAll('\r','').split('\n');
}
export function fileTag(file){const role=file.semantics?.roles?.[0];if(role&&role.kind!=='code')return role.label+(role.confidence==='low'?' ?':'');return file.fileType&&file.fileType!=='csharp'?({project:'Projeto',solution:'Solução',build:'Build',configuration:'Configuração',ui:'Interface',resource:'Recurso',dependency:'Dependência',documentation:'Documento'}[file.category]||file.displayType):file.generated?'Designer':'';}
