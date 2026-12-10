'use server';

import {Prisma} from '@gsp/database';
import {redirect, notFound} from 'next/navigation';
import {database} from './database';
import {changeVisibility, createDraft, deleteUnpublishedDraft, moveDraft, saveDraft, scope, setHomepageFeature} from './editorial';
import {FormValidationError, ValidationError, contentKind, dateField, editorValues, field, parseDraft, uuidPattern} from './editorial-input';
import type {EditorState} from './content-fields';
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

function editorError(error: unknown, state: EditorState, form: FormData): EditorState {
  const errors = error instanceof FormValidationError ? error.errors : {_form: describe(error)};
  return {attempt: state.attempt + 1, values: editorValues(form), errors};
}

export async function createItem(state: EditorState, form: FormData): Promise<EditorState> {
  const user = await requireUser();
  let id: string;
  try {
    const kind = contentKind(form);
    id = await createDraft(user, kind, parseDraft(form, kind));
  } catch (error) {
    return editorError(error, state, form);
  }
  redirect(`/content/${id}?saved=1`);
}

export async function saveItem(id: string, state: EditorState, form: FormData): Promise<EditorState> {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  const record = await database().content.findFirst({
    where: {id, ...scope(user)}, select: {kind: true}
  });
  if (!record) notFound();
  try {
    let schedule: Date | null;
    try {
      schedule = dateField(field(form, 'publication-time', 16), 'publication time', true);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      throw new FormValidationError({'publication-time': error.message});
    }
    await saveDraft(user, id, record.kind, versionFrom(form), parseDraft(form, record.kind), schedule);
  } catch (error) {
    return editorError(error, state, form);
  }
  redirect(`/content/${id}?saved=1`);
}

export async function removeDraft(id: string, form: FormData) {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  try {
    if (field(form, 'confirm-delete', 8) !== 'yes') throw new ValidationError('Confirm that you want to permanently delete this draft.');
    await deleteUnpublishedDraft(user, id, versionFrom(form));
  } catch (error) {
    redirect(`/content/${id}?error=${encodeURIComponent(describe(error))}#delete-draft`);
  }
  redirect('/?deleted=1');
}

export async function setVisibility(id: string, destination: string, form: FormData) {
  const user = await requireUser();
  if (!uuidPattern.test(id)) notFound();
  const [pathname, query] = destination.split('?');
  const path = pathname === '/' ? '/' : `/content/${id}`;
  const params = new URLSearchParams(path === '/' ? query : undefined);
  try {
    const action = field(form, 'visibility', 10);
    await changeVisibility(user, id, versionFrom(form), action);
    params.set('visibility', action === 'activate' ? 'active' : 'inactive');
  } catch (error) {
    params.set('error', describe(error));
  }
  redirect(`${path}?${params}`);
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
