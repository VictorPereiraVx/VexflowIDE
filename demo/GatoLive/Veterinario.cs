namespace GatoLive;

public class Veterinario
{
    public void Examinar(int numero)
    {
        // Erro proposital para você ver o trajeto ficar vermelho.
        throw new InvalidOperationException($"Gato #{numero}: a consulta não foi agendada.");
    }
}
