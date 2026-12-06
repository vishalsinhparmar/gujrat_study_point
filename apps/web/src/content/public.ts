import {homeContent, type HomeContent} from './home';
import gu from '../messages/gu-public.json';
import en from '../messages/en-public.json';

export type Locale = 'gu' | 'en';
export const publicCopy = {gu, en};
export const sections = ['jobs', 'exams', 'results', 'schemes', 'employees', 'articles', 'study', 'gk', 'current-affairs'] as const;
export type Section = typeof sections[number];
export const infoPages = ['about', 'contact', 'privacy', 'terms', 'disclaimer', 'editorial', 'corrections'] as const;
export const instagramUrl = 'https://www.instagram.com/gujratistudypoint/';

export const homeLinks = {
  feature: '/articles/verify-recruitment-notices',
  latest: ['/articles/verify-recruitment-notices', '/exams/weekly-study-plan', '/employees/read-government-resolutions'],
  updates: ['/articles/recruitment-checklist', '/exams/daily-study-schedule', '/results/results-and-answer-keys', '/employees/read-government-resolutions'],
  jobs: ['sample-a', 'sample-b', 'sample-c'],
  resources: ['/current-affairs/read-the-news', '/gk/gujarat-india-and-world', '/study/previous-papers', '/study/study-pdf', null, '/exams/weekly-study-plan'],
  employees: ['pay-documents', 'contract-workers', 'epf-esic'],
  schemes: ['check-eligibility', 'application-steps', 'official-websites']
};

type Entry = {
  section: Section;
  slug: string;
  title: string;
  summary: string;
  body: string[];
  tags: ('verification' | 'preparation')[];
  job?: HomeContent['jobs'][number];
};

export function entryPath(entry: Entry) {
  return `/${entry.section}/${entry.slug}`;
}

export function catalog(locale: Locale): Entry[] {
  const home = homeContent[locale];
  const copy = publicCopy[locale];
  const make = (section: Section, slug: string, title: string, summary: string, body: string[], tag: Entry['tags'][number]): Entry =>
    ({section, slug, title, summary, body, tags: [tag]});
  const [verification, preparation] = ['verification', 'preparation'] as const;

  return [
    make('articles', 'verify-recruitment-notices', home.featured.title, home.featured.summary, copy.guides.verification, verification),
    make('articles', 'recruitment-checklist', home.updates[0].title, copy.guides.checklist[0], copy.guides.checklist.slice(1), verification),
    ...home.jobs.map((job, index) => ({
      ...make('jobs', homeLinks.jobs[index], job.title, copy.jobNotice, copy.guides.checklist.slice(1), verification),
      job
    })),
    make('exams', 'daily-study-schedule', home.updates[1].title, home.resources[5].description, copy.guides.study, preparation),
    make('exams', 'weekly-study-plan', home.latest[1], home.resources[5].description, copy.guides.week, preparation),
    make('results', 'results-and-answer-keys', home.updates[2].title, copy.guides.results[0], copy.guides.results.slice(1), verification),
    ...home.employee.map((item, index) =>
      make('employees', homeLinks.employees[index], item.title, item.meta, copy.guides.employees[index], verification)),
    make('employees', 'read-government-resolutions', home.updates[3].title, home.updates[3].meta, copy.guides.circular, verification),
    ...home.schemes.map((item, index) =>
      make('schemes', homeLinks.schemes[index], item.title, item.meta, copy.guides.schemes[index], verification)),
    make('study', 'previous-papers', home.resources[2].title, home.resources[2].description, copy.guides.papers, preparation),
    make('study', 'study-pdf', home.resources[3].title, copy.documentNotice, copy.guides.papers, preparation),
    make('gk', 'gujarat-india-and-world', home.resources[1].title, home.resources[1].description, copy.guides.gk, preparation),
    make('current-affairs', 'read-the-news', home.resources[0].title, home.resources[0].description, copy.guides.news, preparation)
  ];
}

export function matchEntries(entries: Entry[], query: string, locale: Locale) {
  const normalize = (value: string) => value.normalize('NFC').toLocaleLowerCase(locale);
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const copy = publicCopy[locale];
  return entries.filter((entry) => {
    const text = normalize([entry.title, entry.summary, copy.sections[entry.section], ...entry.body].join(' '));
    return terms.every((term) => text.includes(term));
  });
}
