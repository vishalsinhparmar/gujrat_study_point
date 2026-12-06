import Link from 'next/link';
import {database} from '@/lib/database';
import {requireUser} from '@/lib/session';
import {saveTaxonomy} from '@/lib/taxonomy';

type Entry = {id: string; translations: {locale: 'en' | 'gu'; name: string; slug: string}[]};
const size = 20;

function EditTaxonomy({kind, record}: {kind: 'category' | 'tag'; record?: Entry}) {
  return <form action={saveTaxonomy} className="stack">
    <input type="hidden" name="kind" value={kind}/>
    {record ? <input type="hidden" name="id" value={record.id}/> :
      <label>Shared URL slug<input name="slug" maxLength={160} required/></label>}
    <div className="translation-grid">
      <label>Gujarati name<input name="gu-name" lang="gu" maxLength={160} required
        defaultValue={record?.translations.find((entry) => entry.locale === 'gu')?.name}/></label>
      <label>English name<input name="en-name" lang="en" maxLength={160} required
        defaultValue={record?.translations.find((entry) => entry.locale === 'en')?.name}/></label>
    </div>
    <button type="submit">{record ? 'Save names' : `Create ${kind}`}</button>
  </form>;
}

export default async function Taxonomy({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const kind = query.kind === 'tag' ? 'tag' : 'category';
  const page = typeof query.page === 'string' && /^\d{1,4}$/.test(query.page)
    ? Math.max(1, Math.min(1000, Number(query.page))) : 1;
  const term = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const contains = term.replace(/[\\%_]/g, '\\$&');
  const filters = {
    where: term ? {translations: {some: {OR: [
      {name: {contains, mode: 'insensitive' as const}},
      {slug: {contains, mode: 'insensitive' as const}}
    ]}}} : undefined,
    orderBy: {id: 'asc' as const},
    include: {translations: true} as const,
    skip: (page - 1) * size,
    take: size + 1
  };
  const db = database();
  const records = kind === 'category' ? await db.category.findMany(filters) : await db.tag.findMany(filters);
  const canEdit = user.role !== 'AUTHOR';
  const href = (next: number) => `/taxonomy?${new URLSearchParams({kind, ...(term && {q: term}), page: String(next)})}`;

  return <>
    <h1>Categories and tags</h1>
    {query.status === 'saved' && <p className="notice" role="status">Changes saved.</p>}
    {query.status === 'forbidden' && <p className="notice error" role="alert">Only editors and administrators can edit the taxonomy.</p>}
    {typeof query.error === 'string' && <p className="notice error" role="alert">{query.error.slice(0, 300)}</p>}
    <nav className="pager" aria-label="Taxonomy">
      <Link href="/taxonomy" aria-current={kind === 'category' ? 'page' : undefined}>Categories</Link>
      <Link href="/taxonomy?kind=tag" aria-current={kind === 'tag' ? 'page' : undefined}>Tags</Link>
    </nav>
    <section className="section">
      <h2>{kind === 'category' ? 'Categories' : 'Tags'}</h2>
      <form className="inline-form">
        <input type="hidden" name="kind" value={kind}/>
        <label>Search names or slugs<input name="q" type="search" maxLength={100} defaultValue={term}/></label>
        <button type="submit" className="secondary">Search</button>
      </form>
      <ul className="taxonomy-list">
        {records.slice(0, size).map((record) => {
          const english = record.translations.find(({locale}) => locale === 'en');
          const gujarati = record.translations.find(({locale}) => locale === 'gu');
          const label = <><span lang="gu">{gujarati?.name}</span> <span lang="en">{english?.name}</span> <code>{english?.slug ?? gujarati?.slug}</code></>;
          return <li key={record.id}>{canEdit && english && gujarati
            ? <details className="revision"><summary>{label}</summary><EditTaxonomy kind={kind} record={record}/></details>
            : <div className="revision">{label}</div>}</li>;
        })}
      </ul>
      {!records.length && <p className="notice">No matching entries.</p>}
      {(page > 1 || (records.length > size && page < 1000)) && <nav className="pager" aria-label="Taxonomy pages">
        {page > 1 && <Link href={href(page - 1)}>Previous page</Link>}
        {records.length > size && page < 1000 && <Link href={href(page + 1)}>Next page</Link>}
      </nav>}
    </section>
    {canEdit && <section className="section"><h2>New {kind}</h2><EditTaxonomy kind={kind}/></section>}
  </>;
}
