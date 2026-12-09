-- Snapshot do custo unitário no item do pedido (novas vendas). Pedidos antigos ficam null.

ALTER TABLE "OrderItem" ADD COLUMN "unitCost" DECIMAL(12,2);
