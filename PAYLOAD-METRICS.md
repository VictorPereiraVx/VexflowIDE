# Pessoas, carros e caminhões no fluxo C#

A cidade usa a carga **observada em uma chamada real** para escolher a representação do transporte. Não estima carga a partir do nome de uma classe ou método. Uma instância continua sendo uma instância: criar um objeto não o transforma permanentemente em um caminhão. Uma chamada que transporta dados pode usar um veículo.

Na interface, os limites são:

- Pessoa: nenhuma medida de carga disponível, ou carga abaixo dos limites seguintes.
- Carro: pelo menos **4 KiB observados/estimados** ou **16 itens**.
- Caminhão: pelo menos **256 KiB observados/estimados** ou **256 itens**.

Chamadas HTTP têm porte mínimo de carro para indicar a ligação com um serviço externo, mesmo quando o volume é desconhecido. Esse caso é identificado como volume não medido no tooltip; respostas grandes já materializadas podem usar caminhão.

Esses limites servem à visualização e não representam largura de banda, duração de processamento, alocação de memória ou tamanho do objeto inteiro. O motor envia as medidas; a interface aplica a classificação.

## O que o motor mede

| Valor recebido pelo método | Medida | Base |
| --- | --- | --- |
| `byte[]` | Número exato de bytes do buffer (`LongLength`) | `byte-array` |
| `string` | `Length × 2`, estimativa dos caracteres UTF-16 | `string-utf16` |
| Outros arrays, inclusive multidimensionais | Quantidade de elementos; sem ler os elementos | `array-items` |
| Instância exata de `List<T>` da biblioteca padrão | `ICollection.Count`; sem enumerar | `bcl-list-items` |
| Instância exata de `Dictionary<TKey,TValue>` da biblioteca padrão | Quantidade de entradas; sem enumerar | `bcl-dictionary-items` |
| DTO de um assembly do projeto instrumentado | Agregação limitada dos campos de referência armazenados, inclusive backing fields de auto-properties | `dto-fields` |

`byte[]` e `string` não preenchem o campo de quantidade de itens. Assim, um buffer de 256 bytes não vira um caminhão por conter 256 elementos. Arrays de outros tipos e coleções têm quantidade de itens, sem conversão fictícia para bytes.

Uma string não tem tamanho de rede conhecido apenas por existir em memória: UTF-8, JSON, compressão e protocolos podem alterar seu tamanho. Por isso a estimativa UTF-16 tem uma identificação própria. Cabeçalhos e overhead de objetos também não são contabilizados.

DTOs são reconhecidos somente em assemblies que contêm o runtime injetado pelo motor. A leitura usa `FieldInfo.GetValue`, não executa propriedades ou getters. Campos estáticos, ponteiros, valores ref-like e campos de tipo valor não são explorados. Streams, tarefas, delegates, coleções arbitrárias, iteradores e tipos externos não são inspecionados por dentro.

## Limites e preservação do programa

Cada chamada observa no máximo **8 argumentos de referência seguros**, **16 campos no total** e **2 níveis de DTO**. Há um cache limitado a 256 tipos, que guarda metadados de campos, nunca seus valores. Ciclos e referências repetidas são detectados por identidade, sem chamar `Equals` ou `GetHashCode` do usuário. A mesma referência é contada uma vez dentro da medição da chamada.

A medição acontece no início do corpo de métodos, construtores, funções locais e accessors instrumentáveis. Ela lê os parâmetros já avaliados pelo C#: não repete expressões do ponto de chamada, não muda a ordem dos argumentos e não lê parâmetros `out`, `ref`, `in`, genéricos ou ref-like. Quando nenhum parâmetro seguro existe, não é emitido payload. Construtores primários e outras construções sem entrada instrumentada continuam sujeitos aos limites descritos em `CSHARP-COMPATIBILITY.md`.

Falhas de inspeção resultam em medição parcial. Getters de usuário, `IEnumerable`, streams, serializadores e corpos HTTP não são executados para descobrir tamanho. Nenhum conteúdo de argumento, nome de campo, URL, header ou dado de buffer entra na telemetria de carga.

As quantidades de coleções refletem o instante observado; alterações concorrentes feitas pelo próprio programa podem mudar esses valores logo depois. Como qualquer instrumentação, a medição e a gravação de eventos têm custo. O limite de exploração mantém esse custo independente do tamanho dos buffers e coleções.

## HTTP

`externalEnter` marca a operação HTTP real, mas não inventa o volume do pedido. Em `externalExit`, uma `Task<T>` concluída com sucesso pode fornecer uma medida de seu **resultado já materializado**. Por exemplo, `GetByteArrayAsync` fornece o tamanho exato do array retornado e `GetStringAsync` fornece a estimativa UTF-16 do texto retornado.

O motor devolve a tarefa original ao programa. Só lê `Result` quando o estado já é `RanToCompletion`; não lê resultado ou exceção de tarefas com falha/canceladas e não consome `HttpResponseMessage.Content`. Isso não mede bytes na rede. Operações cujo volume não é conhecido continuam sem medida de carga.

## Formato do evento

Exemplo de um método recebendo um buffer de 256 KiB:

```json
{
  "kind": "enter",
  "payload": {
    "known": true,
    "bytes": 262144,
    "items": null,
    "basis": "byte-array",
    "partial": false,
    "byteBasis": "exact"
  }
}
```

`known` indica que existe alguma observação segura. `partial` indica valores desconhecidos, parâmetros não observados, ciclos/referências repetidas ou limites de exploração. `bytes` e `items` podem ser `null`; nunca devem ser interpretados como zero nesses casos. `byteBasis` é `exact`, `utf16-estimate`, `mixed` ou `null`. `basis` pode ser `mixed`, `empty` ou `unknown` além das bases da tabela. Os inteiros são limitados ao intervalo exato do JavaScript.

O evento `create` preserva a identidade do objeto e não armazena sua carga. O evento `enter` do construtor pode medir os argumentos reais da criação.

## Verificação

`tests/payload.test.cjs` executa projetos descartáveis reais e verifica buffers, arrays, coleções, DTO com backing field e ciclo, getters que lançariam exceção, ausência de serialização de conteúdo, avaliação única de argumentos, `ref`/`out`/ponteiros/`Span<T>`/genéricos, indexers e respostas HTTP locais. A saída do programa e os arquivos originais são preservados nos testes.


## Movimento visual

Pessoas percorrem 3,2 unidades/s, carros 7 e caminhões 5,5. O trajeto segue as mesmas curvas das ruas. Essa velocidade organiza a leitura visual e não mede o tempo de processamento ou a taxa real de transferência. A política de porte continua baseada apenas nos bytes/itens observados, com volume desconhecido explicitamente desconhecido; frequência não inventa tamanho de payload.

Até oito passeios ambientes, com anel azul, circulam a 1,4 unidade/s durante execução instrumentada. O hover informa “Passeio ambiente · sem evento de código”. Não entram nos contadores de chamadas, instâncias, transportes medidos ou histórico. Pausa congela movimentos e parada remove os passeios. Execução sem rastreamento mantém mapa estático. Instâncias registradas continuam sendo marcadores de criação, sem alegar que o objeto está vivo no GC.
