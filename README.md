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

## Public website analytics

Set `NEXT_PUBLIC_GA_ID=G-YMN0KKGMFW` in the Railway **production @gsp/web** service under Variables. Keep the existing `CONTENT_API_ORIGIN`, `SITE_INDEXING`, `NODE_ENV`, and `PORT` values. Railpack passes service variables into the build, and Next.js embeds the analytics ID at build time. Deploy a fresh build after setting or changing it and leave Railway's skip-build option off for this service. See [web environment example](apps/web/.env.example) and [Railway variables](https://docs.railway.com/variables).

In GA4, open **Admin → Data streams → your web stream** and turn off **Enhanced measurement**. The website sends its own page views, so automatic history tracking would duplicate them. Keep Google Signals, advertising personalization, and user-provided data collection disabled for this stream. Visitors can change their choice via **Analytics preferences** in the footer. The public app includes analytics only in production mode with a valid ID. Leave the ID unset in Railway preview environments. The Admin CMS and API do not load analytics.

The app loads the Google tag only after opt-in. It sends one page view per pathname navigation, with a fixed route category for detail pages. It omits slugs, query strings, search text, fragments, real document titles, and original referrers. It uses Next.js `Script` because the official `GoogleAnalytics` component does not expose the configuration to suppress its initial automatic page view. See [Next.js integration options](https://nextjs.org/docs/app/guides/third-party-libraries#google-analytics) and [Google's manual page view guidance](https://developers.google.com/analytics/devguides/collection/ga4/views).

Verify in a clean browser after deploying. Decline and confirm no Google tag request. Allow and check GA4 Realtime or the browser Network panel for a single `page_view` on entry and on each pathname change. Test both languages and confirm that search and query-only filter changes send no search terms or extra page views. Withdraw via **Analytics preferences** and verify that subsequent navigation sends no further page views.

## Brand asset note

The clean source logo was not present in the supplied workspace. The prototype uses a provisional open-book SVG based on the visual reference. Replace it with the approved original asset before production.
