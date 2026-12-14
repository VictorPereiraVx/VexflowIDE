namespace FlowCity.Infrastructure;

public class PaymentGateway
{
    public async Task AuthorizeAsync(int orderId, decimal amount)
    {
        Console.WriteLine($"  · Autorizando pagamento de R$ {amount:F2}…");
        await Task.Delay(650);
        Console.WriteLine($"  ✓ Pagamento #{orderId} autorizado");
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
