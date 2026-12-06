import {Locale} from '@gsp/database';
import {Injectable, NotFoundException} from '@nestjs/common';
import {ContentRepository} from './content.repository';
import {DetailParams, ListQuery} from './content.dto';

function card<T extends {content: {publishedAt: Date | null; updatedAt: Date}}>(
  {content, ...translation}: T
) {
  return {...translation, ...content};
}

@Injectable()
export class ContentService {
  constructor(private readonly repository: ContentRepository) {}

  async list(locale: Locale, query: ListQuery) {
    const [rows, total] = await this.repository.list(locale, query);
    return {
      data: rows.map(card),
      pagination: {page: query.page, limit: query.limit, total}
    };
  }

  async homepage(locale: Locale) {
    const {lead, latest, sections} = await this.repository.homepage(locale);
    return {data: {
      lead: lead ? card(lead) : null,
      latest: latest.map(card),
      sections: {
        jobs: sections.jobs.map(card), study: sections.study.map(card),
        schemes: sections.schemes.map(card), employees: sections.employees.map(card)
      }
    }};
  }

  async sitemap(locale: Locale) {
    const entries = await this.repository.sitemap(locale);
    return {data: entries.map(({kind, slug, content}) => ({kind, slug, translations: content.translations}))};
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
