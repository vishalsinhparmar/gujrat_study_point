import type {MetadataRoute} from 'next';
import {getSitemapEntries, publishedPath, sectionForKind} from '@/content/published-api';
import {infoPages} from '@/content/public';
import {canIndex, siteOrigin} from '@/content/seo';

export const dynamic = 'force-dynamic';

const locales = ['gu', 'en'] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin || !canIndex()) return [];
  const absolute = (path: string) => new URL(path, origin).href;
  const entries = await Promise.all(locales.map(getSitemapEntries));
  const publicPages = ['', '/published', ...infoPages.map((page) => `/${page}`)];

  return locales.flatMap((locale, index) => [
    ...publicPages.map((path) => ({
      url: absolute(`/${locale}${path}`),
      alternates: {languages: {gu: absolute(`/gu${path}`), en: absolute(`/en${path}`)}}
    })),
    ...entries[index].map(({kind, slug, updatedAt, translations}) => {
      const section = sectionForKind(kind);
      const url = absolute(publishedPath(locale, section, slug));
      const languages = Object.fromEntries(translations.map((item) =>
        [item.locale, absolute(publishedPath(item.locale, section, item.slug))]
      ));
      return {url, ...(updatedAt && Number.isFinite(Date.parse(updatedAt)) ? {lastModified: updatedAt} : {}), alternates: {languages}};
    })
  ]);
}
