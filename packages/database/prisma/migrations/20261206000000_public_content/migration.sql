-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('gu', 'en');

-- CreateEnum
CREATE TYPE "ContentKind" AS ENUM ('JOB', 'EXAM', 'RESULT', 'SCHEME', 'EMPLOYEE', 'ARTICLE', 'STUDY', 'GK', 'CURRENT_AFFAIRS');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "Content" (
    "id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentTranslation" (
    "contentId" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL,
    "locale" "Locale" NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "title" VARCHAR(250) NOT NULL,
    "summary" TEXT NOT NULL,
    "paragraphs" TEXT[],
    "seoTitle" VARCHAR(250),
    "seoDescription" TEXT,
    "imageAlt" VARCHAR(250),
    "details" JSONB,

    CONSTRAINT "ContentTranslation_pkey" PRIMARY KEY ("contentId","locale")
);

-- CreateTable
CREATE TABLE "Recruitment" (
    "contentId" UUID NOT NULL,
    "vacancies" INTEGER,
    "opensAt" TIMESTAMPTZ(3),
    "deadline" TIMESTAMPTZ(3),
    "notificationUrl" TEXT,
    "applicationUrl" TEXT,

    CONSTRAINT "Recruitment_pkey" PRIMARY KEY ("contentId")
);

-- CreateTable
CREATE TABLE "ExamDetails" (
    "contentId" UUID NOT NULL,
    "examAt" TIMESTAMPTZ(3),

    CONSTRAINT "ExamDetails_pkey" PRIMARY KEY ("contentId")
);

-- CreateTable
CREATE TABLE "StudyDocument" (
    "contentId" UUID NOT NULL,
    "mediaId" UUID NOT NULL,

    CONSTRAINT "StudyDocument_pkey" PRIMARY KEY ("contentId")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficialSource" (
    "id" UUID NOT NULL,
    "contentId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "verifiedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "OfficialSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryTranslation" (
    "categoryId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "name" VARCHAR(160) NOT NULL,

    CONSTRAINT "CategoryTranslation_pkey" PRIMARY KEY ("categoryId","locale")
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" UUID NOT NULL,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TagTranslation" (
    "tagId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "name" VARCHAR(160) NOT NULL,

    CONSTRAINT "TagTranslation_pkey" PRIMARY KEY ("tagId","locale")
);

-- CreateTable
CREATE TABLE "_ContentToTag" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_ContentToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_CategoryToContent" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_CategoryToContent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "Content_status_kind_publishedAt_id_idx" ON "Content"("status", "kind", "publishedAt", "id");

-- CreateIndex
CREATE INDEX "Content_status_publishedAt_id_idx" ON "Content"("status", "publishedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Content_id_kind_key" ON "Content"("id", "kind");

-- CreateIndex
CREATE INDEX "ContentTranslation_locale_contentId_idx" ON "ContentTranslation"("locale", "contentId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentTranslation_locale_kind_slug_key" ON "ContentTranslation"("locale", "kind", "slug");

-- CreateIndex
CREATE INDEX "StudyDocument_mediaId_idx" ON "StudyDocument"("mediaId");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "OfficialSource_contentId_url_key" ON "OfficialSource"("contentId", "url");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryTranslation_locale_slug_key" ON "CategoryTranslation"("locale", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "TagTranslation_locale_slug_key" ON "TagTranslation"("locale", "slug");

-- CreateIndex
CREATE INDEX "_ContentToTag_B_index" ON "_ContentToTag"("B");

-- CreateIndex
CREATE INDEX "_CategoryToContent_B_index" ON "_CategoryToContent"("B");

-- AddForeignKey
ALTER TABLE "ContentTranslation" ADD CONSTRAINT "ContentTranslation_contentId_kind_fkey" FOREIGN KEY ("contentId", "kind") REFERENCES "Content"("id", "kind") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recruitment" ADD CONSTRAINT "Recruitment_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamDetails" ADD CONSTRAINT "ExamDetails_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyDocument" ADD CONSTRAINT "StudyDocument_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyDocument" ADD CONSTRAINT "StudyDocument_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialSource" ADD CONSTRAINT "OfficialSource_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryTranslation" ADD CONSTRAINT "CategoryTranslation_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TagTranslation" ADD CONSTRAINT "TagTranslation_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ContentToTag" ADD CONSTRAINT "_ContentToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ContentToTag" ADD CONSTRAINT "_ContentToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CategoryToContent" ADD CONSTRAINT "_CategoryToContent_A_fkey" FOREIGN KEY ("A") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CategoryToContent" ADD CONSTRAINT "_CategoryToContent_B_fkey" FOREIGN KEY ("B") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain constraints Prisma cannot express in the schema.
ALTER TABLE "Content" ADD CONSTRAINT "content_published_date" CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);
ALTER TABLE "Recruitment" ADD CONSTRAINT "recruitment_vacancies_positive" CHECK ("vacancies" IS NULL OR "vacancies" > 0);
ALTER TABLE "Recruitment" ADD CONSTRAINT "recruitment_date_order" CHECK ("opensAt" IS NULL OR "deadline" IS NULL OR "opensAt" <= "deadline");
ALTER TABLE "MediaAsset" ADD CONSTRAINT "media_size_positive" CHECK ("sizeBytes" > 0);
ALTER TABLE "OfficialSource" ADD CONSTRAINT "source_https" CHECK ("url" ~ '^https://[^/[:space:]]+');
