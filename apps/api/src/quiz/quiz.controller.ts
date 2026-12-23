import {Locale, Prisma, correctQuizAnswer, publicContent, quizSlug, quizUuid, scoreQuiz, type QuizSnapshot} from '@gsp/database';
import {BadRequestException, Body, ConflictException, Controller, Get, Header, Headers, NotFoundException, Param, Post, Put, Query} from '@nestjs/common';
import {Throttle} from '@nestjs/throttler';
import {DatabaseService} from '../database.module';
import {requireVisitor} from '../visitor';

const editionInclude = {quiz: {select: {slug: true, archivedAt: true}}} satisfies Prisma.QuizEditionInclude;
const attemptInclude = {edition: {include: editionInclude}} satisfies Prisma.QuizAttemptInclude;
type Attempt = Prisma.QuizAttemptGetPayload<{include: typeof attemptInclude}>;
const localDay = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'});

function dateInGujarat(now: Date) {
  const cells = Object.fromEntries(localDay.formatToParts(now).map(part => [part.type, part.value]));
  return new Date(`${cells.year}-${cells.month}-${cells.day}T00:00:00Z`);
}

function parseLocale(locale: string): Locale {
  if (locale === 'gu' || locale === 'en') return locale;
  throw new NotFoundException();
}

function snapshot(edition: {snapshot: Prisma.JsonValue}) {
  return edition.snapshot as unknown as QuizSnapshot;
}

function availableQuiz(now: Date): Prisma.QuizWhereInput {
  return {archivedAt: null, OR: [{visibleFrom: null}, {visibleFrom: {lte: now}}]};
}

function object(value: unknown): Record<string, unknown> {
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new BadRequestException();
  return value as Record<string, unknown>;
}

function safeQuiz(edition: {snapshot: Prisma.JsonValue; quiz: {slug: string}}, locale: Locale) {
  const content = snapshot(edition);
  return {...content[locale], slug: edition.quiz.slug, minutes: content.minutes, penalty: content.penalty,
    questionCount: content.questions.length, taxonomyIds: content.taxonomyIds};
}

@Controller({path: 'quizzes', version: '1'})
export class QuizController {
  constructor(private readonly database: DatabaseService) {}

  @Get(':locale/catalog')
  async catalog(@Param('locale') value: string, @Query('page') requested?: string, @Query('article') article?: string,
    @Query('subject') subject?: string, @Query('topic') topic?: string, @Query('exam') exam?: string) {
    const locale = parseLocale(value);
    if (article !== undefined && !quizUuid.test(article)) throw new BadRequestException();
    if (requested && !/^[1-9][0-9]{0,2}$/.test(requested)) throw new BadRequestException();
    const page = Number(requested ?? 1);
    const db = this.database.client;
    const now = new Date();
    if (article && !await db.content.findFirst({where: {id: article, ...publicContent(now), translations: {some: {locale}}}, select: {id: true}})) {
      throw new NotFoundException();
    }
    const [taxonomy, daily] = await Promise.all([
      db.quizTaxonomy.findMany({take: 500, orderBy: [{kind: 'asc'}, {en: 'asc'}]}),
      db.quizDaily.findFirst({where: {day: dateInGujarat(now), quiz: {...availableQuiz(now), editions: {some: {publishedAt: {lte: now}}}}},
        select: {quiz: {select: {slug: true}}}})
    ]);
    const filters = [['SUBJECT', subject], ['TOPIC', topic], ['EXAM', exam]] as const;
    const selected = filters.flatMap(([kind, slug]) => {
      if (!slug) return [];
      const item = taxonomy.find(entry => entry.kind === kind && entry.slug === slug);
      if (!item) throw new BadRequestException();
      return [item.id];
    });
    const rows = await db.$queryRaw<Array<{slug: string; snapshot: Prisma.JsonValue}>>(Prisma.sql`
      SELECT q.slug, e.snapshot
      FROM "Quiz" q
      JOIN LATERAL (
        SELECT z.snapshot, z."publishedAt"
        FROM "QuizEdition" z WHERE z."quizId" = q.id AND z."publishedAt" <= ${now}
        ORDER BY z.version DESC LIMIT 1
      ) e ON true
      WHERE q."archivedAt" IS NULL AND (q."visibleFrom" IS NULL OR q."visibleFrom" <= ${now})
      ${selected.length ? Prisma.sql`AND e.snapshot->'taxonomyIds' @> ${JSON.stringify(selected)}::jsonb` : Prisma.empty}
      ${article ? Prisma.sql`AND e.snapshot->>'articleId' = ${article}` : Prisma.empty}
      ORDER BY e."publishedAt" DESC, q.id ASC LIMIT 31 OFFSET ${(page - 1) * 30}
    `);
    const quizzes = rows.slice(0, 30).map(row => safeQuiz({snapshot: row.snapshot, quiz: {slug: row.slug}}, locale));
    return {quizzes, hasMore: rows.length > 30, taxonomy: taxonomy.map(({id, kind, slug, parentId, ...labels}) =>
      ({id, kind, slug, parentId, label: labels[locale]})), daily: daily?.quiz.slug ?? null};
  }

  @Get(':locale/:slug')
  async quiz(@Param('locale') value: string, @Param('slug') slug: string) {
    const locale = parseLocale(value);
    return safeQuiz(await this.active(slug), locale);
  }

  @Post(':locale/:slug/attempts')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({default: {limit: 30, ttl: 60_000}})
  async start(@Param('locale') value: string, @Param('slug') slug: string, @Body() input: unknown,
    @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') token?: string) {
    const locale = parseLocale(value);
    const visitor = requireVisitor(key, token);
    const {mode, requestId, retry} = object(input);
    if ((mode !== 'PRACTICE' && mode !== 'TIMED') || typeof requestId !== 'string' || !quizUuid.test(requestId)) throw new BadRequestException();
    const db = this.database.client;
    const active = await this.active(slug);
    if (mode === 'PRACTICE') await this.requirePracticeAvailable(visitor, active.quizId);
    let edition = active;
    let questionIds = snapshot(active).questions.map(question => question.id);
    if (retry !== undefined) {
      if (typeof retry !== 'string' || mode !== 'PRACTICE') throw new BadRequestException();
      const previous = await this.owned(retry, visitor);
      if (!previous.submittedAt || previous.locale !== locale || previous.edition.quiz.slug !== slug) throw new BadRequestException();
      edition = previous.edition;
      questionIds = scoreQuiz(snapshot(edition), previous.questionIds, this.selections(previous), locale).review
        .filter(question => question.selected !== null && question.selected !== question.correct).map(question => question.id);
      if (!questionIds.length) throw new BadRequestException();
    }
    const minutes = snapshot(edition).minutes;
    if (mode === 'TIMED' && !minutes) throw new BadRequestException();
    const attempt = await db.quizAttempt.upsert({
      where: {visitor_requestId: {visitor, requestId}}, update: {},
      create: {visitor, requestId, locale, mode, questionIds, editionId: edition.id,
        deadline: mode === 'TIMED' ? new Date(Date.now() + minutes * 60_000) : null},
      include: attemptInclude
    });
    if (attempt.locale !== locale || attempt.mode !== mode || attempt.edition.quiz.slug !== slug || attempt.edition.quiz.archivedAt) {
      throw new ConflictException();
    }
    return this.state(attempt);
  }

  @Get('attempts/:id/state')
  @Header('Cache-Control', 'private, no-store')
  async resume(@Param('id') id: string, @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') token?: string) {
    return this.state(await this.owned(id, requireVisitor(key, token)));
  }

  @Put('attempts/:id/answers')
  @Header('Cache-Control', 'private, no-store')
  async answer(@Param('id') id: string, @Body() input: unknown,
    @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') token?: string) {
    const attempt = await this.owned(id, requireVisitor(key, token));
    if (attempt.submittedAt) return this.state(attempt);
    const {version, answers, check} = object(input);
    if (version !== attempt.version) throw new ConflictException();
    const selections = this.validateAnswers(attempt, answers);
    if (check !== undefined && (attempt.mode !== 'PRACTICE' || typeof check !== 'string' || selections[check] === undefined)) {
      throw new BadRequestException();
    }
    const now = new Date();
    const result = await this.database.client.quizAttempt.updateMany({
      where: this.writePredicate(attempt, now),
      data: {selections, version: {increment: 1}}
    });
    if (!result.count) {
      const latest = await this.owned(id, attempt.visitor);
      if (latest.submittedAt) return this.state(latest);
      throw new ConflictException();
    }
    const feedback = typeof check === 'string'
      ? scoreQuiz(snapshot(attempt.edition), [check], selections, attempt.locale).review[0] : undefined;
    return {...this.state({...attempt, selections, version: attempt.version + 1}), feedback};
  }

  @Post('attempts/:id/submit')
  @Header('Cache-Control', 'private, no-store')
  async submit(@Param('id') id: string, @Body() input: unknown,
    @Headers('x-gsp-key') key?: string, @Headers('x-gsp-visitor') token?: string) {
    const visitor = requireVisitor(key, token);
    const attempt = await this.owned(id, visitor);
    if (attempt.submittedAt) return this.state(attempt);
    const {version, answers} = object(input);
    if (version !== attempt.version) throw new ConflictException();
    const now = new Date();
    const selections = this.validateAnswers(attempt, answers);
    const result = await this.database.client.quizAttempt.updateMany({
      where: this.writePredicate(attempt, now),
      data: {selections, submittedAt: now, version: {increment: 1}}
    });
    const current = await this.owned(id, visitor);
    if (!result.count && !current.submittedAt) throw new ConflictException();
    return this.state(current);
  }

  private async active(slug: string) {
    if (!slug || slug.length > 120 || !quizSlug.test(slug)) throw new NotFoundException();
    const now = new Date();
    const edition = await this.database.client.quizEdition.findFirst({
      where: {quiz: {slug, ...availableQuiz(now)}, publishedAt: {lte: now}},
      orderBy: {version: 'desc'}, include: editionInclude
    });
    if (!edition) throw new NotFoundException();
    return edition;
  }

  private async owned(id: string, visitor: string) {
    if (!quizUuid.test(id)) throw new NotFoundException();
    const model = this.database.client.quizAttempt;
    const where = {id, visitor, edition: {quiz: availableQuiz(new Date())}};
    const attempt = await model.findFirst({where, include: attemptInclude});
    if (!attempt) throw new NotFoundException();
    if (attempt.mode === 'PRACTICE') await this.requirePracticeAvailable(visitor, attempt.edition.quizId);
    const now = new Date();
    if (attempt.deadline && attempt.deadline <= now && !attempt.submittedAt) {
      await model.updateMany({where: {...where, submittedAt: null}, data: {submittedAt: attempt.deadline, version: {increment: 1}}});
      return model.findFirstOrThrow({where, include: attemptInclude});
    }
    return attempt;
  }

  private async requirePracticeAvailable(visitor: string, quizId: string) {
    const timed = await this.database.client.quizAttempt.findFirst({
      where: {visitor, mode: 'TIMED', submittedAt: null, deadline: {gt: new Date()}, edition: {quizId}},
      select: {id: true}
    });
    if (timed) throw new ConflictException('Finish the timed attempt before using practice mode.');
  }

  private state(attempt: Attempt) {
    const quiz = snapshot(attempt.edition);
    const selections = this.selections(attempt);
    return {id: attempt.id, locale: attempt.locale, mode: attempt.mode, version: attempt.version, deadline: attempt.deadline,
      serverTime: new Date(), selections, ...(attempt.submittedAt
        ? {result: scoreQuiz(quiz, attempt.questionIds, selections, attempt.locale)}
        : {questions: quiz.questions.filter(question => attempt.questionIds.includes(question.id)).map(question => ({
          id: question.id, prompt: question[attempt.locale].prompt, options: question[attempt.locale].options
        }))})};
  }

  private selections(attempt: Attempt): Record<string, number> {
    return attempt.selections as Record<string, number>;
  }

  private validateAnswers(attempt: Attempt, value: unknown): Record<string, number> {
    const entries = Object.entries(object(value));
    if (entries.length > attempt.questionIds.length || entries.some(([id, option]) => !attempt.questionIds.includes(id) || !correctQuizAnswer(option))) {
      throw new BadRequestException();
    }
    return Object.fromEntries(entries) as Record<string, number>;
  }

  private writePredicate(attempt: Attempt, now: Date) {
    return {id: attempt.id, visitor: attempt.visitor, edition: {quiz: availableQuiz(now)},
      version: attempt.version, submittedAt: null, OR: [{deadline: null}, {deadline: {gt: now}}]};
  }
}
