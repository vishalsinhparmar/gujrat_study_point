'use client';

import {useLocale} from 'next-intl';
import {useRouter} from 'next/navigation';
import {usePathname} from '@/i18n/routing';

export function LanguageSwitcher({translatedPaths}: {translatedPaths?: Record<'gu' | 'en', string>}) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  function changeLocale(nextLocale: 'gu' | 'en') {
    if (nextLocale === locale) return;
    document.cookie = `NEXT_LOCALE=${nextLocale};path=/;max-age=31536000;samesite=lax`;
    const suffix = pathname === '/' ? '' : pathname;
    const translated = translatedPaths?.[nextLocale] ?? `/${nextLocale}${suffix}`;
    router.replace(`${translated}${window.location.search}${window.location.hash}`);
  }

  return (
    <div className="language-switcher" aria-label="Language">
      <button className={`language-link ${locale === 'gu' ? 'active' : ''}`} onClick={() => changeLocale('gu')} aria-pressed={locale === 'gu'} lang="gu">ગુજરાતી</button>
      <span className="language-separator" aria-hidden="true">|</span>
      <button className={`language-link ${locale === 'en' ? 'active' : ''}`} onClick={() => changeLocale('en')} aria-pressed={locale === 'en'} lang="en">English</button>
    </div>
  );
}
