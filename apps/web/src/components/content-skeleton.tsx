import type {Locale} from '@/content/public';

export function ContentSkeleton({locale, variant = 'list'}: {locale: Locale; variant?: 'home' | 'list' | 'related'}) {
  return <div className={`content-skeleton content-skeleton-${variant}`}>
    <span className="sr-only" role="status">{locale === 'gu' ? 'સામગ્રી લોડ થઈ રહી છે' : 'Loading content'}</span>
    <div aria-hidden="true" className={variant === 'home' ? 'editorial-grid' : undefined}>
      {Array.from({length: variant === 'home' ? 2 : variant === 'related' ? 1 : 3}, (_, index) => (
        <div className="skeleton-card" key={index}><i/><i/><i/></div>
      ))}
    </div>
  </div>;
}
