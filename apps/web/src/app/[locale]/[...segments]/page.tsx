import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import {hasLocale} from 'next-intl';
import {setRequestLocale} from 'next-intl/server';
import {Container, StatusBadge} from '@gsp/ui';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {SharePage} from '@/components/share-page';
import {catalog, entryPath, infoPages, instagramUrl, matchEntries, publicCopy, sections} from '@/content/public';
import type {Locale} from '@/content/public';
import {isPublishedCatalogEnabled, publishedPath} from '@/content/published-api';
import {routing} from '@/i18n/routing';
import {pageRobots, shareMetadata} from '@/content/seo';

type Query = Record<string, string | string[] | undefined>;
type PageProps = {
  params: Promise<{locale: string; segments: string[]}>;
  searchParams: Promise<Query>;
};
type Copy = typeof publicCopy.en;
type Entry = ReturnType<typeof catalog>[number];
const pageSize = 6;

function publishedDestination(locale: Locale, segments: string[], query: Query = {}) {
  if (!isPublishedCatalogEnabled()) return null;
  const [first, slug] = segments;
  const section = sections.find((value) => value === (first === 'category' ? slug : first));
  if (section && first !== 'category' && segments.length === 2) return publishedPath(locale, section, slug);
  const tag = first === 'tag' && segments.length === 2 ? slug : null;
  const collection = Boolean(section && segments.length === (first === 'category' ? 2 : 1));
  if (!collection && !tag && !(first === 'search' && segments.length === 1)) return null;
  const params = new URLSearchParams();
  if (typeof query.q === 'string') params.set('q', query.q.slice(0, 120));
  if (typeof query.page === 'string' && /^\d{1,4}$/.test(query.page)) params.set('page', query.page);
  if (section) params.set('category', section);
  else if (typeof query.category === 'string' && sections.some((value) => value === query.category)) {
    params.set('category', query.category);
  }
  if (tag) params.set('tag', tag);
  return params.size ? `${publishedPath(locale)}?${params}` : publishedPath(locale);
}

function resolvePage(locale: Locale, segments: string[]) {
  const [section, slug] = segments;
  const copy = publicCopy[locale];
  const entries = catalog(locale);
  const category = sections.find((value) => value === (section === 'category' ? slug : section));
  const tag = (['verification', 'preparation'] as const).find((value) => value === slug);
  const info = infoPages.find((value) => value === section);

  if (segments.length === 1) {
    if (info) {
      const [title, description] = copy.info[info];
      return {kind: 'info', info, title, description} as const;
    }
    if (section === 'search') {
      return {kind: 'list', title: copy.labels.search, entries} as const;
    }
    if (category) {
      return {kind: 'list', title: copy.sections[category], entries: entries.filter((entry) => entry.section === category)} as const;
    }
  }

  if (segments.length === 2) {
    if (section === 'category' && category) {
      return {kind: 'list', title: copy.sections[category], entries: entries.filter((entry) => entry.section === category)} as const;
    }
    if (section === 'tag' && tag) {
      return {kind: 'list', title: copy.tags[tag], entries: entries.filter((entry) => entry.tags.includes(tag))} as const;
    }
    const entry = entries.find((item) => item.section === section && item.slug === slug);
    if (entry) {
      const related = entries.filter((item) => item !== entry && item.tags.some((value) => entry.tags.includes(value)));
      related.sort((a, b) => Number(b.section === entry.section) - Number(a.section === entry.section));
      return {kind: 'detail', title: entry.title, description: entry.summary, entry, related: related.slice(0, 3)} as const;
    }
  }
  notFound();
}

export async function generateMetadata({params}: Pick<PageProps, 'params'>): Promise<Metadata> {
  const {locale, segments} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (publishedDestination(locale, segments)) return {};
  const page = resolvePage(locale, segments);
  const path = segments.join('/');
  return {
    title: page.title,
    description: 'description' in page ? page.description : page.title,
    robots: pageRobots(page.kind === 'info'),
    ...(page.kind === 'info' && shareMetadata(`/${locale}/${path}`, page.title, page.description, locale)),
    alternates: {canonical: `/${locale}/${path}`, languages: {gu: `/gu/${path}`, en: `/en/${path}`, 'x-default': `/gu/${path}`}}
  };
}

function EntryList({entries, locale, copy}: {entries: Entry[]; locale: Locale; copy: Copy}) {
  return (
    <ul className="public-list">
      {entries.map((entry) => (
        <li key={entryPath(entry)}>
          <a className="eyebrow" href={`/${locale}/category/${entry.section}`}>{copy.sections[entry.section]}</a>
          <h2><a href={`/${locale}${entryPath(entry)}`}>{entry.title}</a></h2>
          <p>{entry.summary}</p>
          {entry.job && <StatusBadge tone="neutral">{entry.job.status}</StatusBadge>}
        </li>
      ))}
    </ul>
  );
}

function Listing({entries, locale, copy, path, query}: {
  entries: Entry[]; locale: Locale; copy: Copy; path: string; query: Query;
}) {
  const {labels} = copy;
  const term = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const category = sections.find((section) => section === query.category);
  const available = sections.filter((section) => entries.some((entry) => entry.section === section));
  const selected = category && available.includes(category) ? category : undefined;
  const filtered = matchEntries(selected ? entries.filter((entry) => entry.section === selected) : entries, term, locale);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const requested = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Number(query.page) : 1;
  const page = Math.max(1, Math.min(totalPages, requested));
  const start = (page - 1) * pageSize;
  const format = new Intl.NumberFormat(locale === 'gu' ? 'gu-IN-u-nu-gujr' : 'en-IN');

  function pageUrl(number: number) {
    const params = new URLSearchParams();
    if (term) params.set('q', term);
    if (selected) params.set('category', selected);
    if (number > 1) params.set('page', String(number));
    return params.size ? `${path}?${params}` : path;
  }

  return (
    <>
      <form action={path} className="public-filters">
        <label>{labels.search}<input type="search" name="q" defaultValue={term} maxLength={120}/></label>
        {available.length > 1 && (
          <label>{labels.category}
            <select name="category" defaultValue={selected ?? ''}>
              <option value="">{labels.all}</option>
              {available.map((section) => <option value={section} key={section}>{copy.sections[section]}</option>)}
            </select>
          </label>
        )}
        <button type="submit" className="public-button">{labels.filter}</button>
        {(term || selected) && <a className="public-link" href={path}>{labels.clear}</a>}
      </form>
      {filtered.length ? (
        <>
          <p className="public-count">{labels.show
            .replace('{start}', format.format(start + 1))
            .replace('{end}', format.format(Math.min(start + pageSize, filtered.length)))
            .replace('{total}', format.format(filtered.length))}</p>
          <EntryList entries={filtered.slice(start, start + pageSize)} locale={locale} copy={copy}/>
          {totalPages > 1 && (
            <nav className="public-pagination" aria-label={labels.pages}>
              {page > 1 && <a href={pageUrl(page - 1)} rel="prev">{labels.previous}</a>}
              {Array.from({length: totalPages}, (_, index) => index + 1).map((number) =>
                <a href={pageUrl(number)} aria-current={number === page ? 'page' : undefined} key={number}>{format.format(number)}</a>
              )}
              {page < totalPages && <a href={pageUrl(page + 1)} rel="next">{labels.next}</a>}
            </nav>
          )}
        </>
      ) : <p className="public-empty">{labels.empty}</p>}
    </>
  );
}

function Detail({entry, related, copy, locale}: {entry: Entry; related: Entry[]; copy: Copy; locale: Locale}) {
  const {labels} = copy;
  const fields = ['department', 'vacancies', 'qualification', 'deadline', 'status'] as const;
  const job = entry.job;

  return (
    <article className="public-detail">
      <p className="summary">{entry.summary}</p>
      {job && (
        <dl className="detail-facts">
          {fields.map((field) => <div key={field}><dt>{labels[field]}</dt><dd>{job[field]}</dd></div>)}
        </dl>
      )}
      <section className="public-prose" aria-labelledby="checklist">
        <h2 id="checklist">{labels.checklist}</h2>
        <ol>{entry.body.map((paragraph) => <li key={paragraph}>{paragraph}</li>)}</ol>
      </section>
      <ul className="public-tags" aria-label={labels.tag}>
        {entry.tags.map((tag) => <li key={tag}><a href={`/${locale}/tag/${tag}`}>{copy.tags[tag]}</a></li>)}
      </ul>
      <SharePage label={labels.share} copied={labels.copied} failed={labels.copyError}/>
      {!!related.length && <section className="public-related"><h2>{labels.related}</h2><ul>
        {related.map((item) => <li key={entryPath(item)}><a className="public-link" href={`/${locale}${entryPath(item)}`}>{item.title}</a></li>)}
      </ul></section>}
    </article>
  );
}

export default async function PublicPage({params, searchParams}: PageProps) {
  const {locale, segments} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const destination = publishedDestination(locale, segments, query);
  if (destination) redirect(destination);
  const page = resolvePage(locale, segments);
  const copy = publicCopy[locale];
  const active = sections.find((section) => section === (segments[0] === 'category' ? segments[1] : segments[0]));
  const path = `/${locale}/${segments.join('/')}`;
  return (
    <>
      <SiteHeader locale={locale} active={active} activeIsParent={page.kind === 'detail'} fixture={!isPublishedCatalogEnabled()}/>
      <main className="main" id="main" tabIndex={-1}>
        <Container className="public-container">
          <nav className="public-breadcrumb" aria-label={copy.labels.breadcrumb}>
            <a href={`/${locale}`}>{copy.labels.home}</a>
            {page.kind === 'detail' && <a href={`/${locale}/${page.entry.section}`}>{copy.sections[page.entry.section]}</a>}
            <span aria-current="page">{page.title}</span>
          </nav>
          <h1 className="public-title">{page.title}</h1>
          {page.kind === 'list' && <Listing entries={page.entries} locale={locale} copy={copy} path={path} query={query}/>}
          {page.kind === 'detail' && <Detail entry={page.entry} related={page.related} copy={copy} locale={locale}/>}
          {page.kind === 'info' && (
            <div className="public-prose">
              <p>{page.description}</p>
              {(page.info === 'contact' || page.info === 'corrections') && <a className="public-link" href={instagramUrl}>Instagram</a>}
            </div>
          )}
        </Container>
      </main>
      <SiteFooter locale={locale} fixture={!isPublishedCatalogEnabled()}/>
    </>
  );
}
