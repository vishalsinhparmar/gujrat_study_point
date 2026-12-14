import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {randomUUID} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import database from '@gsp/database';
import sharp from 'sharp';
import main from '../dist/main.js';
import config from '../dist/config.js';
import service from '../dist/content/content.service.js';

test('projects only valid public cover metadata onto cards', async () => {
  const presentation = {image: 'https://example.invalid/cover.jpg', alt: 'Open textbook', caption: 'Study material',
    imageFit: 'cover', byline: 'Private field'};
  const row = {content: {publishedAt: new Date(), updatedAt: new Date()}, slug: 'cover',
    details: {presentation, editorial: {internalNote: 'Private field'}}};
  const invalid = {...row, slug: 'invalid', details: {presentation: {...presentation, image: 'http://example.invalid/cover.jpg'}}};
  const uncatalogued = {...row, slug: 'plain', details: {editorial: {internalNote: 'Private field'}}};
  const query = {page: 1, limit: 10};
  const repository = {
    list: async () => [[row, invalid, uncatalogued], 3],
    homepage: async () => ({lead: row, latest: [row, invalid], sections: {jobs: [row], study: [], schemes: [], employees: []}})
  };
  const content = new service.ContentService(repository);
  const {data: catalog} = await content.list('gu', query);
  const {data: home} = await content.homepage('gu');
  const expected = {presentation: {image: presentation.image, alt: presentation.alt, caption: presentation.caption, imageFit: 'cover'}};
  assert.deepEqual(catalog[0].details, expected);
  assert.equal(catalog[1].details, undefined);
  assert.equal(catalog[2].details, undefined);
  assert.deepEqual(home.lead.details, expected);
  assert.deepEqual(home.latest[0].details, expected);
  assert.equal(home.latest[1].details, undefined);
  assert.deepEqual(home.sections.jobs[0].details, expected);
});

test('checks database and port configuration', () => {
  assert.throws(() => config.readConfig({}), /DATABASE_URL/);
  assert.throws(() => config.readConfig({DATABASE_URL: 'https://example.invalid'}), /DATABASE_URL/);
  assert.throws(() => config.readConfig({DATABASE_URL: 'postgres://localhost/db', API_PORT: '70000'}), /API_PORT/);
  assert.equal(config.readConfig({DATABASE_URL: 'postgres://localhost/db'}).port, 4000);
});

test('serves eligible translations through PostgreSQL', {skip: !process.env.TEST_DATABASE_URL}, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = database.createDatabase(process.env.DATABASE_URL);
  const ids = [];
  const nonce = randomUUID();
  const title = `પરીક્ષા વાંચન ${nonce}`;
  const publishedAt = new Date('2025-01-01T00:00:00Z');
  const articleSlug = `guide-${nonce}`;
  const jobSlug = `recruitment-${nonce}`;
  const cover = {image: 'https://example.invalid/study-cover.jpg', alt: 'Study notes', caption: 'Revision guide'};
  let app;

  async function add(slug, {kind = 'ARTICLE', status = 'PUBLISHED', date = publishedAt, source = false} = {}) {
    const id = randomUUID();
    await db.content.create({
      data: {
        id, kind, status, publishedAt: date,
        translations: {create: [
          {locale: 'gu', slug, title, summary: 'અભ્યાસ માર્ગદર્શિકા', paragraphs: ['ઉદાહરણ'],
            details: {presentation: cover, editorial: {internalNote: 'Private field'}}},
          ...(slug === articleSlug ? [{
            locale: 'en', slug: `english-${nonce}`, title: `Study guide ${nonce}`, summary: 'Read and review.', paragraphs: ['Example.']
          }] : [])
        ]},
        ...(source ? {sources: {create: {url: 'https://example.invalid/isolated-test', verifiedAt: date}}} : {}),
        ...(kind === 'JOB' ? {recruitment: {create: {vacancies: 1, deadline: new Date('2025-03-01T00:00:00Z')}}} : {})
      }
    });
    ids.push(id);
  }

  try {
    await add(articleSlug);
    await db.$executeRaw`UPDATE "Content" SET "publishedAt" = now() WHERE "id" = ${ids[0]}::uuid`;
    await add(`draft-${nonce}`, {status: 'DRAFT', date: null});
    await add(`future-${nonce}`, {date: new Date('2099-01-01T00:00:00Z')});
    await add(`unverified-${nonce}`, {kind: 'JOB'});
    await add(jobSlug, {kind: 'JOB', source: true});

    app = await main.createApp(true);
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const request = async (path, status = 200) => {
      const response = await globalThis.fetch(base + path);
      assert.equal(response.status, status, path);
      return response.json();
    };
    await request('/api/v1/health/ready');
    const docs = await request('/api/docs-json');
    assert.ok(docs.paths['/api/v1/content/{locale}/{kind}/{slug}']);
    const query = encodeURIComponent(title);
    const list = await request(`/api/v1/content/gu?q=${query}&limit=1`);
    assert.equal(list.pagination.total, 2);
    assert.equal(list.data.length, 1);
    assert.deepEqual(list.data[0].details, {presentation: cover});
    const homepage = await request('/api/v1/content/gu/homepage');
    const publicStories = [homepage.data.lead, ...homepage.data.latest, ...Object.values(homepage.data.sections).flat()].filter(Boolean);
    assert.ok(!publicStories.some(entry => entry.slug === `draft-${nonce}` || entry.slug === `future-${nonce}`));
    assert.deepEqual(publicStories.find(entry => entry.slug === articleSlug)?.details, {presentation: cover});
    const next = await request(`/api/v1/content/gu?q=${query}&limit=1&page=2`);
    assert.notEqual(next.data[0].slug, list.data[0].slug);
    const literal = await request(`/api/v1/content/gu?q=${encodeURIComponent(nonce + ' %')}`);
    assert.equal(literal.pagination.total, 0);
    const detail = await request(`/api/v1/content/gu/ARTICLE/${articleSlug}`);
    assert.equal(detail.data.translations.find((entry) => entry.locale === 'en').slug, `english-${nonce}`);
    const job = await request(`/api/v1/content/gu/JOB/${jobSlug}`);
    assert.equal(job.data.recruitment.status, 'expired');
    assert.equal(job.data.sources.length, 1);
    const sitemap = await request('/api/v1/content/gu/sitemap');
    const sitemapArticle = sitemap.data.find((entry) => entry.slug === articleSlug);
    assert.ok(sitemapArticle?.translations.some((entry) => entry.slug === `english-${nonce}`));
    const storedArticle = await db.content.findUniqueOrThrow({where: {id: ids[0]}});
    assert.equal(sitemapArticle.updatedAt, storedArticle.updatedAt.toISOString());
    assert.ok(!sitemap.data.some((entry) => entry.slug === jobSlug || entry.slug === `draft-${nonce}` || entry.slug === `future-${nonce}`));
    await db.content.update({where: {id: ids[2]}, data: {publishedAt}});
    assert.ok((await request('/api/v1/content/gu/sitemap')).data.some((entry) => entry.slug === `future-${nonce}`));
    assert.ok((await request(`/api/v1/content/gu?q=${query}`)).data.some(entry => entry.slug === `future-${nonce}`));
    const dueHomepage = await request('/api/v1/content/gu/homepage');
    assert.ok([dueHomepage.data.lead, ...dueHomepage.data.latest].some(entry => entry?.slug === `future-${nonce}`));
    await db.content.update({where: {id: ids[2]}, data: {status: 'ARCHIVED'}});
    assert.ok(!(await request('/api/v1/content/gu/sitemap')).data.some((entry) => entry.slug === `future-${nonce}`));
    await request(`/api/v1/content/gu/ARTICLE/future-${nonce}`, 404);
    await request(`/api/v1/content/gu/JOB/unverified-${nonce}`, 404);
    await request(`/api/v1/content/en/ARTICLE/${articleSlug}`, 404);
    await request('/api/v1/content/gu?limit=51', 400);
    await request('/api/v1/content/gu?unknown=anything', 400);

    const mediaDir = await mkdtemp(join(tmpdir(), 'gsp-test-media-'));
    const previousMediaDir = process.env.MEDIA_LOCAL_DIR;
    process.env.MEDIA_LOCAL_DIR = mediaDir;
    const id = randomUUID();
    const storageKey = `${ids[0]}-${id}.png`;
    const media = `/api/v1/media/${id}`;
    try {
      const original = await sharp({create: {width: 1600, height: 900, channels: 3, background: '#852e2b'}}).png().toBuffer();
      await database.storeMedia(storageKey, original, 'image/png');
      await db.mediaAsset.create({data: {id, storageKey, mimeType: 'image/png', sizeBytes: original.length}});
      await db.contentTranslation.updateMany({where: {contentId: ids[0], locale: 'gu'}, data: {
        details: {presentation: {...cover, image: `/media/${id}`}}
      }});
      const full = await globalThis.fetch(base + media);
      assert.equal(full.status, 200);
      assert.deepEqual(Buffer.from(await full.arrayBuffer()), original);
      const resized = await globalThis.fetch(`${base}${media}?w=512`);
      assert.equal(resized.status, 200);
      assert.match(resized.headers.get('cache-control'), /private, no-store/);
      assert.equal(resized.headers.get('content-type'), 'image/webp');
      const encoded = Buffer.from(await resized.arrayBuffer());
      assert.ok(encoded.length < original.length);
      const {width, height} = await sharp(encoded).metadata();
      assert.equal(width, 512);
      assert.equal(height, 288);
      await request(`${media}?w=9000`, 400);
      await db.content.update({where: {id: ids[0]}, data: {status: 'ARCHIVED'}});
      await request(`${media}?w=512`, 404);
      await request(media, 404);
    } finally {
      if (previousMediaDir === undefined) delete process.env.MEDIA_LOCAL_DIR;
      else process.env.MEDIA_LOCAL_DIR = previousMediaDir;
      await db.mediaAsset.deleteMany({where: {id}});
      await rm(mediaDir, {recursive: true, force: true});
    }
  } finally {
    await app?.close();
    try {
      if (ids.length) await db.content.deleteMany({where: {id: {in: ids}}});
    } finally {
      await db.$disconnect();
    }
  }
});
