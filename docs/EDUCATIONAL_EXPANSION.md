# Educational expansion

## Rollout

Existing records receive article experience Version 1 through the additive `20261222100000_article_experience` migration. Admin creates new articles as Version 2. Both translations use the same setting on the content record. Editors can review a private bilingual preview and apply the change manually. Routine edits leave the setting untouched. Apply this migration after the three expansion migrations and before upgrading the application builds. Keep all four additive migrations in place when rolling back the application.

The public quiz catalog is independent of article version. Editors may attach quizzes to published Version 2 articles. Practice endpoints are unavailable for the same visitor and quiz during an active timed attempt. An anonymous attempt cannot remove knowledge from earlier practice, identify somebody using a different browser or device, or prevent external answer sharing. Timed quizzes support self-assessment without providing proctoring.

1. Apply `20261221090000_article_engagement_pdf`, `20261221100000_quiz_platform` and `20261221103000_quiz_republication_gate` to an isolated local copy. Use the API integration test and existing Admin smoke flows. The migrations add the PDF, engagement, related-reading and quiz tables without rewriting current content.
2. For an approved release, capture Railway resource metrics, take a verified database backup, and apply the migrations before replacing the API, Web, and Admin builds. The API database role needs writes to the new engagement and attempt tables. Admin needs editorial and media writes. Apply only the required table grants if separate roles are configured.
3. Configure the same server-only interaction secret on Web and API during the approved rollout. Existing published article URLs and metadata remain in place. Quiz pages remain unavailable while the secret is absent. The API public quiz catalog only sees published editions with a due date and a visible quiz.
4. Check both locales on the existing hostnames. Exercise the authorized editorial workflow against a dedicated test record or staging database. Use read-only production checks unless a production write was explicitly approved.

## Counters and retention

One eligible view or PDF handoff per browser, article, and UTC day counts across locales. A view requires an eligible visible page and the existing analytics consent. Likes can be changed separately from analytics consent. Retain transient dedupe rows for 30 days and guest attempts for 90 days under the proposed retention policy. A dated cleanup pass can use PostgreSQL in finite operator-run batches, each with a bounded limit. Remove older `ArticleMetricClaim` rows without deleting the aggregate days. Remove expired old attempts first when cleaning edition history. Query plans use the date indexes added by the migrations. These tasks can run under the existing maintenance process after the retention policy is approved.

Timed quizzes record answers on a debounced change or navigation, and use the database-backed deadline during submission or renewal. An expired attempt finalizes on its next request with accepted answers. Releasing a later edition preserves routine in-flight attempts on their original snapshot. Archiving a quiz closes the public overview and its attempt endpoints until editorial reopening and republication.

After retention is approved, run a bounded batch through the existing database maintenance session. Each statement is safe to rerun and uses the age indexes. Verify the target database first and review the affected row counts between batches.

```sql
WITH expired AS (
  SELECT id FROM "QuizAttempt"
  WHERE "createdAt" < now() - interval '90 days'
  ORDER BY "createdAt" LIMIT 500
)
DELETE FROM "QuizAttempt" AS attempt USING expired WHERE attempt.id = expired.id;

WITH expired AS (
  SELECT "contentId", day, metric, visitor FROM "ArticleMetricClaim"
  WHERE day < CURRENT_DATE - 30 ORDER BY day LIMIT 500
)
DELETE FROM "ArticleMetricClaim" AS claim USING expired
WHERE (claim."contentId", claim.day, claim.metric, claim.visitor) =
      (expired."contentId", expired.day, expired.metric, expired.visitor);
```

## Resource baseline and follow-up

Record the same seven-day Railway window with `railway metrics --all --environment production --since 7d` before and after any approved rollout. Compare service CPU, RAM, egress and PostgreSQL volume, annotated with traffic and new PDF count. Compare the same representative articles and cold/warm mobile journeys. Monitor query error rate, API readiness and delivery failures. Current architecture adds no service or fixed subscription. Check the actual usage against the planning range before considering any change in infrastructure.

The read-only production baseline captured on 22 December 2026 reported CPU below 0.01 vCPU per service, memory of 192 MB Web, 231 MB Admin, 264 MB API, and 48 MB PostgreSQL, and a 188 MB database volume. Railway reported 0.12 MB Web and 0.62 MB API egress in that snapshot. These are pre-release figures.

Disable the shared interaction feature configuration to close new visitor writes and quiz navigation if needed. Roll back application builds while keeping the additive Postgres tables. If migrating back all schema changes is required, preserve the newly created data in a backup and agree on migration handling before touching production.

## Development verification

The application was built in production mode against isolated local services. The Web suite, API PostgreSQL suite, existing CMS smoke test and release checks passed. Chrome exercised the 394 px mobile article and quiz, the real Admin publication and PDF attachment flows, and the stale PDF gate. With the published rivers article copied into the development database, the CLI produced 16 Gujarati A4 pages and 15 English A4 pages. The checks covered official links, text extraction, branding, table layout and page numbering.

MuPDF recovered Gujarati conjuncts and searchable source words from the exported text layer. PDF.js 4.10 did not copy some conjuncts correctly from the same PDF. Use a viewer with PDF ActualText support when exact Gujarati copy and search is required.
