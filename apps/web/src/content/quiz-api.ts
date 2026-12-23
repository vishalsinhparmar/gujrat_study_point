import {cache} from 'react';
import type {Locale} from './public';

export type QuizSummary = {slug: string; title: string; description: string; questionCount: number; minutes: number; penalty: number; taxonomyIds: string[]};
export type QuizCatalog = {
  quizzes: QuizSummary[]; hasMore: boolean; daily: string | null;
  taxonomy: Array<{id: string; kind: 'SUBJECT' | 'TOPIC' | 'EXAM'; slug: string; label: string; parentId: string | null}>;
};

async function quizRequest<T>(locale: Locale, segment: string, query?: URLSearchParams) {
  const origin = process.env.CONTENT_API_ORIGIN;
  if (!origin) return null;
  try {
    const url = new URL(`/api/v1/quizzes/${locale}/${segment}`, origin);
    if (query) url.search = query.toString();
    const result = await fetch(url, {cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3500)});
    return result.ok ? await result.json() as T : null;
  } catch { return null; }
}

export const quizDetail = cache((locale: Locale, slug: string) => quizRequest<QuizSummary>(locale, encodeURIComponent(slug)));

export function quizCatalog(locale: Locale, query?: URLSearchParams) {
  return quizRequest<QuizCatalog>(locale, 'catalog', query);
}

export function quizzesEnabled() {
  return (process.env.GSP_INTERACTION_SECRET?.length ?? 0) >= 32 && !!process.env.CONTENT_API_ORIGIN;
}
