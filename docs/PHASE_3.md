# Phase 3 database and API

Use Node.js 22.18 or later and a dedicated PostgreSQL database. Set the connection string in your terminal or in local, untracked environment files. Prisma reads `packages/database/.env` and the API reads `apps/api/.env` when started through pnpm.

```powershell
corepack pnpm install
$env:DATABASE_URL = '<connection string for the dedicated database>'
corepack pnpm --filter @gsp/database db:deploy
corepack pnpm --filter @gsp/database db:status
$env:API_DOCS = 'true'
corepack pnpm dev:api
```

The API listens on loopback port 4000 by default. The health checks are `/api/v1/health` and `/api/v1/health/ready`. Set `API_DOCS=true` for OpenAPI JSON at `/api/docs-json`.

- `GET /api/v1/content/gu` lists published content. Optional parameters include `kind`, `q`, `category`, `tag`, `order`, `page`, and `limit`.
- `GET /api/v1/content/gu/ARTICLE/example-slug` returns a localized detail with alternate-language slugs and dated sources. Use `en` for English.

In a separate terminal, set the following variable and start the website.

```powershell
$env:CONTENT_API_ORIGIN = 'http://127.0.0.1:4000'
corepack pnpm dev
```

Open `/gu/published` or `/en/published` to inspect database-backed results. Configure the same server-side environment variable at build and runtime for a production build. The migration starts with an empty catalog. See [Phase 4](PHASE_4.md) for publishing and homepage configuration.

## Verification

Run the PostgreSQL integration suite against a dedicated test database with the migration already applied.

```powershell
$env:TEST_DATABASE_URL = '<connection string for the dedicated test database>'
corepack pnpm --filter @gsp/database build
corepack pnpm --filter @gsp/api build
corepack pnpm --filter @gsp/api test
```

The integration test uses temporary records and deletes those records after the test. It checks publication visibility, missing translations, Unicode search, pagination, validation, and recruitment source and deadline handling.
