namespace FlowCity.Infrastructure;

public class Inventory
{
    public async Task ReserveAsync(int orderId)
    {
        await Task.Delay(450);
        Console.WriteLine($"  ✓ Estoque reservado para #{orderId}");
    }
}
