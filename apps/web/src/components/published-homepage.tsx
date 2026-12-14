import {ArrowRight, ArrowUpRight, BookOpen, BriefcaseBusiness, Calculator, CalendarDays, ClipboardList, Globe2, Landmark, Languages} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {editorialPresentation, SectionHeading} from '@gsp/ui';
import {publicCopy, type Locale} from '@/content/public';
import {catalogSectionPath, publishedPath, sectionForKind, type HomepageEdition, type PublishedCard as Entry} from '@/content/published-api';
import {NewPost} from './new-post';
import {publicationDate, PublishedCard} from './published-card';
import {CoverMedia} from './cover-media';

const readingSections = ['jobs', 'study', 'schemes', 'employees'] as const;
const resources = [
  ['jobs', BriefcaseBusiness], ['exams', CalendarDays], ['results', ClipboardList], ['study', BookOpen], ['gk', Globe2]
] as const;
const subjects = [
  {key: 'grammar', icon: Languages, gu: 'ગુજરાતી વ્યાકરણ', en: 'Gujarati grammar'},
  {key: 'math', icon: Calculator, gu: 'ગણિત', en: 'Mathematics'},
  {key: 'knowledge', icon: Globe2, gu: 'GK', en: 'GK'},
  {key: 'history', icon: Landmark, gu: 'રાષ્ટ્રીય ચળવળ', en: 'National movement'}
] as const;

function articlePath(locale: Locale, entry: Entry) {
  return publishedPath(locale, sectionForKind(entry.kind), entry.slug);
}

function FeaturedStory({entry, locale, now, readLabel, featureLabel}: {
  entry: Entry; locale: Locale; now: Date; readLabel: string; featureLabel: string;
}) {
  const section = sectionForKind(entry.kind);
  const cover = editorialPresentation(entry.details);
  const href = articlePath(locale, entry);
  const media = cover.image && cover.alt.trim() ? <CoverMedia src={cover.image} alt={cover.alt} caption={cover.caption}
    placement="feature" locale={locale} fit={cover.imageFit} href={href} priority/> : null;

  return <article className={`published-lead homepage-feature${media ? ' homepage-feature-with-cover' : ''}`} aria-labelledby="homepage-lead-title">
    {media}
    <div className="homepage-feature-copy">
      <p className="homepage-feature-label">{featureLabel}</p>
      <div className="story-kicker">
        <a className="eyebrow" href={catalogSectionPath(locale, section)}>{publicCopy[locale].sections[section]}</a>
        <time className="meta" dateTime={entry.publishedAt}>{publicationDate(locale).format(new Date(entry.publishedAt))}</time>
        <NewPost publishedAt={entry.publishedAt} locale={locale} now={now}/>
      </div>
      <h1 id="homepage-lead-title"><a href={href}>{entry.title}</a></h1>
      <p className="summary">{entry.summary}</p>
      <a className="homepage-read-link public-button" href={href} aria-describedby="homepage-lead-title">
        {readLabel} <ArrowUpRight size={17} aria-hidden="true"/>
      </a>
    </div>
  </article>;
}

function LatestUpdates({items, locale, now, title, allLabel}: {
  items: Entry[]; locale: Locale; now: Date; title: string; allLabel: string;
}) {
  return <section className="homepage-updates" aria-labelledby="homepage-updates-title">
    <div className="homepage-updates-heading">
      <h2 id="homepage-updates-title">{title}</h2>
      <a className="homepage-read-link public-link" href={publishedPath(locale)}>{allLabel} <ArrowRight size={16} aria-hidden="true"/></a>
    </div>
    <ul className="editorial-cards">
      {items.slice(0, 3).map(entry => <PublishedCard key={articlePath(locale, entry)} entry={entry} locale={locale} now={now} level={3} compact/>)}
    </ul>
  </section>;
}

function ResourceNavigation({locale, title}: {locale: Locale; title: string}) {
  return <nav className="homepage-resources" aria-labelledby="homepage-resources-title">
    <h2 id="homepage-resources-title">{title}</h2>
    <ul>{resources.map(([section, Icon]) =>
      <li key={section}><a href={catalogSectionPath(locale, section)}>
        <Icon size={19} aria-hidden="true"/><span>{publicCopy[locale].sections[section]}</span>
        <ArrowRight size={16} aria-hidden="true"/>
      </a></li>
    )}</ul>
  </nav>;
}

async function SubjectNavigation({locale}: {locale: Locale}) {
  const t = await getTranslations('home');
  return <nav className="homepage-subjects" aria-labelledby="homepage-subjects-title">
    <h2 id="homepage-subjects-title">{t('subjects')}</h2>
    <ul>{subjects.map(({key, icon: Icon, ...queries}) =>
      <li key={key}><a href={`${publishedPath(locale)}?${new URLSearchParams({q: queries[locale]})}`}>
        <Icon size={19} aria-hidden="true"/><span>{t(key)}</span><ArrowUpRight size={16} aria-hidden="true"/>
      </a></li>
    )}</ul>
  </nav>;
}

export async function PublishedHomepage({locale, edition: editionResult}: {
  locale: Locale; edition: HomepageEdition | null | Promise<HomepageEdition | null>;
}) {
  const [t, edition] = await Promise.all([getTranslations(), editionResult]);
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
        <FeaturedStory entry={lead} locale={locale} now={now} readLabel={t('home.readStory')} featureLabel={t('home.featureLabel')}/>
        <ResourceNavigation locale={locale} title={t('home.resources')}/>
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
    {!lead && <ResourceNavigation locale={locale} title={t('home.resources')}/>}
    <SubjectNavigation locale={locale}/>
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
