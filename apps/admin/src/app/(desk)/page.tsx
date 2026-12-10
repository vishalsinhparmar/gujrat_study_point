import Link from 'next/link';
import type {Prisma} from '@gsp/database';
import {VisibilityControl} from '@/components/visibility-control';
import {database} from '@/lib/database';
import {contentTypes, kindOptions} from '@/lib/content-fields';
import {canEditContent, deletableDraft, publicationHistory, scope, statusLabel, visibilityAction} from '@/lib/editorial';
import {requireUser} from '@/lib/session';

const pageSize = 25;

export default async function Desk({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const user = await requireUser();
  const query = await searchParams;
  const now = new Date();
  const states = {
    DRAFT: {label: 'Draft', where: {status: 'DRAFT'}},
    IN_REVIEW: {label: 'In review', where: {status: 'IN_REVIEW'}},
    PUBLISHED: {label: 'Active', where: {status: 'PUBLISHED', publishedAt: {lte: now}}},
    SCHEDULED: {label: 'Scheduled', where: {status: 'PUBLISHED', publishedAt: {gt: now}}},
    INACTIVE: {label: 'Inactive', where: {status: 'ARCHIVED', publishedAt: {not: null}}},
    ARCHIVED: {label: 'Archived', where: {status: 'ARCHIVED', publishedAt: null}}
  } satisfies Record<string, {label: string; where: Prisma.ContentWhereInput}>;
  const status = Object.keys(states).find((value) => value === query.status) as keyof typeof states | undefined;
  const kind = kindOptions.find((value) => value === query.kind);
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const term = search.replace(/[\\_%]/g, '\\$&');
  const page = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Math.max(1, Math.min(1000, Number(query.page))) : 1;
  const records = await database().content.findMany({
    where: {...scope(user), kind, ...(status && states[status].where), ...(term && {translations: {some: {OR: [
      {title: {contains: term, mode: 'insensitive'}}, {slug: {contains: term, mode: 'insensitive'}}
    ]}}})},
    select: {id: true, kind: true, status: true, publishedAt: true, editorVersion: true,
      _count: {select: {revisions: {where: publicationHistory}}},
      translations: {select: {title: true, locale: true}, orderBy: {locale: 'asc'}}},
    orderBy: [{updatedAt: 'desc'}, {id: 'desc'}],
    skip: (page - 1) * pageSize,
    take: pageSize + 1
  });
  const next = records.length > pageSize && page < 1000;
  const link = (value: number) => `/?${new URLSearchParams({page: String(value), ...(status && {status}), ...(kind && {kind}), ...(search && {q: search})})}`;

  return (
    <>
      <div className="heading content-heading">
        <h1>{kind ? contentTypes[kind].label : 'Content'}</h1>
        <Link className="button-link" href={kind ? `/content/new?kind=${kind}` : '/content/new'}>New content</Link>
      </div>
      {typeof query.error === 'string' && <p role="alert" className="notice error">{query.error.slice(0, 300)}</p>}
      {query.deleted === '1' && <p role="status" className="notice">Draft deleted.</p>}
      {(query.visibility === 'active' || query.visibility === 'inactive') &&
        <p role="status" className="notice">{query.visibility === 'active' ? 'Content is now visible on the website.' : 'Content is now hidden from the website.'}</p>}
      <div className="toolbar">
        <form className="inline-form">
          <label>Search content<input type="search" name="q" defaultValue={search} maxLength={100} placeholder="Title or URL slug"/></label>
          <label>Section<select name="kind" defaultValue={kind ?? ''}>
            <option value="">All sections</option>
            {kindOptions.map((value) => <option key={value} value={value}>{contentTypes[value].label}</option>)}
          </select></label>
          <label>Status<select name="status" defaultValue={status ?? ''}>
            <option value="">All statuses</option>
            {Object.entries(states).map(([value, {label}]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button type="submit" className="secondary">Filter</button>
          {(kind || status || search) && <Link href="/">Clear filters</Link>}
        </form>
      </div>
      {records.length ? <ul className="content-list">{records.slice(0, pageSize).map((record) => {
        const title = record.translations.find(({locale}) => locale === 'gu') ?? record.translations[0];
        const itemPath = `/content/${record.id}`;
        const action = visibilityAction(record, user.role, now);
        return <li key={record.id}>
          <div><Link href={itemPath} lang={title?.locale}>{title?.title ?? 'Untitled draft'}</Link>
            <p>{contentTypes[record.kind].label} · {record.translations.map(({locale}) => locale.toUpperCase()).join(' / ') || 'No translations'}</p></div>
          <div className="row-actions">
            <span className="badge">{statusLabel(record, now)}</span>
            {record.status === 'DRAFT' && <Link href={itemPath}>Edit draft</Link>}
            {record.status === 'PUBLISHED' && canEditContent(record.status, user.role) &&
              <Link href={`${itemPath}?edit=1#editor`}>{statusLabel(record, now) === 'Scheduled' ? 'Edit scheduled' : 'Edit published'}</Link>}
            {deletableDraft(record) && record._count.revisions === 0 && <Link href={`${itemPath}#delete-draft`}>Delete draft</Link>}
            {action && <VisibilityControl id={record.id} version={record.editorVersion} action={action} destination={link(page)}/>}
          </div>
        </li>;
      })}</ul> : <p className="notice">No items match this view.</p>}
      {(page > 1 || next) && <nav className="pager" aria-label="Content pages">
        {page > 1 && <Link href={link(page - 1)}>Previous page</Link>}
        {next && <Link href={link(page + 1)}>Next page</Link>}
      </nav>}
    </>
  );
}
