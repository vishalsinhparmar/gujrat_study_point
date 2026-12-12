import assert from 'node:assert/strict';
import process from 'node:process';

function target(name, fallback) {
  const url = new URL(process.env[name] ?? fallback);
  assert.ok(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
    url.pathname === '/' && !url.search && !url.hash, `Invalid origin in ${name}.`);
  return url;
}

async function get(origin, path, headers) {
  const response = await fetch(new URL(path, origin), {headers, redirect: 'manual', signal: AbortSignal.timeout(10_000)});
  assert.equal(response.status, 200, `${origin.origin}${path} returned ${response.status}`);
  return response;
}

const web = target('CHECK_WEB_ORIGIN', 'http://127.0.0.1:3000');
const admin = target('CHECK_ADMIN_ORIGIN', 'http://127.0.0.1:3001');
const api = target('CHECK_API_ORIGIN', 'http://127.0.0.1:4000');
const expectIndexing = process.env.CHECK_EXPECT_INDEXING === 'true';

const readiness = await get(api, '/api/v1/health/ready');
assert.deepEqual(await readiness.json(), {status: 'ok'});
assert.match(readiness.headers.get('cache-control') ?? '', /no-store/i);
assert.equal(readiness.headers.get('x-powered-by'), null);
assert.match(readiness.headers.get('x-robots-tag') ?? '', /noindex/i);

const robotsResponse = await get(web, '/robots.txt');
assert.match(robotsResponse.headers.get('content-type') ?? '', /^text\/plain\b/i);
const robots = await robotsResponse.text();
assert.equal(robots.includes('Sitemap:'), expectIndexing);
assert.equal(/^Disallow: \/$/m.test(robots), !expectIndexing);
const sitemapResponse = await get(web, '/sitemap.xml');
assert.match(sitemapResponse.headers.get('content-type') ?? '', /^application\/xml\b/i);
const sitemap = await sitemapResponse.text();
assert.equal(sitemap.includes('<loc>'), expectIndexing);
for (const agent of [
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)'
]) {
  const headers = {'user-agent': agent, cookie: 'NEXT_LOCALE=en'};
  const [botRobots, botSitemap] = await Promise.all([
    get(web, '/robots.txt', headers), get(web, '/sitemap.xml', headers)
  ]);
  assert.equal(await botRobots.text(), robots, 'The crawler received different robots rules.');
  const crawlerXml = await botSitemap.text();
  assert.match(crawlerXml, /<urlset\b/);
  assert.equal(crawlerXml.includes('<loc>'), expectIndexing);
}
const root = await fetch(web, {redirect: 'manual', headers: {cookie: 'NEXT_LOCALE=en'}, signal: AbortSignal.timeout(10_000)});
assert.equal(root.status, 308);
assert.equal(new URL(root.headers.get('location') ?? '/', web).pathname, '/gu');
assert.match((await get(web, '/brand-logo.png')).headers.get('content-type') ?? '', /^image\/png/);
for (const locale of ['gu', 'en']) {
  const response = await get(web, `/${locale}`);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-powered-by'), null);
  const html = await response.text();
  assert.ok(html.includes(`<html lang="${locale}"`), 'Incorrect document language.');
  const meta = html.match(/<meta name="robots" content="([^"]+)"/)?.[1];
  assert.ok(meta, 'Missing robots metadata.');
  assert.equal(meta.includes('noindex'), !expectIndexing);
  assert.match(html, /<title>[^<]+ – [^<]+<\/title>/);
  if (expectIndexing) {
    assert.ok(html.includes('https://schema.org') && html.includes('"WebSite"'));
    assert.match(html, /rel="alternate" hreflang="gu"/i);
    assert.match(html, /rel="alternate" hreflang="en"/i);
    const catalog = await (await get(web, `/${locale}/published`)).text();
    assert.match(catalog, /<meta property="og:title" content="[^"]+"/);
    assert.match(catalog, /<meta property="og:description" content="[^"]+"/);
    assert.match(catalog, /<meta name="twitter:card" content="summary_large_image"/);
    const search = await (await get(web, `/${locale}/published?q=release-check`)).text();
    assert.match(search, /<meta name="robots" content="noindex, follow"/);
  }
}

async function adminNonce() {
  const response = await get(admin, '/login');
  const csp = response.headers.get('content-security-policy') ?? '';
  const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1];
  assert.ok(nonce, 'Admin login must emit a CSP nonce.');
  assert.ok(!csp.includes("'unsafe-eval'"), 'Run this check against a production admin build.');
  assert.match(response.headers.get('cache-control') ?? '', /no-store/i);
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/i);
  assert.ok((await response.text()).includes(`nonce="${nonce}"`), 'Admin bootstrap is missing its request nonce.');
  return nonce;
}

const firstNonce = await adminNonce();
const secondNonce = await adminNonce();
assert.notEqual(firstNonce, secondNonce, 'Admin requests must receive distinct nonces.');
console.log('Release checks passed for API readiness, public robots and locale metadata, and admin cache and CSP headers.');
