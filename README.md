# Gujarati Study Point

Gujarati-first bilingual editorial publishing platform. This repository contains the Phase 1 foundation and the Phase 2 public-site preview.

## Local development

1. Install Node.js 22+ with Corepack.
2. Run `corepack pnpm install` from the repository root.
3. Run `corepack pnpm dev` and open the local URL printed by Next.js.

The Turborepo quality checks require `pnpm` on your PATH. With the Corepack shims enabled (`corepack enable`), run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. In PowerShell, use `pnpm.cmd` if script execution is disabled.

## Current scope

- Next.js App Router web application with `/gu` and `/en` locale routes.
- Gujarati-first redirect, persistent language preference, localized metadata, and `hreflang` links.
- Shared semantic design tokens and typed editorial UI primitives.
- Responsive homepage populated only with labeled development fixtures.
- Bilingual public listings and detail pages, category and topic pages, search with filters and pagination, and contact and policy pages.
- Direct contact through Instagram. The study PDF preview explains which document checks readers can make and indicates when a verified file is unavailable.

The public-site preview uses labeled sample data and carries `noindex` metadata. Phase 3 adds a PostgreSQL-backed NestJS read API and an optional published-content catalog under `/gu/published` and `/en/published`. See [Phase 3 setup](docs/PHASE_3.md).

Phase 4 adds the separate editorial desk for composing, reviewing and publishing bilingual content. See [Phase 4 setup](docs/PHASE_4.md).

Phase 5 adds opt-in indexing, a sitemap, and social previews. See [Phase 5 setup](docs/PHASE_5.md).

Phase 6 adds production response policies and release checks. See the [release and recovery guide](docs/PHASE_6.md).

For a cover image, save the draft, open its editor, and choose **Upload featured image from device** in the Gujarati or English translation. The CMS accepts JPEG, PNG, and WebP up to 8 MiB. Add alternative text and save the content. You can also paste an HTTPS image URL. The homepage lead, article cover and catalog thumbnail use that translation's image. Uploaded covers become public when the owning article is public and its saved translation references the image. The CMS cannot infer whether an image is a photo, logo, or document. **Show the whole image** keeps all edges visible and is the default for existing covers. Choose **Fill the frame** for photos that can be cropped around the center. Borders baked into an uploaded file remain part of the image.

## Public website analytics

Set `NEXT_PUBLIC_GA_ID=G-YMN0KKGMFW` in the Railway **production @gsp/web** service under Variables. Keep the existing `CONTENT_API_ORIGIN`, `SITE_INDEXING`, `NODE_ENV`, and `PORT` values. Railpack passes service variables into the build, and Next.js embeds the analytics ID at build time. Deploy a fresh build after setting or changing it and leave Railway's skip-build option off for this service. See [web environment example](apps/web/.env.example) and [Railway variables](https://docs.railway.com/variables).

In GA4, open **Admin → Data streams → your web stream** and turn off **Enhanced measurement**. The website sends its own page views, so automatic history tracking would duplicate them. Keep Google Signals, advertising personalization, and user-provided data collection disabled for this stream. Visitors can change their choice via **Analytics preferences** in the footer. The public app includes analytics only in production mode with a valid ID. Leave the ID unset in Railway preview environments. The Admin CMS and API do not load analytics.

The app loads the Google tag only after opt-in. It sends one page view per pathname navigation, with a fixed route category for detail pages. It omits slugs, query strings, search text, fragments, real document titles, and original referrers. It uses Next.js `Script` because the official `GoogleAnalytics` component does not expose the configuration to suppress its initial automatic page view. See [Next.js integration options](https://nextjs.org/docs/app/guides/third-party-libraries#google-analytics) and [Google's manual page view guidance](https://developers.google.com/analytics/devguides/collection/ga4/views).

Verify in a clean browser after deploying. Decline and confirm no Google tag request. Allow and check GA4 Realtime or the browser Network panel for a single `page_view` on entry and on each pathname change. Test both languages and confirm that search and query-only filter changes send no search terms or extra page views. Withdraw via **Analytics preferences** and verify that subsequent navigation sends no further page views.

## CMS attachments

The CMS accepts one PDF, JPEG, PNG, or WebP attachment per entry, up to 8 MiB. Published pages display the photo or show a PDF download in Gujarati and English. Draft and scheduled attachments are available to authorized CMS users.

To place photos within the text, save a draft, open **Body → Image**, then enter a description and either insert an HTTPS address or choose a JPEG, PNG, or WebP file up to 8 MiB. Select **Upload and insert image**, then save your text changes. Uploaded photos stay private until the article is public and its saved body references them. Body images and the separate attachment slot can be used together.

For local development, set `MEDIA_LOCAL_DIR` to the same absolute directory in `apps/admin/.env.local` and `apps/api/.env`. Choose a directory outside the applications' public folders, then restart the Admin and API.

Use the checked-in templates for [Admin](apps/admin/.env.example), [API](apps/api/.env.example), and [Web](apps/web/.env.example). Keep actual connection strings and bucket credentials in ignored local env files or in Railway service variables.

On Railway, connect a private Storage Bucket to the Admin and API with service reference variables. Set `MEDIA_S3_ENDPOINT`, `MEDIA_S3_BUCKET`, `MEDIA_S3_ACCESS_KEY_ID`, `MEDIA_S3_SECRET_ACCESS_KEY`, and `MEDIA_S3_REGION` from that bucket. The web service uses its existing `CONTENT_API_ORIGIN`. The API checks publication before issuing a signed URL that expires after 60 seconds.

## Article PDFs and quizzes

Apply the additive database migrations before starting the updated applications. Develop against an isolated local database and local media directory. Set the same server-only `GSP_INTERACTION_SECRET` (at least 32 random characters) in Web and API to enable real engagement and the public quiz player. Keep the configured Admin `PUBLIC_SITE_ORIGIN` pointed at that environment's Web service. Article reading, browser printing, and direct PDF delivery work with engagement disabled.

For an eligible published item, open **Article PDF** in the editorial desk. Select the Gujarati or English panel, use **Print / Save as PDF**, and choose your browser's PDF destination. Upload the file to the same panel and check the visible revision marker. A published change invalidates only affected PDF revisions. The public page keeps the print action available. A verified current PDF adds a separate download. The download count measures opted-in, deduplicated handoffs to the file. The browser does not report print saves.

For optional local generation, install `playwright-core` on your development machine or point `GSP_PLAYWRIGHT_MODULE` at its installed entry point. Set `GSP_CHROME_PATH` to the local Chrome/Chromium executable if needed. Run `corepack pnpm article:pdf --url <canonical-article-url> --out ./exports`. Add `--local` for an isolated loopback URL and `--asset-origin https://<approved-media-host>` only for a required trusted image origin. Review the PDF and its revision manifest before uploading in Admin.

In **Quiz desk**, create subjects, topics and exam classifications, then draft or import questions. An editor must verify both translations, the answer and official reference to publish a question. Build a quiz from approved questions, select its classifications, add a linked published article if useful, and submit the quiz for review. Publishing creates a frozen edition. Set a **Daily quiz** for a Gujarat calendar date. Guest attempts use the existing API and database with no student account.

For release and operational checks, see [educational expansion](docs/EDUCATIONAL_EXPANSION.md).

## Brand asset note

The clean source logo was not present in the supplied workspace. The prototype uses a provisional open-book SVG based on the visual reference. Replace it with the approved original asset before production.
