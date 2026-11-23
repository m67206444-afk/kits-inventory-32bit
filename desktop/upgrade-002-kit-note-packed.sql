-- Kit status note (optional) and the packing date for kits packed for evacuation ("נארז לפינוי").
-- Enum values are stored as TEXT in SQLite, so the new PACKED / NOTE_UPDATED values need no DDL.
ALTER TABLE "Kit" ADD COLUMN "note" TEXT;
ALTER TABLE "Kit" ADD COLUMN "packedAt" DATETIME;
