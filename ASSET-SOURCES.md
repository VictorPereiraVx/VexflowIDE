# Assets importados da cidade

Os modelos e materiais abaixo foram baixados das fontes oficiais em 19/09/2026. São distribuídos localmente em `extension/webview/assets/imported`; a IDE não precisa acessar esses sites durante a visualização. Todos são CC0, sem compra, conta ou assinatura necessária. As licenças originais de Kenney e Quaternius estão na pasta `licenses`.

## Modelos

| Arquivo | Autor / fonte oficial | Preparação para a IDE |
| --- | --- | --- |
| `models/car.glb` | Kenney, [Car Kit 3.1](https://kenney.nl/assets/car-kit), modelo Sedan | Textura de paleta original embutida no GLB. 2.032 triângulos, rodas separadas. |
| `models/truck.glb` | Kenney, [Car Kit 3.1](https://kenney.nl/assets/car-kit), modelo Delivery | Textura de paleta original embutida no GLB. 2.476 triângulos, rodas separadas. |
| `models/person.glb` | Quaternius, [Ultimate Modular Men Pack](https://quaternius.com/packs/ultimatemodularcharacters.html), personagem Casual_2 | Conversão de glTF com buffer embutido para GLB, mantendo rig de 62 juntas e animações Idle, Idle_Neutral, Run e Walk. 5.776 triângulos. |

O pacote original Kenney foi obtido pelo [download oficial](https://kenney.nl/media/pages/assets/car-kit/1a312ec241-1775131960/kenney_car-kit.zip). O personagem veio do [arquivo disponibilizado pelo próprio Quaternius](https://drive.google.com/file/d/1Jn7kULNmrtqP8BUUL19h8MhbdOnwPFhv/view), dentro da pasta pública vinculada em sua página. Sua [licença original](https://drive.google.com/file/d/1TTvylHa1CsiJuHFWWiv6PFGhLM-aAH5z/view) também acompanha o pacote.

Os modelos têm estilo low-poly; não são digitalizações fotográficas. A geometria dos veículos e do personagem é importada. Bairros, lotes, ruas, edifícios e distribuição continuam sendo gerados a partir do projeto.

Os veículos apontam para +Z. Os quatro nós de roda usam nomes iniciados por `wheel-`; a rotação de rodagem é sobre X. O personagem aponta para +Z e suas animações são esqueléticas, exigindo clonagem que preserve o vínculo entre malha e rig (`SkeletonUtils.clone` em Three.js).

## Materiais de superfície

Cada material inclui imagens originais de 1.024 × 1.024 pixels para cor, rugosidade, altura e normal OpenGL. Cor usa sRGB; rugosidade, altura e normal representam dados lineares. A aplicação pode selecionar os canais necessários ao seu shader. Os valores `tile` no manifesto são escalas visuais para a cidade, não medidas do programa analisado.

| Material | Fonte oficial |
| --- | --- |
| Asfalto das ruas | [Asphalt 02 — Poly Haven](https://polyhaven.com/a/asphalt_02) |
| Tijolo das fachadas | [Brick Wall 001 — Poly Haven](https://polyhaven.com/a/brick_wall_001) |
| Reboco das fachadas | [Plastered Wall — Poly Haven](https://polyhaven.com/a/plastered_wall) |
| Concreto dos edifícios | [Concrete Wall 007 — Poly Haven](https://polyhaven.com/a/concrete_wall_007) |
| Pavimento das calçadas | [Brick Pavement — Poly Haven](https://polyhaven.com/a/brick_pavement) |
| Grama e solo dos parques | [Aerial Grass Rock — Poly Haven](https://polyhaven.com/a/aerial_grass_rock) |

A [licença da Poly Haven](https://polyhaven.com/license) permite usar, modificar e redistribuir os assets sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), inclusive incorporados em um produto. Os autores específicos e URLs de cada material estão no manifesto.

## Integridade e orçamento

`assets/imported/manifest.json` registra os caminhos, autores, fontes, licença, dimensões dos modelos, animações e SHA-256 de cada arquivo distribuído. O conjunto inicial de três modelos e seis materiais ocupa aproximadamente 15,6 MB em disco. Os downloads temporários originais ficam em `D:\VexflowIDE\asset-downloads`, fora do pacote instalado.

Os GLBs finais incorporam todas as imagens e buffers: não há dependências remotas nem arquivos de textura externos para os modelos. As transformações realizadas foram conversão de formato, incorporação da textura original dos veículos e seleção de quatro animações do personagem; não alteram a licença dos assets.
