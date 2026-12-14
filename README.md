<p align="center">
  <img src="extension/assets/mark.svg" width="64" alt="">
</p>
<h1 align="center">Vexflow IDE</h1>
<p align="center">
  Uma IDE para Windows que transforma projetos C# em cidades 3D.<br>
  Clique em um prédio para editar o arquivo. Execute o projeto para seguir as chamadas pelas ruas.
</p>
<p align="center">
  Criada por <a href="https://github.com/VictorPereiraVx"><strong>Victor Pereira</strong></a> ·
  <a href="#teste-com-o-gatolive">Demonstração</a> ·
  <a href="#instalação">Instalação</a> ·
  <a href="docs/GUIA.md">Guia completo</a>
</p>

[![Cidade 3D da Vexflow com o explorador à esquerda e edifícios de diferentes alturas agrupados por pasta](docs/cidade.png)](docs/cidade.png)

## Explore o projeto

Cada pasta forma um bairro e cada arquivo ocupa um lote. Você escolhe o que define a altura dos prédios. Experimente trocar a contagem de linhas pela de métodos e veja quais arquivos ganham destaque. Ao criar arquivos, a cidade cresce e preserva o endereço dos prédios existentes.

<details>
<summary><strong>Ver o mapa 2D e as dependências</strong></summary>

Na aba **Mapa**, aproxime a câmera para passar das pastas aos métodos. Selecione um arquivo e abra **Estrutura** para descobrir quem o utiliza e quais arquivos fazem parte do mesmo conjunto.

[![Mapa 2D com arquivos XAML e o código associado no painel Estrutura](docs/mapa.png)](docs/mapa.png)

</details>

<details>
<summary><strong>Ver como abrir uma linha no editor</strong></summary>

Na aba **Cidade 3D**, clique em um prédio. O editor aparece abaixo do mapa. Use **Aproximar** e a roda do mouse para revelar a prévia. Clique em uma linha para ir direto a ela.

[![Prévia de Boot.cs sobre o prédio e a linha selecionada no editor abaixo do console](docs/editor.png)](docs/editor.png)

</details>

## Teste com o GatoLive

Abra **⋯ → Demonstração · GatoLive** e pressione <kbd>F5</kbd>. Digite os comandos no console, um por vez. Clique em cada pergunta para conferir o resultado e abrir o código correspondente.

<details>
<summary><kbd>novo</kbd> &nbsp; De onde vem o primeiro gato?</summary>

[`Cidade.cs`](demo/GatoLive/Cidade.cs) pede um gato à [fábrica](demo/GatoLive/FabricaDeGatos.cs). Quando a fábrica executa `new Gato(numero)`, um morador aparece junto ao prédio de `Gato.cs`.

</details>

<details>
<summary><kbd>miar</kbd> &nbsp; O que acontece se você criar dois gatos?</summary>

Se já criou um gato, digite `novo` mais uma vez e depois `miar`. O [laço em Cidade.cs](demo/GatoLive/Cidade.cs) chama [MiarAsync](demo/GatoLive/Gato.cs) para cada gato. Abra o histórico para ver as duas chamadas e os identificadores de cada instância.

</details>

<details>
<summary><kbd>erro</kbd> &nbsp; Qual prédio fica vermelho?</summary>

Com pelo menos um gato, o caminho passa por [Cidade](demo/GatoLive/Cidade.cs), [Gato](demo/GatoLive/Gato.cs) e [Veterinario](demo/GatoLive/Veterinario.cs). A consulta sem agendamento dispara uma exceção proposital. Abra **Histórico → Origem** para chegar à linha do erro.

Reinicie a demonstração e digite `erro` antes de criar um gato. Desta vez, a exceção ocorre em `Cidade.cs` e a chamada nem chega ao veterinário.

</details>

Digite `sair` para encerrar. O [programa da demonstração](demo/GatoLive/Program.cs) trata as exceções e continua aceitando comandos.

## Como ler o tráfego

| Na cidade | No programa |
| --- | --- |
| Pedestre | Criação de instância ou chamada com carga pequena ou desconhecida |
| Carro | A partir de 4 KiB ou 16 itens. Chamadas HTTP compatíveis usam pelo menos um carro |
| Caminhão | A partir de 256 KiB ou 256 itens |
| Anel azul | Passeio decorativo durante a execução, sem evento no histórico |
| Luz âmbar ou vermelha | Aviso ou erro. O painel de problemas abre a localização disponível |

A Vexflow mede buffers e coleções que consegue observar. [Como a carga é calculada](PAYLOAD-METRICS.md) · [Como os prédios crescem](CITY-METRICS.md)

## Instalação

Para compilar a IDE a partir do código-fonte, use **Windows x64**, **Node.js 24**, **SDK .NET 10** e o compilador do **.NET Framework 4.x**. O instalador atual usa a unidade `D:`.

```powershell
git clone https://github.com/VictorPereiraVx/VexflowIDE.git
cd VexflowIDE
npm ci
npm run build:webview
dotnet publish engine/Vexflow.Engine.csproj -c Release -o engine-publish
```

**[Conclua a instalação do VSCodium e do inicializador no Windows](docs/GUIA.md#compilar-a-partir-do-repositório)**. A IDE usa Code OSS e aceita extensões compatíveis do Open VSX. Os modelos e as texturas da cidade já vêm no repositório.

O perfil da Vexflow desativa o modo restrito. Abra projetos de confiança. O motor compila uma cópia do código e o programa executado mantém as permissões do seu usuário.

<details>
<summary><strong>Quais projetos C# foram testados?</strong></summary>

Os testes incluem Console, bibliotecas chamadas por aplicativos, ASP.NET, WinForms, WPF, Blazor com renderização no servidor e MAUI para Windows. O rastreamento acompanha métodos instrumentados. Quando a instrumentação impede a compilação, a IDE tenta executar a cópia original e indica que o mapa ficará estático.

[Compatibilidade e limites](CSHARP-COMPATIBILITY.md) · [Testes e medições](PLANO_IMPLEMENTACAO.md)

</details>

**Vexflow IDE © 2026 [Victor Pereira · @VictorPereiraVx](https://github.com/VictorPereiraVx)**

[Autoria](AUTHORS.md) · [Componentes de terceiros](THIRD-PARTY.md) · [Modelos, texturas e licenças](ASSETS.md)
