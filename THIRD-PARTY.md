# Componentes

- **Code OSS** — Microsoft, licença MIT. Editor, explorador e host de extensões. [Código e licença](https://github.com/microsoft/vscode).
- **VSCodium 1.135.06055** — compilação aberta do Code OSS. [Distribuição](https://github.com/VSCodium/vscodium). As licenças da aplicação-base são mantidas em `app/resources/app/LICENSE.txt` e nas pastas originais.
- **Electron / Chromium** — runtime desktop; `app/LICENSES.chromium.html` e demais avisos da distribuição-base são preservados.
- **Three.js 0.185.1** — MIT; renderização local do mapa. A licença está incluída em `extension/webview/THREE-LICENSE.txt`.
- **Microsoft.CodeAnalysis / CSharp (Roslyn)** — MIT. [Licença](https://github.com/dotnet/roslyn/blob/main/License.txt). Assemblies distribuídos com o SDK .NET usado no build.
- **C# (muhammad-sammy)** — extensão livre compatível com VS Code; suas licenças e componentes permanecem no diretório da extensão. [Projeto](https://github.com/muhammadsammy/free-vscode-csharp).

O Outrider serviu como referência conceitual para navegação por mapa e zoom. Seus binários e seu motor não são incluídos nesta IDE.

Code-to-City, CodeCity e CodeCharta serviram como referências conceituais para as métricas da cidade procedural. As fontes e as fórmulas próprias da Vexflow estão em `CITY-METRICS.md`. Nenhum código desses três visualizadores foi incorporado.

A cidade usa modelos CC0 de **Kenney** (carro, caminhão, vegetação e mobiliário) e **Quaternius** (personagem animado), além de nove materiais fotográficos PBR CC0 do **Poly Haven**. Licenças, fontes, autores e adaptações constam em [ASSETS.md](ASSETS.md) e `extension/webview/assets/imported/licenses`. O manifesto inclui SHA-256 dos arquivos. As texturas procedurais próprias continuam nos demais materiais e como alternativa local; o céu também é gerado pelo código Vexflow.
