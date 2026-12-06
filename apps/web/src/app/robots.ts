import type {MetadataRoute} from 'next';
import {canIndex, siteOrigin} from '@/content/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  if (!origin || !canIndex()) return {rules: {userAgent: '*', disallow: '/'}};
  return {
    rules: {userAgent: '*', allow: '/', disallow: ['/api/', '/admin/']},
    sitemap: new URL('/sitemap.xml', origin).href
  };
}
