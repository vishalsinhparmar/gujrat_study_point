ALTER TYPE "EditorialAction" ADD VALUE 'FEATURED';
ALTER TYPE "EditorialAction" ADD VALUE 'UNFEATURED';

CREATE TABLE "HomepageFeature" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "contentId" UUID,
    CONSTRAINT "HomepageFeature_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "homepage_single_slot" CHECK ("id" = 1),
    CONSTRAINT "HomepageFeature_contentId_fkey" FOREIGN KEY ("contentId")
        REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "HomepageFeature_contentId_key" ON "HomepageFeature"("contentId");
INSERT INTO "HomepageFeature" ("id") VALUES (1);
