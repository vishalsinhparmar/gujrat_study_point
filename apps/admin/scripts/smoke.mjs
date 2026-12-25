import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import process from 'node:process';
import {createDatabase, hashPassword, removeMedia} from '@gsp/database';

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
let coverId;
const coverBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+bCioAAAAASUVORK5CYII=', 'base64');

async function coverStatus(status) {
  if (!coverId) return;
  const response = await globalThis.fetch(`${api}/api/v1/media/${coverId}`);
  assert.equal(response.status, status);
  if (status === 200) assert.deepEqual(Buffer.from(await response.arrayBuffer()), coverBytes);
  assert.equal((await globalThis.fetch(`${api}/api/v1/media/${coverId}?w=512`)).status, status);
}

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
  const jobForm = '/content/new?kind=JOB';
  const articleForm = '/content/new?kind=ARTICLE';
  const invalid = await submit(jobForm, 'Create draft', {kind: 'JOB', 'gu-title': 'Keep this title', vacancies: '0'}, author);
  assert.equal(invalid.status, 200);
  const invalidHtml = await invalid.text();
  assert.ok(invalidHtml.includes('value="Keep this title"'));
  assert.ok(invalidHtml.includes('id="gu-summary-error"'));
  assert.ok(invalidHtml.includes('id="vacancies-error"'));
  assert.equal(await db.content.count({where: {authorId: users[0].id}}), 0);
  const draft = {
    'gu-title': 'કસોટી પ્રકાશન', 'gu-slug': slug, 'gu-summary': 'કસોટી માટે', 'gu-body': 'આ એક કસોટી છે.',
    'en-title': 'CMS integration fixture', 'en-slug': `${slug}-en`, 'en-summary': 'Verification only.',
    'en-body-format': 'Markdown', 'en-body': '## Test section\n\n**Formatted content**\n\n| Name | Date |\n| --- | --- |\n| Example | Today |',
    'en-cover-url': 'https://example.invalid/cover.png', 'en-cover-alt': 'Test cover', 'en-cover-caption': 'Test caption',
    'gu-detail-department': 'પરીક્ષણ વિભાગ', 'gu-detail-position': 'કસોટી પદ', 'gu-detail-qualification': 'કસોટી લાયકાત',
    'en-detail-department': 'Test department', 'en-detail-position': 'Test position', 'en-detail-qualification': 'Test qualification',
    vacancies: '3', deadline: '2030-01-01T18:00'
  };
  const path = (await expectRedirect(await submit(jobForm, 'Create draft', {...draft, kind: 'JOB'}, author), /^\/content\/.+\?saved=1$/)).split('?')[0];
  const privatePreview = await (await fetchPage(path, author)).text();
  assert.ok(privatePreview.includes('<strong>Formatted content</strong>'));
  assert.ok(privatePreview.includes('<figcaption>Test caption</figcaption>'));
  const guOnlySlug = `${slug}-gu-only`;
  const articleDraft = {kind: 'ARTICLE', 'gu-title': 'ફક્ત ગુજરાતી કસોટી', 'gu-slug': guOnlySlug,
    'gu-summary': 'ઉદાહરણ', 'gu-body': 'ચકાસણી.'};
  const adminDraft = (await expectRedirect(await submit(articleForm, 'Create draft', articleDraft, administrator), /^\/content\//)).split('?')[0];
  assert.equal((await fetchPage(adminDraft, author)).status, 404);
  if (process.env.MEDIA_LOCAL_DIR) {
    assert.ok(privatePreview.includes('Upload featured image from device'));
    const upload = new FormData();
    upload.set('file', new Blob([coverBytes], {type: 'image/png'}), 'cover.png');
    const response = await globalThis.fetch(base + path + '/inline-image', {
      method: 'POST', headers: {cookie: author, 'sec-fetch-site': 'same-origin'}, body: upload
    });
    assert.equal(response.status, 201);
    const {path: coverPath} = await response.json();
    coverId = coverPath.split('/').at(-1);
    draft['gu-cover-url'] = coverPath;
    draft['gu-cover-alt'] = 'Uploaded cover';
    draft['gu-cover-fit'] = 'cover';
    assert.equal((await fetchPage(coverPath, author)).status, 200);
    assert.equal((await fetchPage(coverPath)).status, 404);
    const other = await submit(adminDraft, 'Save draft', {...articleDraft, 'gu-cover-url': coverPath, 'gu-cover-alt': 'Wrong owner'}, administrator);
    assert.equal(other.status, 200);
    assert.match(await other.text(), /Upload a featured image for this item/);
    await coverStatus(404);
  }
  const deletePath = (await expectRedirect(await submit(articleForm, 'Create draft', {...articleDraft, 'gu-slug': `${slug}-delete`}, administrator), /^\/content\//)).split('?')[0];
  const deleteList = await (await fetchPage(`/?status=DRAFT&q=${slug}-delete`, administrator)).text();
  assert.ok(deleteList.includes(`href="${deletePath}#delete-draft"`));
  await expectRedirect(await submit(deletePath, 'Delete draft', {}, administrator), /error=/);
  await expectRedirect(await submit(deletePath, 'Delete draft', {'confirm-delete': 'yes'}, administrator), /deleted=1$/);
  assert.equal((await fetchPage(deletePath, administrator)).status, 404);
  const ownDraft = (await expectRedirect(await submit(articleForm, 'Create draft', {
    ...articleDraft, 'gu-slug': `${slug}-own-draft`
  }, author), /^\/content\//)).split('?')[0];
  await expectRedirect(await submit(ownDraft, 'Delete draft', {'confirm-delete': 'yes'}, author), /deleted=1$/);
  assert.equal((await fetchPage(ownDraft, author)).status, 404);
  for (const [kind, field, value, label] of [
    ['EXAM', 'detail-stage', 'Admit card', 'Update type'],
    ['RESULT', 'detail-result-type', 'Merit list', 'Result type'],
    ['SCHEME', 'gu-detail-benefits', 'કસોટી લાભ', 'Benefits'],
    ['EMPLOYEE', 'detail-reference-number', 'CIRC-001', 'Circular or resolution number'],
    ['STUDY', 'detail-format', 'Practice set', 'Resource format'],
    ['GK', 'detail-difficulty', 'Intermediate', 'Difficulty'],
    ['CURRENT_AFFAIRS', 'detail-event-date', '2025-01-01', 'Event date']
  ]) {
    const formPath = `/content/new?kind=${kind}`;
    const createForm = await (await fetchPage(formPath, administrator)).text();
    assert.ok(createForm.includes(`for="${field}">${label}</label>`), `${kind} has a dedicated ${label} field`);
    const values = {...articleDraft, kind, 'gu-slug': `${slug}-${kind.toLowerCase().replaceAll('_', '-')}`, [field]: value};
    const item = (await expectRedirect(await submit(formPath, 'Create draft', values, administrator), /^\/content\//)).split('?')[0];
    const updateTitle = `Updated ${kind} draft`;
    await expectRedirect(await submit(item, 'Save draft', {...values, 'gu-title': updateTitle}, administrator), /saved=1$/);
    const saved = await db.content.findUniqueOrThrow({where: {id: item.split('/').at(-1)}, include: {translations: true}});
    assert.equal(saved.kind, kind);
    assert.equal(saved.experienceVersion, 2);
    assert.equal(saved.translations[0].title, updateTitle);
    const group = field.startsWith('gu-') ? 'localized' : 'shared';
    assert.equal(saved.translations[0].details.editorial[group][field.split('detail-')[1]], value);
    await expectRedirect(await submit(item, 'Delete draft', {'confirm-delete': 'yes'}, administrator), /deleted=1$/);
  }
  const list = await (await fetchPage('/?kind=JOB&q=CMS+integration', administrator)).text();
  assert.ok(list.includes(`href="${path}"`));
  assert.ok(!list.includes(`href="${adminDraft}"`));
  await expectRedirect(await submit(path, 'Save draft', draft, author), /saved=1$/);
  const stale = await submit(path, 'Save draft', {...draft, 'en-title': 'Keep my stale edit', version: '0'}, author);
  assert.equal(stale.status, 200);
  const staleHtml = await stale.text();
  assert.ok(staleHtml.includes('Copy your changes before reloading'));
  assert.ok(staleHtml.includes('value="Keep my stale edit"'));
  await publicStatus('JOB', slug, 404);
  assert.ok((await (await fetchPage(path, author)).text()).includes('At least one official HTTPS source'));
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /error=/);
  const source = {'source-0-url': 'https://example.invalid/cms-test-only', 'source-0-date': '2025-01-01', 'source-0-title': 'Official test bulletin',
    categories: categorySlug, tags: tagSlug};
  await expectRedirect(await submit(path, 'Save draft', {...draft, ...source}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Save draft', {...draft, ...source}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Schedule publication', {
    'schedule-at': new Date(Date.now() + 24 * 3600_000).toISOString().slice(0, 16)
  }, editor), /saved=1$/);
  const later = new Date(Date.now() + 48 * 3600_000).toISOString().slice(0, 16);
  await expectRedirect(await submit(`${path}?edit=1`, 'Save scheduled changes', {...draft, ...source, 'publication-time': later}, editor), /saved=1$/);
  const scheduledRecord = await db.content.findUniqueOrThrow({where: {id: path.split('/').at(-1)}});
  assert.equal(scheduledRecord.publishedAt.toISOString().slice(0, 16), later);
  await publicStatus('JOB', slug, 404);
  await coverStatus(404);
  await expectRedirect(await submit(path, 'Archive', {action: 'archive'}, editor), /saved=1$/);
  await expectRedirect(await submit(path, 'Reopen as draft', {action: 'reopen'}, editor), /saved=1$/);
  await expectRedirect(await submit(path, 'Submit for review', {action: 'submit'}, author), /saved=1$/);
  await expectRedirect(await submit(path, 'Publish now', {action: 'publish'}, editor), /saved=1$/);
  await publicStatus('JOB', slug, 200);
  await coverStatus(200);
  const publishedRecord = await db.content.findUniqueOrThrow({where: {id: path.split('/').at(-1)}});
  const onlineEdit = await submit(`${path}?edit=1`, 'Update public article', {...draft, ...source,
    'en-body': `${draft['en-body']}\n\nUpdated after publication.`}, editor);
  await expectRedirect(onlineEdit, /saved=1$/);
  const updatedRecord = await db.content.findUniqueOrThrow({where: {id: path.split('/').at(-1)}});
  assert.deepEqual(updatedRecord.publishedAt, publishedRecord.publishedAt);
  await publicStatus('JOB', slug, 200);
  const english = await globalThis.fetch(`${api}/api/v1/content/en/JOB/${slug}-en`);
  assert.equal(english.status, 200);
  const detail = (await english.json()).data;
  assert.equal(detail.recruitment.vacancies, 3);
  assert.equal(detail.details.editorial.localized.position, 'Test position');
  assert.equal(detail.details.presentation.bodyFormat, 'Markdown');
  assert.equal(detail.details.presentation.sourceTitles['https://example.invalid/cms-test-only'], 'Official test bulletin');
  assert.deepEqual(detail.categories, [{name: 'Career guidance', slug: categorySlug}]);
  assert.deepEqual(detail.tags, [{name: 'Practice', slug: tagSlug}]);
  const taxonomyFilter = await globalThis.fetch(`${api}/api/v1/content/en?category=${categorySlug}&tag=${tagSlug}`);
  assert.equal(taxonomyFilter.status, 200);
  assert.deepEqual((await taxonomyFilter.json()).data.map((entry) => entry.slug), [`${slug}-en`]);
  const history = (await (await fetchPage(path, editor)).text()).replaceAll('<!-- -->', '');
  assert.ok(/Version \d+ · published/.test(history), 'Revision history lists the publication action.');
  assert.ok(!(await (await fetchPage(path, author)).text()).includes('Set as homepage lead'));

  await expectRedirect(await submit(adminDraft, 'Submit for review', {action: 'submit'}, administrator), /saved=1$/);
  await expectRedirect(await submit(adminDraft, 'Publish now', {action: 'publish'}, administrator), /saved=1$/);
  const subject = await db.quizTaxonomy.create({data: {kind: 'SUBJECT', slug, gu: 'કસોટી', en: 'Import smoke'}});
  const topic = await db.quizTaxonomy.create({data: {kind: 'TOPIC', slug, gu: 'કસોટી', en: 'Import smoke topic', parentId: subject.id}});
  const importFields = {articleId: adminDraft.split('/').at(-1), topicId: topic.id, locale: 'gu'};
  const missing = await expectRedirect(await submit('/quizzes', 'Import draft candidates', importFields, administrator), /importError=.*#question-bank$/);
  assert.match(await (await fetchPage(missing, administrator)).text(), /No complete numbered questions/);
  assert.equal(await db.quizQuestion.count({where: {topicId: topic.id}}), 0);
  const mcqMarkdown = Array.from({length: 25}, (_, i) =>
    `**${i + 1}.** ગુજરાતી કસોટી ${i + 1}?\n**A.** એક\nB. બે\n(C) ત્રણ\nD: ચાર`).join('\n\n');
  const imported = await expectRedirect(await submit('/quizzes', 'Import draft candidates', {...importFields, mcqMarkdown}, administrator), /imported=25&skipped=0#question-bank$/);
  assert.match(await (await fetchPage(imported, administrator)).text(), /25(?:<!-- -->)? drafts imported/);
  await expectRedirect(await submit('/quizzes', 'Import draft candidates', {...importFields, mcqMarkdown}, administrator), /imported=0&skipped=25#question-bank$/);
  const questions = await db.quizQuestion.findMany({where: {topicId: topic.id}});
  assert.equal(questions.length, 25);
  assert.ok(questions.every(question => question.status === 'DRAFT' && question.content.correct === -1));
  const search = await fetchPage('/quizzes?q=' + encodeURIComponent('ગુજરાતી કસોટી 25'), administrator);
  assert.match((await search.text()).replaceAll('<!-- -->', ''), /1 match for/);
  const nextPage = await fetchPage(`/quizzes?topic=${topic.id}&questionStatus=DRAFT&page=2`, administrator);
  const nextPageHtml = (await nextPage.text()).replaceAll('<!-- -->', '');
  assert.match(nextPageHtml, /Page 2 of 2/);
  assert.match(nextPageHtml, /25 questions/);
  const target = questions[0];
  await expectRedirect(await submit('/quizzes', 'Delete draft', {
    id: target.id, version: String(target.version), action: 'delete'
  }, administrator), /status=deleted#question-bank$/);
  assert.equal(await db.quizQuestion.count({where: {topicId: topic.id}}), 24);
  assert.equal((await homepage('gu')).lead.slug, guOnlySlug);
  await expectRedirect(await submit(path, 'Set as homepage lead', {'feature-action': 'select'}, editor), /saved=1$/);
  const selected = await homepage('gu');
  assert.equal(selected.lead.slug, slug);
  if (coverId) {
    assert.equal(selected.lead.details.presentation.image, `/media/${coverId}`);
    assert.equal(selected.lead.details.presentation.imageFit, 'cover');
  }
  assert.ok(!selected.latest.some((item) => item.slug === slug));
  assert.equal((await homepage('en')).lead.slug, `${slug}-en`);
  if (web) {
    for (const [locale, expected] of [['gu', 'કસોટી પ્રકાશન'], ['en', 'CMS integration fixture']]) {
      const response = await globalThis.fetch(`${web}/${locale}`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].includes(expected), `${locale} homepage renders the selected lead`);
      assert.ok(html.includes(`href="/${locale}/published?category=jobs"`));
      assert.ok(html.includes(`class="nav-link" aria-current="page" href="/${locale}"`));
      assert.ok(!html.includes('prototype-banner'));
      const category = await globalThis.fetch(`${web}/${locale}/published?category=jobs`);
      assert.equal(category.status, 200);
      const categoryHtml = await category.text();
      assert.ok(categoryHtml.includes(`class="nav-link" aria-current="page" href="/${locale}/published?category=jobs"`));
      assert.ok(!categoryHtml.includes(`class="nav-link" aria-current="page" href="/${locale}"`));
    }
    const legacy = await globalThis.fetch(`${web}/en/jobs`, {redirect: 'manual'});
    assert.equal(legacy.status, 307);
    assert.equal(legacy.headers.get('location'), '/en/published?category=jobs');
    const article = await globalThis.fetch(`${web}/en/published/jobs/${slug}-en`);
    assert.equal(article.status, 200);
    const articleHtml = await article.text();
    assert.ok(articleHtml.includes(`href="/en/published?topic=${categorySlug}"`));
    for (const markup of ['<strong>Formatted content</strong>', '<table>', '<figcaption>Test caption</figcaption>', 'Official test bulletin', 'Test position']) {
      assert.ok(articleHtml.includes(markup), `Public detail shows ${markup}`);
    }
    const collection = await globalThis.fetch(`${web}/en/published?topic=${categorySlug}&tag=${tagSlug}`);
    assert.equal(collection.status, 200);
    assert.ok((await collection.text()).includes(`href="/en/published/jobs/${slug}-en"`));
    if (coverId) {
      const mediaPath = `/media/${coverId}`;
      const image = await globalThis.fetch(web + mediaPath);
      assert.equal(image.status, 200);
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), coverBytes);
      for (const route of ['/gu', '/gu/published?category=jobs', `/gu/published/jobs/${slug}`]) {
        const response = await globalThis.fetch(web + route);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.ok(html.includes(`src="${mediaPath}?w=`));
        assert.ok(html.includes(`srcSet="${mediaPath}?w=`) || html.includes(`srcset="${mediaPath}?w=`));
      }
      await expectRedirect(await submit(`${path}?edit=1`, 'Update public article', {...draft, ...source, 'gu-cover-url': ''}, editor), /saved=1$/);
      await coverStatus(404);
      await expectRedirect(await submit(`${path}?edit=1`, 'Update public article', {...draft, ...source}, editor), /saved=1$/);
      await coverStatus(200);
    }
  }
  await expectRedirect(await submit(path, 'Remove from homepage lead', {'feature-action': 'clear'}, editor), /saved=1$/);
  assert.equal((await homepage('gu')).lead.slug, guOnlySlug);
  await expectRedirect(await submit(adminDraft, 'Set as homepage lead', {'feature-action': 'select'}, administrator), /saved=1$/);
  assert.equal((await homepage('en')).lead.slug, `${slug}-en`, 'Missing translations use the latest in-language story.');
  const activeList = `/?status=PUBLISHED&q=${slug}-en`;
  const inactiveList = `/?status=INACTIVE&q=${slug}-en`;
  assert.ok((await (await fetchPage(activeList, editor)).text()).includes('>Deactivate</button>'));
  assert.ok(!(await (await fetchPage(path, author)).text()).includes('>Deactivate</button>'));
  const previousPublication = (await db.content.findUniqueOrThrow({where: {id: path.split('/').at(-1)}})).publishedAt;
  await expectRedirect(await submit(activeList, 'Deactivate', {visibility: 'deactivate'}, editor), /visibility=inactive$/);
  await publicStatus('JOB', slug, 404);
  await coverStatus(404);
  const hidden = await globalThis.fetch(`${api}/api/v1/content/en?category=${categorySlug}`);
  assert.equal(hidden.status, 200);
  assert.deepEqual((await hidden.json()).data, []);
  const hiddenHome = await homepage('gu');
  assert.ok(!hiddenHome.sections.jobs.some((entry) => entry.slug === slug));
  assert.notEqual(hiddenHome.lead?.slug, slug);
  if (web) {
    assert.equal((await globalThis.fetch(`${web}/en/published/jobs/${slug}-en`)).status, 404);
    assert.ok(!(await (await globalThis.fetch(`${web}/en/published?topic=${categorySlug}`)).text()).includes(`href="/en/published/jobs/${slug}-en"`));
  }
  await expectRedirect(await submit(inactiveList, 'Activate', {visibility: 'activate'}, editor), /visibility=active$/);
  await publicStatus('JOB', slug, 200);
  assert.deepEqual((await db.content.findUniqueOrThrow({where: {id: path.split('/').at(-1)}})).publishedAt, previousPublication);
  if (web) assert.equal((await globalThis.fetch(`${web}/en/published/jobs/${slug}-en`)).status, 200);
  await expectRedirect(await submit(path, 'Deactivate', {visibility: 'deactivate'}, editor), /visibility=inactive$/);
  await publicStatus('JOB', slug, 404);
  await expectRedirect(await submit(adminDraft, 'Deactivate', {visibility: 'deactivate'}, administrator), /visibility=inactive$/);
  assert.equal((await db.homepageFeature.findUniqueOrThrow({where: {id: 1}})).contentId, null);
  assert.notEqual((await homepage('gu')).lead?.slug, guOnlySlug);
  await expectRedirect(await submit('/', 'Sign out', {}, author), /^\/login$/);
  assert.equal((await fetchPage('/', author)).status, 307);
  console.log(`All nine content types, draft deletion, public visibility, editorial workflow, homepage selection, taxonomy, and sessions passed${web ? ', including rendered website checks' : ''}.`);
} finally {
  const ids = users.map(({id}) => id);
  try {
    await db.quizQuestion.deleteMany({where: {topic: {slug, kind: 'TOPIC'}}});
    await db.quizTaxonomy.deleteMany({where: {slug, kind: 'TOPIC'}});
    await db.quizTaxonomy.deleteMany({where: {slug, kind: 'SUBJECT'}});
    if (coverId) {
      const asset = await db.mediaAsset.delete({where: {id: coverId}});
      await removeMedia(asset.storageKey);
    }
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
