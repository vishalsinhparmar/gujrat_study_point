'use server';

import {publicContent, quizUuid} from '@gsp/database';
import {redirect} from 'next/navigation';
import {database} from './database';
import {requireUser} from './session';

export async function saveRelatedArticles(sourceId: string, form: FormData) {
  const user = await requireUser();
  if (!quizUuid.test(sourceId) || user.role === 'AUTHOR') redirect('/');
  const values = [form.get('first'), form.get('second'), form.get('third')];
  const targets = [...new Set(values.filter((value): value is string => typeof value === 'string' && value !== ''))];
  if (targets.some(value => !quizUuid.test(value) || value === sourceId)) {
    redirect(`/content/${sourceId}?error=Choose+valid+related+articles#related-reading`);
  }
  try {
    await database().$transaction(async tx => {
      const visible = publicContent(new Date());
      const count = await tx.content.count({where: {id: {in: [sourceId, ...targets]}, ...visible}});
      if (count !== targets.length + 1) throw new Error('Publication changed.');
      const source = await tx.content.updateMany({
        where: {id: sourceId, ...visible, editorVersion: Number(form.get('version'))},
        data: {editorVersion: {increment: 1}}
      });
      if (!source.count) throw new Error('The source article changed.');
      await tx.articleRelation.deleteMany({where: {sourceId}});
      await tx.articleRelation.createMany({data: targets.map((targetId, position) => ({sourceId, targetId, position}))});
    });
  } catch {
    redirect(`/content/${sourceId}?error=The+related+articles+could+not+be+saved#related-reading`);
  }
  redirect(`/content/${sourceId}?saved=1#related-reading`);
}
