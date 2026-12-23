import type {Metadata} from 'next';
import {Suspense} from 'react';
import {notFound} from 'next/navigation';
import {hasLocale} from 'next-intl';
import {setRequestLocale} from 'next-intl/server';
import {BrandMark, Container, EditorialBody, EditorialOutline, editorialPresentation, readingMinutes, StatusBadge} from '@gsp/ui';
import {CoverMedia} from '@/components/cover-media';
import {SiteHeader} from '@/components/site-header';
import {SharePage} from '@/components/share-page';
import {SiteFooter} from '@/components/site-footer';
import {ArticleActions, ArticleProgress} from '@/components/article-actions';
import {ArticleEngagement} from '@/components/article-engagement';
import {JsonLd} from '@/components/json-ld';
import {NewPost} from '@/components/new-post';
import {publicationDate, PublishedCard} from '@/components/published-card';
import {publishedEditorial, PublishedFacts} from '@/components/published-facts';
import {routing} from '@/i18n/routing';
import {publicCopy, sections, type Locale, type Section} from '@/content/public';
import {articleNavigation, articlePdfInfo, catalogSectionPath, getPublished, isPublishedCatalogEnabled, kinds, listPublished, publishedPath} from '@/content/published-api';
import {canIndex, pageRobots, shareMetadata, siteOrigin} from '@/content/seo';
import {ContentSkeleton} from '@/components/content-skeleton';
import {quizCatalog, quizzesEnabled} from '@/content/quiz-api';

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
    const title = detail.seoTitle?.trim() || detail.title;
    const description = detail.seoDescription?.trim() || detail.summary;
    const cover = editorialPresentation(detail.details);
    const share = shareMetadata(canonical, title, description, locale, cover.image && cover.alt
      ? {url: cover.image, alt: cover.alt} : undefined);
    return {
      title,
      description,
      robots: pageRobots(detail.recruitment?.status !== 'expired'),
      alternates: {canonical, languages},
      ...share,
      ...(share.openGraph && {openGraph: {...share.openGraph, type: 'article',
        publishedTime: detail.publishedAt, modifiedTime: detail.updatedAt}})
    };
  }
  const filtered = ['q', 'category', 'tag', 'topic', 'page'].some((key) => Boolean(query[key]));
  const canonical = publishedPath(page.locale);
  const description = page.locale === 'gu'
    ? 'ગુજરાતી સ્ટડી પોઇન્ટ પર ભરતી, પરીક્ષા, અભ્યાસ સામગ્રી અને સરકારી યોજનાઓની પ્રકાશિત માહિતી શોધો.'
    : 'Browse Gujarati Study Point’s published guides, recruitment notices, exam updates, study materials, and government schemes.';
  return {
    title: page.title,
    description,
    robots: pageRobots(!filtered),
    alternates: {
      canonical,
      ...(filtered ? {} : {languages: {gu: publishedPath('gu'), en: publishedPath('en')}})
    },
    ...(!filtered && shareMetadata(canonical, page.title, description, page.locale))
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
  const results = await listPublished(locale, apiQuery).catch(() => null);
  if (!results) return <div className="public-empty">
    <p>{labels.contentUnavailable}</p>
    <a href={pageLink(page)} className="public-link">{locale === 'gu' ? 'ફરી પ્રયાસ કરો' : 'Try again'}</a>
  </div>;

  function pageLink(next: number) {
    const params = new URLSearchParams({page: String(next)});
    if (section) params.set('category', section);
    if (q) params.set('q', q);
    if (tag) params.set('tag', tag);
    if (topic) params.set('topic', topic);
    return `${path}?${params}`;
  }

  const {limit, total} = results.pagination;
  const now = new Date();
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
          {results.data.map((entry) => <PublishedCard key={`${entry.kind}/${entry.slug}`} entry={entry} locale={locale} now={now}/>)}
        </ul>
      ) : <div className="public-empty"><p>{labels.empty}</p>
        {q && <a className="public-link" href={path}>{labels.clear}</a>}
      </div>}
      {(page > 1 || page * limit < total) && (
        <nav className="public-pagination" aria-label={labels.pages}>
          {page > 1 && <a href={pageLink(page - 1)} rel="prev">{labels.previous}</a>}
          {page < 1000 && page * limit < total && <a href={pageLink(page + 1)} rel="next">{labels.next}</a>}
        </nav>
      )}
    </>
  );
}

async function RelatedReading({locale, query, slug, section, now}: {
  locale: Locale; query: URLSearchParams; slug: string; section: Section; now: Date;
}) {
  const navigation = await articleNavigation(locale, section, slug).catch(() => null);
  const related = navigation?.related.length ? navigation.related : (await listPublished(locale, query).catch(() => null))?.data
    .filter((item) => item.slug !== slug || item.kind !== kinds[section]).slice(0, 3) ?? [];
  const gu = locale === 'gu';
  if (!related.length && !navigation?.previous && !navigation?.next) return null;
  return <section className="public-related no-article-print">
    {!!related.length && <><h2>{gu ? 'સંબંધિત વાંચન' : 'Related reading'}</h2>
    <ul className="editorial-cards">{related.map((entry) =>
      <PublishedCard key={`${entry.kind}/${entry.slug}`} entry={entry} locale={locale} now={now} level={3} compact/>
    )}</ul></>}
    {(navigation?.previous || navigation?.next) && <nav className="article-neighbors" aria-label={gu ? 'અન્ય લેખો' : 'Other articles'}>
      {navigation.previous && <a href={publishedPath(locale, section, navigation.previous.slug)} rel="prev">
        <strong>{gu ? 'પાછલો લેખ' : 'Previous article'}</strong>{navigation.previous.title}
      </a>}
      {navigation.next && <a href={publishedPath(locale, section, navigation.next.slug)} rel="next">
        <strong>{gu ? 'આગળનો લેખ' : 'Next article'}</strong>{navigation.next.title}
      </a>}
    </nav>}
  </section>;
}

async function ArticleExtras({locale, section, slug}: {locale: Locale; section: Section; slug: string}) {
  const pdf = await articlePdfInfo(locale, section, slug);
  return <div className="article-extras" data-article-pdf-revision={pdf?.revision}>
    <ArticleEngagement locale={locale} endpoint={`/api/articles/${locale}/${kinds[section]}/${encodeURIComponent(slug)}`}
      download={!!pdf?.current} enabled={(process.env.GSP_INTERACTION_SECRET?.length ?? 0) >= 32}/>
    {pdf && <p className="article-print-revision">{locale === 'gu' ? 'PDF આવૃત્તિ' : 'PDF revision'} · {pdf.revision.slice(0, 12)}</p>}
  </div>;
}

async function LinkedQuizzes({locale, id}: {locale: Locale; id: string}) {
  if (!quizzesEnabled()) return null;
  const linked = await quizCatalog(locale, new URLSearchParams({article: id}));
  if (!linked?.quizzes.length) return null;
  return <section className="public-related no-article-print">
    <h2>{locale === 'gu' ? 'આ લેખની ક્વિઝ' : 'Practice quizzes for this article'}</h2>
    <ul>{linked.quizzes.map(quiz => <li key={quiz.slug}><a href={`/${locale}/quiz/${quiz.slug}`}>{quiz.title}</a></li>)}</ul>
  </section>;
}

async function LegacyRelatedReading({locale, query, slug, kind, now}: {
  locale: Locale; query: URLSearchParams; slug: string; kind: string; now: Date;
}) {
  const related = (await listPublished(locale, query).catch(() => null))?.data
    .filter((item) => item.slug !== slug || item.kind !== kind).slice(0, 3) ?? [];
  if (!related.length) return null;
  return <section className="public-related">
    <h2>{locale === 'gu' ? 'સંબંધિત વાંચન' : 'Related reading'}</h2>
    <ul className="editorial-cards">{related.map((entry) =>
      <PublishedCard key={`${entry.kind}/${entry.slug}`} entry={entry} locale={locale} now={now} level={3} compact/>
    )}</ul>
  </section>;
}

export default async function PublishedPage({params, searchParams}: Props) {
  const query = await searchParams;
  const page = await resolve(params, query);
  setRequestLocale(page.locale);
  const {locale, copy, title} = page;
  const {labels} = copy;
  const detail = page.kind === 'detail' ? page.detail : undefined;
  const presentation = editorialPresentation(detail?.details);
  const editorial = publishedEditorial(detail?.details);
  const byline = presentation.byline || (typeof editorial.byline === 'string' ? editorial.byline : '');
  const minutes = detail ? readingMinutes(detail.paragraphs) : undefined;
  const date = publicationDate(locale);
  const now = new Date();
  const gu = locale === 'gu';
  const publishedDate = detail?.publishedAt ? date.format(new Date(detail.publishedAt)) : '';
  const updatedDate = detail?.updatedAt && Date.parse(detail.updatedAt) > Date.parse(detail.publishedAt)
    ? date.format(new Date(detail.updatedAt)) : '';
  const relatedQuery = detail ? new URLSearchParams({limit: '5',
    ...(detail.categories[0] ? {category: detail.categories[0].slug} :
      detail.tags[0] ? {tag: detail.tags[0].slug} : {kind: detail.kind})}) : null;
  const notification = officialUrl(detail?.recruitment?.notificationUrl);
  const application = detail?.recruitment?.status === 'open' ? officialUrl(detail.recruitment.applicationUrl) : undefined;
  const sources = detail?.sources.flatMap((source) => {
    const href = officialUrl(source.url);
    return href ? [{...source, href, host: new URL(href).hostname}] : [];
  }) ?? [];
  const origin = siteOrigin();
  const enhanced = detail?.experienceVersion === 2;
  const articlePath = page.kind === 'detail' ? publishedPath(locale, page.section, page.slug) : '';
  const articleUrl = origin && articlePath ? new URL(articlePath, origin).href : undefined;
  const structured = origin && canIndex() && page.kind === 'detail' && detail?.recruitment?.status !== 'expired';
  const translatedPaths = page.kind === 'detail'
    ? {gu: page.languages.gu ?? publishedPath('gu'), en: page.languages.en ?? publishedPath('en')}
    : undefined;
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
            ...(updatedDate ? {dateModified: page.detail.updatedAt} : {}),
            inLanguage: locale,
            mainEntityOfPage: new URL(publishedPath(locale, page.section, page.slug), origin).href,
            publisher: {'@id': new URL('/#organization', origin).href}
          }] : [])
        ]
      }}/>}
      <main className="main" id="main" tabIndex={-1}>
        <Container className={enhanced ? 'public-container article-container' : 'public-container'}>
          <nav className={enhanced ? "public-breadcrumb no-article-print" : "public-breadcrumb"} aria-label={labels.breadcrumb}>
            <a href={`/${locale}`}>{labels.home}</a>
            {page.kind === 'detail' && <a href={catalogSectionPath(locale, page.section)}>{copy.sections[page.section]}</a>}
            <span aria-current="page">{title}</span>
          </nav>
          {detail && page.section && <div className={enhanced ? "story-kicker no-article-print" : "story-kicker"}>
            <a className="eyebrow" href={catalogSectionPath(locale, page.section)}>{copy.sections[page.section]}</a>
            <NewPost publishedAt={detail.publishedAt} locale={locale} now={now}/>
          </div>}
          {enhanced && detail && page.kind === 'detail' ? (
            <div className="article-layout">
            <article className="public-detail print-article">
              <header className="article-intro">
                <div className="article-print-brand"><BrandMark/><div><strong>{gu ? 'ગુજરાતી સ્ટડી પોઇન્ટ' : 'Gujarati Study Point'}</strong>
                  <span>{articleUrl ? <a href={articleUrl}>{new URL(articleUrl).hostname}</a> : 'gujratistudypoint.in'}</span></div></div>
                <h1 className="public-title">{title}</h1>
                <p className="summary">{detail.summary}</p>
                <ul className="article-metadata meta">
                  {byline && <li>{byline}</li>}
                  <li>{labels.publishedOn} <time dateTime={detail.publishedAt}>{publishedDate}</time></li>
                  {updatedDate && updatedDate !== publishedDate && <li className="no-article-print">{gu ? 'અપડેટ' : 'Updated'} <time dateTime={detail.updatedAt}>{updatedDate}</time></li>}
                  {minutes && <li>{number.format(minutes)} {gu ? 'મિનિટનું વાંચન' : 'min read'}</li>}
                </ul>
                <Suspense fallback={null}><ArticleExtras locale={locale} section={page.section} slug={page.slug}/></Suspense>
                <ArticleActions locale={locale} title={title} path={articlePath} canonical={articleUrl} autoPrint={query.print === '1'}/>
              </header>
              {presentation.markdown && <div className="article-mobile-outline no-article-print">
                <EditorialOutline paragraphs={detail.paragraphs} label={gu ? 'આ લેખમાં' : 'In this article'}/>
              </div>}
              {presentation.image && presentation.alt.trim() && <CoverMedia src={presentation.image} alt={presentation.alt}
                caption={presentation.caption} placement="article" locale={locale} fit={presentation.imageFit}/>}
              {detail.translations.length < 2 && <p className="public-empty">{labels.missingTranslation}</p>}
              {detail.recruitment && <dl className="detail-facts">
                {detail.recruitment.vacancies !== null && <div><dt>{labels.vacancies}</dt><dd>{number.format(detail.recruitment.vacancies)}</dd></div>}
                {detail.recruitment.deadline && <div><dt>{labels.deadline}</dt><dd><time dateTime={detail.recruitment.deadline}>{date.format(new Date(detail.recruitment.deadline))}</time></dd></div>}
                <div><dt>{labels.status}</dt><dd><StatusBadge tone={detail.recruitment.status === 'open' ? 'open' : 'neutral'}>{labels.recruitmentStatus[detail.recruitment.status]}</StatusBadge></dd></div>
              </dl>}
              {detail.exam?.examAt && <dl className="detail-facts"><div><dt>{gu ? 'પરીક્ષાની તારીખ' : 'Exam date'}</dt><dd><time dateTime={detail.exam.examAt}>{date.format(new Date(detail.exam.examAt))}</time></dd></div></dl>}
              <PublishedFacts details={detail.details} locale={locale}/>
              {(notification || application) && <ul className="public-tags">
                {notification && <li><a href={notification} rel="noopener noreferrer">{labels.officialNotice}</a></li>}
                {application && <li><a href={application} rel="noopener noreferrer">{labels.officialApplication}</a></li>}
              </ul>}
              <EditorialBody paragraphs={detail.paragraphs} markdown={presentation.markdown}
                tableLabel={gu ? 'સ્ક્રોલ કરી શકાય તેવું કોષ્ટક' : 'Scrollable table'}/>
              {detail.document?.id && <section className="public-related">
                <h2>{gu ? 'જોડાણ' : 'Attachment'}</h2>
                {detail.document.mimeType.startsWith('image/') ? (
                  // The same-origin media route checks publication before serving the original image.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/${locale}/media/${detail.document.id}`} alt={gu ? 'આ લેખ સાથે જોડાયેલ ફોટો' : 'Photo attached to this article'}
                    className="public-attachment-image" loading="lazy" decoding="async"/>
                ) : detail.document.mimeType === 'application/pdf' && (
                  <a href={`/${locale}/media/${detail.document.id}`}>{gu ? 'PDF ડાઉનલોડ કરો' : 'Download PDF'}</a>
                )}
              </section>}
              {!!detail.categories.length && <ul aria-label={labels.category} className="public-tags no-article-print">
                {detail.categories.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({topic: slug})}`}>{name}</a></li>)}
              </ul>}
              {!!detail.tags.length && <ul aria-label={labels.tag} className="public-tags no-article-print">
                {detail.tags.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({tag: slug})}`}>{name}</a></li>)}
              </ul>}
              {sources.length > 0 && <section className="public-related">
                <h2>{labels.sources}</h2>
                <ul className="source-links">{sources.map((source, index) => <li key={source.url}>
                  <a href={source.href} rel="noopener noreferrer" className="source-link"><span>{
                    typeof presentation.sourceTitles[source.url] === 'string' ? String(presentation.sourceTitles[source.url]) :
                      source.href === notification ? labels.officialNotice : source.href === application ? labels.officialApplication :
                        `${gu ? 'સત્તાવાર સંદર્ભ' : 'Official source'} ${number.format(index + 1)}`
                  }</span>
                    <bdi>{source.host}</bdi></a>
                  <p className="meta">{labels.verifiedOn} <time dateTime={source.verifiedAt}>{date.format(new Date(source.verifiedAt))}</time></p>
                </li>)}</ul>
              </section>}
              {detail.contentId && <Suspense fallback={null}><LinkedQuizzes locale={locale} id={detail.contentId}/></Suspense>}
              <ArticleProgress locale={locale}/>
            </article>
            <aside className="article-sidebar no-article-print">
              {presentation.markdown && <div className="article-desktop-outline">
                <EditorialOutline paragraphs={detail.paragraphs} label={gu ? 'આ લેખમાં' : 'In this article'}/>
              </div>}
              {relatedQuery && <Suspense fallback={<ContentSkeleton locale={locale} variant="related"/>}>
                <RelatedReading locale={locale} query={relatedQuery} slug={detail.slug} section={page.section} now={now}/>
              </Suspense>}
            </aside>
            </div>
          ) : <>
          <h1 className="public-title">{title}</h1>
          {detail ? (
            <article className="public-detail">
              <header className="article-intro">
                <p className="summary">{detail.summary}</p>
                <ul className="article-metadata meta">
                  {byline && <li>{byline}</li>}
                  <li>{labels.publishedOn} <time dateTime={detail.publishedAt}>{publishedDate}</time></li>
                  {updatedDate && updatedDate !== publishedDate && <li>{gu ? 'અપડેટ' : 'Updated'} <time dateTime={detail.updatedAt}>{updatedDate}</time></li>}
                  {minutes && <li>{number.format(minutes)} {gu ? 'મિનિટનું વાંચન' : 'min read'}</li>}
                </ul>
              </header>
              {presentation.image && presentation.alt.trim() && <CoverMedia src={presentation.image} alt={presentation.alt}
                caption={presentation.caption} placement="article" locale={locale} fit={presentation.imageFit}/>}
              {detail.translations.length < 2 && <p className="public-empty">{labels.missingTranslation}</p>}
              {detail.recruitment && <dl className="detail-facts">
                {detail.recruitment.vacancies !== null && <div><dt>{labels.vacancies}</dt><dd>{number.format(detail.recruitment.vacancies)}</dd></div>}
                {detail.recruitment.deadline && <div><dt>{labels.deadline}</dt><dd><time dateTime={detail.recruitment.deadline}>{date.format(new Date(detail.recruitment.deadline))}</time></dd></div>}
                <div><dt>{labels.status}</dt><dd><StatusBadge tone={detail.recruitment.status === 'open' ? 'open' : 'neutral'}>{labels.recruitmentStatus[detail.recruitment.status]}</StatusBadge></dd></div>
              </dl>}
              {detail.exam?.examAt && <dl className="detail-facts"><div><dt>{gu ? 'પરીક્ષાની તારીખ' : 'Exam date'}</dt><dd><time dateTime={detail.exam.examAt}>{date.format(new Date(detail.exam.examAt))}</time></dd></div></dl>}
              <PublishedFacts details={detail.details} locale={locale}/>
              {(notification || application) && <ul className="public-tags">
                {notification && <li><a href={notification} rel="noopener noreferrer">{labels.officialNotice}</a></li>}
                {application && <li><a href={application} rel="noopener noreferrer">{labels.officialApplication}</a></li>}
              </ul>}
              <EditorialBody paragraphs={detail.paragraphs} markdown={presentation.markdown}
                tocLabel={gu ? 'આ લેખમાં' : 'In this article'} tableLabel={gu ? 'સ્ક્રોલ કરી શકાય તેવું કોષ્ટક' : 'Scrollable table'}/>
              {detail.document?.id && <section className="public-related">
                <h2>{gu ? 'જોડાણ' : 'Attachment'}</h2>
                {detail.document.mimeType.startsWith('image/') ? (
                  // The same-origin media route checks publication before serving the original image.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/${locale}/media/${detail.document.id}`} alt={gu ? 'આ લેખ સાથે જોડાયેલ ફોટો' : 'Photo attached to this article'}
                    className="public-attachment-image" loading="lazy" decoding="async"/>
                ) : detail.document.mimeType === 'application/pdf' && (
                  <a href={`/${locale}/media/${detail.document.id}`}>{gu ? 'PDF ડાઉનલોડ કરો' : 'Download PDF'}</a>
                )}
              </section>}
              {!!detail.categories.length && <ul aria-label={labels.category} className="public-tags">
                {detail.categories.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({topic: slug})}`}>{name}</a></li>)}
              </ul>}
              {!!detail.tags.length && <ul aria-label={labels.tag} className="public-tags">
                {detail.tags.map(({name, slug}) => <li key={slug}><a href={`${publishedPath(locale)}?${new URLSearchParams({tag: slug})}`}>{name}</a></li>)}
              </ul>}
              {sources.length > 0 && <section className="public-related">
                <h2>{labels.sources}</h2>
                <ul className="source-links">{sources.map((source, index) => <li key={source.url}>
                  <a href={source.href} rel="noopener noreferrer" className="source-link"><span>{
                    typeof presentation.sourceTitles[source.url] === 'string' ? String(presentation.sourceTitles[source.url]) :
                      source.href === notification ? labels.officialNotice : source.href === application ? labels.officialApplication :
                        `${gu ? 'સત્તાવાર સંદર્ભ' : 'Official source'} ${number.format(index + 1)}`
                  }</span>
                    <bdi>{source.host}</bdi></a>
                  <p className="meta">{labels.verifiedOn} <time dateTime={source.verifiedAt}>{date.format(new Date(source.verifiedAt))}</time></p>
                </li>)}</ul>
              </section>}
              <SharePage label={labels.share} copied={labels.copied} failed={labels.copyError}/>
              {relatedQuery && <Suspense fallback={<ContentSkeleton locale={locale} variant="related"/>}>
                <LegacyRelatedReading locale={locale} query={relatedQuery} slug={detail.slug} kind={detail.kind} now={now}/>
              </Suspense>}
            </article>
          ) : <Suspense fallback={<ContentSkeleton locale={locale}/>}>
            <Catalog locale={locale} query={query} section={page.section}/>
          </Suspense>}
          </>}
        </Container>
      </main>
      <SiteFooter locale={locale} fixture={false}/>
    </>
  );
}
