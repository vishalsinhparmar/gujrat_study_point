import {ContentKind} from '@gsp/database';

export class ValidationError extends Error {}

export const locales = ['gu', 'en'] as const;
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const slugPattern = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u;

export function field(form: FormData, key: string, limit: number) {
  const value = form.get(key);
  if (value === null) return '';
  if (typeof value !== 'string' || value.length > limit) throw new ValidationError(`Invalid value for ${key}.`);
  return value.trim().normalize('NFC');
}

export function dateField(value: string, label: string, hasTime = false) {
  if (!value) return null;
  const pattern = hasTime ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(value)) throw new ValidationError(`Enter a valid ${label}.`);
  const date = new Date(hasTime ? `${value}:00Z` : `${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(value)) {
    throw new ValidationError(`Enter a valid ${label}.`);
  }
  return date;
}

function httpsUrl(value: string) {
  if (!value) return null;
  if (value.length > 2048 || !URL.canParse(value)) throw new ValidationError('Enter a valid HTTPS link.');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new ValidationError('Enter a valid HTTPS link.');
  return url.href;
}

function taxonomySlugs(form: FormData, key: string) {
  const slugs = [...new Set(field(form, key, 2000).split(',').map((slug) => slug.trim()).filter(Boolean))];
  if (slugs.length > 10 || slugs.some((slug) => slug.length > 160 || !slugPattern.test(slug))) {
    throw new ValidationError(`Enter up to 10 valid ${key} slugs separated by commas.`);
  }
  return slugs;
}

export function parseDraft(form: FormData, kind: ContentKind) {
  const translations = locales.flatMap((locale) => {
    const title = field(form, `${locale}-title`, 250);
    const slug = field(form, `${locale}-slug`, 160);
    const summary = field(form, `${locale}-summary`, 1500);
    const body = field(form, `${locale}-body`, 30_000);
    const seoTitle = field(form, `${locale}-seo-title`, 250) || null;
    const seoDescription = field(form, `${locale}-seo-description`, 500) || null;
    if (![title, slug, summary, body, seoTitle, seoDescription].some(Boolean)) return [];
    if (!title || !summary || !body || !slugPattern.test(slug)) {
      throw new ValidationError(`Complete the ${locale === 'gu' ? 'Gujarati' : 'English'} title, slug, summary and body.`);
    }
    return [{locale, title, slug, summary, paragraphs: body.split(/\n\s*\n/).map((p) => p.trim()), seoTitle, seoDescription}];
  });
  if (!translations.length) throw new ValidationError('Add at least one language version.');

  const lines = field(form, 'sources', 10_000).split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length > 10) throw new ValidationError('Add at most 10 sources.');
  const sources = lines.map((line) => {
    const [, day, link] = /^(\S+)\s+(\S+)$/.exec(line) ?? [];
    const verifiedAt = day ? dateField(day, 'verification date') : null;
    const url = link ? httpsUrl(link) : null;
    if (!url || !verifiedAt || verifiedAt > new Date()) {
      throw new ValidationError('For each source, enter a past or current UTC date followed by an HTTPS link.');
    }
    return {url, verifiedAt};
  });
  if (new Set(sources.map(({url}) => url)).size !== sources.length) throw new ValidationError('Remove duplicate sources.');

  const vacanciesValue = field(form, 'vacancies', 10);
  const vacancies = vacanciesValue ? Number(vacanciesValue) : null;
  if (vacancies !== null && (!/^\d+$/.test(vacanciesValue) || vacancies < 1 || vacancies > 2_147_483_647)) {
    throw new ValidationError('Enter a positive number of vacancies.');
  }
  const recruitment = kind === 'JOB' ? {
    vacancies,
    opensAt: dateField(field(form, 'opens-at', 16), 'opening time', true),
    deadline: dateField(field(form, 'deadline', 16), 'deadline', true),
    notificationUrl: httpsUrl(field(form, 'notification-url', 2048)),
    applicationUrl: httpsUrl(field(form, 'application-url', 2048))
  } : null;
  if (recruitment?.opensAt && recruitment.deadline && recruitment.opensAt > recruitment.deadline) {
    throw new ValidationError('The deadline must follow the opening time.');
  }
  const examAt = kind === 'EXAM' ? dateField(field(form, 'exam-at', 16), 'exam time', true) : null;
  return {translations, sources, recruitment, examAt,
    categories: taxonomySlugs(form, 'categories'),
    tags: taxonomySlugs(form, 'tags')};
}

export function contentKind(form: FormData) {
  const kind = field(form, 'kind', 30);
  if (!Object.values(ContentKind).includes(kind as ContentKind)) throw new ValidationError('Select a content type.');
  return kind as ContentKind;
}
