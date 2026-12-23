import {mkdir, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const {values: args} = parseArgs({options: {
  url: {type: 'string'}, out: {type: 'string', default: './exports'}, local: {type: 'boolean'},
  'asset-origin': {type: 'string', multiple: true, default: []}
}});

const target = new URL(args.url ?? '');
const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname);
const route = target.pathname.match(/^\/(gu|en)\/published\/(?:articles|jobs|exams|results|schemes|employees|study|gk|current-affairs)\/([^/]+)$/);
const slug = route ? decodeURIComponent(route[2]) : '';
if (!route || !/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(slug) || slug.length > 160 ||
  target.search || target.hash || target.username || target.password ||
  (target.origin !== 'https://gujratistudypoint.in' && !(args.local && loopback && ['http:', 'https:'].includes(target.protocol)))) {
  throw new Error('Provide a canonical published Gujarati Study Point URL. An explicit --local flag permits a loopback development URL.');
}
const trusted = new Set(args['asset-origin'].map(value => {
  const origin = new URL(value);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Asset origins must be HTTPS origins.');
  }
  return origin.origin;
}));
const modulePath = process.env.GSP_PLAYWRIGHT_MODULE;
const playwright = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : 'playwright-core');
const chromium = playwright.chromium ?? playwright.default?.chromium;
if (!chromium) throw new Error('The configured Playwright module does not provide Chromium.');
const browser = await chromium.launch({headless: true,
  ...(process.env.GSP_CHROME_PATH ? {executablePath: process.env.GSP_CHROME_PATH} : {})});
try {
  const context = await browser.newContext({serviceWorkers: 'block', locale: route[1] === 'gu' ? 'gu-IN' : 'en-IN'});
  await context.route('**/*', async browserRoute => {
    const request = browserRoute.request();
    const url = new URL(request.url());
    const type = request.resourceType();
    if (request.method() !== 'GET' ||
      !(url.href === target.href || (url.origin === target.origin && ['stylesheet', 'script', 'font', 'image'].includes(type)) ||
        (type === 'image' && trusted.has(url.origin)))) {
      await browserRoute.abort();
      return;
    }
    const response = await browserRoute.fetch({maxRedirects: 0, timeout: 8000});
    if (response.status() < 300 || response.status() >= 400) {
      await browserRoute.fulfill({response});
      return;
    }
    const location = response.headers().location;
    const hosted = location && URL.canParse(location, url) ? new URL(location, url) : null;
    await response.dispose();
    if (type !== 'image' || !hosted || hosted.username || hosted.password || !trusted.has(hosted.origin)) {
      await browserRoute.abort();
      return;
    }
    const image = await browserRoute.fetch({url: hosted.href, maxRedirects: 0, timeout: 8000});
    if (!image.ok() || !/^image\/(jpeg|png|webp)\b/i.test(image.headers()['content-type'] ?? '')) {
      await image.dispose();
      await browserRoute.abort();
      return;
    }
    await browserRoute.fulfill({response: image});
  });

  const page = await context.newPage();
  const response = await page.goto(target.href, {waitUntil: 'domcontentloaded', timeout: 20_000});
  if (!response?.ok() || page.url() !== target.href) throw new Error('The canonical article is not currently published.');
  const revisionNode = page.locator('[data-article-pdf-revision]');
  await revisionNode.waitFor({state: 'attached', timeout: 12_000});
  const revision = await revisionNode.getAttribute('data-article-pdf-revision');
  if (!revision || !/^[a-f0-9]{64}$/.test(revision) || await page.locator('.print-article').count() !== 1) {
    throw new Error('The article lacks a current print revision.');
  }
  await page.locator('.print-article').evaluate(async article => {
    const images = Array.from(article.querySelectorAll('img'));
    images.forEach(image => { image.loading = 'eager'; });
    await Promise.race([
      Promise.all([document.fonts.ready, ...images.map(image => image.decode())]),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Printable assets did not finish loading.')), 10_000))
    ]);
    if (article.querySelector('[data-failed="true"]')) throw new Error('An article image could not be loaded.');
  }, undefined, {timeout: 12_000});
  const bytes = await page.pdf({preferCSSPageSize: true, printBackground: true, tagged: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>', footerTemplate: '<div style="text-align:right;width:100%;padding-right:14mm;font-size:9px"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error('The PDF exceeds the CMS 8 MiB limit.');
  const directory = resolve(args.out);
  const filename = `${route[1]}-${slug}-${revision.slice(0, 12)}.pdf`;
  await mkdir(directory, {recursive: true});
  await writeFile(join(directory, filename), bytes);
  await writeFile(join(directory, `${filename}.json`), JSON.stringify({locale: route[1], url: target.href, revision, filename}, null, 2));
  console.log(join(directory, filename));
} finally {
  await browser.close();
}
