ALTER TABLE "Content" ADD COLUMN "experienceVersion" SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE "Content" ADD CONSTRAINT "Content_article_experience_check"
  CHECK ("experienceVersion" = 1 OR ("experienceVersion" = 2 AND "kind" = 'ARTICLE'));
