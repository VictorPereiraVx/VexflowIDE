// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
export function createStructureInspector(root,open,trigger){
 let currentMap,currentPath,visible=false;
 const confidence={high:'Confirmado',medium:'Provável',low:'Indício'};
 const element=(tag,text,parent,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;parent?.append(node);return node;};
 function link(parent,label,file,line=1){const button=element('button',label,parent,'structure-link');button.dataset.file=file;button.dataset.line=String(line);button.onclick=()=>open(file,line);return button;}
 function hide(restoreFocus=false){visible=false;root.classList.add('hidden');trigger?.setAttribute('aria-expanded','false');if(restoreFocus)trigger?.focus();}
 function list(title,items,renderItem,expanded=false){if(!items.length)return;const details=element('details',undefined,root);details.open=expanded;element('summary',`${title} · ${items.length}`,details);const content=element('div',undefined,details,'structure-list');items.slice(0,100).forEach(item=>renderItem(content,item));if(items.length>100)element('p','Exibindo os primeiros 100 itens.',content,'structure-muted');}
 function render(map=currentMap,path=currentPath){currentMap=map;currentPath=path;root.classList.toggle('hidden',!visible);trigger?.setAttribute('aria-expanded',String(visible));if(!visible)return;const hadFocus=root.contains(document.activeElement);root.replaceChildren();const file=map?.files.find(f=>f.path===path);if(!file){hide(hadFocus);return;}
  const header=element('div',undefined,root,'structure-heading');element('b','Estrutura do arquivo',header);const close=element('button','×',header);close.setAttribute('aria-label','Fechar estrutura');close.onclick=()=>hide(true);if(hadFocus)close.focus();element('p',file.path,root,'structure-path');const semantics=file.semantics;
  if(!semantics||semantics.status==='pending'){element('p','Reavaliando papéis e relações…',root);return;}
  for(const role of semantics.roles){const details=element('details',undefined,root,'structure-role');const summary=element('summary',undefined,details);element('b',role.label,summary);element('span',confidence[role.confidence]||'Indício',summary,'structure-confidence');for(const evidence of role.evidence)element('p',evidence,details,'structure-evidence');}
  const complex=map.complexes?.find(c=>c.id===file.complexId);if(complex){const box=element('section',undefined,root,'structure-complex');element('b','Conjunto · '+complex.name,box);element('p',(complex.kind==='xaml'?'XAML e código associado':complex.kind==='winforms'?'Formulário e componentes':complex.kind==='partial'?'Partes do mesmo tipo':'Arquivos associados')+' · '+confidence[complex.confidence],box,'structure-muted');for(const name of complex.files){const b=link(box,(name===complex.primaryFile?'Principal · ':'')+name,name);b.classList.toggle('current',name===file.path);}const proof=element('details',undefined,box);element('summary','Por que estão juntos',proof);complex.evidence.forEach(e=>element('p',e,proof,'structure-evidence'));}
  list('Tipos',semantics.types,(parent,type)=>link(parent,`${type.qualifiedName} · ${type.kind}${type.partial?' partial':''} · ${type.fields} campos, ${type.properties} propriedades`,file.path,type.line));
  list('Campos, propriedades e eventos',semantics.members,(parent,m)=>link(parent,`${m.owner}.${m.name} : ${m.type}`,file.path,m.line));
  const distinct=items=>items.filter((r,i)=>items.findIndex(a=>a.from===r.from&&a.to===r.to&&a.kind===r.kind&&a.symbol===r.symbol)===i);
  list('Usa',distinct(semantics.dependencies),(parent,r)=>{const b=link(parent,`${r.to} · ${r.symbol}`,r.to,r.targetLine);b.title=`${r.kind} · ${file.path}:${r.line}`;});
  list('Referenciado por',distinct(semantics.referencedBy),(parent,r)=>link(parent,`${r.from}:${r.line} · ${r.symbol}`,r.from,r.line));
  element('p','Relações estáticas. Movimento na cidade representa eventos de execução.',root,'structure-muted');if(semantics.notice)element('p',semantics.notice,root,'structure-muted');
 }
 trigger?.setAttribute('aria-controls',root.id);trigger?.setAttribute('aria-expanded','false');
 return{render,toggle(map,path){if(visible){hide(true);return;}visible=true;render(map,path);if(visible)root.querySelector('button')?.focus();},hide,get visible(){return visible;}};
}
