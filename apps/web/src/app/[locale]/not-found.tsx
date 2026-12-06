import {getLocale} from 'next-intl/server';
import {Container} from '@gsp/ui';
import {publicCopy} from '@/content/public';

export default async function NotFound() {
  const locale = await getLocale() === 'en' ? 'en' : 'gu';
  const {labels} = publicCopy[locale];
  return (
    <main className="main">
      <Container className="public-container">
        <h1 className="public-title">{labels.missing}</h1>
        <p className="summary">{labels.missingText}</p>
        <a className="public-link" href={`/${locale}`}>{labels.home}</a>
      </Container>
    </main>
  );
}
