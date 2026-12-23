import {cache} from 'react';
import type {Locale, Section} from './public';

export const kinds = {
  jobs: 'JOB',
  exams: 'EXAM',
  results: 'RESULT',
  schemes: 'SCHEME',
  employees: 'EMPLOYEE',
  articles: 'ARTICLE',
  study: 'STUDY',
  gk: 'GK',
  'current-affairs': 'CURRENT_AFFAIRS'
} as const satisfies Record<Section, string>;

type Kind = typeof kinds[Section];
export type PublishedCard = {
  kind: Kind;
  slug: string;
  title: string;
  summary: string;
  publishedAt: string;
  updatedAt?: string;
  details?: unknown;
};
type Card = PublishedCard;
type Detail = Card & {
  contentId?: string;
  experienceVersion?: number;
  seoTitle: string | null;
  seoDescription: string | null;
  paragraphs: string[];
  categories: {name: string; slug: string}[];
  tags: {name: string; slug: string}[];
  translations: {locale: Locale; slug: string}[];
  sources: {url: string; verifiedAt: string}[];
  document?: {id: string; mimeType: string; sizeBytes: number} | null;
  exam?: {examAt: string | null} | null;
  recruitment: {
    vacancies: number | null;
    deadline: string | null;
    status: 'expired' | 'upcoming' | 'open' | 'unconfirmed';
    notificationUrl: string | null;
    applicationUrl: string | null;
  } | null;
};
type SitemapItem = Pick<Card, 'kind' | 'slug' | 'updatedAt'> & {translations: Detail['translations']};
type Listing = {data: Card[]; pagination: {page: number; limit: number; total: number}};
export type HomepageEdition = {
  lead: Card | null;
  latest: Card[];
  sections: Record<'jobs' | 'study' | 'schemes' | 'employees', Card[]>;
};

export function isPublishedCatalogEnabled() {
  return Boolean(process.env.CONTENT_API_ORIGIN);
}

export function publishedPath(locale: Locale, section?: Section, slug?: string) {
  const base = `/${locale}/published`;
  return section && slug ? `${base}/${section}/${encodeURIComponent(slug)}` : base;
}

export function catalogSectionPath(locale: Locale, section: Section) {
  return `${publishedPath(locale)}?category=${section}`;
}

export function sectionForKind(kind: Kind) {
  const section = (Object.keys(kinds) as Section[]).find((key) => kinds[key] === kind);
  if (!section) throw new Error('Unexpected content kind.');
  return section;
}

async function request<T>(locale: Locale, relative = '', search = ''): Promise<T | null> {
  const origin = process.env.CONTENT_API_ORIGIN;
  if (!origin) return null;
  const url = new URL(`/api/v1/content/${locale}${relative}${search}`, origin);
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
    redirect: 'error'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Published content is temporarily unavailable.');
  return response.json() as Promise<T>;
}

export function listPublished(locale: Locale, query: URLSearchParams) {
  return request<Listing>(locale, '', `?${query}`);
}

export async function getHomepageEdition(locale: Locale) {
  const result = await request<{data: HomepageEdition}>(locale, '/homepage');
  return result?.data ?? null;
}

export async function getSitemapEntries(locale: Locale) {
  const result = await request<{data: SitemapItem[]}>(locale, '/sitemap');
  if (!result) throw new Error('Published sitemap API is unavailable.');
  return result.data;
}

export const getPublished = cache(async (locale: Locale, section: Section, slug: string) => {
  const result = await request<{data: Detail}>(locale, `/${kinds[section]}/${encodeURIComponent(slug)}`);
  return result?.data ?? null;
});

export const articleNavigation = cache(async (locale: Locale, section: Section, slug: string) => {
  const result = await request<{data: {previous: Card | null; next: Card | null; related: Card[]}}>(
    locale, `/${kinds[section]}/${encodeURIComponent(slug)}/navigation`);
  return result?.data ?? null;
});

export async function articlePdfInfo(locale: Locale, section: Section, slug: string) {
  const origin = process.env.CONTENT_API_ORIGIN;
  if (!origin) return null;
  const apiPath = `/api/v1/article/${locale}/${kinds[section]}/${encodeURIComponent(slug)}/pdf-info`;
  try {
    const response = await fetch(new URL(apiPath, origin), {cache: 'no-store', signal: AbortSignal.timeout(2500), redirect: 'error'});
    return response.ok ? await response.json() as {revision: string; current: boolean} : null;
  } catch { return null; }
}
