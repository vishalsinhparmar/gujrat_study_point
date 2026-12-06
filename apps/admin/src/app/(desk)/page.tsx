import Link from 'next/link';
import {ContentKind, ContentStatus} from '@gsp/database';
import {database} from '@/lib/database';
import {createItem} from '@/lib/editorial-actions';
import {scope} from '@/lib/editorial';
import {requireUser} from '@/lib/session';

const pageSize = 25;

export default async function Desk({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const user = await requireUser();
  const query = await searchParams;
  const status = Object.values(ContentStatus).find((value) => value === query.status);
  const page = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Math.max(1, Math.min(1000, Number(query.page))) : 1;
  const records = await database().content.findMany({
    where: {...scope(user), status},
    select: {id: true, kind: true, status: true, publishedAt: true, updatedAt: true,
      translations: {select: {title: true, locale: true}, orderBy: {locale: 'asc'}}},
    orderBy: [{updatedAt: 'desc'}, {id: 'desc'}],
    skip: (page - 1) * pageSize,
    take: pageSize + 1
  });
  const next = records.length > pageSize && page < 1000;
  const link = (value: number) => `/?${new URLSearchParams({page: String(value), ...(status && {status})})}`;

  return (
    <>
      <h1>Content</h1>
      {typeof query.error === 'string' && <p role="alert" className="notice error">{query.error.slice(0, 300)}</p>}
      <div className="toolbar">
        <form action={createItem} className="inline-form">
          <label>New content type<select name="kind" defaultValue="ARTICLE">
            {Object.values(ContentKind).map((kind) => <option key={kind} value={kind}>{kind.toLowerCase().replaceAll('_', ' ')}</option>)}
          </select></label>
          <button type="submit">Create draft</button>
        </form>
        <form className="inline-form">
          <label>Filter by status<select name="status" defaultValue={status ?? ''}>
            <option value="">All statuses</option>
            {Object.values(ContentStatus).map((value) => <option key={value} value={value}>{value.toLowerCase().replace('_', ' ')}</option>)}
          </select></label>
          <button type="submit" className="secondary">Filter</button>
        </form>
      </div>
      {records.length ? <ul className="content-list">{records.slice(0, pageSize).map((record) => {
        const title = record.translations.find(({locale}) => locale === 'gu') ?? record.translations[0];
        const state = record.status === 'PUBLISHED' && record.publishedAt && record.publishedAt > new Date()
          ? 'scheduled' : record.status.toLowerCase().replace('_', ' ');
        return <li key={record.id}>
          <div><Link href={`/content/${record.id}`} lang={title?.locale}>{title?.title ?? 'Untitled draft'}</Link>
            <p>{record.kind.toLowerCase().replaceAll('_', ' ')} · {record.translations.map(({locale}) => locale.toUpperCase()).join(' / ') || 'No translations'}</p></div>
          <span className="badge">{state}</span>
        </li>;
      })}</ul> : <p className="notice">No items match this view.</p>}
      {(page > 1 || next) && <nav className="pager" aria-label="Content pages">
        {page > 1 && <Link href={link(page - 1)}>Previous page</Link>}
        {next && <Link href={link(page + 1)}>Next page</Link>}
      </nav>}
    </>
  );
}
