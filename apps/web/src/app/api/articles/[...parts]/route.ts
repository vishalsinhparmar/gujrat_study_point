import type {NextRequest} from 'next/server';
import {visitorProxy} from '@/content/visitor-proxy';
import {kinds} from '@/content/published-api';

type Context = {params: Promise<{parts: string[]}>};

async function forward(request: NextRequest, {params}: Context) {
  const [locale, kind, slug, action, event, ...rest] = (await params).parts;
  const download = action === 'pdf' && !event;
  const engagement = action === 'engagement' && (request.method === 'GET' ? !event : ['view', 'like', 'unlike'].includes(event));
  if (rest.length || !['gu', 'en'].includes(locale) || !Object.values(kinds).some(value => value === kind) ||
    !slug || slug.length > 160 || !/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(slug) || (!download && !engagement)) {
    return new Response(null, {status: 404});
  }
  const parts = [locale, kind, slug, action, ...(event ? [event] : [])].map(encodeURIComponent);
  return visitorProxy(request, `/api/v1/article/${parts.join('/')}`, {publicDownload: download});
}

export const GET = forward;
export const POST = forward;
