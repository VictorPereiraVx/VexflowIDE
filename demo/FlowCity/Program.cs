using FlowCity.Services;

// Clique em "Executar" na cidade à direita.
// A luz verde segue chamadas REAIS; um pedido inválido acende seu caminho em vermelho.
Console.WriteLine("Vexflow IDE · Cidade de pedidos\n");
var pipeline = new OrderPipeline();
await pipeline.StartAsync();
Console.WriteLine("\nFluxo concluído. Explore os eventos e clique em um edifício para abrir seu código.");
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
