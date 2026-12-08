const sections = new Set(['jobs', 'exams', 'results', 'schemes', 'employees', 'articles', 'study', 'gk', 'current-affairs']);
const information = new Set(['about', 'contact', 'privacy', 'terms', 'disclaimer', 'editorial', 'corrections', 'search']);

export function analyticsId(environment: string | undefined, value: string | undefined) {
  const id = value?.trim();
  return environment === 'production' && id && /^G-[A-Z0-9]+$/.test(id) ? id : undefined;
}
export const publicAnalyticsId = analyticsId(process.env.NODE_ENV, process.env.NEXT_PUBLIC_GA_ID);

export function createPageViews() {
  let previous: string | null = null;
  return {
    reset() { previous = null; },
    next(pathname: string) {
      const path = pathname.split(/[?#]/, 1)[0].replace(/\/$/, '');
      if (previous === path) return null;
      previous = path;
      return analyticsPage(path);
    }
  };
}

export function analyticsPage(pathname: string) {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/$/, '');
  if (!path.startsWith('/')) return null;
  const [locale, first, second, third, ...extra] = path.split('/').slice(1);
  if (locale !== 'gu' && locale !== 'en') return null;
  const base = `/${locale}`;
  if (!first) return base;
  if (first === 'published') {
    if (!second) return `${base}/published`;
    if (!sections.has(second) || !third || extra.length) return null;
    return `${base}/published/${second}/detail`;
  }
  if (information.has(first) && !second) return `${base}/${first}`;
  if (sections.has(first) && !third) return `${base}/${first}${second ? '/detail' : ''}`;
  return null;
}
