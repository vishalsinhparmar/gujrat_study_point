import {createHash} from 'node:crypto';
import {Prisma, type Locale, type PrismaClient} from './generated/client';
import {publicContent} from './public-content';

export const pdfTranslationFields = {title: true, summary: true, paragraphs: true, details: true} satisfies Prisma.ContentTranslationSelect;
export const pdfContentFields = {
  publishedAt: true, recruitment: true, exam: true,
  document: {select: {mediaId: true}},
  sources: {where: {url: {startsWith: 'https://'}}, orderBy: {url: 'asc'}, select: {url: true, verifiedAt: true}}
} satisfies Prisma.ContentSelect;

type Translation = Prisma.ContentTranslationGetPayload<{select: typeof pdfTranslationFields}>;
type Publication = Prisma.ContentGetPayload<{select: typeof pdfContentFields}>;

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value instanceof Date) return value.toISOString();
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, canonical(item)]));
  }
  return value;
}

export function articlePdfRevision(translation: Translation, content: Publication, now = new Date()) {
  const sources = content.sources.filter(source => source.verifiedAt <= now)
    .sort((left, right) => left.url < right.url ? -1 : left.url === right.url ? 0 : 1);
  const recruitment = content.recruitment;
  const availability = recruitment && (recruitment.deadline && recruitment.deadline <= now ? 'expired'
    : recruitment.opensAt && recruitment.opensAt > now ? 'upcoming' : recruitment.deadline ? 'open' : 'unconfirmed');
  return createHash('sha256').update(JSON.stringify(canonical(['print-v1', translation, {...content, sources}, availability]))).digest('hex');
}

export function findPdfPublication(db: Prisma.TransactionClient | PrismaClient, locale: Locale,
  selector: Pick<Prisma.ContentTranslationWhereInput, 'kind' | 'slug' | 'contentId'> & {content?: Prisma.ContentWhereInput}, now = new Date()) {
  return db.contentTranslation.findFirst({
    where: {...selector, locale, content: {...selector.content, ...publicContent(now), experienceVersion: 2}},
    select: {
      ...pdfTranslationFields, contentId: true, locale: true, slug: true, kind: true,
      content: {select: {...pdfContentFields, editorVersion: true}},
      articlePdf: {include: {media: true}}
    }
  });
}

export function publicationPdfRevision(row: NonNullable<Awaited<ReturnType<typeof findPdfPublication>>>, now = new Date()) {
  const {title, summary, paragraphs, details, content} = row;
  const {editorVersion: _editorVersion, ...publication} = content;
  return articlePdfRevision({title, summary, paragraphs, details}, publication, now);
}
