# Phase 5 search readiness

The public app leaves indexing disabled by default. Enable it only for the approved public site after configuring the content API and reviewing the published content.

| Server variable | Purpose |
| --- | --- |
| `SITE_ORIGIN` | Public HTTPS origin, without a path, query string, or credentials |
| `CONTENT_API_ORIGIN` | Catalog API origin used by the web server |
| `SITE_INDEXING` | Set to `true` at build time and runtime to allow indexing of eligible pages |

When indexing is enabled, `/robots.txt` advertises `/sitemap.xml`. The sitemap lists public pages and up to 5,000 of the newest eligible detail URLs per language. Add sitemap splitting if the catalog grows beyond that limit. The HTML and sitemap use actual translation URLs. Filtered catalog URLs and expired recruitment details use `noindex` and stay out of the sitemap. Expired recruitment details remain available directly for reference.

During a catalog outage or timeout, the sitemap returns valid XML with the code-defined public routes for both languages. The fallback contains no CMS detail URLs, since the server cannot confirm whether a previously published record is still public. Each subsequent request tries the catalog again. Robots.txt uses only environment configuration and returns `Cache-Control: no-store`.

The domain root redirects permanently to the canonical Gujarati homepage. Both locale homepages expose WebSite and Organization JSON-LD. Article pages also provide Article and breadcrumb JSON-LD. Recruitment details use breadcrumbs and article-style social metadata. CMS titles, descriptions and valid cover images take precedence in sharing previews, with the site image as fallback.

## Production rollout

1. In the Railway production public Web service, set `SITE_ORIGIN=https://gujratistudypoint.in` and `SITE_INDEXING=true`. Keep the existing server-side `CONTENT_API_ORIGIN`. Apply these variables when deploying the approved branch. Leave indexing disabled in local, preview, and staging environments.
2. Verify that `/` redirects once to `/gu`, both localized homepages return 200, and `/robots.txt` allows public crawling and advertises `/sitemap.xml`. Check that the sitemap includes the expected published URLs, translation links, and CMS modification times. Confirm that the Admin login retains its `noindex` response header and unavailable detail URLs return 404.
3. In Cloudflare, review Security Events if Search Console reports a challenge or access denial. Check the matched rule, bot classification, and URL before adjusting the rule. Keep the existing controls for Admin and private content.

### Bypass Cloudflare cache for robots.txt

1. In Cloudflare, select **gujratistudypoint.in → Caching → Cache Rules → Create rule**. Name it **Bypass robots.txt cache**.
2. Choose **Custom filter expression** and enter:

   ```text
   (http.host eq "gujratistudypoint.in" and http.request.uri.path eq "/robots.txt")
   ```

3. Set **Cache eligibility** to **Bypass cache**. Set **Browser TTL** to **Respect origin** if the rule editor offers it. Place the rule after any broader matching cache rule that overrides these settings.
4. After the rule is saved, use **Caching → Configuration → Purge Cache → Custom Purge** to purge only `https://gujratistudypoint.in/robots.txt`. Confirm that the public GET returns 200, `Content-Type: text/plain`, and `Cache-Control: no-store`. Keep the Google verification TXT record in DNS.

[Cloudflare Cache Rules settings](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/) · [Cloudflare purge by URL](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/)

## Google Search Console

1. Add a **Domain** property for `gujratistudypoint.in`. Copy Google's TXT record into Cloudflare **DNS → Records** at the domain apex, then click **Verify**. Keep the verification record in DNS. [Domain verification](https://support.google.com/webmasters/answer/9008080)
2. Open **Sitemaps** and submit `https://gujratistudypoint.in/sitemap.xml`. Check that Google can fetch it and reports discovered pages. [Sitemaps report](https://support.google.com/webmasters/answer/7451001)
3. Open **URL Inspection** for `https://gujratistudypoint.in/gu` and `https://gujratistudypoint.in/en`. Use **Test live URL** and check the rendered page, HTTP status, crawl permission, and declared canonical. After the live test passes, use **Request indexing** for each homepage. Check one published article per language by opening the URLs from the sitemap. [URL Inspection](https://support.google.com/webmasters/answer/9012289)
4. Monitor **Indexing → Pages** for robots blocks, accidental noindex, and canonical disagreements. Monitor **Experience → Core Web Vitals** when enough field data is available. Google chooses the displayed snippet and recrawl timing. [Page indexing](https://support.google.com/webmasters/answer/7440203) · [Core Web Vitals](https://support.google.com/webmasters/answer/9205520)

## Performance and publication behavior

The site streams the homepage and catalog content within their existing layouts. Related stories stream after the main article. Detail metadata and rendering share one request for the article. Content routing and APIs retain their existing publication checks on every request. Public payloads remain uncached across requests so edits, archival and scheduled publication do not depend on a cache expiration or invalidation job.

The live pre-release check returned a crawl block, noindex on both homepages, and zero sitemap entries. A single request sample measured 1.34 seconds to first byte for each live localized homepage. A local production build with a 1.1-second injected API delay sent the Gujarati header and skeleton in 540 ms and completed the HTML in 2.51 seconds. A separate 390 px Chromium run with emulated 150 ms latency and 4× CPU slowdown measured 156 ms TTFB, 1.29 s FCP, 1.93 s LCP, and 0.000 observed layout shift, with about 171 kB of transferred Next.js scripts. These local measurements use a different network and dataset from Railway. Measure the deployed site again before attributing any change to the release, and use field data for 75th-percentile LCP, INP and CLS.

Use [Google’s localized-page guidance](https://developers.google.com/search/docs/specialty/international/localized-versions) and [Article markup guidance](https://developers.google.com/search/docs/appearance/structured-data/article) when checking the configured public site. Website deployment, Search Console registration, analytics, performance and accessibility measurement, and approved ad integration are separate launch tasks.
