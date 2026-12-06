# Phase 6 release and recovery

## Deployment order

1. Provision PostgreSQL and separate public and admin HTTPS origins. Place a reverse proxy or managed ingress in front of each Next.js process. Keep the NestJS API reachable from the public web server and internal monitoring. Restrict the admin origin to authorized staff at the ingress.
2. Use separate database credentials for migrations, the read-only API, and the CMS. The API needs read access to content, translations, sources, taxonomy, recruitment and exam details, referenced study assets, and homepage configuration. The CMS needs editorial and session writes. Keep schema changes and credential provisioning with a dedicated operator.
3. Build from the same revision and frozen lockfile. Review the generated artifacts and run the checks below on staging.
4. Take a verified database backup before migrations. Apply migrations once with the migration credential. Start the API and check readiness before switching the web and admin traffic.

| Service | Configuration |
| --- | --- |
| Public web | `CONTENT_API_ORIGIN`, `SITE_ORIGIN`, and `SITE_INDEXING`; see [Phase 5](PHASE_5.md). Enable public indexing after reviewing the deployment. |
| API | Read-only `DATABASE_URL`, `API_HOST`, and `API_PORT`. Leave `API_DOCS` disabled unless needed on a protected instance. |
| Admin | CMS `DATABASE_URL` and an HTTPS origin. Production cookies are Secure. Keep the admin and public site on separate hostnames. |
| Migrations | Use a migration-only `DATABASE_URL` for `corepack pnpm --filter @gsp/database db:deploy` and verify with `db:status`. |

On a self-hosted release, run the API with `corepack pnpm --filter @gsp/api start`. Run the built Next.js services with their respective `next start` commands. Set each bind address and port to match your ingress instead of exposing application ports individually. Terminate TLS at the ingress, preserve the original host there, and set request body and rate limits appropriate to the service. [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)

## Verification

- Run `pnpm exec turbo run lint typecheck test build` with the dependency lockfile installed. Set `TEST_DATABASE_URL` to a dedicated migrated test database to exercise PostgreSQL integration.
- Run `pnpm audit --prod --audit-level high`. The workspace pins the patched `effect` version for Prisma configuration until Prisma updates its own dependency. [Effect security advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
- With production builds running, set `CHECK_WEB_ORIGIN`, `CHECK_ADMIN_ORIGIN`, and `CHECK_API_ORIGIN` and run `corepack pnpm verify:release`. Set `CHECK_EXPECT_INDEXING=true` only when the deployment is intentionally indexable.
- Run the [CMS smoke test](PHASE_4.md) on isolated test services. It creates and removes temporary editorial records. Before launch, review the production layout on mobile and desktop, verify the approved sign-in setup, and check performance and accessibility in the deployed environment.

The public browser policy restricts form targets, framing, base URLs, and legacy objects. The admin uses a request-specific script nonce and private response caching. The web policy does not enforce a script nonce. Admin sign-in limiting is still local to each process, so add ingress controls before deployment or horizontal scaling. [Next.js CSP guide](https://nextjs.org/docs/app/guides/content-security-policy)

## Backup and rollback

Keep encrypted backups in restricted storage and rehearse restores to a new, isolated database. The archive contains account and session data. Use PostgreSQL service definitions or another secret-aware credential mechanism so connection passwords do not appear in command history.

```text
pg_dump --dbname=service=gsp_backup --format=custom --file=gsp-before-release.dump
pg_restore --list gsp-before-release.dump
pg_restore --dbname=service=gsp_restore_check --no-owner --no-privileges --single-transaction --exit-on-error gsp-before-release.dump
```

Point staging at the restored database and check migration status, API readiness, both languages, and representative editorial records. Block staging access to real account sessions or revoke restored sessions before allowing users into a recovered environment. [PostgreSQL restore documentation](https://www.postgresql.org/docs/18/app-pgrestore.html)

If application code fails after a backward-compatible migration, restore the previous application release and keep the migrated database. If the schema or data is incompatible, stop editorial writes and assess data added since the backup before switching to a verified restore. Avoid overwriting the live database during a restore rehearsal.
