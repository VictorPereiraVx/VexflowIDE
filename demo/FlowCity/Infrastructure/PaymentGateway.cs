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
