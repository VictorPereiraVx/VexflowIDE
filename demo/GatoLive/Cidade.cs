namespace GatoLive;

public class Cidade
{
    private readonly List<Gato> gatos = [];
    private readonly FabricaDeGatos fabrica = new();

    public async Task ProcessarAsync(string comando)
    {
        if (comando == "novo")
        {
            var gato = fabrica.Criar(gatos.Count + 1);
            gatos.Add(gato);
            Console.WriteLine($"Gato #{gato.Numero} chegou à cidade.");
        }
        else if (comando == "miar")
        {
            foreach (var gato in gatos) { await gato.MiarAsync(); }
            if (gatos.Count == 0) Console.WriteLine("Crie um gato primeiro.");
        }
        else if (comando == "erro")
        {
            if (gatos.Count == 0) throw new InvalidOperationException("A cidade ainda não tem gatos.");
            await gatos[^1].VisitarVeterinarioAsync();
        }
        else Console.WriteLine("Comandos: novo / miar / erro / sair");
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
