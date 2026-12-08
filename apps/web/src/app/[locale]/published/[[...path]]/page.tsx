import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {hasLocale} from 'next-intl';
import {setRequestLocale} from 'next-intl/server';
import {Container, StatusBadge} from '@gsp/ui';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {SharePage} from '@/components/share-page';
import {JsonLd} from '@/components/json-ld';
import {NewPost} from '@/components/new-post';
import {routing} from '@/i18n/routing';
import {publicCopy, sections, type Locale, type Section} from '@/content/public';
import {catalogSectionPath, getPublished, isPublishedCatalogEnabled, kinds, listPublished, publishedPath, sectionForKind} from '@/content/published-api';
import {canIndex, pageRobots, shareMetadata, siteOrigin} from '@/content/seo';

type Query = Record<string, string | string[] | undefined>;
type Props = {
  params: Promise<{locale: string; path?: string[]}>;
  searchParams: Promise<Query>;
};

async function resolve(params: Props['params'], query: Query) {
  const {locale, path} = await params;
  if (!hasLocale(routing.locales, locale) || !isPublishedCatalogEnabled()) notFound();
  const copy = publicCopy[locale];
  if (!path?.length) {
    const section = sections.find((value) => value === query.category);
    return {kind: 'list', locale, copy, section, title: section ? copy.sections[section] : copy.labels.published} as const;
  }

  const section = sections.find((value) => value === path[0]);
  const slug = path[1];
  if (path.length !== 2 || !section || !slug || slug.length > 160 || !/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(slug)) notFound();
  const detail = await getPublished(locale, section, slug);
  if (!detail) notFound();
  const languages = Object.fromEntries(detail.translations.map((item) =>
    [item.locale, publishedPath(item.locale, section, item.slug)]
  ));
  return {kind: 'detail', locale, copy, title: detail.title, detail, slug, section, languages} as const;
}

export async function generateMetadata({params, searchParams}: Props): Promise<Metadata> {
  const query = await searchParams;
  const page = await resolve(params, query);
  if (page.kind === 'detail') {
    const {detail, locale, section, slug, languages} = page;
    const canonical = publishedPath(locale, section, slug);
    const title = detail.seoTitle || detail.title;
    const description = detail.seoDescription || detail.summary;
    return {
      title,
      description,
      robots: pageRobots(detail.recruitment?.status !== 'expired'),
      alternates: {canonical, languages},
      ...shareMetadata(canonical, title, description, locale)
    };
  }
  const filtered = ['q', 'category', 'tag', 'topic', 'page'].some((key) => Boolean(query[key]));
  return {
    title: page.title,
    robots: pageRobots(!filtered),
    alternates: {
      canonical: publishedPath(page.locale),
      ...(filtered ? {} : {languages: {gu: publishedPath('gu'), en: publishedPath('en')}})
    }
  };
}

function taxonomySlug(value: string | string[] | undefined) {
  return typeof value === 'string' && value.length <= 160 && /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(value)
    ? value : '';
}

function officialUrl(value?: string | null) {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
}

async function Catalog({locale, query, section}: {locale: Locale; query: Query; section?: Section}) {
  const copy = publicCopy[locale];
  const {labels} = copy;
  const path = publishedPath(locale);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const tag = taxonomySlug(query.tag);
  const topic = taxonomySlug(query.topic);
  const page = typeof query.page === 'string' && /^\d+$/.test(query.page)
    ? Math.max(1, Math.min(Number(query.page), 1000)) : 1;
  const apiQuery = new URLSearchParams({page: String(page), limit: '12'});
  if (q) apiQuery.set('q', q);
  if (section) apiQuery.set('kind', kinds[section]);
  if (tag) apiQuery.set('tag', tag);
  if (topic) apiQuery.set('category', topic);
  const results = await listPublished(locale, apiQuery);
  if (!results) notFound();

  function pageLink(next: number) {
    const params = new URLSearchParams({page: String(next)});
    if (section) params.set('category', section);
    if (q) params.set('q', q);
    if (tag) params.set('tag', tag);
    if (topic) params.set('topic', topic);
    return `${path}?${params}`;
  }

  const {limit, total} = results.pagination;
  return (
    <>
      <form action={path} className="public-filters">
        {tag && <input type="hidden" name="tag" value={tag}/>}
        {topic && <input type="hidden" name="topic" value={topic}/>}
        <label>{labels.search}<input name="q" type="search" defaultValue={q} maxLength={120}/></label>
        <label>{labels.category}
          <select name="category" defaultValue={section ?? ''}>
            <option value="">{labels.all}</option>
            {sections.map((key) => <option value={key} key={key}>{copy.sections[key]}</option>)}
          </select>
        </label>
        <button type="submit" className="public-button">{labels.filter}</button>
        {(q || section || tag || topic) && <a className="public-link" href={path}>{labels.clear}</a>}
      </form>
      {results.data.length ? (
        <ul className="public-list">
          {results.data.map((entry) => {
            const section = sectionForKind(entry.kind);
            return <li key={`${entry.kind}/${entry.slug}`}>
              <p className="eyebrow">{copy.sections[section]}</p>
              <NewPost publishedAt={entry.publishedAt} locale={locale} now={new Date()}/>
              <h2><a href={publishedPath(locale, section, entry.slug)}>{entry.title}</a></h2>
              <p>{entry.summary}</p>
            </li>;
          })}
        </ul>
      ) : <p className="public-empty">{labels.empty}</p>}
      {(page > 1 || page * limit < total) && (
        <nav className="public-pagination" aria-label={labels.pages}>
          {page > 1 && <a href={pageLink(page - 1)} rel="prev">{labels.previous}</a>}
          {page < 1000 && page * limit < total && <a href={pageLink(page + 1)} rel="next">{labels.next}</a>}
        </nav>
      )}
    </>
  );
}

export default async function PublishedPage({params, searchParams}: Props) {
  const query = await searchParams;
  const page = await resolve(params, query);
  setRequestLocale(page.locale);
  const {locale, copy, title} = page;
  const {labels} = copy;
  const detail = page.kind === 'detail' ? page.detail : undefined;
  const notification = officialUrl(detail?.recruitment?.notificationUrl);
  const application = detail?.recruitment?.status === 'open' ? officialUrl(detail.recruitment.applicationUrl) : undefined;
  const sources = detail?.sources.flatMap((source) => {
    const href = officialUrl(source.url);
    return href ? [{...source, href, host: new URL(href).hostname}] : [];
  }) ?? [];
  const origin = siteOrigin();
  const structured = origin && canIndex() && page.kind === 'detail' && detail?.recruitment?.status !== 'expired';
  const translatedPaths = page.kind === 'detail'
    ? {gu: page.languages.gu ?? publishedPath('gu'), en: page.languages.en ?? publishedPath('en')}
    : undefined;
  const date = new Intl.DateTimeFormat(locale === 'gu' ? 'gu-IN' : 'en-IN', {dateStyle: 'medium', timeZone: 'Asia/Kolkata'});
  const number = new Intl.NumberFormat(locale === 'gu' ? 'gu-IN-u-nu-gujr' : 'en-IN');
  return (
    <>
      <SiteHeader locale={locale} active={page.section} activeIsParent={page.kind === 'detail'} fixture={false} translatedPaths={translatedPaths}/>
      {structured && <JsonLd data={{
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {name: labels.home, path: `/${locale}`},
              {name: copy.sections[page.section], path: catalogSectionPath(locale, page.section)},
              {name: title, path: publishedPath(locale, page.section, page.slug)}
            ].map(({name, path}, index) => ({
              '@type': 'ListItem', position: index + 1, name, item: new URL(path, origin).href
            }))
          },
          ...(page.section === 'articles' ? [{
            '@type': 'Article',
            headline: page.detail.title,
            description: page.detail.summary,
            datePublished: page.detail.publishedAt,
            inLanguage: locale,
            mainEntityOfPage: new URL(publishedPath(locale, page.section, page.slug), origin).href,
            publisher: {'@id': new URL('/#organization', origin).href}
          }] : [])
        ]
      }}/>}
      <main className="main" id="main" tabIndex={-1}>
        <Container className="public-container">
          <nav className="public-breadcrumb" aria-label={labels.breadcrumb}>
            <a href={`/${locale}`}>{labels.home}</a>
            {page.kind === 'detail' && <a href={catalogSectionPath(locale, page.section)}>{copy.sections[page.section]}</a>}
            <span aria-current="page">{title}</span>
          </nav>
          {detail && <NewPost publishedAt={detail.publishedAt} locale={locale} now={new Date()}/>}
          <h1 className="public-title">{title}</h1>
          {detail ? (
            <article className="public-detail">
              <p className="summary">{detail.summary}</p>
              <p className="meta">{labels.publishedOn} <time dateTime={detail.publishedAt}>{date.format(new Date(detail.publishedAt))}</time></p>
              {detail.translations.length < 2 && <p className="public-empty">{labels.missingTranslation}</p>}
              {detail.recruitment && <dl className="detail-facts">
                {detail.recruitment.vacancies !== null && <div><dt>{labels.vacancies}</dt><dd>{number.format(detail.recruitment.vacancies)}</dd></div>}
                {detail.recruitment.deadline && <div><dt>{labels.deadline}</dt><dd><time dateTime={detail.recruitment.deadline}>{date.format(new Date(detail.recruitment.deadline))}</time></dd></div>}
                <div><dt>{labels.status}</dt><dd><StatusBadge tone={detail.recruitment.status === 'open' ? 'open' : 'neutral'}>{labels.recruitmentStatus[detail.recruitment.status]}</StatusBadge></dd></div>
              </dl>}
              {(notification || application) && <ul className="public-tags">
                {notification && <li><a href={notification}>{labels.officialNotice}</a></li>}
                {application && <li><a href={application}>{labels.officialApplication}</a></li>}
              </ul>}
              <div className="public-prose">{detail.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
              {!!detail.categories.length && <ul aria-label={labels.category} className="public-tags">
                {detail.categories.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({topic: slug})}`}>{name}</a></li>)}
              </ul>}
              {!!detail.tags.length && <ul aria-label={labels.tag} className="public-tags">
                {detail.tags.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({tag: slug})}`}>{name}</a></li>)}
              </ul>}
              {sources.length > 0 && <section className="public-related">
                <h2>{labels.sources}</h2>
                <ul className="source-links">{sources.map((source, index) => <li key={source.url}>
                  <a href={source.href} className="source-link"><span>{locale === 'gu' ? 'સત્તાવાર સંદર્ભ' : 'Official source'} {number.format(index + 1)}</span>
                    <bdi>{source.host}</bdi></a>
                  <p className="meta">{labels.verifiedOn} <time dateTime={source.verifiedAt}>{date.format(new Date(source.verifiedAt))}</time></p>
                </li>)}</ul>
              </section>}
              <SharePage label={labels.share} copied={labels.copied} failed={labels.copyError}/>
            </article>
          ) : <Catalog locale={locale} query={query} section={page.section}/>}
        </Container>
      </main>
      <SiteFooter locale={locale} fixture={false}/>
    </>
  );
}
