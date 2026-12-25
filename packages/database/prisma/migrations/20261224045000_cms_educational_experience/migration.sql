ALTER TABLE "Content"
  DROP CONSTRAINT "Content_article_experience_check",
  ADD CONSTRAINT "Content_article_experience_check"
  CHECK ("experienceVersion" IN (1, 2));
