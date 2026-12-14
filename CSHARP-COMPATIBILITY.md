# Compatibilidade C# do Vexflow

Verificação em Windows, SDK .NET 10.0.302. O mapa e a execução são capacidades diferentes. Nenhuma IDE consegue executar qualquer projeto C# sem seus SDKs, runtimes, dependências e, em alguns casos, seu host específico.

## Mapeamento

O mapa usa Roslyn para C# e um catálogo compartilhado para outros formatos .NET. Cada arquivo relevante vira um prédio; as pastas formam bairros e as métricas são obtidas do código. Classes, interfaces, structs, records, enums, métodos, construtores, propriedades, acessores, operadores e funções locais aparecem como símbolos. Um arquivo não precisa compilar para aparecer no mapa.

- Console, bibliotecas, ASP.NET, WPF e WinForms são reconhecidos como fontes C#.
- Fontes Unity, MAUI e code-behind Blazor também podem ser mapeadas sem instalar seus hosts. Isso não significa que esses aplicativos possam ser executados pelo botão Executar.
- Em projetos avaliáveis, `DefineConstants`, símbolos do framework (`NET9_0`, `NET10_0`, etc.), imports implícitos e arquivos Compile são consultados no MSBuild. O ramo ativo de `#if` é respeitado.
- Projetos com múltiplos frameworks usam o primeiro framework declarado. Ele deve estar instalado; não há seleção visual de framework nesta versão.
- Quando um projeto não pode ser avaliado, os arquivos continuam sendo analisados por sintaxe. Em `scan --syntax-only`, configurações de build não são executadas.
- Binários de dependências não viram código-fonte. A descoberta recursiva ignora exatamente as pastas `bin`, `obj`, `.git`, `.vs`, `.vexflow`, `.outrider` e `node_modules`, além do armazenamento de execuções da Vexflow quando fica dentro da raiz aberta. `packages` e `TestResults` não são excluídas só pelo nome. Código produzido por source generators durante a compilação não recebe prédios próprios.
- `.razor`, `.xaml`, shaders e outras linguagens não são interpretados como C#. O code-behind `.cs` é mapeado.

### Descoberta de pastas e identidade

`ProjectInventory.cs` produz um único inventário ordenado para a varredura de projetos e fontes. Arquivos C# físicos aparecem mesmo quando um `.csproj` os remove de `Compile`; presença no mapa não significa participação no build. A identidade de cada prédio usa o caminho completo relativo à raiz aberta, com `/` como separador (`file:ProjetoA/Services/User.cs`). Homônimos em outras pastas e projetos permanecem distintos. O ID do prédio não depende da quantidade de código; IDs de símbolos incluem a posição sintática e podem mudar quando o texto é reorganizado.

Pastas comuns não têm limite de profundidade definido pelo indexador. Junctions/links internos de diretórios são percorridos pelo destino canônico, uma única vez; aliases e ciclos não duplicam prédios. Links de arquivos internos conservam seu nome lógico, pois `Alias.cs` pode apontar para `Source.txt`. Links para fora da raiz e links quebrados são registrados em `map.discovery.issues`, sem importar outras árvores silenciosamente. Fontes `Compile` externas também são informadas durante a avaliação MSBuild. Abrir a raiz comum pode permitir visualizar os arquivos externos; manter caminhos de aliases na cópia executável continua dependendo da estrutura do projeto e não é uma garantia de execução para todo projeto com links.

O atributo `ReparsePoint` sozinho não exclui mais pastas: pastas gerenciadas pelo OneDrive podem ter esse atributo sem serem links. Essa distinção foi revisada no código; a hidratação de arquivos somente na nuvem não foi testada e depende do Windows/OneDrive. Uma pasta ou arquivo ilegível produz um aviso de descoberta incompleta, mantendo os irmãos legíveis no mapa. A cópia de execução falha explicitamente se não puder copiar um item, em vez de executar com uma cópia silenciosamente incompleta.

A extensão acompanha criação, alteração, exclusão e renomeação de fontes/pastas na raiz ativa; `.CS` é aceito independentemente de caixa. Arquivos de projeto/build, configurações, interfaces e recursos também geram prédios; alterações salvas invalidam o contexto do mapa. A cidade representa a primeira pasta do workspace, explicitada nos avisos quando há múltiplas raízes. Projetos existentes dentro dessa pasta são descobertos recursivamente. A posição urbana ao adicionar arquivos ainda pode se reorganizar; a persistência espacial ampliada é planejada na etapa 8.

Verificações adicionais: `node --test tests/discovery.test.cjs` e `node scripts/qa-discovery.cjs`. As fixtures cobrem 12 níveis, caminhos com acentos/espaços, nomes repetidos, extensão em maiúsculas, pastas úteis antes filtradas, fontes fora de `Compile`, junctions/ciclos, link externo/quebrado, arquivo bloqueado e criação/renomeação/exclusão.

## Inventário de arquivos .NET

O catálogo `extension/file-types.json`, também incorporado ao motor, reconhece:

| Grupo | Formatos |
| --- | --- |
| Código | `.cs`, incluindo `.Designer.cs` e code-behind |
| Projeto e build | `.csproj`, `.sln`, `.slnx`, `.props`, `.targets` |
| Configuração | JSON/JSONC, XML, `.config`, `.settings`, `.editorconfig`, `.globalconfig` |
| Interface | XAML/AXAML, Razor, CSHTML, HTML, CSS/SCSS/SASS/LESS, JS/TS e variantes |
| Recursos | `.resx`, `.resw`, `.resources`, texto/CSV, SVG, imagens, fontes e mídia |
| Dependências e apoio | DLLs locais, Markdown, Dockerfile, LICENSE, NOTICE, `.gitignore` |

Quando a avaliação MSBuild funciona, itens físicos dentro da raiz declarados em `Compile`, `Content`, `None`, `EmbeddedResource`, `Resource`, `Page`, `ApplicationDefinition`, `MauiImage`, `MauiFont`, `MauiAsset`, `AdditionalFiles` e `Reference` também podem entrar, inclusive com extensão desconhecida. `HintPath` de referências locais é considerado. Os filtros de caches continuam valendo; NuGet/global SDK e arquivos externos não são importados para dentro da cidade. O mesmo arquivo pertence a um único prédio, com uma lista de projetos/tipos de item. No modo estático sem avaliação, somente o catálogo é usado; participação no build não é presumida.

Cada registro tem tipo, categoria básica, linguagem, bytes no disco, origem, projetos e estado da prévia. `Designer.cs` é identificado como código de designer. Os demais formatos não recebem métodos, complexidade ou símbolos C# fictícios. Razor/XAML aparecem como arquivos de interface; seus trechos C# embutidos ainda não são analisados nem instrumentados. DLLs são recursos binários, sem decompilação. O mapa não executa conteúdo HTML/SVG nem desserializa objetos de `.resx`.

Prévias são limitadas a **65.536 caracteres por arquivo**. Textos até **2 MiB** são lidos para contar linhas; acima disso, só um prefixo de até 256 KiB é decodificado e o total de linhas fica desconhecido. C# acima de 2 MiB permanece como arquivo selecionável sem análise Roslyn/metrics nesta varredura. Imagens, fontes, mídia, DLLs e `.resources` fornecem metadados, sem ler seu corpo para o mapa. UTF-8 e UTF-16/32 com BOM são reconhecidos; codificações inválidas/conteúdo binário recebem aviso. Esses são limites do inventário, não uma promessa de limite global de memória ou de instrumentação; otimização ampla pertence à etapa 9.

Selecionar um arquivo textual abre o editor real abaixo da cidade; binários usam a abertura/visualização nativa disponível, com Salvar desativado na barra da cidade. O editor acessa o arquivo completo, sujeito aos próprios limites. Rascunhos textuais pequenos atualizam a prévia e C# atualiza suas métricas; tamanho em bytes continua sendo o tamanho salvo. Arquivos grandes atualizam os metadados ao salvar. Watchers acompanham formatos conhecidos e arquivos adicionais já presentes no mapa. Em projetos avaliados por MSBuild, a criação de um arquivo desconhecido também reavalia os itens, permitindo incluir recursos cobertos por globs de `None`/`Content`. Sem avaliação MSBuild, formatos desconhecidos continuam fora do catálogo.

Validação: `tests/project-files.test.cjs` cobre formatos mistos, origem MSBuild, metadados binários, limites, BOM, rascunhos e mapa estático. `scripts/qa-project-files.cjs` verifica abertura e edição no executável instalado, imagem, mudanças no disco e execução Console descartável.

## Papéis, relações e conjuntos de arquivos

`SemanticMap.cs` combina declarações Roslyn, formatos, contexto MSBuild e relações entre fontes. O painel **Estrutura**, disponível ao abrir um arquivo, apresenta todos os papéis encontrados e suas evidências. O rótulo do prédio usa o papel principal; a prioridade visual não elimina os demais.

| Papel | Evidência usada |
| --- | --- |
| Entrada | Instruções top-level ou assinatura válida de `static Main` |
| Controller | Herança MVC ou atributo ApiController, com contexto de namespace |
| Interface visual | Herança WinForms/WPF/MAUI/Blazor reconhecida; formato de interface ou vínculo com conjunto XAML/WinForms |
| Interface | Declaração C# `interface` |
| Infraestrutura | Contratos conhecidos de infraestrutura e uso de tipos como HttpClient/Stream/IDbConnection |
| Serviço | Registro AddScoped/AddTransient/AddSingleton com contexto de injeção de dependências; convenção de nome + contrato + métodos apenas como indício |
| Repositório | Tipos de persistência associados a chamadas de persistência; convenção nome + contrato + chamadas apenas como indício |
| Modelo | Record/enum ou estrutura de campos/propriedades sem métodos declarados |
| Projeto/build, configuração, recurso | Formato e categoria do inventário |
| Código geral | Evidência insuficiente para um papel mais específico |

**Confirmado** identifica uma declaração, formato ou vínculo explícito observado; não garante a correção do programa. **Provável** indica inferência contextual, como framework sem assembly disponível ou comportamento de persistência. **Indício** identifica convenções fracas. O nome do arquivo sozinho nunca comprova controller, serviço ou repositório. Arquivos multifunção preservam vários papéis.

O motor cria compilações auxiliares por projeto com os fontes de `Compile`, imports globais avaliados e referências explícitas entre projetos dentro da raiz. Fontes fora de Compile recebem um escopo sintático separado. A análise semântica usa assemblies da plataforma do motor, sem restaurar pacotes, executar assemblies do projeto ou rodar source generators. O inventário anterior ainda pode avaliar MSBuild. Frameworks/assemblies NuGet ausentes, código gerado e condicionais de outros targets podem limitar vínculos; isso aparece como aviso. Referências ambíguas ou não resolvidas não viram conexões inventadas.

Tipos têm nome qualificado, projeto, linha, espécie, campos, propriedades e métodos declarados. O painel lista membros e relações **Usa / Referenciado por**, com navegação ao arquivo e à linha; mostra até 100 itens de cada lista. Relações estáticas não geram tráfego de execução. O rastreador existente conserva seu próprio contrato de eventos.

Conjuntos são formados por tipo partial qualificado no mesmo projeto, metadado MSBuild `DependentUpon`, ou `x:Class` ligando XAML à classe partial. Recurso `.resx` de mesmo nome só se associa quando há evidência de formulário WinForms; esse vínculo é provável. Homônimos em projetos/namespaces diferentes e declarações partial de espécies incompatíveis ficam separados. XML é lido com DTD e resolução externa desativadas. Prévias incompletas não são usadas para associar XAML.

Cada arquivo conserva caminho, ID, prédio e seleção individual. Arquivos relacionados em pastas diferentes permanecem em seus bairros, com segmentos do mesmo conjunto, em vez de alterar a hierarquia original. O papel também escolhe a família arquitetônica e os detalhes da geometria; a inspeção mantém evidências e limites.

Com o programa parado, edições C# pequenas recalculam métricas e depois reavaliam papéis/relações de todos os fontes, incluindo rascunhos abertos. Há debounce e descarte de respostas de revisões antigas. Criação/renomeação/exclusão reindexam o inventário. Durante execução, permanece o snapshot compilado. Não há interpretação de C# embutido em Razor nem garantia universal de classificação ou execução.

Verificações: `tests/semantics.test.cjs`, `tests/extension-discovery.test.cjs` e `scripts/qa-structure.cjs`.

## Compilação e execução

O motor executa um projeto `.csproj` Exe/WinExe ou Web. `OutputType` herdado de `Directory.Build.props` é reconhecido. Bibliotecas são mapeadas e podem ser rastreadas quando chamadas por um aplicativo, mas não são executáveis por conta própria.

Cada execução cria uma cópia privada em `D:\VexflowIDE\runs\<id>\workspace` na instalação padrão. Instrumentação e arquivos de suporte só são escritos nessa cópia. O original não é reformatado ou reescrito. **Isso não é uma sandbox:** o aplicativo continua tendo os acessos normais do usuário e pode gravar arquivos, chamar serviços e produzir outros efeitos reais.

O grafo de instrumentação contém apenas o aplicativo escolhido e seus `ProjectReference` avaliados. Um projeto de exemplo inválido ao lado não impede sua execução. Referências de código/projetos fora da pasta aberta exigem abrir a pasta que contém a solução inteira.

Se a versão da linguagem ou alguma construção não aceitar a instrumentação, o motor restaura os bytes originais na cópia e compila novamente. Ele avisa `VEXFLOW_TRACE_FALLBACK` e, se a compilação original funcionar, executa **sem rastreamento**. O mapa continua disponível, mas nenhuma atividade é inventada. Se o código original também não compilar, os erros reais são exibidos e o aplicativo não é iniciado.

## Rastreamento real

Métodos com corpo, construtores explícitos, operadores, funções locais comuns e acessores geram eventos de entrada/saída e exceções. Chamadas entre projetos preservam identidade de objetos e o caminho do chamador. `async`/`await`, aliases de `Task`, `ValueTask`, ref returns, structs e records foram exercitados em fixtures reais.

`Console.ReadLine()` gera um evento após consumir uma linha, inclusive vazia. O conteúdo da entrada não vai para o evento de telemetria. A saída de `Console.Write` aparece sem precisar terminar em quebra de linha. O console aceita entrada de texto e comandos de parada, mas não é um terminal TTY completo: `Console.ReadKey`, interfaces ANSI interativas e controle de cursor têm limitações.

Chamadas assíncronas reconhecidas de `HttpClient`/`HttpMessageInvoker` geram saída, retorno e falha de serviço. Isso não inclui automaticamente sockets, bancos, filas, processos externos ou o interior do servidor remoto. A tarefa original é devolvida intacta; URLs, cabeçalhos e corpos não entram na telemetria.

Limites atuais do rastreamento:

- Iteradores com `yield`, inclusive iteradores assíncronos e funções locais iteradoras, são mapeados, preservados e sinalizados como sem rastreamento próprio. Métodos instrumentados que eles chamam ainda produzem eventos.
- Expression trees usadas por LINQ são mantidas intactas; inserir chamadas de telemetria nelas alteraria a estrutura que provedores interpretam. Lambdas não ganham um símbolo de entrada próprio; métodos instrumentados chamados por callbacks continuam visíveis.
- Construtores primários e código gerado implicitamente pelo compilador não recebem um ponto de entrada separado. Instâncias de classes criadas em expressões reconhecidas podem gerar eventos de criação.
- O modelo semântico auxiliar não é um carregador completo de todos os assemblies NuGet. Casos não resolvidos podem deixar de reconhecer uma criação ou chamada externa. A compilação real continua sendo feita pelo MSBuild do projeto.
- Instrumentação adiciona custo de execução e escrita de eventos. Ela não é apropriada para medir desempenho absoluto, garantir tempo real estrito ou observar cada instrução.
- Bibliotecas antigas, .NET Framework, Unity, MAUI, mobile, jogos e builds personalizados podem precisar de workloads/hosts específicos ou cair no modo sem rastreamento. Eles não são declarados universalmente compatíveis.

## Verificações reproduzíveis

Execute `dotnet publish engine/Vexflow.Engine.csproj -c Release -o engine-publish` e `node --test tests/engine.test.cjs tests/compatibility-language.test.cjs tests/compatibility-projects.test.cjs`.

As fixtures são descartáveis e não executam o projeto real de referência. WPF e WinForms criam somente suas próprias janelas de teste e as encerram automaticamente. Os testes cobrem:

| Família | Verificação |
| --- | --- |
| Console | Prompt sem newline, entrada vazia/normal, entrada enfileirada, parada do processo |
| C# moderno | Records, record struct, construtor primário, ref struct, ref return, patterns, callback, expressão LINQ, alias Task, ValueTask, iterator e async iterator |
| Bibliotecas | Mapeamento isolado e chamada real App → Library com identidade e caminho |
| Configuração MSBuild | OutputType herdado, múltiplos frameworks, símbolos condicionais, irmão inválido não referenciado |
| ASP.NET | API minimal real, requisição HTTP loopback e evento do método do serviço |
| Windows desktop | WPF e WinForms compilados, mapeados e executados com message loop real; botão próprio acionado por PerformClick/RaiseEvent, handler com enter/exit confirmado e janela encerrada pelo dispatcher |
| Blazor | Página SSR servida localmente com rastreamento de um método C# chamado pelo componente |
| MAUI para Windows | Aplicativo de teste WinUI com XAML, janela real, atualização de contador e evento registrado pelo motor |
| Hosts externos | Fontes Unity mapeadas. Execução mobile e Unity não validada |
| Limites | Linguagem C# antiga executada por fallback explícito; código original inválido continua falhando corretamente |
| Isolamento de arquivos | Hashes das fontes preservados; storage de execuções dentro da pasta aberta não é copiado recursivamente |

Referências primárias: [seleção de framework no dotnet run](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-run), [restrições de expression trees](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/compiler-messages/expression-tree-restrictions), e os targets `AddImplicitDefineConstants` do SDK .NET instalado.


## Diagnósticos e navegação

Diagnósticos sintáticos Roslyn e saídas do build mantêm severidade, código, arquivo completo relativo à raiz, linha e coluna. O painel apresenta o trecho conhecido e abre esse ponto. Arquivos homônimos não são intercambiáveis. Rascunhos atualizam e removem o estado sintático anterior.

Exceções observadas usam StackTrace com PDB portátil e diretivas `#line` para retornar a localização original. Só são navegáveis como origem quando o caminho corresponde exatamente a um arquivo do mapa; ausência de símbolo não autoriza adivinhar uma linha. O caminho de chamadas observado continua disponível separadamente. Avisos usam âmbar; erro usa vermelho, luz e partículas próximas limitadas.

Em projetos multitarget no Windows, um alvo `-windows` é preferido quando existe; nos demais casos permanece o primeiro alvo declarado. Workloads e runtimes continuam sendo requisitos do projeto. Não há emulação de hosts mobile ou de serviços externos.
