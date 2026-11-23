-- AlterEnum
ALTER TYPE "KitStatus" ADD VALUE 'PACKED';
ALTER TYPE "KitEventType" ADD VALUE 'PACKED';
ALTER TYPE "KitEventType" ADD VALUE 'NOTE_UPDATED';

-- AlterTable
ALTER TABLE "Kit" ADD COLUMN "note" TEXT, ADD COLUMN "packedAt" TIMESTAMP(3);

-- User accounts removed: keep who did each past event as plain text
ALTER TABLE "KitEvent" ADD COLUMN "actor" TEXT;
UPDATE "KitEvent" e SET "actor" = u."fullName" FROM "User" u WHERE u."id" = e."userId";
ALTER TABLE "KitEvent" DROP CONSTRAINT "KitEvent_userId_fkey";
ALTER TABLE "KitEvent" DROP COLUMN "userId";
DROP TABLE "User";
