import type {NextRequest} from 'next/server';
import {visitorProxy} from '@/content/visitor-proxy';

type Context = {params: Promise<{parts: string[]}>};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function forward(request: NextRequest, {params}: Context) {
  const [first, second, third, ...rest] = (await params).parts;
  const start = ['gu', 'en'].includes(first) && !!second && second.length <= 120 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(second) && third === 'attempts' && request.method === 'POST';
  const attempt = first === 'attempts' && uuid.test(second ?? '') &&
    ((third === 'state' && request.method === 'GET') || (third === 'answers' && request.method === 'PUT') ||
      (third === 'submit' && request.method === 'POST'));
  if (rest.length || (!start && !attempt)) return new Response(null, {status: 404});
  return visitorProxy(request, `/api/v1/quizzes/${[first, second, third].map(encodeURIComponent).join('/')}`, {body: request.method !== 'GET'});
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
