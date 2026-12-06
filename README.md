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

## Brand asset note

The clean source logo was not present in the supplied workspace. The prototype uses a provisional open-book SVG based on the visual reference. Replace it with the approved original asset before production.
