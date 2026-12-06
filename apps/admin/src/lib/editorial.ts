import {AdminRole, ContentStatus, EditorialAction, Prisma, publicContent, sourcedKinds} from '@gsp/database';
import {database} from './database';
import {ValidationError} from './editorial-input';
import type {contentKind, parseDraft} from './editorial-input';

type Actor = {id: string; role: AdminRole};
type Draft = ReturnType<typeof parseDraft>;
type TaxonomyRecord = {id: string; translations: {slug: string}[]};

function taxonomyLinks(records: TaxonomyRecord[], slugs: string[], label: string) {
  return [...new Set(slugs.map((slug) => {
    const matches = records.filter((record) => record.translations.some((translation) => translation.slug === slug));
    if (matches.length !== 1) throw new ValidationError(`Choose a unique ${label} slug from the taxonomy list: ${slug}.`);
    return matches[0].id;
  }))].map((id) => ({id}));
}

export function scope(actor: Actor) {
  return actor.role === 'AUTHOR' ? {authorId: actor.id} : {};
}

export function workflow(status: ContentStatus, role: AdminRole) {
  if (status === 'DRAFT') return ['submit'] as const;
  if (role === 'AUTHOR') return [];
  if (status === 'IN_REVIEW') return ['return', 'publish', 'schedule'] as const;
  if (status === 'PUBLISHED') return ['archive'] as const;
  return ['reopen'] as const;
}

const transitions = {
  submit: {status: 'IN_REVIEW', audit: 'SUBMITTED'},
  return: {status: 'DRAFT', audit: 'RETURNED'},
  publish: {status: 'PUBLISHED', audit: 'PUBLISHED'},
  schedule: {status: 'PUBLISHED', audit: 'SCHEDULED'},
  archive: {status: 'ARCHIVED', audit: 'ARCHIVED'},
  reopen: {status: 'DRAFT', audit: 'REOPENED'}
} as const satisfies Record<string, {status: ContentStatus; audit: EditorialAction}>;

async function logRevision(tx: Prisma.TransactionClient, id: string, actorId: string, action: EditorialAction) {
  const record = await tx.content.findUniqueOrThrow({
    where: {id},
    select: {
      editorVersion: true, kind: true, status: true, publishedAt: true,
      translations: {orderBy: {locale: 'asc'}},
      sources: {orderBy: {url: 'asc'}},
      recruitment: true, exam: true,
      categories: {select: {id: true, translations: true}},
      tags: {select: {id: true, translations: true}},
      homepageFeature: {select: {id: true}}
    }
  });
  const {editorVersion, ...snapshot} = record;
  await tx.editorialRevision.create({
    data: {contentId: id, actorId, action, version: editorVersion, snapshot: JSON.parse(JSON.stringify(snapshot))}
  });
}

export async function createDraft(actor: Actor, kind: ReturnType<typeof contentKind>) {
  return database().$transaction(async (tx) => {
    const record = await tx.content.create({data: {kind, authorId: actor.id}, select: {id: true}});
    await logRevision(tx, record.id, actor.id, 'CREATED');
    return record.id;
  });
}

export async function saveDraft(actor: Actor, id: string, version: number, draft: Draft) {
  await database().$transaction(async (tx) => {
    const updated = await tx.content.updateMany({
      where: {id, ...scope(actor), editorVersion: version, status: 'DRAFT'},
      data: {editorVersion: {increment: 1}}
    });
    if (!updated.count) throw new ValidationError('This draft changed or is no longer available. Reopen it before saving.');
    const categories = await tx.category.findMany({
      where: {translations: {some: {slug: {in: draft.categories}}}},
      select: {id: true, translations: {select: {slug: true}}}
    });
    const tags = await tx.tag.findMany({
      where: {translations: {some: {slug: {in: draft.tags}}}},
      select: {id: true, translations: {select: {slug: true}}}
    });
    await tx.officialSource.deleteMany({where: {contentId: id}});
    await tx.content.update({
      where: {id},
      data: {
        translations: {deleteMany: {locale: {notIn: draft.translations.map(({locale}) => locale)}},
          upsert: draft.translations.map((translation) => ({
            where: {contentId_locale: {contentId: id, locale: translation.locale}},
            create: translation,
            update: translation
          }))},
        sources: {create: draft.sources},
        categories: {set: taxonomyLinks(categories, draft.categories, 'category')},
        tags: {set: taxonomyLinks(tags, draft.tags, 'tag')},
        ...(draft.recruitment && {recruitment: {upsert: {create: draft.recruitment, update: draft.recruitment}}}),
        ...(draft.examAt
          ? {exam: {upsert: {create: {examAt: draft.examAt}, update: {examAt: draft.examAt}}}}
          : {})
      }
    });
    if (!draft.examAt) await tx.examDetails.deleteMany({where: {contentId: id}});
    await logRevision(tx, id, actor.id, 'SAVED');
  });
}

export async function moveDraft(actor: Actor, id: string, version: number, action: string, schedule: Date | null) {
  await database().$transaction(async (tx) => {
    const now = new Date();
    const current = await tx.content.findFirst({
      where: {id, ...scope(actor), editorVersion: version},
      select: {id: true, status: true, kind: true, _count: {
        select: {translations: true, sources: {where: {verifiedAt: {lte: now}, url: {startsWith: 'https://'}}}}
      }}
    });
    const allowed: readonly string[] = current ? workflow(current.status, actor.role) : [];
    if (!current || !allowed.includes(action)) throw new ValidationError('This workflow action is unavailable. Reload the current version.');
    if (['submit', 'publish', 'schedule'].includes(action) && !current._count.translations) {
      throw new ValidationError('Save at least one translation before submitting or publishing.');
    }
    if (['publish', 'schedule'].includes(action) && sourcedKinds.includes(current.kind) &&
        !current._count.sources) throw new ValidationError('Government information requires a dated official source before publication.');
    if (action === 'schedule' && (!schedule || schedule <= now)) throw new ValidationError('Choose a future UTC publication time.');
    const transition = transitions[action as keyof typeof transitions];
    const publishedAt = action === 'schedule' ? schedule : action === 'publish' ? now : null;
    const written = await tx.content.updateMany({
      where: {id, editorVersion: version, ...scope(actor), status: current.status},
      data: {status: transition.status, publishedAt, editorVersion: {increment: 1}}
    });
    if (!written.count) throw new ValidationError('Someone changed this item. Reload the current version.');
    if (action === 'archive') {
      await tx.homepageFeature.updateMany({where: {id: 1, contentId: id}, data: {contentId: null}});
    }
    await logRevision(tx, id, actor.id, transition.audit);
  });
}

export async function setHomepageFeature(actor: Actor, id: string, version: number, previous: string | null, feature: boolean) {
  if (actor.role === 'AUTHOR') throw new ValidationError('Only editors and administrators can choose the lead story.');
  await database().$transaction(async (tx) => {
    const updated = await tx.content.updateMany({
      where: {
        id,
        editorVersion: version,
        ...(feature ? {...publicContent(new Date()), translations: {some: {}}} : {})
      },
      data: {editorVersion: {increment: 1}}
    });
    if (!updated.count) throw new ValidationError('Select a published item. Reload the page if the item has changed.');
    const changed = await tx.homepageFeature.updateMany({
      where: {id: 1, contentId: feature ? previous : id},
      data: {contentId: feature ? id : null}
    });
    if (!changed.count) throw new ValidationError('The homepage selection changed. Reload before changing it again.');
    await logRevision(tx, id, actor.id, feature ? 'FEATURED' : 'UNFEATURED');
  });
}
