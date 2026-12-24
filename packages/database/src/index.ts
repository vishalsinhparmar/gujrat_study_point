import {PrismaPg} from '@prisma/adapter-pg';
import {PrismaClient} from './generated/client';

export {AdminRole, ArticleMetric, EditorialAction, ContentStatus, ContentKind, Locale, Prisma, PrismaClient, QuizMode, QuizTaxonomyKind} from './generated/client';
export {hashPassword, verifyPassword, normalizeEmail} from './admin-password';
export {educationalExperienceKinds, publicContent, sourcedKinds} from './public-content';
export {findPdfPublication, publicationPdfRevision} from './article-pdf';
export {correctQuizAnswer, extractQuizCandidates, quizSlug, quizUuid, scoreQuiz} from './quiz';
export type {QuestionContent, QuestionText, QuizDraft, QuizLocale, QuizSnapshot} from './quiz';
export {inlineMediaKey, inlineMediaPath, maxMediaBytes, mediaStorageMode, mediaType, readMedia, removeMedia, storeMedia} from './media-storage';

export function createDatabase(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 5_000,
    options: '-c timezone=UTC'
  });
  return new PrismaClient({adapter});
}
