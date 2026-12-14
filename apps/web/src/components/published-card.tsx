import {editorialPresentation} from '@gsp/ui';
import {publicCopy, type Locale} from '@/content/public';
import {publishedPath, sectionForKind, type PublishedCard as Entry} from '@/content/published-api';
import {NewPost} from './new-post';
import {CoverMedia} from './cover-media';

export function publicationDate(locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'gu' ? 'gu-IN' : 'en-IN', {dateStyle: 'medium', timeZone: 'Asia/Kolkata'});
}

export function PublishedCard({entry, locale, now, level = 2, compact = false}: {
  entry: Entry; locale: Locale; now: Date; level?: 2 | 3; compact?: boolean;
}) {
  const section = sectionForKind(entry.kind);
  const Heading = level === 2 ? 'h2' : 'h3';
  const {image, alt, imageFit} = editorialPresentation(entry.details);
  const href = publishedPath(locale, section, entry.slug);
  const cover = image && alt.trim() ? <CoverMedia src={image} alt={alt} placement="thumbnail" locale={locale}
    fit={imageFit} href={href} compact={compact}/> : null;
  return <li className={`catalog-story${compact ? ' catalog-story-compact' : ''}${cover ? ' catalog-story-with-cover' : ''}`}>
    {cover}
    <div className="catalog-story-copy">
      <div className="story-kicker">
        <span className="eyebrow">{publicCopy[locale].sections[section]}</span>
        <time className="meta" dateTime={entry.publishedAt}>{publicationDate(locale).format(new Date(entry.publishedAt))}</time>
        <NewPost publishedAt={entry.publishedAt} locale={locale} now={now}/>
      </div>
      <Heading><a href={href}>{entry.title}</a></Heading>
      {!compact && <p>{entry.summary}</p>}
    </div>
  </li>;
}
