import type {Metadata} from 'next';

export function siteOrigin(value = process.env.SITE_ORIGIN) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
        url.search || url.hash || !url.hostname.includes('.') || url.hostname.endsWith('.localhost')) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

export function canIndex(env: Readonly<Record<string, string | undefined>> = process.env) {
  if (env.SITE_INDEXING !== 'true' || !siteOrigin(env.SITE_ORIGIN ?? '') || !env.CONTENT_API_ORIGIN) return false;
  try {
    const api = new URL(env.CONTENT_API_ORIGIN);
    return ['https:', 'http:'].includes(api.protocol) && !api.username && !api.password;
  } catch {
    return false;
  }
}

export function pageRobots(indexable: boolean): Metadata['robots'] {
  return {index: indexable && canIndex(), follow: canIndex()};
}

export function shareMetadata(path: string, title: string, description: string, locale: 'gu' | 'en', cover?: {url: string; alt: string}): Metadata {
  const origin = siteOrigin();
  if (!origin) return {};
  const image = cover ? {...cover, url: new URL(cover.url, origin).href} :
    {url: new URL('/social-image.png', origin), width: 1200, height: 630, alt: 'Gujarati Study Point'};
  return {
    openGraph: {
      title, description, url: new URL(path, origin), locale: locale === 'gu' ? 'gu_IN' : 'en_IN',
      siteName: 'Gujarati Study Point', images: [image]
    },
    twitter: {card: 'summary_large_image', title, description, images: [image]}
  };
}

export function serializeJsonLd(value: object) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}
