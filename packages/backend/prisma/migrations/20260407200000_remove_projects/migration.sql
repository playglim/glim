-- DropForeignKey
ALTER TABLE "Level" DROP CONSTRAINT "Level_projectId_fkey";

-- AlterTable: add stylePrompt to Level (with default so existing rows survive)
ALTER TABLE "Level" ADD COLUMN "stylePrompt" TEXT NOT NULL DEFAULT '';

-- Copy stylePrompt from Project to Level
UPDATE "Level" SET "stylePrompt" = "Project"."stylePrompt"
FROM "Project" WHERE "Level"."projectId" = "Project"."id";

-- AlterTable: drop projectId from Level
ALTER TABLE "Level" DROP COLUMN "projectId";

-- DropTable
DROP TABLE "Project";
