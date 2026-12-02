-- Critério "Pedidos entregues" + timestamps imutáveis dos eventos do pedido.

ALTER TYPE "CommissionPayableCriterion" ADD VALUE IF NOT EXISTS 'DELIVERED';

ALTER TABLE "Order" ADD COLUMN "emittedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "invoicedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "deliveredAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "settledAt" TIMESTAMP(3);

CREATE INDEX "Order_organizationId_emittedAt_idx" ON "Order"("organizationId", "emittedAt");
CREATE INDEX "Order_organizationId_invoicedAt_idx" ON "Order"("organizationId", "invoicedAt");
CREATE INDEX "Order_organizationId_deliveredAt_idx" ON "Order"("organizationId", "deliveredAt");
CREATE INDEX "Order_organizationId_settledAt_idx" ON "Order"("organizationId", "settledAt");
