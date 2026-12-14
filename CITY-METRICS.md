# Como o código constrói a cidade

A Vexflow usa uma implementação própria, inspirada nas métricas de cidades de software. Cada arquivo relevante do projeto .NET é um prédio. Pastas e subpastas delimitam bairros aninhados, com contornos coloridos. Métodos e atributos alteram as dimensões do prédio; não criam imóveis fictícios. Espaços livres viram praças. Ruas, prédios e coberturas são gerados pelo código. Árvores, bancos, pessoas e veículos usam modelos locais.

## Referências pesquisadas

- **Code-to-City**, de Nacho / hubinoretros: o autor descreve arquivos como prédios e linhas de código como altura. A extensão também apresenta categorias arquiteturais e visualização de problemas. [Descrição do autor](https://dev.to/hubinoretros/i-built-a-vs-code-extension-that-turns-your-codebase-into-an-interactive-3d-city-27g7), [extensão](https://marketplace.visualstudio.com/items?itemName=Nacho.code-to-city).
- **CodeCity**, Wettel e Lanza: classes como prédios, pacotes como bairros, número de métodos (NOM) na altura e número de atributos (NOA) na base. A Vexflow agrega as classes por arquivo e usa uma escala própria. [Artigo original](https://www.inf.usi.ch/lanza/Downloads/Wett2008a.pdf).
- **CodeCharta**: arquivos como prédios, diretórios como distritos e seleção de métricas para área, altura e cor. [Documentação das métricas](https://codecharta.com/docs/visualization/user-controls/metrics/).
- **Outrider**: referência para navegação com zoom e hierarquia visual de pastas, arquivos e elementos internos. A aba Mapa mantém essa forma de explorar o código. [Projeto](https://electricjack.github.io/outrider-ide/).

Não há código desses visualizadores incorporado nesta implementação. As fórmulas abaixo são da Vexflow; não são uma reprodução exata das escalas dos projetos de referência.

## Métricas reais do C#

Roslyn lê a árvore sintática de cada arquivo, inclusive a versão ainda não salva no editor:

- **L — linhas de código**: linhas ocupadas por tokens, incluindo chaves. Linhas vazias, comentários e diretivas de pré-processador não aumentam L. Conteúdo desativado pelo pré-processador não entra na contagem. `physicalLines` registra separadamente todas as linhas.
- **M — métodos**: métodos, construtores, destrutores, operadores, conversões e funções locais. Um arquivo com instruções top-level recebe uma unidade adicional. Acessores de propriedades não contam novamente como métodos.
- **A — atributos**: variáveis de campos, propriedades e eventos. É uma adaptação por arquivo da ideia de NOA, incluindo membros estáticos.
- **C — complexidade sintática aproximada**: `max(1, M)` mais ocorrências de `if`, `for`, `foreach`, `while`, `do`, `catch`, ternário, rótulos `case`, braços de switch-expression, `&&`, `||` e `??`. Não é uma medição padronizada de complexidade ciclomática por grafo de controle.

## Arquivos que não são C#

Configurações, interfaces e recursos usam tamanho salvo em bytes e, quando conhecido, número de linhas de texto. Não recebem métricas Roslyn. A forma básica usa `S = log2(1 + bytes / 1024)`, largura `6 + min(4, √S)`, profundidade `0,88 × largura` e altura `min(20, 3 + 0,3 × √linhas + 0,18 × S)`; linhas desconhecidas contribuem zero. Esta base funciona também para C# muito grande sem métricas disponíveis. O seletor de métricas C# não altera esses prédios. O rótulo usa o papel semântico quando identificado, com evidências disponíveis em **Estrutura**. O papel escolhe a família arquitetônica quando há evidência; sem papel específico permanece uma variação geral.

## Papéis e conjuntos

O classificador acrescenta tipos, membros, dependências e referências a cada arquivo, com ajustes limitados às dimensões e detalhes. Um arquivo pode ter vários papéis; o rótulo usa o principal e sinaliza indícios fracos. O painel **Estrutura** permite consultar evidências e abrir arquivos relacionados. [Regras e limites](CSHARP-COMPATIBILITY.md#papéis-relações-e-conjuntos-de-arquivos).

Partes de tipos partial, formulários/Designer/recursos e XAML/code-behind podem compartilhar um conjunto. O layout reserva lotes próximos dentro da pasta original e desenha uma delimitação discreta, tanto no 2D quanto no 3D. Nenhum anexo perde sua seleção individual. Conjuntos que atravessam pastas têm segmentos em seus respectivos bairros. Uma alteração de papel atualiza rótulos e geometria. A posição urbana dos arquivos existentes permanece; conjuntos novos podem ter segmentos para respeitar os endereços já salvos.

## Modos de crescimento

O seletor discreto no canto inferior esquerdo troca o critério:

| Modo | Altura H | Área-base B |
| --- | --- | --- |
| Evolução, padrão | `3 + 0,9 × √L` | `30 + 3 × M + 1,2 × A` |
| CodeCity | `3 + 3,3 × √M` | `28 + 3 × A` |
| Complexidade | `3 + 2,2 × √C` | `28 + 0,15 × L` |

Unidades são do mundo 3D. A largura é `min(14, 1,07 × √B)`; a profundidade é `min(14, √B / 1,07)`. A altura é limitada a 55 para preservar a navegação. Cada andar visual corresponde a aproximadamente 2,4 unidades de altura. Os números exatos continuam disponíveis ao passar o mouse sobre o prédio, mesmo após o limite visual.

O lote mede 26 × 26. A altura e a área mudam dentro do lote; posições são preservadas ao adicionar/remover arquivos e ao reabrir o projeto. A análise ocorre após aproximadamente 650 ms sem digitação e a altura se ajusta com uma transição de 950 ms. Apagar código também reduz o prédio. Não há pontuação artificial por teclas ou tempo de uso.

As seis variações gerais são: residencial com sacadas e telhado, fachada de vidro, terraços com jardins, industrial com coberturas e chaminés, art déco com volumes escalonados e torres conectadas. Na ausência de papel específico, a família é escolhida por um hash estável do caminho do arquivo; prédios podem repetir, mas o conjunto varia em silhueta, fachadas, cores e cobertura. As métricas continuam determinando as dimensões. Editar o conteúdo não sorteia outra arquitetura.

Novos arquivos aumentam a quantidade de lotes, ruas e bairros. O terreno reserva a extensão já alcançada enquanto o número de arquivos cresce. Se a câmera continua no enquadramento geral, ela acompanha a expansão; após uma navegação manual, **Home** enquadra novamente. Remover arquivos mantém a reserva espacial, convertendo lotes vazios em espaços urbanos; recriar o mesmo caminho reutiliza seu endereço.

## Pessoas, veículos e execução

Uma entrada real de método ou construtor escolhe pedestre, carro ou caminhão conforme a carga observada nos parâmetros. Os limites de carro são 4 KiB ou 16 itens; os de caminhão são 256 KiB ou 256 itens. Quantidades desconhecidas não são tratadas como bytes medidos. Uma criação de instância representa a identidade do objeto com uma pessoa. Os detalhes estão em `PAYLOAD-METRICS.md`. O personagem importado percorre o trajeto com animação esquelética. Carros e caminhões importados percorrem as ruas, sem atravessar o interior dos lotes, e suas rodas giram. Chamadas dentro do mesmo arquivo e entradas de métodos sem chamador conhecido geram um percurso local junto ao prédio. Instâncias observadas recebem identificadores e moradores nas calçadas. Moradores representam criações registradas, não objetos comprovadamente vivos no coletor de lixo.

Exceções iluminam os prédios e o caminho capturado em vermelho. O histórico permite inspecionar a sequência e abrir os arquivos. A animação percorre a distância a 3,2 unidades/s para pessoas, 7 para carros e 5,5 para caminhões, com duração mínima de 1,2 s: o evento chega durante a execução, mas a velocidade do pedestre **não mede a duração da chamada**. Uma função curta pode terminar antes de o pedestre completar seu trajeto.

O console integrado abre abaixo da cidade ao executar pelo **▶ / F5**. Saídas de `Console.Write` aparecem mesmo sem quebra de linha. Enter ou **↵** encaminha uma linha, inclusive vazia, para a entrada do processo C#. Cada `Console.ReadLine()` resolvido por Roslyn registra um evento somente depois de receber a linha, sem guardar seu conteúdo nesse evento; isso também anima projetos inteiros em um único `Program.cs`. Enquanto aguarda entrada, trajetos medidos terminam e até oito passeios decorativos continuam, com anéis azuis e indicação de ambiente sem evento. Esses passeios não incrementam histórico ou contadores de telemetria, param com a execução e congelam na pausa. O console é de entrada/saída por linhas; não é um shell CMD nem oferece um terminal TTY completo (`Console.ReadKey`, aplicações de tela inteira ou captura automática de um processo iniciado fora da Vexflow).

Chamadas assíncronas resolvidas por Roslyn a **HttpClient / HttpMessageInvoker** criam o prédio **Serviço HTTP**, com saída e retorno observados por veículos. Os carros têm carroceria pintada, vidros, pneus e rodas que giram durante o trajeto. Cada carro corresponde a um evento HTTP real; o passeio ambiente é separado visualmente da execução medida. A instrumentação devolve a mesma Task ao programa; não substitui seu resultado, identidade, cancelamento ou exceção. Não registra URL, cabeçalhos ou corpo da requisição nos eventos externos. O prédio agrega essas chamadas; não descobre nem inspeciona o código de servidores remotos. Chamadas síncronas, acesso condicional `?.`, bibliotecas HTTP de terceiros, bancos, sockets diretos e outros protocolos não recebem essa integração externa nesta versão.

Durante uma execução a cidade conserva o snapshot compilado para que os identificadores e o histórico não mudem sob o programa. Edições posteriores entram ao atualizar o mapa ou executar novamente. Não há Hot Reload. O desenho limita viajantes (pedestres e veículos) simultâneos a 180 e moradores a 300 para manter a interação; o histórico registra até 50 mil eventos na interface e o arquivo de rastreamento permanece no disco.

## Controles

- Arraste com o botão esquerdo para orbitar; botão direito para mover; roda para zoom. WASD e setas também deslocam a câmera quando a cidade está em foco.
- **Home** ou o botão de enquadrar mostra o projeto. O botão **⊞** mostra a vista de cima; **☾** alterna a iluminação.
- Clique no prédio para abrir seu arquivo abaixo. **×** fecha a edição e amplia a cidade.
- **Mapa** mantém a visualização 2D, com zoom progressivo até o código. **Cidade 3D** retorna ao mundo procedural.

## Texturas locais

Há 18 receitas de superfície em `src/city-textures.js`: tijolo, concreto, pedra, reboco, metal, telha, asfalto, pavimento, grama, terra, folhas, casca, madeira, vidro, tecido, pele, borracha e pintura. Cada receita gera uma imagem de cor e outra que combina relevo e rugosidade, de 256 × 256 pixels, com sementes determinísticas. Variantes das fachadas dependem do caminho do arquivo, sem novos sorteios durante a edição.

A projeção em três eixos mantém a escala dos materiais nas fachadas, ruas e terrenos, sem esticar uma única imagem pelo prédio inteiro. Pessoas e veículos usam coordenadas locais para que tecidos e pintura acompanhem seus movimentos. Os mapas são compartilhados e reutilizados após mudanças de métricas; filtros mipmap e anisotrópicos reduzem cintilação à distância. A iluminação inclui um céu gerado localmente para reflexos. Não é necessário baixar materiais durante o uso. A instalação inclui nove conjuntos fotográficos PBR 1K do Poly Haven, usados sobre a geometria gerada: asfalto, tijolo, reboco, concreto, pavimento, grama, telha, metal e solo. Seus mapas de cor, rugosidade e relevo substituem os materiais correspondentes após carregar; as demais superfícies continuam procedurais.

Os modelos importados de pessoa (Quaternius), carro e caminhão (Kenney) são repetidos como peças da cidade, mantendo a construção de bairros, edifícios e ruas derivada do código. As animações correspondem a eventos reais; o porte do veículo descreve a carga observada, sem inferir o tamanho integral de uma classe pelo nome. Modelos são low-poly, enquanto as texturas de chão e fachadas são fotográficas. Consulte `ASSET-SOURCES.md`.


## Arquitetura semântica e urbanismo estável

Entrada → cívico; controller → pórtico; serviço → escritório; modelo → residencial; repositório → armazém; interface → pavilhão; UI → galeria; configuração → controle; build → estação; recurso → depósito; infraestrutura → industrial; documentação → biblioteca. A mesma família admite variações por hash do caminho.

Após a dimensão-base, campos/propriedades acrescentam `0,13 × √contagem` à largura; tipos acrescentam `0,22 × √tipos` à profundidade; dependências acrescentam `0,15 × √dependências` à profundidade e até cinco equipamentos de cobertura. Até três tipos adicionais produzem aletas de fachada e `0,35` de largura por tipo. Referências recebidas acrescentam até `1,8` de altura (`0,25 × log2(1+n)`), bytes até duas unidades (`0,08 × log2(1+bytes/1024)`). Limites finais: 14 × 14 × 55. Profundidade de pasta varia o rodapé e declarações controlam colunas das famílias cívicas. Os detalhes são limitados para caber no lote.

O urbanismo aplica um deslocamento suave limitado a 2,8 unidades em cada eixo: X depende de seno de Z e Z de seno de X. Ruas e tráfego usam o mesmo amostrador; a transformação não dobra a malha. Eixos a cada quatro quadras são avenidas mais largas e seus cruzamentos têm rotatórias. Áreas livres alternam parques, praças circulares e estacionamento; parques têm pequenas elevações. É uma malha deformada controlada, não uma simulação de tráfego ou de relevo geográfico.

Endereços inteiros por caminho são armazenados no estado do workspace da extensão, fora do projeto. Criação procura um lote livre próximo da pasta/conjunto. Exclusões deixam reservas limitadas; renomeações feitas pelo explorador da IDE transferem a reserva. Renomeações externas sem evento do editor são tratadas como remoção/criação. A vista 2D mantém seu próprio agrupamento por pastas e pode reorganizar páginas para caber na tela.

Cidade/bairro/prédio/código têm níveis de detalhe. Prédios distantes usam volumes compartilhados; ao aproximar voltam as fachadas completas. A prévia mostra até 22 linhas reais e abre a linha selecionada no editor. Erros distantes preservam cor e marcador, sem exigir partículas para todos os prédios.
