ALTER TABLE "Content"
  DROP CONSTRAINT "Content_article_experience_check",
  ADD CONSTRAINT "Content_article_experience_check"
  CHECK ("experienceVersion" = 1 OR ("experienceVersion" = 2 AND "kind" IN ('ARTICLE', 'EXAM')));
