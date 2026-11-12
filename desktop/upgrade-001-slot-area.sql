-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Slot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT '',
    "zone" TEXT NOT NULL,
    "row" INTEGER NOT NULL,
    "col" INTEGER NOT NULL,
    "pairIndex" INTEGER
);
INSERT INTO "new_Slot" ("code", "col", "id", "pairIndex", "row", "zone") SELECT "code", "col", "id", "pairIndex", "row", "zone" FROM "Slot";
DROP TABLE "Slot";
ALTER TABLE "new_Slot" RENAME TO "Slot";
CREATE UNIQUE INDEX "Slot_code_key" ON "Slot"("code");
CREATE INDEX "Slot_area_idx" ON "Slot"("area");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

