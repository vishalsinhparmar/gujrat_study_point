import {getTranslations} from 'next-intl/server';
import {Container, EditorialImage, editorialPresentation, SectionHeading} from '@gsp/ui';
import {publicCopy, type Locale} from '@/content/public';
import {catalogSectionPath, publishedPath, sectionForKind, type HomepageEdition} from '@/content/published-api';
import {SiteHeader} from './site-header';
import {SiteFooter} from './site-footer';
import {NewPost} from './new-post';
import {publicationDate, PublishedCard} from './published-card';

const sections = ['jobs', 'study', 'schemes', 'employees'] as const;

export async function PublishedHomepage({locale, edition}: {locale: Locale; edition: HomepageEdition | null}) {
  const t = await getTranslations();
  const copy = publicCopy[locale];
  const date = publicationDate(locale);
  const href = (item: NonNullable<HomepageEdition['lead']>) => publishedPath(locale, sectionForKind(item.kind), item.slug);
  const lead = edition?.lead;
  const cover = editorialPresentation(lead?.details);
  const now = new Date();

  return (
    <>
      <SiteHeader locale={locale} active="home" fixture={false}/>
      <main className="main" id="main" tabIndex={-1}><Container>
        {edition && lead ? (
          <div className="editorial-grid">
            <article className="published-lead">
              <a className="eyebrow" href={catalogSectionPath(locale, sectionForKind(lead.kind))}>{copy.sections[sectionForKind(lead.kind)]}</a>
              <NewPost publishedAt={lead.publishedAt} locale={locale} now={now}/>
              <h1><a href={href(lead)}>{lead.title}</a></h1>
              <p className="summary">{lead.summary}</p>
              <time className="meta" dateTime={lead.publishedAt}>{date.format(new Date(lead.publishedAt))}</time>
              {cover.image && <EditorialImage src={cover.image} alt={cover.alt} caption={cover.caption}/>}
            </article>
            {!!edition.latest.length && <aside className="side-updates">
              <h2>{t('home.latest')}</h2>
              <ul className="editorial-cards">{edition.latest.map((item) =>
                <PublishedCard key={href(item)} entry={item} locale={locale} now={now} level={3} compact/>
              )}</ul>
            </aside>}
          </div>
        ) : (
          <div className="published-lead">
            <h1>{t('brand.name')}</h1>
            <p className="summary">{edition ? copy.labels.noPublishedContent : copy.labels.contentUnavailable}</p>
          </div>
        )}
        {edition && (
          <div className="two-column">
            {sections.filter((section) => edition.sections[section].length > 0).map((section) => (
              <section className="content-section" key={section}>
                <SectionHeading title={copy.sections[section]} action={<a className="public-link" href={catalogSectionPath(locale, section)}>{t('actions.all')}</a>}/>
                <ul className="editorial-cards">
                  {edition.sections[section].map((item) => (
                    <PublishedCard key={href(item)} entry={item} locale={locale} now={now} level={3}/>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <p className="public-related"><a className="public-link" href={publishedPath(locale)}>{copy.labels.published}</a></p>
      </Container></main>
      <SiteFooter locale={locale} fixture={false}/>
    </>
  );
}
