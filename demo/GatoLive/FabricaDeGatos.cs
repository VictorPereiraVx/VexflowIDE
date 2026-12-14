namespace GatoLive;

public class FabricaDeGatos
{
    public Gato Criar(int numero)
    {
        // Esta instanciação cria a conexão para Gato.cs e um marcador no mapa.
        return new Gato(numero);
    }
}
