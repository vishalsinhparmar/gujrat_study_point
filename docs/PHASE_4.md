# Phase 4 editorial desk

The admin application runs separately from the public website. It supports Gujarati and English drafts, author ownership, private preview, review, immediate or scheduled publishing, archiving, and the most recent 20 revision snapshots. Published records feed the public homepage and the `/gu/published` and `/en/published` catalogs.

## Local setup

Use a dedicated development database. Set `DATABASE_URL` in your PowerShell session before running these commands.

```powershell
corepack pnpm install
corepack pnpm --filter @gsp/database db:deploy
corepack pnpm --filter @gsp/database build
$env:GSP_EDITOR_PASSWORD = Read-Host -MaskInput 'Enter a unique password of at least 14 characters'
try {
  corepack pnpm --filter @gsp/admin account:create editor@example.com ADMINISTRATOR
} finally {
  Remove-Item Env:GSP_EDITOR_PASSWORD
}
corepack pnpm dev:admin
```

Replace the example email with your own. Go to `http://127.0.0.1:3001/login` in the local development environment. Account provisioning accepts `ADMINISTRATOR`, `EDITOR`, and `AUTHOR`. Production builds set a Secure session cookie and require HTTPS. Keep the admin and public sites on separate hostnames when deployed.

Authors can save and submit their own drafts. Editors and administrators can review submissions, publish them with a future timestamp, or archive them. An archived item can be reopened as a draft. Reopening a published item for corrections currently requires archiving it first, which removes it from public results until it is approved again.

The publication clock and time fields use UTC. Future items stay private until their publication timestamp, so no background job is required. Recruitment, exams, results, and schemes require at least one dated official HTTPS source before publication. A review confirms authenticity. The application validates the source format and verification date.

## Homepage lead

Open a published item as an editor or administrator and choose **Set as homepage lead**. Each language displays its own translation of the lead. If that translation is missing, the homepage displays the latest published item in that language. Choose **Remove from homepage lead** to use the latest item automatically. Archiving a selected item clears its selection.

To see CMS content on the website, run the API against the same database and set `CONTENT_API_ORIGIN` for the web app. Set it at both build and runtime for a production build. With this configuration, the homepage, navigation and search use published records. An empty catalog displays an empty state. Without an API origin, the website opens in labeled fixture preview mode.

## Categories and tags

Use **Categories and tags** in the admin header to create entries with Gujarati and English names and a shared URL slug. Editors and administrators can rename both labels while keeping the collection URL stable. Authors can look up existing slugs and attach them to their drafts. Once published, the detail page links to each assigned collection.

## Verification

Start the admin and API on loopback against the same isolated, migrated PostgreSQL instance with an empty homepage selection. Set `TEST_DATABASE_URL`, `TEST_ADMIN_ORIGIN`, and `TEST_API_ORIGIN` to those services, then run `corepack pnpm --filter @gsp/admin test:smoke`. Set `TEST_WEB_ORIGIN` to a web instance connected to that API to include homepage rendering checks. The script creates and removes temporary users and content in that database.

The initial authentication uses provisioned local accounts, scrypt password hashing, and revocable database sessions. Sign-in limits apply per process. Production infrastructure, identity-provider selection, MFA, account management UI, media management, and rich-text editing remain follow-up work.
