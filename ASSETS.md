# Inventário visual da Vexflow IDE

Estado atualizado em 14/10/2026: onze modelos importados, nove materiais fotográficos e dezoito receitas procedurais. Todos ficam no pacote local. Prédios continuam sendo gerados pelo código.

Os caminhos abaixo são relativos à raiz `VexflowIDE`. O diretório-base dos arquivos externos é `extension/webview/assets/imported/`. Na instalação atual, eles são copiados para `D:\VexflowIDE\extensions\vexflow.vexflow-core-0.1.0\webview\assets\imported\`. O carregamento é local e não consulta os fornecedores durante a execução.

## Modelos importados

| Modelo e função atual | Caminho local | Autor e fonte oficial | Licença |
| --- | --- | --- | --- |
| **Pessoa — Casual_2.** Representa instâncias e fluxo de chamadas sem carga grande conhecida. Rig de 62 juntas; animações `Idle`, `Idle_Neutral`, `Run` e `Walk`. | `extension/webview/assets/imported/models/person.glb` | Quaternius — [Ultimate Modular Men Pack](https://quaternius.com/packs/ultimatemodularcharacters.html) | CC0-1.0 |
| **Carro — Sedan.** Representa transporte de carga intermediária e chamadas HTTP. Quatro rodas animadas separadamente. | `extension/webview/assets/imported/models/car.glb` | Kenney — [Car Kit 3.1](https://kenney.nl/assets/car-kit) | CC0-1.0 |
| **Caminhão — Delivery.** Representa transporte de cargas maiores. Quatro rodas animadas separadamente. | `extension/webview/assets/imported/models/truck.glb` | Kenney — [Car Kit 3.1](https://kenney.nl/assets/car-kit) | CC0-1.0 |

A seleção visual está em `src/traffic-policy.js`: carro a partir de 4 KiB ou 16 elementos; caminhão a partir de 256 KiB ou 256 elementos. Esses limiares interpretam as medições disponíveis na telemetria. Criação de objeto continua representada por pessoa, e HTTP pode usar carro mesmo quando o volume não foi medido. A interface distingue volume conhecido, estimado ou não medido; o modelo visual por si só não comprova bytes enviados pela rede.

Todos os GLBs incorporam os buffers necessários. Os veículos incorporam a textura de paleta original do autor. O personagem conserva as cores originais e recebe materiais locais de pele e tecido. São modelos low-poly importados, não digitalizações fotográficas. A preparação dos formatos e os links dos downloads originais estão em [ASSET-SOURCES.md](ASSET-SOURCES.md).

## Materiais fotográficos importados

Cada linha representa quatro imagens JPEG de 1.024 × 1.024 pixels na pasta `extension/webview/assets/imported/textures/`. O prefixo listado recebe os sufixos `_Diffuse.jpg` (cor), `_Rough.jpg` (rugosidade), `_height.jpg` (altura) e `_nor_gl.jpg` (normal OpenGL). O shader atual usa cor, rugosidade e altura como relevo; o mapa normal está distribuído, mas não é utilizado por esse shader.

| Material / função | Prefixo dos arquivos locais | Autores registrados no manifesto | Fonte e licença |
| --- | --- | --- | --- |
| **Asfalto:** superfície das ruas e acessos | `textures/asphalt_02` | Rob Tuytel | [Asphalt 02 — Poly Haven](https://polyhaven.com/a/asphalt_02), CC0-1.0 |
| **Tijolo:** fachadas dos prédios | `textures/brick_wall_001` | Rob Tuytel, Dimitrios Savva | [Brick Wall 001 — Poly Haven](https://polyhaven.com/a/brick_wall_001), CC0-1.0 |
| **Reboco:** fachadas dos prédios | `textures/plastered_wall` | Amal Kumar | [Plastered Wall — Poly Haven](https://polyhaven.com/a/plastered_wall), CC0-1.0 |
| **Concreto:** edifícios e estruturas de concreto | `textures/concrete_wall_007` | Dario Barresi, Rico Cilliers, Charlotte Baglioni | [Concrete Wall 007 — Poly Haven](https://polyhaven.com/a/concrete_wall_007), CC0-1.0 |
| **Pavimento:** calçadas e lotes | `textures/brick_pavement` | Charlotte Baglioni | [Brick Pavement — Poly Haven](https://polyhaven.com/a/brick_pavement), CC0-1.0 |
| **Grama:** cobertura dos parques e terreno | `textures/aerial_grass_rock` | Rob Tuytel | [Aerial Grass Rock — Poly Haven](https://polyhaven.com/a/aerial_grass_rock), CC0-1.0 |

Os prefixos da tabela são relativos a `extension/webview/assets/imported/`. Os materiais repetem na superfície sem esticar proporcionalmente à altura de um prédio ou ao comprimento de uma rua. A geometria, a distribuição e a expansão da cidade continuam procedurais, derivadas do projeto; os mapas fotográficos apenas revestem essas superfícies.

## Dezoito receitas procedurais

As receitas são código próprio da Vexflow em `src/city-textures.js`, não downloads de terceiros. Elas geram localmente mapas de cor e dados de relevo/rugosidade em 256 × 256 pixels, com variações determinísticas. Não recebem a licença CC0 dos fornecedores externos; sua distribuição acompanha o código da IDE.

| Grupo | Receitas existentes | Função |
| --- | --- | --- |
| Fachadas e coberturas | `brick`, `concrete`, `stone`, `plaster`, `metal`, `roof` | Tijolos, concreto, pedra, reboco, metal e telhados. |
| Ruas e terreno | `asphalt`, `paving`, `grass`, `soil` | Asfalto, pavimento, gramado e solo dos lotes e parques. |
| Vegetação e madeira | `leaves`, `bark`, `wood` | Folhagem, troncos e superfícies de madeira de árvores e mobiliário gerados. |
| Vidro e elementos móveis | `glass`, `fabric`, `skin`, `rubber`, `paint` | Vidros, roupas, pele, pneus e superfícies pintadas. |

As seis receitas correspondentes aos materiais fotográficos permanecem disponíveis como alternativa local durante o carregamento ou se um arquivo importado não puder ser carregado. A malha dos prédios é produzida em `src/building-shapes.js`; ruas, vegetação e mobiliário atuais são produzidos em `src/procedural-city.js`. Nenhum edifício ou bairro completo é importado pronto.

## Integridade e licença dos fornecedores

O arquivo `extension/webview/assets/imported/manifest.json` é a fonte estruturada deste inventário. Ele registra caminhos, URLs oficiais e de download, autores, licença, metadados dos modelos e hashes SHA-256. O pacote anterior tinha 30 arquivos; a tabela de complementos abaixo descreve a expansão para 50 arquivos. Bytes e hashes atuais estão no manifesto.

As licenças acompanham o pacote em `extension/webview/assets/imported/licenses/`:

- `KENNEY-CC0.txt`: licença original do Car Kit.
- `QUATERNIUS-CC0.txt`: licença original do Ultimate Modular Men Pack.
- `POLYHAVEN-CC0.txt`: identificação das texturas e referência à [licença oficial da Poly Haven](https://polyhaven.com/license).

Todos os assets externos atuais usam [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Não foi necessário contratar assinatura nem comprar licenças. Os créditos foram preservados no inventário mesmo quando a licença não exige atribuição.

## Complementos da etapa 5

| Asset e função | Arquivo local em `extension/webview/assets/imported/` | Fonte / autor / licença |
| --- | --- | --- |
| Carvalho, pinheiro e arbusto: lotes e parques | `models/treeOak.glb`, `treePine.glb`, `bush.glb` | [Nature Kit](https://kenney.nl/assets/nature-kit), Kenney, CC0-1.0 |
| Banco: parques e calçadas | `models/bench.glb` | [Furniture Kit](https://kenney.nl/assets/furniture-kit), Kenney, CC0-1.0 |
| Poste, placa Pare, semáforo e contêiner de lixo | `models/streetLamp.glb`, `stopSign.glb`, `trafficLight.glb`, `dumpster.glb` | [City Kit Roads](https://kenney.nl/assets/city-kit-roads), Kenney, CC0-1.0 |
| Telhado cerâmico | `textures/roof_tiles_14_{diff,rough,disp}.jpg` | [Roof Tiles 14](https://polyhaven.com/a/roof_tiles_14), Rob Tuytel / Poly Haven, CC0-1.0 |
| Metal industrial | `textures/metal_plate_{diff,rough,disp}.jpg` | [Metal Plate](https://polyhaven.com/a/metal_plate), Rob Tuytel / Poly Haven, CC0-1.0 |
| Terra dos lotes | `textures/brown_mud_03_{diff,rough,disp}.jpg` | [Brown Mud 03](https://polyhaven.com/a/brown_mud_03), Rob Tuytel / Poly Haven, CC0-1.0 |

Os três novos materiais têm cor, rugosidade e altura em 1K. Vidro mantém material e reflexos gerados localmente. Árvores conservam as malhas do autor e recebem materiais de folhas/casca; modelos com paleta mantêm a textura original incorporada. O preparo em `scripts/import-urban-assets.py` embute as imagens referenciadas nos GLBs; não baixa prédios prontos. Os arquivos de licença originais dos três packs acompanham o pacote. O manifesto registra URLs dos arquivos baixados, altura de normalização e SHA-256.

O manifesto atualizado inventaria 50 arquivos. `tests/asset-integrity.test.cjs` verifica todos os hashes e a ausência de dependências externas dos GLBs. `tests/imported-assets.test.cjs` mantém o teste de 160 poses do personagem. `scripts/qa-urban-assets.cjs` verifica carregamento real no desktop, modelos, texturas e ausência de solicitações aos fornecedores durante o uso. A escala visual dos modelos é normalizada pela altura, em unidades do mundo.
