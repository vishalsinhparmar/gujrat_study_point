# Phase 1 implementation notes

## Decisions

- Public routes use a required locale prefix (`/gu`, `/en`), with `/` redirected to Gujarati or the stored preference.
- Public homepage content is statically rendered and revalidated hourly.
- Shared design tokens live in `packages/design-tokens`; reusable React primitives live in `packages/ui`.
- The search overlay searches only the visible prototype fixture content and links to the corresponding homepage section.

## Deliberate constraints

- Every sample announcement is labeled as development-only and the prototype is marked `noindex`.
- The clean original logo asset was unavailable; the current open-book SVG is provisional.
- Only the confirmed Instagram profile is linked. Other social URLs are not invented.
- Backend, PostgreSQL, Prisma, NestJS, admin CMS, live ads, and the remaining public routes are not started before visual approval.
