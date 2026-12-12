import {BrandMark, Container} from '@gsp/ui';
import {getTranslations} from 'next-intl/server';
import {infoPages, publicCopy, type Locale} from '@/content/public';
import {catalogSectionPath} from '@/content/published-api';
import {publicAnalyticsId} from '@/content/analytics';
import {AnalyticsPreferences} from './public-analytics';

export async function SiteFooter({locale, fixture = true}: {locale: Locale; fixture?: boolean}) {
  const t = await getTranslations();
  const copy = publicCopy[locale];
  const categories = ['jobs', 'study', 'articles', 'employees', 'schemes', 'current-affairs'] as const;
  return (
    <footer className={`site-footer${fixture ? '' : ' portal-footer'}`}><Container>
      <div className="footer-grid">
        <div><div className="footer-brand"><span className="brand-mark-wrap"><BrandMark className="brand-mark"/></span><h2>{t('brand.name')}</h2></div><p className="footer-about">{t('footer.about')}</p><p className="footer-about"><strong>{t('brand.independent')}</strong></p></div>
        <div><h3>{t('footer.categories')}</h3><ul className="footer-links">{categories.map((section) =>
          <li key={section}><a href={fixture ? `/${locale}/${section}` : catalogSectionPath(locale, section)}>{copy.sections[section]}</a></li>
        )}</ul></div>
        <div><h3>{t('footer.policies')}</h3><ul className="footer-links">{infoPages.map((page) =>
          <li key={page}><a href={`/${locale}/${page}`}>{copy.info[page][0]}</a></li>
        )}{publicAnalyticsId && <li><AnalyticsPreferences/></li>}</ul></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} {t('footer.copyright')}</span>{fixture && <span>{t('fixture.label')}</span>}</div>
    </Container></footer>
  );
}
