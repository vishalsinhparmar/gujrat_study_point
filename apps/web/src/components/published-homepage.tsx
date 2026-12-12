import {getTranslations} from 'next-intl/server';
import {EditorialImage, editorialPresentation, SectionHeading} from '@gsp/ui';
import {publicCopy, type Locale} from '@/content/public';
import {catalogSectionPath, getHomepageEdition, publishedPath, sectionForKind, type PublishedCard as Entry} from '@/content/published-api';
import {NewPost} from './new-post';
import {publicationDate, PublishedCard} from './published-card';

const readingSections = ['jobs', 'study', 'schemes', 'employees'] as const;
const resourceSections = ['jobs', 'exams', 'results', 'study', 'gk'] as const;

function articlePath(locale: Locale, entry: Entry) {
  return publishedPath(locale, sectionForKind(entry.kind), entry.slug);
}

function FeaturedStory({entry, locale, now, readLabel}: {
  entry: Entry; locale: Locale; now: Date; readLabel: string;
}) {
  const section = sectionForKind(entry.kind);
  const cover = editorialPresentation(entry.details);
  const href = articlePath(locale, entry);

  return <article className="published-lead homepage-feature" aria-labelledby="homepage-lead-title">
    <div className="homepage-feature-copy">
      <div className="story-kicker">
        <a className="eyebrow" href={catalogSectionPath(locale, section)}>{publicCopy[locale].sections[section]}</a>
        <NewPost publishedAt={entry.publishedAt} locale={locale} now={now}/>
      </div>
      <h1 id="homepage-lead-title"><a href={href}>{entry.title}</a></h1>
      <p className="summary">{entry.summary}</p>
      <div className="homepage-feature-meta">
        <time className="meta" dateTime={entry.publishedAt}>{publicationDate(locale).format(new Date(entry.publishedAt))}</time>
        <a className="homepage-read-link public-link" href={href} aria-describedby="homepage-lead-title">
          {readLabel} <span aria-hidden="true">→</span>
        </a>
      </div>
    </div>
    {cover.image && cover.alt.trim() && <EditorialImage src={cover.image} alt={cover.alt} caption={cover.caption} priority/>}
  </article>;
}

function LatestUpdates({items, locale, now, title, allLabel}: {
  items: Entry[]; locale: Locale; now: Date; title: string; allLabel: string;
}) {
  return <section className="homepage-updates" aria-labelledby="homepage-updates-title">
    <h2 id="homepage-updates-title">{title}</h2>
    <ul className="editorial-cards">
      {items.slice(0, 3).map(entry => <PublishedCard key={articlePath(locale, entry)} entry={entry} locale={locale} now={now} level={3} compact/>)}
    </ul>
    <a className="homepage-read-link public-link" href={publishedPath(locale)}>
      {allLabel} <span aria-hidden="true">→</span>
    </a>
  </section>;
}

function ResourceNavigation({locale, title}: {locale: Locale; title: string}) {
  return <nav className="homepage-resources" aria-labelledby="homepage-resources-title">
    <h2 id="homepage-resources-title">{title}</h2>
    <ul>{resourceSections.map(section =>
      <li key={section}><a href={catalogSectionPath(locale, section)}>
        {publicCopy[locale].sections[section]} <span aria-hidden="true">→</span>
      </a></li>
    )}</ul>
  </nav>;
}

export async function PublishedHomepage({locale}: {locale: Locale}) {
  const [t, edition] = await Promise.all([getTranslations(), getHomepageEdition(locale).catch(() => {
    console.error('Published homepage content is unavailable.');
    return null;
  })]);
  const copy = publicCopy[locale];
  const now = new Date();
  const lead = edition?.lead;
  const displayed = new Set([...(lead ? [articlePath(locale, lead)] : []),
    ...(edition?.latest.map(entry => articlePath(locale, entry)) ?? [])]);
  const remaining = edition?.latest.slice(3) ?? [];
  const readingGroups = readingSections.flatMap(section => {
    const items = edition?.sections[section].filter(entry => !displayed.has(articlePath(locale, entry))) ?? [];
    return items.length ? [{section, items}] : [];
  });

  return <div className="homepage-edition">
    {edition && lead ? (
      <div className={edition.latest.length ? 'homepage-front homepage-front-with-updates' : 'homepage-front'}>
        <FeaturedStory entry={lead} locale={locale} now={now} readLabel={t('home.readStory')}/>
        {!!edition.latest.length && <LatestUpdates items={edition.latest} locale={locale} now={now}
          title={t('home.latest')} allLabel={t('home.allUpdates')}/>}
      </div>
    ) : (
      <section className="published-lead homepage-feature homepage-feature-copy" aria-labelledby="homepage-lead-title">
        <h1 id="homepage-lead-title">{t('brand.name')}</h1>
        <p className="summary">{edition ? copy.labels.noPublishedContent : copy.labels.contentUnavailable}</p>
        {!edition && <a className="homepage-read-link public-link" href={`/${locale}`}>{t('home.retry')}</a>}
      </section>
    )}
    <ResourceNavigation locale={locale} title={t('home.resources')}/>
    {!!remaining.length && <section className="homepage-reading">
      <SectionHeading title={t('home.recentReading')} action={<a className="public-link homepage-read-link" href={publishedPath(locale)}>{t('home.allUpdates')}</a>}/>
      <ul className="editorial-cards">{remaining.map(entry =>
        <PublishedCard key={articlePath(locale, entry)} entry={entry} locale={locale} now={now}/>
      )}</ul>
    </section>}
    {!!readingGroups.length && <div className="homepage-reading-groups">
      {readingGroups.map(({section, items}) => <section key={section}>
        <SectionHeading title={copy.sections[section]}
          action={<a className="public-link homepage-read-link" href={catalogSectionPath(locale, section)}>{t('actions.all')}</a>}/>
        <ul className="editorial-cards">{items.map(entry =>
          <PublishedCard key={articlePath(locale, entry)} entry={entry} locale={locale} now={now} level={3} compact/>
        )}</ul>
      </section>)}
    </div>}
  </div>;
}
