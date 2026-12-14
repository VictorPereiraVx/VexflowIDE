using GatoLive;

// Esta demonstração executa até você clicar em "Sair" ou "Parar" na cidade.
// Os botões enviam comandos para a entrada deste programa C# de verdade.
Console.WriteLine("Cidade dos gatos · novo / miar / erro / sair");
var cidade = new Cidade();
while (true)
{
    var comando = Console.ReadLine();
    if (comando is null or "sair") break;
    try { await cidade.ProcessarAsync(comando); }
    catch (Exception erro) { Console.WriteLine("Erro tratado: " + erro.Message); }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
