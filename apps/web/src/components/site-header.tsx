import {Facebook, Instagram, Menu, Search} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {BrandMark, Container} from '@gsp/ui';
import {LanguageSwitcher} from './language-switcher';
import {SearchDialog} from './search-dialog';
import {publicCopy, instagramUrl, type Locale, type Section} from '@/content/public';
import {catalogSectionPath, publishedPath} from '@/content/published-api';
import {quizzesEnabled} from '@/content/quiz-api';

const navKeys = ['home', 'jobs', 'exams', 'study', 'gk', 'schemes', 'employees', 'results'] as const;
const facebookUrl = 'https://www.facebook.com/people/gujrati-study-point/61595529175052/';

export async function SiteHeader({locale, active, activeIsParent = false, fixture = true, translatedPaths}: {
  locale: Locale; active?: 'home' | 'quiz' | Section; activeIsParent?: boolean; fixture?: boolean;
  translatedPaths?: Record<Locale, string>;
}) {
  const t = await getTranslations();
  const today = fixture ? new Intl.DateTimeFormat(locale === 'gu' ? 'gu-IN' : 'en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata'
  }).format(new Date()) : null;
  const links = navKeys.map((key) => {
    const path = key === 'home' ? '' : `/${key}`;
    const href = !fixture && key !== 'home' ? catalogSectionPath(locale, key) : `/${locale}${path}`;
    return <a className="nav-link" aria-current={active === key ? (activeIsParent ? 'location' : 'page') : undefined}
      href={href} key={key}>{t(`nav.${key}`)}</a>;
  });
  if (!fixture && quizzesEnabled()) links.push(<a className="nav-link" key="quiz" href={`/${locale}/quiz`}
    aria-current={active === 'quiz' ? 'page' : undefined}>{locale === 'gu' ? 'ક્વિઝ' : 'Quizzes'}</a>);
  const navigation = publicCopy[locale].labels.navigation;
  const social = <>
    <a className="icon-button" href={instagramUrl} target="_blank" rel="noreferrer" aria-label={t('actions.instagram')}><Instagram size={19}/></a>
    <a className="icon-button" href={facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook"><Facebook size={19}/></a>
  </>;
  return (
    <>
      <a className="skip-link" href="#main">{t('actions.skip')}</a>
      {fixture && <div className="prototype-banner"><Container><span className="prototype-label">{t('fixture.label')}</span><span>{t('fixture.notice')}</span></Container></div>}
      <header className={`site-header${fixture ? '' : ' portal-header'}`}>
        <Container className="masthead">
          <a className="brand" href={`/${locale}`} aria-label={t('brand.name')}>
            <span className="brand-mark-wrap"><BrandMark className="brand-mark"/></span>
            <span><span className="brand-name">{t('brand.name')}</span><span className="brand-tagline">{t('brand.tagline')}</span></span>
          </a>
          {fixture ? <div className="edition"><div>{today}</div><div>{t('brand.independent')}</div></div>
            : <form className="portal-search" action={publishedPath(locale)} role="search" aria-label={t('actions.search')}>
              <Search size={19} aria-hidden="true"/>
              <label className="sr-only" htmlFor="site-search">{t('actions.search')}</label>
              <input id="site-search" type="search" name="q" maxLength={120} placeholder={t('search.placeholder')}/>
              <button type="submit">{t('actions.search')}</button>
            </form>}
          <div className="mast-actions">
            {fixture && <SearchDialog action={`/${locale}/search`}/>}
            <div className="desktop-social">{social}</div>
            <LanguageSwitcher translatedPaths={translatedPaths}/>
          </div>
        </Container>
        <nav className="desktop-nav" aria-label={navigation}><Container className="nav-row">{links}</Container></nav>
        <div className="mobile-menu"><Container><details><summary><Menu size={19} aria-hidden="true"/>{t('actions.menu')}</summary><nav className="mobile-nav-links" aria-label={navigation}>{links}<div className="mobile-languages">{fixture && <LanguageSwitcher translatedPaths={translatedPaths}/>}<div className="mobile-social">{social}</div></div></nav></details></Container></div>
      </header>
    </>
  );
}
