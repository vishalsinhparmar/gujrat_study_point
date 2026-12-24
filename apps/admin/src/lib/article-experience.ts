'use server';

import {redirect} from 'next/navigation';
import {educationalExperienceKinds} from '@gsp/database';
import {database} from './database';
import {uuidPattern} from './editorial-input';
import {requireUser} from './session';

export async function publishArticleExperience(form: FormData) {
  const user = await requireUser();
  const id = form.get('id');
  const version = form.get('version');
  if (user.role === 'AUTHOR' || typeof id !== 'string' || !uuidPattern.test(id) ||
      typeof version !== 'string' || !/^\d{1,8}$/.test(version)) redirect('/');
  const db = database();
  const where = {id, kind: {in: [...educationalExperienceKinds]}, experienceVersion: 1, editorVersion: Number(version)};
  const saved = await db.$transaction(async tx => {
    const current = await tx.content.findFirst({where, select: {updatedAt: true}});
    if (!current) return false;
    return (await tx.content.updateMany({where, data: {
      experienceVersion: 2, updatedAt: current.updatedAt, editorVersion: {increment: 1}
    }})).count === 1;
  });
  redirect(saved ? `/content/${id}?saved=1` : `/content/${id}?error=Reload+the+article+before+upgrading.`);
}
