-- Impressão automática do pedido ao liberar (configuração da org).

CREATE TYPE "OrderPrintFormat" AS ENUM ('A4', 'MM80');

ALTER TABLE "Organization" ADD COLUMN "printOrderOnRelease" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Organization" ADD COLUMN "printOrderOnReleaseFormat" "OrderPrintFormat" NOT NULL DEFAULT 'A4';
