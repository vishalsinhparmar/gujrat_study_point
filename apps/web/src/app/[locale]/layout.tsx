import type {Metadata} from 'next';
import {hasLocale, NextIntlClientProvider} from 'next-intl';
import {getMessages, getTranslations, setRequestLocale} from 'next-intl/server';
import {Noto_Sans_Gujarati, Noto_Serif_Gujarati, Source_Sans_3, Source_Serif_4} from 'next/font/google';
import {notFound} from 'next/navigation';
import {routing} from '@/i18n/routing';
import {pageRobots, siteOrigin} from '@/content/seo';
import {PublicAnalytics} from '@/components/public-analytics';
import {publicAnalyticsId} from '@/content/analytics';
import '../globals.css';
import '@gsp/ui/editorial.css';

// The shared layout otherwise preloads the Gujarati font on English pages too.
const guBody = Noto_Sans_Gujarati({subsets: ['gujarati'], variable: '--font-gu-body', display: 'swap', preload: false});
const guHeading = Noto_Serif_Gujarati({subsets: ['gujarati'], variable: '--font-gu-heading', display: 'swap', preload: false});
const enBody = Source_Sans_3({subsets: ['latin'], variable: '--font-en-body', display: 'swap', preload: false});
const enHeading = Source_Serif_4({subsets: ['latin'], variable: '--font-en-heading', display: 'swap', preload: false});

export function generateStaticParams() { return routing.locales.map((locale) => ({locale})); }

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({locale, namespace: 'meta'});
  return {
    title: {default: t('title'), template: `%s | ${t('title')}`},
    description: t('description'),
    metadataBase: siteOrigin(),
    robots: pageRobots(false)
  };
}

export default async function LocaleLayout({children, params}: {children: React.ReactNode; params: Promise<{locale: string}>}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  const clientMessages = {
    actions: {search: messages.actions.search, close: messages.actions.close},
    search: {title: messages.search.title, placeholder: messages.search.placeholder},
    ...(publicAnalyticsId && {analytics: messages.analytics})
  };
  const isGu = locale === 'gu';
  const fonts = `${guBody.variable} ${guHeading.variable} ${enBody.variable} ${enHeading.variable}`;

  return (
    // Browser extensions can add attributes to the document root before React hydrates it.
    <html
      lang={locale}
      className={fonts}
      style={{'--font-body': isGu ? 'var(--font-gu-body)' : 'var(--font-en-body)', '--font-heading': isGu ? 'var(--font-gu-heading)' : 'var(--font-en-heading)'} as React.CSSProperties}
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider messages={clientMessages}>
          {children}
          {publicAnalyticsId && <PublicAnalytics id={publicAnalyticsId} locale={locale}/>}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
