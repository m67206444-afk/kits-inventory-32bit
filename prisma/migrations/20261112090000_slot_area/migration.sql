-- DropIndex
DROP INDEX "Slot_zone_row_col_key";

-- AlterTable
ALTER TABLE "Slot" ADD COLUMN     "area" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "Slot_area_idx" ON "Slot"("area");

