namespace GatoLive;

public class FabricaDeGatos
{
    public Gato Criar(int numero)
    {
        // Esta instanciação cria a conexão para Gato.cs e um marcador no mapa.
        return new Gato(numero);
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
