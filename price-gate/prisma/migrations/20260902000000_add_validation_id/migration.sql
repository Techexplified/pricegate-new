ALTER TABLE "AppSettings" ADD COLUMN "validationId" TEXT;

CREATE UNIQUE INDEX "AppSettings_validationId_key" ON "AppSettings"("validationId");
