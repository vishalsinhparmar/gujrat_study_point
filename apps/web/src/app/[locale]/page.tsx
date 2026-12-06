import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {hasLocale} from 'next-intl';
import {notFound} from 'next/navigation';
import {connection} from 'next/server';
import {Homepage} from '@/components/homepage';
import {PublishedHomepage} from '@/components/published-homepage';
import {getHomepageEdition, isPublishedCatalogEnabled} from '@/content/published-api';
import {routing} from '@/i18n/routing';
import {pageRobots, shareMetadata, siteOrigin, canIndex} from '@/content/seo';
import {JsonLd} from '@/components/json-ld';

export const revalidate = 3600;

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({locale, namespace: 'meta'});
  return {
    robots: pageRobots(true),
    alternates: {canonical: `/${locale}`, languages: {gu: '/gu', en: '/en', 'x-default': '/gu'}},
    ...shareMetadata(`/${locale}`, t('title'), t('description'), locale)
  };
}

export default async function HomePage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!isPublishedCatalogEnabled()) return <Homepage locale={locale}/>;

  await connection();
  const edition = await getHomepageEdition(locale).catch((error: unknown) => {
    console.error('Homepage content unavailable', error);
    return null;
  });
  const origin = siteOrigin();
  return <>
    {origin && canIndex() && <JsonLd data={{
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': new URL('/#organization', origin).href,
      name: 'Gujarati Study Point',
      url: new URL('/gu', origin).href,
      sameAs: ['https://www.instagram.com/gujratistudypoint/']
    }}/>}
    <PublishedHomepage locale={locale} edition={edition}/>
  </>;
}
