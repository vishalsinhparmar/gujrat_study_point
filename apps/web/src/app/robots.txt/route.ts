import {canIndex, siteOrigin} from '../../content/seo';

export const dynamic = 'force-dynamic';

export function GET() {
  const origin = siteOrigin();
  const body = origin && canIndex()
    ? `User-Agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\n\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`
    : 'User-Agent: *\nDisallow: /\n';

  return new Response(body, {
    headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}
  });
}
