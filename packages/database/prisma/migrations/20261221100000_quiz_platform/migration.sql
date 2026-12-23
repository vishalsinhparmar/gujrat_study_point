-- CreateEnum
CREATE TYPE "QuizTaxonomyKind" AS ENUM ('SUBJECT', 'TOPIC', 'EXAM');

-- CreateEnum
CREATE TYPE "QuizMode" AS ENUM ('PRACTICE', 'TIMED');

-- CreateTable
CREATE TABLE "ArticleRelation" (
    "sourceId" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "ArticleRelation_pkey" PRIMARY KEY ("sourceId","targetId")
);

-- CreateTable
CREATE TABLE "QuizTaxonomy" (
    "id" UUID NOT NULL,
    "kind" "QuizTaxonomyKind" NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "gu" VARCHAR(160) NOT NULL,
    "en" VARCHAR(160) NOT NULL,
    "parentId" UUID,

    CONSTRAINT "QuizTaxonomy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizQuestion" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "topicId" UUID NOT NULL,
    "content" JSONB NOT NULL,
    "originArticleId" UUID,
    "originRevision" VARCHAR(64),
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "QuizQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizQuestionRevision" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "content" JSONB NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizQuestionRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quiz" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "authorId" UUID NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "archivedAt" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "draft" JSONB NOT NULL,
    "articleId" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Quiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizEdition" (
    "id" UUID NOT NULL,
    "quizId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "publishedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "QuizEdition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizDaily" (
    "day" DATE NOT NULL,
    "quizId" UUID NOT NULL,

    CONSTRAINT "QuizDaily_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" UUID NOT NULL,
    "visitor" CHAR(64) NOT NULL,
    "requestId" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "mode" "QuizMode" NOT NULL,
    "selections" JSONB NOT NULL DEFAULT '{}',
    "questionIds" TEXT[],
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMPTZ(3),
    "submittedAt" TIMESTAMPTZ(3),

    CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_QuizToQuizTaxonomy" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_QuizToQuizTaxonomy_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "ArticleRelation_targetId_idx" ON "ArticleRelation"("targetId");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleRelation_sourceId_position_key" ON "ArticleRelation"("sourceId", "position");

-- CreateIndex
CREATE INDEX "QuizTaxonomy_parentId_idx" ON "QuizTaxonomy"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "QuizTaxonomy_kind_slug_key" ON "QuizTaxonomy"("kind", "slug");

-- CreateIndex
CREATE INDEX "QuizQuestion_topicId_status_idx" ON "QuizQuestion"("topicId", "status");

-- CreateIndex
CREATE INDEX "QuizQuestion_authorId_updatedAt_idx" ON "QuizQuestion"("authorId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuizQuestionRevision_questionId_version_key" ON "QuizQuestionRevision"("questionId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Quiz_slug_key" ON "Quiz"("slug");

-- CreateIndex
CREATE INDEX "Quiz_articleId_archivedAt_idx" ON "Quiz"("articleId", "archivedAt");

-- CreateIndex
CREATE INDEX "QuizEdition_quizId_publishedAt_version_idx" ON "QuizEdition"("quizId", "publishedAt", "version");

-- CreateIndex
CREATE UNIQUE INDEX "QuizEdition_quizId_version_key" ON "QuizEdition"("quizId", "version");

-- CreateIndex
CREATE INDEX "QuizDaily_quizId_idx" ON "QuizDaily"("quizId");

-- CreateIndex
CREATE INDEX "QuizAttempt_createdAt_idx" ON "QuizAttempt"("createdAt");

-- CreateIndex
CREATE INDEX "QuizAttempt_visitor_submittedAt_idx" ON "QuizAttempt"("visitor", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuizAttempt_visitor_requestId_key" ON "QuizAttempt"("visitor", "requestId");

-- CreateIndex
CREATE INDEX "_QuizToQuizTaxonomy_B_index" ON "_QuizToQuizTaxonomy"("B");

-- AddForeignKey
ALTER TABLE "ArticleRelation" ADD CONSTRAINT "ArticleRelation_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleRelation" ADD CONSTRAINT "ArticleRelation_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizTaxonomy" ADD CONSTRAINT "QuizTaxonomy_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "QuizTaxonomy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "QuizTaxonomy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizQuestionRevision" ADD CONSTRAINT "QuizQuestionRevision_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "QuizQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizEdition" ADD CONSTRAINT "QuizEdition_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizDaily" ADD CONSTRAINT "QuizDaily_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "QuizEdition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_QuizToQuizTaxonomy" ADD CONSTRAINT "_QuizToQuizTaxonomy_A_fkey" FOREIGN KEY ("A") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_QuizToQuizTaxonomy" ADD CONSTRAINT "_QuizToQuizTaxonomy_B_fkey" FOREIGN KEY ("B") REFERENCES "QuizTaxonomy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
