-- User accounts were removed. Each event keeps the name of who did it (copied into "actor"),
-- then the User table and the event -> user link are dropped.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_KitEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kitId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromSlot" TEXT,
    "toSlot" TEXT,
    "note" TEXT,
    "actor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KitEvent_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "Kit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_KitEvent" ("id", "kitId", "type", "fromSlot", "toSlot", "note", "actor", "createdAt")
  SELECT e."id", e."kitId", e."type", e."fromSlot", e."toSlot", e."note", u."fullName", e."createdAt"
  FROM "KitEvent" e LEFT JOIN "User" u ON u."id" = e."userId";
DROP TABLE "KitEvent";
ALTER TABLE "new_KitEvent" RENAME TO "KitEvent";
CREATE INDEX "KitEvent_kitId_createdAt_idx" ON "KitEvent"("kitId", "createdAt");
DROP TABLE "User";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
