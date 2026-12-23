import {ContentKind, inlineMediaKey, Locale, maxMediaBytes, Prisma, publicContent} from '@gsp/database';
import {Injectable} from '@nestjs/common';
import {DatabaseService} from '../database.module';
import {DetailParams, ListQuery} from './content.dto';

const cardFields = {
  locale: true, slug: true, title: true, summary: true, kind: true,
  content: {select: {publishedAt: true, updatedAt: true}}
} satisfies Prisma.ContentTranslationSelect;
const coverCardFields = {...cardFields, details: true} satisfies Prisma.ContentTranslationSelect;

const newestFirst: Prisma.ContentTranslationOrderByWithRelationInput[] = [
  {content: {publishedAt: 'desc'}}, {contentId: 'asc'}
];

@Injectable()
export class ContentRepository {
  constructor(private readonly database: DatabaseService) {}

  async attachment(id: string) {
    const asset = await this.database.client.mediaAsset.findFirst({
      where: {id, sizeBytes: {lte: maxMediaBytes}},
      select: {storageKey: true, mimeType: true}
    });
    const owner = asset?.storageKey.match(inlineMediaKey)?.[1];
    if (asset && owner) {
      const content = await this.database.client.content.findFirst({
        where: {id: owner, ...publicContent(new Date())},
        select: {translations: {select: {paragraphs: true, details: true}}}
      });
      const path = `/media/${id}`;
      return content?.translations.some(({paragraphs, details}) => {
        if (details && typeof details === 'object' && 'presentation' in details) {
          const presentation = details.presentation;
          if (presentation && typeof presentation === 'object' && 'image' in presentation && presentation.image === path) return true;
        }
        return paragraphs.some(body => body.includes(`(${path})`) || body.includes(`(${path} "`));
      }) ? asset : null;
    }
    if (!asset) return null;
    return this.database.client.mediaAsset.findFirst({
      where: {id, sizeBytes: {lte: maxMediaBytes}, documents: {some: {content: {
        ...publicContent(new Date()), translations: {some: {}}
      }}}},
      select: {storageKey: true, mimeType: true}
    });
  }

  async homepage(locale: Locale) {
    const db = this.database.client;
    const visible = publicContent(new Date());
    const where = {locale, content: visible};
    const recent = (take: number, kind?: ContentKind) => db.contentTranslation.findMany({
      where: {...where, kind},
      select: coverCardFields,
      orderBy: newestFirst,
      take
    });
    const [pinned, recentEntries, jobs, study, schemes, employees] = await db.$transaction([
      db.contentTranslation.findFirst({
        where: {locale, content: {...visible, homepageFeature: {is: {id: 1}}}},
        select: coverCardFields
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
        updatedAt: true,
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
        select: coverCardFields,
        orderBy: [{content: {publishedAt: order === 'oldest' ? 'asc' : 'desc'}}, {contentId: 'asc'}],
        skip: (page - 1) * limit,
        take: limit
      }),
      model.count({where})
    ], {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead});
  }

  async navigation({locale, kind, slug}: DetailParams, now: Date) {
    const model = this.database.client.contentTranslation;
    const base = {locale, kind, content: publicContent(now)};
    const current = await model.findFirst({where: {...base, slug}, select: {
      contentId: true, content: {select: {
        publishedAt: true, categories: {select: {id: true}}, tags: {select: {id: true}}
      }}
    }});
    if (!current?.content.publishedAt) return null;
    const {contentId, content: {publishedAt, categories, tags}} = current;
    const topics = [...categories.map(({id}) => ({categories: {some: {id}}})),
      ...tags.map(({id}) => ({tags: {some: {id}}}))];
    const adjacent = (side: 'lt' | 'gt', sort: 'asc' | 'desc') => model.findFirst({
      where: {...base, OR: [
        {content: {publishedAt: {[side]: publishedAt}}},
        {content: {publishedAt}, contentId: {[side]: contentId}}
      ]},
      orderBy: [{content: {publishedAt: sort}}, {contentId: sort}],
      select: cardFields
    });
    const [previous, next, curated, suggested] = await Promise.all([
      adjacent('lt', 'desc'), adjacent('gt', 'asc'),
      this.database.client.articleRelation.findMany({
        where: {sourceId: contentId, target: {...publicContent(now), translations: {some: {locale}}}},
        orderBy: {position: 'asc'}, take: 3,
        select: {target: {select: {translations: {where: {locale}, select: coverCardFields}}}}
      }),
      model.findMany({
        where: {...base, contentId: {not: contentId},
          content: {...base.content, AND: topics.length ? [{OR: topics}] : undefined}},
        select: coverCardFields, orderBy: newestFirst, take: 3
      })
    ]);
    return {previous, next, related: curated.length
      ? curated.flatMap(entry => entry.target.translations) : suggested};
  }

  find({locale, slug, kind}: DetailParams, now: Date) {
    return this.database.client.contentTranslation.findFirst({
      where: {locale, kind, slug, content: publicContent(now)},
      select: {
        ...cardFields,
        contentId: true,
        paragraphs: true,
        details: true,
        seoTitle: true,
        seoDescription: true,
        imageAlt: true,
        content: {select: {
          ...cardFields.content.select,
          experienceVersion: true,
          translations: {select: {locale: true, slug: true}},
          sources: {
            where: {verifiedAt: {lte: now}, url: {startsWith: 'https://'}},
            select: {url: true, verifiedAt: true},
            orderBy: {verifiedAt: 'desc'}
          },
          recruitment: {select: {vacancies: true, opensAt: true, deadline: true, notificationUrl: true, applicationUrl: true}},
          exam: {select: {examAt: true}},
          document: {select: {media: {select: {id: true, mimeType: true, sizeBytes: true}}}},
          tags: {select: {translations: {where: {locale}, select: {name: true, slug: true}}}},
          categories: {select: {translations: {where: {locale}, select: {name: true, slug: true}}}}
        }}
      }
    });
  }
}
