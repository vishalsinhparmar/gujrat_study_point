# Educational platform release audit

## Backward-compatibility follow-up

The fourth migration adds a content-level article experience. A local restore rehearsal verified that existing rows received Version 1 and their original columns were identical. The Admin browser created and published a new bilingual Version 2 article. A separate bilingual Version 1 fixture rendered the original article UI and switched to Version 2 only after an editor previewed and applied the upgrade. The upgrade preserved its translation records and publication and modification timestamps. API regression tests rejected Version 1 PDF and engagement requests. CMS smoke and crawler release checks passed against local production builds.

An active timed attempt now blocks practice for the same quiz and guest identity, including existing practice attempts. The guest identity is browser-specific. Existing knowledge, other browsers, and external answer sharing remain outside the enforcement boundary.

The launch still needs explicit approval for Railway variables, the production backup, migrations and deployment. Native Android PDF opening and Gujarati copy and search remain pending. The unrelated local credential fallback remains outside the release scope. Rollout now uses four additive migrations, including `20261222100000_article_experience`.

22 December 2026 · Local candidate on `perf/responsive-cms-covers` · Release on hold

## Release decisions

- Keep the three unrelated local Admin changes out of the release. They are `apps/admin/next-env.d.ts`, `apps/admin/scripts/create-account.mjs`, and `apps/admin/src/lib/database.ts`. The database change contains a local credential fallback. Remove it from the release diff and rotate the credential if it was shared or committed elsewhere. The audit used an explicit loopback database URL. The expansion accounted for 45 paths before this report. The local article notes and visual concepts also sit outside the release.
- Configure the same server-only `GSP_INTERACTION_SECRET` on Web and API, and set Admin's `PUBLIC_SITE_ORIGIN` to `https://gujratistudypoint.in` when separately authorized. The current configuration omits all three values. Without them, public quiz and engagement controls remain disabled and the Admin print shortcut is unavailable.
- Confirm native Android PDF opening and downloading, and acceptable Gujarati copy and search in the viewers being supported. The tested PDF.js versions still lose characters when copying conjuncts.
- Timed attempts withhold their answer key before submission and expose it after submission or expiration. Practice mode intentionally provides immediate feedback, and the two modes currently use the same published question bank. The candidate has no active-attempt rule preventing practice feedback for the same quiz while an exam is in progress. Decide whether the timed mode is self-assessment or requires answer embargo across modes. A strict embargo requires a guard and regression test before release. Anonymous guest attempts cannot enforce an embargo across independent browsers.

## Automated validation

| Check | Result |
| --- | --- |
| Prisma generation and database package build | Passed |
| Web, API and Admin lint and TypeScript | Passed |
| Web, API and Admin production builds | Passed |
| Web Vitest | 23 passed across six files, including analytics consent, editorial rendering and crawler coverage |
| API integration tests | Five passed with zero skips against local PostgreSQL, including timed answer visibility, visitor access, counters and PDF revision invalidation |
| Admin and release smoke | Passed existing save, publication, visibility and session workflows for all nine content types. API readiness, crawler responses, locale metadata, admin CSP and cache headers passed |
| PostgreSQL install and upgrade | Fresh migration succeeded. A pre-expansion database with an Admin user and a published bilingual article was dumped, restored to a separate database, and upgraded. The compared legacy rows matched |

## Browser workflow coverage

- Admin created a subject, a child topic and an exam through the UI. The Gujarati article importer saved 25 draft questions. The browser verified selecting the correct answer, entering bilingual explanations, submitting the question for review, publishing it, building and publishing a quiz, and setting the daily quiz. The importer creates draft candidates from published articles. It does not provide a CSV or spreadsheet importer.
- The public browser found the daily quiz and exam filter, started and submitted a guest timed attempt, displayed results, retried an incorrect answer, and showed the linked quiz on the article page. Gujarati guest practice displayed the expected Gujarati explanation. PostgreSQL integration tests verified withheld timed feedback and access boundaries for visitor attempts.
- The article browser verified bookmarks across reloads, like and unlike, and a real consent-gated view. The clipboard received the article URL, and the native-share and WhatsApp handlers received the expected URL. The native Android sharesheet and WhatsApp application were outside this desktop browser run. API tests verified PDF-count deduplication across locales.
- The original bilingual article rendered on desktop and at a 394 px mobile viewport without horizontal overflow. Existing Admin content-type checks used disposable fixtures and an actual published article copied for testing. They did not edit every production article.

## PDF evidence

The release exports were generated by Chromium from the published Gujarat rivers article copied into the disposable local CMS. Both PDFs open and render at A4 size and contain the publication's logo, cover image, tables, numbered pages, MCQ section and official references. The reference list matched all five source URLs in each edition. PDF analysis found ten clickable link annotations in each edition, including repeated URLs.

| Edition | Pages | File size | Content comparison |
| --- | ---: | ---: | --- |
| Gujarati | 16 | 1.59 MB | All 100 options and 25 answer lines matched. Visual page checks showed the article sections, tables and MCQ sequence. Normalized extraction matched 55 of 60 headings, 32 of 35 sampled body lines, 86 of 87 table cells and 21 of 25 question strings. The text-layer check remains open. |
| English | 15 | 1.25 MB | All 60 headings, 42 sampled body lines, 87 table cells, 25 questions, 100 options and 25 answer lines matched the source. |

The Gujarati file contains searchable text and PDF `ActualText` spans. MuPDF recovered probe words including અમરકંટક and નર્મદા, although its full text pass repeated some vowel markers. PDF.js 4.10.38 and 6.5.438 missed some of the same probe words in exact text extraction. This is distinct from how the glyphs appear on the page. Mozilla documents a related issue with `ActualText` and a fix in its development viewer. The exact Gujarati file has yet to be verified against that viewer. [Mozilla PDF.js ActualText issue](https://github.com/mozilla/pdf.js/issues/22695)

The Admin browser opened the Gujarati print view and invoked the browser print action. It uploaded, replaced, removed and re-uploaded both documents. Superseded media rows were removed, the current download returned the original bytes with `noindex` and `no-store`, and the Android-emulated Chromium browser saved both original files. Editing the English publication hid its outdated PDF. There was no attached Android device or installed Android emulator in the development environment. Native PDF opening, copy and search still need an Android device pass.

## SEO and hosting

- Live public GETs returned HTTP 200 for `/gu`, `/en`, `/robots.txt`, `/sitemap.xml` and both editions of the rivers article. Robots served `text/plain` with `no-store`, allowed public crawling, and excluded `/api/` and `/admin/`. The sitemap served XML with 54 URLs and `public, max-age=0, must-revalidate`. Cloudflare reported `DYNAMIC` on both endpoints.
- The live article pages emitted their existing self-canonical URLs, Gujarati and English hreflang, and JSON-LD. The new quiz route emits indexable metadata for clean public queries when indexing and the interaction feature are enabled. Filtered quiz listings use `noindex`, and results stay in the visitor's current page with protected, non-indexable attempt API responses. Quiz URLs are discoverable via the catalog links. The existing sitemap does not list them.
- Railway reported Web, API, Admin and Postgres online and the `gsp-media` bucket present. A live published image resolved through the existing media path and returned HTTP 200. Admin and API have all five `MEDIA_S3_*` values and their database URLs configured. Web has its canonical origin, enabled indexing, catalog API origin, and GA measurement ID. The bucket write path was tested using the local storage provider, so production PDF round trips remain a post-approval smoke check. Environment values were kept out of the audit output.

## Mobile performance

Three fresh Chromium contexts per locale and environment used a 394 px viewport, 4× CPU slowdown, 150 ms added latency and 200 kB/s download throughput. The same bilingual article was compared on the live site and the local production build. Values show median / worst. Production crosses the internet and uses deployed storage. The candidate ran on loopback with local media, so the difference cannot be attributed to the code release.

| Locale and environment | TTFB ms | LCP ms | CLS | LCP element |
| --- | ---: | ---: | ---: | --- |
| Gujarati live | 4,403 / 4,804 | 6,384 / 7,568 | 0.078 / 0.078 | Cover image |
| Gujarati local candidate | 564 / 680 | 2,432 / 2,556 | 0.025 / 0.026 | Paragraph |
| English live | 4,420 / 4,537 | 6,668 / 6,668 | 0 / 0 | Cover image |
| English local candidate | 581 / 664 | 1,728 / 1,900 | 0.014 / 0.014 | Paragraph |

Gujarati narrowly exceeded the 2.5 s lab LCP target on one candidate run. Compare the same public URLs on the same host after an authorized rollout. Keep the engagement, PDF metadata and quiz lookup off the critical article request path and recheck after their controls appear. These are lab timings. Field percentiles and deployed impact remain unverified. [Web Vitals measurement tools](https://web.dev/articles/vitals-tools)

## Migration and rollback

1. Record currently deployed image identifiers and seven-day CPU, memory, database volume and egress. Confirm the database identity against Railway before any authorized migration.
2. Capture a pre-migration Railway backup or a custom-format PostgreSQL dump, record its UTC time and checksum, and store it with restricted access. Rehearse restore into a separate private database. Verify publication counts, Admin sign-in, locale rows, media references and scheduled publication times on the restored copy. This audit used a synthetic backup and did not create a production backup.
3. Apply `20261221090000_article_engagement_pdf`, `20261221100000_quiz_platform` and `20261221103000_quiz_republication_gate` in order. They add tables, enum types, constraints, indexes and one nullable column on the new quiz table. They contain no data rewrite on existing article or Admin tables. Check migration status and privileges, then deploy API, Web and Admin in that order.
4. Verify existing published pages and Admin access before enabling public interactions. Confirm both locale PDFs and the response headers using an approved test article. Track production data separately from fixtures.
5. To stop public interaction writes and quiz navigation, remove the feature secret from Web and API and redeploy affected services after approval. If the release must be rolled back, restore the prior application versions and leave the additive tables in place. Restore the database backup only if database recovery is needed, and account for any CMS writes after the backup. Preserve the bucket objects referenced by recovery snapshots and reconcile them with restored database references before re-enabling PDF delivery.

## Resource estimate

No new service, plan upgrade, worker or fixed subscription is needed. The previous Railway snapshot recorded less than 0.01 vCPU per service and RAM of 192 MB Web, 231 MB Admin, 264 MB API and 48 MB Postgres, with a 188 MB database volume. At the measured PDF size, 100 bilingual articles would occupy about 284 MB of additional bucket storage and 1,000 PDF deliveries would transfer about 1.4 GB. Actual file sizes, retained attempt rows, request load and storage egress determine incremental usage. Use the existing Railway metrics and the documented database retention process to compare actual consumption after release.
