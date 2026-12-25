'use server';

import {createHash} from 'node:crypto';
import {correctQuizAnswer, extractQuizCandidates, Prisma, publicContent, quizSlug, quizUuid, type QuestionContent, type QuizDraft, type QuizSnapshot} from '@gsp/database';
import {redirect} from 'next/navigation';
import {database} from './database';
import {requireUser} from './session';

const locales = ['gu', 'en'] as const;
const safeText = (form: FormData, name: string, maximum = 250) => {
  const value = form.get(name);
  if (typeof value !== 'string' || value.trim().length > maximum) throw new Error(`Check the ${name} field.`);
  return value.trim();
};
const entryId = (form: FormData, name: string) => {
  const value = safeText(form, name);
  if (!quizUuid.test(value)) throw new Error('Choose a valid record.');
  return value;
};
const versionOf = (form: FormData) => {
  const value = safeText(form, 'version');
  if (!/^\d{1,8}$/.test(value)) throw new Error('Reload the page to edit this draft.');
  return Number(value);
};
const formIds = (form: FormData, field: string, max: number) => {
  const ids = [...new Set(form.getAll(field).flatMap(id => typeof id === 'string' ? id.split(/[\s,]+/).filter(Boolean) : []))];
  if (ids.length > max || ids.some(id => !quizUuid.test(id))) throw new Error(`Select up to ${max} valid items.`);
  return ids;
};

const owned = (user: Awaited<ReturnType<typeof requireUser>>) => user.role === 'AUTHOR' ? {authorId: user.id} : {};

function feedback(error: unknown, context: Record<string, string> = {}): never {
  const known = error instanceof Error && error.message.length < 180 && !error.message.includes('\n');
  redirect(`/quizzes?${new URLSearchParams({...context, error: known ? (error as Error).message : 'The change could not be saved.'})}`);
}

function questionFields(form: FormData): QuestionContent {
  const correct = Number(safeText(form, 'correct'));
  const difficulty = safeText(form, 'difficulty');
  const source = safeText(form, 'source', 2000);
  if (!/^[0-3]$/.test(safeText(form, 'correct')) || !correctQuizAnswer(correct) ||
    (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard')) throw new Error('Choose one correct option and a difficulty.');
  if (!URL.canParse(source) || new URL(source).protocol !== 'https:' || new URL(source).username || new URL(source).password) {
    throw new Error('Enter an official HTTPS reference.');
  }
  function text(locale: 'gu' | 'en') {
    const prompt = safeText(form, `${locale}-prompt`, 1000);
    const explanation = safeText(form, `${locale}-explanation`, 1800);
    const options = [0, 1, 2, 3].map(index => safeText(form, `${locale}-option-${index}`, 400)) as [string, string, string, string];
    return {prompt, explanation, options};
  }
  return {gu: text('gu'), en: text('en'), correct, difficulty, source};
}

function completeQuestion(question: QuestionContent) {
  return correctQuizAnswer(question.correct) && !!question.source && locales.every(locale =>
    question[locale].prompt && question[locale].explanation && question[locale].options.every(Boolean) &&
    new Set(question[locale].options.map(option => option.toLocaleLowerCase())).size === 4);
}

export async function saveQuizTaxonomy(form: FormData) {
  const user = await requireUser();
  try {
    if (user.role === 'AUTHOR') throw new Error('An editor must manage the quiz taxonomy.');
    const db = database();
    const kind = safeText(form, 'kind');
    if (kind !== 'SUBJECT' && kind !== 'TOPIC' && kind !== 'EXAM') throw new Error('Choose a taxonomy type.');
    const gu = safeText(form, 'gu', 160), en = safeText(form, 'en', 160), slug = safeText(form, 'slug', 120);
    const parentId = safeText(form, 'parentId') || null;
    if (!gu || !en || !quizSlug.test(slug)) throw new Error('Enter both labels and a hyphen-separated URL slug.');
    if (kind === 'TOPIC' && (!parentId || !quizUuid.test(parentId) || !(await db.quizTaxonomy.findFirst({where: {id: parentId, kind: 'SUBJECT'}})))) {
      throw new Error('Choose a subject for this topic.');
    }
    const data = {gu, en, slug, kind, parentId: kind === 'TOPIC' ? parentId : null} satisfies Prisma.QuizTaxonomyUncheckedCreateInput;
    const id = safeText(form, 'id');
    if (id) {
      if (!quizUuid.test(id)) throw new Error('Choose a valid taxonomy item.');
      await db.quizTaxonomy.update({where: {id, kind}, data: {gu, en, parentId: data.parentId}});
    } else await db.quizTaxonomy.create({data});
  } catch (error) { feedback(error, {section: 'classifications'}); }
  redirect('/quizzes?status=taxonomy');
}

export async function saveQuestion(form: FormData) {
  const user = await requireUser();
  let id = '';
  try {
    const db = database();
    id = safeText(form, 'id');
    const topicId = entryId(form, 'topicId');
    const content = questionFields(form);
    if (!(await db.quizTaxonomy.findFirst({where: {id: topicId, kind: 'TOPIC'}}))) throw new Error('Choose a quiz topic.');
    if (!id) id = (await db.quizQuestion.create({data: {authorId: user.id, topicId, content}})).id;
    else {
      if (!quizUuid.test(id)) throw new Error('Choose a valid question.');
      const updated = await db.quizQuestion.updateMany({
        where: {id, ...owned(user), version: versionOf(form), status: {in: user.role === 'AUTHOR' ? ['DRAFT'] : ['DRAFT', 'PUBLISHED']}},
        data: {topicId, content, status: 'DRAFT', version: {increment: 1}}
      });
      if (!updated.count) throw new Error('The question changed. Reload and try again.');
    }
  } catch (error) { feedback(error, id ? {question: id} : {create: 'question'}); }
  redirect(`/quizzes?question=${id}&status=saved#question-editor`);
}

export async function changeQuestion(form: FormData) {
  const user = await requireUser();
  try {
    const id = entryId(form, 'id'), action = safeText(form, 'action'), version = versionOf(form);
    await database().$transaction(async db => {
      const item = await db.quizQuestion.findFirst({where: {id, version, ...owned(user)}});
      if (!item) throw new Error('Reload the question to continue.');
      const verified = form.get('verified') === 'on';
      const status = action === 'review' && item.status === 'DRAFT' ? 'IN_REVIEW'
        : user.role !== 'AUTHOR' && action === 'publish' && item.status === 'IN_REVIEW' && verified ? 'PUBLISHED'
        : user.role !== 'AUTHOR' && action === 'return' && ['IN_REVIEW', 'ARCHIVED'].includes(item.status) ? 'DRAFT'
        : user.role !== 'AUTHOR' && action === 'archive' && item.status !== 'ARCHIVED' ? 'ARCHIVED' : null;
      if (!status) throw new Error('Check the workflow state and verify the question before publishing.');
      if ((status === 'IN_REVIEW' || status === 'PUBLISHED') && !completeQuestion(item.content as unknown as QuestionContent)) {
        throw new Error('Complete both languages with four distinct options and explanations before review.');
      }
      const updated = await db.quizQuestion.updateMany({where: {id, version}, data: {status, version: {increment: 1}}});
      if (!updated.count) throw new Error('The question changed.');
      if (status === 'PUBLISHED') await db.quizQuestionRevision.create({data: {
        questionId: id, version: version + 1, content: item.content as Prisma.InputJsonValue
      }});
    });
    redirect(action === 'archive' && form.get('returnToBank') === '1'
      ? '/quizzes?status=removed#question-bank' : `/quizzes?question=${id}&status=saved#question-editor`);
  } catch (error) {
    if (error && typeof error === 'object' && 'digest' in error) throw error;
    feedback(error);
  }
}

export async function deleteQuestionDraft(form: FormData) {
  const user = await requireUser();
  try {
    if (form.get('action') !== 'delete') throw new Error('Confirm deletion of the draft question.');
    const id = entryId(form, 'id');
    const version = versionOf(form);
    await database().$transaction(async tx => {
      const referenced = await tx.quiz.findFirst({where: {draft: {path: ['questionIds'], array_contains: [id]}}, select: {id: true}});
      if (referenced) throw new Error('Remove this question from the quiz draft before deleting it.');
      const deleted = await tx.quizQuestion.deleteMany({
        where: {id, version, ...owned(user), status: 'DRAFT', revisions: {none: {}}}
      });
      if (!deleted.count) throw new Error('Only unpublished drafts can be deleted. Reload the Question Bank and try again.');
    });
  } catch (error) { feedback(error); }
  redirect('/quizzes?status=deleted#question-bank');
}

export async function importQuestions(form: FormData) {
  const user = await requireUser();
  let imported = 0, skipped = 0;
  try {
    const db = database(), articleId = entryId(form, 'articleId'), topicId = entryId(form, 'topicId');
    const locale = safeText(form, 'locale');
    if (locale !== 'gu' && locale !== 'en') throw new Error('Choose a source language.');
    const [article, topic] = await Promise.all([
      db.contentTranslation.findFirst({where: {contentId: articleId, locale, content: publicContent(new Date())},
        select: {paragraphs: true, content: {select: {sources: {where: {url: {startsWith: 'https://'}, verifiedAt: {lte: new Date()}},
          orderBy: {verifiedAt: 'desc'}, take: 1}}}}}),
      db.quizTaxonomy.findFirst({where: {id: topicId, kind: 'TOPIC'}})
    ]);
    if (!article || !topic) throw new Error('Choose a published source and a quiz topic.');
    const pasted = form.has('mcqMarkdown') ? safeText(form, 'mcqMarkdown', 60_000) : '';
    const body = pasted || article.paragraphs.join('\n\n');
    const found = extractQuizCandidates(body);
    if (!found.length) throw new Error(pasted
      ? 'No complete numbered questions with A–D options were found in the pasted text.'
      : 'No complete numbered questions with A–D options were found in the published translation. Add them to the article or paste them below.');
    const empty = {prompt: '', options: ['', '', '', ''], explanation: ''};
    const normalize = (text: string) => text.normalize('NFC').trim().replace(/s+/g, ' ').toLowerCase();
    await db.$transaction(async tx => {
      // Serialize imports for the same source without changing the source record.
      await tx.$queryRaw`SELECT id FROM "Content" WHERE id = ${articleId}::uuid FOR UPDATE`;
      const existing = await tx.quizQuestion.findMany({where: {originArticleId: articleId}, select: {originRevision: true, content: true}});
      const keys = new Set(existing.map(item => item.originRevision));
      const prompts = new Set(existing.map(item => normalize((item.content as QuestionContent)[locale].prompt)));
      const data = found.flatMap(question => {
        const prompt = normalize(question.prompt);
        const fingerprint = createHash('sha256').update(locale + '\n' + prompt).digest('hex');
        if (keys.has(fingerprint) || prompts.has(prompt)) return [];
        keys.add(fingerprint);
        prompts.add(prompt);
        return [{
          authorId: user.id, topicId, originArticleId: articleId, originRevision: fingerprint, status: 'DRAFT' as const,
          content: {gu: empty, en: empty, [locale]: question, correct: -1, difficulty: 'medium', source: article.content.sources[0]?.url ?? ''}
        }];
      });
      imported = data.length ? (await tx.quizQuestion.createMany({data})).count : 0;
      skipped = found.length - imported;
    });
  } catch (error) {
    const message = error instanceof Error && error.message.length < 180 && !error.message.includes('\n')
      ? error.message : 'Question import failed. Try again or contact the site administrator.';
    redirect('/quizzes?' + new URLSearchParams({importError: message}) + '#question-bank');
  }
  redirect('/quizzes?' + new URLSearchParams({imported: String(imported), skipped: String(skipped)}) + '#question-bank');
}

export async function saveQuiz(form: FormData) {
  const user = await requireUser();
  let id = '';
  try {
    const db = database();
    id = safeText(form, 'id');
    const slug = safeText(form, 'slug', 120);
    const minutes = Number(safeText(form, 'minutes'));
    const penaltyInput = safeText(form, 'penalty');
    const penalty = Math.round(Number(penaltyInput) * 100);
    if (!quizSlug.test(slug) || slug === 'catalog' || !Number.isInteger(minutes) || minutes < 0 || minutes > 180 ||
      !/^[01](?:\.\d{1,2})?$/.test(penaltyInput) || penalty < 0 || penalty > 100) throw new Error('Check the slug, time limit and penalty.');
    const articleId = safeText(form, 'articleId') || null;
    if (articleId && (!quizUuid.test(articleId) || !(await db.content.findFirst({where: {id: articleId, ...publicContent(new Date()), experienceVersion: 2}})))) {
      throw new Error('Choose a currently published article.');
    }
    const draft: QuizDraft = {
      gu: {title: safeText(form, 'gu-title'), description: safeText(form, 'gu-description', 800)},
      en: {title: safeText(form, 'en-title'), description: safeText(form, 'en-description', 800)},
      minutes, penalty, questionIds: formIds(form, 'questionIds', 50), taxonomyIds: formIds(form, 'taxonomyIds', 30), articleId
    };
    if (!draft.gu.title || !draft.en.title) throw new Error('Enter titles in both languages.');
    if (!id) id = (await db.quiz.create({data: {slug, draft, authorId: user.id}})).id;
    else {
      if (!quizUuid.test(id)) throw new Error('Choose a valid quiz.');
      const saved = await db.quiz.updateMany({
        where: {id, slug, ...owned(user), version: versionOf(form), status: {in: user.role === 'AUTHOR' ? ['DRAFT'] : ['DRAFT', 'PUBLISHED']}},
        data: {draft, status: 'DRAFT', version: {increment: 1}}
      });
      if (!saved.count) throw new Error('The quiz changed or the original URL slug was edited.');
    }
  } catch (error) { feedback(error, {section: 'builder'}); }
  redirect(`/quizzes?quiz=${id}&status=saved#quiz-editor`);
}

export async function changeQuiz(form: FormData) {
  const user = await requireUser();
  let id = '';
  try {
    id = entryId(form, 'id');
    const action = safeText(form, 'action'), version = versionOf(form);
    const timestamp = action === 'publish' ? safeText(form, 'publishedAt') : '';
    const publishedAt = timestamp ? new Date(`${timestamp}Z`) : new Date();
    if (!Number.isFinite(publishedAt.valueOf())) throw new Error('Choose a valid UTC publication time.');
    await database().$transaction(async db => {
      const quiz = await db.quiz.findFirst({where: {id, version, ...owned(user)}});
      if (!quiz) throw new Error('Reload the quiz to continue.');
      const status = action === 'review' && quiz.status === 'DRAFT' ? 'IN_REVIEW'
        : user.role !== 'AUTHOR' && action === 'publish' && quiz.status === 'IN_REVIEW' ? 'PUBLISHED'
        : user.role !== 'AUTHOR' && action === 'return' && ['IN_REVIEW', 'ARCHIVED'].includes(quiz.status) ? 'DRAFT'
        : user.role !== 'AUTHOR' && action === 'archive' && !quiz.archivedAt ? 'ARCHIVED' : null;
      if (!status) throw new Error('This workflow transition is unavailable.');
      let edition: QuizSnapshot | undefined;
      if (status === 'IN_REVIEW' || status === 'PUBLISHED') {
        const {questionIds, ...draft} = quiz.draft as unknown as QuizDraft;
        const questions = await db.quizQuestion.findMany({where: {id: {in: questionIds}, status: 'PUBLISHED'},
          include: {revisions: {orderBy: {version: 'desc'}, take: 1}}});
        const selected = questionIds.flatMap(questionId => {
          const revision = questions.find(item => item.id === questionId)?.revisions[0];
          return revision ? [{...revision.content as unknown as QuestionContent, id: revision.id}] : [];
        });
        const taxonomy = await db.quizTaxonomy.findMany({where: {id: {in: draft.taxonomyIds}}});
        if (!questionIds.length || selected.length !== questionIds.length || !draft.en.description || !draft.gu.description ||
          !taxonomy.some(item => item.kind === 'SUBJECT') || taxonomy.length !== draft.taxonomyIds.length ||
          taxonomy.some(item => item.kind === 'TOPIC' && !draft.taxonomyIds.includes(item.parentId ?? ''))) {
          throw new Error('Add approved questions, bilingual descriptions, and a subject for every selected topic.');
        }
        if (draft.articleId && !(await db.content.findFirst({where: {id: draft.articleId, ...publicContent(new Date())}}))) {
          throw new Error('The linked article is unavailable.');
        }
        edition = {...draft, questions: selected};
      }
      const updated = await db.quiz.updateMany({where: {id, version}, data: {status, version: {increment: 1},
        archivedAt: status === 'ARCHIVED' ? new Date() : status === 'PUBLISHED' ? null : quiz.archivedAt,
        ...(status === 'PUBLISHED' && quiz.archivedAt ? {visibleFrom: publishedAt} : {}),
        ...(status === 'PUBLISHED' ? {articleId: edition?.articleId} : {})
      }});
      if (!updated.count) throw new Error('The quiz changed.');
      if (status === 'PUBLISHED' && edition) await db.quizEdition.create({data: {quizId: id, version: version + 1, snapshot: edition, publishedAt}});
    });
  } catch (error) { feedback(error, {section: 'builder'}); }
  redirect(`/quizzes?quiz=${id}&status=saved#quiz-editor`);
}

export async function setDailyQuiz(form: FormData) {
  const user = await requireUser();
  try {
    if (user.role === 'AUTHOR') throw new Error('An editor must select the daily quiz.');
    const db = database();
    const day = safeText(form, 'day');
    const date = new Date(`${day}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) {
      throw new Error('Choose a calendar date.');
    }
    if (form.get('action') === 'remove') await db.quizDaily.deleteMany({where: {day: date}});
    else {
      const quizId = entryId(form, 'quizId');
      if (!await db.quizEdition.findFirst({where: {quizId, quiz: {archivedAt: null},
        publishedAt: {lt: new Date(date.valueOf() + 18.5 * 60 * 60 * 1000)}}})) {
        throw new Error('Choose a quiz published by the end of that date in Gujarat.');
      }
      await db.quizDaily.upsert({where: {day: date}, create: {day: date, quizId}, update: {quizId}});
    }
  } catch (error) { feedback(error, {section: 'daily'}); }
  redirect('/quizzes?status=daily#daily-quiz');
}
