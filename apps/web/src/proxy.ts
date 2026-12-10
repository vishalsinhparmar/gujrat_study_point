import createMiddleware from 'next-intl/middleware';
import {NextResponse, type NextRequest} from 'next/server';
import {routing} from './i18n/routing';

const localize = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/media/')) return NextResponse.next();
  if (request.nextUrl.pathname !== '/') return localize(request);
  const url = request.nextUrl.clone();
  url.pathname = request.cookies.get('NEXT_LOCALE')?.value === 'en' ? '/en' : '/gu';
  return NextResponse.redirect(url, {headers: {'Cache-Control': 'private, no-store'}});
}
export const config = {matcher: ['/((?!api|_next|_vercel|.*\\..*).*)']};
