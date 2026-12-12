import type {MetadataRoute} from 'next';
import {getSitemapEntries, publishedPath, sectionForKind} from '../content/published-api';
import {infoPages} from '../content/public';
import {canIndex, siteOrigin} from '../content/seo';

export const dynamic = 'force-dynamic';

const locales = ['gu', 'en'] as const;
const publicPages = ['', '/published', ...infoPages.map((page) => `/${page}`)];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin || !canIndex()) return [];
  const absolute = (path: string) => new URL(path, origin).href;
  const publicRoutes = locales.flatMap((locale) => publicPages.map((path) => ({
    url: absolute(`/${locale}${path}`),
    alternates: {languages: {gu: absolute(`/gu${path}`), en: absolute(`/en${path}`)}}
  })));
  try {
    const entries = await Promise.all(locales.map(getSitemapEntries));
    const publishedRoutes = locales.flatMap((locale, index) => entries[index].map(({kind, slug, updatedAt, translations}) => {
      const section = sectionForKind(kind);
      const url = absolute(publishedPath(locale, section, slug));
      const languages = Object.fromEntries(translations.map((item) =>
        [item.locale, absolute(publishedPath(item.locale, section, item.slug))]
      ));
      return {url, ...(updatedAt && Number.isFinite(Date.parse(updatedAt)) ? {lastModified: updatedAt} : {}), alternates: {languages}};
    }));
    return [...publicRoutes, ...publishedRoutes];
  } catch {
    // Only code-defined public routes are safe to list when the catalog cannot confirm current visibility.
    console.warn('Catalog sitemap unavailable. Returning public site routes only.');
    return publicRoutes;
  }
}
