import type {Locale} from '@/content/public';

export function ContentSkeleton({locale, variant = 'list'}: {locale: Locale; variant?: 'home' | 'list' | 'related'}) {
  return <div className={`content-skeleton content-skeleton-${variant}`}>
    <span className="sr-only" role="status">{locale === 'gu' ? 'સામગ્રી લોડ થઈ રહી છે' : 'Loading content'}</span>
    {variant === 'home' ? <div aria-hidden="true" className="homepage-front homepage-front-with-updates">
      <div className="published-lead homepage-feature homepage-feature-copy">
        <div className="skeleton-card homepage-skeleton-lead"><i/><i/><i/><i/></div>
      </div>
      <div className="homepage-resources homepage-skeleton-resources">
        <h2><i/></h2>
        <ul>{Array.from({length: 5}, (_, index) => <li key={index}><i/></li>)}</ul>
      </div>
      <div className="homepage-updates homepage-skeleton-updates">
        {Array.from({length: 3}, (_, index) => <div className="skeleton-card" key={index}><i/><i/><i/></div>)}
      </div>
    </div> : <div aria-hidden="true">
      {Array.from({length: variant === 'related' ? 1 : 3}, (_, index) => (
        <div className="skeleton-card" key={index}><i/><i/><i/></div>
      ))}
    </div>}
  </div>;
}
