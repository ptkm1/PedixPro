-- CreateTable
CREATE TABLE "OrganizationMonthlyInsight" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "reports" JSONB NOT NULL,
    "insight" JSONB NOT NULL,
    "model" TEXT NOT NULL,
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostUsd" DECIMAL(12,6),
    "source" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "generatedByUserId" TEXT,

    CONSTRAINT "OrganizationMonthlyInsight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationMonthlyInsight_organizationId_periodKey_key" ON "OrganizationMonthlyInsight"("organizationId", "periodKey");

-- CreateIndex
CREATE INDEX "OrganizationMonthlyInsight_organizationId_generatedAt_idx" ON "OrganizationMonthlyInsight"("organizationId", "generatedAt");

-- AddForeignKey
ALTER TABLE "OrganizationMonthlyInsight" ADD CONSTRAINT "OrganizationMonthlyInsight_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
