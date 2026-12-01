-- AlterTable
ALTER TABLE "CompanyApplication" ADD COLUMN     "boothNumber" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CompanyApplication_forSeasonId_boothNumber_key" ON "CompanyApplication"("forSeasonId", "boothNumber");
