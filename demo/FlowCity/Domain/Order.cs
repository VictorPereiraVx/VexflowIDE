namespace FlowCity.Domain;

public record Order(int Id, string Customer, decimal Amount);

public class OrderValidator
{
    public void Validate(Order order)
    {
        if (order.Amount <= 0)
            throw new ArgumentOutOfRangeException(nameof(order.Amount),
                $"Pedido #{order.Id}: o valor deve ser maior que zero.");
        Console.WriteLine($"  ✓ Pedido #{order.Id} validado");
    }
}
// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
