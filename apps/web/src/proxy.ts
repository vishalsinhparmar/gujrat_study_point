import createMiddleware from 'next-intl/middleware';
import {NextResponse, type NextRequest} from 'next/server';
import {routing} from './i18n/routing';

const localize = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/media/')) return NextResponse.next();
  if (request.nextUrl.pathname !== '/') return localize(request);
  const url = request.nextUrl.clone();
  url.pathname = '/gu';
  return NextResponse.redirect(url, 308);
}
export const config = {matcher: ['/((?!api|_next|_vercel|.*\\..*).*)']};
