import {ContentKind, inlineMediaPath} from '@gsp/database';
import {contentTypes, languageLabels, storedDetails, textFields, type EditorValues} from './content-fields';

export class ValidationError extends Error {}
export class FormValidationError extends ValidationError {
  constructor(readonly errors: Record<string, string>) {
    super('Review the highlighted fields.');
  }
}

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

export function editorValues(form: FormData): EditorValues {
  const result: EditorValues = {};
  for (const [key, value] of form) {
    if (!/^[a-z][a-z0-9-]{0,59}$/.test(key) || typeof value !== 'string') continue;
    const part = value.slice(0, 32_000);
    if (key === 'categories' || key === 'tags') {
      result[key] = [result[key], part].filter(Boolean).join(',').slice(0, 2000);
    } else if (!Object.hasOwn(result, key)) result[key] = part;
  }
  return result;
}

export function parseDraft(form: FormData, kind: ContentKind) {
  const errors: Record<string, string> = {};
  const profile = contentTypes[kind];
  function read(key: string, label: string, limit: number) {
    try {
      return field(form, key, limit);
    } catch {
      errors[key] = `${label} must be ${limit.toLocaleString('en-IN')} characters or fewer.`;
      return '';
    }
  }
  function checked<T>(key: string, parse: () => T): T | null {
    try {
      return parse();
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      errors[key] = error.message;
      return null;
    }
  }
  const shared = Object.fromEntries(profile.shared.flatMap((spec) => {
    const key = `detail-${spec.id}`;
    const value = read(key, spec.label, spec.type === 'url' ? 2048 : 250);
    if (!value) return [];
    if (spec.type === 'url') checked(key, () => httpsUrl(value));
    if (spec.type === 'date') checked(key, () => dateField(value, spec.label.toLowerCase()));
    if (spec.options && !spec.options.includes(value)) errors[key] = `Choose a valid ${spec.label.toLowerCase()}.`;
    return [[spec.id, value]];
  }));
  const translations = locales.flatMap((locale) => {
    const values = Object.fromEntries(textFields.map(({id, label, size}) => [id, read(`${locale}-${id}`, label, size)]));
    const localized = Object.fromEntries(profile.localized.flatMap((spec) => {
      const value = read(`${locale}-detail-${spec.id}`, spec.label, spec.type === 'textarea' ? 1500 : 250);
      return value ? [[spec.id, value]] : [];
    }));
    const coverUrl = read(`${locale}-cover-url`, 'Featured image URL', 2048);
    if (!Object.values(values).some(Boolean) && !Object.keys(localized).length && !coverUrl && !errors[`${locale}-cover-url`]) return [];
    const bodyFormat = read(`${locale}-body-format`, 'Body format', 20) || 'Plain text';
    if (bodyFormat !== 'Plain text' && bodyFormat !== 'Markdown') errors[`${locale}-body-format`] = 'Select Plain text or Markdown.';
    const image = checked(`${locale}-cover-url`, () => inlineMediaPath.test(coverUrl) ? coverUrl : httpsUrl(coverUrl));
    const alt = read(`${locale}-cover-alt`, 'Image alternative text', 250);
    const caption = read(`${locale}-cover-caption`, 'Image caption', 250);
    const imageFit = read(`${locale}-cover-fit`, 'Featured image fit', 12);
    if (imageFit && imageFit !== 'contain' && imageFit !== 'cover') {
      errors[`${locale}-cover-fit`] = 'Choose how to fit the featured image.';
    }
    const byline = read(`${locale}-byline`, 'Public byline', 250);
    if (image && !alt) errors[`${locale}-cover-alt`] = 'Describe the featured image for readers who cannot see it.';
    for (const id of ['title', 'slug', 'summary', 'body']) {
      if (!values[id]) errors[`${locale}-${id}`] ??= `Enter the ${languageLabels[locale]} ${id === 'slug' ? 'URL slug' : id}.`;
    }
    if (values.slug && !slugPattern.test(values.slug)) errors[`${locale}-slug`] = 'Use letters or numbers separated by single hyphens.';
    return [{
      locale, title: values.title, slug: values.slug, summary: values.summary,
      paragraphs: bodyFormat === 'Markdown' ? [values.body] : values.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      seoTitle: values['seo-title'] || null, seoDescription: values['seo-description'] || null,
      details: {editorial: {shared, localized}, presentation: {bodyFormat, image, alt, caption, byline,
        ...(image && imageFit === 'cover' ? {imageFit} : {})}}
    }];
  });
  if (!translations.length) {
    for (const id of ['title', 'slug', 'summary', 'body']) {
      errors[`gu-${id}`] ??= `Enter the Gujarati ${id === 'slug' ? 'URL slug' : id}, or complete the English version instead.`;
    }
  }

  const urls = new Set<string>();
  const sourceTitles: Record<string, string> = {};
  const sources = Array.from({length: 10}, (_, index) => index).flatMap((index) => {
    const urlKey = `source-${index}-url`;
    const dateKey = `source-${index}-date`;
    const link = read(urlKey, 'Official source URL', 2048);
    const day = read(dateKey, 'Verification date', 10);
    const title = read(`source-${index}-title`, 'Source title', 250);
    if (!link && !day && !title) return [];
    const url = checked(urlKey, () => httpsUrl(link));
    const verifiedAt = checked(dateKey, () => dateField(day, 'verification date'));
    if (!url) errors[urlKey] ??= 'Enter the official HTTPS source URL.';
    if (!verifiedAt || verifiedAt > new Date()) errors[dateKey] ??= 'Enter today’s date or an earlier verification date.';
    if (!url || !verifiedAt || errors[dateKey]) return [];
    if (urls.has(url)) errors[urlKey] = 'This official source is already listed.';
    urls.add(url);
    if (title) sourceTitles[url] = title;
    return [{url, verifiedAt}];
  });

  const vacanciesValue = kind === 'JOB' ? read('vacancies', 'Vacancies', 10) : '';
  const vacancies = vacanciesValue ? Number(vacanciesValue) : null;
  if (vacancies !== null && (!/^\d+$/.test(vacanciesValue) || vacancies < 1 || vacancies > 2_147_483_647)) {
    errors.vacancies = 'Enter a positive whole number of vacancies.';
  }
  const recruitment = kind === 'JOB' ? {
    vacancies,
    opensAt: checked('opens-at', () => dateField(read('opens-at', 'Opening time', 16), 'opening time', true)),
    deadline: checked('deadline', () => dateField(read('deadline', 'Application deadline', 16), 'application deadline', true)),
    notificationUrl: checked('notification-url', () => httpsUrl(read('notification-url', 'Official notification URL', 2048))),
    applicationUrl: checked('application-url', () => httpsUrl(read('application-url', 'Official application URL', 2048)))
  } : null;
  if (recruitment?.opensAt && recruitment.deadline && recruitment.opensAt > recruitment.deadline) {
    errors.deadline = 'The deadline must be on or after the opening time.';
  }
  const examAt = kind === 'EXAM' ? checked('exam-at', () => dateField(read('exam-at', 'Exam time', 16), 'exam time', true)) : null;
  function taxonomy(key: 'categories' | 'tags') {
    const slugs = [...new Set(form.getAll(key).flatMap((value) => typeof value === 'string' ? value.split(',').map((slug) => slug.trim()).filter(Boolean) : ['!']))];
    if (slugs.length > 10 || slugs.some((slug) => slug.length > 160 || !slugPattern.test(slug))) errors[key] = `Select up to 10 valid ${key}.`;
    return slugs;
  }
  const categories = taxonomy('categories');
  const tags = taxonomy('tags');
  if (Object.keys(errors).length) throw new FormValidationError(errors);
  return {translations: translations.map((entry) => ({
    ...entry,
    details: {...entry.details, presentation: {...entry.details.presentation, sourceTitles}}
  })), sources, recruitment, examAt, categories, tags};
}

export function reviewRequirements(record: {
  kind: ContentKind;
  translations: {locale: 'gu' | 'en'; title: string; slug: string; summary: string; paragraphs: string[]; details: unknown}[];
  recruitment: {deadline: Date | null} | null;
  sources: {url: string; verifiedAt: Date}[];
}, needsSource: boolean) {
  const {translations, kind} = record;
  if (!translations.length) return ['Save a complete Gujarati or English version.'];
  const profile = contentTypes[kind];
  const missing: string[] = [];
  for (const translation of translations) {
    const language = languageLabels[translation.locale];
    const {localized} = storedDetails(translation.details);
    if (!translation.title || !translation.slug || !translation.summary || !translation.paragraphs.some(Boolean)) {
      missing.push(`${language}: title, slug, summary and body.`);
    }
    for (const spec of profile.localized) {
      if (spec.required && !localized[spec.id]) missing.push(`${language}: ${spec.label}.`);
    }
  }
  const {shared} = storedDetails(translations[0].details);
  for (const spec of profile.shared) {
    if (spec.required && !shared[spec.id]) missing.push(`${spec.label}.`);
  }
  if (kind === 'JOB' && !record.recruitment?.deadline) missing.push('Application deadline (UTC).');
  if (needsSource && !record.sources.some(({url, verifiedAt}) => url.startsWith('https://') && verifiedAt <= new Date())) {
    missing.push('At least one official HTTPS source with a verification date.');
  }
  return missing;
}

export function contentKind(form: FormData) {
  const kind = field(form, 'kind', 30);
  if (!Object.values(ContentKind).includes(kind as ContentKind)) throw new ValidationError('Select a content type.');
  return kind as ContentKind;
}
