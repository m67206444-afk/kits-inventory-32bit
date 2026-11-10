-- CreateEnum
CREATE TYPE "Zone" AS ENUM ('SERVICEABLE', 'UNSERVICEABLE');

-- CreateEnum
CREATE TYPE "KitStatus" AS ENUM ('SERVICEABLE', 'UNSERVICEABLE', 'REMOVED');

-- CreateEnum
CREATE TYPE "KitEventType" AS ENUM ('INTAKE', 'REPAIRED', 'FAULT_REPORTED', 'MOVED', 'REMOVED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL DEFAULT '',
    "clearance" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Slot" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "zone" "Zone" NOT NULL,
    "row" INTEGER NOT NULL,
    "col" INTEGER NOT NULL,
    "pairIndex" INTEGER,

    CONSTRAINT "Slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Kit" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "status" "KitStatus" NOT NULL,
    "faultDescription" TEXT,
    "intakeDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slotId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitEvent" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "type" "KitEventType" NOT NULL,
    "fromSlot" TEXT,
    "toSlot" TEXT,
    "note" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Slot_code_key" ON "Slot"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Slot_zone_row_col_key" ON "Slot"("zone", "row", "col");

-- CreateIndex
CREATE UNIQUE INDEX "Kit_serial_key" ON "Kit"("serial");

-- CreateIndex
CREATE UNIQUE INDEX "Kit_slotId_key" ON "Kit"("slotId");

-- CreateIndex
CREATE INDEX "Kit_status_idx" ON "Kit"("status");

-- CreateIndex
CREATE INDEX "KitEvent_kitId_createdAt_idx" ON "KitEvent"("kitId", "createdAt");

-- AddForeignKey
ALTER TABLE "Kit" ADD CONSTRAINT "Kit_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitEvent" ADD CONSTRAINT "KitEvent_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "Kit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitEvent" ADD CONSTRAINT "KitEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
