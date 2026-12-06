'use server';

import {Prisma} from '@gsp/database';
import {redirect} from 'next/navigation';
import {database} from './database';
import {ValidationError, field, locales, slugPattern, uuidPattern} from './editorial-input';
import {requireUser} from './session';

export async function saveTaxonomy(form: FormData) {
  const user = await requireUser();
  if (user.role === 'AUTHOR') redirect('/taxonomy?status=forbidden');
  let destination = '/taxonomy';

  try {
    const kind = field(form, 'kind', 12);
    const id = field(form, 'id', 36);
    const slug = field(form, 'slug', 160);
    if ((kind !== 'category' && kind !== 'tag') || (id ? !uuidPattern.test(id) : !slugPattern.test(slug))) {
      throw new ValidationError('Enter a valid slug made of words separated by hyphens.');
    }
    destination = `/taxonomy?kind=${kind}`;
    const translations = locales.map((locale) => ({locale, slug, name: field(form, `${locale}-name`, 160)}));
    if (translations.some(({name}) => !name)) throw new ValidationError('Enter both the Gujarati and English names.');
    const db = database();
    if (id) {
      // Keep established URLs while making both name changes atomic.
      await db.$transaction(async (tx) => {
        for (const {locale, name} of translations) {
          const result = kind === 'category'
            ? await tx.categoryTranslation.updateMany({where: {categoryId: id, locale}, data: {name}})
            : await tx.tagTranslation.updateMany({where: {tagId: id, locale}, data: {name}});
          if (result.count !== 1) throw new ValidationError('This taxonomy entry needs both translations before it can be renamed.');
        }
      });
    } else if (kind === 'category') {
      await db.category.create({data: {translations: {create: translations}}});
    } else {
      await db.tag.create({data: {translations: {create: translations}}});
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      redirect(`${destination}${destination.includes('?') ? '&' : '?'}error=${encodeURIComponent(error.message)}`);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      redirect(`${destination}&error=That%20slug%20is%20already%20in%20use.`);
    }
    throw error;
  }
  redirect(`${destination}&status=saved`);
}
