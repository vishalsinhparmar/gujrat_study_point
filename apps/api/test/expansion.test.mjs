import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import process from 'node:process';
import test from 'node:test';
import database from '@gsp/database';
import main from '../dist/main.js';

test('imports published Gujarati and English MCQ layouts without guessing answers', () => {
  const gu = '### પ્રશ્ન ૧. નર્મદા ક્યાંથી નીકળે છે?\n\n(A) મુલતાઈ  \n(B) અમરકંટક\n(C) સુરત\n(D) વડોદરા\n\n**Answer: B**';
  const en = '### Question 1. Where does the river rise?\nA. A\nB. B\nC. C\nD. D\n\n### Question 2. Incomplete\nA. One';
  assert.deepEqual(database.extractQuizCandidates(gu), [{prompt: 'નર્મદા ક્યાંથી નીકળે છે?',
    options: ['મુલતાઈ', 'અમરકંટક', 'સુરત', 'વડોદરા'], explanation: ''}]);
  assert.deepEqual(database.extractQuizCandidates(en), [{prompt: 'Where does the river rise?', options: ['A', 'B', 'C', 'D'], explanation: ''}]);
});

test('published PDF, real engagement and guest quizzes on PostgreSQL', {skip: !process.env.TEST_DATABASE_URL}, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.GSP_INTERACTION_SECRET = 'test-only-interaction-secret-at-least-32-bytes';
  const directory = await mkdtemp(join(tmpdir(), 'gsp-expansion-test-'));
  process.env.MEDIA_LOCAL_DIR = directory;
  const db = database.createDatabase(process.env.DATABASE_URL);
  const token = 'a'.repeat(64);
  const another = 'b'.repeat(64);
  const nonce = randomUUID();
  const slug = `expansion-${nonce}`;
  const pdf = Buffer.from('%PDF-1.7\nregression fixture');
  const section = `/api/v1/article/en/ARTICLE/${slug}`;
  const guSection = `/api/v1/article/gu/ARTICLE/${slug}`;
  const quizPath = `/api/v1/quizzes/en/${slug}`;
  let app, owner, neighbor, asset, subject, exam, quiz, edition;
  try {
    owner = await db.content.create({data: {kind: 'ARTICLE', experienceVersion: 2, status: 'PUBLISHED', publishedAt: new Date(0),
      translations: {create: ['en', 'gu'].map(locale => ({locale, slug, title: 'River revision', summary: 'Summary', paragraphs: ['Body']}))}}});
    neighbor = await db.content.create({data: {kind: 'ARTICLE', status: 'PUBLISHED', publishedAt: new Date(1000),
      translations: {create: {locale: 'en', slug: slug + '-next', title: 'Other article', summary: 'Summary', paragraphs: ['Body']}}}});
    await db.articleRelation.create({data: {sourceId: owner.id, targetId: neighbor.id, position: 0}});
    app = await main.createApp();
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const call = (path, {method = 'GET', body, visitor = token, authenticate = true} = {}) => globalThis.fetch(base + path, {
      method, ...(body ? {body: JSON.stringify(body)} : {}),
      headers: {
        ...(body ? {'Content-Type': 'application/json'} : {}),
        ...(authenticate ? {'x-gsp-key': process.env.GSP_INTERACTION_SECRET, 'x-gsp-visitor': visitor} : {})
      }
    });
    const navigation = await (await call(`/api/v1/content/en/ARTICLE/${slug}/navigation`)).json();
    assert.equal(navigation.data.next.slug, slug + '-next');
    assert.equal(navigation.data.related[0].slug, slug + '-next');
    const info = await (await call(section + '/pdf-info', {authenticate: false})).json();
    assert.match(info.revision, /^[a-f0-9]{64}$/);
    assert.equal(info.current, false);
    assert.equal((await call('/api/v1/article/en/ARTICLE/' + slug + '-next/pdf-info')).status, 404);
    assert.equal((await call('/api/v1/article/en/ARTICLE/' + slug + '-next/engagement')).status, 404);
    const key = randomUUID() + '.pdf';
    await database.storeMedia(key, pdf, 'application/pdf');
    asset = await db.mediaAsset.create({data: {storageKey: key, mimeType: 'application/pdf', sizeBytes: pdf.length}});
    await db.articlePdf.create({data: {contentId: owner.id, locale: 'en', mediaId: asset.id, revision: info.revision, filename: 'revision.pdf'}});
    assert.equal((await call(guSection + '/pdf', {authenticate: false})).status, 404);
    process.env.GSP_PDF_DOWNLOADS_ENABLED = 'false';
    assert.equal((await call(section + '/pdf', {authenticate: false})).status, 404);
    assert.equal((await call(section + '/pdf', {method: 'POST'})).status, 404);
    assert.equal((await (await call(section + '/pdf-info', {authenticate: false})).json()).current, false);
    process.env.GSP_PDF_DOWNLOADS_ENABLED = 'true';
    assert.equal((await call(section + '/engagement', {authenticate: false})).status, 403);
    for (const path of [section + '/engagement/view', guSection + '/engagement/view', section + '/engagement/like', section + '/engagement/like']) {
      const response = await call(path, {method: 'POST'});
      assert.equal(response.status, 201);
    }
    for (const method of ['GET', 'POST', 'POST']) {
      const response = await call(section + '/pdf', {method, authenticate: method === 'POST'});
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
    }
    assert.deepEqual(await (await call(section + '/engagement')).json(), {views: 1, likes: 1, downloads: 1, liked: true});
    assert.equal((await (await call(section + '/engagement/unlike', {method: 'POST'})).json()).likes, 0);
    await db.contentTranslation.update({where: {contentId_locale: {contentId: owner.id, locale: 'gu'}}, data: {summary: 'Gujarati changes'}});
    assert.equal((await call(section + '/pdf')).status, 200);
    await db.contentTranslation.update({where: {contentId_locale: {contentId: owner.id, locale: 'en'}}, data: {summary: 'English changes'}});
    assert.equal((await call(section + '/pdf')).status, 404);
    assert.equal((await call(`/api/v1/media/${asset.id}`)).status, 404);

    subject = await db.quizTaxonomy.create({data: {kind: 'SUBJECT', slug, en: 'Geography', gu: 'ભૂગોળ'}});
    exam = await db.quizTaxonomy.create({data: {kind: 'EXAM', slug, en: 'GPSC', gu: 'GPSC'}});
    const authorId = randomUUID(), first = randomUUID(), second = randomUUID(), third = randomUUID();
    const text = {prompt: 'Where is the river?', options: ['Here', 'There', 'Somewhere', 'Elsewhere'], explanation: 'Published explanation.'};
    quiz = await db.quiz.create({data: {slug, draft: {}, authorId, articleId: owner.id, status: 'PUBLISHED'}});
    edition = await db.quizEdition.create({data: {quizId: quiz.id, version: 1, publishedAt: new Date(0),
      snapshot: {gu: {title: 'નદી', description: 'નદીની ક્વિઝ'}, en: {title: 'River quiz', description: 'River quiz'},
        articleId: owner.id, taxonomyIds: [subject.id, exam.id], minutes: 5, penalty: 25,
        questions: [first, second, third].map(id => ({id, gu: text, en: text, correct: 0, source: 'https://example.invalid/official'}))}}});
    const catalog = await call(`/api/v1/quizzes/en/catalog?exam=${slug}&article=${owner.id}`);
    assert.equal(catalog.status, 200);
    assert.equal((await catalog.json()).quizzes[0].title, 'River quiz');
    const requestId = randomUUID();
    const begin = () => call(quizPath + '/attempts', {method: 'POST', body: {mode: 'TIMED', requestId}});
    const firstResponse = await begin();
    assert.equal(firstResponse.status, 201);
    const attempt = await firstResponse.json();
    assert.equal((await (await begin()).json()).id, attempt.id);
    assert.ok(!JSON.stringify(attempt).includes('Published explanation'));
    assert.equal((await call(quizPath + '/attempts', {method: 'POST',
      body: {mode: 'PRACTICE', requestId: randomUUID()}})).status, 409);
    const attemptPath = `/api/v1/quizzes/attempts/${attempt.id}`;
    assert.equal((await call(attemptPath + '/state', {visitor: another})).status, 404);
    assert.equal((await call(attemptPath + '/answers', {method: 'PUT',
      body: {version: 0, answers: {[first]: 0}, check: first}})).status, 400);
    const saved = await call(attemptPath + '/answers', {method: 'PUT', body: {version: 0, answers: {[first]: 0, [second]: 1}}});
    assert.equal(saved.status, 200);
    await db.quizAttempt.update({where: {id: attempt.id}, data: {deadline: new Date(0)}});
    const finalized = await call(attemptPath + '/submit', {method: 'POST', body: {version: 1, answers: {[first]: 1, [second]: 0, [third]: 0}}});
    const {result} = await finalized.json();
    assert.deepEqual([result.correct, result.incorrect, result.unanswered, result.score], [1, 1, 1, 0.75]);
    const mistakes = await (await call(quizPath + '/attempts', {
      method: 'POST', body: {mode: 'PRACTICE', requestId: randomUUID(), retry: attempt.id}
    })).json();
    assert.deepEqual(mistakes.questions.map(item => item.id), [second]);
    await db.quiz.update({where: {id: quiz.id}, data: {archivedAt: new Date()}});
    assert.equal((await call(quizPath)).status, 404);
    await db.quiz.update({where: {id: quiz.id}, data: {archivedAt: null, visibleFrom: new Date(Date.now() + 60_000)}});
    assert.equal((await call(quizPath)).status, 404);
    await db.content.update({where: {id: owner.id}, data: {status: 'ARCHIVED'}});
    assert.equal((await call(section + '/pdf-info')).status, 404);
  } finally {
    await app?.close();
    if (edition) {
      await db.quizAttempt.deleteMany({where: {editionId: edition.id}});
      await db.quizEdition.deleteMany({where: {id: edition.id}});
    }
    if (quiz) await db.quiz.deleteMany({where: {id: quiz.id}});
    await db.quizTaxonomy.deleteMany({where: {id: {in: [subject?.id, exam?.id].filter(Boolean)}}});
    await db.content.deleteMany({where: {id: {in: [owner?.id, neighbor?.id].filter(Boolean)}}});
    if (asset) await db.mediaAsset.deleteMany({where: {id: asset.id}});
    await db.$disconnect();
    await rm(directory, {recursive: true, force: true});
  }
});
