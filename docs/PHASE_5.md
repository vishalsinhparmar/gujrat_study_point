# Phase 5 search readiness

The public app leaves indexing disabled by default. Enable it only for the approved public site after configuring the content API and reviewing the published content.

| Server variable | Purpose |
| --- | --- |
| `SITE_ORIGIN` | Public HTTPS origin, without a path, query string, or credentials |
| `CONTENT_API_ORIGIN` | Catalog API origin used by the web server |
| `SITE_INDEXING` | Set to `true` at build time and runtime to allow indexing of eligible pages |

When indexing is enabled, `/robots.txt` advertises `/sitemap.xml`. The sitemap lists public pages and up to 5,000 of the newest eligible detail URLs per language. Add sitemap splitting if the catalog grows beyond that limit. The HTML and sitemap use actual translation URLs. Filtered catalog URLs and expired recruitment details use `noindex` and stay out of the sitemap. Expired recruitment details remain available directly for reference.

Article pages provide Article and breadcrumb JSON-LD. Recruitment details have no JobPosting markup until the CMS stores the information needed to describe an eligible posting. Social previews use a shared site image and the CMS title and description where available.

Use [Google’s localized-page guidance](https://developers.google.com/search/docs/specialty/international/localized-versions) and [Article markup guidance](https://developers.google.com/search/docs/appearance/structured-data/article) when checking the configured public site. Website deployment, Search Console registration, analytics, performance and accessibility measurement, and approved ad integration are separate launch tasks.
