# Plano de evolução da Vexflow

Atualizado em 14/12/2026. A IDE desktop continua usando Code OSS, Roslyn e Three.js. Projeto → cidade; pasta → bairro; subpasta → região; arquivo → prédio procedural. Os modelos urbanos complementam essa representação, sem substituir os edifícios gerados pelo código.

## Regra de execução

Finalizar, compilar, testar, verificar na aplicação e registrar evidências de cada etapa. Em 14/10/2026 o usuário autorizou concluir **todas as etapas 4–9 sem novas pausas para Continue**. Validar e registrar cada etapa, seguindo automaticamente à próxima. Só marcar concluída após suas verificações.

## Etapa 0 — Recuperação e validação anterior — CONCLUÍDA

- **Objetivo:** terminar a integração de modelos, texturas, tráfego, explorador e console antes de novas funcionalidades.
- **Funcionalidades:** personagem Quaternius com rig e corrida/repouso; carro e caminhão Kenney com rodas e texturas embutidas; seis superfícies fotográficas Poly Haven (asfalto, tijolo, reboco, concreto, calçamento e grama); carregamento local; política por bytes/itens efetivamente observados; explorador esquerdo e console ocultável sem interromper execução.
- **Sistemas/arquivos:** `src/imported-assets.js`, `traffic-policy.js`, `city-textures.js`, `building-shapes.js`, `procedural-city.js`, `city-layout.js`, `surface.js`; `engine/CityMetrics.cs`, `SourceMap.cs`, `TraceRuntime.cs`; extensão, assets, scripts e testes associados.
- **Dependências:** runtime desktop instalado, .NET 10, três GLBs e seis materiais já baixados. Nenhum novo download foi necessário nesta recuperação.
- **Correções/riscos tratados:** CSP permitiu carregar imagens blob embutidas nos GLBs; envelope de animação evita cortar membros e falhas de seleção; fechamento automático do editor não ocorre durante a abertura de arquivos em um grupo temporariamente vazio. Medições limitadas não serializam conteúdo nem acionam getters do usuário.
- **Testes:** `npm test` (28/28); `node --test tests/imported-assets.test.cjs` (1/1, vértices de 80 poses de corrida e 80 de repouso); `qa-traffic-assets.cjs`; `qa-explorer-console.cjs`; `qa-project.cjs` com o projeto de referência, aberto e mapeado sem executar. Verificação SHA-256 de 30/30 arquivos. Build webview aprovado. Capturas reais inspecionadas em `qa-imported-city.png`, `qa-imported-traffic.png` e `qa-explorer-console.png`.
- **Critério atendido:** modelos, animações, texturas, classes de tráfego e controles funcionando no desktop; crescimento de 3 para 15 arquivos testado; projeto existente preservado (7 arquivos, 138 símbolos). Relatórios `qa-traffic-assets-report.json`, `qa-explorer-console-report.json`, `qa-project-report.json`.
- **Limites preservados:** veículos/personagem são modelos low-poly texturizados; árvores ainda procedurais simples; tráfego ambiente e redução de velocidade pertencem à etapa 7; não se afirma compatibilidade universal de execução C# (ver `CSHARP-COMPATIBILITY.md`).

## Etapa 1 — Leitura recursiva, identidade e atualização de subpastas — CONCLUÍDA

- **Objetivo:** identificar por que fontes C# podem faltar e garantir a leitura de todos os caminhos relevantes, inclusive subpastas profundas e nomes repetidos.
- **Funcionalidades:** inventário recursivo determinístico; filtros restritos a saídas/caches; IDs e caminhos normalizados; diagnóstico de leitura incompleta; criação, remoção e renomeação refletidas no mapa; comparação entre inventário, mapa e prédios.
- **Sistemas:** descoberta de fontes e projetos, MSBuild, atualização da extensão, hierarquia dos mapas 2D/3D.
- **Arquivos alterados/criados:** `engine/ProjectInventory.cs`, `engine/SourceMap.cs`, `engine/Program.cs`, `extension/extension.cjs`, `src/surface.js` (estado de diagnóstico para QA), `extension/webview/city.js` (bundle), `tests/discovery.test.cjs`, `tests/extension-discovery.test.cjs`, `scripts/qa-discovery.cjs`, `scripts/install.ps1`, `README.md`, `CSHARP-COMPATIBILITY.md`, `ASSETS.md` e este plano. Os layouts `city-layout.js` e `map-layout.js` foram inspecionados e testados; já preservavam a hierarquia por caminho e não precisaram de alteração nesta etapa.
- **Dependências:** etapa 0 concluída. Mantém a representação atual de `.cs`; novos formatos entram na etapa 2.
- **Riscos:** pastas legitimamente chamadas como caches; junctions/ciclos; leitura negada; arquivos vinculados e projetos fora da raiz; diferenças de caixa/separadores; filtros MSBuild confundidos com existência física. Não executar projetos reais para validar inventário.
- **Como testar:** fixtures com vários níveis, Unicode/espaços, nomes iguais, múltiplos projetos, arquivos fora de Compile e caches; abertura por pasta/projeto; comparação independente dos caminhos; alterações pelo disco e pelo editor; abrir projeto existente em leitura; testes de regressão do motor e mapa.
- **Critério atendido:** fontes C# da árvore física relevante descobertas sem filtro indevido por nome/profundidade, homônimos distintos, hierarquia correta nos dois mapas, mudanças verificadas na aplicação e limitações externas informadas.

### Entrega e evidências da etapa 1

1. **Causas verificadas:** a recursão já existia, mas `packages`/`TestResults` eram excluídas indiscriminadamente, qualquer `ReparsePoint` era ignorado e uma falha ao enumerar pasta interrompia o inventário inteiro. O watcher observava somente `**/*.cs`, sem tratar adequadamente operações em diretórios, maiúsculas e respostas de análise atrasadas. A abertura por `.csproj` procurava a solução por somente cinco níveis. Erros em arquivos homônimos podiam usar o primeiro sufixo encontrado.
2. **Correções:** inventário único e ordenado; filtros alinhados entre motor/extensão; aliases internos de diretório canônicos com prevenção de ciclos; avisos para links externos/quebrados e leitura parcial; fontes externas de Compile sinalizadas; armazenamento de execuções não contamina o mapa; caminhos e casing canônicos; invalidação de análises atrasadas; watchers e eventos nativos de pastas; busca de solução ancestral sem limite artificial de cinco níveis; associação do diagnóstico ao caminho mais específico, incluindo pastas com parênteses. Workspaces com várias raízes recebem explicação de que a cidade representa a primeira pasta.
3. **Compilação:** `dotnet publish engine/Vexflow.Engine.csproj -c Release -o engine-publish --nologo` e `npm run build:webview`, ambos aprovados. Motor instalado em `D:\VexflowIDE\engines\e5cf2186e30b3eec`. Hashes do motor, extensão e bundle instalado conferidos contra os fontes publicados.
4. **Testes automatizados:** suíte de regressão de 34 testes aprovada (C# moderno, fallback, Console, bibliotecas, ASP.NET, WinForms, WPF, payload, animação e descoberta); depois do tratamento final de links de arquivo, os 6 testes de `discovery.test.cjs` passaram novamente. Os 8 testes de `extension-discovery.test.cjs` passaram, incluindo respostas atrasadas, operações de pastas, aliases, maiúsculas, avisos e homônimos. São 43 casos distintos no conjunto final, validados nas execuções descritas, não uma alegação de uma única rodada de 43.
5. **Aplicação real:** `node scripts/qa-discovery.cjs` aprovado no executável instalado. Abriu os dois `User.cs` corretos, adicionou `.CS` em subpasta nova, renomeou `Services` para `Serviços Renomeados`, removeu árvore aninhada, verificou mesmos arquivos nos mapas 2D/3D e IDs dos arquivos restantes. Relatório: `qa-discovery-report.json`; captura inspecionada: `qa-discovery.png`. Uma primeira tentativa teve timeout somente na captura após as verificações funcionais; a repetição em janela visível concluiu normalmente.
6. **Projeto existente:** Projeto de referência reindexado pelo motor instalado, sem executar: 7 fontes C#, 138 símbolos, descoberta completa e nenhum aviso de inventário. Arquivos de `obj` são saídas geradas e permanecem excluídos. O projeto já havia sido aberto no desktop e seus hashes preservados na etapa 0.
7. **Limites explícitos:** outros formatos ainda não geram prédios (etapa 2); hidratação OneDrive não foi exercitada; execução de projetos com caminhos de aliases depende de sua estrutura; expansão preserva IDs de caminhos existentes, mas a persistência ampliada das posições urbanas será feita na etapa 8. Essas capacidades não foram marcadas como implementadas.

Etapas 0 e 1 concluídas. Continuação da etapa 2 autorizada pelo usuário.

## Etapa 2 — Inventário de arquivos .NET além de C# — CONCLUÍDA

- **Objetivo:** representar a estrutura real do projeto sem interpretar todo arquivo como código C#.
- **Funcionalidades:** `.csproj`, `.sln`, `.slnx`, JSON/config/XML, `.resx`, `.settings`, XAML, Razor, CSHTML, props/targets, `.editorconfig`, Designer.cs e recursos relevantes; metadados de tipo, tamanho e origem; editor e watchers adequados; limites de leitura para binários/arquivos grandes.
- **Sistemas/arquivos:** inventário e contratos do motor (`Program.cs`, `SourceMap.cs`, `CityMetrics.cs`, módulo de inventário se necessário), extensão, `surface.js`, mapas 2D/3D e testes.
- **Dependências:** etapa 1; IDs comuns a todos os formatos.
- **Riscos:** segredos em configurações; custo de binários; duplicação de itens vinculados; source generators. Não enviar conteúdo a serviços externos nem executar configuração apenas para classificá-la.
- **Testes:** Console, bibliotecas, ASP.NET, WinForms, WPF, Blazor; fontes MAUI quando workload indisponível; conjuntos mistos/arquivos grandes; editar arquivo selecionado; manter mapa estático quando execução não é possível.
- **Conclusão:** tipos relevantes aparecem e são selecionáveis com função básica/limites claros, sem regressão em C#.

### Entrega e evidências da etapa 2

1. **Inventário ampliado:** catálogo único de formatos compartilhado entre extensão e motor; projetos/soluções, configurações, build, interfaces, recursos textuais/binários e DLLs locais. Itens MSBuild fornecem participação por projeto e permitem extensões desconhecidas declaradas; presença física no mapa continua distinta de participação no build. Designer.cs permanece C# com identificação explícita. O modo sem avaliação mantém os formatos conhecidos e o mapa estático.
2. **Leitura e apresentação:** cada arquivo informa tipo, categoria básica, linguagem, bytes salvos, origem, participação e estado da prévia. Prévias até 65.536 caracteres; textos acima de 2 MiB usam apenas prefixo, C# acima desse limite não passa por Roslyn na varredura; binários não têm seu corpo carregado no mapa. UTF-8/16/32 com BOM e conteúdo inválido foram tratados. Outros formatos não recebem métricas C#; suas dimensões básicas derivam de bytes/linhas. Rótulos/inspeção distinguem categorias. As duas visualizações mantêm IDs e pastas.
3. **Editor e mudanças:** arquivos textuais abrem no editor inferior, recursos binários no visualizador nativo disponível, sem Salvar na barra da cidade. Rascunhos textuais pequenos, salvamento, arquivos grandes alterados no disco, criação/renomeação/exclusão e novos recursos cobertos por globs MSBuild atualizam o mapa. Rastreamento mantém seu snapshot e continua restrito ao código C# suportado.
4. **Arquivos:** novos `engine/ProjectFiles.cs`, `extension/file-types.json`, `src/file-presentation.js`, `tests/project-files.test.cjs` e `scripts/qa-project-files.cjs`; alterações em `engine/Program.cs`, `CityMetrics.cs`, `.csproj`, `extension/extension.cjs`, `extension/webview/surface.html`, `src/map-layout.js`, `city-layout.js`, `procedural-city.js`, `surface.js` e bundle. Testes anteriores e contagens de scripts QA foram adaptados ao contrato que agora inclui recursos. Documentação atualizada em README, CSHARP-COMPATIBILITY, CITY-METRICS e neste plano.
5. **Compilação e testes:** publicação Release do motor e build webview aprovados. `npm test`: **49/49**, incluindo Console, bibliotecas, ASP.NET, WinForms e WPF com execução real descartável, linguagem, payload, descoberta, assets e formatos. Depois do ajuste final de watchers, `node --test tests/extension-discovery.test.cjs`: **10/10**, incluindo um caso novo; são 50 casos distintos validados nessas rodadas. Log completo em `qa-stage2-tests.log`. Dez verificações de caminhos/argumentos do launcher (`qa-launcher.ps1`) aprovadas.
6. **Desktop instalado:** `qa-project-files.cjs` aprovado com 10 arquivos/9 tipos: projeto, XAML, Razor e resx no editor inferior; JSON alterado sem salvar e depois salvo; criação/renomeação/exclusão; recurso desconhecido incluído pelo MSBuild; imagem decodificada no visualizador; Salvar desativado para binário; prévia grande limitada; mesmos arquivos nos mapas; Console recebeu input e gerou rastreamento real. Capturas `qa-project-files.png` e `qa-project-files-image.png` inspecionadas, relatório `qa-project-files-report.json`, nenhum pageerror. Tentativas iniciais corrigiram duas condições do próprio script de QA: esperar o primeiro mapa e desativar auto-fechamento de chaves somente no perfil descartável para inserir o JSON de teste de forma determinística.
7. **Projeto real preservado:** Projeto de referência reindexado com motor instalado, **17 arquivos relevantes, 7 fontes C#, 138 símbolos**, descoberta completa, zero avisos. Hashes de todos os arquivos físicos fora de caches permaneceram iguais; o bot não foi executado. Relatório `qa-stage2-existing-project.json`.
8. **Instalação:** motor imutável `D:\VexflowIDE\engines\acb3523baa2550c1`, extensão/bundle/catálogo no diretório instalado e launcher da área de trabalho conferidos por SHA-256 (`qa-stage2-install.json`). Empacotamento permanece em D:.
9. **Limites explícitos:** não há decompilação de DLL, análise de C# embutido em Razor, classificação controller/service, agrupamento de parciais ou garantia universal de execução; as etapas seguintes continuam pendentes. MAUI/hosts ausentes foram verificados em mapeamento estático, não executados. Textos em codificações não reconhecidas ficam sinalizados; limites são por arquivo, sem orçamento global de memória novo nesta etapa.

Etapa 2 concluída. Continuação da etapa 3 autorizada pelo usuário.

## Etapa 3 — Papéis semânticos e complexos arquitetônicos — CONCLUÍDA

- **Objetivo:** classificar por extensão + conteúdo + função + relações, com evidência e fallback neutro.
- **Funcionalidades:** entrada, controller, service, model, repository, interface, configuração/build, recursos, UI e infraestrutura; dependências, propriedades/campos, tipos e referências; grupos Form.cs/Designer.cs/resx e XAML/code-behind, mantendo seleção individual.
- **Sistemas/arquivos:** Roslyn e metadados MSBuild; `CityMetrics.cs`, `SourceMap.cs`, `Program.cs`, novo classificador semântico; `city-layout.js`, `surface.js` e testes.
- **Dependências:** etapa 2.
- **Riscos:** heurísticas ambíguas, classes parciais em múltiplos arquivos, classificação somente pelo nome. Expor evidência/confiança quando útil e evitar inventar relações.
- **Testes:** nomes enganosos, arquivos multifunção, projetos UI reais descartáveis, arquivos homônimos e parciais; seleção individual de anexos.
- **Conclusão:** papéis e agrupamentos verificáveis, relações explícitas e fallback consistente.

### Entrega e evidências da etapa 3

1. **Classificação:** `SemanticMap.cs` produz papéis, evidências e confiança; aceita vários papéis por arquivo e mantém Código geral quando faltam indícios suficientes. Reconhece entrada, controller, interface, serviço, modelo, repositório, UI, infraestrutura, projeto/build, configurações e recursos. Nome de arquivo sozinho não comprova função. Herança indireta, aliases e imports globais foram cobertos. Assinaturas inválidas de Main não recebem o papel de entrada.
2. **Relações:** compilações auxiliares por projeto usam fontes Compile e referências explícitas entre projetos. Tipos qualificados, campos/propriedades, membros e relações resolvidas têm navegação por arquivo/linha. Homônimos ambíguos não recebem conexões falsas. Assemblies externos ausentes e fontes geradas podem limitar a análise; os avisos permanecem visíveis na inspeção.
3. **Conjuntos:** `ComplexMap.cs` associa partes do mesmo tipo partial no mesmo projeto, XAML/x:Class, MSBuild DependentUpon e recursos WinForms com evidência contextual. Espécies partial incompatíveis não se agrupam, nem structs são aceitos como alvo x:Class. Form/Designer/resx e XAML/code-behind têm seleção individual. A hierarquia das pastas é preservada; um conjunto que cruza pastas tem segmentos em seus bairros. Contornos discretos identificam os conjuntos nos dois mapas.
4. **Interface e edição:** botão **Estrutura** junto ao editor abre o painel opcional de evidências, membros, Usa e Referenciado por. O painel começa oculto, fecha por Esc e devolve o foco ao botão. Rascunhos C# reavaliam relações entre arquivos e agrupamentos com debounce; respostas obsoletas são descartadas. Durante execução permanece o snapshot compilado. Famílias arquitetônicas e tráfego anteriores foram preservados.
5. **Arquivos novos:** `engine/SemanticMap.cs`, `engine/ComplexMap.cs`, `src/complex-layout.js`, `src/structure-inspector.js`, `tests/semantics.test.cjs`, `scripts/qa-structure.cjs`, `scripts/qa-semantic-project.cjs`. **Alterados:** `engine/Program.cs`, `engine/ProjectFiles.cs`, `extension/extension.cjs`, `extension/webview/surface.html`, `surface.css` e bundle `city.js`; `src/city-layout.js`, `map-layout.js`, `procedural-city.js`, `file-presentation.js`, `surface.js`; `tests/extension-discovery.test.cjs`, README, CSHARP-COMPATIBILITY, CITY-METRICS e este plano. Binários foram republicados.
6. **Compilação e testes:** publicação Release do motor e build webview aprovados. Suíte geral `npm test`: **59/59**, incluindo execução Console, biblioteca, ASP.NET, WinForms e WPF descartáveis, instrumentação, descoberta, formatos e assets (`qa-stage3-tests.log`). Após a proteção final de agrupamentos, análise/extensão: **20/20** (`qa-stage3-semantics-final.log`), com um caso adicional; **60 casos distintos** validados nas rodadas. Dez verificações do launcher aprovadas, incluindo caminho movido e argumentos repetidos.
7. **Desktop instalado:** `qa-structure.cjs` aprovado com **13 arquivos e 3 conjuntos iniciais**. Clique real em anexo 3D; navegação Form → resx → Form; dependência WorkerService → Store; clique XAML no 2D → code-behind; Esc/foco; classe alterada para interface sem salvar; remoção de partial reduzindo conjuntos de 3 para 2 nos dois mapas; salvamento e execução recebendo `semantica` no console, com saída `STRUCTURE-OK:semantica` e eventos reais. Nenhum pageerror. Relatório `qa-structure-report.json`; capturas `qa-structure-complex.png` e `qa-structure-blocks.png` inspecionadas. Tentativas anteriores ajustaram o script para aguardar redimensionamento nativo e conclusão de Salvar antes de fechar o editor.
8. **Projeto real preservado:** Projeto de referência reindexado com o motor instalado: **17 arquivos, 7 fontes C#, 138 símbolos, 196 relações estáticas**, zero avisos de descoberta. Todos os 17 hashes físicos fora de caches permaneceram iguais; o bot não foi executado (`qa-stage3-existing-project.json`). Não há conjunto nesse projeto; o classificador não inventa um para preencher a cena.
9. **Instalação e limites:** motor imutável `D:\VexflowIDE\engines\a243e073c0c08069`, com extensão/bundle e launcher no D e área de trabalho. Conferência de hashes em `qa-stage3-install.json`. Classificação por heurística continua explicitamente provável ou indiciária; não há garantia universal de função/execução C#, carregamento completo de NuGet, interpretação de C# embutido em Razor ou persistência espacial nova. A etapa 4 ampliará a geometria por papel e navegação por escala; etapas 5–9 continuam pendentes.

Etapa 3 concluída. Continuação de todas as etapas seguintes autorizada.

## Etapa 4 — Arquitetura procedural por múltiplas métricas e navegação por escala — CONCLUÍDA

- **Objetivo:** ampliar as seis famílias atuais com forma e detalhes coerentes com o papel do código.
- **Funcionalidades:** altura/área/andares/formato/anexos/cobertura/janelas influenciados por LOC, métodos, campos, propriedades, tipos, complexidade, tamanho, referências e profundidade; variações determinísticas; complexos selecionáveis; detalhe progressivo cidade → bairro → prédio → estrutura → código.
- **Sistemas/arquivos:** `CityMetrics.cs`, `city-layout.js`, `building-shapes.js`, `procedural-city.js`, `surface.js`, testes e `CITY-METRICS.md`.
- **Dependências:** etapa 3.
- **Riscos:** lotes sobrepostos, métrica extrema, mudança de identidade a cada edição, poluição visual. Não usar prédio pronto para representar cada arquivo.
- **Testes:** métricas isoladas e extremos, repetibilidade, crescimento sem colisão, zoom e abertura da linha/símbolo correto, seleção de anexos.
- **Conclusão:** famílias distintas e variações úteis, relações métricas documentadas e navegação funcional por escala.

### Entrega da etapa 4 — 14/10/2026

- Famílias por papel (cívico, pórtico, escritório, armazém, pavilhão, galeria, controle, estação, depósito e biblioteca), além das seis variações anteriores. Campos/propriedades/tipos/referências/tamanho/profundidade controlam detalhes limitados e determinísticos. Telhados industriais foram corrigidos para permanecer dentro do lote.
- Zoom revela um cartão de código real no 3D; clicar uma linha abre a linha correspondente. Botão Aproximar enquadra o arquivo; o 2D permanece separado e mantém zoom até o código.
- Arquivos: novos `src/building-profile.js`, `src/code-card.js`, `tests/architecture.test.cjs`, `scripts/qa-evolution.cjs`; alterações em layout, fachadas, cidade, superfície e bundle.
- `qa-stage4-tests.log`: 7/7. Desktop instalado: `qa-stage4-desktop.log` e `qa-evolution-report.json`, incluindo abertura pela linha do cartão, anexos, atualização de papel/forma e execução Console real. Captura `qa-evolution-code.png` inspecionada. O script passou a aguardar a animação inicial antes de usar coordenadas de seleção.
- Limite: o cartão apresenta 22 linhas de prévia; o editor abre o arquivo completo. Contagens e papel não afirmam a correção do programa.

## Etapa 5 — Assets complementares e materiais — CONCLUÍDA

- **Objetivo:** melhorar árvores, vegetação, mobiliário e acabamentos reutilizando primeiro os assets bons existentes.
- **Funcionalidades:** pesquisar fontes oficiais além dos exemplos fornecidos; baixar modelos adequados de árvores/arbustos, postes, bancos, placas/lixeiras/hidrantes e elementos úteis; avaliar van e outros veículos se a política precisar; complementar vidro, metal, telhado, terra e fachadas com materiais reais; variações UV/escala/desgaste/tonalidade; tudo local.
- **Sistemas/arquivos:** `assets/imported/manifest.json`, modelos/texturas/licenças, `ASSETS.md`, `imported-assets.js`, `city-textures.js`, `building-shapes.js`, `procedural-city.js` e empacotamento.
- **Dependências:** etapas 2–4; inventário existente documentado sem baixar tudo novamente.
- **Riscos:** licenças incompatíveis, links temporários, escalas/eixos, rigs quebrados, downloads pesados. Priorizar gratuito/permissivo, registrar autoria e licença, validar hashes e arquivos locais.
- **Testes:** carregamento offline, normalização, sombras, texturas, animações, ausência de dependências externas; medir custo antes/depois, comparar capturas reais.
- **Conclusão:** assets novos adequados e licenciados integrados, prédios continuam procedurais e melhoria visual comprovada sem regressão grave de desempenho.

### Entrega da etapa 5 — 14/10/2026

- Oito modelos CC0 incorporados: árvores de duas espécies, arbusto, banco, poste, Pare, semáforo e contêiner. Três materiais PBR 1K adicionais: telha, metal e solo. Reutilizados os modelos e materiais anteriores. Total: 11 modelos, 9 materiais fotográficos, 50 arquivos conferidos.
- GLBs com texturas embutidas e normalização de escala; geometria dos prédios permanece procedural. Arquivos: importador de assets, manifesto/GLBs/JPEG/licenças, `imported-assets.js`, `procedural-city.js`, ASSETS e novos testes/scripts QA.
- Testes de integridade e 160 poses do personagem: 2/2. Desktop: `qa-urban-assets-report.json`, 12 arquivos, 11 modelos carregados, 9 materiais, zero requisições aos fornecedores e zero pageerror. Captura `qa-urban-assets.png` inspecionada; 597 draw calls/34.442 triângulos no snapshot de referência para a etapa 9.
- Cartão de código limitado ao prédio próximo ao centro de navegação para evitar vários painéis sobrepostos. Vidro conserva reflexos locais; vegetação recebe materiais sobre a malha importada. Veículos permanecem carro/caminhão porque a política atual não requer outro porte.

## Etapa 6 — Diagnósticos e acontecimentos visuais — CONCLUÍDA

- **Objetivo:** associar erros e warnings reais aos prédios e permitir chegar exatamente ao código.
- **Funcionalidades:** diagnósticos de compilação/análise e exceções com localização; fogo/fumaça/luz para erro, aviso mais leve para warning; arquivo/linha/coluna/código/mensagem/trecho; seleção abre e destaca a linha; erro sem localização continua sem associação inventada.
- **Sistemas/arquivos:** `Program.cs`, `SourceMap.cs`, `TraceRuntime.cs`, diagnósticos da extensão, `surface.js`, `procedural-city.js`, efeitos/assets e testes.
- **Dependências:** etapas 1–4; etapa 5 para assets visuais quando úteis.
- **Riscos:** diagnósticos obsoletos após edição, caminhos da cópia instrumentada, confusão warning/erro, partículas caras.
- **Testes:** erro sintático, build, warning e exceção conhecida/desconhecida; homônimos em pastas; corrigir código remove estado antigo; navegação exata.
- **Conclusão:** gravidade correta, prédio correto e linha real acessível; nenhuma associação falsa.

## Etapa 7 — Tráfego natural, contínuo e ligado à execução — CONCLUÍDA

- **Objetivo:** reduzir velocidade e manter a cidade viva durante execução, preservando o significado da telemetria.
- **Funcionalidades:** manter pessoa/carro/caminhão por carga observada; melhorar por coleções/frequência/origem/destino/tipo; considerar vans/lotes; movimento ambiente e loops enquanto ativo, visualmente distinguíveis de trajetos reais; transições de espera/corrida/repouso, animação coerente com velocidade; volume desconhecido explicitamente neutro.
- **Sistemas/arquivos:** `traffic-policy.js`, `procedural-city.js`, `city-layout.js`, `imported-assets.js`, `TraceRuntime.cs`, `SourceMap.cs`, HUD, testes e `PAYLOAD-METRICS.md`.
- **Dependências:** etapas 1–5; política existente da etapa 0 preservada.
- **Riscos:** sugerir que ambiente é evento medido, duplicar contagens, bloquear o programa para medir dados, saturar cena, tráfego atravessando prédios. Não serializar conteúdos nem consumir streams.
- **Testes:** execução esperando input, pausa/parada, períodos sem eventos, cargas conhecidas/desconhecidas, chamadas concorrentes e HTTP local; identidade de instâncias; ausência de atividades falsas no registro real.
- **Conclusão:** movimentos mais lentos e contínuos durante execução, trajetos reais verificáveis e ambiente claramente separado, sem alterar comportamento C#.

## Etapa 8 — Urbanismo orgânico e expansão estável — CONCLUÍDA

- **Objetivo:** reduzir a grade repetitiva mantendo a leitura de pastas, regiões e relações.
- **Funcionalidades:** ruas curvas/avenidas/secundárias, cruzamentos/rotatórias, parques/praças, lotes irregulares, estacionamentos, pequenas elevações, caminhos e orientações; posicionamento persistente/determinístico, expansão com novos lotes/ruas sem reorganizar tudo; complexos próximos.
- **Sistemas/arquivos:** `city-layout.js`, `procedural-city.js`, `building-shapes.js`, persistência da extensão, rotas de tráfego e testes geométricos.
- **Dependências:** etapas 3–7.
- **Riscos:** colisões, lotes inacessíveis, perder hierarquia, rotas incompatíveis, migração de posições existentes.
- **Testes:** sementes reproduzíveis, adicionar/remover/renomear arquivos, crescimento em subpastas, sobreposição e conectividade, pedestres/veículos nos caminhos, reabertura do projeto.
- **Conclusão:** variedade urbana visível, todas as regiões acessíveis e estabilidade de localização comprovada.

## Etapa 9 — Desempenho e validação entre projetos — CONCLUÍDA

- **Objetivo:** medir e otimizar a cidade completa em projetos pequenos, médios e grandes.
- **Funcionalidades:** orçamento de frames/memória/draw calls; instancing, pooling, LOD, culling, materiais e geometrias compartilhados; carregamento/descarregamento conforme medição; mapa estático preservado para hosts não instrumentáveis.
- **Sistemas/arquivos:** renderização e assets, layout, motor, extensão, scripts de benchmark/QA, docs de compatibilidade e instalador.
- **Dependências:** etapas anteriores; otimizações locais indispensáveis podem ser feitas na etapa que introduzir uma regressão medida.
- **Riscos:** otimizações mascararem símbolos/erros, vazamentos em troca de projeto, prometer execução de workloads ausentes. Não migrar de engine sem bloqueio técnico real documentado e decisão posterior.
- **Testes:** Console, Library, ASP.NET, WinForms, WPF, Blazor e MAUI conforme ferramentas disponíveis; execução prolongada, repetidas trocas/crescimento, offline, atalhos, binário instalado e perfil existente; comparar medições antes/depois.
- **Conclusão:** limites medidos/documentados, nenhuma regressão óbvia, pacote local completo e lista honesta do que foi e não foi validado.

### Evidências das etapas 6 e 7 — 15/10/2026

- Sintaxe Roslyn, avisos e erros de build preservam gravidade, arquivo, linha, coluna e mensagem. Painel opcional de problemas permite abrir o ponto indicado. Correção em rascunho remove diagnóstico antigo. Exceções usam PDB e diretivas de fonte para apontar o arquivo original; caminhos desconhecidos não são associados por nome.
- Erros têm luz vermelha e partículas limitadas a 16 prédios próximos; avisos usam âmbar. `tests/diagnostics.test.cjs`: 2/2; `qa-stage6-runtime.log`: 7/7, incluindo origem real da exceção, HTTP, async, input e parada.
- Deslocamento por distância: pessoa 3,2, carro 7, caminhão 5,5 e ambiente 1,4 unidades/s; velocidade não mede tempo da chamada. Até oito passeios com anel azul e descrição “sem evento”, somente enquanto o programa instrumentado está ativo; não incrementam histórico nem contadores. Pausa congela o movimento e parada remove o ambiente. Não foi adicionada van: carro/caminhão já correspondem aos limiares medidos.
- `tests/traffic-motion.test.cjs`: 2/2. Desktop instalado validado por `qa-diagnostics-traffic-report.json`: homônimos A/Shared.cs e B/Shared.cs, erro/aviso distintos, correção em rascunho, origem real A/Shared.cs:4:1, espera por input sem eventos falsos, entrada gerando tráfego e parada. Captura inspecionada `qa-diagnostics-traffic.png`; zero erros JavaScript.


### Entrega da etapa 8

- O arquivo conserva seu endereço no estado do projeto. A cidade procura espaço próximo da pasta ou conjunto, reserva lotes removidos e transfere endereços nas renomeações pelo explorador. Pastas e conjuntos podem ocupar vários segmentos sem perder sua identidade.
- A malha usa curvas suaves, avenidas, cruzamentos e rotatórias. A geometria de tráfego segue as ruas e contorna ilhas centrais. Há pequenas variações de orientação, parques elevados, estacionamentos e praças. Os lotes têm uma área de segurança regular para evitar colisões.
- As mudanças estão em `src/urban-layout.js`, `src/city-layout.js`, `src/procedural-city.js`, `src/surface.js` e `extension/extension.cjs`. Os quatro testes de urbanismo passaram, incluindo a rota pela rotatória. A validação no desktop preservou todos os endereços ao aumentar o mapa de 13 para 101 e 501 arquivos, reabrir o aplicativo, remover 400 arquivos e recriá-los.

### Entrega da etapa 9

- `src/static-batch.js` agrupa geometria estática. A cidade compartilha modelos, reaproveita atores, elimina detalhes fora da câmera e usa volumes simplificados para prédios distantes em mapas grandes. A aproximação recupera a fachada e a prévia de código. O editor aguarda o fechamento anterior para abrir um novo arquivo.
- No cenário de 12 arquivos de `scripts/qa-urban-assets.cjs`, as chamadas de desenho passaram de 597 para 129. A cena final carregou 11 modelos e nove materiais fotográficos locais, sem requisições aos fornecedores. Os 50 hashes instalados conferem com o manifesto.
- `scripts/qa-urban-performance.cjs` registrou as medições abaixo no desktop instalado, em vista geral. O intervalo inclui o limitador de atualização quando o programa está parado. O teste contabiliza recursos da GPU e materiais, sem estimar o consumo de memória em bytes.

| Arquivos | Situação | Chamadas de desenho | Mediana | P95 | Texturas | Geometrias |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 13 | Inicial | 146 | 40 ms | 40,2 ms | 92 | 36 |
| 101 | Expansão | 66 | 40 ms | 40,2 ms | 92 | 50 |
| 501 | Expansão | 96 | 40 ms | 40,1 ms | 92 | 80 |
| 501 | Reabertura | 96 | 40 ms | 40,1 ms | 49 | 74 |
| 101 | Remoção | 96 | 40 ms | 40,1 ms | 49 | 74 |
| 501 | Restauração | 96 | 40 ms | 40,1 ms | 49 | 74 |

- A suíte geral passou em 73 de 73 casos. Depois passaram o teste de normalização de caminhos com barras diferentes, quatro de urbanismo e 11 da extensão. Foram exercitados Console, Library chamada pelo aplicativo, ASP.NET, WinForms, WPF, Blazor SSR com serviço C# e um aplicativo MAUI para Windows. O teste de MAUI usou 37 arquivos mapeados e comprovou o evento do contador com a saída “Clicked 1 time”. Uma primeira restauração de pacotes excedeu o tempo de teste. A repetição com pacotes disponíveis compilou e encerrou com código zero.
- O desktop passou nos testes de seleção 3D, navegação 2D, edição ao vivo, zoom até a linha, diagnósticos, entrada de console, tráfego por carga, explorador e inicializador. O motor instalado `4947051037edde0e` analisou o projeto local de referência com 17 arquivos, 138 símbolos e 196 relações. Todos os hashes originais foram preservados e o programa de referência não foi executado.
- Os relatórios de execução, capturas e perfis permanecem locais. As medições correspondem ao equipamento de teste em outubro de 2026. Projetos maiores e hosts móveis exigem validação própria. A instrumentação tem os limites descritos em `CSHARP-COMPATIBILITY.md`.
