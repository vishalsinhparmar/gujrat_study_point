import {ContentKind, Locale, Prisma, publicContent} from '@gsp/database';
import {Injectable} from '@nestjs/common';
import {DatabaseService} from '../database.module';
import {DetailParams, ListQuery} from './content.dto';

const cardFields = {
  locale: true, slug: true, title: true, summary: true, kind: true,
  content: {select: {publishedAt: true, updatedAt: true}}
} satisfies Prisma.ContentTranslationSelect;

const newestFirst: Prisma.ContentTranslationOrderByWithRelationInput[] = [
  {content: {publishedAt: 'desc'}}, {contentId: 'asc'}
];

@Injectable()
export class ContentRepository {
  constructor(private readonly database: DatabaseService) {}

  async homepage(locale: Locale) {
    const db = this.database.client;
    const visible = publicContent(new Date());
    const where = {locale, content: visible};
    const recent = (take: number, kind?: ContentKind) => db.contentTranslation.findMany({
      where: {...where, kind},
      select: {...cardFields, details: true},
      orderBy: newestFirst,
      take
    });
    const [pinned, recentEntries, jobs, study, schemes, employees] = await db.$transaction([
      db.contentTranslation.findFirst({
        where: {locale, content: {...visible, homepageFeature: {is: {id: 1}}}},
        select: {...cardFields, details: true}
      }),
      recent(6),
      recent(3, ContentKind.JOB),
      recent(3, ContentKind.STUDY),
      recent(3, ContentKind.SCHEME),
      recent(3, ContentKind.EMPLOYEE)
    ], {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead});
    const lead = pinned ?? recentEntries[0] ?? null;
    return {
      lead,
      latest: recentEntries.filter((entry) => !lead || entry.slug !== lead.slug || entry.kind !== lead.kind).slice(0, 5),
      sections: {jobs, study, schemes, employees}
    };
  }

  sitemap(locale: Locale) {
    const now = new Date();
    return this.database.client.contentTranslation.findMany({
      where: {locale, content: {
        AND: [
          publicContent(now),
          {NOT: {kind: ContentKind.JOB, recruitment: {is: {deadline: {lte: now}}}}}
        ]
      }},
      select: {kind: true, slug: true, content: {select: {
        translations: {select: {locale: true, slug: true}}
      }}},
      orderBy: newestFirst,
      take: 5000
    });
  }

  async list(locale: Locale, query: ListQuery) {
    const {q, kind, category, tag, page, limit, order} = query;
    const where: Prisma.ContentTranslationWhereInput = {
      locale,
      kind,
      AND: q?.split(/\s+/).filter(Boolean).map((term) => {
        const contains = term.replace(/[\\%_]/g, '\\$&');
        return {OR: [{title: {contains, mode: 'insensitive'}}, {summary: {contains, mode: 'insensitive'}}]};
      }),
      content: {
        ...publicContent(new Date()),
        categories: category ? {some: {translations: {some: {locale, slug: category}}}} : undefined,
        tags: tag ? {some: {translations: {some: {locale, slug: tag}}}} : undefined
      }
    };
    const model = this.database.client.contentTranslation;
    return this.database.client.$transaction([
      model.findMany({
        where,
        select: cardFields,
        orderBy: [{content: {publishedAt: order === 'oldest' ? 'asc' : 'desc'}}, {contentId: 'asc'}],
        skip: (page - 1) * limit,
        take: limit
      }),
      model.count({where})
    ], {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead});
  }

  find({locale, slug, kind}: DetailParams, now: Date) {
    return this.database.client.contentTranslation.findFirst({
      where: {locale, kind, slug, content: publicContent(now)},
      select: {
        ...cardFields,
        paragraphs: true,
        details: true,
        seoTitle: true,
        seoDescription: true,
        imageAlt: true,
        content: {select: {
          ...cardFields.content.select,
          translations: {select: {locale: true, slug: true}},
          sources: {
            where: {verifiedAt: {lte: now}, url: {startsWith: 'https://'}},
            select: {url: true, verifiedAt: true},
            orderBy: {verifiedAt: 'desc'}
          },
          recruitment: {select: {vacancies: true, opensAt: true, deadline: true, notificationUrl: true, applicationUrl: true}},
          exam: {select: {examAt: true}},
          document: {select: {media: {select: {mimeType: true, sizeBytes: true}}}},
          tags: {select: {translations: {where: {locale}, select: {name: true, slug: true}}}},
          categories: {select: {translations: {where: {locale}, select: {name: true, slug: true}}}}
        }}
      }
    });
  }
}
