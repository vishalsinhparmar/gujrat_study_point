-- CreateEnum
CREATE TYPE "ArticleMetric" AS ENUM ('VIEW', 'PDF');

-- CreateTable
CREATE TABLE "ArticlePdf" (
    "contentId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "mediaId" UUID NOT NULL,
    "revision" CHAR(64) NOT NULL,
    "filename" VARCHAR(150) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ArticlePdf_pkey" PRIMARY KEY ("contentId","locale")
);

-- CreateTable
CREATE TABLE "ArticleLike" (
    "contentId" UUID NOT NULL,
    "visitor" CHAR(64) NOT NULL,

    CONSTRAINT "ArticleLike_pkey" PRIMARY KEY ("contentId","visitor")
);

-- CreateTable
CREATE TABLE "ArticleMetricClaim" (
    "contentId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "metric" "ArticleMetric" NOT NULL,
    "visitor" CHAR(64) NOT NULL,

    CONSTRAINT "ArticleMetricClaim_pkey" PRIMARY KEY ("contentId","day","metric","visitor")
);

-- CreateTable
CREATE TABLE "ArticleMetricDay" (
    "contentId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "metric" "ArticleMetric" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ArticleMetricDay_pkey" PRIMARY KEY ("contentId","day","metric")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArticlePdf_mediaId_key" ON "ArticlePdf"("mediaId");

-- CreateIndex
CREATE INDEX "ArticleMetricClaim_day_idx" ON "ArticleMetricClaim"("day");

-- AddForeignKey
ALTER TABLE "ArticlePdf" ADD CONSTRAINT "ArticlePdf_contentId_locale_fkey" FOREIGN KEY ("contentId", "locale") REFERENCES "ContentTranslation"("contentId", "locale") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticlePdf" ADD CONSTRAINT "ArticlePdf_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleLike" ADD CONSTRAINT "ArticleLike_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleMetricClaim" ADD CONSTRAINT "ArticleMetricClaim_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleMetricDay" ADD CONSTRAINT "ArticleMetricDay_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
