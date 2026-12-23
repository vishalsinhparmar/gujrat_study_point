import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {hasLocale} from 'next-intl';
import {setRequestLocale} from 'next-intl/server';
import {Container} from '@gsp/ui';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {QuizPlayer} from '@/components/quiz-player';
import {routing} from '@/i18n/routing';
import {quizCatalog, quizDetail, quizzesEnabled, type QuizSummary} from '@/content/quiz-api';
import {pageRobots, shareMetadata} from '@/content/seo';

type Props = {params: Promise<{locale: string; path?: string[]}>; searchParams: Promise<Record<string, string | string[] | undefined>>};

async function route(params: Props['params']) {
  const {locale, path} = await params;
  if (!hasLocale(routing.locales, locale) || !quizzesEnabled() || (path && path.length !== 1)) notFound();
  const slug = path?.[0];
  if (slug && (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) notFound();
  return {locale, slug, base: `/${locale}/quiz`};
}

export async function generateMetadata({params, searchParams}: Props): Promise<Metadata> {
  const {locale, slug, base} = await route(params);
  const quiz = slug ? await quizDetail(locale, slug) : null;
  if (slug && !quiz) notFound();
  const query = await searchParams;
  const suffix = slug ? `/${slug}` : '';
  const title = quiz?.title ?? (locale === 'gu' ? 'સ્પર્ધાત્મક પરીક્ષાની ક્વિઝ' : 'Exam practice quizzes');
  const description = quiz?.description ?? (locale === 'gu' ? 'વિષય અને પરીક્ષા પ્રમાણે પ્રશ્નોનો અભ્યાસ કરો.' : 'Explore practice quizzes by subject, topic and exam.');
  const canonical = `${base}${suffix}`;
  return {...shareMetadata(canonical, title, description, locale), title, description,
    robots: pageRobots(!Object.values(query).some(Boolean)), alternates: {canonical, languages: {gu: `/gu/quiz${suffix}`, en: `/en/quiz${suffix}`}}};
}

function QuizCard({quiz, base, locale}: {quiz: QuizSummary; base: string; locale: 'gu' | 'en'}) {
  return <li className="quiz-catalog-card">
    <h2><Link href={`${base}/${quiz.slug}`}>{quiz.title}</Link></h2><p>{quiz.description}</p>
    <p className="meta">{quiz.questionCount} {locale === 'gu' ? 'પ્રશ્નો' : 'questions'}
      {!!quiz.minutes && <> · {quiz.minutes} {locale === 'gu' ? 'મિનિટ' : 'min'}</>}</p>
  </li>;
}

export default async function QuizPage({params, searchParams}: Props) {
  const {locale, slug, base} = await route(params);
  setRequestLocale(locale);
  const gu = locale === 'gu';
  const labels = {title: gu ? 'સ્પર્ધાત્મક પરીક્ષાની ક્વિઝ' : 'Exam practice quizzes',
    category: {subject: gu ? 'વિષય' : 'Subject', topic: gu ? 'ટોપિક' : 'Topic', exam: gu ? 'પરીક્ષા' : 'Exam'}};
  const quiz = slug ? await quizDetail(locale, slug) : null;
  if (slug && !quiz) notFound();
  const query = await searchParams;
  const filters = new URLSearchParams();
  for (const name of ['subject', 'topic', 'exam', 'page']) {
    const value = query[name];
    if (typeof value === 'string' && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
      (name !== 'page' || /^[1-9][0-9]{0,2}$/.test(value))) filters.set(name, value);
  }
  const catalog = quiz ? null : await quizCatalog(locale, filters);
  const page = Number(filters.get('page') ?? 1);
  const pageLink = (number: number) => `${base}?${new URLSearchParams({...Object.fromEntries(filters), page: String(number)})}`;
  return <>
    <SiteHeader locale={locale} fixture={false} active="quiz"/>
    <main className="main" id="main" tabIndex={-1}>
      <Container className="public-container">
        {quiz ? <>
          <nav className="public-breadcrumb"><Link href={base}>{labels.title}</Link></nav>
          <h1 className="public-title">{quiz.title}</h1><p className="summary">{quiz.description}</p>
          <p className="meta">{quiz.questionCount} {gu ? 'પ્રશ્નો' : 'questions'}
            {quiz.penalty > 0 && <> · {gu ? 'ખોટા જવાબની કપાત' : 'Penalty per incorrect answer'} {quiz.penalty / 100}</>}</p>
          <QuizPlayer quiz={quiz} locale={locale}/>
        </> : <>
          <h1 className="public-title">{labels.title}</h1>
          {catalog?.daily && <p className="public-empty"><Link href={`${base}/${catalog.daily}`}>{gu ? 'આજની ક્વિઝ' : 'Daily quiz'}</Link></p>}
          {catalog && <form action={base} method="get" className="public-filters quiz-filters">
            {(['subject', 'topic', 'exam'] as const).map(name => <label key={name}>{labels.category[name]}
              <select name={name} defaultValue={filters.get(name) ?? ''}>
                <option value="">{gu ? 'બધા' : 'All'}</option>
                {catalog.taxonomy.filter(item => item.kind.toLowerCase() === name).map(item =>
                  <option value={item.slug} key={item.id}>{item.label}</option>)}
              </select>
            </label>)}
            <button className="public-button">{gu ? 'ક્વિઝ શોધો' : 'Find quizzes'}</button>
          </form>}
          {catalog?.quizzes.length ? <ul className="public-list">{catalog.quizzes.map(item => <QuizCard key={item.slug} quiz={item} base={base} locale={locale}/>)}</ul>
            : <div className="public-empty">{catalog ? (gu ? 'મેળ ખાતી ક્વિઝ ઉપલબ્ધ નથી.' : 'No quizzes match these filters.')
              : (gu ? 'ક્વિઝ અત્યારે ઉપલબ્ધ નથી.' : 'Quizzes are temporarily unavailable.')}</div>}
          {(page > 1 || catalog?.hasMore) && <nav className="public-pagination">
            {page > 1 && <Link href={pageLink(page - 1)} rel="prev">{gu ? 'પાછળ' : 'Previous'}</Link>}
            {catalog?.hasMore && page < 999 && <Link href={pageLink(page + 1)} rel="next">{gu ? 'આગળ' : 'Next'}</Link>}
          </nav>}
        </>}
      </Container>
    </main>
    <SiteFooter locale={locale} fixture={false}/>
  </>;
}
