import {AdminRole, ContentStatus, EditorialAction, educationalExperienceKinds, inlineMediaKey, inlineMediaPath, maxMediaBytes, Prisma, publicContent, sourcedKinds} from '@gsp/database';
import {database} from './database';
import {FormValidationError, reviewRequirements, ValidationError} from './editorial-input';
import type {contentKind, parseDraft} from './editorial-input';

type Actor = {id: string; role: AdminRole};
type Draft = ReturnType<typeof parseDraft>;
type TaxonomyRecord = {id: string; translations: {slug: string}[]};

function taxonomyLinks(records: TaxonomyRecord[], slugs: string[], label: string) {
  return [...new Set(slugs.map((slug) => {
    const matches = records.filter((record) => record.translations.some((translation) => translation.slug === slug));
    if (matches.length !== 1) throw new FormValidationError({
      [label === 'category' ? 'categories' : 'tags']: `“${slug}” is unavailable. Select an entry from the list.`
    });
    return matches[0].id;
  }))].map((id) => ({id}));
}

export function scope(actor: Actor) {
  return actor.role === 'AUTHOR' ? {authorId: actor.id} : {};
}

type PublicationState = {status: ContentStatus; publishedAt: Date | null};

export function visibilityAction({status, publishedAt}: PublicationState, role: AdminRole, now = new Date()) {
  if (role === 'AUTHOR' || !publishedAt || publishedAt > now) return null;
  if (status === 'PUBLISHED') return 'deactivate';
  if (status === 'ARCHIVED') return 'activate';
  return null;
}

export function statusLabel({status, publishedAt}: PublicationState, now = new Date()) {
  if (status === 'PUBLISHED') return publishedAt && publishedAt > now ? 'Scheduled' : 'Active';
  if (status === 'ARCHIVED' && publishedAt) return 'Inactive';
  if (status === 'IN_REVIEW') return 'In review';
  return status === 'DRAFT' ? 'Draft' : 'Archived';
}

export const publicationHistory: Prisma.EditorialRevisionWhereInput = {
  OR: [
    {action: {in: ['PUBLISHED', 'SCHEDULED']}},
    {action: 'ARCHIVED', snapshot: {path: ['publishedAt'], not: Prisma.AnyNull}}
  ]
};

export function deletableDraft({status, publishedAt}: PublicationState) {
  return status === 'DRAFT' && publishedAt === null;
}

export function workflow(status: ContentStatus, role: AdminRole) {
  if (status === 'DRAFT') return ['submit', 'archive'] as const;
  if (status === 'ARCHIVED') return ['reopen'] as const;
  if (role === 'AUTHOR') return [];
  if (status === 'IN_REVIEW') return ['return', 'publish', 'schedule', 'archive'] as const;
  if (status === 'PUBLISHED') return ['archive'] as const;
  return [];
}

const transitions = {
  submit: {status: 'IN_REVIEW', audit: 'SUBMITTED'},
  return: {status: 'DRAFT', audit: 'RETURNED'},
  publish: {status: 'PUBLISHED', audit: 'PUBLISHED'},
  schedule: {status: 'PUBLISHED', audit: 'SCHEDULED'},
  archive: {status: 'ARCHIVED', audit: 'ARCHIVED'},
  reopen: {status: 'DRAFT', audit: 'REOPENED'}
} as const satisfies Record<string, {status: ContentStatus; audit: EditorialAction}>;

export async function logRevision(tx: Prisma.TransactionClient, id: string, actorId: string, action: EditorialAction) {
  const record = await tx.content.findUniqueOrThrow({
    where: {id},
    select: {
      editorVersion: true, kind: true, status: true, publishedAt: true,
      translations: {orderBy: {locale: 'asc'}},
      sources: {orderBy: {url: 'asc'}},
      recruitment: true, exam: true,
      categories: {select: {id: true, translations: true}},
      tags: {select: {id: true, translations: true}},
      homepageFeature: {select: {id: true}},
      document: {select: {mediaId: true}}
    }
  });
  const {editorVersion, ...snapshot} = record;
  await tx.editorialRevision.create({
    data: {contentId: id, actorId, action, version: editorVersion, snapshot: JSON.parse(JSON.stringify(snapshot))}
  });
}

export async function createDraft(actor: Actor, kind: ReturnType<typeof contentKind>, draft: Draft) {
  return database().$transaction(async (tx) => {
    const experienceVersion = educationalExperienceKinds.includes(kind) ? 2 : 1;
    const record = await tx.content.create({data: {kind, authorId: actor.id, experienceVersion}, select: {id: true}});
    await writeDraft(tx, record.id, kind, draft);
    await logRevision(tx, record.id, actor.id, 'CREATED');
    return record.id;
  });
}

async function writeDraft(tx: Prisma.TransactionClient, id: string, kind: ReturnType<typeof contentKind>, draft: Draft) {
  const uploads = draft.translations.flatMap(({locale, details}) => {
    const assetId = details.presentation.image?.match(inlineMediaPath)?.[1];
    return assetId ? [{locale, assetId}] : [];
  });
  if (uploads.length) {
    const available = await tx.mediaAsset.findMany({
      where: {id: {in: uploads.map(({assetId}) => assetId)}, mimeType: {in: ['image/jpeg', 'image/png', 'image/webp']}, sizeBytes: {lte: maxMediaBytes}},
      select: {id: true, storageKey: true}
    });
    const invalid = uploads.filter(({assetId}) => !available.some(asset =>
      asset.id === assetId && asset.storageKey.match(inlineMediaKey)?.[1] === id));
    if (invalid.length) throw new FormValidationError(Object.fromEntries(invalid.map(({locale}) =>
      [`${locale}-cover-url`, 'Upload a featured image for this item or enter an HTTPS image URL.'])));
  }
    const collisions = await tx.contentTranslation.findMany({
      where: {kind, contentId: {not: id}, OR: draft.translations.map(({slug, locale}) => ({slug, locale}))},
      select: {locale: true}
    });
    if (collisions.length) throw new FormValidationError(Object.fromEntries(
      collisions.map(({locale}) => [`${locale}-slug`, 'This URL slug is already in use for this language and content type.'])
    ));
    const previous = await tx.contentTranslation.findMany({where: {contentId: id}, select: {locale: true, details: true}});
    const translations = draft.translations.map((translation) => {
      const original = previous.find((item) => item.locale === translation.locale)?.details;
      const old = original && typeof original === 'object' && !Array.isArray(original) ? original : {};
      return {...translation, details: {...old, ...translation.details}};
    });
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
        translations: {deleteMany: {locale: {notIn: translations.map(({locale}) => locale)}},
          upsert: translations.map((translation) => ({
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
}

export function canEditContent(status: ContentStatus, role: AdminRole) {
  return status === 'DRAFT' || (status === 'PUBLISHED' && role !== 'AUTHOR');
}

export async function saveDraft(actor: Actor, id: string, kind: ReturnType<typeof contentKind>, version: number, draft: Draft, schedule?: Date | null) {
  await database().$transaction(async (tx) => {
    const where = {id, kind, ...scope(actor), editorVersion: version};
    const include = {translations: true, sources: true, recruitment: true} as const;
    const current = await tx.content.findFirst({where, include});
    if (!current) throw new ValidationError('A newer version is saved. Copy your changes before reloading.');
    if (!canEditContent(current.status, actor.role)) throw new ValidationError('Your role cannot edit this item in its current status.');
    const now = new Date();
    const sameTime = schedule && current.publishedAt?.toISOString().slice(0, 16) === schedule.toISOString().slice(0, 16);
    if (schedule && !sameTime && (current.status !== 'PUBLISHED' || !current.publishedAt || current.publishedAt <= now || schedule <= now)) {
      throw new FormValidationError({'publication-time': 'Choose a future UTC time for an item that is still scheduled.'});
    }
    if (current.status === 'PUBLISHED') {
      for (const previous of current.translations) {
        if (!draft.translations.some(({locale, slug}) => locale === previous.locale && slug === previous.slug)) {
          throw new FormValidationError({[`${previous.locale}-slug`]: 'Keep the existing language and URL slug for published or scheduled content.'});
        }
      }
    }
    const updated = await tx.content.updateMany({
      where: {...where, status: current.status},
      data: {editorVersion: {increment: 1}, ...(schedule && !sameTime && {publishedAt: schedule})}
    });
    if (!updated.count) throw new ValidationError('A newer version is saved. Copy your changes before reloading the draft.');
    await writeDraft(tx, id, kind, draft);
    if (current.status === 'PUBLISHED') {
      const saved = await tx.content.findUniqueOrThrow({where: {id}, include});
      const needsSource = sourcedKinds.includes(kind);
      const previous = new Set(reviewRequirements(current, needsSource));
      const removed = reviewRequirements(saved, needsSource).filter((requirement) => !previous.has(requirement));
      if (removed.length) throw new ValidationError(`Restore these publication requirements before saving: ${removed.join(' ')}`);
    }
    await logRevision(tx, id, actor.id, 'SAVED');
  });
}

export async function moveDraft(actor: Actor, id: string, version: number, action: string, schedule: Date | null) {
  await database().$transaction(async (tx) => {
    const now = new Date();
    const current = await tx.content.findFirst({
      where: {id, ...scope(actor), editorVersion: version},
      select: {
        status: true, kind: true, publishedAt: true, translations: true, sources: true,
        recruitment: {select: {deadline: true}}
      }
    });
    const allowed: readonly string[] = current ? workflow(current.status, actor.role) : [];
    if (!current || !allowed.includes(action)) throw new ValidationError('This workflow action is unavailable. Reload the current version.');
    if (['submit', 'publish', 'schedule'].includes(action)) {
      const missing = reviewRequirements(current, sourcedKinds.includes(current.kind));
      if (missing.length) throw new ValidationError(`Complete the review checklist first. ${missing[0]}`);
    }
    if (action === 'schedule' && (!schedule || schedule <= now)) throw new ValidationError('Choose a future UTC publication time.');
    const transition = transitions[action as keyof typeof transitions];
    const publishedAt = action === 'schedule' ? schedule : action === 'publish' ? now :
      action === 'archive' && visibilityAction(current, actor.role, now) === 'deactivate' ? current.publishedAt : null;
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

export async function changeVisibility(actor: Actor, id: string, version: number, action: string) {
  await database().$transaction(async (tx) => {
    const now = new Date();
    const current = await tx.content.findFirst({
      where: {id, editorVersion: version, ...scope(actor)},
      select: {status: true, publishedAt: true, kind: true, sources: true, _count: {select: {translations: true}}}
    });
    if (!current || !action || visibilityAction(current, actor.role, now) !== action) {
      throw new ValidationError('This visibility change is unavailable. Reload the current version.');
    }
    const activating = action === 'activate';
    if (activating && (!current._count.translations || (sourcedKinds.includes(current.kind) &&
      !current.sources.some(({url, verifiedAt}) => url.startsWith('https://') && verifiedAt <= now)))) {
      throw new ValidationError('Add a translation and any required verified source before making this item active.');
    }
    const updated = await tx.content.updateMany({
      where: {id, editorVersion: version, status: current.status},
      data: {status: activating ? 'PUBLISHED' : 'ARCHIVED', editorVersion: {increment: 1}}
    });
    if (!updated.count) throw new ValidationError('Someone changed this item. Reload the current version.');
    if (!activating) {
      await tx.homepageFeature.updateMany({where: {id: 1, contentId: id}, data: {contentId: null}});
    }
    await logRevision(tx, id, actor.id, activating ? 'PUBLISHED' : 'ARCHIVED');
  });
}

export async function deleteUnpublishedDraft(actor: Actor, id: string, version: number) {
  const removed = await database().content.deleteMany({
    where: {id, ...scope(actor), editorVersion: version, status: 'DRAFT', publishedAt: null,
      revisions: {none: publicationHistory}}
  });
  if (!removed.count) throw new ValidationError('Delete is available for drafts you can manage that have no publication history. Reload if the draft changed.');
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
