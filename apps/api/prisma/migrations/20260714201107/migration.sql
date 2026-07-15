-- DropForeignKey
ALTER TABLE "MobileDevice" DROP CONSTRAINT "MobileDevice_provisionedByUserId_fkey";

-- AddForeignKey
ALTER TABLE "MobileDevice" ADD CONSTRAINT "MobileDevice_provisionedByUserId_fkey" FOREIGN KEY ("provisionedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
