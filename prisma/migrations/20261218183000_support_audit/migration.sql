CREATE TABLE "support_audit" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "distributorId" TEXT,
    "userId" TEXT,
    "requestId" TEXT,
    "active" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_audit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_audit_createdAt_idx" ON "support_audit"("createdAt");
CREATE INDEX "support_audit_actorId_idx" ON "support_audit"("actorId");
