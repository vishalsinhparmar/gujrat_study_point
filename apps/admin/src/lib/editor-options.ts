import {database} from './database';
import type {TaxonomyOption} from './content-fields';

type TaxonomyEntry = {translations: {locale: 'gu' | 'en'; name: string; slug: string}[]};

function options(records: TaxonomyEntry[]) {
  const entries = records.flatMap(({translations}) => {
    const english = translations.find(({locale}) => locale === 'en');
    const gujarati = translations.find(({locale}) => locale === 'gu');
    const option = english ?? gujarati;
    return option
      ? [{slug: option.slug, label: [english?.name, gujarati?.name].filter(Boolean).join(' · ')}]
      : [];
  });
  return [...new Map(entries.map((item) => [item.slug, item])).values()].sort((a, b) => a.label.localeCompare(b.label));
}

export async function editorOptions(assigned?: {categories: TaxonomyEntry[]; tags: TaxonomyEntry[]}): Promise<{
  categories: TaxonomyOption[]; tags: TaxonomyOption[];
}> {
  const db = database();
  const [categories, tags] = await Promise.all([
    db.category.findMany({include: {translations: true}, orderBy: {id: 'asc'}, take: 250}),
    db.tag.findMany({include: {translations: true}, orderBy: {id: 'asc'}, take: 250})
  ]);
  return {
    categories: options([...categories, ...(assigned?.categories ?? [])]),
    tags: options([...tags, ...(assigned?.tags ?? [])])
  };
}
