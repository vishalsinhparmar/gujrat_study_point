import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {NextResponse, type NextRequest} from 'next/server';

const cookieName = 'gsp-visitor';
const noStore = {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex'};

function signature(value: string, key: string) {
  return createHmac('sha256', key).update(value).digest('hex');
}

function visitorCookie(request: NextRequest, secret: string) {
  const value = request.cookies.get(cookieName)?.value;
  if (!value || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(value)) return undefined;
  const [id, mac] = value.split('.');
  return timingSafeEqual(Buffer.from(mac), Buffer.from(signature(id, secret))) ? id : undefined;
}

export async function visitorProxy(request: NextRequest, path: string, {publicDownload = false, body = false} = {}) {
  const write = request.method !== 'GET';
  const origin = process.env.CONTENT_API_ORIGIN;
  const secret = process.env.GSP_INTERACTION_SECRET;
  if (!origin || (!publicDownload && (!secret || secret.length < 32))) return new Response(null, {status: 503, headers: noStore});
  if (write && !sameOrigin(request)) return new Response(null, {status: 403, headers: noStore});
  const headers = new Headers();
  let visitor = secret && visitorCookie(request, secret);
  const create = write && !visitor && secret && secret.length >= 32;
  if (create) visitor = randomBytes(32).toString('hex');
  if (secret) headers.set('x-gsp-key', secret);
  if (visitor) headers.set('x-gsp-visitor', visitor);
  let payload: string | undefined;
  if (body) {
    if (!/^(application\/json)(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '') ||
      Number(request.headers.get('content-length')) > 24_000) return new Response(null, {status: 413, headers: noStore});
    const reader = request.body?.getReader();
    const decoder = new TextDecoder();
    payload = '';
    let bytes = 0;
    if (reader) {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 24_000) {
          await reader.cancel();
          return new Response(null, {status: 413, headers: noStore});
        }
        payload += decoder.decode(value, {stream: true});
      }
      payload += decoder.decode();
    }
    headers.set('Content-Type', 'application/json');
  }
  const method = publicDownload && !visitor ? 'GET' : request.method;
  try {
    const result = await fetch(new URL(path, origin), {
      method, body: payload, headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(8000)
    });
    const location = result.headers.get('location');
    const output = new Headers(noStore);
    if (result.status === 302) {
      if (!publicDownload || !location || !URL.canParse(location)) return new Response(null, {status: 503, headers: noStore});
      const destination = new URL(location);
      if (destination.protocol !== 'https:' || destination.username || destination.password) return new Response(null, {status: 503, headers: noStore});
      output.set('Location', destination.href);
    }
    for (const field of ['content-disposition', 'content-type', 'retry-after']) {
      const value = result.headers.get(field);
      if (value) output.set(field, value);
    }
    const response = new NextResponse(result.body, {status: result.status, headers: output});
    if (create && secret && visitor && (result.ok || result.status === 302)) {
      response.cookies.set(cookieName, `${visitor}.${signature(visitor, secret)}`, {
        httpOnly: true, sameSite: 'lax', secure: new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production',
        path: '/', maxAge: 60 * 60 * 24 * 90
      });
    }
    return response;
  } catch {
    return new Response(null, {status: 503, headers: noStore});
  }
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (!origin || !URL.canParse(origin) || site === 'cross-site') return false;
  const source = new URL(origin);
  if (source.origin !== origin || !['https:', 'http:'].includes(source.protocol)) return false;
  if (origin === request.nextUrl.origin) return true;
  return source.host === request.headers.get('host') && (site === 'same-origin' || origin === process.env.SITE_ORIGIN);
}
