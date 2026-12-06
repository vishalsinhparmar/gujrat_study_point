'use server';

import {Prisma} from '@gsp/database';
import {redirect, notFound} from 'next/navigation';
import {database} from './database';
import {createDraft, moveDraft, saveDraft, scope, setHomepageFeature} from './editorial';
import {ValidationError, contentKind, dateField, field, parseDraft, uuidPattern} from './editorial-input';
import {requireUser} from './session';

function describe(error: unknown) {
  if (error instanceof ValidationError) return error.message;
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return 'A translation already uses this slug for its language and content type.';
  }
  throw error;
}

function versionFrom(form: FormData) {
  const value = field(form, 'version', 10);
  if (!/^\d+$/.test(value) || Number(value) > 2_147_483_647) throw new ValidationError('Reload the page before editing.');
  return Number(value);
}

export async function createItem(form: FormData) {
  const user = await requireUser();
  let id: string;
  try {
    id = await createDraft(user, contentKind(form));
  } catch (error) {
    redirect(`/?error=${encodeURIComponent(describe(error))}`);
  }
  redirect(`/content/${id}`);
}

export async function saveItem(id: string, form: FormData) {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  const record = await database().content.findFirst({
    where: {id, ...scope(user)}, select: {kind: true}
  });
  if (!record) notFound();
  try {
    await saveDraft(user, id, versionFrom(form), parseDraft(form, record.kind));
  } catch (error) {
    redirect(`/content/${id}?error=${encodeURIComponent(describe(error))}`);
  }
  redirect(`/content/${id}?saved=1`);
}

export async function changeStatus(id: string, form: FormData) {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  try {
    const action = field(form, 'action', 20);
    const schedule = action === 'schedule' ? dateField(field(form, 'schedule-at', 16), 'publication time', true) : null;
    await moveDraft(user, id, versionFrom(form), action, schedule);
  } catch (error) {
    redirect(`/content/${id}?error=${encodeURIComponent(describe(error))}`);
  }
  redirect(`/content/${id}?saved=1`);
}

export async function changeHomepageFeature(id: string, form: FormData) {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  try {
    const action = field(form, 'feature-action', 10);
    const previous = field(form, 'previous', 36);
    if ((action !== 'select' && action !== 'clear') || (previous && !uuidPattern.test(previous))) {
      throw new ValidationError('Reload before changing the homepage selection.');
    }
    await setHomepageFeature(user, id, versionFrom(form), previous || null, action === 'select');
  } catch (error) {
    redirect(`/content/${id}?error=${encodeURIComponent(describe(error))}`);
  }
  redirect(`/content/${id}?saved=1`);
}
