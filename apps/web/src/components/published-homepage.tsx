import {getTranslations} from 'next-intl/server';
import {Container, SectionHeading} from '@gsp/ui';
import {publicCopy, type Locale} from '@/content/public';
import {catalogSectionPath, publishedPath, sectionForKind, type HomepageEdition} from '@/content/published-api';
import {SiteHeader} from './site-header';
import {SiteFooter} from './site-footer';
import {NewPost} from './new-post';

const sections = ['jobs', 'study', 'schemes', 'employees'] as const;

export async function PublishedHomepage({locale, edition}: {locale: Locale; edition: HomepageEdition | null}) {
  const t = await getTranslations();
  const copy = publicCopy[locale];
  const date = new Intl.DateTimeFormat(locale === 'gu' ? 'gu-IN' : 'en-IN', {dateStyle: 'medium', timeZone: 'Asia/Kolkata'});
  const href = (item: NonNullable<HomepageEdition['lead']>) => publishedPath(locale, sectionForKind(item.kind), item.slug);
  const lead = edition?.lead;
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
            </article>
            {!!edition.latest.length && <aside className="side-updates">
              <h2>{t('home.latest')}</h2>
              {edition.latest.map((item) => <article key={href(item)} className="update-card">
                <a href={href(item)}><div><NewPost publishedAt={item.publishedAt} locale={locale} now={now}/><h3>{item.title}</h3><p>{copy.sections[sectionForKind(item.kind)]}</p></div>
                  <span className="arrow" aria-hidden="true">›</span>
                </a>
              </article>)}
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
                <ul className="story-list published-stories">
                  {edition.sections[section].map((item) => (
                    <li className="story" key={href(item)}><NewPost publishedAt={item.publishedAt} locale={locale} now={now}/><h3><a className="public-link" href={href(item)}>{item.title}</a></h3>
                      <p>{item.summary}</p>
                    </li>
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
