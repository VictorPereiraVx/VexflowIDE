using FlowCity.Domain;
using FlowCity.Infrastructure;

namespace FlowCity.Services;

public class OrderPipeline
{
    private readonly OrderValidator validator = new();
    private readonly PaymentGateway payments = new();
    private readonly Inventory inventory = new();

    public async Task StartAsync()
    {
        var orders = await FetchOrdersAsync();
        foreach (var order in orders)
        {
            try { await ProcessOrderAsync(order); }
            catch (ArgumentOutOfRangeException error)
            {
                Console.WriteLine($"  ✗ {error.Message}\n  O erro foi tratado; o próximo pedido continua.");
            }
            await Task.Delay(550);
        }
    }

    private async Task<Order[]> FetchOrdersAsync()
    {
        Console.WriteLine("Buscando pedidos…");
        await Task.Delay(600);
        return [new(101, "Ana", 149.90m), new(102, "Bruno", -25m), new(103, "Clara", 89m)];
    }

    private async Task ProcessOrderAsync(Order order)
    {
        Console.WriteLine($"\nProcessando #{order.Id} · {order.Customer}");
        await Task.Delay(400);
        validator.Validate(order);
        var total = CalculateTotal(order.Amount);
        await payments.AuthorizeAsync(order.Id, total);
        await inventory.ReserveAsync(order.Id);
        PrintReceipt(order, total);
    }

    private decimal CalculateTotal(decimal amount)
    {
        return decimal.Round(amount * 1.05m, 2);
    }

    private void PrintReceipt(Order order, decimal total)
    {
        Console.WriteLine($"  ✓ Recibo: {order.Customer} · R$ {total:F2}");
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
