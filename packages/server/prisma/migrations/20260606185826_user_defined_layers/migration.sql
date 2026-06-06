-- Align updatedAt with the schema (no DB-side default; Prisma manages @updatedAt)
ALTER TABLE "Level" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- Create Layer table
CREATE TABLE "Layer" (
    "id" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "opacity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "parallax" DOUBLE PRECISION NOT NULL DEFAULT 1,
    CONSTRAINT "Layer_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Layer" ADD CONSTRAINT "Layer_levelId_fkey"
    FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Layer_levelId_idx" ON "Layer"("levelId");

ALTER TABLE "Level" ADD COLUMN "spawnLayerId" TEXT;
ALTER TABLE "Tile" ADD COLUMN "layerId" TEXT;
ALTER TABLE "CollisionShape" ADD COLUMN "layerId" TEXT;

-- Every level gets a Main layer (order 1, between Background 0 and Foreground 2)
INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), l."id", 'Main', 1 FROM "Level" l;

-- Background / Foreground only for levels that actually used them
INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), t."levelId", 'Background', 0
FROM "Tile" t WHERE t."layer" = 'BACKGROUND' GROUP BY t."levelId";

INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), t."levelId", 'Foreground', 2
FROM "Tile" t WHERE t."layer" = 'FOREGROUND' GROUP BY t."levelId";

-- Repoint tiles to their layer (join on the stable order value, not the display name)
UPDATE "Tile" t SET "layerId" = ly."id"
FROM "Layer" ly
WHERE ly."levelId" = t."levelId"
  AND ly."order" = CASE t."layer"
      WHEN 'BACKGROUND' THEN 0
      WHEN 'FOREGROUND' THEN 2
      ELSE 1 END;

-- Collisions and spawn attach to Main (order 1)
UPDATE "CollisionShape" c SET "layerId" = ly."id"
FROM "Layer" ly WHERE ly."levelId" = c."levelId" AND ly."order" = 1;

UPDATE "Level" l SET "spawnLayerId" = ly."id"
FROM "Layer" ly WHERE ly."levelId" = l."id" AND ly."order" = 1;

ALTER TABLE "Level" ADD CONSTRAINT "Level_spawnLayerId_fkey"
    FOREIGN KEY ("spawnLayerId") REFERENCES "Layer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enforce and clean up
ALTER TABLE "Tile" ALTER COLUMN "layerId" SET NOT NULL;
ALTER TABLE "CollisionShape" ALTER COLUMN "layerId" SET NOT NULL;

ALTER TABLE "Tile" ADD CONSTRAINT "Tile_layerId_fkey"
    FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CollisionShape" ADD CONSTRAINT "CollisionShape_layerId_fkey"
    FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Tile" DROP COLUMN "layer";
DROP TYPE "TileLayer";
