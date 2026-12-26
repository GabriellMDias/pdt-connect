-- Only new keyed creations record an intent. Existing inboxes and receipts stay untouched.
CREATE TABLE "PendingCostCenterTypeNotification" (
    "costCenterTypeId" INTEGER NOT NULL,
    "requestId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingCostCenterTypeNotification_pkey" PRIMARY KEY ("costCenterTypeId"),
    CONSTRAINT "PendingCostCenterTypeNotification_costCenterTypeId_fkey"
        FOREIGN KEY ("costCenterTypeId") REFERENCES "CostCenterType"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PendingCostCenterTypeNotification_requestId_key"
    ON "PendingCostCenterTypeNotification"("requestId");
