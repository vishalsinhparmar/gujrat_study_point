import {inlineMediaPath, Locale} from '@gsp/database';
import {Injectable, NotFoundException} from '@nestjs/common';
import {ContentRepository} from './content.repository';
import {DetailParams, ListQuery} from './content.dto';

function card<T extends {content: {publishedAt: Date | null; updatedAt: Date}}>(
  {content, ...translation}: T
) {
  return {...translation, ...content};
}

function cardWithCover<T extends Parameters<typeof card>[0] & {details?: unknown}>({details, ...entry}: T) {
  const result = card(entry);
  const presentation = typeof details === 'object' && details && 'presentation' in details ? details.presentation : undefined;
  if (!presentation || typeof presentation !== 'object') return result;
  const {image, alt, caption, imageFit} = presentation as Record<string, unknown>;
  if (typeof image !== 'string' || typeof alt !== 'string' || !alt.trim()) return result;
  let publicImage = image;
  if (!inlineMediaPath.test(image)) {
    if (!URL.canParse(image)) return result;
    const url = new URL(image);
    if (url.protocol !== 'https:' || url.username || url.password) return result;
    publicImage = url.href;
  }
  return {...result, details: {presentation: {image: publicImage, alt,
    ...(typeof caption === 'string' ? {caption} : {}), ...(imageFit === 'cover' ? {imageFit} : {})}}};
}

@Injectable()
export class ContentService {
  constructor(private readonly repository: ContentRepository) {}

  async list(locale: Locale, query: ListQuery) {
    const [rows, total] = await this.repository.list(locale, query);
    return {
      data: rows.map(cardWithCover),
      pagination: {page: query.page, limit: query.limit, total}
    };
  }

  async homepage(locale: Locale) {
    const {lead, latest, sections} = await this.repository.homepage(locale);
    return {data: {
      lead: lead ? cardWithCover(lead) : null,
      latest: latest.map(cardWithCover),
      sections: {
        jobs: sections.jobs.map(cardWithCover), study: sections.study.map(cardWithCover),
        schemes: sections.schemes.map(cardWithCover), employees: sections.employees.map(cardWithCover)
      }
    }};
  }

  async sitemap(locale: Locale) {
    const entries = await this.repository.sitemap(locale);
    return {data: entries.map(({kind, slug, content}) => ({kind, slug, updatedAt: content.updatedAt, translations: content.translations}))};
  }

  async navigation(params: DetailParams) {
    const selection = await this.repository.navigation(params, new Date());
    if (!selection) throw new NotFoundException();
    return {data: {
      previous: selection.previous ? card(selection.previous) : null,
      next: selection.next ? card(selection.next) : null,
      related: selection.related.map(cardWithCover)
    }};
  }

  async get(params: DetailParams) {
    const now = new Date();
    const row = await this.repository.find(params, now);
    if (!row) throw new NotFoundException('Published content was not found in this language.');

    const {content, ...translation} = row;
    const {recruitment, translations, tags, categories, document, ...shared} = content;
    const recruitmentStatus = recruitment?.deadline && recruitment.deadline <= now ? 'expired'
      : recruitment?.opensAt && recruitment.opensAt > now ? 'upcoming'
      : recruitment?.deadline ? 'open' : 'unconfirmed';

    return {
      data: {
        ...translation,
        ...shared,
        translations,
        tags: tags.flatMap((tag) => tag.translations),
        categories: categories.flatMap((category) => category.translations),
        document: document?.media ?? null,
        recruitment: recruitment ? {...recruitment, status: recruitmentStatus} : null
      }
    };
  }
}
