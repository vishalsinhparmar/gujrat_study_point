import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import process from 'node:process';
import {createDatabase, hashPassword} from '@gsp/database';

const base = process.env.TEST_ADMIN_ORIGIN;
const api = process.env.TEST_API_ORIGIN;
const web = process.env.TEST_WEB_ORIGIN;
const url = process.env.TEST_DATABASE_URL;
if (!base || !api || !url) throw new Error('Set dedicated TEST_ADMIN_ORIGIN, TEST_API_ORIGIN and TEST_DATABASE_URL.');
if (![base, api, url, ...(web ? [web] : [])].every((address) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(address).hostname))) {
  throw new Error('Run the CMS smoke test against isolated loopback services.');
}
const db = createDatabase(url);
const nonce = randomUUID();
const email = (role) => `${role.toLowerCase()}-${nonce}@example.invalid`;
const password = randomBytes(24).toString('base64url');
const slug = `proof-${nonce}`;
const categorySlug = `category-${nonce}`;
const tagSlug = `tag-${nonce}`;
const users = [];

function decode(value) {
  return value.replace(/&(?:amp|quot|#x27|#x2F|lt|gt);/g, (entity) =>
    ({'&amp;': '&', '&quot;': '"', '&#x27;': "'", '&#x2F;': '/', '&lt;': '<', '&gt;': '>'})[entity]);
}

async function fetchPage(path, cookie) {
  return globalThis.fetch(base + path, {redirect: 'manual', headers: cookie ? {cookie} : {}});
}

async function submit(path, button, values, cookie) {
  const page = await fetchPage(path, cookie);
  assert.equal(page.status, 200);
  const html = await page.text();
  const selected = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)]
    .map((match) => match[1])
    .find((form) => form.includes(`>${button}</button>`));
  assert.ok(selected, button);
  const form = new globalThis.FormData();
  for (const [input] of selected.matchAll(/<input\b[^>]*>/g)) {
    if (!input.includes('type="hidden"')) continue;
    const name = input.match(/\bname="([^"]*)"/)?.[1];
    const value = input.match(/\bvalue="([^"]*)"/)?.[1] ?? '';
    if (name) form.append(decode(name), decode(value));
  }
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return globalThis.fetch(base + path, {
    method: 'POST', redirect: 'manual', body: form,
    headers: {origin: base, ...(cookie ? {cookie} : {})}
  });
}

async function signIn(role) {
  const response = await submit('/login', 'Sign in', {email: email(role), password});
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/');
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=strict/i);
  return cookie.split(';')[0];
}

async function publicStatus(kind, articleSlug, expected) {
  const response = await globalThis.fetch(`${api}/api/v1/content/gu/${kind}/${articleSlug}`);
  assert.equal(response.status, expected);
}

async function homepage(locale) {
  const response = await globalThis.fetch(`${api}/api/v1/content/${locale}/homepage`);
  assert.equal(response.status, 200);
  return (await response.json()).data;
}

async function expectRedirect(response, pattern) {
  assert.equal(response.status, 303);
  const location = response.headers.get('location');
  assert.match(location, pattern);
  return location;
}

try {
  const feature = await db.homepageFeature.findUniqueOrThrow({where: {id: 1}});
  assert.equal(feature.contentId, null, 'Use a test database with an empty homepage selection.');
  const passwordHash = await hashPassword(password);
  for (const role of ['AUTHOR', 'EDITOR', 'ADMINISTRATOR']) {
    users.push(await db.adminUser.create({data: {email: email(role), role, passwordHash}, select: {id: true}}));
  }
  assert.equal((await fetchPage('/')).status, 307);
  const author = await signIn('AUTHOR');
  const editor = await signIn('EDITOR');
  const administrator = await signIn('ADMINISTRATOR');
  assert.ok(!(await (await fetchPage('/taxonomy', author)).text()).includes('Create category'));
  await expectRedirect(await submit('/taxonomy', 'Create category', {
    slug: categorySlug, 'gu-name': 'ભરતી માર્ગદર્શન', 'en-name': 'Recruitment guidance'
  }, editor), /status=saved$/);
  await expectRedirect(await submit(`/taxonomy?q=${categorySlug}`, 'Save names', {
    'gu-name': 'રોજગાર માર્ગદર્શન', 'en-name': 'Career guidance'
  }, editor), /status=saved$/);
  await expectRedirect(await submit('/taxonomy?kind=tag', 'Create tag', {
    slug: tagSlug, 'gu-name': 'કસોટી', 'en-name': 'Practice'
  }, editor), /status=saved$/);
  const path = await expectRedirect(await submit('/', 'Create draft', {kind: 'JOB'}, author), /^\/content\//);
  const adminDraft = await expectRedirect(await submit('/', 'Create draft', {kind: 'ARTICLE'}, administrator), /^\/content\//);
  assert.equal((await fetchPage(adminDraft, author)).status, 404);
  const draft = {
    'gu-title': 'કસોટી પ્રકાશન', 'gu-slug': slug, 'gu-summary': 'કસોટી માટે', 'gu-body': 'આ એક કસોટી છે.',
    'en-title': 'CMS integration fixture', 'en-slug': `${slug}-en`, 'en-summary': 'Verification only.', 'en-body': 'Test content.',
    vacancies: '3'
  };
  await expectRedirect(await submit(path, 'Save draft', draft, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Save draft', {...draft, version: '0'}, author), /error=/);
  await publicStatus('JOB', slug, 404);
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /saved=1$/);
  await publicStatus('JOB', slug, 404);
  await expectRedirect(await submit(path, 'Publish now', {action: 'publish'}, editor), /error=/);
  await expectRedirect(await submit(path, 'Return to draft', {action: 'return'}, editor), /saved=1$/);
  const source = {sources: '2025-01-01 https://example.invalid/cms-test-only', categories: categorySlug, tags: tagSlug};
  await expectRedirect(await submit(path, 'Save draft', {...draft, ...source}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Save draft', {...draft, ...source}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Schedule publication', {
    'schedule-at': new Date(Date.now() + 24 * 3600_000).toISOString().slice(0, 16)
  }, editor), /saved=1$/);
  await publicStatus('JOB', slug, 404);
  await expectRedirect(await submit(path, 'Archive', {action: 'archive'}, editor), /saved=1$/);
  await expectRedirect(await submit(path, 'Reopen as draft', {action: 'reopen'}, editor), /saved=1$/);
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Publish now', {action: 'publish'}, editor), /saved=1$/);
  await publicStatus('JOB', slug, 200);
  const english = await globalThis.fetch(`${api}/api/v1/content/en/JOB/${slug}-en`);
  assert.equal(english.status, 200);
  const detail = (await english.json()).data;
  assert.equal(detail.recruitment.vacancies, 3);
  assert.deepEqual(detail.categories, [{name: 'Career guidance', slug: categorySlug}]);
  assert.deepEqual(detail.tags, [{name: 'Practice', slug: tagSlug}]);
  const taxonomyFilter = await globalThis.fetch(`${api}/api/v1/content/en?category=${categorySlug}&tag=${tagSlug}`);
  assert.equal(taxonomyFilter.status, 200);
  assert.deepEqual((await taxonomyFilter.json()).data.map((entry) => entry.slug), [`${slug}-en`]);
  const history = (await (await fetchPage(path, editor)).text()).replaceAll('<!-- -->', '');
  assert.ok(/Version \d+ · published/.test(history), 'Revision history lists the publication action.');
  assert.ok(!(await (await fetchPage(path, author)).text()).includes('Set as homepage lead'));

  const guOnlySlug = `${slug}-gu-only`;
  await expectRedirect(await submit(adminDraft, 'Save draft', {
    'gu-title': 'ફક્ત ગુજરાતી કસોટી', 'gu-slug': guOnlySlug, 'gu-summary': 'ઉદાહરણ', 'gu-body': 'ચકાસણી.'
  }, administrator), /saved=1$/);
  await expectRedirect(await submit(adminDraft, 'Submit for review', {action: 'submit'}, administrator), /saved=1$/);
  await expectRedirect(await submit(adminDraft, 'Publish now', {action: 'publish'}, administrator), /saved=1$/);
  assert.equal((await homepage('gu')).lead.slug, guOnlySlug);
  await expectRedirect(await submit(path, 'Set as homepage lead', {'feature-action': 'select'}, editor), /saved=1$/);
  const selected = await homepage('gu');
  assert.equal(selected.lead.slug, slug);
  assert.ok(!selected.latest.some((item) => item.slug === slug));
  assert.equal((await homepage('en')).lead.slug, `${slug}-en`);
  if (web) {
    for (const [locale, expected] of [['gu', 'કસોટી પ્રકાશન'], ['en', 'CMS integration fixture']]) {
      const response = await globalThis.fetch(`${web}/${locale}`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].includes(expected), `${locale} homepage renders the selected lead`);
      assert.ok(html.includes(`href="/${locale}/published?category=jobs"`));
      assert.ok(!html.includes('prototype-banner'));
    }
    const legacy = await globalThis.fetch(`${web}/en/jobs`, {redirect: 'manual'});
    assert.equal(legacy.status, 307);
    assert.equal(legacy.headers.get('location'), '/en/published?category=jobs');
    const article = await globalThis.fetch(`${web}/en/published/jobs/${slug}-en`);
    assert.equal(article.status, 200);
    assert.ok((await article.text()).includes(`href="/en/published?topic=${categorySlug}"`));
    const collection = await globalThis.fetch(`${web}/en/published?topic=${categorySlug}&tag=${tagSlug}`);
    assert.equal(collection.status, 200);
    assert.ok((await collection.text()).includes(`href="/en/published/jobs/${slug}-en"`));
  }
  await expectRedirect(await submit(path, 'Remove from homepage lead', {'feature-action': 'clear'}, editor), /saved=1$/);
  assert.equal((await homepage('gu')).lead.slug, guOnlySlug);
  await expectRedirect(await submit(adminDraft, 'Set as homepage lead', {'feature-action': 'select'}, administrator), /saved=1$/);
  assert.equal((await homepage('en')).lead.slug, `${slug}-en`, 'Missing translations use the latest in-language story.');
  await expectRedirect(await submit(path, 'Archive', {action: 'archive'}, editor), /saved=1$/);
  await publicStatus('JOB', slug, 404);
  await expectRedirect(await submit(adminDraft, 'Archive', {action: 'archive'}, administrator), /saved=1$/);
  assert.equal((await db.homepageFeature.findUniqueOrThrow({where: {id: 1}})).contentId, null);
  assert.notEqual((await homepage('gu')).lead?.slug, guOnlySlug);
  await expectRedirect(await submit('/', 'Sign out', {}, author), /^\/login$/);
  assert.equal((await fetchPage('/', author)).status, 307);
  console.log(`Editorial workflow, homepage selection, bilingual fallback, taxonomy, and session revocation passed${web ? ', including rendered website checks' : ''}.`);
} finally {
  const ids = users.map(({id}) => id);
  try {
    if (ids.length) {
      await db.content.deleteMany({where: {authorId: {in: ids}}});
      await db.adminUser.deleteMany({where: {id: {in: ids}}});
    }
    await db.category.deleteMany({where: {translations: {some: {locale: 'en', slug: categorySlug}}}});
    await db.tag.deleteMany({where: {translations: {some: {locale: 'en', slug: tagSlug}}}});
  } finally {
    await db.$disconnect();
  }
}
