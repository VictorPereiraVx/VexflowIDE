namespace GatoLive;

public class Gato
{
    public int Numero { get; }
    private readonly Veterinario veterinario = new();

    public Gato(int numero) { Numero = numero; }

    public async Task MiarAsync()
    {
        await Task.Delay(600);
        Console.WriteLine($"Gato #{Numero}: miau!");
    }

    public async Task VisitarVeterinarioAsync()
    {
        await Task.Delay(400);
        veterinario.Examinar(Numero);
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
