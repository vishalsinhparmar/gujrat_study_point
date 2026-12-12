import {setTimeout as wait} from 'node:timers/promises';
import type {Metadata} from 'next';
import {Suspense} from 'react';
import {setRequestLocale} from 'next-intl/server';
import {hasLocale} from 'next-intl';
import {notFound} from 'next/navigation';
import {connection} from 'next/server';
import {Homepage} from '@/components/homepage';
import {PublishedHomepage} from '@/components/published-homepage';
import {getHomepageEdition, isPublishedCatalogEnabled} from '@/content/published-api';
import {routing} from '@/i18n/routing';
import {pageRobots, shareMetadata, siteOrigin, canIndex} from '@/content/seo';
import {JsonLd} from '@/components/json-ld';
import {ContentSkeleton} from '@/components/content-skeleton';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {Container} from '@gsp/ui';

const pendingEdition = Symbol('pending homepage edition');
// Give the usual catalog response time to render in the first HTML flush.
// Slower responses still stream behind the existing homepage skeleton.
const homepageShellBudgetMs = 120;

const homeMetadata = {
  gu: {
    title: 'ગુજરાતી સ્ટડી પોઇન્ટ – સરકારી ભરતી, પરીક્ષા અને અભ્યાસ સામગ્રી',
    description: 'ગુજરાતી ભાષામાં સરકારી ભરતી, પરીક્ષા અપડેટ્સ, અભ્યાસ સામગ્રી, જનરલ નોલેજ અને સરકારી યોજનાઓની ઉપયોગી માહિતી મેળવો.'
  },
  en: {
    title: 'Gujarati Study Point – Government Jobs, Exam Updates & Study Materials',
    description: 'Explore government recruitment updates, competitive exam information, study materials, general knowledge and government schemes in Gujarati and English.'
  }
};

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const {title, description} = homeMetadata[locale];
  return {
    title: {absolute: title},
    description,
    robots: pageRobots(true),
    alternates: {canonical: `/${locale}`, languages: {gu: '/gu', en: '/en', 'x-default': '/gu'}},
    ...shareMetadata(`/${locale}`, title, description, locale)
  };
}

export default async function HomePage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!isPublishedCatalogEnabled()) return <Homepage locale={locale}/>;

  await connection();
  const edition = getHomepageEdition(locale).catch(() => {
    console.error('Published homepage content is unavailable.');
    return null;
  });
  const budget = new AbortController();
  const firstEdition = await Promise.race([
    edition,
    wait<typeof pendingEdition>(homepageShellBudgetMs, pendingEdition, {signal: budget.signal})
  ]).finally(() => budget.abort());
  const origin = siteOrigin();
  return <>
    {origin && canIndex() && <JsonLd data={{
      '@context': 'https://schema.org',
      '@graph': [
        {'@type': 'Organization', '@id': new URL('/#organization', origin).href, name: 'Gujarati Study Point',
          url: origin.href, logo: new URL('/brand-logo.png', origin).href,
          sameAs: ['https://www.instagram.com/gujratistudypoint/', 'https://www.facebook.com/people/gujrati-study-point/61595529175052/']},
        {'@type': 'WebSite', '@id': new URL('/#website', origin).href, name: 'Gujarati Study Point',
          alternateName: 'ગુજરાતી સ્ટડી પોઇન્ટ', url: origin.href, inLanguage: ['gu', 'en'],
          publisher: {'@id': new URL('/#organization', origin).href}}
      ]
    }}/>}
    <SiteHeader locale={locale} active="home" fixture={false}/>
    <main className="main" id="main" tabIndex={-1}>
      <Container>
        {firstEdition === pendingEdition ? (
          <Suspense fallback={<ContentSkeleton locale={locale} variant="home"/>}>
            <PublishedHomepage locale={locale} edition={edition}/>
          </Suspense>
        ) : <PublishedHomepage locale={locale} edition={firstEdition}/>}
      </Container>
    </main>
    <SiteFooter locale={locale} fixture={false}/>
  </>;
}
