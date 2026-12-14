namespace FlowCity.Infrastructure;

public class Inventory
{
    public async Task ReserveAsync(int orderId)
    {
        await Task.Delay(450);
        Console.WriteLine($"  ✓ Estoque reservado para #{orderId}");
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
